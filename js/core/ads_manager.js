/**
 * AdsManager — portal-agnostic ad hook (CrazyGames SDK auto-detect).
 * ----------------------------------------------------------------------------
 *  Rules (commercial / portal-safe):
 *   - Offline ya local host par koi external request NAHI hoti (provider 'stub').
 *   - Sirf crazygames.com par hi CrazyGames SDK lazily load hota hai.
 *   - Koi external link / social button / popup window nahi.
 *   - Buyers apna network jodna chahein to 'apex:ad-request' DOM event sun sakte
 *     hain ya is file ke _stub() ko badal sakte hain.
 *
 *  Usage (main.js):
 *    ads.start();                          // boot par ek baar
 *    ads.showMidgameAd('mission-complete');// mission complete par
 *    ads.showMidgameAd('game-over');       // death screen par
 *    ads.showRewardedAd('revive', ok, fail); // optional rewarded hook
 * ----------------------------------------------------------------------------
 */
import { ADS } from '../config.js?v=13';

export class AdsManager {
  constructor(cfg = ADS) {
    this.cfg = cfg;
    this.provider = 'none';        // 'crazygames' | 'stub' | 'none'
    this.ready = false;
    this._startAt = 0;
    this._lastMidgame = -1e9;
    this._busy = false;
    this._loading = null;
    this.log = [];                 // debug: last ad requests
  }

  /** Boot par ek baar — provider decide karta hai (lazy, non-blocking). */
  start() {
    this._startAt = performance.now();
    if (!this.cfg.enabled || this.cfg.provider === 'none') {
      this.provider = 'none';
      return;
    }
    const host = (location.hostname || '').toLowerCase();
    const onCrazy = host === 'crazygames.com' || host.endsWith('.crazygames.com');
    if (this.cfg.provider === 'auto' && onCrazy && !this._isLocal()) {
      this.provider = 'crazygames';
      this._loadCrazyGamesSDK();
    } else {
      this.provider = 'stub';
      this.ready = true;
    }
  }

  _isLocal() {
    const h = (location.hostname || '').toLowerCase();
    return h === 'localhost' || h === '127.0.0.1' || h === '::1' || h === '[::1]' || location.protocol === 'file:';
  }

  /** CrazyGames SDK v3 — sirf unke domain par load hota hai. */
  _loadCrazyGamesSDK() {
    if (window.CrazyGames && window.CrazyGames.SDK) {
      this._initCrazyGames();
      return;
    }
    if (this._loading) return this._loading;
    this._loading = new Promise((resolve) => {
      const s = document.createElement('script');
      s.src = this.cfg.sdkUrl;
      s.async = true;
      s.onload = () => this._initCrazyGames().then(resolve, resolve);
      s.onerror = () => { this.provider = 'none'; resolve(false); };
      document.head.appendChild(s);
    });
    return this._loading;
  }

  async _initCrazyGames() {
    try {
      const sdk = window.CrazyGames && window.CrazyGames.SDK;
      if (!sdk) return false;
      await sdk.init();
      this.ready = true;
      return true;
    } catch (e) {
      this.provider = 'none';
      return false;
    }
  }

  _canShowMidgame() {
    if (!this.cfg.enabled || this.provider === 'none' || this._busy) return false;
    const now = performance.now();
    if (now - this._startAt < this.cfg.startGraceSec * 1000) return false;
    if (now - this._lastMidgame < this.cfg.minIntervalSec * 1000) return false;
    return true;
  }

  /**
   * Midgame ad (mission complete / game over).
   * @param {string} placement  e.g. 'mission-complete' | 'game-over'
   * @param {Function} [done]   ad khatam hone par (ya turant, agar skip hua)
   */
  showMidgameAd(placement, done) {
    const finish = () => { this._busy = false; this.log.push({ t: Date.now(), type: 'midgame', placement, shown: true }); if (done) done(); };
    if (!this.cfg.enabled || this.provider === 'none' || this._busy) { if (done) done(); return; }

    if (this.provider === 'crazygames') {
      if (!this._canShowMidgame()) { if (done) done(); return; }
      this._busy = true;
      this._lastMidgame = performance.now();
      try {
        window.CrazyGames.SDK.ad.requestAd('midgame', {
          adStarted: () => {},
          adFinished: finish,
          adError: finish,
        });
      } catch (e) { finish(); }
      return;
    }

    // ---- stub: koi network call nahi, sirf DOM event (buyer adapter yahan jodta hai) ----
    this.log.push({ t: Date.now(), type: 'midgame', placement, shown: false, stub: true });
    try {
      window.dispatchEvent(new CustomEvent('apex:ad-request', { detail: { type: 'midgame', placement } }));
    } catch (e) { /* ignore */ }
    if (done) done();
  }

  /**
   * Rewarded ad hook (e.g. revive / bonus ammo). Offline stub me turant fail
   * hota hai taaki game kabhi atke nahi.
   */
  showRewardedAd(placement, onReward, onFail) {
    if (!this.cfg.enabled || this.provider !== 'crazygames' || !window.CrazyGames) {
      this.log.push({ t: Date.now(), type: 'rewarded', placement, shown: false });
      try {
        window.dispatchEvent(new CustomEvent('apex:ad-request', { detail: { type: 'rewarded', placement } }));
      } catch (e) { /* ignore */ }
      if (onFail) onFail(); return;
    }
    this._busy = true;
    this._lastMidgame = performance.now();
    let rewarded = false;
    try {
      window.CrazyGames.SDK.ad.requestAd('rewarded', {
        adStarted: () => {},
        adFinished: () => { rewarded = true; this._busy = false; if (onReward) onReward(); },
        adError: () => { this._busy = false; if (onFail) onFail(); },
      });
    } catch (e) { this._busy = false; if (onFail) onFail(); }
    return rewarded;
  }
}
