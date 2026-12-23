import * as THREE from 'three';
import { FX } from '../config.js?v=13';

/**
 * City — Kenney city/roads/factory kits se ek procedural neon urban sector banata hai.
 * Ye buildings, roads, sidewalks, street props, neon signs + collision data generate karta hai.
 */

const PALETTE = [0x22e3ff, 0xff2f8e, 0x8a7bff, 0x39ff9e, 0xffd23f, 0xff6b3d];

const rand = (a, b) => a + Math.random() * (b - a);
const randInt = (a, b) => Math.floor(rand(a, b + 1));
const pick = (arr) => arr[(Math.random() * arr.length) | 0];

/* ---------------- procedural textures ---------------- */

function noiseCanvas(size, base, variance) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d');
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, size, size);
  const img = ctx.getImageData(0, 0, size, size);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const n = (Math.random() * variance) | 0;
    d[i] += n; d[i + 1] += n; d[i + 2] += n;
  }
  ctx.putImageData(img, 0, 0);
  // halke cracks / grunge marks
  ctx.strokeStyle = 'rgba(0,0,0,0.28)';
  ctx.lineWidth = 1;
  for (let i = 0; i < 24; i++) {
    ctx.beginPath();
    let x = Math.random() * size, y = Math.random() * size;
    ctx.moveTo(x, y);
    for (let k = 0; k < 4; k++) { x += rand(-46, 46); y += rand(-46, 46); ctx.lineTo(x, y); }
    ctx.stroke();
  }
  return c;
}

function makeAsphalt() {
  const t = new THREE.CanvasTexture(noiseCanvas(512, '#120e18', 34));
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

function makeConcrete() {
  const t = new THREE.CanvasTexture(noiseCanvas(256, '#3a3540', 26));
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

function makeDash() {
  const c = document.createElement('canvas');
  c.width = 32; c.height = 64;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 32, 64);
  ctx.fillStyle = '#ffe6a8';
  ctx.fillRect(12, 6, 8, 30);          // dash
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/* ---------------- City ---------------- */

export class City {
  constructor(scene, assets, engine) {
    this.scene = scene;
    this.assets = assets;
    this.engine = engine;

    this.colliders = [];   // {min, max} world AABBs
    this.occluders = [];   // meshes for camera collision raycast
    this.blocks = [];      // {cx, cz, half} sidewalk platforms
    this.neonMats = [];    // animated neon materials
    this._t = 0;

    this.GRID = 6;
    this.BLOCK = 44;
    this.ROAD = 16;
    this.CELL = this.BLOCK + this.ROAD;      // 60
    this.half = (this.GRID * this.CELL) / 2; // 180
    this.bounds = this.half + this.ROAD / 2;
    this.platformH = 0.32;

    this._buildingKeys = 'abcdefghijklmnopqrst'.split('').map((l) => 'city/building-' + l);
    this._detailKeys = [
      'city/water-tower', 'city/detail-tank-large', 'city/chimney-large',
      'city/shipping-container-a', 'city/shipping-container-b', 'city/shipping-container-c',
    ];
    this._roadProps = [
      'roads/construction-barrier', 'roads/construction-cone', 'roads/construction-fence',
      'roads/dumpster', 'roads/road-sign-stop', 'roads/road-sign-warning', 'roads/road-sign-street',
    ];
    this._factoryProps = [
      'factory/box-large', 'factory/box-small', 'factory/hopper-square', 'factory/cone',
      'factory/machine', 'factory/warning-orange',
    ];
  }

  /* -------- instancing helper -------- */
  _place(key, { height, maxW, maxD, minScale = 0.01, pos, rotY = 0 }) {
    const proto = this.assets.get(key);
    if (!proto) return null;
    const info = this.assets.info(key);
    const sx = info.size.x > 1e-3 ? info.size.x : 1;
    const sy = info.size.y > 1e-3 ? info.size.y : 1;
    const sz = info.size.z > 1e-3 ? info.size.z : 1;

    let s = height ? height / sy : 1;
    if (maxW) s = Math.min(s, maxW / sx);
    if (maxD) s = Math.min(s, maxD / sz);
    if (s < minScale) return null;

    const obj = proto.clone(true);
    obj.scale.setScalar(s);
    obj.position.set(pos.x, pos.y - info.min.y * s, pos.z);
    obj.rotation.y = rotY;
    this.scene.add(obj);
    obj.updateWorldMatrix(true, true);
    return { obj, scale: s, box: new THREE.Box3().setFromObject(obj) };
  }

  build() {
    this._buildGround();
    this._buildRoadMarkings();
    this._buildBlocks();
    this._buildStreetLights();
    this._buildTrafficLights();
    this._buildSkyline();
    this._buildScatterProps();
  }

  /* -------- ground (asphalt) -------- */
  _buildGround() {
    const tex = makeAsphalt();
    tex.repeat.set(70, 70);
    const size = this.half * 4;
    const geo = new THREE.PlaneGeometry(size, size);
    // Rain weather: wet-asphalt look (kam roughness + zyada metalness) → neon
    // signs aur sky env map ground par sheen ki tarah reflect hote hain.
    const wet = !!(FX && FX.rain);
    const mat = new THREE.MeshStandardMaterial({
      map: tex,
      color: wet ? 0x77778a : 0x8f8f96,
      roughness: wet ? 0.52 : 0.92,
      metalness: wet ? 0.34 : 0.06,
      envMapIntensity: wet ? 1.25 : 0.85,
    });
    this.groundMat = mat;
    const ground = new THREE.Mesh(geo, mat);
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    this.scene.add(ground);
    this.occluders.push(ground);
  }

  /* -------- road centre dashed lines -------- */
  _buildRoadMarkings() {
    const dash = makeDash();
    const mat = new THREE.MeshBasicMaterial({ map: dash, transparent: true, toneMapped: false, depthWrite: false });
    const len = this.half * 2;
    const lineCount = this.GRID + 1;
    for (let i = 0; i < lineCount; i++) {
      const x = -this.half + i * this.CELL;
      const z = -this.half + i * this.CELL;

      const vGeo = new THREE.PlaneGeometry(0.5, len);
      const vd = dash.clone();
      vd.repeat.set(1, len / 7);
      const vMat = mat.clone(); vMat.map = vd;
      const v = new THREE.Mesh(vGeo, vMat);
      v.rotation.x = -Math.PI / 2;
      v.position.set(x, 0.03, 0);
      this.scene.add(v);

      const hd = dash.clone();
      hd.repeat.set(1, len / 7);
      const hMat = mat.clone(); hMat.map = hd;
      const h = new THREE.Mesh(new THREE.PlaneGeometry(0.5, len), hMat);
      h.rotation.x = -Math.PI / 2;
      h.rotation.z = Math.PI / 2;
      h.position.set(0, 0.03, z);
      this.scene.add(h);
    }
  }

  /* -------- sidewalk platforms + buildings + neon -------- */
  _buildBlocks() {
    const concrete = makeConcrete();
    concrete.repeat.set(6, 6);
    const platMat = new THREE.MeshStandardMaterial({ map: concrete, color: 0xa9a4b2, roughness: 0.88, metalness: 0.05 });

    const layoutOptions = [[1, 1], [2, 1], [1, 2], [2, 2]];
    // light pool: kaafi buildings ke liye ek shared point light pool
    let neonLights = 0;
    const MAX_NEON_LIGHTS = 16;

    for (let i = 0; i < this.GRID; i++) {
      for (let j = 0; j < this.GRID; j++) {
        const cx = -this.half + (i + 0.5) * this.CELL;
        const cz = -this.half + (j + 0.5) * this.CELL;

        // platform
        const plat = new THREE.Mesh(new THREE.BoxGeometry(this.BLOCK, this.platformH, this.BLOCK), platMat);
        plat.position.set(cx, this.platformH / 2, cz);
        plat.receiveShadow = true;
        plat.castShadow = true;
        this.scene.add(plat);
        this.occluders.push(plat);
        this.blocks.push({ cx, cz, half: this.BLOCK / 2 });

        // city ke centre me tall buildings
        const distFromCenter = Math.hypot(cx, cz) / this.half;
        const [cols, rows] = pick(layoutOptions);
        const cw = this.BLOCK / cols;
        const ch = this.BLOCK / rows;

        for (let a = 0; a < cols; a++) {
          for (let b = 0; b < rows; b++) {
            if (cols * rows > 1 && Math.random() < 0.12) continue; // khaali courtyard
            const bx = cx - this.BLOCK / 2 + (a + 0.5) * cw;
            const bz = cz - this.BLOCK / 2 + (b + 0.5) * ch;
            const targetH = THREE.MathUtils.lerp(62, 20, distFromCenter) * rand(0.75, 1.25);

            const res = this._place(pick(this._buildingKeys), {
              height: targetH,
              maxW: cw * 0.86,
              maxD: ch * 0.86,
              pos: new THREE.Vector3(bx, this.platformH, bz),
              rotY: pick([0, Math.PI / 2, Math.PI, -Math.PI / 2]),
            });
            if (!res) continue;

            const bmin = res.box.min, bmax = res.box.max;
            this.colliders.push({ min: bmin.clone(), max: bmax.clone() });
            this.occluders.push(res.obj);

            // neon sign
            if (Math.random() < 0.55) {
              const color = pick(PALETTE);
              const sign = this._addNeonSign(res.box, color);
              if (sign && neonLights < MAX_NEON_LIGHTS && Math.random() < 0.22) {
                const l = new THREE.PointLight(color, 26, 34, 2);
                l.position.set(sign.position.x, sign.position.y, sign.position.z);
                this.scene.add(l);
                neonLights++;
              }
            }
          }
        }

        // rooftop detail (sirf kabhi-kabhi)
        if (Math.random() < 0.3) {
          this._place(pick(this._detailKeys), {
            height: rand(4, 9),
            maxW: this.BLOCK * 0.4,
            maxD: this.BLOCK * 0.4,
            pos: new THREE.Vector3(cx + rand(-12, 12), this.platformH, cz + rand(-12, 12)),
            rotY: rand(0, Math.PI * 2),
          });
        }
      }
    }
  }

  _addNeonSign(box, color) {
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    box.getSize(size);
    box.getCenter(center);

    const w = Math.min(size.x, size.z) * rand(0.45, 0.8);
    const h = Math.min(size.y * 0.3, rand(2, 5));
    if (w < 1.2 || h < 1) return null;

    const mat = new THREE.MeshStandardMaterial({
      color: 0x060606,
      emissive: new THREE.Color(color),
      emissiveIntensity: 2.6,
      roughness: 0.4,
      metalness: 0.0,
      toneMapped: true,
    });
    this.neonMats.push({ mat, base: 2.6, phase: Math.random() * Math.PI * 2 });

    const geo = new THREE.PlaneGeometry(w, h);
    const sign = new THREE.Mesh(geo, mat);
    sign.position.y = center.y;

    const side = randInt(0, 3);
    const off = 0.12;
    if (side === 0) { sign.position.set(center.x, center.y, box.max.z + off); }
    else if (side === 1) { sign.position.set(center.x, center.y, box.min.z - off); sign.rotation.y = Math.PI; }
    else if (side === 2) { sign.position.set(box.max.x + off, center.y, center.z); sign.rotation.y = Math.PI / 2; }
    else { sign.position.set(box.min.x - off, center.y, center.z); sign.rotation.y = -Math.PI / 2; }

    this.scene.add(sign);
    return sign;
  }

  /* -------- street lights (roads kit) -------- */
  _buildStreetLights() {
    const key = 'roads/light-square';
    if (!this.assets.has(key)) return;
    const step = 90;
    for (let i = 0; i <= this.GRID; i++) {
      const line = -this.half + i * this.CELL;
      for (let p = -this.half + step / 2; p < this.half; p += step) {
        // vertical roads
        this._place(key, {
          height: 6.5,
          pos: new THREE.Vector3(line + (this.ROAD / 2 - 1.1), 0, p),
          rotY: -Math.PI / 2,
        });
        // horizontal roads
        this._place(key, {
          height: 6.5,
          pos: new THREE.Vector3(p, 0, line + (this.ROAD / 2 - 1.1)),
          rotY: Math.PI,
        });
      }
    }
  }

  /* -------- traffic lights at kuch intersections -------- */
  _buildTrafficLights() {
    const key = 'roads/traffic-light';
    if (!this.assets.has(key)) return;
    for (let n = 0; n < 10; n++) {
      const i = randInt(1, this.GRID - 1);
      const j = randInt(1, this.GRID - 1);
      const x = -this.half + i * this.CELL + (this.ROAD / 2 - 1);
      const z = -this.half + j * this.CELL + (this.ROAD / 2 - 1);
      this._place(key, { height: 5.5, pos: new THREE.Vector3(x, 0, z), rotY: rand(0, Math.PI * 2) });
    }
  }

  /* -------- distant skyline (depth ke liye) -------- */
  _buildSkyline() {
    const mat = new THREE.MeshStandardMaterial({ color: 0x140b24, roughness: 1, metalness: 0 });
    const r = this.half + 120;
    for (let n = 0; n < 46; n++) {
      const ang = rand(0, Math.PI * 2);
      const dist = r + rand(0, 260);
      const w = rand(18, 44);
      const hgt = rand(40, 150);
      const b = new THREE.Mesh(new THREE.BoxGeometry(w, hgt, w), mat);
      b.position.set(Math.cos(ang) * dist, hgt / 2, Math.sin(ang) * dist);
      b.rotation.y = ang;
      this.scene.add(b);
    }
  }

  /* -------- random props (cones, barriers, crates, containers) -------- */
  _buildScatterProps() {
    const set = [...this._roadProps, ...this._factoryProps];
    for (let n = 0; n < 90; n++) {
      const key = pick(set);
      const x = rand(-this.half + 8, this.half - 8);
      const z = rand(-this.half + 8, this.half - 8);
      // road par hi rakho (block ke andar nahi)
      const onRoad = this.groundHeightAt(x, z) < 0.1;
      if (!onRoad) continue;
      this._place(key, {
        height: rand(0.7, 2.4),
        pos: new THREE.Vector3(x, 0, z),
        rotY: rand(0, Math.PI * 2),
      });
    }
  }

  /* -------- helpers -------- */
  groundHeightAt(x, z) {
    for (let k = 0; k < this.blocks.length; k++) {
      const b = this.blocks[k];
      if (Math.abs(x - b.cx) <= b.half && Math.abs(z - b.cz) <= b.half) return this.platformH;
    }
    return 0;
  }

  update(dt) {
    this._t += dt;
    // neon signs ki halki flicker
    for (let i = 0; i < this.neonMats.length; i++) {
      const n = this.neonMats[i];
      const f = 2.6 + Math.sin(this._t * 3 + n.phase) * 0.25 + (Math.random() < 0.006 ? -1.1 : 0);
      n.mat.emissiveIntensity = f;
    }
  }
}
