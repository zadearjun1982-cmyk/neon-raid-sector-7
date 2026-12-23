/**
 * Input — keyboard + pointer-lock mouse look.
 * yaw/pitch camera ke liye, aur move() WASD vector deta hai.
 */
export class Input {
  constructor(dom) {
    this.dom = dom;
    this.keys = Object.create(null);
    this.yaw = 0;
    this.pitch = -0.12;
    this.sensitivity = 0.0022;
    this.locked = false;
    this.touchMode = false;        // mobile touch controls active (pointer lock ki zaroorat nahi)
    this._jumpQueued = false;
    this._onLockChange = null;

    // ---- combat input ----
    this._lmb = false;
    this._rmb = false;
    this._reloadQueued = false;
    this._interactQueued = false;   // E — vehicle enter/exit
    this._grenadeQueued = false;    // G — frag grenade
    this._weaponSlot = 0;           // 1..6 — direct weapon select
    this._weaponCycle = 0;          // +1/-1 — Q / mouse wheel
    this._recoverPitch = 0;   // recoil jo dheere-dheere apni jagah wapas aata hai
    this._recoverYaw = 0;

    // keyboard
    window.addEventListener('keydown', (e) => {
      this.keys[e.code] = true;
      if (e.code === 'Space') { this._jumpQueued = true; e.preventDefault(); }
      if (e.code === 'KeyR') this._reloadQueued = true;
      if (e.code === 'KeyE') this._interactQueued = true;
      if (e.code === 'KeyG') this._grenadeQueued = true;
      if (e.code === 'KeyQ') this._weaponCycle = 1;
      if (e.code.startsWith('Digit')) {
        const n = parseInt(e.code.slice(5), 10);
        if (n >= 1 && n <= 6) this._weaponSlot = n;
      }
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
    });
    window.addEventListener('keyup', (e) => { this.keys[e.code] = false; });

    // mouse wheel = weapon cycle (sirf pointer-locked state me)
    window.addEventListener('wheel', (e) => {
      if (!this.locked) return;
      const d = Math.sign(e.deltaY);
      if (d) this._weaponCycle = d;
    }, { passive: true });

    // mouse look (sirf jab pointer lock ho)
    window.addEventListener('mousemove', (e) => {
      if (!this.locked) return;
      this.yaw -= e.movementX * this.sensitivity;
      this.pitch -= e.movementY * this.sensitivity;
      const lim = Math.PI / 2 - 0.08;
      this.pitch = Math.max(-lim, Math.min(lim, this.pitch));
    });

    document.addEventListener('pointerlockchange', () => {
      this.locked = document.pointerLockElement === this.dom;
      if (!this.locked) { this._lmb = false; this._rmb = false; }
      if (this._onLockChange) this._onLockChange(this.locked);
    });
    document.addEventListener('pointerlockerror', () => { this.locked = false; });

    // ---- combat mouse (LMB fire, RMB aim) ----
    window.addEventListener('mousedown', (e) => {
      if (!this.locked) return;
      if (e.button === 0) this._lmb = true;
      if (e.button === 2) this._rmb = true;
    });
    window.addEventListener('mouseup', (e) => {
      if (e.button === 0) this._lmb = false;
      if (e.button === 2) this._rmb = false;
    });
    window.addEventListener('blur', () => { this._lmb = false; this._rmb = false; });
    this.dom.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  onLockChange(cb) { this._onLockChange = cb; }

  requestLock() {
    if (this.touchMode) { this.locked = true; return; }
    const p = this.dom.requestPointerLock();
    if (p && typeof p.catch === 'function') p.catch(() => {});
  }

  /** Touch mode enter/exit (TouchControls calls ye). */
  setTouchMode(on) {
    this.touchMode = !!on;
    this.locked = this.touchMode;
  }

  /** WASD -> normalized local move vector {x: strafe, z: forward} */
  move() {
    let x = 0, z = 0;
    if (this.keys['KeyW']) z += 1;
    if (this.keys['KeyS']) z -= 1;
    if (this.keys['KeyA']) x -= 1;
    if (this.keys['KeyD']) x += 1;
    const len = Math.hypot(x, z);
    if (len > 1) { x /= len; z /= len; }
    return { x, z };
  }

  get sprinting() { return !!this.keys['ShiftLeft'] || !!this.keys['ShiftRight']; }
  get crouching() { return !!this.keys['KeyC'] || !!this.keys['ControlLeft']; }
  get firing() { return this._lmb; }
  get aiming() { return this._rmb; }
  get handbrake() { return !!this.keys['Space']; }

  consumeJump() {
    if (this._jumpQueued) { this._jumpQueued = false; return true; }
    return false;
  }

  consumeReload() {
    if (this._reloadQueued) { this._reloadQueued = false; return true; }
    return false;
  }

  consumeInteract() {
    if (this._interactQueued) { this._interactQueued = false; return true; }
    return false;
  }

  consumeGrenade() {
    if (this._grenadeQueued) { this._grenadeQueued = false; return true; }
    return false;
  }

  consumeWeaponSlot() {
    const n = this._weaponSlot;
    this._weaponSlot = 0;
    return n;
  }

  consumeWeaponCycle() {
    const n = this._weaponCycle;
    this._weaponCycle = 0;
    return n;
  }

  /** Weapon fire hone par recoil kick: view upar + halka random side me. */
  addRecoil(pitchKick, yawKick) {
    const lim = Math.PI / 2 - 0.08;
    const next = Math.max(-lim, Math.min(lim, this.pitch + pitchKick));
    this._recoverPitch += next - this.pitch;
    this.pitch = next;
    this.yaw += yawKick;
    this._recoverYaw += yawKick;
  }

  /** Recoil recovery — har frame thoda wapas apni aim par. */
  update(dt) {
    const k = 1 - Math.exp(-9 * dt);
    if (this._recoverPitch !== 0) {
      const d = this._recoverPitch * k;
      this.pitch -= d; this._recoverPitch -= d;
      if (Math.abs(this._recoverPitch) < 1e-4) this._recoverPitch = 0;
    }
    if (this._recoverYaw !== 0) {
      const d = this._recoverYaw * k;
      this.yaw -= d; this._recoverYaw -= d;
      if (Math.abs(this._recoverYaw) < 1e-4) this._recoverYaw = 0;
    }
  }

  reset() {
    this.keys = Object.create(null);
    this._jumpQueued = false;
    this._lmb = false;
    this._rmb = false;
    this._reloadQueued = false;
    this._interactQueued = false;
    this._grenadeQueued = false;
    this._weaponSlot = 0;
    this._weaponCycle = 0;
  }
}
