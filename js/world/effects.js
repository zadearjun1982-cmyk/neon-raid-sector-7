import * as THREE from 'three';
import { FX } from '../config.js?v=13';

/**
 * WorldFX — visual atmosphere + micro-detail layer (Phase 3 polish):
 *  - Bullet decals (pooled bullet-hole planes; pooled scorch marks for explosions)
 *  - Shell casings (pooled brass cylinders with simple gravity + bounce physics)
 *  - Rain (LineSegments drops camera ke aas-paas girti hain, wind ke saath)
 *  - Distant lightning flashes + thunder rumble
 *
 * Sab kuch config.FX se tune hota hai; koi external asset nahi (textures procedural).
 */

const rand = (a, b) => a + Math.random() * (b - a);

/* ---------------- procedural textures ---------------- */

function makeHoleTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const x = c.getContext('2d');
  x.clearRect(0, 0, 128, 128);
  // soft dark halo
  let g = x.createRadialGradient(64, 64, 2, 64, 64, 58);
  g.addColorStop(0, 'rgba(0,0,0,0.95)');
  g.addColorStop(0.28, 'rgba(8,6,12,0.85)');
  g.addColorStop(0.55, 'rgba(20,16,26,0.35)');
  g.addColorStop(1, 'rgba(20,16,26,0)');
  x.fillStyle = g;
  x.fillRect(0, 0, 128, 128);
  // bright chipped rim
  x.strokeStyle = 'rgba(190,180,200,0.35)';
  x.lineWidth = 2;
  x.beginPath(); x.arc(64, 64, 19, 0, Math.PI * 2); x.stroke();
  // radial cracks
  x.strokeStyle = 'rgba(0,0,0,0.7)';
  for (let i = 0; i < 9; i++) {
    const a = Math.random() * Math.PI * 2;
    const len = 22 + Math.random() * 30;
    x.lineWidth = 1 + Math.random() * 1.4;
    x.beginPath();
    x.moveTo(64 + Math.cos(a) * 12, 64 + Math.sin(a) * 12);
    x.lineTo(64 + Math.cos(a + rand(-0.2, 0.2)) * len, 64 + Math.sin(a + rand(-0.2, 0.2)) * len);
    x.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function makeScorchTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const x = c.getContext('2d');
  x.clearRect(0, 0, 128, 128);
  const g = x.createRadialGradient(64, 64, 4, 64, 64, 62);
  g.addColorStop(0, 'rgba(0,0,0,0.88)');
  g.addColorStop(0.45, 'rgba(10,6,10,0.62)');
  g.addColorStop(0.8, 'rgba(18,10,14,0.22)');
  g.addColorStop(1, 'rgba(18,10,14,0)');
  x.fillStyle = g;
  x.fillRect(0, 0, 128, 128);
  // radial streaks
  x.strokeStyle = 'rgba(0,0,0,0.35)';
  for (let i = 0; i < 22; i++) {
    const a = Math.random() * Math.PI * 2;
    x.lineWidth = 1 + Math.random() * 2;
    x.beginPath();
    x.moveTo(64 + Math.cos(a) * 10, 64 + Math.sin(a) * 10);
    x.lineTo(64 + Math.cos(a) * rand(34, 60), 64 + Math.sin(a) * rand(34, 60));
    x.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/* ---------------- WorldFX ---------------- */

export class WorldFX {
  constructor(scene, camera, city, engine, audio, player) {
    this.scene = scene;
    this.camera = camera;
    this.city = city;
    this.engine = engine;
    this.audio = audio;
    this.player = player;

    this.decals = [];        // { mesh, life, max }
    this.scorches = [];
    this.casings = [];       // { mesh, vel, rot, life, active, bounced }
    this._decalIdx = 0;
    this._scorchIdx = 0;
    this._casingIdx = 0;

    this.rain = null;
    this._rainData = null;

    this.smokePool = [];     // pooled smoke puffs (damaged / wrecked car, explosions)
    this._smokeIdx = 0;

    this._t = 0;
    this._flash = 0;
    this._lightT = rand(FX.lightningMinSec || 16, FX.lightningMaxSec || 34);
    this.lightningEnabled = !!FX.lightning;

    this.stats = { decals: 0, casings: 0, lightning: 0 };
    this._tmp = new THREE.Vector3();
    this._right = new THREE.Vector3();
    this._fwd = new THREE.Vector3();
    this._up = new THREE.Vector3();
  }

  build() {
    this._buildDecals();
    this._buildCasings();
    this._buildSmoke();
    if (FX.rain) this._buildRain();
  }

  /* ---------------- smoke puffs ---------------- */

  _buildSmoke() {
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const x = c.getContext('2d');
    const g = x.createRadialGradient(32, 32, 2, 32, 32, 31);
    g.addColorStop(0, 'rgba(255,255,255,0.9)');
    g.addColorStop(0.45, 'rgba(255,255,255,0.42)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g;
    x.fillRect(0, 0, 64, 64);
    const tex = new THREE.CanvasTexture(c);
    for (let i = 0; i < 36; i++) {
      const mat = new THREE.SpriteMaterial({ map: tex, color: 0x8d97ad, transparent: true, opacity: 0, depthWrite: false });
      const s = new THREE.Sprite(mat);
      s.visible = false;
      this.scene.add(s);
      this.smokePool.push({ sprite: s, vel: new THREE.Vector3(), life: 0, max: 1, size: 1, grow: 1.3, alpha: 0.5 });
    }
  }

  /**
   * Ek smoke puff spawn karo (engine damage / wreck / blast).
   * @param {THREE.Vector3} pos
   * @param {{dark?:boolean,size?:number,life?:number,alpha?:number,up?:number}} o
   */
  smoke(pos, { dark = false, size = 0.8, life = 1.2, alpha = 0.5, up = 1.6 } = {}) {
    if (!this.smokePool.length || !pos) return;
    const p = this.smokePool[this._smokeIdx];
    this._smokeIdx = (this._smokeIdx + 1) % this.smokePool.length;
    p.sprite.position.copy(pos);
    p.vel.set(rand(-0.5, 0.5), up * rand(0.7, 1.2), rand(-0.5, 0.5));
    p.life = p.max = life * rand(0.85, 1.15);
    p.size = size * rand(0.8, 1.25);
    p.grow = size * rand(1.1, 1.6);
    p.alpha = alpha;
    p.sprite.material.color.setHex(dark ? 0x23232b : 0x8d97ad);
    p.sprite.material.opacity = 0;
    p.sprite.material.rotation = Math.random() * Math.PI * 2;
    p.sprite.scale.setScalar(p.size);
    p.sprite.visible = true;
  }

  _updateSmoke(dt) {
    for (let i = 0; i < this.smokePool.length; i++) {
      const p = this.smokePool[i];
      if (!p.sprite.visible) continue;
      p.life -= dt;
      if (p.life <= 0) { p.sprite.visible = false; continue; }
      const f = 1 - p.life / p.max;                  // 0..1 age
      p.sprite.position.addScaledVector(p.vel, dt);
      p.vel.x += rand(-0.6, 0.6) * dt;
      p.vel.z += rand(-0.6, 0.6) * dt;
      p.sprite.scale.setScalar(p.size + p.grow * f);
      p.sprite.material.opacity = p.alpha * Math.min(1, f * 5) * Math.pow(1 - f, 1.4);
    }
  }

  /* ---------------- decals ---------------- */

  _buildDecals() {
    const holeTex = makeHoleTexture();
    const holeMat = new THREE.MeshBasicMaterial({
      map: holeTex, transparent: true, depthWrite: false, opacity: 0.95,
      polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
    });
    const geo = new THREE.PlaneGeometry(1, 1);
    const n = FX.decals || 56;
    for (let i = 0; i < n; i++) {
      const m = new THREE.Mesh(geo, holeMat);
      m.visible = false;
      m.renderOrder = 2;
      m.matrixAutoUpdate = true;
      this.scene.add(m);
      this.decals.push({ mesh: m, life: 0, max: 1 });
    }

    const scorchTex = makeScorchTexture();
    const scorchMat = new THREE.MeshBasicMaterial({
      map: scorchTex, transparent: true, depthWrite: false, opacity: 0.85,
      polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3,
    });
    for (let i = 0; i < 8; i++) {
      const m = new THREE.Mesh(geo, scorchMat.clone());
      m.visible = false;
      m.renderOrder = 1;
      this.scene.add(m);
      this.scorches.push({ mesh: m, life: 0, max: 1 });
    }
  }

  /**
   * Bullet-hole decal at world point, normal ki taraf face karta hua.
   * @param {THREE.Vector3} point
   * @param {THREE.Vector3} normal
   * @param {{size?:number}} opts
   */
  decal(point, normal, { size = 0.17 } = {}) {
    if (!this.decals.length || !point || !normal) return null;
    const d = this.decals[this._decalIdx];
    this._decalIdx = (this._decalIdx + 1) % this.decals.length;
    const m = d.mesh;
    const s = size * rand(0.8, 1.25);
    m.position.copy(point).addScaledVector(normal, 0.02);
    this._tmp.copy(m.position).add(normal);
    m.lookAt(this._tmp);
    m.rotateZ(Math.random() * Math.PI * 2);
    m.scale.set(s, s, 1);
    m.visible = true;
    d.life = d.max = 22;         // ~22s baad fade (pool recycle)
    this.stats.decals++;
    return d;
  }

  /** Explosion ke neeche bada black scorch mark (ground par flat). */
  scorch(pos, radius = 4) {
    if (!this.scorches.length || !pos) return;
    const d = this.scorches[this._scorchIdx];
    this._scorchIdx = (this._scorchIdx + 1) % this.scorches.length;
    const m = d.mesh;
    const gy = this.city.groundHeightAt(pos.x, pos.z) + 0.035;
    m.position.set(pos.x, gy, pos.z);
    m.rotation.set(-Math.PI / 2, 0, Math.random() * Math.PI * 2);
    const s = radius * rand(1.25, 1.6);
    m.scale.set(s, s, 1);
    m.material.opacity = 0.85;
    m.visible = true;
    d.life = d.max = 26;
    this.stats.decals++;
  }

  _updateDecals(dt) {
    for (let i = 0; i < this.decals.length; i++) {
      const d = this.decals[i];
      if (!d.mesh.visible) continue;
      d.life -= dt;
      if (d.life <= 0) { d.mesh.visible = false; continue; }
      if (d.life < 2) d.mesh.material.opacity = 0.95 * (d.life / 2);
    }
    for (let i = 0; i < this.scorches.length; i++) {
      const d = this.scorches[i];
      if (!d.mesh.visible) continue;
      d.life -= dt;
      if (d.life <= 0) { d.mesh.visible = false; continue; }
      if (d.life < 3) d.mesh.material.opacity = 0.85 * (d.life / 3);
    }
  }

  /* ---------------- shell casings ---------------- */

  _buildCasings() {
    const geo = new THREE.CylinderGeometry(0.017, 0.019, 0.055, 6);
    const mat = new THREE.MeshStandardMaterial({
      color: 0xe0b04a, metalness: 0.95, roughness: 0.3, emissive: 0x2a1a00, emissiveIntensity: 0.6,
    });
    const n = FX.casingPool || 28;
    for (let i = 0; i < n; i++) {
      const m = new THREE.Mesh(geo, mat);
      m.visible = false;
      this.scene.add(m);
      this.casings.push({ mesh: m, vel: new THREE.Vector3(), spin: new THREE.Vector3(), life: 0, active: false, bounced: false });
    }
  }

  /** Camera ke right/down side se khokhli nikalta hai (firing par call hota hai). */
  ejectCasing(camera = this.camera) {
    if (!this.casings.length) return;
    const c = this.casings[this._casingIdx];
    this._casingIdx = (this._casingIdx + 1) % this.casings.length;
    camera.getWorldDirection(this._fwd);
    this._right.crossVectors(this._fwd, this.camera.up || this.scene.up).normalize();
    if (this._right.lengthSq() < 1e-5) this._right.set(1, 0, 0);
    this._up.set(0, 1, 0);

    c.mesh.position.copy(camera.position)
      .addScaledVector(this._fwd, 0.75)
      .addScaledVector(this._right, 0.34)
      .addScaledVector(this._up, -0.26);
    const pv = this.player && this.player.velocity ? this.player.velocity : null;
    c.vel.copy(this._right).multiplyScalar(rand(1.6, 2.7))
      .addScaledVector(this._up, rand(1.1, 2.0))
      .addScaledVector(this._fwd, rand(-0.3, 0.5));
    if (pv) c.vel.x += pv.x * 0.5, c.vel.z += pv.z * 0.5;
    c.spin.set(rand(-14, 14), rand(-10, 10), rand(-16, 16));
    c.mesh.rotation.set(rand(0, 6.28), rand(0, 6.28), rand(0, 6.28));
    c.mesh.visible = true;
    c.life = FX.casingLife || 3.5;
    c.active = true;
    c.bounced = false;
    this.stats.casings++;
  }

  _updateCasings(dt) {
    const gravity = 15;
    for (let i = 0; i < this.casings.length; i++) {
      const c = this.casings[i];
      if (!c.active) continue;
      c.life -= dt;
      if (c.life <= 0) { c.active = false; c.mesh.visible = false; continue; }
      const m = c.mesh;
      c.vel.y -= gravity * dt;
      m.position.addScaledVector(c.vel, dt);
      m.rotation.x += c.spin.x * dt;
      m.rotation.y += c.spin.y * dt;
      m.rotation.z += c.spin.z * dt;
      const gy = this.city.groundHeightAt(m.position.x, m.position.z) + 0.03;
      if (m.position.y < gy) {
        m.position.y = gy;
        if (c.vel.y < -0.9) {
          c.vel.y = -c.vel.y * 0.34;
          c.vel.x *= 0.55; c.vel.z *= 0.55;
          c.spin.multiplyScalar(0.55);
          if (!c.bounced) {
            c.bounced = true;
            this.audio?.play('tink', { volume: 0.13, rate: rand(1.3, 1.9) });
          }
        } else {
          c.vel.set(0, 0, 0);
          c.spin.multiplyScalar(0.8);
        }
      }
    }
  }

  /* ---------------- rain ---------------- */

  _buildRain() {
    const n = FX.rainCount || 900;
    const area = FX.rainArea || 46;
    const height = FX.rainHeight || 34;
    const pos = new Float32Array(n * 6);
    const xs = new Float32Array(n), ys = new Float32Array(n), zs = new Float32Array(n);
    const sp = new Float32Array(n), ln = new Float32Array(n);
    const cam = this.camera.position;
    for (let i = 0; i < n; i++) {
      xs[i] = cam.x + rand(-area / 2, area / 2);
      ys[i] = cam.y - 7 + Math.random() * height;
      zs[i] = cam.z + rand(-area / 2, area / 2);
      sp[i] = rand(26, 40);
      ln[i] = rand(0.55, 1.25);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.LineBasicMaterial({ color: 0xb9d2ff, transparent: true, opacity: 0.3, depthWrite: false });
    const lines = new THREE.LineSegments(geo, mat);
    lines.frustumCulled = false;
    lines.renderOrder = 3;
    this.scene.add(lines);
    this.rain = lines;
    this._rainData = { n, area, height, xs, ys, zs, sp, ln, pos };
    this._writeRain();
  }

  _writeRain() {
    const d = this._rainData;
    if (!d) return;
    const WX = 3.2, WZ = 1.4;                     // wind slant
    const p = d.pos;
    for (let i = 0; i < d.n; i++) {
      const o = i * 6;
      const x = d.xs[i], y = d.ys[i], z = d.zs[i];
      const l = d.ln[i];
      p[o] = x; p[o + 1] = y; p[o + 2] = z;
      p[o + 3] = x + WX * 0.055 * l; p[o + 4] = y + l; p[o + 5] = z + WZ * 0.055 * l;
    }
    this.rain.geometry.attributes.position.needsUpdate = true;
  }

  _updateRain(dt) {
    const d = this._rainData;
    if (!d) return;
    const cam = this.camera.position;
    const half = d.area / 2;
    const WX = 3.2, WZ = 1.4;
    for (let i = 0; i < d.n; i++) {
      let y = d.ys[i] - d.sp[i] * dt;
      let x = d.xs[i] + WX * dt;
      let z = d.zs[i] + WZ * dt;
      if (y < cam.y - 8) { y += d.height; x = cam.x + rand(-half, half); z = cam.z + rand(-half, half); }
      if (x - cam.x > half) x -= d.area; else if (x - cam.x < -half) x += d.area;
      if (z - cam.z > half) z -= d.area; else if (z - cam.z < -half) z += d.area;
      d.xs[i] = x; d.ys[i] = y; d.zs[i] = z;
    }
    this._writeRain();
  }

  /* ---------------- lightning ---------------- */

  _triggerLightning() {
    this._flash = 1;
    this.stats.lightning++;
    if (this.audio) this.audio.play('thunder', { volume: 0.42, rate: rand(0.75, 0.95) });
  }

  _updateLightning(dt) {
    if (this.lightningEnabled) {
      this._lightT -= dt;
      if (this._lightT <= 0) {
        this._triggerLightning();
        this._lightT = rand(FX.lightningMinSec || 16, FX.lightningMaxSec || 38);
      }
    }
    const fl = this.engine && this.engine.flashLight;
    if (fl) {
      if (this._flash > 0) {
        this._flash = Math.max(0, this._flash - dt * 3.4);
        const f = this._flash * (0.55 + 0.45 * Math.abs(Math.sin(this._t * 58)));
        fl.intensity = f * 11;
        if (this.engine.hemiLight) this.engine.hemiLight.intensity = 0.5 + f * 1.6;
      } else if (fl.intensity !== 0) {
        fl.intensity = 0;
        if (this.engine.hemiLight) this.engine.hemiLight.intensity = 0.5;
      }
    }
  }

  /* ---------------- per-frame ---------------- */

  update(dt, camera) {
    this._t += dt;
    this._updateDecals(dt);
    this._updateCasings(dt);
    this._updateSmoke(dt);
    if (this.rain) this._updateRain(dt);
    this._updateLightning(dt);
  }
}
