import * as THREE from 'three';
import { MISSIONS } from '../config.js?v=13';

/**
 * MissionSystem - NEON RAID campaign loop (mission data: js/config.js MISSIONS).
 *
 *  - Missions ki ek chain: eliminate / reach (car delivery) / survive / boss.
 *  - EnemyManager.autoWave = false karke ye khud waves spawn karta hai.
 *  - On-screen objective tracker ke liye live fields expose karta hai
 *    (objectiveText, progress, timer, state, score).
 *  - Mission complete => reward (score + health + ammo) => debrief (rank screen)
 *    ya (callback na ho to) auto next mission.
 *  - Fail: death => dead overlay → redeploy par retry; timeout => debrief (failed)
 *    → RETRY button se same mission dobara.
 *  - Stats (kills / headshots / accuracy / time) `_stats()` se debrief ko milte
 *    hain; XP / rank / save `Progression` (progression.js) handle karta hai.
 */

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const rand = (a, b) => a + Math.random() * (b - a);

/* ---------------- mission chain ---------------- */

const NEON = 0x22e3ff;

export class MissionSystem {
  constructor(scene, player, car, weapons, enemies, city, audio) {
    this.scene = scene;
    this.player = player;
    this.car = car;
    this.weapons = weapons;
    this.enemies = enemies;
    this.city = city;
    this.audio = audio;

    this.index = -1;
    this.cycle = 0;              // chain kitni baar dohrai gayi (difficulty scale)
    this.active = null;          // current mission definition
    this.state = 'idle';         // idle | active | complete | failed
    this.score = 0;

    // live HUD fields
    this.objectiveText = '--';
    this.progress = 0;           // 0..1
    this.timer = 0;              // seconds remaining (0 => no limit)
    this.timeLimit = 0;
    this.notice = '';            // fail reason

    // callbacks (main.js se wire hote hain)
    this.onBanner = null;        // (kind|null, title, sub) => {}
    this.onDebrief = null;       // ({ok, def, stats, reason}) => {} — rank screen
    this.onBegin = null;         // (index, cycle) => {} — save position

    // per-mission stats
    this.headshots = 0;
    this._tBegin = 0;
    this._shotsBase = 0;
    this._hitsBase = 0;

    this._killBase = 0;
    this._reachStart = 1;
    this._boss = null;
    this._reinforceT = 12;
    this._bannerT = 0;
    this._nextDelay = 0;
    this._pendingRetry = false;
    this._t = 0;

    this._marker = null;
    this._tmp = new THREE.Vector3();
  }

  build() { /* marker lazy-create hota hai */ }

  /* ---------------- flow ---------------- */

  /** Campaign start — saved position (index, cycle) se continue. */
  start(index = 0, cycle = 0) {
    this.enemies.autoWave = false;
    this.cycle = Math.max(0, cycle | 0);
    this.index = Math.max(0, Math.min(MISSIONS.length - 1, index | 0)) - 1;
    this.score = 0;
    this.next();
  }

  /** Kill hua to headshot count karo (main.js ke onKill se). */
  noteKill(meta) {
    if (meta && meta.headshot && !meta.splash) this.headshots++;
  }

  /** Agli mission par jao (chain end par loop + difficulty up). */
  next() {
    this.index++;
    if (this.index >= MISSIONS.length) {
      this.index = 0;
      this.cycle++;
    }
    this._begin(MISSIONS[this.index]);
  }

  /** Death ke baad same mission dobara shuru karo. */
  restartStage() {
    this.enemies.autoWave = false;
    if (!this.active) { this.next(); return; }
    this._begin(this.active);
  }

  _begin(def) {
    this.active = def;
    this.state = 'active';
    this.progress = 0;
    this.score = 0;              // har attempt (retry/next) fresh score se shuru
    this.notice = '';
    this.timer = def.time || 0;
    this.timeLimit = def.time || 0;
    this._reinforceT = 12;
    this._boss = null;
    this._nextDelay = 0;
    this._pendingRetry = false;
    this.headshots = 0;
    this._tBegin = this._t;
    this._shotsBase = this.weapons?.shots || 0;
    this._hitsBase = this.weapons?.hitsLanded || 0;
    this._destroyMarker();
    this.onBegin?.(this.index, this.cycle);

    // fresh battlefield
    this.enemies.reset();
    this.enemies.autoWave = false;
    this.enemies.tier = Math.min(this.cycle, 3);
    this._killBase = this.enemies.kills;

    // spawn (cycle ke saath halka scale + mixed enemy types)
    const n = (def.spawn || 0) + this.cycle * 2;
    if (def.type === 'boss') {
      this._boss = this.enemies.spawnBoss();
      if (n > 0) this.enemies.spawnGroup(n, def.spawnTypes);
    } else if (n > 0) {
      this.enemies.spawnGroup(n, def.spawnTypes);
    }
    if (this.cycle > 0) this.enemies.spawnGroup(this.cycle * 2);

    if (def.type === 'reach') {
      const p = this._pickMarkerSpot();
      this._createMarker(p.x, p.z);
      this._reachStart = Math.max(20, Math.hypot(p.x - this.car.position.x, p.z - this.car.position.z));
      this.objectiveText = def.requireCar ? 'CAR PAKDO' : 'DROP-ZONE';
    } else if (def.type === 'eliminate') {
      this.objectiveText = `0 / ${def.goal + this.cycle * 2}`;
    } else if (def.type === 'survive') {
      this.objectiveText = `${Math.ceil(this.timer)}s`;
    } else {
      this.objectiveText = 'BOSS 100%';
    }

    this.onBanner?.('start', def.code, def.title);
    this._bannerT = 2.2;
  }

  /* ---------------- per-frame ---------------- */

  update(dt) {
    this._t += dt;
    if (this._marker) this._animMarker(dt);

    if (this._bannerT > 0) {
      this._bannerT -= dt;
      if (this._bannerT <= 0) this.onBanner?.(null);
    }

    if (this._nextDelay > 0) {
      this._nextDelay -= dt;
      if (this._nextDelay <= 0) {
        if (this._pendingRetry) { this._pendingRetry = false; this._begin(this.active); }
        else this.next();
      }
      return;
    }

    if (this.state !== 'active' || !this.active) return;

    // player down => mission fail (redeploy par retry)
    if (this.player.dead) { this._fail('OPERATIVE DOWN', false); return; }

    const m = this.active;

    if (m.type === 'survive') {
      this.timer -= dt;
      this.objectiveText = `${Math.max(0, Math.ceil(this.timer))}s`;
      this.progress = clamp(1 - this.timer / m.time, 0, 1);
      // reinforcements — threats khatam na ho
      this._reinforceT -= dt;
      if (this._reinforceT <= 0) {
        this._reinforceT = 11;
        if (this.enemies.alive < 5) this.enemies.spawnGroup(3 + this.cycle);
      }
      if (this.timer <= 0) { this.timer = 0; this._complete(); }
      return;
    }

    if (m.time > 0) {
      this.timer -= dt;
      if (this.timer <= 0) { this.timer = 0; this._fail('TIME EXPIRED', true); return; }
    }

    if (m.type === 'eliminate') {
      const goal = m.goal + this.cycle * 2;
      const k = clamp(this.enemies.kills - this._killBase, 0, goal);
      this.objectiveText = `${k} / ${goal}`;
      this.progress = k / goal;
      if (k >= goal) this._complete();
    } else if (m.type === 'reach') {
      const dist = Math.hypot(this.player.position.x - this._marker.x, this.player.position.z - this._marker.z);
      const inCar = !m.requireCar || this.car.driving;
      this.objectiveText = inCar
        ? `${Math.max(0, Math.round(dist))}m TO DROP-ZONE`
        : 'CAR PAKDO';
      this.progress = clamp(1 - dist / this._reachStart, 0, 1);
      if (dist < 9 && inCar) this._complete();
    } else if (m.type === 'boss') {
      const hp = this._boss ? clamp(this._boss.health / this._boss.maxHealth, 0, 1) : 1;
      this.objectiveText = `BOSS ${Math.ceil(hp * 100)}%`;
      this.progress = clamp(1 - hp, 0, 1);
      if (this._boss && this._boss.dead) this._complete();
    }
  }

  /** Kill / headshot / bonus points add karo (HUD score turant update). */
  addScore(n) {
    if (n) this.score += n;
  }

  /** Debrief / progression ke liye mission stats snapshot. */
  _stats(ok) {
    const m = this.active || {};
    const kills = Math.max(0, this.enemies.kills - this._killBase);
    const shots = Math.max(0, (this.weapons?.shots || 0) - this._shotsBase);
    const hits = Math.min(shots, Math.max(0, (this.weapons?.hitsLanded || 0) - this._hitsBase));
    const timeLimit = m.time || 0;
    const timeLeft = Math.max(0, this.timer || 0);
    const timeUsed = timeLimit > 0 ? Math.max(0, timeLimit - timeLeft) : Math.max(0, this._t - this._tBegin);
    return {
      ok: !!ok,
      code: m.code || '--', title: m.title || '', type: m.type || '',
      kills, headshots: Math.min(kills, this.headshots), shots, hits,
      accuracy: shots > 0 ? hits / shots : 0,
      timeUsed, timeLimit, timeLeft,
      score: this.score, reward: m.reward || 0,
      cycle: this.cycle,
    };
  }

  _complete() {
    if (this.state !== 'active') return;
    this.state = 'complete';
    const m = this.active;
    this.score += m.reward;
    this.player.heal(100);
    this.weapons?.refillAmmo?.();
    this.progress = 1;
    this.objectiveText = 'COMPLETE';
    this.audio?.play('click', { volume: 0.8 });
    this.onBanner?.('complete', 'MISSION COMPLETE', `${m.code}  ·  +${m.reward} PTS`);
    this._bannerT = 2.6;
    const stats = this._stats(true);
    if (this.onDebrief) {
      // rank screen dikhao — agla mission wahan se NEXT OP par shuru hoga
      this._pendingRetry = false;
      this._nextDelay = 0;
      this.onDebrief({ ok: true, def: m, stats });
    } else {
      this._nextDelay = 2.8;
      this._pendingRetry = false;
    }
  }

  _fail(reason, retry) {
    if (this.state !== 'active') return;
    this.state = 'failed';
    this.notice = reason;
    this.audio?.play('hurt', { volume: 0.5, rate: 0.8 });
    this.onBanner?.('fail', 'MISSION FAILED', reason);
    this._bannerT = 2.6;
    if (retry && this.onDebrief) {
      this._nextDelay = 0;
      this._pendingRetry = false;
      this.onDebrief({ ok: false, def: this.active, stats: this._stats(false), reason });
    } else if (retry) {
      this._nextDelay = 2.8; this._pendingRetry = true;
    }
  }

  /* ---------------- marker ---------------- */

  _pickMarkerSpot() {
    const b = this.city.bounds - 16;
    let best = { x: 0, z: 0 };
    let bestD = -1;
    for (let i = 0; i < 40; i++) {
      const x = rand(-b, b), z = rand(-b, b);
      if (this.city.groundHeightAt(x, z) > 0.1) continue;              // road par
      const d = Math.hypot(x - this.car.position.x, z - this.car.position.z);
      if (d < 60 || d > 150) continue;
      if (d > bestD) { bestD = d; best = { x, z }; }
      if (bestD > 0) break;
    }
    return best;
  }

  _createMarker(x, z) {
    const g = new THREE.Group();
    g.position.set(x, this.city.groundHeightAt(x, z), z);

    const beamMat = new THREE.MeshBasicMaterial({
      color: NEON, transparent: true, opacity: 0.24, side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
    });
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.9, 46, 20, 1, true), beamMat);
    beam.position.y = 23;
    g.add(beam);

    const ringMat = new THREE.MeshBasicMaterial({
      color: NEON, transparent: true, opacity: 0.9,
      blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, side: THREE.DoubleSide,
    });
    const ring = new THREE.Mesh(new THREE.RingGeometry(2.4, 3.2, 44), ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.07;
    g.add(ring);

    const coreMat = new THREE.MeshBasicMaterial({
      color: 0x9bf6ff, transparent: true, opacity: 0.85,
      blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
    });
    const core = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 3.2, 14), coreMat);
    core.position.y = 1.6;
    g.add(core);

    const light = new THREE.PointLight(NEON, 16, 24, 2);
    light.position.y = 2.2;
    g.add(light);

    this.scene.add(g);
    this._marker = { group: g, ring, beam, core, light, x, z };
  }

  _animMarker(dt) {
    const m = this._marker;
    m.ring.rotation.z += dt * 0.9;
    const pulse = 1 + Math.sin(this._t * 3.2) * 0.12;
    m.ring.scale.setScalar(pulse);
    m.beam.material.opacity = 0.18 + Math.sin(this._t * 2.4) * 0.07;
    m.light.intensity = 13 + Math.sin(this._t * 3.2) * 5;
  }

  _destroyMarker() {
    if (!this._marker) return;
    this._marker.group.removeFromParent();
    this._marker.group.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
      if (o.material) o.material.dispose();
    });
    this._marker = null;
  }
}
