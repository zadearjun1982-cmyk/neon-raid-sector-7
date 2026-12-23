import * as THREE from 'three';
import { PICKUPS as CFG } from '../config.js?v=13';

/**
 * PickupSystem — health / armor / ammo / grenade pickups.
 *  - Enemies marne par drop (EnemyManager.onKill -> pickups.dropFrom(enemy))
 *  - Neon glowing crates jo halke se float/spin karte hain + vertical beam
 *  - Player paas jate hi magnet + auto-collect (driving me nahi)
 */

const COLORS = CFG.colors;
export const PICKUP_LABELS = CFG.labels;

export class PickupSystem {
  constructor(scene, player, weapons, city, audio) {
    this.scene = scene;
    this.player = player;
    this.weapons = weapons;
    this.city = city;
    this.audio = audio;

    this.items = [];
    this.onPickup = null; // (type, label) => {}
    this._tmp = new THREE.Vector3();
  }

  build() { /* pickups lazily create hote hain */ }

  spawn(type, x, z, opts = {}) {
    const color = COLORS[type] || 0xffffff;
    const gy = this.city.groundHeightAt(x, z);
    const g = new THREE.Group();

    const coreMat = new THREE.MeshStandardMaterial({
      color: 0x0d0d16, emissive: color, emissiveIntensity: 2.3, roughness: 0.35, metalness: 0.45,
    });
    let core;
    if (type === 'health') core = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.3, 0.42), coreMat);
    else if (type === 'armor') core = new THREE.Mesh(new THREE.OctahedronGeometry(0.3, 0), coreMat);
    else if (type === 'ammo') core = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.26, 0.32), coreMat);
    else core = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 8), coreMat);
    core.castShadow = true;
    g.add(core);

    const ringMat = new THREE.MeshBasicMaterial({
      color, transparent: true, opacity: 0.75, blending: THREE.AdditiveBlending,
      depthWrite: false, toneMapped: false, side: THREE.DoubleSide,
    });
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.45, 0.58, 24), ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = -0.68;
    g.add(ring);

    const beamMat = new THREE.MeshBasicMaterial({
      color, transparent: true, opacity: 0.16, blending: THREE.AdditiveBlending,
      depthWrite: false, toneMapped: false, side: THREE.DoubleSide,
    });
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.3, 4.2, 10, 1, true), beamMat);
    beam.position.y = 1.4;
    g.add(beam);

    g.position.set(x, gy + 0.9, z);
    this.scene.add(g);
    this.items.push({
      type, group: g, core, ring, beam, baseY: gy + 0.9,
      t: Math.random() * 6, life: opts.life ?? CFG.lifetime, gy,
    });
  }

  /** Enemy marne par drops. Boss / heavy zyada dete hain. */
  dropFrom(enemy) {
    const x = enemy.position.x, z = enemy.position.z;
    const drops = [];

    if (enemy.isBoss) {
      for (const d of CFG.bossDrops) drops.push(d);
    } else if (enemy.type === 'heavy') {
      for (const d of CFG.heavyDrops) drops.push(d);
      drops.push(Math.random() < CFG.heavyBonusArmorChance ? 'armor' : 'health');
    } else {
      const p = enemy.type === 'sniper' ? CFG.dropChance.sniper : CFG.dropChance.default;
      if (Math.random() < p) {
        const r = Math.random();
        let acc = 0, chosen = 'grenade';
        for (const [type, w] of CFG.dropMix) { acc += w; if (r < acc) { chosen = type; break; } }
        drops.push(chosen);
      }
    }

    for (let i = 0; i < drops.length; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = drops.length > 1 ? 0.9 + i * 0.9 : 0;
      this.spawn(drops[i], x + Math.cos(a) * r, z + Math.sin(a) * r, { life: CFG.lifetime });
    }
  }

  update(dt, player) {
    for (let i = this.items.length - 1; i >= 0; i--) {
      const it = this.items[i];
      it.t += dt;
      it.life -= dt;

      it.group.position.y = it.baseY + Math.sin(it.t * 2.6) * 0.14;
      it.core.rotation.y += dt * 2.2;
      it.ring.rotation.z += dt * 1.4;
      it.ring.scale.setScalar(1 + Math.sin(it.t * 4) * 0.08);
      it.beam.material.opacity = it.life < 8 ? 0.07 + Math.abs(Math.sin(it.t * 8)) * 0.12 : 0.16;

      if (!player.dead && !player.inVehicle) {
        const dx = player.position.x - it.group.position.x;
        const dz = player.position.z - it.group.position.z;
        const dy = (player.position.y + 0.9) - it.group.position.y;
        const d2 = dx * dx + dz * dz;

        if (d2 < CFG.collectRadius * CFG.collectRadius && Math.abs(dy) < 2.4) {
          if (this._collect(it, player)) { this._remove(i); continue; }
        } else if (d2 < CFG.magnetRadius * CFG.magnetRadius && Math.abs(dy) < 2.8) {
          // magnet pull
          const k = 1 - Math.exp(-7 * dt);
          it.group.position.x += dx * k;
          it.group.position.z += dz * k;
          const gx = it.group.position.x, gz = it.group.position.z;
          it.baseY += (this.city.groundHeightAt(gx, gz) + 0.9 - it.baseY) * k;
        }
      }

      if (it.life <= 0) this._remove(i);
    }
  }

  _collect(it, player) {
    const w = this.weapons;
    if (it.type === 'health') {
      if (player.health >= player.maxHealth) return false;
      player.heal(CFG.healAmount);
    } else if (it.type === 'armor') {
      if (player.armor >= player.armorMax) return false;
      player.addArmor(CFG.armorAmount);
    } else if (it.type === 'ammo') {
      w.giveAmmo();
    } else if (it.type === 'grenade') {
      if (w.grenades >= w.grenadeMax) return false;
      w.grenades++;
      w._refreshWeaponHud();
    }
    this.audio?.play('pickup', { volume: 0.55, rate: 1.1 + Math.random() * 0.15 });
    if (this.onPickup) this.onPickup(it.type, PICKUP_LABELS[it.type] || it.type.toUpperCase(), it.group.position);
    return true;
  }

  _remove(i) {
    const it = this.items[i];
    it.group.removeFromParent();
    it.group.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
      if (o.material) o.material.dispose();
    });
    this.items.splice(i, 1);
  }

  reset() {
    while (this.items.length) this._remove(this.items.length - 1);
  }
}
