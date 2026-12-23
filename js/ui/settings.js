import { SETTINGS } from '../config.js?v=13';

/**
 * Settings UI (Phase 5) — Audio/Look/Quality.
 * Config save: `localStorage['neonraid.settings']`.
 */
export class SettingsUI {
  constructor(audio, input, engine, callback) {
    this.audio = audio;
    this.input = input;
    this.engine = engine;
    this.onApply = callback;

    this.modal = document.getElementById('settings-modal');
    this.data = { ...SETTINGS, ...JSON.parse(localStorage.getItem('neonraid.settings') || '{}') };
    this._init();
  }

  _init() {
    this._bind('master', 'masterVolume', v => this.audio.master = v);
    this._bind('sfx', 'sfxVolume', v => this.audio.sfx = v);
    this._bind('music', 'musicVolume', v => this.audio.music = v);
    this._bind('voice', 'voiceVolume', v => this.audio.voice = v);
    this._bind('sens', 'sensitivity', v => this.input.sensitivity = v);

    const q = document.getElementById('st-quality');
    q.value = this.data.quality;
    q.addEventListener('change', (e) => this.data.quality = e.target.value);

    document.getElementById('settings-back').addEventListener('click', () => this.hide());
    document.getElementById('settings-apply').addEventListener('click', () => this.apply());
  }

  _bind(id, key, setter) {
    const el = document.getElementById('st-' + id);
    const val = document.getElementById('st-' + id + '-val');
    el.value = this.data[key];
    const update = (v) => {
      this.data[key] = parseFloat(v);
      val.textContent = (key.includes('Volume') ? Math.round(v * 100) + '%' : (v * 1000).toFixed(1));
    };
    el.addEventListener('input', (e) => update(e.target.value));
    update(this.data[key]);
  }

  show() { this.modal.classList.remove('hide'); }
  hide() { this.modal.classList.add('hide'); }

  apply() {
    localStorage.setItem('neonraid.settings', JSON.stringify(this.data));
    this.audio.setVolumes({ sfx: this.data.sfxVolume, music: this.data.musicVolume, voice: this.data.voiceVolume });
    this.input.sensitivity = this.data.sensitivity;
    // apply quality
    if (this.engine) {
      this.engine.setQuality(this.data.quality);
    }
    this.hide();
    if (this.onApply) this.onApply();
  }
}
