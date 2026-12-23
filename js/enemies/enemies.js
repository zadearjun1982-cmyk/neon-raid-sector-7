import * as THREE from 'three';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { ENEMIES } from '../config.js?v=13';

/**
 * EnemyManager / Enemy — AI combat loop (Phase 1: Combat Pro).
 *
 *  Enemy types (TYPES):
 *   - grunt  : standard soldier (rifle, balanced)
 *   - rusher : fast melee attacker (low HP, high speed)
 *   - sniper : keeps distance, red laser charge-up, heavy single shot
 *   - heavy  : armored brute (armor 0.68x damage), shotgun burst
 *   - drone  : flying quad-rotor, hovers ~5m up, strafes & fires
 *   - boss   : heavy boss unit (makeBoss) — huge HP, red menace tint
 *
 *  Features:
 *   - Per-enemy floating health bar (billboarded; shows jab damaged ho)
 *   - Kill / hit callbacks: manager.onKill(enemy, meta), manager.onHit(enemy, dmg, point, meta, res)
 *   - Corpse fade + removal, wave flow (autoWave), mission integration.
 */

const rand = (a, b) => a + Math.random() * (b - a);
const pick = (arr) => arr[(Math.random() * arr.length) | 0];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const damp = THREE.MathUtils.damp;

const MODEL_YAW = 0;
const UP = new THREE.Vector3(0, 1, 0);
const SKINS = ENEMIES.skins;
const TYPES = ENEMIES.types;
const TYPE_WEIGHTS = ENEMIES.weights;

function angleLerp(a, b, t) {
  const d = ((b - a) % (Math.PI * 2) + Math.PI * 3) % (Math.PI * 2) - Math.PI;
  return a + d * t;
}

/** Pehla clip "0.Targeting Pose" (0-duration T-pose) hota hai — sabse lambi clip chuno. */
function bestClip(clips) {
  let best = null;
  for (const c of clips || []) if (!best || c.duration > best.duration) best = c;
  return best;
}

/** Skinned character ki asli height (geometry bounding box se). */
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

/** Player jaisa hi AABB push-out (enemy ke liye compact version). */
function resolveAABB(p, r, height, vel, colliders) {
  const feet = p.y + 0.05, head = p.y + height;
  for (let i = 0; i < colliders.length; i++) {
    const c = colliders[i];
    if (head < c.min.y || feet > c.max.y) continue;
    const minx = c.min.x - r, maxx = c.max.x + r;
    const minz = c.min.z - r, maxz = c.max.z + r;
    if (p.x <= minx || p.x >= maxx || p.z <= minz || p.z >= maxz) continue;
    const dxl = p.x - minx, dxr = maxx - p.x, dzl = p.z - minz, dzr = maxz - p.z;
    const m = Math.min(dxl, dxr, dzl, dzr);
    if (m === dxl) { p.x = minx; if (vel.x > 0) vel.x = 0; }
    else if (m === dxr) { p.x = maxx; if (vel.x < 0) vel.x = 0; }
    else if (m === dzl) { p.z = minz; if (vel.z > 0) vel.z = 0; }
    else { p.z = maxz; if (vel.z < 0) vel.z = 0; }
  }
}

/* ---------------- shared enemy gun + muzzle flash ---------------- */

let _matMetal = null, _matDark = null, _flashMat = null, _flashTex = null;
let _laserGeo = null, _laserMat = null;
let _teleGeo = null;

function enemyGun() {
  if (!_matMetal) {
    _matMetal = new THREE.MeshStandardMaterial({ color: 0x14181f, roughness: 0.5, metalness: 0.8 });
    _matDark = new THREE.MeshStandardMaterial({ color: 0x0b0e13, roughness: 0.65, metalness: 0.5 });
  }
  const g = new THREE.Group();
  const box = (w, h, d, x, y, z, mat) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat || _matMetal);
    m.position.set(x, y, z); m.castShadow = true; g.add(m); return m;
  };
  box(0.09, 0.11, 0.5, 0, 0, 0.02);
  box(0.07, 0.07, 0.3, 0, 0.0, 0.36, _matDark);
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.34, 8), _matDark);
  barrel.rotation.x = Math.PI / 2; barrel.position.set(0, 0.02, 0.6); g.add(barrel);
  const mag = box(0.06, 0.18, 0.09, 0, -0.13, 0, _matDark);
  mag.rotation.x = 0.16;
  return g;
}

function enemyMuzzleFlash() {
  if (!_flashTex) {
    const s = 64;
    const c = document.createElement('canvas');
    c.width = c.height = s;
    const ctx = c.getContext('2d');
    const grad = ctx.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
    grad.addColorStop(0, 'rgba(255,240,220,1)');
    grad.addColorStop(0.5, 'rgba(255,120,110,0.5)');
    grad.addColorStop(1, 'rgba(255,60,60,0)');
    ctx.fillStyle = grad; ctx.fillRect(0, 0, s, s);
    _flashTex = new THREE.CanvasTexture(c);
    _flashTex.colorSpace = THREE.SRGBColorSpace;
  }
  if (!_flashMat) {
    _flashMat = new THREE.MeshBasicMaterial({
      map: _flashTex, color: 0xff8a6a, transparent: true, blending: THREE.AdditiveBlending,
      depthWrite: false, toneMapped: false,
    });
  }
  const grp = new THREE.Group();
  const plane = new THREE.PlaneGeometry(0.4, 0.4);
  for (let i = 0; i < 2; i++) {
    const p = new THREE.Mesh(plane, _flashMat);
    p.rotation.z = i * Math.PI / 2;
    grp.add(p);
  }
  grp.visible = false;
  return grp;
}

/* ---------------- Enemy ---------------- */

class Enemy {
  constructor(scene, assets, city, manager, type = 'grunt') {
    this.scene = scene;
    this.assets = assets;
    this.city = city;
    this.manager = manager;

    this.type = type;
    this.cfg = TYPES[type] || TYPES.grunt;
    this.label = this.cfg.label;
    this.score = this.cfg.score;
    this.flying = !!this.cfg.flying;

    this.maxHealth = this.cfg.hp;
    this.health = this.maxHealth;
    this.armor = this.cfg.armor ?? 1;
    this.dead = false;
    this.removed = false;
    this.deathT = 0;
    this.isBoss = false;
    this._enraged = false;

    this.radius = this.cfg.radius;
    this.height = this.cfg.height;
    this.speed = rand(this.cfg.speed[0], this.cfg.speed[1]);
    this.position = new THREE.Vector3();
    this.velocity = new THREE.Vector3();
    this.facing = rand(0, Math.PI * 2);

    this.state = 'patrol';
    this.target = new THREE.Vector3();
    this._wanderT = rand(0.5, 2.5);
    this._fireT = rand(0.6, 1.6);
    this._alertT = 0;
    this._aggroT = 0;
    this._strafe = Math.random() < 0.5 ? 1 : -1;
    this._reposT = rand(1.6, 3.2);
    this._los = false;
    this._losT = rand(0, 0.14);
    this._hitFlash = 0;
    this._hurtT = 0;
    this._hurtAmt = 0;
    this._flashT = 0;
    this._moveSpeed = 0;

    // type-specific combat state
    this._meleeT = 0;
    this._meleeAnim = 0;
    this._meleeWind = 0;     // melee wind-up telegraph timer
    this._meleePose = false; // melee lean/squash pose active
    this._tele = null;       // red ground telegraph ring
    this._slamT = 0;         // boss slam cooldown
    this._slamWind = 0;      // boss slam wind-up
    this._charging = false;
    this._chargeT = 0;
    this._laser = null;
    this._bobPhase = rand(0, Math.PI * 2);
    this._rotors = null;

    // floating health bar
    this.healthBar = null;
    this._barFill = null;
    this._barMat = null;
    this._lastMeta = {};

    this._ray = new THREE.Raycaster();
    this._v1 = new THREE.Vector3();
    this._v2 = new THREE.Vector3();
    this._v3 = new THREE.Vector3();

    this.group = new THREE.Group();
    scene.add(this.group);

    this.actions = {};
    this.current = null;
    this.mixer = null;
  }

  build() {
    if (this.flying) {
      this._buildDrone();
      return;
    }

    const key = this.cfg.skins ? pick(this.cfg.skins) : pick(SKINS);
    let model;
    this._flashMats = [];
    const tint = this.cfg.tint || 0;

    if (this.assets.has(key)) {
      const root = SkeletonUtils.clone(this.assets.get(key));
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
      root.traverse((o) => {
        if (!o.isMesh) return;
        o.castShadow = true;
        o.receiveShadow = true;
        if (o.isSkinnedMesh) o.frustumCulled = false;
        if (o.material) o.material = o.material.clone();
      });
      root.traverse((o) => {
        if (o.isMesh && o.material && o.material.emissive) {
          if (tint) { o.material.emissive.setHex(tint); o.material.emissiveIntensity = 0.55; }
          this._flashMats.push({ m: o.material, base: o.material.emissive.clone(), baseI: o.material.emissiveIntensity ?? 1 });
        }
      });
      this.group.add(root);
      model = root;
    } else {
      const mat = new THREE.MeshStandardMaterial({ color: tint || 0xff4d6d, emissive: 0x5a0f1e, roughness: 0.5, metalness: 0.3 });
      const mesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.32, this.height - 0.64, 6, 12), mat);
      mesh.position.y = this.height / 2;
      mesh.castShadow = true;
      this.group.add(mesh);
      model = mesh;
      this._flashMats.push({ m: mat, base: mat.emissive.clone(), baseI: 1 });
    }
    this.model = model;

    // gun shoulder height body scale ke hisaab se
    const hs = this.height / 1.75;
    const gun = enemyGun();
    gun.position.set(0.26 * hs, 1.22 * hs, 0.24 * hs);
    this.group.add(gun);
    this.gun = gun;

    this.muzzle = new THREE.Object3D();
    this.muzzle.position.set(0, 0.02, 0.8);
    gun.add(this.muzzle);

    this.flash = enemyMuzzleFlash();
    this.muzzle.add(this.flash);

    this._setupAnims();
  }

  /** Quad-rotor / robot drone. Uses delivered GLB when available, else procedural fallback. */
  _buildDrone() {
    // Prefer delivered GLB model
    if (this.assets && this.assets.has('characters/enemy-drone')) {
      const root = SkeletonUtils.clone(this.assets.get('characters/enemy-drone'));
      const box = new THREE.Box3().setFromObject(root);
      const size = new THREE.Vector3(); box.getSize(size);
      const center = new THREE.Vector3(); box.getCenter(center);
      const targetH = 1.8;
      const s = targetH / (size.y || 1);
      root.scale.setScalar(s);
      box.setFromObject(root); box.getCenter(center);
      root.position.sub(center);
      // ground-align then lift a bit (hovering feel handled by update)
      const b2 = new THREE.Box3().setFromObject(root);
      root.position.y -= b2.min.y;
      root.traverse((o) => {
        if (!o.isMesh) return;
        o.castShadow = true; o.receiveShadow = true;
        if (o.material) { o.material = o.material.clone(); }
      });
      this._flashMats = [];
      root.traverse((o) => {
        if (o.isMesh && o.material && o.material.emissive) {
          this._flashMats.push({ m: o.material, base: o.material.emissive.clone(), baseI: o.material.emissiveIntensity ?? 0.6 });
        }
      });
      this.group.add(root);
      this.model = root;
      this._rotors = [];
      // animation clips if present
      const clips = this.assets.clips ? (this.assets.clips('characters/enemy-drone') || []) : [];
      if (clips.length) {
        this.mixer = new THREE.AnimationMixer(root);
        const clip = bestClip(clips);
        if (clip) { const a = this.mixer.clipAction(clip); a.play(); this.actions.idle = a; this.current = a; }
      }
      // muzzle for shots (front of model)
      const b3 = new THREE.Box3().setFromObject(root);
      this.muzzle = new THREE.Object3D();
      this.muzzle.position.set(0, (b3.max.y - b3.min.y) * 0.55, b3.max.z + 0.05);
      root.add(this.muzzle);
      this.flash = enemyMuzzleFlash();
      this.flash.scale.setScalar(0.7);
      this.muzzle.add(this.flash);
      this.gun = root; // aim reference
      return;
    }

    const g = new THREE.Group();
    const rotors = [];
    const metal = new THREE.MeshStandardMaterial({ color: 0x1a1e28, roughness: 0.35, metalness: 0.9 });
    const bodyMat = new THREE.MeshStandardMaterial({ color: 0x181c26, roughness: 0.4, metalness: 0.8, emissive: 0x3a0a1e, emissiveIntensity: 0.7 });
    const eyeMat = new THREE.MeshStandardMaterial({ color: 0x220408, emissive: 0xff2f8e, emissiveIntensity: 2.6, roughness: 0.3 });
    this._flashMats = [
      { m: bodyMat, base: bodyMat.emissive.clone(), baseI: bodyMat.emissiveIntensity },
      { m: eyeMat, base: eyeMat.emissive.clone(), baseI: eyeMat.emissiveIntensity },
    ];

    const body = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.26, 0.86), bodyMat);
    body.castShadow = true; g.add(body);
    const nose = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.16, 0.3), metal);
    nose.position.set(0, -0.02, 0.52); nose.castShadow = true; g.add(nose);
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 10), eyeMat);
    eye.position.set(0, 0.0, 0.68); g.add(eye);

    const armGeo = new THREE.BoxGeometry(0.09, 0.05, 0.62);
    const rotorGeo = new THREE.CylinderGeometry(0.28, 0.28, 0.025, 12);
    const rotorMat = new THREE.MeshStandardMaterial({ color: 0x2a2f3d, roughness: 0.5, metalness: 0.6, transparent: true, opacity: 0.55 });
    for (const [sx, sz] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) {
      const arm = new THREE.Mesh(armGeo, metal);
      arm.position.set(sx * 0.42, 0.08, sz * 0.42);
      arm.rotation.y = sx > 0 ? (sz > 0 ? -Math.PI / 4 : Math.PI / 4) : (sz > 0 ? Math.PI / 4 : -Math.PI / 4);
      arm.castShadow = true; g.add(arm);
      const rotor = new THREE.Mesh(rotorGeo, rotorMat);
      rotor.position.set(sx * 0.62, 0.15, sz * 0.62);
      g.add(rotor); rotors.push(rotor);
    }

    const gun = new THREE.Group();
    const gm = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.1, 0.5), metal); gm.position.set(0, 0, 0.12); gun.add(gm);
    const br = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.36, 8), metal);
    br.rotation.x = Math.PI / 2; br.position.set(0, 0, 0.5); gun.add(br);
    gun.position.set(0, -0.21, 0.1); g.add(gun);
    this.gun = gun;

    this.muzzle = new THREE.Object3D();
    this.muzzle.position.set(0, 0, 0.72);
    gun.add(this.muzzle);
    this.flash = enemyMuzzleFlash();
    this.flash.scale.setScalar(0.7);
    this.muzzle.add(this.flash);

    this.group.add(g);
    this.model = g;
    this._rotors = rotors;
  }

  _setupAnims() {
    const map = {
      idle: 'characters/anim_idle',
      walk: 'characters/anim_walk',
      run: 'characters/anim_run',
      shoot: 'characters/anim_shoot',
      death: 'characters/anim_death',
    };
    const mixer = new THREE.AnimationMixer(this.model);
    let found = 0;
    for (const n in map) {
      const k = map[n];
      if (!this.assets.has(k)) continue;
      const clips = this.assets.clips(k);
      const clip = bestClip(clips);
      if (!clip) continue;
      const a = mixer.clipAction(clip);
      a.enabled = true;
      this.actions[n] = a;
      found++;
    }
    if (found) {
      this.mixer = mixer;
      this._play('idle', 0);
    }
  }

  _play(name, fade = 0.2) {
    const next = this.actions[name];
    if (!next || this.current === next) return;
    next.reset();
    next.setEffectiveTimeScale(1);
    next.setEffectiveWeight(1);
    next.setLoop(THREE.LoopRepeat, Infinity);
    next.clampWhenFinished = false;
    next.play();
    if (fade > 0) {
      next.fadeIn(fade);
      if (this.current) this.current.fadeOut(fade);
    } else if (this.current) {
      this.current.stop();
    }
    this.current = next;
  }

  spawn(x, z) {
    const gy = this.city.groundHeightAt(x, z);
    this.position.set(x, this.flying ? gy + (ENEMIES.types.drone.hoverHeight || 5.4) : gy, z);
    this.target.set(x, 0, z);
    this.group.position.copy(this.position);
    this._spawnTargetScale = this.group.scale.x || 1;
    this._spawnT = 0.22; // pop-in animation
    this.group.scale.setScalar(0.001);
    // spawn dust (small readability cue)
    const fx = this.manager && this.manager.fx;
    if (fx && fx.smoke && !this.flying) {
      fx.smoke({ x: this.position.x, y: this.position.y + 0.15, z: this.position.z }, { dark: false, size: 0.8, life: 0.55, alpha: 0.22, up: 1.1 });
    }
  }

  /** Boss heavy-unit: delivered mech GLB if available, else beefed-up skinned unit. */
  makeBoss() {
    const B = ENEMIES.boss;
    this.isBoss = true;
    this.label = B.label;
    this.score = B.score;
    this.cfg = Object.assign({}, this.cfg, { dmg: B.dmg, hitChance: B.hitChance, fireDelay: B.fireDelay, label: B.label });
    this.maxHealth = B.maxHealth;
    this.health = this.maxHealth;
    this.speed = B.speed;
    this.height = B.height;
    this.radius = B.radius;
    this.armor = B.armor;

    // Prefer delivered boss GLB
    if (this.assets && this.assets.has('characters/enemy-boss')) {
      if (this.model) this.group.remove(this.model);
      const root = SkeletonUtils.clone(this.assets.get('characters/enemy-boss'));
      const box = new THREE.Box3().setFromObject(root);
      const size = new THREE.Vector3(); box.getSize(size);
      const s = (B.height || 3.2) / (size.y || 1);
      root.scale.setScalar(s);
      box.setFromObject(root);
      root.position.y -= box.min.y; // ground align
      root.traverse((o) => {
        if (!o.isMesh) return;
        o.castShadow = true; o.receiveShadow = true;
        if (o.material) o.material = o.material.clone();
        if (o.isSkinnedMesh) o.frustumCulled = false;
      });
      this._flashMats = [];
      root.traverse((o) => {
        if (o.isMesh && o.material && o.material.emissive) {
          o.material.emissive.setRGB(0.95, 0.06, 0.14);
          o.material.emissiveIntensity = 0.85;
          this._flashMats.push({ m: o.material, base: o.material.emissive.clone(), baseI: o.material.emissiveIntensity ?? 1 });
        }
      });
      this.group.add(root);
      this.model = root;
      this.group.scale.setScalar(1); // size baked in
      // animations
      this.actions = {}; this.current = null; this.mixer = null;
      const clips = this.assets.clips ? (this.assets.clips('characters/enemy-boss') || []) : [];
      if (clips.length) {
        this.mixer = new THREE.AnimationMixer(root);
        // try to map common names, else play first
        const pickClip = (names) => clips.find(c => names.some(n => c.name.toLowerCase().includes(n))) || bestClip(clips);
        const idle = pickClip(['idle']);
        const walk = pickClip(['walk']) || pickClip(['run']) || idle;
        const shoot = pickClip(['shoot']) || pickClip(['punch']) || pickClip(['kick']) || idle;
        const death = pickClip(['death']) || idle;
        const hurt = pickClip(['hitrecieve']) || pickClip(['hit']) || idle;
        const jump = pickClip(['jump']);
        const add = (name, clip, loopOnce=false) => { if(!clip) return; const a=this.mixer.clipAction(clip); a.enabled=true; if(loopOnce){a.setLoop(THREE.LoopOnce,1); a.clampWhenFinished=true;} this.actions[name]=a; };
        add('idle', idle); add('walk', walk); add('run', walk); add('shoot', shoot); add('death', death, true);
        add('hurt', hurt, true); if (jump) add('jump', jump);
        this._play('idle', 0);
      }
      // muzzle/flash
      const b3 = new THREE.Box3().setFromObject(root);
      const muzzle = new THREE.Object3D();
      muzzle.position.set(0, (b3.max.y - b3.min.y) * 0.62, b3.max.z + 0.1);
      root.add(muzzle);
      this.muzzle = muzzle;
      this.flash = enemyMuzzleFlash();
      this.flash.scale.setScalar(1.2);
      muzzle.add(this.flash);
      return;
    }

    this.group.scale.setScalar(B.scale);
    this.model.traverse((o) => {
      if (o.isMesh && o.material && o.material.emissive) {
        o.material.emissive.setRGB(0.95, 0.06, 0.14);
        o.material.emissiveIntensity = 0.85;
      }
    });
    this._flashMats = this._flashMats.map((f) => ({
      m: f.m, base: f.m.emissive.clone(), baseI: f.m.emissiveIntensity ?? 1,
    }));
  }

  /* ---------------- per-frame ---------------- */

  update(dt, ctx) {
    if (this.removed) return;

    if (this._flashT > 0) {
      this._flashT -= dt;
      if (this._flashT <= 0) this.flash.visible = false;
    }

    if (this.dead) {
      this.deathT += dt;
      if (this.flying) {
        // drone girta hua ghoomta hai
        this.group.position.y -= dt * (2.0 + this.deathT * 6);
        this.group.rotation.z += dt * 4.2;
        this.group.rotation.x += dt * 2.4;
        if (this.mixer) this.mixer.update(dt * 0.35);
        if (this.deathT > 2.0) this._remove();
        return;
      }
      if (this.mixer) this.mixer.update(dt);
      if (this._deathKick > 0) {
        this._deathKick = Math.max(0, this._deathKick - dt * 2.2);
        if (this.model) this.model.rotation.x = -(1 - this._deathKick) * 0.22;
      }
      if (this.deathT > 1.3) {
        this.group.position.y -= dt * 0.7;
        if (this.deathT > 2.6) this._remove();
      }
      return;
    }

    if (this.flying) { this._updateDrone(dt, ctx); return; }

    if (this._spawnT > 0) {
      this._spawnT -= dt;
      const k = 1 - Math.max(0, this._spawnT / 0.22);
      const s = (this._spawnTargetScale || 1) * (0.7 + 0.3 * k);
      this.group.scale.setScalar(s);
      if (this._spawnT <= 0) this.group.scale.setScalar(this._spawnTargetScale || 1);
    }

    if (this._hitFlash > 0) { this._hitFlash -= dt; this._applyFlash(); }
    if (this._aggroT > 0) this._aggroT -= dt;
    if (this._hurtT > 0) {
      this._hurtT -= dt;
      const k = Math.max(0, this._hurtT / 0.16);
      this.model.rotation.z = (Math.sin((0.16 - this._hurtT) * 42) * 0.08 * k) * (this._hurtAmt || 0.4);
      this.model.position.x = Math.sin((0.16 - this._hurtT) * 55) * 0.03 * k;
      if (this._hurtT <= 0) { this.model.rotation.z = 0; this.model.position.x = 0; }
    }
    if (this._meleeAnim > 0) this._meleeAnim -= dt;
    if (this._slamT > 0) this._slamT -= dt;

    const cfg = this.cfg;
    // Boss slam wind-up (ground pound telegraph)
    if (this.isBoss && !this.dead && this.model) {
      if (this._slamWind > 0) {
        const wk = 1 - Math.max(0, this._slamWind / 0.75);
        this._meleePose = true;
        this.model.rotation.x = -(0.08 + 0.22 * wk);
        this.model.scale.set(1.04, 0.96, 1.04);
        if (!this._tele) this._ensureTele();
        if (this._tele) {
          this._tele.visible = true;
          this._tele.position.set(this.position.x, this.position.y + 0.06, this.position.z);
          const sc = 1.2 + 3.2 * wk;
          this._tele.scale.set(sc, 1, sc);
          this._tele.material.opacity = 0.22 + 0.55 * wk;
          this._tele.material.color.setHex(0xff6a2a);
        }
      } else if (this._tele && this._tele.visible && !this._meleeWind) {
        // slam tele reset (melee tele handled below)
      }
    }
    // Boss enrage: 40% HP ke neeche faster + red pulse (feel more dangerous)
    if (this.isBoss && !this.dead && !this._enraged && this.maxHealth > 0 && (this.health / this.maxHealth) <= 0.4) {
      this._enraged = true;
      this.speed = Math.max(this.speed, (this.cfg.speed?.[1] || this.speed) * 1.25);
      if (this.cfg && this.cfg.fireDelay) this.cfg.fireDelay = [Math.max(0.25, this.cfg.fireDelay[0] * 0.7), Math.max(0.45, this.cfg.fireDelay[1] * 0.7)];
      for (let i = 0; i < this._flashMats.length; i++) {
        const e = this._flashMats[i];
        e.base.setRGB(1.0, 0.18, 0.08);
        e.baseI = Math.max(e.baseI || 1, 1.3);
        if (e.m && e.m.emissive) { e.m.emissive.copy(e.base); e.m.emissiveIntensity = e.baseI; }
      }
      this.manager.audio?.play('exp', { volume: 0.35, rate: 0.8 });
      this.manager.onBossEnrage?.(this);
    }
    // melee wind-up / lunge pose + red ground telegraph ring
    if (cfg.melee && this.model) {
      if (this._meleeWind > 0) {
        const wk = 1 - Math.max(0, this._meleeWind / 0.18);
        this._meleePose = true;
        this.model.rotation.x = -(0.1 + 0.28 * wk);
        this.model.scale.set(1.07, 0.93, 1.08);
      } else if (this._meleeAnim > 0.02) {
        const k = Math.min(1, this._meleeAnim / 0.34);
        this._meleePose = true;
        this.model.rotation.x = 0.18 * k;
        this.model.scale.set(1, 1.04, 1.03);
      } else if (this._meleePose) {
        this._meleePose = false;
        this.model.rotation.x = 0;
        this.model.scale.set(1, 1, 1);
      }
      if (this._tele) {
        if (this._meleeWind > 0) {
          const k = 1 - Math.max(0, this._meleeWind / 0.18);
          this._tele.visible = true;
          this._tele.position.set(this.position.x, this.position.y + 0.06, this.position.z);
          const sc = 0.55 + 1.25 * k;
          this._tele.scale.set(sc, 1, sc);
          this._tele.material.opacity = 0.28 + 0.58 * k;
        } else if (this._tele.visible && this._slamWind <= 0) {
          this._tele.visible = false;
          this._tele.material.color.setHex(0xff355c);
        }
      }
    }
    const player = ctx.player;
    const dx = player.position.x - this.position.x;
    const dz = player.position.z - this.position.z;
    const dist = Math.hypot(dx, dz);

    // throttled line-of-sight
    this._losT -= dt;
    if (this._losT <= 0) {
      this._losT = 0.14;
      this._los = !player.dead && dist < (cfg.sniper ? 52 : 120) && this._hasLOS(player.position);
    }
    const los = this._los;
    const detect = cfg.sniper ? 52 : 64;
    const aggro = this._aggroT > 0;

    // ---- state machine ----
    if (this.state === 'patrol') {
      if ((los && dist < detect) || aggro) this.state = 'chase';
    } else if (this.state === 'chase') {
      if (los) this._alertT = 0; else this._alertT += dt;
      if (this._alertT > (cfg.sniper ? 7 : 4.5)) { this.state = 'patrol'; this._alertT = 0; }
      else if (cfg.melee) { /* melee hamesha chase me hi rehta hai */ }
      else if (cfg.sniper) { if (los && dist < 48 && dist > 7) this.state = 'attack'; }
      else if (los && dist < 26) this.state = 'attack';
    } else if (this.state === 'attack') {
      if (los) this._alertT = 0; else this._alertT += dt;
      if (player.dead || this._alertT > 3) {
        this.state = 'chase'; this._alertT = 0;
        this._endCharge();
      } else if (cfg.sniper) {
        if (dist < 6 || dist > 52) { this.state = 'chase'; this._endCharge(); }
      } else if (dist > 34) {
        this.state = 'chase'; this._alertT = 0;
      }
    }

    // ---- movement intent ----
    const move = this._v1.set(0, 0, 0);
    let wantFace = this.facing;

    if (this.state === 'patrol') {
      this._wanderT -= dt;
      if (this._wanderT <= 0 || this.position.distanceTo(this.target) < 2.2) {
        this._wanderT = rand(2.5, 5.5);
        const a = rand(0, Math.PI * 2), r = rand(8, 26);
        const b = this.city.bounds - 8;
        this.target.set(clamp(this.position.x + Math.cos(a) * r, -b, b), 0, clamp(this.position.z + Math.sin(a) * r, -b, b));
      }
      move.set(this.target.x - this.position.x, 0, this.target.z - this.position.z);
      if (move.lengthSq() > 1e-4) { move.normalize(); wantFace = Math.atan2(move.x, move.z); }
      this._moveSpeed = this.speed * 0.5;
      this._endCharge();
    } else if (this.state === 'chase') {
      wantFace = Math.atan2(dx, dz);
      if (cfg.sniper && dist < 11 && los) {
        // sniper paas aane par peeche hatta hai
        move.set(-dx, 0, -dz).normalize();
      } else {
        move.set(dx, 0, dz).normalize();
      }
      this._moveSpeed = this.speed;
      this._endCharge();

      // Boss ground slam (close range, telegraphed)
      if (this.isBoss) {
        if (this._slamWind > 0) {
          this._slamWind -= dt;
          this._moveSpeed = this.speed * 0.25;
          move.set(0,0,0);
          if (this._slamWind <= 0) { this._slamWind = 0; this._doBossSlam(ctx); }
        } else if (!player.dead && dist < 4.8 && this._slamT <= 0) {
          this._slamWind = 0.75;
          this._slamT = 4.5;
          this._aggroT = 10;
          if (!this._tele) this._ensureTele();
          if (this._tele) { this._tele.visible = true; this._tele.material.color.setHex(0xff6a2a); }
          this.manager.audio?.play('egun', { volume: 0.22, rate: 0.55 });
        }
      }

      if (cfg.melee) {
        if (this._meleeT > 0) this._meleeT -= dt;
        if (this._meleeWind > 0) {
          // wind-up: player ko dodge ka mauka - halka lunge, phir strike
          this._meleeWind -= dt;
          this._moveSpeed = this.speed * 0.55;
          move.set(dx, 0, dz);
          if (move.lengthSq() > 1e-4) move.normalize();
          if (this._meleeWind <= 0) {
            this._meleeWind = 0;
            this._swingHit(ctx);
          }
        } else if (los && !player.dead && dist < 2.35) {
          move.set(0, 0, 0);
          this._moveSpeed = 0;
          if (this._meleeT <= 0) {
            this._meleeT = rand(cfg.fireDelay[0], cfg.fireDelay[1]);
            this._meleeAnim = 0.34;
            this._swing(ctx);
          }
        }
      }
    } else {
      // attack (ranged)
      wantFace = Math.atan2(dx, dz);
      if (cfg.sniper) this._updateSniperAttack(dt, ctx, dist, los);
      else {
        // Boss slam can interrupt ranged attack when close
        let slamBusy = false;
        if (this.isBoss) {
          if (this._slamWind > 0) {
            this._slamWind -= dt;
            this._moveSpeed = this.speed * 0.25;
            move.set(0,0,0);
            slamBusy = true;
            if (this._slamWind <= 0) { this._slamWind = 0; this._doBossSlam(ctx); }
          } else if (!player.dead && dist < 4.8 && this._slamT <= 0) {
            this._slamWind = 0.75;
            this._slamT = 4.5;
            this._aggroT = 10;
            if (!this._tele) this._ensureTele();
            if (this._tele) { this._tele.visible = true; this._tele.material.color.setHex(0xff6a2a); }
            this.manager.audio?.play('egun', { volume: 0.22, rate: 0.55 });
            slamBusy = true;
          }
        }
        if (!slamBusy) {
          // strafe + periodic reposition
          this._reposT -= dt;
          if (this._reposT <= 0) { this._reposT = rand(1.6, 3.2); this._strafe *= -1; }
          const inv = 1 / (dist || 1);
          const strafeSpeed = cfg.shotgun ? 0.45 : 0.55;
          move.set(-dz * inv * this._strafe, 0, dx * inv * this._strafe);
          this._moveSpeed = this.speed * strafeSpeed;

          this._fireT -= dt;
          if (los && !player.dead && this._fireT <= 0) {
            this._fireT = rand(cfg.fireDelay[0], cfg.fireDelay[1]);
            this._fire(ctx, dist);
          }
        }
      }
    }

    // ---- steer + integrate ----
    this.velocity.x = damp(this.velocity.x, move.x * this._moveSpeed, 12, dt);
    this.velocity.z = damp(this.velocity.z, move.z * this._moveSpeed, 12, dt);
    this.position.x += this.velocity.x * dt;
    this.position.z += this.velocity.z * dt;

    resolveAABB(this.position, this.radius, this.height, this.velocity, this.city.colliders);

    const b = this.city.bounds;
    this.position.x = clamp(this.position.x, -b, b);
    this.position.z = clamp(this.position.z, -b, b);
    this.position.y = this.city.groundHeightAt(this.position.x, this.position.z);

    this.facing = angleLerp(this.facing, wantFace, 1 - Math.exp(-10 * dt));
    this.group.position.copy(this.position);
    this.group.rotation.y = this.facing + MODEL_YAW;

    // ---- animation ----
    const spd = Math.hypot(this.velocity.x, this.velocity.z);
    let anim = 'idle';
    if (this.isBoss && cfg.melee && this._meleeAnim > 0) anim = 'shoot';
    else if (this.isBoss && this.actions.hurt && this._hurtT > 0) anim = 'hurt';
    else if (cfg.melee && this._meleeAnim > 0) anim = 'shoot';
    else if (this.state === 'attack' || (cfg.sniper && (this._charging || this._meleeAnim > 0))) anim = 'shoot';
    else if (spd > 3.6) anim = 'run';
    else if (spd > 0.5) anim = 'walk';
    if (this.mixer) {
      this._play(anim, 0.18);
      // animation speed tied to movement/urgency (more alive feel)
      let ts = 1.0;
      if (anim === 'run') ts = 0.95 + Math.min(0.35, spd / 10);
      else if (anim === 'walk') ts = 0.9 + Math.min(0.25, spd / 6);
      else if (anim === 'shoot') ts = 1.1;
      this.mixer.timeScale = ts;
      this.mixer.update(dt);
    }
  }

  /* ---------------- drone AI ---------------- */

  _updateDrone(dt, ctx) {
    const player = ctx.player;
    if (this._spawnT > 0) {
      this._spawnT -= dt;
      const k = 1 - Math.max(0, this._spawnT / 0.22);
      const s = (this._spawnTargetScale || 1) * (0.7 + 0.3 * k);
      this.group.scale.setScalar(s);
      if (this._spawnT <= 0) this.group.scale.setScalar(this._spawnTargetScale || 1);
    }
    if (this._hitFlash > 0) { this._hitFlash -= dt; this._applyFlash(); }
    if (this._aggroT > 0) this._aggroT -= dt;
    if (this._hurtT > 0) {
      this._hurtT -= dt;
      const k = Math.max(0, this._hurtT / 0.16);
      if (this.model) this.model.rotation.z = (Math.sin((0.16 - this._hurtT) * 45) * 0.1 * k) * (this._hurtAmt || 0.4);
      if (this._hurtT <= 0 && this.model) this.model.rotation.z = 0;
    }

    const dx = player.position.x - this.position.x;
    const dz = player.position.z - this.position.z;
    const dist = Math.hypot(dx, dz);

    this._losT -= dt;
    if (this._losT <= 0) {
      this._losT = 0.16;
      this._los = !player.dead && dist < 46 && this._hasLOS(player.position);
    }
    const los = this._los;

    const ux = dx / (dist || 1), uz = dz / (dist || 1);
    let mvx = 0, mvz = 0;
    if (!player.dead) {
      if (dist > 19) { mvx = ux; mvz = uz; }
      else if (dist < 9) { mvx = -ux; mvz = -uz; }
      else {
        this._reposT -= dt;
        if (this._reposT <= 0) { this._reposT = rand(1.2, 2.6); this._strafe *= -1; }
        mvx = -uz * this._strafe; mvz = ux * this._strafe;
      }
    }
    this.velocity.x = damp(this.velocity.x, mvx * this.speed, 4, dt);
    this.velocity.z = damp(this.velocity.z, mvz * this.speed, 4, dt);
    this.position.x += this.velocity.x * dt;
    this.position.z += this.velocity.z * dt;
    const b = this.city.bounds;
    this.position.x = clamp(this.position.x, -b, b);
    this.position.z = clamp(this.position.z, -b, b);

    if (this.mixer) this.mixer.update(dt);
    const gy = this.city.groundHeightAt(this.position.x, this.position.z);
    const targetY = gy + ((ENEMIES.types.drone.hoverHeight || 5.4) - 0.1) + Math.sin((this.manager._tGlobal + this._bobPhase) * 2.1) * 0.45;
    this.position.y = damp(this.position.y, targetY, 3, dt);

    const yaw = Math.atan2(dx, dz);
    this.facing = angleLerp(this.facing, yaw, 1 - Math.exp(-8 * dt));
    this.group.position.copy(this.position);
    this.group.rotation.y = this.facing;
    this.group.rotation.x = clamp(this.velocity.z * 0.02, -0.16, 0.16);
    this.group.rotation.z = clamp(-this.velocity.x * 0.02, -0.16, 0.16);
    if (this._rotors) for (let i = 0; i < this._rotors.length; i++) this._rotors[i].rotation.y += dt * 46;

    this._fireT -= dt;
    if (los && !player.dead && this._fireT <= 0 && dist < 42) {
      this._fireT = rand(this.cfg.fireDelay[0], this.cfg.fireDelay[1]);
      this._fire(ctx, dist);
    }
  }

  /* ---------------- sniper AI ---------------- */

  _updateSniperAttack(dt, ctx, dist, los) {
    const player = ctx.player;
    this._moveSpeed = 0;
    if (los && !player.dead) {
      if (this._fireT > 0) {
        this._fireT -= dt;
        this._updateLaser(player, false);
      } else if (!this._charging) {
        this._charging = true;
        this._chargeT = this.cfg.charge || 1.1;
      } else {
        this._chargeT -= dt;
        this._updateLaser(player, true);
        if (this._chargeT <= 0) {
          this._charging = false;
          this._updateLaser(player, false);
          this._fire(ctx, dist);
          this._fireT = rand(this.cfg.fireDelay[0], this.cfg.fireDelay[1]);
        }
      }
    } else {
      this._charging = false;
      this._updateLaser(player, false);
    }
  }

  _endCharge() {
    this._charging = false;
    if (this._laser && this._laser.visible) this._laser.visible = false;
  }

  _updateLaser(player, on) {
    if (!this._laser) {
      if (!_laserGeo) {
        _laserGeo = new THREE.CylinderGeometry(0.016, 0.016, 1, 6, 1, true);
        _laserGeo.translate(0, 0.5, 0);
        _laserMat = new THREE.MeshBasicMaterial({
          color: 0xff2f4d, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending,
          depthWrite: false, toneMapped: false,
        });
      }
      this._laserMat = _laserMat.clone();
      this._laser = new THREE.Mesh(_laserGeo, this._laserMat);
      this._laser.frustumCulled = false;
      this._laser.visible = false;
      this.scene.add(this._laser);
      this._la = new THREE.Vector3();
      this._lb = new THREE.Vector3();
      this._lc = new THREE.Vector3();
    }
    if (!on) { this._laser.visible = false; return; }
    this.muzzle.getWorldPosition(this._la);
    this._lb.set(player.position.x, player.position.y + 1.25, player.position.z);
    this._lc.subVectors(this._lb, this._la);
    const len = this._lc.length();
    if (len < 0.3) { this._laser.visible = false; return; }
    this._lc.multiplyScalar(1 / len);
    this._laser.position.copy(this._la);
    this._laser.quaternion.setFromUnitVectors(UP, this._lc);
    this._laser.scale.set(1, len, 1);
    this._laser.visible = true;
    const ch = clamp((this._chargeT || 0) / (this.cfg.charge || 1), 0, 1);
    this._laserMat.opacity = 0.3 + 0.6 * (1 - ch);
  }

  /* ---------------- melee ---------------- */

  _doBossSlam(ctx) {
    const player = ctx.player;
    const dx = player.position.x - this.position.x;
    const dz = player.position.z - this.position.z;
    const d = Math.hypot(dx, dz);
    if (!player.dead && d < 6.2) {
      const t = 1 - Math.min(1, d / 6.2);
      const dmg = 16 + Math.round(24 * t);
      player.takeDamage(dmg, this.position);
      if (typeof player.addShake === 'function') player.addShake(0.35 + 0.35 * t);
    }
    // dust ring VFX
    const fx = this.manager.fx;
    if (fx && fx.smoke) {
      const base = { x: this.position.x, y: this.position.y + 0.2, z: this.position.z };
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const r = 1.2 + (i % 3) * 0.7;
        fx.smoke({ x: base.x + Math.cos(a) * r, y: base.y, z: base.z + Math.sin(a) * r }, { dark: i % 2 === 0, size: 1.1 + (i % 2) * 0.4, life: 0.9, alpha: 0.35, up: 1.6 });
      }
      fx.smoke({ x: base.x, y: base.y + 0.4, z: base.z }, { dark: false, size: 1.8, life: 0.7, alpha: 0.28, up: 2.2 });
    }
    this.manager.audio?.play('exp', { volume: 0.55, rate: 0.72 });
    this.manager.audio?.play('hurt', { volume: 0.22, rate: 0.8 });
    if (this._tele) { this._tele.visible = false; this._tele.material.color.setHex(0xff355c); }
    if (this.model) { this.model.rotation.x = 0; this.model.scale.set(1, 1, 1); this._meleePose = false; }
  }

  /** Melee wind-up start (telegraph) - damage 0.18s baad _swingHit me. */
  _swing(ctx) {
    this._meleeWind = 0.18;
    this._aggroT = 10;
    if (!this._tele) this._ensureTele();
    if (this._tele) this._tele.visible = true;
    this.manager.audio?.play('egun', { volume: 0.09, rate: 2.25 });
  }

  /** Melee strike land - sirf tab jab player ab bhi reach me ho (dodge possible). */
  _swingHit(ctx) {
    const player = ctx.player;
    const cfg = this.cfg;
    const dx = player.position.x - this.position.x;
    const dz = player.position.z - this.position.z;
    if (Math.hypot(dx, dz) < 2.75 && !player.dead) {
      player.takeDamage(rand(cfg.meleeDmg[0], cfg.meleeDmg[1]), this.position);
      this.manager.audio?.play('hurt', { volume: 0.3, rate: rand(0.95, 1.1) });
      this.manager.audio?.play('egun', { volume: 0.15, rate: 1.8 });
    } else {
      this.manager.audio?.play('egun', { volume: 0.07, rate: 2.5 });
    }
    this._aggroT = 10;
  }

  _ensureTele() {
    if (!_teleGeo) {
      _teleGeo = new THREE.RingGeometry(0.6, 1.0, 30);
      _teleGeo.rotateX(-Math.PI / 2);
    }
    const mat = new THREE.MeshBasicMaterial({
      color: 0xff355c, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending,
      depthWrite: false, side: THREE.DoubleSide, toneMapped: false,
    });
    this._tele = new THREE.Mesh(_teleGeo, mat);
    this._tele.visible = false;
    this._tele.frustumCulled = false;
    this._tele.renderOrder = 2;
    this.scene.add(this._tele);
  }

  _hasLOS(playerPos) {
    const from = this._v1.set(this.position.x, this.position.y + (this.flying ? 0 : 1.5), this.position.z);
    const to = this._v2.set(playerPos.x, playerPos.y + 1.1, playerPos.z);
    const dir = this._v3.subVectors(to, from);
    const len = dir.length();
    if (len < 0.1) return true;
    dir.multiplyScalar(1 / len);
    this._ray.set(from, dir);
    this._ray.far = Math.max(0.2, len - 0.6);
    return this._ray.intersectObjects(this.city.occluders, true).length === 0;
  }

  _fire(ctx, dist) {
    const cfg = this.cfg;
    const player = ctx.player;
    const muzzle = this.muzzle.getWorldPosition(this._v3.clone());
    const chest = this._v2.clone().set(player.position.x, player.position.y + 1.2, player.position.z);
    const pellets = cfg.pellets || 1;
    const hitChance = cfg.hitChance != null ? cfg.hitChance : clamp(0.62 - dist * 0.011, 0.14, 0.6);
    const dmgR = cfg.dmg || [6, 10];
    for (let i = 0; i < pellets; i++) {
      const hit = Math.random() < hitChance;
      let end;
      if (hit) {
        end = chest.clone();
        player.takeDamage(rand(dmgR[0], dmgR[1]), muzzle);
      } else {
        end = chest.clone().add(new THREE.Vector3(rand(-1.5, 1.5), rand(-1.2, 1.2), rand(-1.5, 1.5)));
      }
      this.manager.spawnTracer(muzzle, end);
    }

    this.flash.visible = true;
    this.flash.rotation.z = Math.random() * Math.PI;
    this.flash.scale.setScalar(0.85 + Math.random() * 0.4);
    this._flashT = 0.05;

    const rate = cfg.sniper ? 0.72 : cfg.shotgun ? 0.68 : this.flying ? 1.35 : rand(0.9, 1.12);
    this.manager.audio?.play('egun', { volume: cfg.sniper || cfg.shotgun ? 0.34 : 0.26, rate });
  }

  /* ---------------- damage / death ---------------- */

  takeDamage(dmg, point, meta) {
    if (this.dead) return { killed: false, health: 0 };
    if (this.armor < 1) dmg *= this.armor;
    this.health -= dmg;
    this._hitFlash = 0.09;
    this._applyFlash();
    this._aggroT = 10;
    this._lastMeta = meta || {};
    // hit flinch / animation punch (makes combat feel alive)
    this._hurtT = 0.16;
    this._hurtAmt = Math.min(0.9, 0.25 + dmg / 60);
    if (point && this.group) {
      const dx = this.position.x - point.x;
      const dz = this.position.z - point.z;
      const len = Math.hypot(dx, dz) || 1;
      this.position.x += (dx / len) * Math.min(0.35, dmg / 180);
      this.position.z += (dz / len) * Math.min(0.35, dmg / 180);
    }
    if (this.state === 'patrol') this.state = 'chase';
    this._ensureBar();
    if (this.health <= 0) {
      this.health = 0;
      this._die();
      return { killed: true, health: 0 };
    }
    return { killed: false, health: this.health };
  }

  _applyFlash() {
    const on = this._hitFlash > 0;
    for (let i = 0; i < this._flashMats.length; i++) {
      const e = this._flashMats[i];
      if (on) { e.m.emissive.setRGB(1.0, 0.08, 0.14); e.m.emissiveIntensity = 1.8; }
      else { e.m.emissive.copy(e.base); e.m.emissiveIntensity = e.baseI; }
    }
  }

  _die() {
    this.dead = true;
    this.deathT = 0;
    this.velocity.set(0, 0, 0);
    this._deathKick = 1;
    this._charging = false;
    this._meleeWind = 0;
    this._slamWind = 0;
    if (this._laser) this._laser.visible = false;
    if (this._tele) this._tele.visible = false;
    if (this._meleePose && this.model) { this._meleePose = false; this.model.rotation.x = 0; this.model.scale.set(1, 1, 1); }
    if (this.healthBar) this.healthBar.visible = false;
    if (!this.flying && this.mixer && this.actions.death) {
      const d = this.actions.death;
      d.reset();
      d.setLoop(THREE.LoopOnce, 1);
      d.clampWhenFinished = true;
      d.setEffectiveWeight(1);
      d.setEffectiveTimeScale(1.05);
      d.fadeIn(0.08);
      d.play();
      if (this.current) this.current.fadeOut(0.08);
      this.current = d;
    }
    this.manager.audio?.play('edie', { volume: 0.3, rate: rand(0.9, 1.08) });
    this.manager._dropTarget(this);
    this.manager._notifyKill(this, this._lastMeta || {});
  }

  _remove() {
    this.removed = true;
    if (this.healthBar) { this.healthBar.removeFromParent(); this.healthBar = null; }
    if (this._laser) { this._laser.removeFromParent(); this._laser = null; }
    if (this._tele) { this._tele.removeFromParent(); this._tele.material?.dispose?.(); this._tele = null; }
    this.group.removeFromParent();
  }

  /* ---------------- floating health bar ---------------- */

  _ensureBar() {
    if (this.healthBar) return;
    const g = new THREE.Group();
    const bgMat = new THREE.MeshBasicMaterial({ color: 0x07050f, transparent: true, opacity: 0.72, depthWrite: false, toneMapped: false, depthTest: true });
    const bg = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 0.115), bgMat);
    const fillGeo = new THREE.PlaneGeometry(0.9, 0.065);
    fillGeo.translate(0.45, 0, 0); // left edge at x=0
    const fillMat = new THREE.MeshBasicMaterial({ color: 0xff3d5e, transparent: true, opacity: 0.95, depthWrite: false, toneMapped: false, depthTest: true });
    const fill = new THREE.Mesh(fillGeo, fillMat);
    fill.position.set(-0.45, 0, 0.002);
    bg.renderOrder = 4;
    fill.renderOrder = 5;
    g.add(bg);
    g.add(fill);
    g.visible = false;
    this.scene.add(g);
    this.healthBar = g;
    this._barFill = fill;
    this._barMat = fillMat;
  }

  updateBar(camera) {
    if (!this.healthBar) return;
    if (this.dead || !camera) { this.healthBar.visible = false; return; }
    const show = this.health < this.maxHealth || this.isBoss;
    if (!show) { this.healthBar.visible = false; return; }
    this.healthBar.visible = true;
    const y = this.flying ? this.position.y + 0.85 : this.position.y + this.height + 0.45;
    this.healthBar.position.set(this.position.x, y, this.position.z);
    this.healthBar.quaternion.copy(camera.quaternion);
    const r = clamp(this.health / this.maxHealth, 0, 1);
    this._barFill.scale.x = Math.max(0.001, r);
    this._barMat.color.setHex(r > 0.55 ? 0x39ff9e : r > 0.28 ? 0xffd23f : 0xff3d5e);
    const sc = this.isBoss ? 2.2 : this.type === 'heavy' ? 1.35 : 1;
    this.healthBar.scale.setScalar(sc);
  }
}

/* ---------------- EnemyManager ---------------- */

export class EnemyManager {
  constructor(scene, assets, city, player, audio, engine) {
    this.scene = scene;
    this.assets = assets;
    this.city = city;
    this.player = player;
    this.audio = audio;
    this.engine = engine;
    this.fx = null; // optional WorldFX (smoke bursts etc.)

    this.enemies = [];
    this.targets = [];         // WeaponSystem isi array ko use karega (reference shared)
    this.wave = 0;
    this.waveActive = false;
    this.kills = 0;            // total kills (mission tracking ke liye)
    this.autoWave = true;      // false => MissionSystem waves control karta hai
    this.tier = 0;             // cycle ke saath heavy/sniper/drone zyada
    this._nextWaveDelay = 0.6;
    this._tGlobal = 0;

    // callbacks (main.js wire karta hai)
    this.onKill = null;        // (enemy, meta) => {}
    this.onHit = null;         // (enemy, dmg, point, meta, res) => {}
    this.onBossEnrage = null;  // (enemy) => {}

    this._tracers = [];
    this._tracerIdx = 0;
    this._tmp = new THREE.Vector3();
    this._UP = new THREE.Vector3(0, 1, 0);
  }

  build() {
    this._buildTracers();
  }

  /** Player weapon ko is manager ke enemies se connect karo. */
  attach(weapons) {
    weapons.targets = this.targets;
    weapons.onHitTarget = (target, hit, damage, point, normal, meta) => {
      if (!target || typeof target.takeDamage !== 'function') return;
      const res = target.takeDamage(damage, point, meta || {});
      if (this.onHit) this.onHit(target, damage, point, meta || {}, res || { killed: false });
    };
  }

  _buildTracers() {
    const geo = new THREE.CylinderGeometry(0.02, 0.02, 1, 5, 1, true);
    geo.translate(0, 0.5, 0);
    for (let i = 0; i < 24; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xff7a7a, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending,
        depthWrite: false, toneMapped: false,
      });
      const m = new THREE.Mesh(geo, mat);
      m.visible = false;
      m.frustumCulled = false;
      this.scene.add(m);
      this._tracers.push({ mesh: m, life: 0, max: 0.06 });
    }
  }

  spawnTracer(start, end) {
    const t = this._tracers[this._tracerIdx];
    this._tracerIdx = (this._tracerIdx + 1) % this._tracers.length;
    const dir = this._tmp.subVectors(end, start);
    const len = dir.length();
    if (len < 0.05) { t.mesh.visible = false; return; }
    dir.multiplyScalar(1 / len);
    t.mesh.position.copy(start);
    t.mesh.quaternion.setFromUnitVectors(this._UP, dir);
    t.mesh.scale.set(1, len, 1);
    t.mesh.visible = true;
    t.mesh.material.opacity = 0.85;
    t.life = 0.06;
    t.max = 0.06;
  }

  /** Random enemy type (tier ke saath heavy/sniper/drone badhte hain). */
  _pickType() {
    let total = 0;
    const w = [];
    for (let i = 0; i < TYPE_WEIGHTS.length; i++) {
      const t = TYPE_WEIGHTS[i][0];
      let v = TYPE_WEIGHTS[i][1];
      if (this.tier > 0 && (t === 'heavy' || t === 'sniper' || t === 'drone')) v += this.tier * 4;
      w.push([t, v]);
      total += v;
    }
    let r = Math.random() * total;
    for (let i = 0; i < w.length; i++) {
      r -= w[i][1];
      if (r <= 0) return w[i][0];
    }
    return 'grunt';
  }

  startWave(n) {
    this.wave++;
    this.spawnGroup(n);
  }

  /** n enemies spawn karo. `types` optional array (mission mixes ke liye). */
  spawnGroup(n, types) {
    for (let i = 0; i < n; i++) {
      const type = (types && types[i]) ? types[i] : this._pickType();
      const e = new Enemy(this.scene, this.assets, this.city, this, type);
      const p = this._spawnPoint();
      e.group.position.set(p.x, 0, p.z);
      e.build();
      e.spawn(p.x, p.z);
      e.group.userData.hitTarget = e;
      this.enemies.push(e);
      this.targets.push(e.group);
    }
    this.waveActive = true;
  }

  /** Boss mission: ek beefed-up heavy unit spawn karo aur usse return karo. */
  spawnBoss() {
    const e = new Enemy(this.scene, this.assets, this.city, this, ENEMIES.boss.baseType);
    e.group.position.set(0, 0, 0);
    e.build();
    e.makeBoss();
    const p = this._spawnPoint();
    e.spawn(p.x, p.z);
    e.group.userData.hitTarget = e;
    this.enemies.push(e);
    this.targets.push(e.group);
    this.waveActive = true;
    return e;
  }

  _spawnPoint() {
    const b = this.city.bounds - 14;
    for (let tries = 0; tries < 26; tries++) {
      const x = rand(-b, b), z = rand(-b, b);
      if (this.city.groundHeightAt(x, z) > 0.1) continue;               // road par spawn
      const d = Math.hypot(x - this.player.position.x, z - this.player.position.z);
      if (d < 45 || d > 150) continue;
      return { x, z };
    }
    return { x: rand(-b, b), z: rand(-b, b) };
  }

  get alive() {
    let c = 0;
    for (let i = 0; i < this.enemies.length; i++) if (!this.enemies[i].dead) c++;
    return c;
  }

  _dropTarget(enemy) {
    const i = this.targets.indexOf(enemy.group);
    if (i >= 0) this.targets.splice(i, 1);
  }

  _notifyKill(enemy, meta) {
    this.kills++;
    if (this.onKill) this.onKill(enemy, meta || {});
  }

  update(dt) {
    this._tGlobal += dt;
    const ctx = { player: this.player, manager: this };
    for (let i = 0; i < this.enemies.length; i++) this.enemies[i].update(dt, ctx);

    const cam = this.engine ? this.engine.camera : null;
    for (let i = 0; i < this.enemies.length; i++) this.enemies[i].updateBar(cam);

    // removed corpses ko saaf karo
    if (this.enemies.some((e) => e.removed)) {
      this.enemies = this.enemies.filter((e) => !e.removed);
    }

    // tracers fade
    for (let i = 0; i < this._tracers.length; i++) {
      const t = this._tracers[i];
      if (!t.mesh.visible) continue;
      t.life -= dt;
      if (t.life <= 0) { t.mesh.visible = false; continue; }
      t.mesh.material.opacity = (t.life / t.max) * 0.85;
    }

    // wave flow (autoWave off => missions khud spawn karte hain)
    if (this.autoWave) {
      if (this.waveActive && this.alive === 0) {
        this.waveActive = false;
        this._nextWaveDelay = 4;
      }
      if (!this.waveActive) {
        this._nextWaveDelay -= dt;
        if (this._nextWaveDelay <= 0) this.startWave(Math.min(6 + this.wave * 2, 16));
      }
    }
  }

  reset() {
    for (let i = 0; i < this.enemies.length; i++) {
      const e = this.enemies[i];
      if (e.healthBar) e.healthBar.removeFromParent();
      if (e._laser) e._laser.removeFromParent();
      if (e.group.parent) e.group.removeFromParent();
    }
    this.enemies.length = 0;
    // shared targets array (weapons.targets === enemies.targets) — sirf enemies hatao,
    // doosre systems ke props (fuel barrels: _isProp) bane rahein.
    for (let i = this.targets.length - 1; i >= 0; i--) {
      const t = this.targets[i] && this.targets[i].userData ? this.targets[i].userData.hitTarget : null;
      if (!(t && t._isProp)) this.targets.splice(i, 1);
    }
    this.wave = 0;
    this.waveActive = false;
    this.kills = 0;
    this._nextWaveDelay = 1.6;
  }
}
