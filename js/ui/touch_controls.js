/**
 * TouchControls — mobile / tablet ke liye virtual joystick + fire/look buttons.
 * ----------------------------------------------------------------------------
 *  PC keyboard/mouse par koi asar nahi (body.touch-on class ke bina DOM hidden).
 *  Enable kab hota hai (config.TOUCH.enabled):
 *    'auto'  -> coarse pointer (phone/tablet) par
 *    'on'    -> hamesha  |  'off' -> kabhi nahi
 *    URL override: ?touch=1  (force on, testing ke liye)  |  ?touch=0 (force off)
 *
 *  Controls:
 *    - Left joystick  : move (auto-sprint jab tak pura push)
 *    - Right drag     : look / aim
 *    - FIRE (hold)    : shoot       AIM (toggle) : ADS zoom
 *    - RELOAD / FRAG / SWAP / CAR / JUMP / CROUCH / PAUSE
 *
 *  Ye seedha `Input` ki state (keys, _lmb, _rmb, queues) update karta hai —
 *  isliye player, weapons, car sab PC jaisa hi kaam karte hain.
 * ----------------------------------------------------------------------------
 */
import { TOUCH } from '../config.js?v=13';

export class TouchControls {
  constructor(input, opts = {}) {
    this.input = input;
    this.opts = opts;             // { onPause, onResume }
    this.active = false;
    this.enabled = TouchControls.shouldEnable();
    this._stickId = null;
    this._lookId = null;
    this._lookX = 0;
    this._lookY = 0;
    this._stickCenter = { x: 0, y: 0 };
    this._stickR = 46;
    this._btnIds = new Map();
  }

  static shouldEnable() {
    try {
      const q = new URLSearchParams(location.search);
      if (q.get('touch') === '1') return true;
      if (q.get('touch') === '0') return false;
    } catch (e) { /* ignore */ }
    if (TOUCH.enabled === 'on') return true;
    if (TOUCH.enabled === 'off') return false;
    return !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
  }

  /** Start button ke baad call hota hai. */
  activate() {
    if (!this.enabled || this.active) return;
    this.active = true;
    this.input.touchMode = true;
    document.body.classList.add('touch-on');
    const ui = document.getElementById('touch-ui');
    if (ui) ui.classList.remove('hide');
    this._bind();
  }

  deactivate() {
    this.active = false;
    this.input.touchMode = false;
    document.body.classList.remove('touch-on');
    this._resetState();
    const ui = document.getElementById('touch-ui');
    if (ui) ui.classList.add('hide');
  }

  _resetState() {
    const inp = this.input;
    for (const k of ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ShiftLeft', 'KeyC']) inp.keys[k] = false;
    inp._lmb = false;
    inp._rmb = false;
    this._stickId = null;
    this._lookId = null;
    const knob = document.getElementById('touch-knob');
    if (knob) knob.style.transform = 'translate(-50%,-50%)';
    document.querySelectorAll('#touch-ui .tbtn.active').forEach((b) => b.classList.remove('active'));
  }

  _bind() {
    const $ = (id) => document.getElementById(id);
    const doc = document.documentElement;

    // ---- joystick ----
    const base = $('touch-stick');
    const knob = $('touch-knob');
    if (base) {
      const rect0 = () => base.getBoundingClientRect();
      base.addEventListener('pointerdown', (e) => {
        e.preventDefault(); e.stopPropagation();
        if (this._stickId !== null) return;
        this._stickId = e.pointerId;
        const r = rect0();
        this._stickCenter = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
        this._stickR = Math.max(28, r.width * 0.36);
        this._moveStick(e.clientX, e.clientY);
      });
    }
    window.addEventListener('pointermove', (e) => {
      if (!this.active) return;
      if (e.pointerId === this._stickId) { e.preventDefault(); this._moveStick(e.clientX, e.clientY); }
      else if (e.pointerId === this._lookId) {
        const dx = e.clientX - this._lookX, dy = e.clientY - this._lookY;
        this._lookX = e.clientX; this._lookY = e.clientY;
        this.look(dx, dy);
      }
    }, { passive: false });
    const endPointer = (e) => {
      if (!this.active) return;
      if (e.pointerId === this._stickId) {
        this._stickId = null;
        const inp = this.input;
        inp.keys['KeyW'] = inp.keys['KeyA'] = inp.keys['KeyS'] = inp.keys['KeyD'] = inp.keys['ShiftLeft'] = false;
        if (knob) knob.style.transform = 'translate(-50%,-50%)';
      } else if (e.pointerId === this._lookId) {
        this._lookId = null;
      }
      // button release (FIRE)
      const b = this._btnIds.get(e.pointerId);
      if (b) this._btnIds.delete(e.pointerId);
    };
    window.addEventListener('pointerup', endPointer);
    window.addEventListener('pointercancel', endPointer);

    // ---- look drag: canvas / khaali screen par (buttons & stick chhod kar) ----
    const onLookStart = (e) => {
      if (!this.active) return;
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      if (e.target && e.target.closest && e.target.closest('.tbtn, #touch-stick, #touch-top')) return;
      if (this._lookId !== null) return;
      this._lookId = e.pointerId;
      this._lookX = e.clientX; this._lookY = e.clientY;
      e.preventDefault();
    };
    document.getElementById('game').addEventListener('pointerdown', onLookStart);
    const lookLayer = $('touch-look');
    if (lookLayer) lookLayer.addEventListener('pointerdown', onLookStart);
    // mouse-drag fallback (desktop browser me ?touch=1 testing ke liye)
    doc.addEventListener('contextmenu', (e) => { if (this.active) e.preventDefault(); });

    // ---- buttons ----
    document.querySelectorAll('#touch-ui .tbtn').forEach((btn) => {
      const act = btn.getAttribute('data-touch');
      btn.addEventListener('pointerdown', (e) => {
        e.preventDefault(); e.stopPropagation();
        this._btnIds.set(e.pointerId, act);
        this._press(act, btn, true);
      });
      const up = (e) => {
        if (this._btnIds.get(e.pointerId) === act) {
          this._btnIds.delete(e.pointerId);
          this._press(act, btn, false);
        }
      };
      btn.addEventListener('pointerup', up);
      btn.addEventListener('pointercancel', up);
      btn.addEventListener('pointerleave', up);
      btn.addEventListener('click', (e) => { e.preventDefault(); });
    });

    window.addEventListener('blur', () => { if (this.active) this._resetState(); });
  }

  _moveStick(cx, cy) {
    const dx = cx - this._stickCenter.x, dy = cy - this._stickCenter.y;
    const R = this._stickR;
    const len = Math.hypot(dx, dy);
    const cl = len > R ? R / len : 1;
    const nx = (dx * cl) / R, ny = (dy * cl) / R;   // -1..1 (screen: y neeche = +)
    const knob = document.getElementById('touch-knob');
    if (knob) knob.style.transform = `translate(calc(-50% + ${nx * R}px), calc(-50% + ${ny * R}px))`;
    const mag = Math.min(1, Math.hypot(nx, ny));
    const inp = this.input;
    if (mag < TOUCH.joystickDeadzone) {
      inp.keys['KeyW'] = inp.keys['KeyA'] = inp.keys['KeyS'] = inp.keys['KeyD'] = inp.keys['ShiftLeft'] = false;
      return;
    }
    const dead = TOUCH.joystickDeadzone;
    const m = (mag - dead) / (1 - dead);
    const kx = (nx / (mag || 1)) * m, ky = (ny / (mag || 1)) * m;
    const th = 0.32;
    inp.keys['KeyW'] = ky < -th;
    inp.keys['KeyS'] = ky > th;
    inp.keys['KeyA'] = kx < -th;
    inp.keys['KeyD'] = kx > th;
    inp.keys['ShiftLeft'] = mag >= TOUCH.sprintAt;
  }

  look(dx, dy) {
    const k = this.input.sensitivity * TOUCH.lookSensitivity;
    this.input.yaw -= dx * k;
    this.input.pitch -= dy * k;
    const lim = Math.PI / 2 - 0.08;
    this.input.pitch = Math.max(-lim, Math.min(lim, this.input.pitch));
  }

  _press(act, btn, down) {
    const inp = this.input;
    switch (act) {
      case 'fire':
        inp._lmb = down;
        btn.classList.toggle('active', down);
        break;
      case 'aim':
        if (!down) break;
        inp._rmb = !inp._rmb;
        btn.classList.toggle('active', inp._rmb);
        break;
      case 'crouch':
        if (!down) break;
        inp.keys['KeyC'] = !inp.keys['KeyC'];
        btn.classList.toggle('active', !!inp.keys['KeyC']);
        break;
      case 'jump': if (down) inp._jumpQueued = true; break;
      case 'reload': if (down) inp._reloadQueued = true; break;
      case 'frag': if (down) inp._grenadeQueued = true; break;
      case 'swap': if (down) inp._weaponCycle = 1; break;
      case 'car': if (down) inp._interactQueued = true; break;
      case 'pause': if (down && this.opts.onPause) this.opts.onPause(); break;
      default: break;
    }
  }

  /** Game pause / overlay state ke saath sync (paused me input stuck na ho). */
  setPaused(paused) {
    if (!this.active) return;
    if (paused) {
      const inp = this.input;
      for (const k of ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ShiftLeft']) inp.keys[k] = false;
      inp._lmb = false;
      this._stickId = null;
      this._lookId = null;
      this._btnIds.clear();
      document.querySelectorAll('#touch-ui .tbtn.active').forEach((b) => b.classList.remove('active'));
      const knob = document.getElementById('touch-knob');
      if (knob) knob.style.transform = 'translate(-50%,-50%)';
    }
  }
}
