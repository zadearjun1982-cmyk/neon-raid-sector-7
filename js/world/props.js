import * as THREE from 'three';
import { PROPS } from '../config.js?v=13';

/**
 * WorldProps — Phase 4 open-world interactives (config.PROPS se tuned):
 *  - Fuel barrels: road-side red barrels; bullets / blasts se phatte hain aur
 *    aas-paas ke barrels + dushmanon ko chain-reaction blast se udate hain.
 *  - Intel caches: glowing floating crates jo roads par bikhre hote hain;
 *    paas jaakar auto-collect → score bonus + toast + minimap par gold diamond.
 *  - Har mission begin par `reset()` sab barrels/caches wapas spawn karta hai.
 *
 * Barrels weapons.targets me register hote hain (`userData.hitTarget._isProp = true`)
 * taaki hitscan ray + explosions dono unhe damage kar sakein.
 */

const rand = (a, b) => a + Math.random() * (b - a);

export class WorldProps {
  constructor(scene, city, weapons, player, audio, assets = null) {
    this.scene = scene;
    this.city = city;
    this.weapons = weapons;
    this.player = player;
    this.audio = audio;
    this.assets = assets;
    this.staticProps = [];

    this.barrels = [];        // { group, mat, hp, maxHp, dead, flash, ... }
    this.caches = [];         // { group, core, ring, collected, x, z, baseY, phase }
    this.bonus = null;        // respawning side-activity supply crate
    this._bonusCd = 18;
    this.stats = { barrels: 0, caches: 0, rams: 0, bonus: 0 };
    this._t = 0;

    // callbacks (main.js wire karta hai)
    this.onCache = null;      // (cache, pts) => {}
    this.onBarrel = null;     // (barrel, pts) => {}

    this._avoid = [{ x: 0, z: 30 }, { x: 0, z: 40 }, { x: 0, z: 24 }];   // car + player spawn
  }

  build() {
    this._buildBarrels();
    this._buildCaches();
    this._spawnBonus();
    this._buildStaticProps();
  }

  _buildStaticProps() {
    if (!this.assets) return;
    const place = (key, x, z, opts = {}) => {
      if (!this.assets.has(key)) return null;
      const src = this.assets.get(key);
      const root = (src.scene ? src.scene.clone(true) : src.clone(true));
      const box = new THREE.Box3().setFromObject(root);
      const size = new THREE.Vector3(); box.getSize(size);
      const target = opts.target || 1.0;
      const axis = opts.axis || 'max'; // 'max' or 'y' or 'z'
      const dim = axis === 'y' ? (size.y || 1) : axis === 'z' ? (size.z || 1) : (Math.max(size.x, size.y, size.z) || 1);
      const s = target / dim;
      root.scale.setScalar(s);
      box.setFromObject(root);
      // ground align
      root.position.y -= box.min.y;
      const gy = this.city.groundHeightAt(x, z);
      root.position.x += x;
      root.position.z += z;
      root.position.y += gy;
      if (opts.rotY) root.rotation.y = opts.rotY;
      root.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
      this.scene.add(root);
      this.staticProps.push(root);
      return root;
    };

    // Intel terminal (delivered prop)
    place('factory/prop-intel-terminal', 10, 18, { target: 1.6, axis: 'y', rotY: Math.PI * 0.2 });
    place('factory/prop-intel-terminal', -62, -40, { target: 1.6, axis: 'y', rotY: -Math.PI * 0.4 });

    // Parked vehicles (visual only)
    place('vehicles/car-sedan', -18, 38, { target: 4.2, axis: 'z', rotY: Math.PI / 2 });
    place('vehicles/car-suv', 52, -14, { target: 4.4, axis: 'z', rotY: 0.15 });
    place('vehicles/car-sports-neon', -48, 72, { target: 4.2, axis: 'z', rotY: -Math.PI / 2 });
    place('vehicles/bike-neon', 24, 56, { target: 2.1, axis: 'z', rotY: Math.PI * 0.8 });
  }

  /* ---------------- placement ---------------- */

  /** Road par random spot dhoondo jo `avoid` points se `minD` door ho. */
  _spot(avoid, minD) {
    const b = this.city.bounds - 14;
    for (let i = 0; i < 120; i++) {
      const x = rand(-b, b), z = rand(-b, b);
      if (this.city.groundHeightAt(x, z) > 0.1) continue;        // sirf road/sidewalk level
      let ok = true;
      for (let k = 0; k < avoid.length; k++) {
        if (Math.hypot(x - avoid[k].x, z - avoid[k].z) < minD) { ok = false; break; }
      }
      if (ok) return { x, z };
    }
    return { x: rand(-b, b), z: rand(-b, b) };
  }

  /* ---------------- fuel barrels ---------------- */

  _buildBarrels() {
    const bodyGeo = new THREE.CylinderGeometry(0.42, 0.42, 1.0, 14);
    const bandGeo = new THREE.CylinderGeometry(0.435, 0.435, 0.16, 14);
    const capGeo = new THREE.CylinderGeometry(0.36, 0.36, 0.06, 14);

    const avoid = this._avoid.slice();
    for (let i = 0; i < PROPS.barrels; i++) {
      const s = this._spot(avoid, 9);
      avoid.push(s);

      const g = new THREE.Group();
      g.position.set(s.x, this.city.groundHeightAt(s.x, s.z), s.z);
      g.rotation.y = Math.random() * Math.PI * 2;

      const mat = new THREE.MeshStandardMaterial({
        color: 0xb81c28, metalness: 0.55, roughness: 0.4, emissive: 0x42080c, emissiveIntensity: 0.35,
      });
      const body = new THREE.Mesh(bodyGeo, mat);
      body.position.y = 0.5;
      body.castShadow = true;
      g.add(body);

      // yellow hazard band + dark rim
      const bandMat = new THREE.MeshStandardMaterial({ color: 0xffb020, metalness: 0.3, roughness: 0.5, emissive: 0x7a4a00, emissiveIntensity: 0.55 });
      const band = new THREE.Mesh(bandGeo, bandMat);
      band.position.y = 0.72;
      g.add(band);
      const band2 = new THREE.Mesh(bandGeo, bandMat);
      band2.position.y = 0.3;
      g.add(band2);
      const capMat = new THREE.MeshStandardMaterial({ color: 0x1a1b20, metalness: 0.7, roughness: 0.45 });
      const cap = new THREE.Mesh(capGeo, capMat);
      cap.position.y = 1.02;
      g.add(cap);

      // NOTE: per-barrel PointLight jaan-boojh kar nahi (16 extra lights →
      // Intel HD 520 par shader uniforms limit + perf hit). Emissive + bloom kaafi hai.

      this.scene.add(g);

      const barrel = {
        _isProp: true, type: 'barrel', label: 'FUEL BARREL',
        group: g, position: g.position, radius: 0.5, height: 1.05, flying: false,
        dead: false, hp: PROPS.barrelHp, maxHp: PROPS.barrelHp, flash: 0, mat,
        takeDamage: (dmg, point, meta) => this._damageBarrel(barrel, dmg, meta),
      };
      g.userData.hitTarget = barrel;
      this.barrels.push(barrel);
      if (!this.weapons.targets.includes(g)) this.weapons.targets.push(g);
    }
  }

  _damageBarrel(b, dmg) {
    if (b.dead) return { killed: false };
    b.hp -= dmg;
    b.flash = 0.14;
    if (b.hp > 0) return { killed: false };
    // dead flag pehle set — chain reaction recursion safe
    b.dead = true;
    b.hp = 0;
    b.group.visible = false;
    const i = this.weapons.targets.indexOf(b.group);
    if (i >= 0) this.weapons.targets.splice(i, 1);
    this.stats.barrels++;

    // blast — aas-paas ke barrels bhi targets me hain → chain reaction
    const pos = b.position.clone();
    pos.y += 0.55;
    this.weapons._explode(pos, PROPS.barrelBlastRadius, PROPS.barrelBlastDamage, {
      weapon: 'barrel', weaponName: 'FUEL BARREL', headshot: false, barrel: true,
    });
    this.onBarrel?.(b, PROPS.barrelScore);
    return { killed: true };
  }

  /* ---------------- intel caches ---------------- */

  _buildCaches() {
    const coreGeo = new THREE.BoxGeometry(0.46, 0.46, 0.46);
    const ringGeo = new THREE.TorusGeometry(0.64, 0.035, 8, 28);
    const discGeo = new THREE.CircleGeometry(0.95, 24);

    const avoid = this._avoid.slice();
    for (let i = 0; i < PROPS.caches; i++) {
      const s = this._spot(avoid, 26);
      avoid.push(s);

      const g = new THREE.Group();
      const gy = this.city.groundHeightAt(s.x, s.z);
      g.position.set(s.x, gy, s.z);

      const core = new THREE.Mesh(coreGeo, new THREE.MeshStandardMaterial({
        color: 0x0a2a33, emissive: 0x22e3ff, emissiveIntensity: 2.8, metalness: 0.6, roughness: 0.25,
      }));
      core.position.y = 1.2;
      core.rotation.set(0.6, 0.6, 0);
      g.add(core);

      const ring = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({
        color: 0xffd23f, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
      }));
      ring.position.y = 1.2;
      ring.rotation.x = Math.PI / 2;
      g.add(ring);

      const disc = new THREE.Mesh(discGeo, new THREE.MeshBasicMaterial({
        color: 0x22e3ff, transparent: true, opacity: 0.2, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
      }));
      disc.rotation.x = -Math.PI / 2;
      disc.position.y = 0.06;
      g.add(disc);

      this.scene.add(g);
      this.caches.push({ group: g, core, ring, disc, collected: false, x: s.x, z: s.z, baseY: gy, phase: Math.random() * 6.28 });
    }
  }

  _collect(c) {
    c.collected = true;
    c.group.visible = false;
    this.stats.caches++;
    this.audio?.play('pickup', { volume: 0.6, rate: 1.32 });
    this.onCache?.(c, PROPS.cacheScore);
  }

  /* ---------------- bonus supply crate (respawning side activity) ---------------- */

  _spawnBonus() {
    const avoid = this._avoid.concat(this.caches.map((c) => ({ x: c.x, z: c.z })));
    const s = this._spot(avoid, 18);
    const g = new THREE.Group();
    const gy = this.city.groundHeightAt(s.x, s.z);
    g.position.set(s.x, gy, s.z);
    const box = new THREE.Mesh(
      new THREE.BoxGeometry(0.8, 0.55, 0.8),
      new THREE.MeshStandardMaterial({ color: 0x103a2a, emissive: 0x39ff9e, emissiveIntensity: 1.8, metalness: 0.35, roughness: 0.4 })
    );
    box.position.y = 0.85;
    g.add(box);
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.72, 0.04, 8, 24),
      new THREE.MeshBasicMaterial({ color: 0x39ff9e, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })
    );
    ring.position.y = 0.85;
    ring.rotation.x = Math.PI / 2;
    g.add(ring);
    const beam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.12, 0.12, 2.4, 10, 1, true),
      new THREE.MeshBasicMaterial({ color: 0x39ff9e, transparent: true, opacity: 0.12, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, side: THREE.DoubleSide })
    );
    beam.position.y = 1.2;
    g.add(beam);
    this.scene.add(g);
    this.bonus = { group: g, box, ring, beam, collected: false, x: s.x, z: s.z, baseY: gy, phase: Math.random() * 6.28 };
    this._bonusCd = 0;
  }

  _collectBonus() {
    const b = this.bonus;
    if (!b || b.collected) return;
    b.collected = true;
    b.group.visible = false;
    this.stats.bonus++;
    // reward: small heal/armor/ammo via player/weapons hooks (safe checks)
    if (this.player) {
      if (this.player.health < this.player.maxHealth) this.player.heal(20);
      else if (typeof this.player.addArmor === 'function' && this.player.armor < (this.player.armorMax || 100)) this.player.addArmor(25);
    }
    if (this.weapons && typeof this.weapons.giveAmmo === 'function') this.weapons.giveAmmo();
    this.audio?.play('pickup', { volume: 0.7, rate: 1.0 });
    this.onCache?.(b, 80, 'SUPPLY DROP');
    this._bonusCd = 20 + Math.random() * 10;
  }

  /* ---------------- mission reset ---------------- */

  /** Sab barrels + caches wapas active (mission begin / retry / redeploy par). */
  reset() {
    for (let i = 0; i < this.barrels.length; i++) {
      const b = this.barrels[i];
      b.dead = false;
      b.hp = b.maxHp;
      b.flash = 0;
      b.group.visible = true;
      b.mat.emissiveIntensity = 0.35;
      if (!this.weapons.targets.includes(b.group)) this.weapons.targets.push(b.group);
    }
    for (let i = 0; i < this.caches.length; i++) {
      const c = this.caches[i];
      c.collected = false;
      c.group.visible = true;
    }
  }

  /* ---------------- per-frame ---------------- */

  update(dt) {
    this._t += dt;
    const p = this.player.position;

    // barrels: hit flash decay
    for (let i = 0; i < this.barrels.length; i++) {
      const b = this.barrels[i];
      if (b.dead || b.flash <= 0) continue;
      b.flash -= dt;
      b.mat.emissiveIntensity = 0.35 + Math.max(0, b.flash / 0.14) * 2.6;
    }

    // caches: bob + spin + auto-collect
    for (let i = 0; i < this.caches.length; i++) {
      const c = this.caches[i];
      if (c.collected) continue;
      c.core.position.y = 1.2 + Math.sin(this._t * 2.2 + c.phase) * 0.14;
      c.core.rotation.y += dt * 1.5;
      c.core.rotation.x += dt * 0.6;
      c.ring.position.y = c.core.position.y;
      c.ring.rotation.z += dt * 1.9;
      const pulse = 0.85 + Math.sin(this._t * 4 + c.phase) * 0.15;
      c.disc.scale.setScalar(pulse);
      if (this.player.dead) continue;
      const d = Math.hypot(p.x - c.x, p.z - c.z);
      if (d < PROPS.cacheRadius && Math.abs(p.y - c.baseY) < 2.6) this._collect(c);
    }

    // bonus supply crate (respawning side activity)
    if (this.bonus) {
      const b = this.bonus;
      if (b.collected) {
        this._bonusCd -= dt;
        if (this._bonusCd <= 0) {
          // respawn at new spot
          b.group.removeFromParent();
          this.bonus = null;
          this._spawnBonus();
        }
      } else {
        b.box.position.y = 0.85 + Math.sin(this._t * 2.6 + b.phase) * 0.12;
        b.box.rotation.y += dt * 1.2;
        b.ring.position.y = b.box.position.y;
        b.ring.rotation.z += dt * 1.6;
        b.beam.material.opacity = 0.1 + (Math.sin(this._t * 3.2) * 0.04 + 0.04);
        if (!this.player.dead) {
          const d = Math.hypot(p.x - b.x, p.z - b.z);
          if (d < (PROPS.cacheRadius || 2.2) && Math.abs(p.y - b.baseY) < 2.6) this._collectBonus();
        }
      }
    }
  }
}
