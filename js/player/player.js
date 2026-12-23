import * as THREE from 'three';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { PLAYER } from '../config.js?v=13';

/** Character model ka yaw offset (Kenney models +Z ki taraf face karte hain). */
const MODEL_YAW = 0;

/**
 * Kenney animation GLBs me pehla clip "0.Targeting Pose" (0 duration, T-pose bind)
 * hota hai aur asli animation uske baad aati hai. Isliye sabse lambi clip chuno.
 */
function bestClip(clips) {
  let best = null;
  for (const c of clips) if (!best || c.duration > best.duration) best = c;
  return best;
}

/**
 * Skinned character ki asli (skinning ke baad ki) height. Box3.setFromObject
 * skinned mesh par galat (pre-animation) box deta hai, isliye geometry ke
 * bounding box se seedha height nikalte hain.
 */
function skinnedRawHeight(root) {
  let h = 0;
  root.traverse((o) => {
    if (o.isSkinnedMesh && o.geometry) {
      if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
      const bb = o.geometry.boundingBox;
      if (bb) h = Math.max(h, bb.max.y - bb.min.y);
    }
  });
  return h;
}

function angleLerp(a, b, t) {
  let d = ((b - a) % (Math.PI * 2) + Math.PI * 3) % (Math.PI * 2) - Math.PI;
  return a + d * t;
}

/**
 * Player — third-person character: movement, gravity, jump, crouch, collision,
 * animations aur smart follow-camera (jo deewar me ghusne se bachta hai).
 */
export class Player {
  constructor(scene, assets, city, engine) {
    this.scene = scene;
    this.assets = assets;
    this.city = city;
    this.engine = engine;

    this.position = new THREE.Vector3(PLAYER.spawn.x, 0.32, PLAYER.spawn.z);
    this.velocity = new THREE.Vector3();
    this.radius = PLAYER.radius;
    this.height = PLAYER.height;

    this.onGround = false;
    this.crouching = false;
    this.aiming = false;
    this.mode = 'IDLE';
    this.speed = 0;
    this.facing = Math.PI;
    this.inVehicle = false;   // driving ke waqt normal movement/camera band

    // ---- health / damage ----
    this.maxHealth = PLAYER.maxHealth;
    this.health = PLAYER.maxHealth;
    this.armor = 0;          // ballistic armor (config.PLAYER.armorAbsorb hissa absorb karta hai)
    this.armorMax = PLAYER.armorMax;
    this.dead = false;
    this.hurtT = 0;          // damage feedback timer (vignette)
    this.shake = 0;          // camera trauma (0..1.2) — firing / explosions / hits
    this._shakeT = 0;
    this.deathT = 0;
    this._regenDelay = 0;
    this.onDamaged = null;   // (health, maxHealth) => {}
    this.onDeath = null;     // () => {}

    this.mixer = null;
    this.actions = {};
    this.current = null;

    this._stepTimer = 0;
    this._camInit = false;
    this._ray = new THREE.Raycaster();

    this.audio = null; // main.js set karega

    this.group = new THREE.Group();
    this.group.position.copy(this.position);
    scene.add(this.group);
  }

  build() {
    const key = 'characters/character-medium';
    if (this.assets.has(key)) {
      const root = SkeletonUtils.clone(this.assets.get(key));
      root.traverse((o) => {
        if (o.isMesh) {
          o.castShadow = true;
          o.receiveShadow = true;
          if (o.isSkinnedMesh) o.frustumCulled = false;
        }
      });
      const rawH = skinnedRawHeight(root);
      let s;
      if (rawH > 0.01) {
        s = this.height / rawH;
        root.scale.setScalar(s);
        root.position.y = 0;
      } else {
        const box = new THREE.Box3().setFromObject(root);
        const size = new THREE.Vector3();
        box.getSize(size);
        s = this.height / (size.y || 1);
        root.scale.setScalar(s);
        root.position.y = -box.min.y * s;
      }
      this.group.add(root);
      this.model = root;
      this._setupAnimations();
    } else {
      // fallback: neon capsule
      const mesh = new THREE.Mesh(
        new THREE.CapsuleGeometry(0.35, this.height - 0.7, 6, 14),
        new THREE.MeshStandardMaterial({ color: 0x22e3ff, emissive: 0x0a3a44, roughness: 0.4, metalness: 0.3 })
      );
      mesh.position.y = this.height / 2;
      mesh.castShadow = true;
      this.group.add(mesh);
      this.model = mesh;
    }
  }

  _setupAnimations() {
    const map = { idle: 'characters/anim_idle', walk: 'characters/anim_walk', run: 'characters/anim_run', jump: 'characters/anim_jump', crouch: 'characters/anim_crouch', death: 'characters/anim_death' };
    const mixer = new THREE.AnimationMixer(this.model);
    let found = 0;
    for (const name in map) {
      const k = map[name];
      if (!this.assets.has(k)) continue;
      const clips = this.assets.clips(k);
      const clip = bestClip(clips);
      if (!clip) continue;
      const action = mixer.clipAction(clip);
      action.enabled = true;
      this.actions[name] = action;
      found++;
    }
    if (found) {
      this.mixer = mixer;
      this._play('idle', 0);
    } else {
      console.warn('[Player] Animation clips nahi mili — static model use ho raha hai.');
    }
  }

  _play(name, fade = 0.22) {
    const next = this.actions[name];
    if (!next || this.current === next) return;
    next.reset();
    next.setEffectiveTimeScale(1);
    next.setEffectiveWeight(1);
    next.play();
    if (fade > 0) {
      next.fadeIn(fade);
      if (this.current) this.current.fadeOut(fade);
    } else if (this.current) {
      this.current.stop();
    }
    this.current = next;
  }

  update(dt, input, camera) {
    // ---- dead: sirf death animation + camera ----
    if (this.dead) {
      this.deathT += dt;
      if (this.mixer) this.mixer.update(dt);
      this._updateDeathCamera(dt, camera);
      return;
    }

    // ---- driving: car system player ko seat par sync karta hai ----
    if (this.inVehicle) {
      if (this.mixer) this.mixer.update(dt);
      return;
    }

    // ---- damage feedback + slow regen ----
    if (this.hurtT > 0) this.hurtT -= dt;
    if (this.shake > 0) this.shake = Math.max(0, this.shake - dt * 1.9);
    if (this.health < this.maxHealth) {
      this._regenDelay -= dt;
      if (this._regenDelay <= 0) {
        this.health = Math.min(this.maxHealth, this.health + PLAYER.regenPerSec * dt);
        if (this.onDamaged) this.onDamaged(this.health, this.maxHealth);
      }
    }

    // ---- camera-relative movement basis ----
    const yaw = input.yaw;
    const fx = -Math.sin(yaw), fz = -Math.cos(yaw);
    const rx = Math.cos(yaw), rz = -Math.sin(yaw);

    const mv = input.move();
    let dx = fx * mv.z + rx * mv.x;
    let dz = fz * mv.z + rz * mv.x;
    const moving = (dx * dx + dz * dz) > 1e-4;
    if (moving) { const l = Math.hypot(dx, dz); dx /= l; dz /= l; }

    this.aiming = input.aiming && input.locked;

    this.crouching = input.crouching && this.onGround;
    let targetSpeed = 0;
    if (moving) {
      if (this.crouching) targetSpeed = PLAYER.crouchSpeed;
      else if (this.aiming) targetSpeed = PLAYER.adsSpeed;          // ADS me slow, controlled movement
      else targetSpeed = input.sprinting ? PLAYER.sprintSpeed : PLAYER.walkSpeed;
    }

    // ---- horizontal acceleration ----
    const accel = this.onGround ? 16 : 4;
    this.velocity.x = THREE.MathUtils.damp(this.velocity.x, dx * targetSpeed, accel, dt);
    this.velocity.z = THREE.MathUtils.damp(this.velocity.z, dz * targetSpeed, accel, dt);

    // ---- jump ----
    if (input.consumeJump() && this.onGround) {
      this.velocity.y = PLAYER.jumpSpeed;
      this.onGround = false;
    }

    // ---- gravity + integrate ----
    this.velocity.y -= PLAYER.gravity * dt;
    this.position.x += this.velocity.x * dt;
    this.position.y += this.velocity.y * dt;
    this.position.z += this.velocity.z * dt;

    this._resolveCollisions();

    const b = this.city.bounds;
    this.position.x = THREE.MathUtils.clamp(this.position.x, -b, b);
    this.position.z = THREE.MathUtils.clamp(this.position.z, -b, b);

    // ---- ground ----
    const gy = this.city.groundHeightAt(this.position.x, this.position.z);
    if (this.position.y <= gy) {
      this.position.y = gy;
      if (this.velocity.y < 0) this.velocity.y = 0;
      this.onGround = true;
    } else {
      this.onGround = false;
    }

    // ---- facing ----
    if (this.aiming) {
      // aim mode: body camera ki forward direction ki taraf ghumti hai (good strafing)
      this.facing = angleLerp(this.facing, input.yaw + Math.PI, 1 - Math.exp(-20 * dt));
    } else if (moving) {
      const target = Math.atan2(dx, dz);
      this.facing = angleLerp(this.facing, target, 1 - Math.exp(-14 * dt));
    }

    this.group.position.copy(this.position);
    this.group.rotation.y = this.facing + MODEL_YAW;

    // ---- animation state ----
    const spd = Math.hypot(this.velocity.x, this.velocity.z);
    this.speed = spd;
    const wasOnGround = this._wasOnGround ?? this.onGround;
    this._wasOnGround = this.onGround;
    if (this.onGround && !wasOnGround) {
      this._landT = 0.18;
      this.addShake(0.06);
    }
    if (this._landT > 0) this._landT = Math.max(0, this._landT - dt);

    let state = 'idle';
    if (!this.onGround) state = 'jump';
    else if (this.crouching) state = 'crouch';
    else if (spd > 6.4) state = 'run';
    else if (spd > 0.4) state = 'walk';
    this.mode = state.toUpperCase();

    if (this.mixer) {
      this._play(state, 0.16);
      let ts = 1.0;
      if (state === 'run') ts = 0.9 + Math.min(0.45, spd / 10);
      else if (state === 'walk') ts = 0.85 + Math.min(0.35, spd / 5.5);
      else if (state === 'crouch') ts = 0.8 + Math.min(0.3, spd / 4);
      this.mixer.timeScale = ts;
      this.mixer.update(dt);
    }

    // ---- footsteps ----
    if (this.onGround && spd > 0.7 && this.audio) {
      this._stepTimer -= dt * (spd > 6.4 ? 1.75 : 1.0);
      if (this._stepTimer <= 0) {
        this._stepTimer = spd > 6.4 ? 0.33 : 0.44;
        this.audio.play('step' + ((Math.random() * 4) | 0), { volume: spd > 6.4 ? 0.5 : 0.42, rate: 0.92 + Math.random() * 0.25 });
      }
    } else {
      this._stepTimer = 0.12;
    }

    this._updateCamera(dt, camera, input);
  }

  /* ---------------- health / damage ---------------- */

  takeDamage(dmg, point) {
    if (this.dead) return;
    if (this.armor > 0) {
      const absorbed = Math.min(this.armor, dmg * PLAYER.armorAbsorb);
      this.armor -= absorbed;
      dmg -= absorbed;
    }
    this.health -= dmg;
    this.hurtT = 0.5;
    this.addShake(0.32);
    this._regenDelay = PLAYER.regenDelay;
    if (this.audio) {
      this.audio.play(Math.random() < 0.5 ? 'hurt' : 'hurt2', { volume: 0.4, rate: 0.94 + Math.random() * 0.12 });
    }
    if (this.health <= 0) {
      this.health = 0;
      this._die();
    }
    if (this.onDamaged) this.onDamaged(this.health, this.maxHealth, point);
  }

  heal(n) {
    if (this.dead) return;
    this.health = Math.min(this.maxHealth, this.health + n);
    if (this.onDamaged) this.onDamaged(this.health, this.maxHealth);
  }

  addArmor(n) {
    if (this.dead) return;
    this.armor = Math.min(this.armorMax, this.armor + n);
    if (this.onDamaged) this.onDamaged(this.health, this.maxHealth);
  }

  _die() {
    this.dead = true;
    this.deathT = 0;
    this.velocity.set(0, 0, 0);
    if (this.mixer && this.actions.death) {
      const d = this.actions.death;
      d.reset();
      d.setLoop(THREE.LoopOnce, 1);
      d.clampWhenFinished = true;
      d.setEffectiveWeight(1);
      d.fadeIn(0.1);
      d.play();
      if (this.current) this.current.fadeOut(0.1);
      this.current = d;
    }
    if (this.onDeath) this.onDeath();
  }

  respawn(x = PLAYER.spawn.x, z = PLAYER.spawn.z) {
    this.dead = false;
    this.deathT = 0;
    this.health = this.maxHealth;
    this.armor = 0;
    this.hurtT = 0;
    this._regenDelay = 0;
    this.inVehicle = false;
    this.velocity.set(0, 0, 0);
    this.position.set(x, this.city.groundHeightAt(x, z), z);
    this.group.position.copy(this.position);
    this._camInit = false;
    if (this.mixer) {
      this.current = null;
      this._play('idle', 0);
    }
    if (this.onDamaged) this.onDamaged(this.health, this.maxHealth);
  }

  /* ---------------- vehicle ---------------- */

  enterVehicle() {
    this.velocity.set(0, 0, 0);
    this.speed = 0;
    this.mode = 'DRIVING';
    this.inVehicle = true;
    if (this.model) this.model.visible = false;
  }

  exitVehicle() {
    this.inVehicle = false;
    if (this.model) this.model.visible = true;
    this.current = null;
    if (this.mixer) this._play('idle', 0.12);
  }

  /** Car ke seat par player ko sync karo (drive karte waqt). */
  syncToVehicle(pos, heading) {
    this.position.copy(pos);
    this.group.position.copy(pos);
    this.facing = heading;
    this.group.rotation.y = heading;
  }

  _updateDeathCamera(dt, camera) {
    const target = this.position.clone().add(new THREE.Vector3(0, 0.9, 0));
    const back = new THREE.Vector3(Math.sin(this.facing), 0, Math.cos(this.facing)).multiplyScalar(3.6);
    const desired = target.clone().add(back);
    desired.y = this.position.y + 2.3;
    camera.position.lerp(desired, 1 - Math.exp(-4 * dt));
    camera.lookAt(target);
    this._applyShake(dt, camera, 0.8);
  }

  /** Camera trauma add karo (0..0.9) — firing, explosion, damage. */
  addShake(amount) {
    this.shake = Math.min(1.2, this.shake + amount);
  }

  /**
   * lookAt ke baad camera par trauma-based shake lagao (trauma² → smooth decay).
   * Deterministic sin/cos noise (koi Math.random flicker nahi) — PC + headless same.
   */
  _applyShake(dt, camera, scale = 1) {
    this._shakeT += dt;
    if (this.shake <= 0.001) return;
    const s = this.shake * this.shake * scale;
    const t = this._shakeT * 38;
    const ox = (Math.sin(t * 1.31) + Math.sin(t * 2.73 + 1.7) * 0.5) * 0.085 * s;
    const oy = (Math.sin(t * 1.67 + 0.6) + Math.sin(t * 3.11 + 2.3) * 0.5) * 0.085 * s;
    const rz = Math.sin(t * 1.13 + 2.1) * 0.018 * s;
    camera.position.x += ox;
    camera.position.y += oy;
    camera.rotation.z += rz;
  }

  _resolveCollisions() {
    const p = this.position;
    const r = this.radius;
    const feet = p.y + 0.05;
    const head = p.y + this.height;
    const cols = this.city.colliders;

    for (let i = 0; i < cols.length; i++) {
      const c = cols[i];
      if (head < c.min.y || feet > c.max.y) continue;
      const minx = c.min.x - r, maxx = c.max.x + r;
      const minz = c.min.z - r, maxz = c.max.z + r;
      if (p.x <= minx || p.x >= maxx || p.z <= minz || p.z >= maxz) continue;

      const dxl = p.x - minx, dxr = maxx - p.x;
      const dzl = p.z - minz, dzr = maxz - p.z;
      const m = Math.min(dxl, dxr, dzl, dzr);
      if (m === dxl) { p.x = minx; if (this.velocity.x > 0) this.velocity.x = 0; }
      else if (m === dxr) { p.x = maxx; if (this.velocity.x < 0) this.velocity.x = 0; }
      else if (m === dzl) { p.z = minz; if (this.velocity.z > 0) this.velocity.z = 0; }
      else { p.z = maxz; if (this.velocity.z < 0) this.velocity.z = 0; }
    }
  }

  _updateCamera(dt, camera, input) {
    const cp = Math.cos(input.pitch), sp = Math.sin(input.pitch);
    const fwd = new THREE.Vector3(-Math.sin(input.yaw) * cp, sp, -Math.cos(input.yaw) * cp);

    const aim = this.aiming;
    const spd = Math.hypot(this.velocity.x, this.velocity.z);
    this._camBobT = (this._camBobT || 0) + dt * (this.onGround ? (spd > 6 ? 9.5 : spd > 0.5 ? 6.5 : 1.8) : 1.2);
    const bobAmp = aim ? 0.015 : (spd > 6 ? 0.06 : spd > 0.5 ? 0.035 : 0.01);
    const bobY = Math.sin(this._camBobT) * bobAmp;
    const bobX = Math.cos(this._camBobT * 0.5) * bobAmp * 0.35;
    const landDip = (this._landT || 0) > 0 ? -(this._landT / 0.18) * 0.12 : 0;

    const shoulderY = this.crouching ? 1.15 : (aim ? 1.72 : 1.6);
    const target = this.position.clone().add(new THREE.Vector3(0, shoulderY + bobY * 0.35 + landDip, 0));
    let dist = aim ? 2.95 : 5.8;

    const dir = fwd.clone().multiplyScalar(-1);
    this._ray.set(target, dir);
    this._ray.far = dist;
    const hits = this._ray.intersectObjects(this.city.occluders, true);
    if (hits.length) dist = Math.max(1.5, hits[0].distance - 0.4);

    // over-the-shoulder lateral offset (aim mode me crosshair clear rehta hai)
    const right = new THREE.Vector3(Math.cos(input.yaw), 0, -Math.sin(input.yaw));
    const desired = target.clone().addScaledVector(dir, dist).addScaledVector(right, aim ? 0.8 : bobX);
    desired.y = Math.max(desired.y, 1.0);

    if (!this._camInit) { camera.position.copy(desired); this._camInit = true; }
    else camera.position.lerp(desired, 1 - Math.exp(-16 * dt));

    camera.lookAt(target);
    // ADS (scope) me shake kam, hip-fire me poora feel
    this._applyShake(dt, camera, aim ? 0.45 : 1);
  }
}
