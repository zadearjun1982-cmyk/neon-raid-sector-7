/**
 * Progression — campaign progression + save data (localStorage, offline).
 * ----------------------------------------------------------------------------
 *  - XP / Level system (rank screen, HUD XP bar)
 *  - Mission rank (S / A / B / C) based on accuracy, headshots, speed
 *  - Save: total/best score, level, xp, kills, ops completed, current mission
 *  - Storage key: config.GAME.saveKey (reskin-safe, versioned by v)
 *
 *  Sab thresholds `config.PROGRESSION` me hain. Save data corrupt/missing ho
 *  to defaults par gir jata hai — game kabhi save ki wajah se crash nahi hota.
 * ----------------------------------------------------------------------------
 */
import { GAME, PROGRESSION, MISSIONS } from '../config.js?v=13';

const RANK_ORDER = { '-': 0, C: 1, B: 2, A: 3, S: 4 };

export class Progression {
  constructor(storageKey = GAME.saveKey) {
    this.key = storageKey;
    this.data = this._defaults();
    this.load();
  }

  _defaults() {
    return {
      v: 1,
      xp: 0,
      level: 1,
      totalScore: 0,
      bestScore: 0,
      kills: 0,
      headshots: 0,
      missionsDone: 0,      // total completed missions (including cycles)
      opsDone: 0,           // completed operations in first pass (0..MISSIONS.length)
      bestRank: '-',
      missionIndex: 0,      // next mission index to play (saved on mission start)
      cycle: 0,             // kitne campaign loops complete hue (difficulty scale)
      plays: 0,
    };
  }

  load() {
    try {
      const raw = localStorage.getItem(this.key);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') Object.assign(this.data, parsed);
      }
    } catch (e) { /* storage blocked / corrupt → defaults */ }
    this._sanitize();
    return this.data;
  }

  _sanitize() {
    const d = this.data;
    const num = (v, f = 0) => (Number.isFinite(+v) ? Math.max(0, Math.floor(+v)) : f);
    d.xp = num(d.xp);
    d.level = Math.max(1, Math.min(PROGRESSION.level.maxLevel, num(d.level, 1)));
    d.totalScore = num(d.totalScore);
    d.bestScore = num(d.bestScore);
    d.kills = num(d.kills);
    d.headshots = num(d.headshots);
    d.missionsDone = num(d.missionsDone);
    d.opsDone = Math.min(MISSIONS.length, num(d.opsDone));
    d.missionIndex = Math.min(MISSIONS.length - 1, num(d.missionIndex));
    d.cycle = num(d.cycle);
    d.plays = num(d.plays);
    if (!(d.bestRank in RANK_ORDER)) d.bestRank = '-';
  }

  save() {
    try { localStorage.setItem(this.key, JSON.stringify(this.data)); } catch (e) { /* ignore */ }
  }

  reset() {
    this.data = this._defaults();
    this.save();
  }

  /* ---------------- XP / level ---------------- */

  /** Current level ko next level tak kitni XP chahiye. */
  xpNeeded(level = this.data.level) {
    const L = PROGRESSION.level;
    if (level >= L.maxLevel) return 1;
    return L.baseXp + (level - 1) * L.stepXp;
  }

  /** XP add karo (level-up loop ke saath). */
  addXp(n) {
    const d = this.data;
    const L = PROGRESSION.level;
    const gained = Math.max(0, Math.floor(n || 0));
    d.xp += gained;
    let leveledUp = false, levels = 0;
    while (d.level < L.maxLevel) {
      const need = this.xpNeeded(d.level);
      if (d.xp < need) break;
      d.xp -= need;
      d.level++;
      levels++;
      leveledUp = true;
    }
    if (d.level >= L.maxLevel) d.xp = 0;
    return { gained, leveledUp, levels, level: d.level, xp: d.xp, need: this.xpNeeded() };
  }

  /* ---------------- Rank ---------------- */

  /**
   * Rank points (0..8): accuracy (0-3) + headshot ratio (0-3) + speed (0-2).
   * Thresholds config.PROGRESSION.rank me.
   */
  rankPoints(stats) {
    const R = PROGRESSION.rank;
    const acc = stats.shots > 0 ? stats.hits / stats.shots : 0;
    const hsRate = stats.kills > 0 ? stats.headshots / stats.kills : 0;
    let p = 0;
    if (acc >= R.accHigh) p += 3; else if (acc >= R.accMid) p += 2; else if (acc >= R.accLow) p += 1;
    if (stats.kills > 0) {
      if (hsRate >= R.hsHigh) p += 3; else if (hsRate >= R.hsMid) p += 2; else if (hsRate >= R.hsLow) p += 1;
    }
    if (stats.timeLimit > 0) {
      const ratio = stats.timeUsed / Math.max(1, stats.timeLimit);
      if (ratio <= R.timeFast) p += 2; else if (ratio <= R.timeMid) p += 1;
    } else {
      p += 1; // no time limit → neutral speed point
    }
    return p;
  }

  evaluateRank(stats, ok = true) {
    if (!ok) return '-';
    const pts = this.rankPoints(stats);
    const R = PROGRESSION.rank;
    if (pts >= R.sMin) return 'S';
    if (pts >= R.aMin) return 'A';
    if (pts >= R.bMin) return 'B';
    return 'C';
  }

  /* ---------------- Mission record ---------------- */

  /**
   * Mission khatam (ya fail) hone par call hota hai.
   * @param {{def:object, index:number, cycle:number, stats:object, ok:boolean}} res
   * @returns {{rank:string, xp:number, xpGain:object, okay:boolean}}
   */
  recordMission(res) {
    const d = this.data;
    const P = PROGRESSION;
    const { def, index, cycle, stats, ok } = res;
    const rank = this.evaluateRank(stats, ok);
    let xp = stats.kills * P.xpPerKill + stats.headshots * P.xpPerHeadshotKill;
    if (ok) {
      xp += P.xpMissionBase + (def.reward ? Math.round(def.reward * P.rewardXpRate) : 0) + (P.rankXp[rank] || 0);
    }
    const xpGain = this.addXp(xp);

    d.plays++;
    d.kills += stats.kills || 0;
    d.headshots += stats.headshots || 0;

    // Score sirf successful mission ka hi campaign totals me count hota hai
    // (fail/retry attempt ke points debrief me dikhte hain, par save nahi hote).
    if (ok) {
      d.totalScore += stats.score || 0;
      if ((stats.score || 0) > d.bestScore) d.bestScore = stats.score || 0;
      d.missionsDone++;
      if (cycle === 0 && d.opsDone <= index) d.opsDone = Math.min(MISSIONS.length, index + 1);
      if ((RANK_ORDER[rank] || 0) > (RANK_ORDER[d.bestRank] || 0)) d.bestRank = rank;
      // next mission position save karo
      let ni = index + 1, nc = cycle;
      if (ni >= MISSIONS.length) { ni = 0; nc = cycle + 1; }
      d.missionIndex = ni;
      d.cycle = nc;
    }
    this.save();
    return { rank, xp, xpGain, ok };
  }

  /** Current run ki position save karo (mission start par). */
  savePosition(index, cycle) {
    if (Number.isFinite(index)) this.data.missionIndex = Math.max(0, Math.min(MISSIONS.length - 1, index | 0));
    if (Number.isFinite(cycle)) this.data.cycle = Math.max(0, cycle | 0);
    this.save();
  }

  /** Start screen ke liye short summary. */
  summary() {
    const d = this.data;
    return { level: d.level, bestScore: d.bestScore, opsDone: d.opsDone, total: MISSIONS.length, nextIndex: d.missionIndex, cycle: d.cycle, fresh: d.plays === 0 && d.bestScore === 0 };
  }
}
