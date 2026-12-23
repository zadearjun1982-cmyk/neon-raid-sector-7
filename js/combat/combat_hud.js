import * as THREE from 'three';

/**
 * CombatHUD — DOM based combat feedback layer:
 *  - Floating damage numbers (world position -> screen projection)
 *  - Kill feed (top-right): "HEADSHOT GRUNT +150"
 *  - HEADSHOT popup near crosshair
 *  - Pickup toast (bottom)
 *  - Explosion screen flash
 */

const _v = new THREE.Vector3();

export class CombatHUD {
  constructor() {
    this.layer = document.getElementById('dmg-layer');
    this.feed = document.getElementById('killfeed');
    this.hs = document.getElementById('hs-popup');
    this.toast = document.getElementById('pickup-toast');
    this.boom = document.getElementById('boom-flash');
    this.nums = [];
    this._toastTimer = null;
    this.cameraRef = null;
  }

  _getNum() {
    for (let i = 0; i < this.nums.length; i++) if (this.nums[i].life <= 0) return this.nums[i];
    if (this.nums.length >= 28) return null;
    const el = document.createElement('div');
    el.className = 'dmg-num';
    el.style.opacity = '0';
    if (this.layer) this.layer.appendChild(el);
    const n = { el, pos: new THREE.Vector3(), life: 0, max: 0.75, jitter: 0 };
    this.nums.push(n);
    return n;
  }

  /** World point par floating damage number. */
  damageNumber(point, dmg, meta = {}) {
    if (!this.layer || !point) return;
    const n = this._getNum();
    if (!n) return;
    n.pos.copy(point);
    n.life = n.max = meta.headshot ? 0.95 : 0.75;
    const val = Math.max(1, Math.round(dmg));
    n.el.textContent = meta.headshot ? val + '!' : String(val);
    n.el.className = 'dmg-num' + (meta.headshot ? ' head' : '') + (meta.splash ? ' splash' : '');
    n.jitter = (Math.random() - 0.5) * 30;
  }

  /** Kill feed entry (top-right). */
  killFeed(enemy, pts, meta = {}) {
    if (!this.feed) return;
    const item = document.createElement('div');
    item.className = 'kf-item' + (meta.headshot ? ' head' : '');

    const main = document.createElement('b');
    main.textContent = (meta.headshot ? 'HEADSHOT ' : '') + ((enemy && enemy.label) || 'HOSTILE');
    item.appendChild(main);

    const ptsEl = document.createElement('span');
    ptsEl.className = 'pts';
    ptsEl.textContent = '+' + pts;
    item.appendChild(ptsEl);

    if (meta.weaponName) {
      const w = document.createElement('span');
      w.className = 'wn';
      w.textContent = meta.weaponName;
      item.appendChild(w);
    }

    this.feed.appendChild(item);
    while (this.feed.children.length > 5) this.feed.removeChild(this.feed.firstChild);

    setTimeout(() => {
      item.classList.add('out');
      setTimeout(() => item.remove(), 420);
    }, 3600);
  }

  headshotPopup() {
    if (!this.hs) return;
    this.hs.classList.remove('show');
    void this.hs.offsetWidth;
    this.hs.classList.add('show');
  }

  pickupToast(text) {
    if (!this.toast) return;
    this.toast.textContent = text;
    this.toast.classList.add('show');
    clearTimeout(this._toastTimer);
    this._toastTimer = setTimeout(() => this.toast.classList.remove('show'), 1500);
  }

  /** Explosion screen flash (distance ke hisaab se). */
  explosionFlash(pos, radius) {
    const cam = this.cameraRef;
    let k = 1;
    if (cam) {
      const d = cam.position.distanceTo(pos);
      k = Math.max(0, 1 - d / (radius * 4 + 10));
    }
    if (!this.boom || k <= 0.03) return;
    this.boom.classList.remove('show', 'soft');
    void this.boom.offsetWidth;
    this.boom.classList.add('show');
    if (k < 0.55) this.boom.classList.add('soft');
  }

  update(dt, camera) {
    this.cameraRef = camera;
    if (!camera || !this.layer) return;
    const w = window.innerWidth, h = window.innerHeight;
    for (let i = 0; i < this.nums.length; i++) {
      const n = this.nums[i];
      if (n.life <= 0) continue;
      n.life -= dt;
      if (n.life <= 0) { n.el.style.opacity = '0'; continue; }
      const f = 1 - n.life / n.max;
      _v.copy(n.pos).project(camera);
      if (_v.z > 1 || _v.z < -1) { n.el.style.opacity = '0'; continue; }
      const x = (_v.x * 0.5 + 0.5) * w + n.jitter * f;
      const y = (-_v.y * 0.5 + 0.5) * h - 14 - f * 48;
      const scale = (n.max > 0.9 ? 1.1 : 0.9) + (1 - f) * 0.3;
      n.el.style.transform = `translate(${x.toFixed(0)}px, ${y.toFixed(0)}px) translate(-50%, -50%) scale(${scale.toFixed(2)})`;
      n.el.style.opacity = String(Math.min(1, (1 - f) * 2.6));
    }
  }

  clear() {
    for (let i = 0; i < this.nums.length; i++) {
      this.nums[i].life = 0;
      this.nums[i].el.style.opacity = '0';
    }
    if (this.feed) this.feed.innerHTML = '';
  }
}
