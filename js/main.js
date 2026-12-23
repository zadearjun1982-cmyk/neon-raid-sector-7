import { Engine } from './core/engine.js?v=13';
import { Assets } from './core/assets.js?v=13';
import { Input } from './core/input.js?v=13';
import { GameAudio } from './core/audio.js?v=13';
import { City } from './world/city.js?v=13';
import { Player } from './player/player.js?v=17';
import { WeaponSystem } from './weapons/weapons.js?v=16';
import { EnemyManager } from './enemies/enemies.js?v=17';
import { CarSystem } from './vehicles/car.js?v=13';
import { MissionSystem } from './missions/missions.js?v=13';
import { PickupSystem } from './combat/pickups.js?v=18';
import { CombatHUD } from './combat/combat_hud.js?v=13';
import { AdsManager } from './core/ads_manager.js?v=13';
import { TouchControls } from './ui/touch_controls.js?v=13';
import { SettingsUI } from './ui/settings.js?v=13';
import { Progression } from './progression/progression.js?v=13';
import { WorldFX } from './world/effects.js?v=13';
import { WorldProps } from './world/props.js?v=13';
import { AmbientTraffic } from './world/traffic.js?v=13';
import { Minimap } from './ui/minimap.js?v=13';
import { GAME, SCORING, ADS, PLAYER, MISSIONS, FX, AUDIO, PROPS, SETTINGS } from './config.js?v=13';

// Watchdog (index.html) ke liye signal: module scripts sahi load ho gaye
window.__APEX_BOOTED__ = true;

/* ---------------- asset manifest ---------------- */

const MODELS = [
  // city buildings (20)
  ...'abcdefghijklmnopqrst'.split('').map((l) => 'city/building-' + l),
  // city details
  'city/water-tower', 'city/detail-tank-large', 'city/chimney-large',
  'city/shipping-container-a', 'city/shipping-container-b', 'city/shipping-container-c',
  // road props
  'roads/construction-barrier', 'roads/construction-cone', 'roads/construction-fence',
  'roads/dumpster', 'roads/road-sign-stop', 'roads/road-sign-warning', 'roads/road-sign-street',
  'roads/light-square', 'roads/traffic-light',
  // factory props
  'factory/box-large', 'factory/box-small', 'factory/hopper-square', 'factory/cone',
  'factory/machine', 'factory/warning-orange', 'factory/prop-intel-terminal',
  // character + animations
  'characters/character-medium',
  'characters/anim_idle', 'characters/anim_walk', 'characters/anim_run',
  'characters/anim_jump', 'characters/anim_crouch', 'characters/anim_death',
  // enemy skins + combat animations
  'characters/character-large', 'characters/character-small', 'characters/character-feminine',
  'characters/anim_shoot',
  // delivered upgraded models (optional use)
  'characters/enemy-drone', 'characters/enemy-boss',
  // delivered vehicles (parked/visual)
  'vehicles/car-sedan', 'vehicles/car-suv', 'vehicles/car-sports-neon', 'vehicles/bike-neon',
];

const MODEL_ENTRIES = MODELS.map((k) => ({ key: k, url: `./assets/models/${k}.glb` }));

const AUDIO_FILES = [
  { key: 'step0', url: './assets/audio/sfx/impact/footstep_concrete_000.ogg' },
  { key: 'step1', url: './assets/audio/sfx/impact/footstep_concrete_001.ogg' },
  { key: 'step2', url: './assets/audio/sfx/impact/footstep_concrete_002.ogg' },
  { key: 'step3', url: './assets/audio/sfx/impact/footstep_concrete_003.ogg' },
  { key: 'click', url: './assets/audio/ui/click2.ogg' },
  { key: 'ambient', url: './assets/audio/sfx/scifi/computerNoise_000.ogg' },
  // ---- combat ----
  { key: 'gun', url: './assets/audio/sfx/scifi/laserSmall_000.ogg' },
  { key: 'gun2', url: './assets/audio/sfx/scifi/laserSmall_001.ogg' },
  { key: 'imp0', url: './assets/audio/sfx/impact/impactMetal_light_000.ogg' },
  { key: 'imp1', url: './assets/audio/sfx/impact/impactMetal_light_001.ogg' },
  { key: 'imp2', url: './assets/audio/sfx/impact/impactMetal_light_002.ogg' },
  { key: 'reload', url: './assets/audio/ui/switch1.ogg' },
  { key: 'empty', url: './assets/audio/ui/interface/click_003.ogg' },
  // ---- enemy combat ----
  { key: 'egun', url: './assets/audio/sfx/scifi/laserLarge_000.ogg' },
  { key: 'edie', url: './assets/audio/sfx/impact/impactSoft_heavy_000.ogg' },
  // ---- player hurt ----
  { key: 'hurt', url: './assets/audio/sfx/impact/impactPunch_heavy_000.ogg' },
  { key: 'hurt2', url: './assets/audio/sfx/impact/impactPunch_heavy_001.ogg' },
  // ---- vehicle ----
  { key: 'engine', url: './assets/audio/sfx/scifi/engineCircular_000.ogg' },
  { key: 'carEnter', url: './assets/audio/sfx/scifi/doorClose_000.ogg' },
  { key: 'carHit', url: './assets/audio/sfx/scifi/impactMetal_002.ogg' },
  // ---- Phase 3 polish: explosions, pickups, casing tink, thunder, jingles & voice ----
  { key: 'boom', url: './assets/audio/sfx/scifi/explosionCrunch_000.ogg' },
  { key: 'thunder', url: './assets/audio/sfx/scifi/lowFrequency_explosion_000.ogg' },
  { key: 'pickup', url: './assets/audio/ui/interface/confirmation_001.ogg' },
  { key: 'tink', url: './assets/audio/sfx/impact/impactMetal_light_002.ogg' },
  // mission jingles (Kenney CC0)
  { key: 'jingleWin', url: './assets/audio/music/mission_complete_01.ogg' },
  { key: 'jingleFail', url: './assets/audio/music/mission_fail_01.ogg' },
  { key: 'jingleBoss', url: './assets/audio/music/boss_intro_sting.ogg' },
  // radio voice lines (delivered OGG + legacy fallback name for game_over)
  { key: 'voiceStart', url: './assets/audio/voice/Male/mission_start_01.ogg' },
  { key: 'voiceStart2', url: './assets/audio/voice/Male/mission_start_02.ogg' },
  { key: 'voiceStart3', url: './assets/audio/voice/Male/mission_start_03.ogg' },
  { key: 'voiceWin', url: './assets/audio/voice/Male/mission_success_01.ogg' },
  { key: 'voiceWin2', url: './assets/audio/voice/Male/mission_success_02.ogg' },
  { key: 'voiceFail', url: './assets/audio/voice/Male/mission_failed_01.ogg' },
  { key: 'voiceFail2', url: './assets/audio/voice/Male/mission_failed_02.ogg' },
  { key: 'voiceTimeUp', url: './assets/audio/voice/Male/time_over.ogg' },
  { key: 'voiceLevel', url: './assets/audio/voice/Male/level_up.ogg' },
  { key: 'voiceDead', url: './assets/audio/voice/Male/game_over.ogg' },
  { key: 'voiceBoss', url: './assets/audio/voice/Male/boss_warning.ogg' },
];

/* ---------------- UI refs ---------------- */
const $ = (id) => document.getElementById(id);
const elLoader = $('loader');
const elStart = $('start');
const elPause = $('pause');
const elHud = $('hud');
const elLoadFill = $('load-fill');
const elLoadStatus = $('load-status');
const elFps = $('fps');
const elSpeedFill = $('speed-fill');
const elSpeedVal = $('speed-val');
const elMode = $('move-mode');
const elPos = $('pos-val');
const elCarFill = $('car-hp-fill');
const elCarVal = $('car-hp-val');
const elCarStat = $('car-stat');
// combat HUD
const elHpFill = $('hp-fill');
const elHpVal = $('hp-val');
const elArmorFill = $('armor-fill');
const elArmorVal = $('armor-val');
const elWaveLeftNum = $('wave-left-num');
const elWaveLeft = $('wave-left');
const elVignette = $('damage-vignette');
const elDead = $('dead');
// mission HUD
const elMissionCode = $('mission-code');
const elMissionIco = $('mission-ico');
const elMissionScore = $('mission-score');
const elMissionTitle = $('mission-title');
const elMissionObj = $('mission-obj');
const elMissionTimer = $('mission-timer');
const elMissionFill = $('mission-fill');
const elMissionBanner = $('mission-banner');
const elMbTitle = $('mb-title');
const elMbSub = $('mb-sub');
const elMbIcon = $('mb-icon');

/** Delivered mission type icons (assets/ui/icons/icon-mission-*.png). */
function missionIconFor(type) {
  const map = { eliminate: 'kill', reach: 'reach', survive: 'survive', boss: 'boss' };
  return `assets/ui/icons/icon-mission-${map[type] || 'kill'}.png`;
}
// progression / debrief refs
const elDebrief = $('debrief');
const elDbIcon = $('db-icon');
const elDbKicker = $('db-kicker');
const elDbTitle = $('db-title');
const elDbSub = $('db-sub');
const elDbRank = $('db-rank');
const elDbScore = $('db-score');
const elDbKills = $('db-kills');
const elDbAcc = $('db-acc');
const elDbHs = $('db-hs');
const elDbTime = $('db-time');
const elDbXp = $('db-xp');
const elDbLvl = $('db-lvl');
const elDbXpText = $('db-xp-text');
const elDbXpFill = $('db-xpfill');
const elDbLevelUp = $('db-levelup');
const elDbBtn = $('debrief-btn');
const elLvlVal = $('lvl-val');
const elXpFill = $('xp-fill');
const elXpVal = $('xp-val');
const elSaveInfo = $('save-info');
// settings (Phase 5)
const elSettingsBtn = $('settings-btn');
const elSettingsModal = $('settings-modal');
const elSettingsBack = $('settings-back');
const elSettingsApply = $('settings-apply');
const elStMaster = $('st-master');
const elStSfx = $('st-sfx');
const elStMusic = $('st-music');
const elStVoice = $('st-voice');
const elStSens = $('st-sens');
const elStQuality = $('st-quality');
const elStMasterVal = $('st-master-val');
const elStSfxVal = $('st-sfx-val');
const elStMusicVal = $('st-music-val');
const elStVoiceVal = $('st-voice-val');
const elStSensVal = $('st-sens-val');

function setOverlay(name) {
  elLoader.classList.toggle('hide', name !== 'loader');
  elStart.classList.toggle('hide', name !== 'start');
  elPause.classList.toggle('hide', name !== 'pause');
  document.body.classList.toggle('overlay-on', name !== null);
}

function show(el) { el.classList.remove('hide'); el.classList.add('fade-in'); }

/* ---------------- branding (config.GAME se — reskin-safe) ---------------- */
function applyBranding() {
  document.title = `${GAME.fullTitle} · ${GAME.subtitle}`;
  const set = (sel, txt) => document.querySelectorAll(sel).forEach((el) => { el.textContent = txt; });
  set('[data-brand="lead"]', GAME.titleLead);
  set('[data-brand="accent"]', GAME.titleAccent);
  set('[data-brand="subtitle"]', GAME.subtitle);
  set('[data-brand="tagline"]', GAME.tagline);
  set('[data-brand="desc"]', GAME.description);
}

/* ---------------- boot ---------------- */
let started = false;

async function boot() {
  if (location.protocol === 'file:') {
    elLoadStatus.textContent = 'Run PLAY_APEX_RAID.bat (local server required)';
    return;
  }
  applyBranding();
  const ads = new AdsManager();
  ads.start();                       // offline/stub = koi network call nahi

  // ---- campaign progression (XP / level / save — localStorage) ----
  const progression = new Progression();
  function renderSaveInfo() {
    if (!elSaveInfo) return;
    const sm = progression.summary();
    if (sm.fresh) { elSaveInfo.textContent = `${sm.total} OPERATIONS · NEW OPERATIVE`; return; }
    const next = MISSIONS[sm.nextIndex] || MISSIONS[0];
    elSaveInfo.textContent = `LVL ${sm.level} · BEST ${sm.bestScore.toLocaleString()} PTS · OPS ${Math.min(sm.opsDone, sm.total)}/${sm.total} · NEXT ${next.code}`;
  }
  renderSaveInfo();

  const canvas = $('game');
  const engine = new Engine(canvas);
  const assets = new Assets();
  const audio = new GameAudio();

  elLoadStatus.textContent = 'Loading city assets…';
  await assets.loadAll(MODEL_ENTRIES, (p, e) => {
    elLoadFill.style.width = Math.round(p * 100) + '%';
    elLoadStatus.textContent = `Loading ${e.key}  ·  ${Math.round(p * 100)}%`;
  });

  elLoadStatus.textContent = 'Constructing Sector 7…';
  const city = new City(engine.scene, assets, engine);
  city.build();

  elLoadStatus.textContent = 'Spawning operative…';
  const player = new Player(engine.scene, assets, city, engine);

  // ---- directional damage indicator (Phase 7): arc crosshair ke around attacker ki taraf ----
  const elDmgDirs = document.getElementById('dmg-dirs');
  function spawnDamageDir(src) {
    if (!elDmgDirs || !src) return;
    const cam = engine.camera;
    if (!cam) return;
    cam.updateMatrixWorld();
    const e = cam.matrixWorld.elements;
    let dx = src.x - player.position.x, dz = src.z - player.position.z;
    const len = Math.hypot(dx, dz);
    if (len < 0.05) return;
    dx /= len; dz /= len;
    const fx = -e[8], fz = -e[10];   // camera forward (world XZ)
    const rx = e[0], rz = e[2];      // camera right (world XZ)
    const ahead = dx * fx + dz * fz;
    const right = dx * rx + dz * rz;
    const deg = Math.atan2(right, ahead) * 180 / Math.PI;
    const el = document.createElement('div');
    el.className = 'dmg-dir';
    el.style.setProperty('--ang', deg.toFixed(1) + 'deg');
    elDmgDirs.appendChild(el);
    while (elDmgDirs.children.length > 6) elDmgDirs.firstChild.remove();
    setTimeout(() => el.remove(), 950);
  }
  player.onDamaged = (hp, maxHp, src) => {
    if (!src) return;                // regen / heal calls (no source) ignore
    spawnDamageDir(src);
  };
  player.build();
  player.audio = audio;

  const weapons = new WeaponSystem(engine.scene, player, engine.camera, audio, city, assets);
  weapons.build();

  // ---- Phase 3: atmosphere FX (rain, lightning, bullet decals, shell casings) ----
  const fx = new WorldFX(engine.scene, engine.camera, city, engine, audio, player);
  fx.build();
  weapons.fx = fx;

  const enemies = new EnemyManager(engine.scene, assets, city, player, audio, engine);
  enemies.build();
  enemies.attach(weapons);
  enemies.fx = fx;
  enemies.onBossEnrage = (enemy) => {
    combatHud.pickupToast('BOSS ENRAGED');
    player.addShake(0.25);
    const vig = document.getElementById('damage-vignette');
    if (vig) { vig.style.opacity = '0.22'; vig.style.boxShadow = 'inset 0 0 140px rgba(255,60,40,0.35)'; setTimeout(() => { vig.style.opacity='0'; vig.style.boxShadow=''; }, 180); }
  };

  const input = new Input(canvas);

  // Sports car (procedural neon ride) — park sector ke road par
  const car = new CarSystem(engine.scene, player, engine.camera, audio, city, input);
  car.position.set(0, city.groundHeightAt(0, 30), 30);
  car.heading = Math.PI;
  car.build();

  // ---- Phase 4: open-world interactives (fuel barrels + intel caches) ----
  const props = new WorldProps(engine.scene, city, weapons, player, audio, assets);
  props.build();

  // Ambient open-world traffic (visual life, low-cost) — built after settings are known
  let traffic = null;

  // vehicle combat hooks
  car.enemies = enemies;
  car.fx = fx;
  car.onWreck = (pos) => weapons._explode(pos, PROPS.wreckExplosionRadius, PROPS.wreckExplosionDamage, { weapon: 'vehicle', weaponName: 'NEON GT', headshot: false });

  const missions = new MissionSystem(engine.scene, player, car, weapons, enemies, city, audio);
  missions.build();
  missions.onBegin = (index, cycle) => {
    progression.savePosition(index, cycle);
    props.reset();          // har mission/retry par barrels + caches fresh
    car.repair();           // gaadi bhi repair ho jaati hai
    if (elDmgDirs) elDmgDirs.innerHTML = '';
    updateHUD();            // stale WRECKED/low state turant clear
  };
  missions.onDebrief = (res) => showDebrief(res);
  missions.onBanner = (kind, title, sub) => {
    if (!elMissionBanner) return;
    if (!kind) {
      elMissionBanner.classList.add('hide');
      return;
    }
    elMissionBanner.classList.remove('hide', 'complete', 'fail');
    if (elMbIcon) {
      const btype = (kind === 'start' && missions.active && missions.active.type) || (missions.active && missions.active.type) || 'eliminate';
      elMbIcon.src = missionIconFor(btype);
    }
    if (kind === 'complete') elMissionBanner.classList.add('complete');
    else if (kind === 'fail') elMissionBanner.classList.add('fail');
    if (elMbTitle) elMbTitle.textContent = title || '';
    if (elMbSub) elMbSub.textContent = sub || '';
    // reward/fail screen pulse
    if (kind === 'complete' || kind === 'fail') {
      const vig = document.getElementById('damage-vignette');
      if (vig) {
        vig.style.opacity = '0.28';
        vig.style.boxShadow = kind === 'complete' ? 'inset 0 0 160px rgba(57,255,158,0.28)' : 'inset 0 0 160px rgba(255,47,142,0.30)';
        setTimeout(() => { vig.style.opacity = '0'; vig.style.boxShadow = ''; }, 220);
      }
      if (kind === 'complete') { player.addShake(0.10); combatHud.pickupToast('MISSION CLEAR'); }
    }
    if (kind === 'complete' && ADS.onMissionComplete) ads.showMidgameAd('mission-complete');
    // radio announcer: mission start / boss warning
    if (kind === 'start') {
      const def = missions.active;
      if (def && def.type === 'boss') {
        audio.jingle('jingleBoss', 0.75);
        audio.voice('voiceBoss', 0.85);
        player.addShake(0.22);
        combatHud.pickupToast('BOSS INCOMING');
      } else {
        const k = ['voiceStart', 'voiceStart2', 'voiceStart3'][(Math.random() * 3) | 0];
        audio.voice(k, 0.7);
      }
    }
  };

  // ---- combat feedback: pickups + damage numbers + kill feed ----
  const pickups = new PickupSystem(engine.scene, player, weapons, city, audio);
  pickups.build();
  const combatHud = new CombatHUD();
  combatHud.cameraRef = engine.camera;
  pickups.onPickup = (type, label, pos) => {
    combatHud.pickupToast(label);
    if (fx && fx.smoke && pos) {
      fx.smoke({ x: pos.x, y: (pos.y || 0) + 0.2, z: pos.z }, { dark: false, size: 0.7, life: 0.5, alpha: 0.28, up: 1.4 });
    }
    const vig = document.getElementById('damage-vignette');
    if (vig) { vig.style.boxShadow = 'inset 0 0 90px rgba(57,255,158,0.16)'; setTimeout(() => { if (vig.style.boxShadow.includes('57,255,158')) vig.style.boxShadow=''; }, 90); }
  };
  const minimap = new Minimap($('minimap'));

  // Phase 4/side activity: cache collect + barrel blast rewards
  props.onCache = (c, pts, label = 'INTEL CACHE') => {
    missions.addScore(pts);
    combatHud.pickupToast(label + '  +' + pts);
  };
  props.onBarrel = (b, pts) => {
    missions.addScore(pts);
  };

  enemies.onHit = (enemy, dmg, point, meta) => {
    combatHud.damageNumber(point, dmg, meta || {});
    if (meta && meta.headshot && !meta.splash) combatHud.headshotPopup();
  };
  let hsStreak = 0;
  let hsStreakT = 0;
  let killStreak = 0;
  let killStreakT = 0;
  enemies.onKill = (enemy, meta) => {
    const isHead = !!(meta && meta.headshot);
    const bonus = isHead ? SCORING.headshotBonus : 0;
    const pts = (enemy.score || 100) + bonus;
    if (isHead) { hsStreak = (performance.now() - hsStreakT < 4500) ? hsStreak + 1 : 1; hsStreakT = performance.now(); }
    else { hsStreak = 0; }
    // multi-kill streak (fast kills = extra hype)
    const nowK = performance.now();
    killStreak = (nowK - killStreakT < 1800) ? killStreak + 1 : 1;
    killStreakT = nowK;
    missions.addScore(pts);
    missions.noteKill(meta);
    combatHud.killFeed(enemy, pts, meta || {});
    pickups.dropFrom(enemy);
    player.addShake(isHead ? 0.18 : 0.1); // kill impact feel
    // micro impact pulse (safe visual juice)
    const vig = document.getElementById('damage-vignette');
    if (vig) { vig.style.boxShadow = isHead ? 'inset 0 0 140px rgba(255,210,63,0.22)' : 'inset 0 0 120px rgba(57,255,158,0.12)'; setTimeout(() => { vig.style.boxShadow = ''; }, 90); }
    if (isHead && hsStreak >= 2) combatHud.pickupToast('HEADSHOT STREAK x' + hsStreak + '  +' + (SCORING.headshotBonus || 0));
    else if (killStreak === 2) combatHud.pickupToast('DOUBLE KILL');
    else if (killStreak === 3) combatHud.pickupToast('TRIPLE KILL');
    else if (killStreak >= 4) combatHud.pickupToast('MULTI KILL x' + killStreak);
    // death VFX variety (smoke puff pop)
    if (fx && fx.smoke && enemy && enemy.position) {
      const ep = enemy.position;
      fx.smoke(ep, { dark: true, size: enemy.isBoss ? 2.4 : 0.95, life: enemy.isBoss ? 1.8 : 0.9, alpha: enemy.isBoss ? 0.55 : 0.32, up: enemy.isBoss ? 2.4 : 1.3 });
      if (enemy.isBoss) {
        fx.smoke({ x: ep.x, y: ep.y + 1.2, z: ep.z }, { dark: false, size: 2.8, life: 1.2, alpha: 0.35, up: 2.8 });
        combatHud.pickupToast('BOSS DOWN');
        player.addShake(0.28);
      }
    }
    weapons.kills = enemies.kills;
  };
  weapons.onExplosion = (pos, radius) => combatHud.explosionFlash(pos, radius);

  // ---- mobile touch controls (coarse pointer / ?touch=1) ----
  const touch = new TouchControls(input, {
    onPause: () => {
      if (!started || playerDead || !elPause.classList.contains('hide')) return;
      input.locked = false;
      touch.setPaused(true);
      if (elPauseHint) elPauseHint.classList.add('hide');
      show(elPause);
      document.body.classList.add('overlay-on');
      if (typeof audio !== 'undefined') audio.duckMusic(true);
    },
  });
  if (touch.enabled) document.body.classList.add('touch-ready');

  // ---- Phase 5: settings (load/save/apply) ----
  const SETTINGS_KEY = (GAME.saveKey || 'neonraid.v1') + '.settings';
  const settings = Object.assign({}, SETTINGS);
  let settingsUserSaved = false;
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (raw) { Object.assign(settings, JSON.parse(raw)); settingsUserSaved = true; }
  } catch {}
  // Auto quality hint for low-end devices (fresh install only) — Intel HD 520 / 8GB target
  if (!settingsUserSaved) {
    const mem = navigator.deviceMemory || 8;
    const cores = navigator.hardwareConcurrency || 8;
    const coarse = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
    if (mem <= 4 || cores <= 4) settings.quality = 'med';
    if (mem <= 2 || cores <= 2 || (coarse && mem <= 4)) settings.quality = 'low';
  }
  const clamp01 = (v, d) => (typeof v === 'number' && isFinite(v)) ? Math.max(0, Math.min(1, v)) : d;
  function syncSettingsUI() {
    if (elStMaster) { elStMaster.value = String(settings.masterVolume); elStMasterVal.textContent = Math.round(settings.masterVolume * 100) + '%'; }
    if (elStSfx) { elStSfx.value = String(settings.sfxVolume); elStSfxVal.textContent = Math.round(settings.sfxVolume * 100) + '%'; }
    if (elStMusic) { elStMusic.value = String(settings.musicVolume); elStMusicVal.textContent = Math.round(settings.musicVolume * 100) + '%'; }
    if (elStVoice) { elStVoice.value = String(settings.voiceVolume); elStVoiceVal.textContent = Math.round(settings.voiceVolume * 100) + '%'; }
    if (elStSens) { elStSens.value = String(settings.sensitivity); elStSensVal.textContent = (settings.sensitivity * 1000).toFixed(1); }
    if (elStQuality) elStQuality.value = settings.quality || 'high';
  }
  function readSettingsUI() {
    if (elStMaster) settings.masterVolume = clamp01(parseFloat(elStMaster.value), settings.masterVolume);
    if (elStSfx) settings.sfxVolume = clamp01(parseFloat(elStSfx.value), settings.sfxVolume);
    if (elStMusic) settings.musicVolume = clamp01(parseFloat(elStMusic.value), settings.musicVolume);
    if (elStVoice) settings.voiceVolume = clamp01(parseFloat(elStVoice.value), settings.voiceVolume);
    if (elStSens) { const v = parseFloat(elStSens.value); if (isFinite(v)) settings.sensitivity = Math.max(0.0005, Math.min(0.01, v)); }
    if (elStQuality) settings.quality = elStQuality.value || 'high';
  }
  function applySettings() {
    input.sensitivity = settings.sensitivity;
    audio.updateSettings({ master: settings.masterVolume, sfx: settings.sfxVolume, music: settings.musicVolume, voice: settings.voiceVolume });
    engine.applyQuality(settings.quality || 'high');
    const wantRain = settings.quality !== 'low';
    if (fx.rain) fx.rain.visible = wantRain;
    fx.lightningEnabled = wantRain;
    if (city && city.groundMat) {
      city.groundMat.roughness = wantRain ? 0.52 : 0.92;
      city.groundMat.metalness = wantRain ? 0.34 : 0.06;
      city.groundMat.envMapIntensity = wantRain ? 1.25 : 0.85;
      city.groundMat.needsUpdate = true;
    }
  }
  function saveSettings() { try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)); settingsUserSaved = true; } catch {} }
  const bindRange = (el, out, fmt) => { if (!el) return; el.addEventListener('input', () => { out.textContent = fmt(parseFloat(el.value)); }); };
  bindRange(elStMaster, elStMasterVal, (v) => Math.round(v * 100) + '%');
  bindRange(elStSfx, elStSfxVal, (v) => Math.round(v * 100) + '%');
  bindRange(elStMusic, elStMusicVal, (v) => Math.round(v * 100) + '%');
  bindRange(elStVoice, elStVoiceVal, (v) => Math.round(v * 100) + '%');
  bindRange(elStSens, elStSensVal, (v) => (v * 1000).toFixed(1));
  function openSettings() {
    syncSettingsUI();
    if (elSettingsModal) elSettingsModal.classList.remove('hide');
  }
  function closeSettings() {
    if (elSettingsModal) elSettingsModal.classList.add('hide');
  }
  if (elSettingsBtn) elSettingsBtn.addEventListener('click', () => { audio.play('click', { volume: 0.6 }); openSettings(); });
  if (elSettingsBack) elSettingsBack.addEventListener('click', () => { audio.play('click', { volume: 0.6 }); closeSettings(); });
  if (elSettingsApply) elSettingsApply.addEventListener('click', () => { readSettingsUI(); applySettings(); saveSettings(); audio.play('click', { volume: 0.7 }); closeSettings(); });
  applySettings();

  // Ambient open-world traffic (visual life, low-cost)
  const tCount = settings.quality === 'low' ? 4 : settings.quality === 'med' ? 7 : 10;
  traffic = new AmbientTraffic(engine.scene, city, { count: tCount });
  traffic.build();

  const apexApi = { engine, player, city, assets, enemies, weapons, car, missions, input, pickups, combatHud, fx, minimap, props, traffic, settings, applySettings, audio, ads, touch, progression, debriefContinue, isUiPaused: () => uiPaused, getLastDebrief: () => lastDebrief, step: (dt = 1 / 60, render = true) => { loop(dt); if (render) engine.renderOnce(); } };
  const dbg = new URLSearchParams(location.search).get('debug');
  if (GAME.debugHook || dbg === '1') window.__apex = apexApi;

  engine.resize();
  engine.renderOnce();

  let playerDead = false;
  let uiPaused = false;        // debrief overlay open → simulation paused
  let lastDebrief = null;
  // Phase 6: auto-quality guard (only when user hasn't manually saved settings)
  let _fpsLowSamples = 0;
  let _fpsSampleT = 0;
  let _autoQualityDone = false;

  // HUD update
  function updateHUD() {
    elFps.textContent = engine.fps + ' FPS';
    // ---- progression XP chip ----
    if (elLvlVal) elLvlVal.textContent = String(progression.data.level);
    if (elXpFill) elXpFill.style.width = Math.min(100, (progression.data.xp / progression.xpNeeded()) * 100) + '%';
    if (elXpVal) elXpVal.textContent = `${progression.data.xp} / ${progression.xpNeeded()}`;
    const driving = car.driving;
    const spd = driving ? Math.abs(car.speed) : player.speed;
    const maxSpd = driving ? car.maxSpeed * 1.4 : 9.4;
    elSpeedFill.style.width = Math.min(100, (spd / maxSpd) * 100) + '%';
    elSpeedVal.textContent = spd.toFixed(1);
    elMode.textContent = car.wrecked ? 'WRECKED' : (driving ? 'DRIVING' : player.mode);
    elPos.textContent = `${player.position.x.toFixed(0)}, ${player.position.z.toFixed(0)}`;
    // ---- vehicle integrity (Phase 4) ----
    const chp = Math.max(0, car.health / car.maxHealth) * 100;
    if (elCarFill) {
      elCarFill.style.width = chp + '%';
      elCarFill.classList.toggle('mid', chp <= 65 && chp > 35);
      elCarFill.classList.toggle('low', chp <= 35);
    }
    if (elCarVal) {
      elCarVal.textContent = car.wrecked ? 'WRECKED' : String(Math.ceil(chp));
      elCarVal.classList.toggle('low', chp <= 35);
    }
    if (elCarStat) elCarStat.classList.toggle('wrecked', car.wrecked);

    // ---- combat HUD ----
    const hp = (player.health / player.maxHealth) * 100;
    if (elHpFill) {
      elHpFill.style.width = hp + '%';
      elHpFill.classList.toggle('low', hp <= 30);
      elHpFill.classList.toggle('crit', hp <= 12);
    }
    if (elHpVal) elHpVal.textContent = String(Math.ceil(player.health)).padStart(3, '0');
    if (elArmorFill) elArmorFill.style.width = Math.min(100, (player.armor / player.armorMax) * 100) + '%';
    if (elArmorVal) elArmorVal.textContent = String(Math.ceil(player.armor));
    if (elWaveLeftNum) elWaveLeftNum.textContent = String(enemies.alive);
    if (elWaveLeft) elWaveLeft.textContent = 'KILLS  ' + enemies.kills;
    // damage vignette + low hp warning
    if (elVignette) {
      if (player.hurtT > 0) {
        elVignette.style.opacity = Math.min(0.65, player.hurtT * 1.4).toFixed(3);
      } else if (!player.dead && player.health > 0 && player.health <= 28) {
        const pulse = 0.10 + (Math.sin(performance.now() * 0.008) * 0.5 + 0.5) * 0.18;
        elVignette.style.opacity = pulse.toFixed(3);
      } else {
        elVignette.style.opacity = '0';
      }
    }

    // ---- mission HUD ----
    if (missions.active) {
      if (elMissionCode) {
        const cyc = missions.cycle > 0 ? ` · C${missions.cycle + 1}` : '';
        elMissionCode.textContent = missions.active.code + cyc;
      }
      if (elMissionTitle) elMissionTitle.textContent = missions.active.title;
      if (elMissionIco) elMissionIco.src = missionIconFor(missions.active.type);
      if (elMissionObj) elMissionObj.textContent = missions.objectiveText;
      if (elMissionScore) elMissionScore.textContent = `${missions.score} PTS`;
      if (elMissionFill) elMissionFill.style.width = Math.round(missions.progress * 100) + '%';
      if (elMissionTimer) {
        if (missions.timeLimit > 0) {
          elMissionTimer.classList.remove('hide');
          const sec = Math.max(0, Math.ceil(missions.timer));
          const mm = String(Math.floor(sec / 60)).padStart(2, '0');
          const ss = String(sec % 60).padStart(2, '0');
          elMissionTimer.textContent = `${mm}:${ss}`;
          elMissionTimer.classList.toggle('urgent', sec <= 15);
        } else {
          elMissionTimer.classList.add('hide');
        }
      }
    }
  }

  const loop = (dt) => {
    if (uiPaused) { updateHUD(); return; }   // debrief rank screen open
    input.update(dt);
    car.update(dt, input);
    weapons.vehicleMode = car.driving;
    player.update(dt, input, engine.camera);
    weapons.update(dt, input);
    enemies.update(dt);
    pickups.update(dt, player);
    props.update(dt);
    traffic.update(dt);
    missions.update(dt);
    city.update(dt);
    fx.update(dt, engine.camera);
    combatHud.update(dt, engine.camera);
    // minimap: heading-up (camera ke ground-forward se yaw — PC + touch + car sab par sahi)
    const ce = engine.camera.matrixWorld.elements;
    minimap.update(dt, {
      city, player, car, enemies, pickups, missions, props, traffic,
      yaw: Math.atan2(ce[8], ce[10]),
    });
    // Phase 6: auto-downgrade if sustained low FPS (real gameplay only)
    if (engine.running && !settingsUserSaved && !_autoQualityDone && engine.fps > 0) {
      _fpsSampleT += dt;
      if (_fpsSampleT >= 2.0) {
        _fpsSampleT = 0;
        if (engine.fps < 28) _fpsLowSamples++; else _fpsLowSamples = 0;
        if (_fpsLowSamples >= 3 && settings.quality !== 'low') {
          settings.quality = 'low';
          applySettings();
          syncSettingsUI();
          _autoQualityDone = true;
          combatHud.pickupToast('AUTO QUALITY: LOW (PERF)');
          console.info('[NEON RAID] Auto quality switched to LOW for performance.');
        }
      }
    }

    updateHUD();
  };

  // ---- progression / debrief (mission rank screen) ----
  function fmtTime(sec) {
    const t = Math.max(0, Math.round(sec || 0));
    return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`;
  }

  function showDebrief(res) {
    if (!res || !res.def) return;
    const rec = progression.recordMission({ def: res.def, index: missions.index, cycle: missions.cycle, stats: res.stats, ok: !!res.ok });
    lastDebrief = res;
    lastDebrief.rec = rec;
    const st = res.stats;
    elDebrief.classList.remove('hide', 'complete', 'fail');
    elDebrief.classList.add(res.ok ? 'complete' : 'fail');
    if (elDbIcon) elDbIcon.src = missionIconFor(res.def.type);
    if (elDbKicker) elDbKicker.textContent = res.ok ? 'MISSION COMPLETE' : 'MISSION FAILED';
    if (elDbTitle) elDbTitle.textContent = `${res.def.code} · ${res.def.title}`;
    if (elDbSub) elDbSub.textContent = res.ok
      ? `${GAME.fullTitle} · ${st.cycle > 0 ? 'CYCLE ' + (st.cycle + 1) : 'CAMPAIGN'}`
      : (res.reason || 'MISSION FAILED');
    if (elDbRank) {
      elDbRank.textContent = rec.rank === '-' ? '✕' : rec.rank;
      elDbRank.setAttribute('data-rank', rec.rank);
    }
    if (elDbScore) elDbScore.textContent = (st.score || 0).toLocaleString() + ' PTS';
    if (elDbKills) elDbKills.textContent = String(st.kills);
    if (elDbAcc) elDbAcc.textContent = Math.round((st.accuracy || 0) * 100) + '%';
    if (elDbHs) elDbHs.textContent = String(st.headshots);
    if (elDbTime) elDbTime.textContent = fmtTime(st.timeUsed);
    if (elDbXp) elDbXp.textContent = '+' + rec.xp + ' XP';
    if (elDbLvl) elDbLvl.textContent = String(progression.data.level);
    if (elDbXpText) elDbXpText.textContent = `${progression.data.xp} / ${progression.xpNeeded()} XP`;
    if (elDbXpFill) elDbXpFill.style.width = Math.min(100, (progression.data.xp / progression.xpNeeded()) * 100) + '%';
    if (elDbLevelUp) elDbLevelUp.classList.toggle('hide', !rec.xpGain.leveledUp);
    if (elDbBtn) {
      if (res.ok) {
        let ni = missions.index + 1; if (ni >= MISSIONS.length) ni = 0;
        elDbBtn.textContent = `NEXT OP · ${MISSIONS[ni].code}`;
      } else {
        elDbBtn.textContent = `RETRY ${res.def.code}`;
      }
    }
    // audio: mission jingle + radio voice line (music duck hoke jingle ke baad wapas)
    audio.duckMusic(true);
    if (res.ok) {
      audio.jingle('jingleWin', 0.8);
      audio.voice(Math.random() < 0.5 ? 'voiceWin' : 'voiceWin2', 0.95);
      if (rec.xpGain.leveledUp) setTimeout(() => audio.voice('voiceLevel', 0.9), 1500);
    } else {
      audio.jingle('jingleFail', 0.8);
      const failKey = res.reason === 'TIME EXPIRED' ? 'voiceTimeUp' : (Math.random() < 0.5 ? 'voiceFail' : 'voiceFail2');
      audio.voice(failKey, 0.95);
    }
    // pause simulation + free cursor
    uiPaused = true;
    if (touch.active) { touch.setPaused(true); input.locked = false; }
    if (elPauseHint) elPauseHint.classList.add('hide');
    elPause.classList.add('hide');
    if (document.pointerLockElement) document.exitPointerLock();
    document.body.classList.add('overlay-on');
    updateHUD();
  }

  function debriefContinue() {
    if (!uiPaused || !lastDebrief) return;
    const res = lastDebrief;
    lastDebrief = null;
    audio.play('click', { volume: 0.7 });
    audio.duckMusic(false);
    elDebrief.classList.add('hide');
    document.body.classList.remove('overlay-on');
    uiPaused = false;
    if (!res.ok) {
      player.respawn(PLAYER.spawn.x, PLAYER.spawn.z);
      weapons.refillAmmo?.();
      combatHud.clear();
      missions.restartStage();
    } else {
      missions.next();
    }
    renderSaveInfo();
    updateHUD();
    // control wapas lo (touch: seedha; PC: pointer lock, fail hone par pause hint)
    if (touch.active) {
      input.setTouchMode(true);
    } else {
      input.requestLock();
      clearTimeout(resumeHintTimer);
      resumeHintTimer = setTimeout(() => {
        if (started && !playerDead && !uiPaused && !input.locked && elDebrief.classList.contains('hide') && elPauseHint) {
          elPauseHint.classList.remove('hide');
          show(elPause);
          document.body.classList.add('overlay-on');
        }
      }, 650);
    }
  }

  // ---- player death / redeploy ----
  function redeploy() {
    player.respawn(0, 40);
    weapons.refillAmmo?.();
    missions.restartStage();
    combatHud.clear();
    playerDead = false;
    elDead.classList.add('hide');
    document.body.classList.remove('overlay-on');
    audio.duckMusic(false);
    input.requestLock();
  }

  player.onDeath = () => {
    playerDead = true;
    input.locked = false;
    touch.setPaused(true);
    audio.duckMusic(true);
    audio.jingle('jingleFail', 0.7);
    audio.voice('voiceDead', 0.95);
    if (document.pointerLockElement) document.exitPointerLock();
    setTimeout(() => {
      if (playerDead) {
        show(elDead);
        document.body.classList.add('overlay-on');
        if (ADS.onGameOver) ads.showMidgameAd('game-over');
      }
    }, 1400);
  };

  $('redeploy-btn').addEventListener('click', () => {
    audio.play('click', { volume: 0.6 });
    if (elDmgDirs) elDmgDirs.innerHTML = '';
    redeploy();
  });
  $('debrief-btn').addEventListener('click', () => debriefContinue());

  // ---- pointer-lock driven pause ----
  input.onLockChange((locked) => {
    if (!started || playerDead || input.touchMode || uiPaused) return;
    if (locked) { elPause.classList.add('hide'); document.body.classList.remove('overlay-on'); audio.duckMusic(false); }
    else { show(elPause); document.body.classList.add('overlay-on'); audio.duckMusic(true); }
  });

  // ---- start button ----
  $('play-btn').addEventListener('click', async () => {
    audio.play('click', { volume: 0.6 });
    elStart.classList.add('hide');
    await audio.init(AUDIO_FILES);
    audio.resume();
    audio.setVolumes({ sfx: AUDIO.sfx, music: AUDIO.music, voice: AUDIO.voice });
    audio.musicBpm = AUDIO.musicBpm || 96;
    audio.startAmbient('ambient', 0.14);
    if (AUDIO.enabled) audio.startMusic();       // original procedural synthwave loop

    show(elHud);
    elHud.classList.remove('fade-in');
    started = true;
    missions.start(progression.data.missionIndex, progression.data.cycle);
    if (touch.enabled) {
      touch.activate();
      input.setTouchMode(true);
    } else {
      input.requestLock();
    }
    engine.start(loop);
  });

  // ---- resume button ----
  const elPauseHint = $('pause-hint');
  let resumeHintTimer = 0;
  $('resume-btn').addEventListener('click', () => {
    audio.play('click', { volume: 0.6 });
    if (elPauseHint) elPauseHint.classList.add('hide');
    if (touch.active) {
      elPause.classList.add('hide');
      document.body.classList.remove('overlay-on');
      input.locked = true;
      audio.duckMusic(false);
      return;
    }
    input.requestLock();
    // Esc ke turant baad Chrome kuch der (≈1s) pointer lock reject karta hai.
    // Us case me user ko saaf hint dikhao taaki pause screen "atka hua" na lage.
    clearTimeout(resumeHintTimer);
    resumeHintTimer = setTimeout(() => {
      if (started && !playerDead && !input.locked && !elPause.classList.contains('hide') && elPauseHint) {
        elPauseHint.classList.remove('hide');
      }
    }, 800);
  });

  // Debrief rank screen par Enter / Space = continue
  window.addEventListener('keydown', (e) => {
    if ((e.code === 'Enter' || e.code === 'Space') && uiPaused && elDebrief && !elDebrief.classList.contains('hide')) {
      e.preventDefault();
      debriefContinue();
    }
  });

  // Pause overlay par Enter = RESUME
  window.addEventListener('keydown', (e) => {
    if (e.code === 'Enter' && started && !playerDead && !input.locked && !elPause.classList.contains('hide')) {
      e.preventDefault();
      $('resume-btn').click();
    }
  });

  // loader -> start screen
  elLoadFill.style.width = '100%';
  setTimeout(() => setOverlay('start'), 350);
}

window.addEventListener('error', (e) => {
  if (elLoadStatus) elLoadStatus.textContent = 'Error: ' + (e.message || 'unknown');
});

boot().catch((err) => {
  console.error(err);
  if (elLoadStatus) elLoadStatus.textContent = 'Boot failed: ' + err.message;
});
