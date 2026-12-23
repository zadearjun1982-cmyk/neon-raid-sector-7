/**
 * ============================================================================
 *  NEON RAID · SECTOR 7  —  GAME CONFIG (single source of truth / reskin file)
 * ============================================================================
 *  Saare gameplay numbers, naam, weapons, enemies, missions, pickups, vehicle
 *  aur ads/touch settings YAHI hain. Buyer / reskin ke liye sirf ye file
 *  badalni hoti hai — baaki code chhune ki zaroorat nahi.
 *
 *  Commercial rules (see PROGRESS.md):
 *   - 100% copyright-free assets (Kenney CC0, three.js MIT) — koi third-party
 *     game ka naam / logo / asset use nahi.
 *   - Original display name yahan se control hota hai (trade-mark safe).
 *   - Ads hooks (ads_manager.js) + mobile/PC touch config bhi yahan.
 * ============================================================================
 */

/* ------------------------------------------------------------------ GAME */
export const GAME = {
  /** Display title (HUD brand / start & loader headings). */
  titleLead: 'NEON',            // first word (cyan/white gradient)
  titleAccent: 'RAID',          // second word (pink gradient)
  fullTitle: 'NEON RAID',
  subtitle: 'SECTOR 7',
  tagline: 'Open-World Tactical Sandbox · Sector 7',
  description:
    'Neon shehar me utro, galiyon me ghoomo, chhaton aur galiyon se cover lo. ' +
    '6 weapons, frag grenades, 5 tarah ke enemies — poora 3D urban battlefield tumhara hai.',
  version: '1.0.0',
  /** localStorage key prefix (save/reskin safe). */
  saveKey: 'neonraid.v1',
  /** Expose window.__apex debug handle (tests/dev). Release build me false kar do. */
  debugHook: true,
};

/* ---------------------------------------------------------------- PLAYER */
export const PLAYER = {
  maxHealth: 100,
  armorMax: 100,
  armorAbsorb: 0.65,            // armor damage ka itna hissa absorb karta hai
  regenPerSec: 9,
  regenDelay: 6,
  radius: 0.45,
  height: 1.85,
  walkSpeed: 5.6,
  sprintSpeed: 9.4,
  crouchSpeed: 2.9,
  adsSpeed: 3.4,
  jumpSpeed: 9.6,
  gravity: 26,
  hudLowPct: 30,                // health bar orange below this %
  hudCritPct: 12,               // health bar red pulse below this %
  spawn: { x: 0, z: 40 },
};

/* --------------------------------------------------------------- SCORING */
export const SCORING = {
  currency: 'PTS',
  headshotBonus: 50,            // extra points on a headshot kill
  /* Per-enemy points are in ENEMIES.types[type].score, mission rewards in MISSIONS[].reward */
};

/* --------------------------------------------------------------- ARSENAL */
/**
 * Har weapon: fireMode 'auto' | 'semi', rpm, damage (per pellet), headMul,
 * magSize, reserve, reloadTime, range, spread*, recoil*, adsFov/hipFov,
 * pellets, explosive + splash (AoE), sfx { key, rate, vol }.
 */
export const ARSENAL = {
  order: ['pistol', 'rifle', 'smg', 'shotgun', 'sniper', 'rocket'],
  defaultWeapon: 'rifle',
  /** Enemy hit point is a headshot if above target.y + height * frac. */
  headshotHeightFrac: 0.76,

  weapons: {
    pistol: {
      id: 'pistol', slot: 1, name: 'VP-9 SIDEARM', short: 'PISTOL',
      fireMode: 'semi', rpm: 340, damage: 32, headMul: 1.9,
      magSize: 12, reserve: 96, reloadTime: 1.1, range: 160,
      spreadHip: 0.018, spreadAds: 0.0035, spreadMove: 0.012, spreadBloom: 0.012, spreadMax: 0.06,
      recoilPitch: 0.015, recoilYaw: 0.006, adsFov: 54, hipFov: 62, pellets: 1,
      sfx: { key: 'gun', rate: 1.35, vol: 0.42 },
    },
    rifle: {
      id: 'rifle', slot: 2, name: 'NR-15 CARBINE', short: 'RIFLE',
      fireMode: 'auto', rpm: 640, damage: 24, headMul: 1.7,
      magSize: 30, reserve: 210, reloadTime: 1.9, range: 320,
      spreadHip: 0.026, spreadAds: 0.0035, spreadMove: 0.018, spreadBloom: 0.0075, spreadMax: 0.09,
      recoilPitch: 0.013, recoilYaw: 0.006, adsFov: 50, hipFov: 62, pellets: 1,
      sfx: { key: 'gun', rate: 1.0, vol: 0.5 },
    },
    smg: {
      id: 'smg', slot: 3, name: 'WASP-9 SMG', short: 'SMG',
      fireMode: 'auto', rpm: 900, damage: 14, headMul: 1.5,
      magSize: 36, reserve: 252, reloadTime: 1.55, range: 170,
      spreadHip: 0.034, spreadAds: 0.012, spreadMove: 0.014, spreadBloom: 0.005, spreadMax: 0.11,
      recoilPitch: 0.009, recoilYaw: 0.007, adsFov: 57, hipFov: 64, pellets: 1,
      sfx: { key: 'gun2', rate: 1.22, vol: 0.36 },
    },
    shotgun: {
      id: 'shotgun', slot: 4, name: 'BREACHER 12G', short: 'SHOTGUN',
      fireMode: 'semi', rpm: 82, damage: 11, headMul: 1.35,
      magSize: 6, reserve: 42, reloadTime: 2.3, range: 55,
      spreadHip: 0.072, spreadAds: 0.056, spreadMove: 0.01, spreadBloom: 0.02, spreadMax: 0.12,
      recoilPitch: 0.05, recoilYaw: 0.018, adsFov: 58, hipFov: 62, pellets: 9,
      sfx: { key: 'egun', rate: 0.72, vol: 0.6 },
    },
    sniper: {
      id: 'sniper', slot: 5, name: 'LONGSHOT .50', short: 'SNIPER',
      fireMode: 'semi', rpm: 46, damage: 150, headMul: 2.2,
      magSize: 5, reserve: 25, reloadTime: 2.5, range: 500,
      spreadHip: 0.06, spreadAds: 0.0008, spreadMove: 0.04, spreadBloom: 0.02, spreadMax: 0.1,
      recoilPitch: 0.055, recoilYaw: 0.02, adsFov: 22, hipFov: 62, pellets: 1,
      sfx: { key: 'gun', rate: 0.6, vol: 0.72 },
    },
    rocket: {
      id: 'rocket', slot: 6, name: 'HAVOC-7 LAUNCHER', short: 'ROCKET',
      fireMode: 'semi', rpm: 40, damage: 220, headMul: 1, explosive: true, splash: 7.5,
      magSize: 1, reserve: 8, reloadTime: 2.7, range: 300,
      spreadHip: 0.012, spreadAds: 0.003, spreadMove: 0.012, spreadBloom: 0.01, spreadMax: 0.05,
      recoilPitch: 0.05, recoilYaw: 0.02, adsFov: 50, hipFov: 62, pellets: 1,
      sfx: { key: 'carHit', rate: 0.62, vol: 0.62 },
    },
  },

  /** Frag grenade (G) — physics + fuse + radius splash damage. */
  grenade: {
    count: 3,               // starting grenades
    max: 5,                 // max carry
    cooldown: 0.85,         // seconds between throws
    fuse: 1.65,             // seconds before boom
    radius: 6.5,            // splash radius (m)
    damage: 150,            // max splash damage at centre
    throwSpeed: 17,
    throwLift: 3.3,
    gravity: 22,
    bounce: 0.36,
    friction: 0.58,
    refillOnMission: 3,
    pickupAdd: 1,
  },
};

/* --------------------------------------------------------------- ENEMIES */
/**
 * Enemy archetypes. `skins` GLB keys, `tint` emissive (hex), optional
 * `armor` (<1 = damage multiplier), `melee`, `sniper`, `shotgun`, `flying`.
 */
export const ENEMIES = {
  skins: [
    'characters/character-medium',
    'characters/character-large',
    'characters/character-small',
    'characters/character-feminine',
  ],
  weights: [['grunt', 44], ['rusher', 24], ['sniper', 13], ['heavy', 10], ['drone', 9]],
  types: {
    grunt: {
      label: 'GRUNT', hp: 100, speed: [4.4, 5.8], height: 1.75, radius: 0.45, score: 100,
      skins: null, tint: 0, dmg: [6, 10], hitChance: null, fireDelay: [0.9, 1.7],
    },
    rusher: {
      label: 'RUSHER', hp: 62, speed: [8.2, 9.4], height: 1.62, radius: 0.4, score: 120,
      skins: ['characters/character-small', 'characters/character-feminine'], tint: 0xff7a1a,
      melee: true, meleeDmg: [9, 14], fireDelay: [0.55, 0.85],
    },
    sniper: {
      label: 'SNIPER', hp: 70, speed: [3.0, 3.6], height: 1.8, radius: 0.42, score: 150,
      skins: ['characters/character-medium', 'characters/character-feminine'], tint: 0x8a6bff,
      sniper: true, dmg: [22, 28], hitChance: 0.72, charge: 1.15, fireDelay: [1.5, 2.2],
    },
    heavy: {
      label: 'HEAVY', hp: 260, speed: [2.6, 3.1], height: 2.1, radius: 0.62, score: 250,
      skins: ['characters/character-large'], tint: 0xffc23a, armor: 0.68,
      shotgun: true, pellets: 3, dmg: [5, 8], hitChance: 0.36, fireDelay: [1.3, 2.0],
    },
    drone: {
      label: 'DRONE', hp: 55, speed: [6.0, 7.5], height: 0.9, radius: 0.5, score: 130,
      flying: true, hoverHeight: 5.4, dmg: [5, 9], hitChance: 0.42, fireDelay: [1.0, 1.6], tint: 0,
    },
  },
  boss: {
    baseType: 'grunt', label: 'BOSS', score: 1000, maxHealth: 900, speed: 4.0,
    height: 3.3, radius: 0.85, armor: 0.85, scale: 1.85,
    dmg: [10, 15], hitChance: 0.68, fireDelay: [0.7, 1.2],
  },
  detectRange: 64,
  sniperDetectRange: 52,
  attackRange: 26,
  sniperMinRange: 6,
  sniperMaxRange: 52,
};

/* --------------------------------------------------------------- PICKUPS */
export const PICKUPS = {
  colors: { health: 0x39ff9e, armor: 0x3d8bff, ammo: 0xffd23f, grenade: 0xff8a3d },
  labels: {
    health: 'MEDKIT  +35 HP',
    armor: 'ARMOR  +50',
    ammo: 'AMMO RESUPPLY',
    grenade: 'FRAG GRENADE  +1',
  },
  healAmount: 35,
  armorAmount: 50,
  lifetime: 50,           // seconds before despawn
  magnetRadius: 3.6,
  collectRadius: 1.5,
  bossDrops: ['health', 'armor', 'ammo', 'ammo', 'grenade'],
  heavyDrops: ['ammo'],             // + armor/health roll
  heavyBonusArmorChance: 0.6,
  dropChance: { default: 0.52, sniper: 0.62 },
  dropMix: [['health', 0.36], ['ammo', 0.40], ['armor', 0.14], ['grenade', 0.10]],
};

/* -------------------------------------------------------------- MISSIONS */
export const MISSIONS = [
  {
    code: 'OP-01', title: 'FIRST BLOOD', type: 'eliminate',
    desc: 'Hostile patrol squad ko safaya karo',
    goal: 6, spawn: 6, time: 0, reward: 500,
    spawnTypes: ['grunt', 'rusher', 'grunt', 'sniper', 'grunt', 'rusher'],
  },
  {
    code: 'OP-02', title: 'HOT WHEELS', type: 'reach',
    desc: 'Sports car pakdo aur drop-zone tak pahuncho',
    requireCar: true, spawn: 5, time: 95, reward: 800,
    spawnTypes: ['grunt', 'drone', 'grunt', 'rusher', 'sniper'],
  },
  {
    code: 'OP-03', title: 'HOLD THE LINE', type: 'survive',
    desc: 'Reinforcements aa rahi hain — tak survive karo',
    spawn: 7, time: 45, reward: 900,
    spawnTypes: ['rusher', 'grunt', 'grunt', 'sniper', 'heavy', 'rusher', 'grunt'],
  },
  {
    code: 'OP-04', title: 'BIG GAME', type: 'boss',
    desc: 'Boss heavy-unit ko girao',
    spawn: 4, time: 0, reward: 2000,
    spawnTypes: ['grunt', 'sniper', 'rusher', 'drone'],
  },
  {
    code: 'OP-05', title: 'LOCKDOWN', type: 'eliminate',
    desc: 'Elite squad ko khatam karo',
    goal: 10, spawn: 10, time: 130, reward: 1500,
    spawnTypes: ['grunt', 'grunt', 'rusher', 'sniper', 'grunt', 'drone', 'rusher', 'sniper', 'grunt', 'grunt'],
  },
  {
    code: 'OP-06', title: 'CONVOY HUNT', type: 'eliminate',
    desc: 'Armored convoy escorts ko raasta se hatao',
    goal: 8, spawn: 8, time: 115, reward: 1200,
    spawnTypes: ['heavy', 'grunt', 'drone', 'rusher', 'grunt', 'heavy', 'sniper', 'grunt'],
  },
  {
    code: 'OP-07', title: 'DEAD AIR', type: 'survive',
    desc: 'Sniper aur drone swarm ke beech zinda raho',
    spawn: 8, time: 55, reward: 1300,
    spawnTypes: ['sniper', 'drone', 'grunt', 'sniper', 'rusher', 'drone', 'grunt', 'sniper'],
  },
  {
    code: 'OP-08', title: 'NIGHT RUN', type: 'reach',
    desc: 'Rusher pack se bachte hue car se extraction point pahuncho',
    requireCar: true, spawn: 7, time: 85, reward: 1400,
    spawnTypes: ['rusher', 'rusher', 'sniper', 'grunt', 'drone', 'rusher', 'heavy'],
  },
  {
    code: 'OP-09', title: 'IRON CURTAIN', type: 'eliminate',
    desc: 'Heavy armor column ko tabah karo',
    goal: 12, spawn: 10, time: 160, reward: 1800,
    spawnTypes: ['heavy', 'rusher', 'sniper', 'heavy', 'grunt', 'drone', 'rusher', 'grunt', 'sniper', 'heavy'],
  },
  {
    code: 'OP-10', title: 'EXTRACTION', type: 'reach',
    desc: 'Drop-zone par car ke saath nikal jao',
    requireCar: true, spawn: 8, time: 100, reward: 1500,
    spawnTypes: ['grunt', 'sniper', 'rusher', 'drone', 'heavy', 'grunt', 'sniper', 'rusher'],
  },
  {
    code: 'OP-11', title: 'LAST STAND', type: 'survive',
    desc: 'Poora sector tumhare peeche hai — bacha raho',
    spawn: 9, time: 60, reward: 1700,
    spawnTypes: ['grunt', 'rusher', 'sniper', 'drone', 'heavy', 'rusher', 'grunt', 'sniper', 'drone'],
  },
  {
    code: 'OP-12', title: 'WARLORD', type: 'boss',
    desc: 'Sector 7 ke warlord aur uske guards ko khatam karo',
    spawn: 5, time: 0, reward: 3000,
    spawnTypes: ['heavy', 'sniper', 'rusher', 'drone', 'grunt'],
  },
];

/* ----------------------------------------------------------- PROGRESSION */
/**
 * Campaign progression, XP/level, mission rank, save settings.
 *  - rank points = accuracy(0-3) + headshot rate(0-3) + speed(0-2) => 0..8
 *  - rank: S >= sMin, A >= aMin, B >= bMin, warna C
 *  - level-up: xpNeeded(level) = baseXp + (level-1)*stepXp
 */
export const PROGRESSION = {
  xpPerKill: 10,
  xpPerHeadshotKill: 8,
  xpMissionBase: 60,
  rewardXpRate: 0.08,                       // mission reward ka 8% XP
  rankXp: { S: 150, A: 90, B: 40, C: 0 },
  level: { baseXp: 200, stepXp: 120, maxLevel: 60 },
  rank: {
    accLow: 0.22, accMid: 0.42, accHigh: 0.62,
    hsLow: 0.08, hsMid: 0.20, hsHigh: 0.35,
    timeFast: 0.5, timeMid: 0.75,
    sMin: 6, aMin: 4, bMin: 2,
  },
};

/* --------------------------------------------------------------- VEHICLE */
export const VEHICLE = {
  startX: 0, startZ: 30, heading: Math.PI,
  maxSpeed: 34,
  enginePower: 15,
  brakePower: 30,
  reverseMax: 9,
  drag: 0.5,
  steerMax: 0.55,
  steerRate: 7,
  turnRate: 2.5,
  grip: 6.5,
  gripDrift: 1.5,
  radius: 1.15,
  boostMul: 1.4,
  reversePowerMul: 0.62,
};

/* --------------------------------------------------------- ADS / MONETIZE */
/**
 * Ads hook config (ads_manager.js):
 *  - provider 'auto'  : crazygames.com par CrazyGames SDK, warna 'stub' (koi
 *                       external request nahi; offline safe).
 *  - provider 'stub'  : sirf DOM event 'apex:ad-request' fire hota hai —
 *                       buyer apna AdSense / portal adapter yahin jod sakta hai.
 *  - provider 'none'  : ads hook completely off.
 *  NOTE: koi external link / social button / alag popup window add NAHI karna.
 */
export const ADS = {
  enabled: true,
  provider: 'auto',                                        // 'auto' | 'stub' | 'none'
  sdkUrl: 'https://sdk.crazygames.com/crazygames-sdk-v3.js',
  minIntervalSec: 90,                                      // ads ke beech minimum gap
  startGraceSec: 25,                                       // game start ke baad pehla ad kitni der baad
  onMissionComplete: true,                                 // mission complete par midgame ad hook
  onGameOver: true,                                        // death / game-over par midgame ad hook
};

/* ----------------------------------------------------------- FX / WEATHER */
/**
 * Visual polish layer (world/effects.js, engine.js, minimap):
 *  - rain: LineSegments drops camera ke aas-paas (volume density control)
 *  - decals / casingPool: pooled bullet holes + shell casings
 *  - lightning: occasional flash + thunder (lightningEnabled false = off)
 *  - bloom: UnrealBloomPass tuning (low-end PC par strength kam kar sakte ho)
 *  - minimap: radar size / world range (meters) / every = har N frames redraw
 */
export const FX = {
  rain: true,
  rainCount: 900,
  rainArea: 46,
  rainHeight: 34,
  decals: 56,
  casingPool: 28,
  casingLife: 3.5,
  lightning: true,
  lightningMinSec: 16,
  lightningMaxSec: 38,
  bloom: { strength: 0.85, radius: 0.62, threshold: 0.82 },
  minimap: { size: 176, range: 62, every: 2 },
};

/* ---------------------------------------------------------------- AUDIO */
/**
 * Audio mix (core/audio.js). Background music procedural synthwave loop hai
 * (original, koi asset nahi) — volume 0 karne par band ho jata hai.
 *  - sfx / music / voice: bus volumes (0..1)
 *  - musicBpm: synth loop tempo
 */
export const AUDIO = {
  enabled: true,
  sfx: 0.85,
  music: 0.3,
  voice: 0.85,
  musicBpm: 96,
};

/* ------------------------------------------------- OPEN-WORLD INTERACTIVES */
/**
 * Phase 4 — destructible fuel barrels, collectible intel caches & vehicle combat.
 *  - barrels: road-side red barrels; shoot/explode → chain-reaction blast
 *  - caches: glowing intel crates scattered on roads; walk over → score bonus
 *  - vehicle: health / collision damage / smoke / wreck; ramming enemies kills them
 * Sab values yahan se tune hote hain (reskin-friendly).
 */
export const PROPS = {
  barrels: 16,
  barrelHp: 30,
  barrelBlastRadius: 5.2,
  barrelBlastDamage: 110,
  barrelScore: 25,
  caches: 8,
  cacheRadius: 2.2,
  cacheScore: 60,
  carHealth: 100,
  crashSpeed: 12,          // is speed (m/s) se tez collision par car damage
  crashDamageMul: 1.25,    // damage = (impact - crashSpeed) * mul + 4
  ramSpeed: 4.5,           // is se tez speed par dushman ko kaat deti hai
  ramDamage: 95,           // base ram damage (speed ke saath scale)
  ramRadius: 2.0,
  wreckExplosionRadius: 5.5,
  wreckExplosionDamage: 70,
  wreckPlayerDamage: 18,
};

/* ---------------------------------------------------- SETTINGS / QUALITY */
/**
 * Phase 5 — Menus & Settings (volume sliders, look sensitivity, graphics quality).
 * Target hardware Intel HD 520: Low quality disables bloom & shadows & rain for 60 FPS.
 */
export const SETTINGS = {
  masterVolume: 0.85,
  sfxVolume: 0.85,
  musicVolume: 0.3,
  voiceVolume: 0.85,
  sensitivity: 0.0022,
  quality: 'high',           // 'low' | 'med' | 'high'
  bloom: true,
  shadows: true,
  rainWeather: true,
};

/* ------------------------------------------------------ TOUCH / MOBILE UI */
export const TOUCH = {
  enabled: 'auto',              // 'auto' (pointer: coarse / touch device) | 'on' | 'off'
  lookSensitivity: 2.6,         // touch-drag look multiplier (input.sensitivity ke upar)
  joystickDeadzone: 0.16,
  sprintAt: 0.92,               // joystick push ratio jiske upar auto-sprint
  fireButtonHold: true,
};
