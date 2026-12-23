/**
 * GameAudio — Web Audio API based SFX / music / voice manager (koi external library nahi).
 *  - Kenney CC0 .ogg files runtime par decode hote hain (sfx, ui, jingles, voice).
 *  - Buses: sfx / music / voice -> master (volumes config.AUDIO se, main.js set karta hai).
 *  - Background music: ORIGINAL procedural synthwave loop (oscillators + noise, koi asset nahi)
 *    taaki game 100% copyright-free rahe aur build size na badhe.
 *  - play() har call ko `log` me record karta hai (tests / debugging ke liye).
 */
export class GameAudio {
  constructor() {
    this.ctx = null;
    this.buffers = new Map();
    this.enabled = true;
    this.master = null;
    this.bus = { sfx: null, music: null, voice: null };
    this.volumes = { sfx: 0.85, music: 0.3, voice: 0.85 };

    // background music (procedural)
    this.musicOn = false;
    this.musicDucked = false;
    this._musicTimer = null;
    this._musicStep = 0;
    this._nextNoteT = 0;
    this._noise = null;
    this.musicBpm = 96;

    this.log = [];          // recent play() keys (max 60)
    this._ambient = null;
  }

  /** User gesture (click) ke baad call karo — autoplay policy ki wajah se. */
  async init(files) {
    if (this.ctx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) { this.enabled = false; return; }
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = 1.0;
    this.master.connect(this.ctx.destination);

    for (const name of ['sfx', 'music', 'voice']) {
      const g = this.ctx.createGain();
      g.gain.value = this.volumes[name];
      g.connect(this.master);
      this.bus[name] = g;
    }
    this._buildNoise();

    await Promise.all(files.map(async (f) => {
      try {
        const res = await fetch(f.url);
        if (!res.ok) throw new Error('HTTP ' + res.status);
        const arr = await res.arrayBuffer();
        const buf = await this.ctx.decodeAudioData(arr);
        this.buffers.set(f.key, buf);
      } catch (err) {
        console.warn('[Audio] decode fail:', f.url, err);
      }
    }));
  }

  /** Bus volumes set karo (0..1). config.AUDIO se call hota hai. */
  setVolumes(v = {}) {
    for (const name of ['sfx', 'music', 'voice']) {
      if (typeof v[name] === 'number') this.volumes[name] = v[name];
    }
    if (!this.ctx) return;
    this.bus.sfx.gain.value = this.volumes.sfx;
    this.bus.voice.gain.value = this.volumes.voice;
    this._applyMusicGain();
  }

  _applyMusicGain() {
    if (!this.ctx || !this.bus.music) return;
    const target = this.volumes.music * (this.musicDucked ? 0.28 : 1);
    const now = this.ctx.currentTime;
    this.bus.music.gain.cancelScheduledValues(now);
    this.bus.music.gain.setTargetAtTime(target, now, 0.18);
  }

  /** Music duck (pause / debrief overlay open ho to halka karo). */
  duckMusic(on) {
    this.musicDucked = !!on;
    this._applyMusicGain();
  }

  resume() {
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
  }

  /**
   * Ek one-shot ya looped sound bajao.
   * @param {string} key buffer key
   * @param {{volume?:number, rate?:number, loop?:boolean, bus?:'sfx'|'music'|'voice'}} opts
   */
  play(key, { volume = 1, rate = 1, loop = false, bus = 'sfx' } = {}) {
    this.log.push(key);
    if (this.log.length > 60) this.log.shift();
    if (!this.enabled || !this.ctx) return null;
    const buf = this.buffers.get(key);
    if (!buf) return null;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.loop = loop;
    src.playbackRate.value = rate;
    const gain = this.ctx.createGain();
    gain.gain.value = volume;
    src.connect(gain).connect(this.bus[bus] || this.bus.sfx);
    src.start();
    return { src, gain, key };
  }

  /** Voice announcer line (radio chatter) — voice bus par. */
  voice(key, volume = 1) {
    return this.play(key, { volume, bus: 'voice' });
  }

  /** Mission complete / fail jingle — music bus par. */
  jingle(key, volume = 0.85) {
    return this.play(key, { volume, bus: 'music' });
  }

  /** Ambient loop start karo (agar file mili ho). */
  startAmbient(key, volume = 0.25) {
    if (this._ambient) return this._ambient;
    this._ambient = this.play(key, { volume, loop: true, rate: 1 });
    return this._ambient;
  }

  /* ======================================================================
   *  PROCEDURAL BACKGROUND MUSIC (original dark synthwave loop)
   *  A minor: bass pulse + pad chord + kick/hat + soft arp — sab WebAudio se.
   * ==================================================================== */

  /**
   * Synth / Music / FX volume settings update — main.js se call hoti hain.
   */
  updateSettings({ master, sfx, music, voice }) {
    if (typeof master === 'number') {
      if (this.master) this.master.gain.value = master;
    }
    this.setVolumes({ sfx, music, voice });
  }

  _buildNoise() {
    const len = Math.floor(this.ctx.sampleRate * 0.5);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this._noise = buf;
  }

  startMusic() {
    if (!this.ctx || this.musicOn) return;
    this.musicOn = true;
    this._musicStep = 0;
    this._nextNoteT = this.ctx.currentTime + 0.08;
    this._musicTimer = setInterval(() => this._musicTick(), 55);
    this._musicTick();
  }

  stopMusic() {
    this.musicOn = false;
    if (this._musicTimer) clearInterval(this._musicTimer);
    this._musicTimer = null;
  }

  _musicTick() {
    if (!this.musicOn || !this.ctx) return;
    const stepDur = 60 / this.musicBpm / 4;          // 16th note
    while (this._nextNoteT < this.ctx.currentTime + 0.22) {
      this._scheduleStep(this._musicStep, this._nextNoteT, stepDur);
      this._musicStep++;
      this._nextNoteT += stepDur;
    }
  }

  /** Synth helper: osc -> lowpass -> ADSR-ish gain -> music bus. */
  _tone(type, freq, t, dur, gain, cutoff = 0, detune = 0, attack = 0.008) {
    const c = this.ctx;
    const osc = c.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (detune) osc.detune.setValueAtTime(detune, t);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(gain, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    if (cutoff) {
      const f = c.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.setValueAtTime(cutoff, t);
      f.Q.value = 6;
      osc.connect(f).connect(g).connect(this.bus.music);
    } else {
      osc.connect(g).connect(this.bus.music);
    }
    osc.start(t);
    osc.stop(t + dur + 0.05);
  }

  _noiseHit(t, dur, gain, type, freq, q = 1) {
    const c = this.ctx;
    const src = c.createBufferSource();
    src.buffer = this._noise;
    src.loop = true;
    const f = c.createBiquadFilter();
    f.type = type;
    f.frequency.setValueAtTime(freq, t);
    f.Q.value = q;
    const g = c.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f).connect(g).connect(this.bus.music);
    src.start(t, Math.random() * 0.4);
    src.stop(t + dur + 0.03);
  }

  /** Ek 16th-note step schedule karo. Pattern 4 bars (64 steps) me repeat hota hai. */
  _scheduleStep(step, t, stepDur) {
    const s = step % 16;
    const bar = Math.floor(step / 16) % 4;
    const BAR_ROOTS = [55.0, 55.0, 43.65, 49.0];      // A1 A1 F1 G1 (i i VI VII)
    const root = BAR_ROOTS[bar];
    const barDur = stepDur * 16;

    // --- pad chord (bar ke pehle step par) ---
    if (s === 0) {
      const chord = [root * 4, root * 4 * Math.pow(2, 3 / 12), root * 4 * Math.pow(2, 7 / 12)]; // minor triad
      for (let i = 0; i < chord.length; i++) {
        this._tone('sawtooth', chord[i], t, barDur * 1.05, 0.035, 720, -7, 0.5);
        this._tone('sawtooth', chord[i], t, barDur * 1.05, 0.03, 720, 7, 0.55);
      }
    }

    // --- bass pulse (root / octave pattern) ---
    const BASS_STEPS = { 0: 1, 2: 1.5, 3: 1, 6: 1, 8: 1, 10: 1.5, 11: 1, 14: 1 };
    const mul = BASS_STEPS[s];
    if (mul) {
      const f = root * (mul > 1 ? 2 : 1);
      this._tone('sawtooth', f, t, stepDur * (mul > 1 ? 1.1 : 1.8), 0.2, 320 + Math.sin(step * 0.25) * 140, 0, 0.006);
      this._tone('square', f * 0.5, t, stepDur * 1.7, 0.13, 180, 0, 0.006);
    }

    // --- kick (beats) ---
    if (s === 0 || s === 4 || s === 8 || s === 12) {
      const c = this.ctx;
      const osc = c.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(135, t);
      osc.frequency.exponentialRampToValueAtTime(42, t + 0.14);
      const g = c.createGain();
      g.gain.setValueAtTime(0.5, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.24);
      osc.connect(g).connect(this.bus.music);
      osc.start(t); osc.stop(t + 0.28);
    }

    // --- hi-hat (off-beats) + clap (beats 2 & 4) ---
    if (s % 2 === 0 && s !== 0) this._noiseHit(t, 0.045, s % 4 === 2 ? 0.09 : 0.05, 'highpass', 7200);
    if (s === 4 || s === 12) this._noiseHit(t, 0.11, 0.12, 'bandpass', 1700, 1.4);

    // --- soft arp lead (bar 2 & 4 me, thoda movement) ---
    if (bar % 2 === 1 && s % 2 === 0) {
      const ARP = [440.0, 523.25, 587.33, 659.25, 783.99, 659.25, 587.33, 523.25]; // A minor pentatonic-ish
      const note = ARP[(s / 2 + bar * 3) % ARP.length];
      this._tone('triangle', note, t, stepDur * 1.6, 0.045, 2200, 0, 0.004);
    }
  }
}
