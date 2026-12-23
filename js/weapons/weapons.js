import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { ARSENAL } from '../config.js?v=13';

/**
 * WeaponSystem — combat ka dil:
 *  - 6 weapons: Pistol, Assault Rifle, SMG, Shotgun, Sniper, Rocket Launcher
 *    (1-6 / Q / mouse wheel se switch; har weapon ka apna ammo, recoil, spread, sound, model)
 *  - Semi-auto vs full-auto fire modes, shotgun pellets, rocket AoE
 *  - Frag grenades (G) — physics bounce + fuse + radius explosion
 *  - Headshot multiplier, hitmarker, muzzle flash, tracers, impacts, sparks
 */

/* ---------------- weapon data (js/config.js se) ---------------- */

const WEAPONS = ARSENAL.weapons;
const WEAPON_ORDER = ARSENAL.order;
const GRENADE = ARSENAL.grenade;

/* ---------------- procedural fx textures ---------------- */

function makeFlashTexture() {
  const s = 128;
  const c = document.createElement('canvas');
  c.width = c.height = s;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
  g.addColorStop(0.0, 'rgba(255,255,245,1)');
  g.addColorStop(0.25, 'rgba(255,216,128,0.92)');
  g.addColorStop(0.6, 'rgba(255,150,60,0.28)');
  g.addColorStop(1.0, 'rgba(255,120,40,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, s, s);
  ctx.strokeStyle = 'rgba(255,244,208,0.85)';
  ctx.lineWidth = 6;
  for (let i = 0; i < 4; i++) {
    ctx.save();
    ctx.translate(s / 2, s / 2);
    ctx.rotate((i * Math.PI) / 4);
    ctx.beginPath();
    ctx.moveTo(-s / 2, 0);
    ctx.lineTo(s / 2, 0);
    ctx.stroke();
    ctx.restore();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function makeDotTexture() {
  const s = 64;
  const c = document.createElement('canvas');
  c.width = c.height = s;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
  g.addColorStop(0.0, 'rgba(255,255,255,1)');
  g.addColorStop(0.4, 'rgba(255,220,160,0.75)');
  g.addColorStop(1.0, 'rgba(255,160,60,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, s, s);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/* ---------------- WeaponSystem ---------------- */

export class WeaponSystem {
  constructor(scene, player, camera, audio, city, assets = null) {
    this.scene = scene;
    this.player = player;
    this.camera = camera;
    this.audio = audio;
    this.city = city;
    this.assets = assets;

    this.order = WEAPON_ORDER;
    this.current = ARSENAL.defaultWeapon;
    this.config = WEAPONS[this.current];
    this.states = {};             // per-weapon { ammo, reserve }
    for (const id of WEAPON_ORDER) this.states[id] = { ammo: WEAPONS[id].magSize, reserve: WEAPONS[id].reserve };
    this.ammo = this.states[this.current].ammo;
    this.reserve = this.states[this.current].reserve;

    this.reloading = false;
    this._reloadT = 0;
    this._cooldown = 0;
    this._switchT = 0;
    this.spread = this.config.spreadHip;
    this._bloom = 0;
    this._prevFiring = false;
    this._noAmmoT = 0;

    // weapon feel
    this._bobT = 0;
    this._gunKick = 0;
    this._gunKickZ = 0;
    this._swayX = 0;
    this._swayY = 0;
    this._adsAmt = 0;

    // grenades
    this.grenades = GRENADE.count;
    this.grenadeMax = GRENADE.max;
    this._grenadeCd = 0;
    this._grenades = [];
    this._grenadeIdx = 0;

    this.targets = [];              // shootable enemy groups (EnemyManager deta hai)
    this.onHitTarget = null;        // (target, hit, damage, point, normal, meta) => {}
    this.onExplosion = null;        // (pos, radius) => {} — HUD flash / shake
    this.vehicleMode = false;       // driving ke waqt ADS/FOV zoom band
    this.fx = null;                 // WorldFX (main.js set karta hai) — decals + shell casings

    this._ray = new THREE.Raycaster();
    this._ray.far = this.config.range;
    this._tmpA = new THREE.Vector3();
    this._tmpB = new THREE.Vector3();
    this._UP = new THREE.Vector3(0, 1, 0);

    this._flashTime = 0;
    this._hitTimer = 0;
    this.shots = 0;
    this.hitsLanded = 0;
    this.kills = 0;

    this._flashTex = makeFlashTexture();
    this._dotTex = makeDotTexture();

    this._bindHud();
  }

  /* ---------------- construction ---------------- */

  build() {
    this._buildGuns();
    this._buildMuzzle();
    this._buildTracers();
    this._buildImpacts();
    this._buildSparks();
    this._buildExplosions();
    this._buildGrenades();
    this._applyWeapon(this.current, true);
    // async: replace procedural gun meshes with delivered GLB models when available
    this._loadWeaponModels();
  }

  _gunMaterials() {
    return {
      metal: new THREE.MeshStandardMaterial({ color: 0x1b1f28, roughness: 0.42, metalness: 0.85 }),
      dark: new THREE.MeshStandardMaterial({ color: 0x0e1116, roughness: 0.6, metalness: 0.6 }),
      accent: new THREE.MeshStandardMaterial({ color: 0x071c24, emissive: 0x22e3ff, emissiveIntensity: 2.2, roughness: 0.4, metalness: 0.3 }),
      hot: new THREE.MeshStandardMaterial({ color: 0x2a1508, emissive: 0xff8a3d, emissiveIntensity: 2.0, roughness: 0.4, metalness: 0.3 }),
      gold: new THREE.MeshStandardMaterial({ color: 0x3a2c08, emissive: 0xffd23f, emissiveIntensity: 1.7, roughness: 0.4, metalness: 0.4 }),
      pink: new THREE.MeshStandardMaterial({ color: 0x2a0716, emissive: 0xff2f8e, emissiveIntensity: 2.0, roughness: 0.4, metalness: 0.3 }),
      wood: new THREE.MeshStandardMaterial({ color: 0x4a2c18, roughness: 0.78, metalness: 0.08 }),
    };
  }

  _buildGuns() {
    this.guns = {};
    for (const id of WEAPON_ORDER) {
      const gun = this._makeGun(id);
      gun.visible = false;
      this.player.group.add(gun);
      this.guns[id] = gun;
    }
  }

  _weaponModelFile(kind) {
    const map = { pistol: 'wpn-pistol.glb', rifle: 'wpn-rifle.glb', smg: 'wpn-smg.glb', shotgun: 'wpn-shotgun.glb', sniper: 'wpn-sniper.glb', rocket: 'wpn-launcher.glb' };
    return map[kind] || null;
  }

  async _loadWeaponModels() {
    const loader = new GLTFLoader();
    for (const id of WEAPON_ORDER) {
      const file = this._weaponModelFile(id);
      const gun = this.guns[id];
      if (!file || !gun) continue;
      const url = `./assets/models/weapons/${file}`;
      try {
        const gltf = await new Promise((res, rej) => loader.load(url, res, undefined, rej));
        const model = gltf.scene || (gltf.scenes && gltf.scenes[0]);
        if (!model) continue;
        // clear procedural children but preserve muzzle anchor object
        const oldAnchor = gun.userData.muzzle;
        while (gun.children.length) gun.remove(gun.children[0]);
        // normalize model size/orientation into our gun space
        model.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = false; } });
        const box = new THREE.Box3().setFromObject(model);
        const size = new THREE.Vector3(); box.getSize(size);
        const center = new THREE.Vector3(); box.getCenter(center);
        const maxDim = Math.max(size.x, size.y, size.z) || 1;
        // target visual length by weapon
        const target = ({ pistol: 0.55, rifle: 1.15, smg: 0.8, shotgun: 1.1, sniper: 1.35, rocket: 1.2 })[id] || 1.0;
        const s = target / maxDim;
        model.scale.setScalar(s);
        // recenter
        box.setFromObject(model); box.getCenter(center);
        model.position.sub(center);
        // orientation: make longest axis point along +Z
        const size2 = new THREE.Vector3(); new THREE.Box3().setFromObject(model).getSize(size2);
        if (size2.x > size2.z && size2.x >= size2.y) model.rotation.y = Math.PI / 2;
        else if (size2.y > size2.z && size2.y > size2.x) model.rotation.x = Math.PI / 2;
        // center again
        const b2 = new THREE.Box3().setFromObject(model);
        const c2 = new THREE.Vector3(); b2.getCenter(c2);
        model.position.sub(c2);
        model.position.y += 0.02;
        gun.add(model);
        // restore/create muzzle anchor near front (+Z)
        const b3 = new THREE.Box3().setFromObject(model);
        const anchor = oldAnchor || new THREE.Object3D();
        anchor.position.set(0, (b3.max.y + b3.min.y) / 2, b3.max.z + 0.02);
        gun.add(anchor);
        gun.userData.muzzle = anchor;
        gun.userData.muzzleLocal = { x: anchor.position.x, y: anchor.position.y, z: anchor.position.z };
        // small per-weapon pose tweaks (keep consistent with procedural base)
        const pose = {
          pistol:  { p:[0.27,1.40,0.36], r:[0,Math.PI,0] },
          rifle:   { p:[0.30,1.42,0.28], r:[0,Math.PI,0] },
          smg:     { p:[0.30,1.41,0.30], r:[0,Math.PI,0] },
          shotgun: { p:[0.30,1.40,0.30], r:[0,Math.PI,0] },
          sniper:  { p:[0.30,1.40,0.28], r:[0,Math.PI,0] },
          rocket:  { p:[0.28,1.38,0.30], r:[0,Math.PI,0] },
        }[id];
        if (pose) { gun.position.set(pose.p[0], pose.p[1], pose.p[2]); model.rotation.y += pose.r[1]; }
        gun.userData.basePos = gun.position.clone();
        gun.userData.baseRot = { x: gun.rotation.x, y: gun.rotation.y, z: gun.rotation.z };
        gun.userData.modelLoaded = true;
      } catch (e) {
        // keep procedural fallback
        // console.warn('weapon model load failed', id, e);
      }
    }
    // refresh current weapon muzzle after async load
    const cur = this.guns[this.current];
    if (cur && cur.userData.muzzleLocal) this._muzzleLocal = cur.userData.muzzleLocal;
  }

  _makeGun(kind) {
    const gun = new THREE.Group();
    gun.position.set(0.30, 1.42, 0.28);
    const M = this._gunMaterials();
    const box = (w, h, d, x, y, z, mat = M.metal, rx = 0) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
      m.position.set(x, y, z);
      if (rx) m.rotation.x = rx;
      m.castShadow = true;
      gun.add(m);
      return m;
    };
    const cyl = (r1, r2, h, x, y, z, mat = M.dark, rx = Math.PI / 2) => {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(r1, r2, h, 10), mat);
      m.position.set(x, y, z);
      m.rotation.x = rx;
      m.castShadow = true;
      gun.add(m);
      return m;
    };
    let mz = { x: 0, y: 0.03, z: 1.1 };

    if (kind === 'pistol') {
      gun.position.set(0.27, 1.40, 0.36);
      box(0.07, 0.09, 0.34, 0, 0.04, 0.12, M.metal);
      box(0.06, 0.21, 0.09, 0, -0.11, -0.02, M.dark, -0.26);
      box(0.02, 0.03, 0.12, 0, 0.095, 0.2, M.accent);
      box(0.012, 0.03, 0.02, 0, 0.105, -0.04, M.accent);
      cyl(0.016, 0.016, 0.08, 0, 0.04, 0.32, M.dark);
      mz = { x: 0, y: 0.045, z: 0.37 };
    } else if (kind === 'rifle') {
      box(0.13, 0.15, 0.66, 0, 0, 0.05, M.metal);
      box(0.10, 0.10, 0.42, 0, 0.0, 0.55, M.dark);
      cyl(0.025, 0.025, 0.5, 0, 0.03, 0.82, M.dark);
      cyl(0.04, 0.046, 0.10, 0, 0.03, 1.03, M.metal);
      box(0.09, 0.26, 0.13, 0, -0.19, 0.02, M.dark, 0.16);
      box(0.075, 0.22, 0.10, 0, -0.17, -0.15, M.dark, -0.32);
      box(0.09, 0.13, 0.26, 0, -0.02, -0.44, M.metal);
      box(0.135, 0.02, 0.5, 0, 0.085, 0.06, M.accent);
      box(0.02, 0.05, 0.02, 0, -0.19, 0.44, M.accent);
      mz = { x: 0, y: 0.03, z: 1.11 };
    } else if (kind === 'smg') {
      gun.position.set(0.30, 1.41, 0.30);
      box(0.11, 0.13, 0.46, 0, 0.02, 0.04, M.metal);
      box(0.09, 0.09, 0.26, 0, 0.03, 0.38, M.dark);
      cyl(0.022, 0.022, 0.26, 0, 0.035, 0.62, M.dark);
      box(0.07, 0.28, 0.10, 0, -0.19, 0.10, M.dark, 0.06);
      box(0.065, 0.2, 0.09, 0, -0.15, -0.14, M.dark, -0.3);
      box(0.06, 0.08, 0.22, 0, 0.01, -0.3, M.metal);
      box(0.115, 0.018, 0.34, 0, 0.09, 0.05, M.pink);
      box(0.02, 0.06, 0.02, 0, 0.15, 0.24, M.pink);
      mz = { x: 0, y: 0.035, z: 0.78 };
    } else if (kind === 'shotgun') {
      box(0.12, 0.13, 0.5, 0, 0, 0.04, M.metal);
      cyl(0.036, 0.036, 0.78, 0, 0.045, 0.62, M.dark);
      cyl(0.028, 0.028, 0.62, 0, -0.015, 0.56, M.dark);
      box(0.085, 0.075, 0.2, 0, -0.035, 0.6, M.wood);
      box(0.085, 0.22, 0.11, 0, -0.16, -0.12, M.wood, -0.32);
      box(0.09, 0.15, 0.34, 0, -0.035, -0.4, M.wood, 0.06);
      box(0.125, 0.02, 0.3, 0, 0.08, 0.08, M.hot);
      mz = { x: 0, y: 0.045, z: 1.02 };
    } else if (kind === 'sniper') {
      gun.position.set(0.30, 1.43, 0.24);
      box(0.11, 0.12, 0.62, 0, 0, 0.0, M.metal);
      box(0.085, 0.085, 0.4, 0, 0.01, 0.48, M.dark);
      cyl(0.02, 0.016, 0.95, 0, 0.03, 1.12, M.dark);
      cyl(0.045, 0.05, 0.12, 0, 0.03, 1.6, M.metal);
      // scope
      cyl(0.055, 0.055, 0.42, 0.0, 0.17, 0.12, M.dark);
      cyl(0.07, 0.062, 0.08, 0, 0.17, 0.36, M.metal);
      box(0.03, 0.07, 0.05, 0, 0.115, 0.0, M.metal);
      box(0.03, 0.07, 0.05, 0, 0.115, 0.24, M.metal);
      box(0.08, 0.2, 0.1, 0, -0.15, -0.08, M.dark, -0.3);
      box(0.085, 0.14, 0.36, 0, -0.02, -0.46, M.metal);
      box(0.06, 0.16, 0.2, 0, -0.12, 0.05, M.dark, 0.1);
      box(0.02, 0.03, 0.2, 0, 0.085, 0.0, M.gold);
      mz = { x: 0, y: 0.03, z: 1.68 };
    } else if (kind === 'rocket') {
      gun.position.set(0.34, 1.50, 0.18);
      const tube = cyl(0.105, 0.105, 1.18, 0, 0.02, 0.1, M.dark);
      tube.rotation.x = Math.PI / 2;
      cyl(0.095, 0.15, 0.3, 0, 0.02, 0.84, M.metal);
      cyl(0.13, 0.09, 0.16, 0, 0.02, -0.52, M.metal);
      // warhead tip
      const tip = cyl(0.02, 0.1, 0.3, 0, 0.02, 1.08, M.hot);
      tip.rotation.x = Math.PI / 2;
      box(0.08, 0.24, 0.1, 0, -0.2, -0.08, M.dark, -0.22);
      box(0.07, 0.2, 0.09, 0, -0.14, 0.26, M.dark, -0.15);
      box(0.16, 0.03, 0.44, 0, 0.115, 0.1, M.gold);
      box(0.03, 0.08, 0.1, 0, 0.18, 0.0, M.gold);
      mz = { x: 0, y: 0.02, z: 1.3 };
    }

    const anchor = new THREE.Object3D();
    anchor.position.set(mz.x, mz.y, mz.z);
    gun.add(anchor);
    gun.userData.muzzle = anchor;
    return gun;
  }

  _buildMuzzle() {
    this._flashMat = new THREE.MeshBasicMaterial({
      map: this._flashTex, color: 0xfff0c0, transparent: true, blending: THREE.AdditiveBlending,
      depthWrite: false, toneMapped: false,
    });
    const flash = new THREE.Group();
    const plane = new THREE.PlaneGeometry(0.55, 0.55);
    for (let i = 0; i < 3; i++) {
      const p = new THREE.Mesh(plane, this._flashMat);
      p.rotation.z = (i * Math.PI) / 3;
      flash.add(p);
    }
    flash.position.set(0, 0, 0.06);
    flash.visible = false;
    this.muzzleFlash = flash;

    const light = new THREE.PointLight(0xffcf8a, 0, 15, 2);
    this.muzzleLight = light;
  }

  _buildTracers() {
    const geo = new THREE.CylinderGeometry(0.022, 0.022, 1, 6, 1, true);
    geo.translate(0, 0.5, 0); // span 0..1 along +Y
    this.tracers = [];
    for (let i = 0; i < 28; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xbfe9ff, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending,
        depthWrite: false, toneMapped: false,
      });
      const m = new THREE.Mesh(geo, mat);
      m.visible = false;
      m.frustumCulled = false;
      this.scene.add(m);
      this.tracers.push({ mesh: m, life: 0 });
    }
    this._tracerIdx = 0;
  }

  _buildImpacts() {
    const geo = new THREE.PlaneGeometry(0.55, 0.55);
    this.impacts = [];
    for (let i = 0; i < 16; i++) {
      const mat = new THREE.MeshBasicMaterial({
        map: this._flashTex, color: 0xffc98a, transparent: true, opacity: 1, blending: THREE.AdditiveBlending,
        depthWrite: false, toneMapped: false,
      });
      const m = new THREE.Mesh(geo, mat);
      m.visible = false;
      m.frustumCulled = false;
      this.scene.add(m);
      this.impacts.push({ mesh: m, life: 0 });
    }
    this._impactIdx = 0;
  }

  _buildSparks() {
    const N = 320;
    const pos = new Float32Array(N * 3);
    const col = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) pos[i * 3 + 1] = -1000;

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const mat = new THREE.PointsMaterial({
      size: 0.17, map: this._dotTex, vertexColors: true, transparent: true,
      blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true, toneMapped: false,
    });
    const pts = new THREE.Points(geo, mat);
    pts.frustumCulled = false;
    this.scene.add(pts);

    this.sparks = {
      count: N, head: 0, geo, pts, pos, col,
      vel: new Float32Array(N * 3),
      base: new Float32Array(N * 3),
      life: new Float32Array(N),
      max: new Float32Array(N),
    };
  }

  _buildExplosions() {
    this.explosions = [];
    for (let i = 0; i < 5; i++) {
      const g = new THREE.Group();
      const sprMat = new THREE.SpriteMaterial({
        map: this._flashTex, color: 0xffb060, transparent: true, blending: THREE.AdditiveBlending,
        depthWrite: false, toneMapped: false,
      });
      const spr = new THREE.Sprite(sprMat);
      g.add(spr);
      const ringMat = new THREE.MeshBasicMaterial({
        color: 0xffc070, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending,
        depthWrite: false, side: THREE.DoubleSide, toneMapped: false,
      });
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.86, 1.0, 36), ringMat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.12;
      g.add(ring);
      const flameMat = new THREE.MeshBasicMaterial({
        color: 0xff7a2f, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending,
        depthWrite: false, toneMapped: false,
      });
      const flame = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 10), flameMat);
      flame.position.y = 0.6;
      g.add(flame);
      const light = new THREE.PointLight(0xffa040, 0, 34, 2);
      light.position.y = 1.4;
      g.add(light);
      g.visible = false;
      this.scene.add(g);
      this.explosions.push({ group: g, spr, ring, flame, light, sprMat, ringMat, flameMat, life: 0, max: 0.55, radius: 5 });
    }
    this._expIdx = 0;
  }

  _buildGrenades() {
    const geo = new THREE.SphereGeometry(0.11, 12, 10);
    for (let i = 0; i < 4; i++) {
      const mat = new THREE.MeshStandardMaterial({ color: 0x1f3324, roughness: 0.5, metalness: 0.6, emissive: 0x3a1a00, emissiveIntensity: 0.6 });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.visible = false;
      mesh.castShadow = true;
      const band = new THREE.Mesh(new THREE.TorusGeometry(0.115, 0.02, 6, 14), new THREE.MeshStandardMaterial({ color: 0x220a00, emissive: 0xff8a3d, emissiveIntensity: 2.2 }));
      band.rotation.x = Math.PI / 2;
      mesh.add(band);
      this.scene.add(mesh);
      this._grenades.push({ mesh, vel: new THREE.Vector3(), fuse: 0, active: false });
    }
  }

  _bindHud() {
    const $ = (id) => document.getElementById(id);
    this.elCrosshair = $('crosshair');
    this.elHitmarker = $('hitmarker');
    this.elAmmo = $('ammo');
    this.elReserve = $('reserve');
    this.elWeaponName = $('weapon-name');
    this.elWeaponIcon = $('weapon-icon');
    this.elReload = $('reload-tag');
    this.elGrenades = $('grenade-count');
    this.elSlots = Array.from(document.querySelectorAll('#slot-bar .slot'));
    if (this.elReload) this.elReload.style.opacity = '0';
    this._refreshAmmo();
    this._refreshWeaponHud();
  }

  /* ---------------- per-frame ---------------- */

  update(dt, input) {
    const cfg = this.config;

    this._cooldown -= dt;
    this._switchT -= dt;
    this._grenadeCd -= dt;
    this._flashTime -= dt;
    if (this._flashTime <= 0 && this.muzzleFlash.visible) {
      this.muzzleFlash.visible = false;
      this.muzzleLight.intensity = 0;
    }
    if (this._noAmmoT > 0) {
      this._noAmmoT -= dt;
      if (this._noAmmoT <= 0 && this.elReload) this.elReload.style.opacity = '0';
    }

    if (this.reloading) {
      this._reloadT -= dt;
      if (this._reloadT <= 0) this._finishReload();
    }

    const locked = input.locked;

    // ---- weapon switching (1-6 / Q / wheel) ----
    const slot = input.consumeWeaponSlot?.();
    if (slot) {
      const id = this.order[slot - 1];
      if (id) this.switchTo(id);
    }
    const cyc = input.consumeWeaponCycle?.();
    if (cyc) {
      const i = this.order.indexOf(this.current);
      const n = this.order.length;
      this.switchTo(this.order[((i + cyc) % n + n) % n]);
    }
    // grenade throw (G)
    if (locked && !this.vehicleMode && input.consumeGrenade?.()) this.throwGrenade();

    const ads = locked && input.aiming && !this.vehicleMode && !this.reloading;

    // ---- dynamic spread + crosshair ----
    let base = ads ? cfg.spreadAds : cfg.spreadHip;
    base += Math.min(this.player.speed / 9.4, 1) * cfg.spreadMove;
    if (this.player.crouching) base *= 0.7;
    this._bloom = Math.max(0, this._bloom - dt * 0.24);
    this.spread = Math.min(cfg.spreadMax, base + this._bloom);
    if (this.elCrosshair) {
      this.elCrosshair.style.setProperty('--spread', (6 + this.spread * 620).toFixed(1) + 'px');
      this.elCrosshair.classList.toggle('ads', ads);
      this.elCrosshair.classList.toggle('sniper', ads && cfg.adsFov < 30);
    }

    // ---- FOV zoom while aiming ----
    if (!this.vehicleMode) {
      const targetFov = ads ? cfg.adsFov : cfg.hipFov;
      if (Math.abs(this.camera.fov - targetFov) > 0.05) {
        this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 12, dt);
        this.camera.updateProjectionMatrix();
      }
    }

    // ---- reload / fire ----
    if (locked && !this.vehicleMode && input.consumeReload()) this.startReload();

    const firing = locked && !this.vehicleMode && input.firing;
    let trigger = false;
    if (cfg.fireMode === 'auto') trigger = firing;
    else trigger = firing && !this._prevFiring;
    this._prevFiring = firing;

    if (trigger && !this.reloading && this._switchT <= 0 && this._cooldown <= 0) {
      if (this.ammo > 0) {
        this._shoot(input, ads);
      } else {
        this.audio?.play('empty', { volume: 0.5 });
        this._prevFiring = true;
        this._cooldown = 0.26;
        if (this.reserve > 0) this.startReload();
        else this._showNoAmmo();
      }
    }

    this._updateTracers(dt);
    this._updateImpacts(dt);
    this._updateSparks(dt);
    this._updateExplosions(dt);
    this._updateGrenades(dt);
    this._updateGunPose(dt, input, ads, locked);

    if (this._hitTimer > 0) {
      this._hitTimer -= dt;
      if (this._hitTimer <= 0 && this.elHitmarker) this.elHitmarker.classList.remove('show', 'head');
    }

    this._refreshAmmo();
  }

  /** Weapon switch (ammo save/restore + model + HUD). */
  switchTo(id, instant = false) {
    if (!WEAPONS[id] || (id === this.current && !instant)) return;
    if (!instant) {
      this.states[this.current].ammo = this.ammo;
      this.states[this.current].reserve = this.reserve;
      if (this.reloading) {
        this.reloading = false;
        if (this.elReload) this.elReload.style.opacity = '0';
      }
      this._switchT = 0.4;
      this._cooldown = Math.max(this._cooldown, 0.4);
      this.audio?.play('reload', { volume: 0.28, rate: 1.5 });
    } else {
      this.states[this.current] = { ammo: this.ammo, reserve: this.reserve };
    }
    this._applyWeapon(id, instant);
  }

  _applyWeapon(id, instant) {
    this.current = id;
    this.config = WEAPONS[id];
    const st = this.states[id] || (this.states[id] = { ammo: this.config.magSize, reserve: this.config.reserve });
    this.ammo = st.ammo;
    this.reserve = st.reserve;
    this._bloom = 0;
    this._noAmmoT = 0;
    this._prevFiring = true; // naye weapon par trigger pehle release ho

    for (const k of WEAPON_ORDER) if (this.guns[k]) this.guns[k].visible = k === id;
    const gun = this.guns[id];
    const anchor = gun.userData.muzzle;
    anchor.add(this.muzzleFlash);
    anchor.add(this.muzzleLight);
    this.muzzleAnchor = anchor;
    this.gun = gun;
    // capture base pose for procedural animation
    if (!gun.userData.basePos) gun.userData.basePos = gun.position.clone();
    if (gun.userData.baseRot === undefined) gun.userData.baseRot = { x: gun.rotation.x, y: gun.rotation.y, z: gun.rotation.z };

    this._refreshAmmo();
    this._refreshWeaponHud();
  }

  /* ---------------- weapon feel / animation ---------------- */

  _updateGunPose(dt, input, ads, locked) {
    const gun = this.gun;
    if (!gun) return;
    const base = gun.userData.basePos;
    if (!base) return;
    const baseRot = gun.userData.baseRot || { x: 0, y: 0, z: 0 };

    const moving = locked && (Math.abs(input.moveX || 0) > 0.01 || Math.abs(input.moveZ || 0) > 0.01);
    const sprint = moving && input.sprinting && !ads;
    const speed = sprint ? 10.5 : moving ? 7.0 : 2.2;
    const amp = sprint ? 0.018 : moving ? 0.010 : 0.003;
    this._bobT += dt * speed;

    // recoil kick recovery
    this._gunKick = THREE.MathUtils.damp(this._gunKick, 0, 14, dt);
    this._gunKickZ = THREE.MathUtils.damp(this._gunKickZ, 0, 12, dt);
    this._adsAmt = THREE.MathUtils.damp(this._adsAmt, ads ? 1 : 0, 10, dt);

    // sway (mouse/look)
    const lookX = (input.lookDeltaX || 0);
    const lookY = (input.lookDeltaY || 0);
    this._swayX = THREE.MathUtils.damp(this._swayX, THREE.MathUtils.clamp(-lookX * 0.0008, -0.05, 0.05), 8, dt);
    this._swayY = THREE.MathUtils.damp(this._swayY, THREE.MathUtils.clamp(-lookY * 0.0008, -0.04, 0.04), 8, dt);

    const bobY = Math.sin(this._bobT) * amp;
    const bobX = Math.cos(this._bobT * 0.5) * amp * 0.6;
    const reloadDip = this.reloading ? -0.08 : 0;
    const reloadTilt = this.reloading ? 0.35 : 0;
    const switchDip = this._switchT > 0 ? -0.12 * (this._switchT / 0.4) : 0;
    const adsX = (0.0 - base.x) * 0.35 * this._adsAmt; // subtle center when ADS
    const adsY = (-0.02) * this._adsAmt;
    const adsZ = (-0.03) * this._adsAmt;

    gun.position.x = base.x + bobX + this._swayX + adsX;
    gun.position.y = base.y + bobY + reloadDip + switchDip + adsY + this._gunKick * -0.02;
    gun.position.z = base.z + adsZ + this._gunKickZ;

    gun.rotation.x = baseRot.x - this._gunKick * 0.35 + reloadTilt + this._swayY;
    gun.rotation.y = baseRot.y + this._swayX * 0.4;
    gun.rotation.z = baseRot.z + this._swayX * 0.25 + (this.reloading ? 0.12 : 0);
  }

  /* ---------------- firing ---------------- */

  _shoot(input, ads) {
    const cfg = this.config;
    this.ammo--;
    this.shots++;
    this._cooldown = 60 / cfg.rpm;

    // recoil (ADS me kam)
    const rm = ads ? 0.62 : 1;
    input.addRecoil(
      cfg.recoilPitch * rm * (0.85 + Math.random() * 0.3),
      cfg.recoilYaw * rm * (Math.random() * 2 - 1)
    );
    this._bloom = Math.min(cfg.spreadMax, this._bloom + cfg.spreadBloom);
    // viewmodel kick (animation feel)
    this._gunKick = Math.min(1.6, this._gunKick + 0.35 + (cfg.recoilPitch || 0) * 10);
    this._gunKickZ = Math.min(0.08, this._gunKickZ - (0.012 + (cfg.recoilPitch || 0) * 0.6));

    // muzzle flash
    this.muzzleFlash.visible = true;
    this.muzzleFlash.rotation.z = Math.random() * Math.PI;
    this.muzzleFlash.scale.setScalar((cfg.explosive ? 1.4 : 0.8) + Math.random() * 0.5);
    this.muzzleLight.intensity = (cfg.explosive ? 40 : 26) + Math.random() * 12;
    this._flashTime = 0.05;

    // audio
    const sfx = cfg.sfx || { key: 'gun', rate: 1, vol: 0.5 };
    this.audio?.play(sfx.key, { volume: sfx.vol, rate: sfx.rate * (0.94 + Math.random() * 0.12) });

    // polish: shell casing eject + recoil-based camera shake (weapon ke hisaab se)
    this.fx?.ejectCasing(this.camera);
    this.player.addShake?.(Math.min(0.8, cfg.recoilPitch * 12));

    // ---- shot direction (camera through crosshair + cone spread) ----
    const baseDir = new THREE.Vector3();
    this.camera.getWorldDirection(baseDir).normalize();
    const origin = this.camera.position;
    const muzzle = this.muzzleAnchor.getWorldPosition(new THREE.Vector3());
    const pellets = cfg.pellets || 1;
    const objs = this.targets.length ? this.city.occluders.concat(this.targets) : this.city.occluders;
    let rocketPoint = null;

    for (let p = 0; p < pellets; p++) {
      const dir = baseDir.clone();
      const cone = this.spread * (pellets > 1 ? 1.15 : 1);
      if (cone > 0) {
        const a = Math.random() * Math.PI * 2;
        const r = Math.sqrt(Math.random()) * Math.tan(cone);
        const right = new THREE.Vector3().crossVectors(dir, this._UP);
        if (right.lengthSq() < 1e-6) right.set(1, 0, 0);
        right.normalize();
        const up = new THREE.Vector3().crossVectors(right, dir).normalize();
        dir.addScaledVector(right, Math.cos(a) * r).addScaledVector(up, Math.sin(a) * r).normalize();
      }

      this._ray.set(origin, dir);
      this._ray.far = cfg.range;
      const hits = this._ray.intersectObjects(objs, true);

      let point, normal;
      if (hits.length) {
        const h = hits[0];
        point = h.point.clone();
        normal = h.face
          ? h.face.normal.clone().transformDirection(h.object.matrixWorld).normalize()
          : dir.clone().negate();

        const target = this._findTarget(h.object);
        if (cfg.explosive) {
          rocketPoint = point.clone();
        } else if (target && typeof target.takeDamage === 'function') {
          let dmg = cfg.damage;
          let head = false;
          if (!target.flying && target.height) {
            const hy = point.y - target.position.y;
            if (hy > target.height * ARSENAL.headshotHeightFrac) { head = true; dmg *= cfg.headMul; }
          }
          this.hitsLanded++;
          if (this.onHitTarget) this.onHitTarget(target, h, dmg, point, normal, { weapon: cfg.id, weaponName: cfg.name, headshot: head });
          this._showHitmarker(head);
          this._spawnSparks(point, normal, head ? 12 : 6);
          if (head) this._spawnImpact(point, normal);
        } else {
          if (p === 0) this.audio?.play('imp' + ((Math.random() * 3) | 0), { volume: 0.3, rate: 0.9 + Math.random() * 0.25 });
          this._spawnImpact(point, normal);
          this._spawnSparks(point, normal, 6);
          // bullet hole decal (surface par bullet mark)
          this.fx?.decal(point, normal, { size: cfg.pellets > 1 ? 0.21 : 0.16 });
        }
        if (!cfg.explosive && p < 4) this._spawnTracer(muzzle, point);
      } else {
        point = origin.clone().addScaledVector(dir, cfg.range);
        if (p === 0) this._spawnTracer(muzzle, point);
      }
    }

    if (cfg.explosive) {
      const hitP = rocketPoint || origin.clone().addScaledVector(baseDir, cfg.range);
      this._spawnTracer(muzzle, hitP);
      this._explode(hitP, cfg.splash || 7, cfg.damage, { weapon: cfg.id, weaponName: cfg.name, headshot: false });
    }
  }

  _findTarget(obj) {
    let o = obj;
    while (o) {
      if (o.userData && o.userData.hitTarget) return o.userData.hitTarget;
      o = o.parent;
    }
    return null;
  }

  /* ---------------- explosions + grenades ---------------- */

  _explode(pos, radius, maxDmg, meta) {
    // visual burst
    const ex = this.explosions[this._expIdx];
    this._expIdx = (this._expIdx + 1) % this.explosions.length;
    ex.group.position.copy(pos);
    ex.group.visible = true;
    ex.life = ex.max = 0.58;
    ex.radius = radius;
    ex.sprMat.opacity = 1;
    ex.ringMat.opacity = 0.85;
    ex.flameMat.opacity = 0.6;
    ex.ring.scale.setScalar(0.4);
    ex.spr.scale.setScalar(radius * 1.4);
    ex.flame.scale.setScalar(0.3);
    ex.light.intensity = 55;

    this.audio?.play('carHit', { volume: 0.68, rate: 0.68 + Math.random() * 0.1 });
    this.audio?.play('hurt', { volume: 0.42, rate: 0.55 });
    this.audio?.play('boom', { volume: 0.55, rate: 0.82 + Math.random() * 0.15 });

    // polish: ground scorch mark + distance-based camera shake
    this.fx?.scorch(pos, radius);
    const pd = this.player.position.distanceTo(pos);
    const shakeK = Math.max(0, 1 - pd / (radius * 5 + 6));
    this.player.addShake?.(0.25 + shakeK * 0.65);

    // sparks burst
    const s = this.sparks;
    for (let k = 0; k < 26; k++) {
      const i = s.head;
      s.head = (s.head + 1) % s.count;
      s.pos[i * 3] = pos.x + (Math.random() - 0.5) * 0.6;
      s.pos[i * 3 + 1] = pos.y + 0.2 + Math.random() * 0.5;
      s.pos[i * 3 + 2] = pos.z + (Math.random() - 0.5) * 0.6;
      const a = Math.random() * Math.PI * 2;
      const sp = 4 + Math.random() * 11;
      s.vel[i * 3] = Math.cos(a) * sp;
      s.vel[i * 3 + 1] = 3 + Math.random() * 9;
      s.vel[i * 3 + 2] = Math.sin(a) * sp;
      const life = 0.4 + Math.random() * 0.5;
      s.life[i] = life; s.max[i] = life;
      const r = 1.0, g = 0.45 + Math.random() * 0.4, b = 0.1 + Math.random() * 0.2;
      s.base[i * 3] = r; s.base[i * 3 + 1] = g; s.base[i * 3 + 2] = b;
      s.col[i * 3] = r; s.col[i * 3 + 1] = g; s.col[i * 3 + 2] = b;
    }
    s.geo.attributes.position.needsUpdate = true;
    s.geo.attributes.color.needsUpdate = true;

    this.onExplosion?.(pos, radius);

    // radius damage (enemy groups -> userData.hitTarget)
    const up = new THREE.Vector3(0, 1, 0);
    const list = this.targets.slice();
    for (let i = 0; i < list.length; i++) {
      const grp = list[i];
      const t = grp && grp.userData ? grp.userData.hitTarget : null;
      if (!t || t.dead || typeof t.takeDamage !== 'function') continue;
      const tr = t.radius || 0.4;
      const cy = t.position.y + (t.flying ? 0 : (t.height || 1.7) * 0.55);
      const d = Math.hypot(t.position.x - pos.x, cy - pos.y, t.position.z - pos.z);
      if (d > radius + tr) continue;
      const falloff = 1 - Math.min(1, d / (radius + tr));
      const dmg = maxDmg * (0.3 + 0.7 * falloff);
      this.hitsLanded++;
      if (this.onHitTarget) this.onHitTarget(t, null, dmg, pos, up, Object.assign({}, meta, { splash: true, headshot: false }));
    }
    this._showHitmarker(false);
  }

  _updateExplosions(dt) {
    for (let i = 0; i < this.explosions.length; i++) {
      const ex = this.explosions[i];
      if (!ex.group.visible) continue;
      ex.life -= dt;
      if (ex.life <= 0) { ex.group.visible = false; ex.light.intensity = 0; continue; }
      const f = 1 - ex.life / ex.max;           // 0..1
      const r = ex.radius || 5;
      const e = 1 - Math.pow(1 - f, 2.2);
      ex.spr.scale.setScalar(r * (0.9 + e * 2.1));
      ex.sprMat.opacity = Math.pow(1 - f, 1.4);
      ex.ring.scale.setScalar(0.5 + e * r * 0.55);
      ex.ringMat.opacity = (1 - f) * 0.8;
      ex.flame.scale.setScalar(Math.max(0.05, (0.7 + e * 1.5) * r * 0.3));
      ex.flameMat.opacity = Math.pow(1 - f, 1.8) * 0.65;
      ex.light.intensity = (1 - f) * 60;
    }
  }

  /* ---------------- grenades ---------------- */

  throwGrenade() {
    if (this._grenadeCd > 0) return;
    if (this.grenades <= 0) { this.audio?.play('empty', { volume: 0.45 }); return; }
    this.grenades--;
    this._grenadeCd = GRENADE.cooldown;
    const g = this._grenades[this._grenadeIdx];
    this._grenadeIdx = (this._grenadeIdx + 1) % this._grenades.length;
    const dir = new THREE.Vector3();
    this.camera.getWorldDirection(dir);
    const p = this.player.position;
    g.mesh.position.set(p.x, p.y + 1.55, p.z).addScaledVector(dir, 0.6);
    g.vel.copy(dir).multiplyScalar(GRENADE.throwSpeed).add(new THREE.Vector3(0, GRENADE.throwLift, 0));
    if (this.player.velocity) g.vel.addScaledVector(this.player.velocity, 0.4);
    g.fuse = GRENADE.fuse;
    g.active = true;
    g.mesh.visible = true;
    this.audio?.play('reload', { volume: 0.26, rate: 1.55 });
    this._refreshWeaponHud();
  }

  _updateGrenades(dt) {
    for (let i = 0; i < this._grenades.length; i++) {
      const g = this._grenades[i];
      if (!g.active) continue;
      g.fuse -= dt;
      g.vel.y -= GRENADE.gravity * dt;
      const m = g.mesh;
      m.position.addScaledVector(g.vel, dt);
      m.rotation.x += dt * 9;
      m.rotation.z += dt * 6;
      const gy = this.city.groundHeightAt(m.position.x, m.position.z) + 0.11;
      if (m.position.y < gy) {
        m.position.y = gy;
        if (g.vel.y < -1.6) {
          g.vel.y = -g.vel.y * GRENADE.bounce;
          g.vel.x *= GRENADE.friction; g.vel.z *= GRENADE.friction;
          this.audio?.play('imp0', { volume: 0.22, rate: 1.3 });
        } else {
          g.vel.y = 0;
          g.vel.x *= Math.max(0, 1 - 4 * dt);
          g.vel.z *= Math.max(0, 1 - 4 * dt);
        }
      }
      if (g.fuse <= 0) {
        g.active = false;
        g.mesh.visible = false;
        const pos = m.position.clone();
        pos.y = Math.max(pos.y, this.city.groundHeightAt(pos.x, pos.z) + 0.15);
        this._explode(pos, GRENADE.radius, GRENADE.damage, { weapon: 'grenade', weaponName: 'FRAG', headshot: false });
      }
    }
  }

  /* ---------------- pooled fx ---------------- */

  _spawnTracer(start, end) {
    const t = this.tracers[this._tracerIdx];
    this._tracerIdx = (this._tracerIdx + 1) % this.tracers.length;
    const dir = this._tmpA.subVectors(end, start);
    const len = dir.length();
    if (len < 0.05) { t.mesh.visible = false; return; }
    dir.normalize();
    t.mesh.position.copy(start);
    t.mesh.quaternion.setFromUnitVectors(this._UP, dir);
    t.mesh.scale.set(1, len, 1);
    t.mesh.visible = true;
    t.mesh.material.opacity = 0.9;
    t.life = 0.06;
    t.max = 0.06;
  }

  _updateTracers(dt) {
    for (let i = 0; i < this.tracers.length; i++) {
      const t = this.tracers[i];
      if (!t.mesh.visible) continue;
      t.life -= dt;
      if (t.life <= 0) { t.mesh.visible = false; continue; }
      t.mesh.material.opacity = (t.life / t.max) * 0.9;
    }
  }

  _spawnImpact(point, normal) {
    const im = this.impacts[this._impactIdx];
    this._impactIdx = (this._impactIdx + 1) % this.impacts.length;
    const n = this._tmpB.copy(normal);
    im.mesh.position.copy(point).addScaledVector(n, 0.02);
    im.mesh.lookAt(this._tmpA.copy(im.mesh.position).add(n));
    im.mesh.scale.setScalar(0.7 + Math.random() * 0.5);
    im.mesh.material.opacity = 1;
    im.mesh.visible = true;
    im.life = 0.16;
    im.max = 0.16;
  }

  _updateImpacts(dt) {
    for (let i = 0; i < this.impacts.length; i++) {
      const im = this.impacts[i];
      if (!im.mesh.visible) continue;
      im.life -= dt;
      if (im.life <= 0) { im.mesh.visible = false; continue; }
      const f = im.life / im.max;
      im.mesh.material.opacity = f;
      im.mesh.scale.multiplyScalar(1 + dt * 6);
    }
  }

  _spawnSparks(point, normal, count = 6) {
    const s = this.sparks;
    const nSparks = count + ((Math.random() * 4) | 0);
    for (let k = 0; k < nSparks; k++) {
      const i = s.head;
      s.head = (s.head + 1) % s.count;

      s.pos[i * 3] = point.x;
      s.pos[i * 3 + 1] = point.y;
      s.pos[i * 3 + 2] = point.z;

      const speed = 1.6 + Math.random() * 3.4;
      const vx = normal.x + (Math.random() - 0.5) * 1.5;
      const vy = normal.y + (Math.random() - 0.5) * 1.5 + 0.7;
      const vz = normal.z + (Math.random() - 0.5) * 1.5;
      const l = Math.hypot(vx, vy, vz) || 1;
      s.vel[i * 3] = (vx / l) * speed;
      s.vel[i * 3 + 1] = (vy / l) * speed;
      s.vel[i * 3 + 2] = (vz / l) * speed;

      const life = 0.22 + Math.random() * 0.4;
      s.life[i] = life;
      s.max[i] = life;

      const r = 1.0, g = 0.72 + Math.random() * 0.28, b = 0.32 + Math.random() * 0.35;
      s.base[i * 3] = r; s.base[i * 3 + 1] = g; s.base[i * 3 + 2] = b;
      s.col[i * 3] = r; s.col[i * 3 + 1] = g; s.col[i * 3 + 2] = b;
    }
    s.geo.attributes.position.needsUpdate = true;
    s.geo.attributes.color.needsUpdate = true;
  }

  _updateSparks(dt) {
    const s = this.sparks;
    let any = false;
    for (let i = 0; i < s.count; i++) {
      if (s.life[i] <= 0) continue;
      any = true;
      s.life[i] -= dt;
      if (s.life[i] <= 0) {
        s.pos[i * 3 + 1] = -1000;
        s.col[i * 3] = s.col[i * 3 + 1] = s.col[i * 3 + 2] = 0;
        continue;
      }
      s.vel[i * 3 + 1] -= 15 * dt;
      s.pos[i * 3] += s.vel[i * 3] * dt;
      s.pos[i * 3 + 1] += s.vel[i * 3 + 1] * dt;
      s.pos[i * 3 + 2] += s.vel[i * 3 + 2] * dt;
      const f = s.life[i] / s.max[i];
      s.col[i * 3] = s.base[i * 3] * f;
      s.col[i * 3 + 1] = s.base[i * 3 + 1] * f;
      s.col[i * 3 + 2] = s.base[i * 3 + 2] * f;
    }
    if (any) {
      s.geo.attributes.position.needsUpdate = true;
      s.geo.attributes.color.needsUpdate = true;
    }
  }

  /* ---------------- reload + hud ---------------- */

  startReload() {
    if (this.reloading) return;
    if (this.ammo >= this.config.magSize || this.reserve <= 0) return;
    this.reloading = true;
    this._reloadT = this.config.reloadTime;
    this.audio?.play('reload', { volume: 0.5 });
    if (this.elReload) { this.elReload.style.opacity = '1'; this.elReload.textContent = 'RELOADING…'; }
  }

  _finishReload() {
    this.reloading = false;
    const need = this.config.magSize - this.ammo;
    const give = Math.min(need, this.reserve);
    this.ammo += give;
    this.reserve -= give;
    this.audio?.play('reload', { volume: 0.4, rate: 1.25 });
    if (this.elReload) this.elReload.style.opacity = '0';
    this._refreshAmmo();
  }

  _showNoAmmo() {
    this._noAmmoT = 0.9;
    if (this.elReload) { this.elReload.style.opacity = '1'; this.elReload.textContent = 'NO AMMO'; }
  }

  _refreshAmmo() {
    if (this.elAmmo) this.elAmmo.textContent = String(this.ammo).padStart(2, '0');
    if (this.elReserve) this.elReserve.textContent = String(this.reserve);
    if (this.elAmmo) this.elAmmo.classList.toggle('low', this.ammo <= Math.max(2, Math.ceil(this.config.magSize * 0.2)));
  }

  _refreshWeaponHud() {
    if (this.elWeaponName) this.elWeaponName.textContent = this.config.name;
    if (this.elWeaponIcon) {
      const icoId = this.current === 'rocket' ? 'launcher' : this.current;
      this.elWeaponIcon.src = `./assets/ui/icons/icon-wpn-${icoId}.png`;
    }
    if (this.elGrenades) {
      this.elGrenades.textContent = 'FRAG ×' + this.grenades;
      this.elGrenades.classList.toggle('zero', this.grenades <= 0);
    }
    for (let i = 0; i < this.elSlots.length; i++) {
      const el = this.elSlots[i];
      const w = this.order[i];
      const st = this.states[w];
      el.classList.toggle('active', w === this.current);
      el.classList.toggle('empty', !st || (st.ammo + st.reserve) <= 0);
    }
  }

  /** Mission reward: saare weapons ka ammo + grenades full. */
  refillAmmo() {
    this.reloading = false;
    this._reloadT = 0;
    for (const id of WEAPON_ORDER) {
      this.states[id] = { ammo: WEAPONS[id].magSize, reserve: WEAPONS[id].reserve };
    }
    this.ammo = this.states[this.current].ammo;
    this.reserve = this.states[this.current].reserve;
    this.grenades = Math.max(this.grenades, GRENADE.refillOnMission);
    if (this.elReload) this.elReload.style.opacity = '0';
    this._refreshAmmo();
    this._refreshWeaponHud();
  }

  /** Ammo pickup: current weapon me kuch reserve rounds + ek grenade. */
  giveAmmo() {
    let added = 0;
    for (const id of WEAPON_ORDER) {
      const cfg = WEAPONS[id];
      const st = this.states[id];
      if (!st) continue;
      if (id === this.current) { st.reserve += cfg.magSize * 2; added += cfg.magSize * 2; }
      else if (id !== 'rocket' && id !== 'sniper') { st.reserve += Math.ceil(cfg.magSize); }
    }
    if (this.current === 'sniper') this.states.sniper.reserve += 5;
    if (this.current === 'rocket') this.states.rocket.reserve += 1;
    this.reserve = this.states[this.current].reserve;
    const hadG = this.grenades;
    this.grenades = Math.min(this.grenadeMax, this.grenades + GRENADE.pickupAdd);
    this._refreshAmmo();
    this._refreshWeaponHud();
    return { rounds: added, grenade: this.grenades > hadG };
  }

  _showHitmarker(headshot) {
    this._hitTimer = headshot ? 0.2 : 0.14;
    if (this.elHitmarker) {
      this.elHitmarker.classList.add('show');
      this.elHitmarker.classList.toggle('head', !!headshot);
    }
  }
}
