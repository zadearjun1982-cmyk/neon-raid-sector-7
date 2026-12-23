import * as THREE from 'three';
import { VEHICLE, PROPS } from '../config.js?v=13';

/**
 * CarSystem — procedural neon sports car + arcade driving.
 *
 *  - Player gaadi ke paas jaakar 'E' dabata hai -> chadhta hai, dobara 'E' -> utarta hai.
 *  - Arcade physics: throttle / brake / reverse / steering / handbrake drift / boost.
 *  - AABB collision (buildings), ground follow, body roll + pitch feel.
 *  - Engine loop (Web Audio) RPM ke saath pitch badalta hai; neon headlights + underglow.
 *  - Drive karte waqt chase-camera, aur WeaponSystem.vehicleMode se drive-by firing chalu.
 */

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/* ---------------- palette ---------------- */
const PAINT = 0xe0226b;   // hot neon sports-car paint
const NEON = 0x22e3ff;    // cyan trim / underglow
const GLASS = 0x090c12;

export class CarSystem {
  constructor(scene, player, camera, audio, city, input) {
    this.scene = scene;
    this.player = player;
    this.camera = camera;
    this.audio = audio;
    this.city = city;
    this.input = input;

    this.driving = false;
    this.near = false;               // player paas hai?

    // ---- physics state ----
    this.position = new THREE.Vector3(0, 0, 30);
    this.velocity = new THREE.Vector3();
    this.heading = Math.PI;
    this.steer = 0;
    this.speed = 0;                  // signed forward speed (m/s)
    this.boost = false;
    this._wheelSpin = 0;
    this._hitCd = 0;
    this._ramCd = 0;
    this._engine = null;             // audio loop handle

    // ---- Phase 4: vehicle combat ----
    this.health = PROPS.carHealth;
    this.maxHealth = PROPS.carHealth;
    this.wrecked = false;
    this.enemies = null;             // main.js set karta hai (ramming)
    this.fx = null;                  // WorldFX (smoke / scorch)
    this.onWreck = null;             // (pos) => {} — main.js blast hook
    this._smokeT = 0;

    // tuning
    this.maxSpeed = VEHICLE.maxSpeed;
    this.enginePower = VEHICLE.enginePower;
    this.brakePower = VEHICLE.brakePower;
    this.reverseMax = VEHICLE.reverseMax;
    this.drag = VEHICLE.drag;
    this.steerMax = VEHICLE.steerMax;
    this.steerRate = VEHICLE.steerRate;
    this.turnRate = VEHICLE.turnRate;
    this.grip = VEHICLE.grip;
    this.gripDrift = VEHICLE.gripDrift;
    this.radius = VEHICLE.radius;

    this._fwd = new THREE.Vector3();
    this._right = new THREE.Vector3();
    this._tmp = new THREE.Vector3();
    this._tmp2 = new THREE.Vector3();
    this._wheelRay = new THREE.Raycaster();
  }

  /* ---------------- construction ---------------- */

  build() {
    const g = new THREE.Group();
    g.position.copy(this.position);
    g.rotation.y = this.heading;
    this.scene.add(g);
    this.group = g;

    // body root (visual roll/pitch isi par)
    const body = new THREE.Group();
    g.add(body);
    this.body = body;

    const paint = new THREE.MeshStandardMaterial({ color: PAINT, metalness: 0.85, roughness: 0.28, envMapIntensity: 1.35 });
    const trim = new THREE.MeshStandardMaterial({ color: 0x0b0d13, metalness: 0.7, roughness: 0.5 });
    const glass = new THREE.MeshStandardMaterial({ color: GLASS, metalness: 0.6, roughness: 0.06 });
    const neon = new THREE.MeshStandardMaterial({ color: 0x061a20, emissive: NEON, emissiveIntensity: 3.2, roughness: 0.4, metalness: 0.2 });
    const rimMat = new THREE.MeshStandardMaterial({ color: 0xc4ccd6, metalness: 0.95, roughness: 0.28 });

    const box = (w, h, d, x, y, z, mat, parent) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
      m.position.set(x, y, z);
      m.castShadow = true;
      (parent || body).add(m);
      return m;
    };

    // main chassis (low + wide)
    box(2.0, 0.5, 4.4, 0, 0.6, 0, paint);
    // lower skirt / splitter
    box(2.05, 0.22, 4.0, 0, 0.36, 0, trim);
    // hood (front, tapered)
    const hood = box(1.86, 0.26, 1.5, 0, 0.86, 1.35, paint);
    hood.rotation.x = -0.07;
    // rear deck
    const deck = box(1.9, 0.28, 1.4, 0, 0.9, -1.35, paint);
    deck.rotation.x = 0.05;

    // cabin
    const cabin = box(1.6, 0.55, 1.9, 0, 1.06, -0.15, paint);
    cabin.rotation.x = 0.0;
    // windshield + rear glass (dark)
    const ws = box(1.42, 0.5, 0.12, 0, 1.05, 0.82, glass);
    ws.rotation.x = 0.5;
    const rg = box(1.4, 0.42, 0.12, 0, 1.05, -1.06, glass);
    rg.rotation.x = -0.5;
    // roof strip
    box(1.5, 0.07, 1.5, 0, 1.34, -0.15, paint);

    // side neon trim lines
    box(0.06, 0.06, 3.9, 1.0, 0.62, 0, neon);
    box(0.06, 0.06, 3.9, -1.0, 0.62, 0, neon);

    // rear spoiler
    box(1.7, 0.1, 0.5, 0, 1.2, -2.05, trim);
    box(0.12, 0.34, 0.12, 0.72, 1.02, -2.0, trim);
    box(0.12, 0.34, 0.12, -0.72, 1.02, -2.0, trim);

    // headlight lenses + taillights
    const lens = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff2d6, emissiveIntensity: 3.4, roughness: 0.3, toneMapped: true });
    const tail = new THREE.MeshStandardMaterial({ color: 0x330008, emissive: 0xff1030, emissiveIntensity: 3.0, roughness: 0.4, toneMapped: true });
    box(0.5, 0.2, 0.14, 0.66, 0.8, 2.14, lens);
    box(0.5, 0.2, 0.14, -0.66, 0.8, 2.14, lens);
    box(0.55, 0.16, 0.1, 0.64, 0.92, -2.16, tail);
    box(0.55, 0.16, 0.1, -0.64, 0.92, -2.16, tail);
    // brake light bar
    box(1.3, 0.07, 0.08, 0, 1.02, -2.16, tail);

    // neon underglow slab + a soft light pool under car
    const under = box(1.7, 0.05, 3.6, 0, 0.24, 0, neon);
    this._underglow = new THREE.PointLight(NEON, 14, 9, 2);
    this._underglow.position.set(0, 0.2, 0);
    g.add(this._underglow);

    // ---- wheels ----
    this.wheels = [];
    const tire = new THREE.MeshStandardMaterial({ color: 0x0a0b0e, roughness: 0.95, metalness: 0.05 });
    const mk = (x, z, front) => {
      const wg = new THREE.Group();
      wg.position.set(x, 0.4, z);
      wg.rotation.order = 'YXZ';       // steer (Y) phir spin (X)
      const t = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 0.3, 16), tire);
      t.rotation.z = Math.PI / 2;      // axle ko X par align
      t.castShadow = true;
      wg.add(t);
      const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.32, 10), rimMat);
      rim.rotation.z = Math.PI / 2;
      wg.add(rim);
      body.add(wg);
      this.wheels.push({ g: wg, front });
    };
    mk(1.0, 1.45, true);
    mk(-1.0, 1.45, true);
    mk(1.02, -1.5, false);
    mk(-1.02, -1.5, false);

    // ---- headlight spotlights (beam ahead) ----
    const ahead = new THREE.Object3D();
    ahead.position.set(0, 0.5, 30);
    g.add(ahead);
    this.headlights = [];
    for (const sx of [0.6, -0.6]) {
      const s = new THREE.SpotLight(0xfff0d0, 22, 70, 0.55, 0.45, 1.6);
      s.position.set(sx, 0.85, 2.0);
      s.target = ahead;
      s.castShadow = false;
      g.add(s);
      g.add(s.target);
      this.headlights.push(s);
    }

    // ---- wreck shell (charred body — jab gaadi phat jaati hai tab dikhta hai) ----
    const wreck = new THREE.Group();
    wreck.visible = false;
    const charMat = new THREE.MeshStandardMaterial({ color: 0x14141a, metalness: 0.45, roughness: 0.92 });
    const wb = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.62, 4.3), charMat);
    wb.position.y = 0.6;
    wreck.add(wb);
    const wc = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.46, 1.9), charMat);
    wc.position.set(0, 1.04, -0.15);
    wreck.add(wc);
    const wg = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.08, 0.5), charMat);
    wg.position.set(0, 1.22, -2.0);
    wreck.add(wg);
    g.add(wreck);
    this.wreckGroup = wreck;

    // ---- player "seat" gun-mount hint (player group isi par sync hota hai) ----
    this.seatOffset = new THREE.Vector3(0, 0.32, 0.35);
  }

  /* ---------------- vehicle combat (Phase 4) ---------------- */

  /** Car ko damage pahunchao (collision / blast). 0 par wreck + blast. */
  damageCar(dmg) {
    if (this.wrecked || dmg <= 0) return;
    this.health = Math.max(0, this.health - dmg);
    if (this.health <= 0) this._wreck();
  }

  /** Wrecked car wapas showroom condition me (mission begin / retry par). */
  repair() {
    this.wrecked = false;
    this.health = this.maxHealth;
    if (this.body) this.body.visible = true;
    if (this.wreckGroup) this.wreckGroup.visible = false;
    if (this.headlights) for (const s of this.headlights) s.intensity = 22;
    if (this._underglow) this._underglow.intensity = 14;
    this._smokeT = 0;
  }

  _wreck() {
    if (this.wrecked) return;
    this.wrecked = true;
    this.health = 0;
    const pos = this.position.clone();

    // driver ko bahar phenko + halka blast damage
    if (this.driving) {
      this.driving = false;
      this.velocity.set(0, 0, 0);
      this.steer = 0;
      this._stopEngine();
      const right = this._right.set(Math.cos(this.heading), 0, -Math.sin(this.heading));
      const px = this.position.x + right.x * 2.6;
      const pz = this.position.z + right.z * 2.6;
      this.player.exitVehicle();
      this.player.position.set(px, this.city.groundHeightAt(px, pz), pz);
      this.player.group.position.copy(this.player.position);
      this.player._camInit = false;
      this.input.yaw = this.heading;
      this.input.pitch = -0.12;
      this.player.takeDamage(PROPS.wreckPlayerDamage, { weapon: 'wreck' });
    }

    this.body.visible = false;
    if (this.wreckGroup) this.wreckGroup.visible = true;
    if (this.headlights) for (const s of this.headlights) s.intensity = 0;
    if (this._underglow) this._underglow.intensity = 0;

    this.audio?.play('boom', { volume: 0.8, rate: 0.68 });
    this.fx?.scorch(pos, PROPS.wreckExplosionRadius);
    // smoke burst
    for (let i = 0; i < 8; i++) {
      this.fx?.smoke(this._tmp.set(pos.x + (Math.random() - 0.5) * 1.6, pos.y + 1.0 + Math.random() * 0.6, pos.z + (Math.random() - 0.5) * 1.6),
        { dark: true, size: 1.3, life: 1.8, alpha: 0.62, up: 2.2 });
    }
    // blast enemies ke upar (player ko alag damage upar mila)
    this.onWreck?.(pos);
  }

  /** Driving ke waqt dushmanon ko ram karo (tez speed par). */
  _ram() {
    const list = this.enemies && this.enemies.enemies;
    if (!list || this.wrecked || this._ramCd > 0) return;
    const sp = Math.abs(this.speed);
    if (sp < PROPS.ramSpeed) return;
    const r = PROPS.ramRadius + 0.7;
    const vx = this.velocity.x, vz = this.velocity.z;
    for (let i = 0; i < list.length; i++) {
      const e = list[i];
      if (e.dead || e.flying) continue;
      const dx = e.position.x - this.position.x, dz = e.position.z - this.position.z;
      if (dx * dx + dz * dz > r * r) continue;
      if (dx * vx + dz * vz < 0) continue;              // sirf aage ki taraf
      const dmg = PROPS.ramDamage * clamp(sp / 10, 0.6, 2.2);
      this._ramCd = 0.22;
      this.player.addShake?.(0.3);
      this.audio?.play('carHit', { volume: 0.45, rate: 1.1 });
      e.takeDamage(dmg, e.position.clone(), { weapon: 'vehicle', weaponName: 'NEON GT', headshot: false, ram: true });
      break;
    }
  }

  _updateSmoke(dt) {
    const ratio = this.health / this.maxHealth;
    if (!this.wrecked && ratio >= 0.45) { this._smokeT = 0; return; }
    this._smokeT -= dt;
    if (this._smokeT > 0) return;
    const heavy = this.wrecked || ratio < 0.2;
    this._smokeT = heavy ? 0.075 : 0.16;
    this.fx?.smoke(
      this._tmp.set(this.position.x + (Math.random() - 0.5) * 0.5, this.position.y + 1.05, this.position.z - Math.sin(this.heading) * 1.2 + (Math.random() - 0.5) * 0.4),
      { dark: heavy, size: heavy ? 0.95 : 0.65, life: heavy ? 1.5 : 1.0, alpha: heavy ? 0.55 : 0.34, up: 1.7 }
    );
  }

  /* ---------------- enter / exit ---------------- */

  get _nearEnough() {
    const dx = this.player.position.x - this.position.x;
    const dz = this.player.position.z - this.position.z;
    return Math.hypot(dx, dz) < 4.6;
  }

  enter() {
    if (this.driving || this.player.dead) return;
    if (this.wrecked) { this.audio?.play('empty', { volume: 0.4, rate: 0.7 }); return; }
    this.driving = true;
    this.player.enterVehicle();
    this.input.consumeJump();       // pending jump clear
    this.audio?.play('carEnter', { volume: 0.5 });
    this._startEngine();
  }

  exit() {
    if (!this.driving) return;
    this.driving = false;
    this.velocity.set(0, 0, 0);
    this.steer = 0;
    this._stopEngine();

    // player ko gaadi ke bagal me utaro
    const right = this._right.set(Math.cos(this.heading), 0, -Math.sin(this.heading));
    const px = this.position.x + right.x * 2.3;
    const pz = this.position.z + right.z * 2.3;
    this.player.exitVehicle();
    this.player.position.set(px, this.city.groundHeightAt(px, pz), pz);
    this.player.group.position.copy(this.player.position);
    this.player._camInit = false;

    // camera orientation gaadi se continue kare
    this.input.yaw = this.heading;
    this.input.pitch = -0.12;
    this.audio?.play('carEnter', { volume: 0.45, rate: 0.9 });
  }

  /* ---------------- engine audio ---------------- */

  _startEngine() {
    if (!this.audio || this._engine) return;
    this._engine = this.audio.play('engine', { volume: 0.0, loop: true, rate: 0.6 });
  }

  _stopEngine() {
    if (this._engine) {
      try { this._engine.src.stop(); } catch (e) { /* already stopped */ }
      this._engine = null;
    }
  }

  _updateEngineAudio() {
    if (!this._engine) return;
    const ratio = clamp(Math.abs(this.speed) / this.maxSpeed, 0, 1);
    this._engine.src.playbackRate.value = 0.62 + ratio * 1.9 + (this.boost ? 0.2 : 0);
    const target = 0.16 + ratio * 0.42;
    // smooth gain
    const gain = this._engine.gain.gain;
    gain.value += (target - gain.value) * 0.12;
  }

  /* ---------------- update ---------------- */

  update(dt, input) {
    if (this._hitCd > 0) this._hitCd -= dt;
    if (this._ramCd > 0) this._ramCd -= dt;

    if (this.driving) {
      if (input.consumeInteract() || this.player.dead) { this.exit(); }
      else {
        this._physics(dt, input);
        this._syncVisual(dt);
        this._seatPlayer();
        this._chaseCamera(dt);
        this._updateEngineAudio();
        this._updateSmoke(dt);
        return;
      }
    }

    // ---- parked: enter detection ----
    this.near = this._nearEnough && !this.wrecked;
    if (this.near && input.consumeInteract()) this.enter();
    this._updateEngineAudio();
    this._updateSmoke(dt);
  }

  _physics(dt, input) {
    const keys = input.keys;
    const fwd = this._fwd.set(Math.sin(this.heading), 0, Math.cos(this.heading));
    const right = this._right.set(Math.cos(this.heading), 0, -Math.sin(this.heading));

    const throttle = (keys['KeyW'] ? 1 : 0) - (keys['KeyS'] ? 1 : 0);
    const steerInput = (keys['KeyA'] ? 1 : 0) - (keys['KeyD'] ? 1 : 0);
    const handbrake = !!keys['Space'];
    const boost = !!(keys['ShiftLeft'] || keys['ShiftRight']);
    this.boost = boost && throttle > 0;

    let forwardSpeed = this.velocity.dot(fwd);

    // ---- engine / brake ----
    let accel = 0;
    if (throttle > 0) {
      accel = this.enginePower * (this.boost ? VEHICLE.boostMul : 1) * (1 - clamp(Math.abs(forwardSpeed) / this.maxSpeed, 0, 1));
    } else if (throttle < 0) {
      accel = forwardSpeed > 0.4 ? -this.brakePower : -this.enginePower * VEHICLE.reversePowerMul;
    }
    this.velocity.addScaledVector(fwd, accel * dt);

    // ---- steering ----
    const absFwd = Math.abs(forwardSpeed);
    const speedRatio = clamp(absFwd / 12, 0, 1);
    const steerTarget = steerInput * this.steerMax * (1 - 0.42 * clamp(absFwd / this.maxSpeed, 0, 1));
    this.steer = THREE.MathUtils.damp(this.steer, steerTarget, this.steerRate, dt);
    const dirSign = forwardSpeed < -0.3 ? -1 : 1;
    this.heading += this.steer * this.turnRate * speedRatio * dirSign * dt;

    // ---- lateral grip (handbrake => drift) ----
    const lateral = this._tmp.copy(right).multiplyScalar(this.velocity.dot(right));
    const gripK = handbrake ? this.gripDrift : this.grip;
    this.velocity.addScaledVector(lateral, -clamp(gripK * dt, 0, 1));

    // ---- drag + rolling resistance ----
    forwardSpeed = this.velocity.dot(fwd);
    this.velocity.addScaledVector(fwd, -forwardSpeed * this.drag * dt);
    if (throttle === 0) this.velocity.multiplyScalar(1 - clamp(1.3 * dt, 0, 1));
    if (handbrake) this.velocity.multiplyScalar(1 - clamp(2.4 * dt, 0, 1));

    // ---- clamp speed ----
    const cap = this.maxSpeed * (this.boost ? VEHICLE.boostMul : 1);
    const sp = this.velocity.length();
    if (sp > cap) this.velocity.multiplyScalar(cap / sp);
    if (sp < 0.02) this.velocity.set(0, 0, 0);

    // reverse cap
    forwardSpeed = this.velocity.dot(fwd);
    if (forwardSpeed < -this.reverseMax) this.velocity.addScaledVector(fwd, -this.reverseMax - forwardSpeed);
    this.speed = forwardSpeed;

    // ---- integrate ----
    this.position.addScaledVector(this.velocity, dt);

    // ---- collisions + bounds + ground ----
    const hit = this._resolve();
    const impact = Math.abs(this.speed);
    if (hit && impact > 5 && this._hitCd <= 0) {
      this._hitCd = 0.35;
      this.audio?.play('carHit', { volume: 0.5, rate: 0.85 + Math.random() * 0.2 });
      // tez collision → body damage + shake + sparks
      if (impact > PROPS.crashSpeed) {
        const dmg = (impact - PROPS.crashSpeed) * PROPS.crashDamageMul + 4;
        this.damageCar(dmg);
        this.player.addShake?.(Math.min(0.8, 0.22 + dmg * 0.02));
        for (let k = 0; k < 4; k++) {
          this.fx?.smoke(this._tmp2.set(this.position.x + fwd.x * 2.0 + (Math.random() - 0.5), this.position.y + 0.8, this.position.z + fwd.z * 2.0 + (Math.random() - 0.5)),
            { size: 0.5, life: 0.6, alpha: 0.4, up: 1.2 });
        }
      }
    }
    const b = this.city.bounds - 1.5;
    this.position.x = clamp(this.position.x, -b, b);
    this.position.z = clamp(this.position.z, -b, b);
    this.position.y = this.city.groundHeightAt(this.position.x, this.position.z);
    // ramming (dushman kaat do)
    this._ram();
  }

  _resolve() {
    const p = this.position;
    const r = this.radius;
    const feet = p.y + 0.15, head = p.y + 1.2;
    let hit = false;
    const cols = this.city.colliders;
    for (let i = 0; i < cols.length; i++) {
      const c = cols[i];
      if (head < c.min.y || feet > c.max.y) continue;
      const minx = c.min.x - r, maxx = c.max.x + r;
      const minz = c.min.z - r, maxz = c.max.z + r;
      if (p.x <= minx || p.x >= maxx || p.z <= minz || p.z >= maxz) continue;
      const dxl = p.x - minx, dxr = maxx - p.x, dzl = p.z - minz, dzr = maxz - p.z;
      const m = Math.min(dxl, dxr, dzl, dzr);
      if (m === dxl) { p.x = minx; if (this.velocity.x > 0) this.velocity.x = 0; }
      else if (m === dxr) { p.x = maxx; if (this.velocity.x < 0) this.velocity.x = 0; }
      else if (m === dzl) { p.z = minz; if (this.velocity.z > 0) this.velocity.z = 0; }
      else { p.z = maxz; if (this.velocity.z < 0) this.velocity.z = 0; }
      hit = true;
    }
    return hit;
  }

  _syncVisual(dt) {
    this.group.position.copy(this.position);
    this.group.rotation.y = this.heading;

    // wheels: spin + steer
    const spin = (this.speed / 0.4) * dt;
    this._wheelSpin += spin;
    for (let i = 0; i < this.wheels.length; i++) {
      const w = this.wheels[i];
      w.g.rotation.x = this._wheelSpin;
      if (w.front) w.g.rotation.y = this.steer;
    }

    // body roll + pitch feel
    const lateralA = this.velocity.dot(this._right);
    const targetRoll = clamp(-this.steer * 0.10 * clamp(Math.abs(this.speed) / 10, 0, 1) - lateralA * 0.006, -0.12, 0.12);
    const targetPitch = clamp(-this.speed * 0.0022, -0.05, 0.05);
    this.body.rotation.z = THREE.MathUtils.damp(this.body.rotation.z, targetRoll, 8, dt);
    this.body.rotation.x = THREE.MathUtils.damp(this.body.rotation.x, targetPitch, 8, dt);

    // underglow subtle pulse
    this._underglow.intensity = 12 + Math.sin(performance.now() * 0.004) * 3 + clamp(Math.abs(this.speed) / this.maxSpeed, 0, 1) * 8;
  }

  _seatPlayer() {
    const seat = this._tmp2.copy(this.position).addScaledVector(this._fwd, this.seatOffset.z);
    seat.y = this.position.y + this.seatOffset.y;
    this.player.syncToVehicle(seat, this.heading);
  }

  _chaseCamera(dt) {
    const fwd = this._fwd.set(Math.sin(this.heading), 0, Math.cos(this.heading));
    const back = this._tmp.copy(fwd).multiplyScalar(-7.4);
    const desired = this._tmp2.copy(this.position).add(back);
    desired.y = this.position.y + 3.1;

    this.camera.position.lerp(desired, 1 - Math.exp(-8 * dt));

    const look = this._tmp.copy(this.position).addScaledVector(fwd, 18);
    look.y = this.position.y + 1.3;
    this.camera.lookAt(look);
    this.player._applyShake?.(dt, this.camera, 0.9);

    // speed-based FOV punch
    const ratio = clamp(Math.abs(this.speed) / this.maxSpeed, 0, 1);
    const targetFov = 62 + ratio * 12;
    if (Math.abs(this.camera.fov - targetFov) > 0.06) {
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 6, dt);
      this.camera.updateProjectionMatrix();
    }
  }
}
