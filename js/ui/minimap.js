import { FX } from '../config.js?v=13';

/**
 * Minimap — HUD radar (2D canvas, heading-up).
 *  - City blocks, roads (background), mission marker, hostiles, pickups, car
 *  - Player hamesha center me, up = camera forward (yaw ke saath rotate)
 *  - Har `FX.minimap.every` frames par redraw (low-end PC friendly)
 */
const TYPE_COLOR = {
  grunt: '#ff4d6d', rusher: '#ff8a3d', sniper: '#ff4fd8', heavy: '#ffb020',
  drone: '#b78bff', boss: '#ff2a2a',
};

export class Minimap {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas ? canvas.getContext('2d') : null;
    this.range = (FX.minimap && FX.minimap.range) || 62;
    this.every = (FX.minimap && FX.minimap.every) || 1;
    this.designSize = (FX.minimap && FX.minimap.size) || 176;
    this._frame = 0;
    this._t = 0;
    this.stats = { draws: 0, enemies: 0, blocks: 0 };
    this.resize();
  }

  resize() {
    if (!this.canvas) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const css = this.canvas.clientWidth || this.designSize;
    this.cssSize = css;
    this.canvas.width = Math.round(css * dpr);
    this.canvas.height = Math.round(css * dpr);
  }

  /** Per-frame call (main loop se). Har N frames redraw karta hai. */
  update(dt, data) {
    if (!this.ctx) return;
    this._t += dt;
    this._frame++;
    if (this.every > 1 && this._frame % this.every !== 0) return;
    const w = this.canvas.clientWidth || this.designSize;
    if (Math.abs(w - this.cssSize) > 0.5) this.resize();
    this.draw(data);
  }

  draw({ city, player, car, enemies, pickups, missions, props, traffic, yaw }) {
    const ctx = this.ctx;
    const S = this.canvas.width;
    if (!S) return;
    const c = S / 2;
    const R = c - 1;
    const k = (c - 3) / this.range;                 // px per meter
    const kk = S / this.designSize;                 // stroke scale (design 176px)
    const px = player.position.x, pz = player.position.z;
    const cos = Math.cos(yaw), sin = Math.sin(yaw);
    const toMap = (wx, wz) => {
      const dx = wx - px, dz = wz - pz;
      return [c + (dx * cos - dz * sin) * k, c + (dx * sin + dz * cos) * k];
    };

    ctx.clearRect(0, 0, S, S);
    ctx.save();
    ctx.beginPath(); ctx.arc(c, c, R, 0, Math.PI * 2); ctx.clip();

    // --- background ---
    const bg = ctx.createRadialGradient(c, c, R * 0.1, c, c, R);
    bg.addColorStop(0, 'rgba(18,12,38,0.92)');
    bg.addColorStop(1, 'rgba(5,3,12,0.94)');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, S, S);

    // --- city blocks (buildings/roads ka silhouette) ---
    if (city && city.blocks) {
      const blocks = city.blocks;
      ctx.fillStyle = 'rgba(124,112,186,0.24)';
      ctx.strokeStyle = 'rgba(150,138,230,0.34)';
      ctx.lineWidth = 1 * kk;
      const h = blocks.length ? blocks[0].half : 22;
      for (let i = 0; i < blocks.length; i++) {
        const b = blocks[i];
        // cull: block centre screen se kitna door (range + block half)
        const dx = b.cx - px, dz = b.cz - pz;
        if (Math.abs(dx) > this.range + h && Math.abs(dz) > this.range + h) continue;
        ctx.beginPath();
        for (let q = 0; q < 4; q++) {
          const sx = (q === 0 || q === 3) ? -h : h;
          const sz = (q < 2) ? -h : h;
          const [sxp, syp] = toMap(b.cx + sx, b.cz + sz);
          if (q === 0) ctx.moveTo(sxp, syp); else ctx.lineTo(sxp, syp);
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
      this.stats.blocks = blocks.length;
    }

    // --- radar rings + cross ---
    ctx.strokeStyle = 'rgba(140,120,255,0.16)';
    ctx.lineWidth = 1 * kk;
    for (let r = 0.33; r <= 0.99; r += 0.33) {
      ctx.beginPath(); ctx.arc(c, c, R * r, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.beginPath();
    ctx.moveTo(c, c - R); ctx.lineTo(c, c + R);
    ctx.moveTo(c - R, c); ctx.lineTo(c + R, c);
    ctx.stroke();

    // --- radar sweep (rotating cone) ---
    const sweep = (this._t * 1.1) % (Math.PI * 2);
    ctx.save();
    ctx.translate(c, c);
    ctx.rotate(sweep);
    const sg = ctx.createLinearGradient(0, 0, R * 0.9, 0);
    sg.addColorStop(0, 'rgba(34,227,255,0.0)');
    sg.addColorStop(1, 'rgba(34,227,255,0.13)');
    ctx.fillStyle = sg;
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, R * 0.9, -0.42, 0); ctx.closePath(); ctx.fill();
    ctx.restore();

    // --- mission marker (yellow diamond; out of range → edge par clamp) ---
    const mk = missions && missions._marker;
    if (mk) {
      let [mx, my] = toMap(mk.x, mk.z);
      const ddx = mx - c, ddy = my - c;
      const dd = Math.hypot(ddx, ddy);
      const maxR = R - 10 * kk;
      if (dd > maxR) { mx = c + (ddx / dd) * maxR; my = c + (ddy / dd) * maxR; }
      const pulse = 1 + Math.sin(this._t * 6) * 0.18;
      const r = 5.2 * kk * pulse;
      ctx.save();
      ctx.translate(mx, my);
      ctx.rotate(Math.PI / 4);
      ctx.fillStyle = '#ffd23f';
      ctx.shadowColor = 'rgba(255,210,63,0.9)';
      ctx.shadowBlur = 8 * kk;
      ctx.fillRect(-r, -r, r * 2, r * 2);
      ctx.restore();
    }

    // --- bonus supply crate (respawning) ---
    if (props && props.bonus && !props.bonus.collected) {
      const b = props.bonus;
      const dx = b.x - px, dz = b.z - pz;
      if (dx * dx + dz * dz <= this.range * this.range) {
        const [bx, by] = toMap(b.x, b.z);
        ctx.save();
        ctx.translate(bx, by);
        ctx.rotate(Math.PI / 4);
        ctx.fillStyle = '#39ff9e';
        ctx.shadowColor = 'rgba(57,255,158,0.9)';
        ctx.shadowBlur = 8 * kk;
        const s = 3.2 * kk;
        ctx.fillRect(-s, -s, s * 2, s * 2);
        ctx.restore();
      }
    }

    // --- intel caches (Phase 4 — pulsing gold diamonds) ---
    if (props && props.caches) {
      const cs = props.caches;
      for (let i = 0; i < cs.length; i++) {
        const c = cs[i];
        if (c.collected) continue;
        const dx = c.x - px, dz = c.z - pz;
        if (dx * dx + dz * dz > this.range * this.range) continue;
        const [ix, iy] = toMap(c.x, c.z);
        const s = 2.6 * kk * (1 + Math.sin(this._t * 5 + c.phase) * 0.22);
        ctx.save();
        ctx.translate(ix, iy);
        ctx.rotate(Math.PI / 4);
        ctx.fillStyle = '#ffd23f';
        ctx.shadowColor = 'rgba(255,210,63,0.9)';
        ctx.shadowBlur = 6 * kk;
        ctx.fillRect(-s, -s, s * 2, s * 2);
        ctx.restore();
      }
      let left = 0;
      for (let i = 0; i < cs.length; i++) if (!cs[i].collected) left++;
      this.stats.caches = left;
    }

    // --- pickups (green dots) ---
    if (pickups && pickups.items) {
      const items = pickups.items;
      for (let i = 0; i < items.length; i++) {
        const it = items[i];
        const p = it.group.position;
        const dx = p.x - px, dz = p.z - pz;
        if (dx * dx + dz * dz > this.range * this.range) continue;
        const [ix, iy] = toMap(p.x, p.z);
        ctx.fillStyle = it.type === 'health' ? '#39ff9e' : (it.type === 'armor' ? '#4da3ff' : '#ffe066');
        ctx.beginPath(); ctx.arc(ix, iy, 2.6 * kk, 0, Math.PI * 2); ctx.fill();
      }
    }

    // --- ambient traffic (small cyan dots) ---
    const tc = traffic && traffic.cars;
    if (tc) {
      for (let i = 0; i < tc.length; i++) {
        const p = tc[i].g.position;
        const dx = p.x - px, dz = p.z - pz;
        if (dx * dx + dz * dz > this.range * this.range) continue;
        const [tx, ty] = toMap(p.x, p.z);
        ctx.fillStyle = 'rgba(80,220,255,0.55)';
        ctx.fillRect(tx - 1.5 * kk, ty - 1.5 * kk, 3 * kk, 3 * kk);
      }
    }

    // --- car (cyan square + heading tick) ---
    if (car && !car.driving) {
      const dx = car.position.x - px, dz = car.position.z - pz;
      if (dx * dx + dz * dz <= this.range * this.range) {
        const [cx2, cy2] = toMap(car.position.x, car.position.z);
        const s = 3.6 * kk;
        ctx.save();
        ctx.translate(cx2, cy2);
        ctx.rotate(-car.heading + yaw);         // approximate heading marker
        ctx.fillStyle = '#22e3ff';
        ctx.shadowColor = 'rgba(34,227,255,0.9)'; ctx.shadowBlur = 6 * kk;
        ctx.fillRect(-s, -s, s * 2, s * 2);
        ctx.restore();
      }
    }

    // --- hostiles ---
    let alive = 0;
    if (enemies && enemies.enemies) {
      const list = enemies.enemies;
      for (let i = 0; i < list.length; i++) {
        const e = list[i];
        if (e.dead) continue;
        const dx = e.position.x - px, dz = e.position.z - pz;
        const dist2 = dx * dx + dz * dz;
        if (dist2 > this.range * this.range) continue;
        alive++;
        let [ex, ey] = toMap(e.position.x, e.position.z);
        if (e.flying) {
          // drones: ring + dot
          ctx.strokeStyle = TYPE_COLOR[e.type] || '#ff4d6d';
          ctx.lineWidth = 1.4 * kk;
          ctx.beginPath(); ctx.arc(ex, ey, 4.4 * kk, 0, Math.PI * 2); ctx.stroke();
        }
        ctx.fillStyle = TYPE_COLOR[e.type] || '#ff4d6d';
        ctx.beginPath();
        ctx.arc(ex, ey, (e.type === 'boss' ? 5.6 : e.type === 'heavy' ? 4.2 : 3.1) * kk, 0, Math.PI * 2);
        ctx.fill();
        if (e.type === 'boss') {
          ctx.strokeStyle = 'rgba(255,60,60,0.85)'; ctx.lineWidth = 1.6 * kk;
          ctx.beginPath(); ctx.arc(ex, ey, 8.5 * kk, 0, Math.PI * 2); ctx.stroke();
        }
      }
      this.stats.enemies = alive;
    }

    // --- player arrow (center, always pointing up) ---
    ctx.save();
    ctx.translate(c, c);
    ctx.fillStyle = '#eaffff';
    ctx.shadowColor = 'rgba(34,227,255,0.95)'; ctx.shadowBlur = 10 * kk;
    ctx.beginPath();
    ctx.moveTo(0, -7.5 * kk);
    ctx.lineTo(5.2 * kk, 6 * kk);
    ctx.lineTo(0, 3 * kk);
    ctx.lineTo(-5.2 * kk, 6 * kk);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // --- inner vignette ring ---
    const vg = ctx.createRadialGradient(c, c, R * 0.55, c, c, R);
    vg.addColorStop(0, 'rgba(0,0,0,0)');
    vg.addColorStop(1, 'rgba(0,0,0,0.55)');
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, S, S);
    ctx.restore();

    // --- border ring ---
    ctx.strokeStyle = 'rgba(34,227,255,0.55)';
    ctx.lineWidth = 2 * kk;
    ctx.beginPath(); ctx.arc(c, c, R - 1 * kk, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,47,142,0.35)';
    ctx.lineWidth = 1 * kk;
    ctx.beginPath(); ctx.arc(c, c, R - 4.5 * kk, 0, Math.PI * 2); ctx.stroke();

    // --- north marker (world -Z) ---
    const nx = c + sin * (R - 13 * kk);
    const ny = c - cos * (R - 13 * kk);
    ctx.fillStyle = 'rgba(5,3,12,0.85)';
    ctx.beginPath(); ctx.arc(nx, ny, 8 * kk, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffd23f';
    ctx.font = `800 ${Math.round(10 * kk)}px Rajdhani, "Segoe UI", sans-serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('N', nx, ny + 0.5 * kk);

    this.stats.draws++;
  }
}
