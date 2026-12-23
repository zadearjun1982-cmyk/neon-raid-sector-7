# NEON RAID · SECTOR 7 — Documentation (Buyer / Reskin / Publishing Guide)

Original commercial-ready 3D open-world tactical shooter — **desktop + mobile**, **100% offline**, **portal-ready** (CrazyGames / SellAnyCode).

- Engine: three.js r160 (local, MIT) · Vanilla ES modules, no build step
- Assets: Kenney CC0 (models + audio) · zero copyrighted third-party game content
- Size: ~17.5 MB total (portal limit < 50 MB easily met)

---

## 1. Quick Start (Windows)

1. Double-click **`PLAY_APEX_RAID.bat`** (Python 3 chahiye — `python.org` se install karo, "Add to PATH" tick karo).
2. Browser me `http://127.0.0.1:8080/` khulta hai. Ho sake to Chrome/Edge use karo.
3. **ENTER THE CITY** dabao → khelo.

> `index.html` ko direct double-click se mat kholo (`file://` par ES modules block hote hain). `serve.py` local server dual-stack (IPv4 + IPv6) chalata hai, port 8080.

Manual server: `python serve.py` ya `npm start`.

---

## 2. Controls

### PC
| Action | Key |
|---|---|
| Move | `W A S D` |
| Sprint | `Shift` (hold) |
| Jump | `Space` |
| Crouch | `C` (toggle) |
| Fire | `LMB` (hold) |
| Aim / ADS | `RMB` (toggle) |
| Reload | `R` |
| Weapons | `1`–`6` (Pistol, Rifle, SMG, Shotgun, Sniper, Rocket) |
| Cycle weapon | `Q` / Mouse wheel |
| Frag grenade | `G` |
| Enter / exit car | `E` |
| Pause / Resume | `Esc` (pointer lock release) / `Enter` (Resume) |
| Redeploy (after K.I.A.) | `REDEPLOY` button / click |

### Mobile / Tablet (touch controls auto-detect on coarse pointer)
| Action | Control |
|---|---|
| Move + auto-sprint | Left virtual joystick (full push = sprint) |
| Look / aim | Drag anywhere on screen |
| Fire | Hold **FIRE** button |
| Aim / ADS (toggle) | **AIM** |
| Reload / Grenade / Next weapon | **RELOAD** / **FRAG** / **SWAP** |
| Vehicle enter / exit | **CAR** |
| Jump / Crouch (toggle) | **JUMP** / **CROUCH** |
| Pause | **II** (top of button cluster) → **RESUME** |

Testing on desktop browser: URL me `?touch=1` lagao (force on) ya `?touch=0` (force off).

---

## 3. Gameplay Features

- **Open neon city (Sector 7):** buildings, rooftops, narrow gali, props, cover, road; drivable sports car (W/A/S/D, Space handbrake, Shift boost).
- **6 weapons** (apne stats, model, recoil, spread, sound, fire-mode, ADS zoom):
  Pistol (semi), Rifle (auto), SMG (auto), Shotgun (9 pellets), Sniper (deep zoom + one-shot headshot), Rocket Launcher (AoE splash).
- **Frag grenades (G):** physics bounce + fuse + radius explosion.
- **5 enemy archetypes + Boss:**
  - `grunt` — rifle infantry
  - `rusher` — fast melee
  - `sniper` — laser sight + charging shot
  - `heavy` — armored shotgunner (takes reduced damage)
  - `drone` — flying hover unit
  - `BOSS` — heavy assault elite (large HP/armor, big score)
- **Combat feedback:** headshot multiplier + `HEADSHOT` popup + bonus points, damage numbers, hitmarker, kill feed, enemy health bars, armor absorb (65%), damage vignette, explosion flash, recoil + explosion camera shake, pickup toast.
- **Visual polish (Phase 3):** light rain with wind slant, wet-asphalt reflections, occasional lightning flash + thunder, pooled bullet-hole decals + explosion scorch marks, brass shell casings with bounce physics + tink sound, bloom tuning (`config.FX`).
- **HUD radar / minimap:** heading-up rotating radar (top-right) — city blocks, mission marker (edge-clamped yellow diamond), hostiles by type (boss/drone rings), pickups, your car, player arrow, `N` indicator. Mobile par compact auto-size.
- **Audio (Phase 3):** 3-bus mixer (`sfx` / `music` / `voice`), Kenney CC0 SFX for every weapon, impacts, footsteps, explosions, pickups, shell casing tinks, thunder; radio voice lines (mission start / boss / complete / failed / time over / level-up / game over); mission jingles; **original procedural synthwave background loop** (WebAudio, no asset), auto-ducks during pause/debrief.
- **Pickups (auto-collect with magnet):** Medkit +35 HP, Armor +50, Ammo resupply, Frag +1. Enemy drops on kill; boss drops full set.
- **Campaign & progression:**
  - **12 operations** (OP-01…OP-12): eliminate, reach (car delivery), survive, boss — mixed enemy waves, har mission ka reward & timer; chain ke baad cycle 2+ (difficulty scale).
  - **Debrief / rank screen:** mission complete ya timeout-fail par rank (`S / A / B / C`), stats (score, kills, accuracy, headshots, time, XP earned), `LEVEL UP!`, XP bar, `NEXT OP` / `RETRY` button; keyboard `Enter`/`Space` continue.
  - **XP & Levels:** kills, headshots, mission base, reward % aur rank bonus se XP; level curve `200 + (level-1)*120`, max level 60; HUD me `LV n` + XP bar.
  - **Save (localStorage, offline):** level, xp, total/best score, kills, headshots, ops completed, best rank, current mission + cycle. Reload karne par start screen par summary dikhti hai aur game wahi se continue hota hai. Reset: `localStorage.removeItem('neonraid.v1')` ya `__apex.progression.reset()`.
- **Offline only:** no CDN, no external links, no popup windows, no social buttons.

---

## 4. Reskin = only `js/config.js`

Saari cheezein `js/config.js` me hain — buyer ko baaki code chhune ki zaroorat nahi:

| Export | Kya control karta hai |
|---|---|
| `GAME` | Display title (`titleLead`, `titleAccent`, `fullTitle`, `subtitle`, `tagline`, `description`, `version`, `saveKey`). HTML me `data-brand="lead|accent|subtitle|tagline|desc"` se auto-applied hota hai. |
| `PLAYER` | maxHealth, armorMax, armorAbsorb (0.65), regen, speeds, jump, gravity, HUD thresholds, spawn point. |
| `SCORING` | `headshotBonus` (50), currency label `PTS`. |
| `ARSENAL` | Weapon order, default weapon, headshot height fraction, har weapon ke saare stats (fireMode, rpm, damage, headMul, magSize, reserve, reloadTime, range, spread*, recoil*, adsFov/hipFov, pellets, explosive/splash, sfx). `grenade` ke saare numbers. |
| `ENEMIES` | Skins, spawn weights, har type ke stats (hp, speed, height, radius, score, dmg, hitChance, fireDelay, tint, armor, melee, sniper, shotgun, flight), boss stats, detect/attack ranges. |
| `PICKUPS` | Colors, labels, heal/armor amounts, lifetime, magnet/collect radius, drop tables & chances. |
| `MISSIONS` | Mission chain (12 ops): `code`, `title`, `desc`, `type` (`eliminate|reach|survive|boss`), `goal`, `spawn`, `spawnTypes`, `time`, `reward`, optional `requireCar`. |
| `PROGRESSION` | XP per kill / headshot, mission base XP, reward→XP rate, rank XP bonus (`S/A/B/C`), level curve (`baseXp`, `stepXp`, `maxLevel`), rank thresholds (accuracy, headshot rate, speed, `sMin/aMin/bMin`). |
| `VEHICLE` | Car physics (maxSpeed, accel, brake, grip, drift, steering, boost). |
| `FX` | Weather & polish: `rain`, `rainCount`, `rainArea`, `rainHeight`, `decals`, `casingPool`, `casingLife`, `lightning` + `lightningMinSec/MaxSec`, `bloom {strength,radius,threshold}`, `minimap {size,range,every}`. Rain off → dry asphalt look. |
| `AUDIO` | `enabled`, bus volumes `sfx / music / voice` (0..1), `musicBpm` (procedural synth loop tempo). |
| `SETTINGS` | Defaults for in-game settings: `masterVolume`, `sfxVolume`, `musicVolume`, `voiceVolume`, `sensitivity`, `quality` (`low`/`med`/`high`). Pause → **Settings** modal saves to `localStorage` (`<saveKey>.settings`). |
| `ADS` | Ad hook on/off, provider, SDK URL, min interval, start grace, mission-complete/game-over triggers. |
| `TOUCH` | Touch controls auto/on/off, look sensitivity, joystick deadzone, sprint threshold. |

**Reskin Checklist:**
1. `js/config.js` → `GAME.*` (naam, tagline, desc), `saveKey`.
2. `style.css` → `:root { --cyan / --pink / --violet ... }` colors.
3. `assets/models/**`, `assets/audio/**` replace karo (license update `CREDITS.md` me).
4. `js/main.js` ke `MODELS` / `AUDIO_FILES` manifest update karo agar naye file names hain.
5. Brand check: koi purana naam HTML/CSS/JS me na bache (`grep -ri "neon" .`).
6. `index.html` ke `?v=N` cache-busters badha do (CSS + `main.js`).

> **Trademark safety:** original name "NEON RAID · SECTOR 7" deliberately choose kiya gaya hai (koi popular game/company naam use nahi). Naya naam bhi original rakho.

---

## 5. Project Structure

```
Apex_Raid_3D/
├─ index.html               UI markup: loader, start, HUD, pause, dead, touch controls
├─ style.css                All UI/HUD/touch/responsive styles (CSS vars in :root)
├─ serve.py                 Local dual-stack static server (port 8080, no-cache)
├─ PLAY_APEX_RAID.bat       Windows one-click launcher
├─ package.json             name/scripts
├─ DOCUMENTATION.md         Ye file
├─ PROGRESS.md              Phase log + test evidence + rules
├─ CREDITS.md               Asset license/credits
├─ js/
│  ├─ config.js             ★ ALL tunable data (reskin file)
│  ├─ main.js               Boot, wiring, HUD update, loop, ads/touch integration
│  ├─ core/
│  │  ├─ engine.js          Renderer, bloom composer, lights (+lightning flash), sky, camera
│  │  ├─ assets.js          GLB loader/cache
│  │  ├─ audio.js           Audio manager: sfx/music/voice buses, ducking, procedural synthwave music
│  │  ├─ input.js           Keyboard/mouse + touchMode flags/queues
│  │  └─ ads_manager.js     CrazyGames SDK / stub ad hook
│  ├─ ui/
│  │  ├─ minimap.js         HUD radar (canvas, heading-up, blocks/enemies/marker/car)
│  │  └─ touch_controls.js  Mobile joystick/look/buttons
│  ├─ world/
│  │  ├─ city.js            Procedural city blocks, roads, colliders, bounds, wet ground, update
│  │  └─ effects.js         WorldFX: rain, lightning, bullet decals, scorch marks, shell casings
│  ├─ player/player.js      FPS movement, camera + shake, health/armor, onDeath
│  ├─ weapons/weapons.js    6 weapons, tracers, impacts, grenades, explosions, fx hooks
│  ├─ enemies/enemies.js    Enemy + EnemyManager AI (5 types + boss)
│  ├─ combat/
│  │  ├─ pickups.js         PickupSystem
│  │  └─ combat_hud.js      Damage numbers, killfeed, headshot popup, toast, flash
│  ├─ vehicles/car.js       Drivable sports car
│  ├─ progression/progression.js  XP/level, rank evaluation, localStorage save
│  └─ missions/missions.js  MissionSystem
├─ assets/
│  ├─ models/               Kenney GLB models (city, roads, factory, characters)
│  └─ audio/                Kenney OGG (sfx, ui, music jingles, voice lines)
└─ vendor/three/            three.module.js r160 + jsm addons (MIT)
```

---

## 6. Ads / Portal Integration (CrazyGames & others)

`js/core/ads_manager.js` portal-agnostic hook hai:

- `ADS.provider = 'auto'` (default):
  - `*.crazygames.com` par → **CrazyGames SDK v3** lazily load hota hai (`sdk.crazygames.com/crazygames-sdk-v3.js`), `SDK.init()`, phir `SDK.ad.requestAd('midgame', …)`.
  - Kahin aur (local / apna domain / itch / SellAnyCode demo) → **stub** (zero network requests).
- `ADS.provider = 'stub'`: har ad request par `window` par `CustomEvent('apex:ad-request', { detail: { type: 'midgame' | 'rewarded', placement } })` fire hota hai → buyer apna adapter (AdSense/AdInPlay/portal SDK) yahin jod sakta hai.
- `ADS.provider = 'none'` ya `ADS.enabled = false`: ads completely off.

### Triggers (config.ADS)
| Hook | Kab | Placement |
|---|---|---|
| `showMidgameAd` | Mission complete (banner `complete`) | `'mission-complete'` |
| `showMidgameAd` | Death screen (K.I.A. overlay) | `'game-over'` |
| `showRewardedAd(placement, onReward, onFail)` | Available for future revive/reward features (CrazyGames only; stub → onFail) | e.g. `'revive'` |

**Rules baked in:**
- `startGraceSec: 25` — game start ke pehle 25s tak koi ad nahi.
- `minIntervalSec: 90` — do ads ke beech min 90s gap.
- Koi external link, social share button, popup window, ya autoplay-with-sound ad nahi.
- Ads game loop ko block nahi karte — callback based.

### CrazyGames upload checklist
1. Zip me sirf game folder (index.html root par). ~17.5 MB.
2. `index.html` me viewport meta already hai; mobile controls auto-on.
3. CrazyGames domain par SDK auto-load hoga — koi manual `<script>` add nahi karna.
4. `ADS.minIntervalSec` / `startGraceSec` apne portal policy ke hisaab se `config.js` me tune karo.

---

## 7. Mobile Support Details

- Detection: `TouchControls.shouldEnable()` → `TOUCH.enabled ('auto')` = `(pointer: coarse)`; URL `?touch=1|0` override.
- Touch mode me `input.touchMode = true` → pointer lock ki zaroorat nahi, pause logic overlay-based ho jata hai.
- Touch inputs wahi `Input` state drive karte hain jo keyboard/mouse karta hai (keys, `_lmb`, `_rmb`, queues) — isliye player, weapons, grenade, car sab same code path.
- Responsive CSS: `@media (max-width:820px), (max-height:520px)` + `(max-height:420px)` compact landscape layout; touch mode me desktop key hints & stats hidden, health/wave HUD upar, compact weapon HUD neeche.
- `viewport` meta me `user-scalable=no` + `touch-action:none` on canvas/controls → no accidental zoom/scroll.

---

## 8. Testing / QA Hooks

- `window.__apex` debug handle: `{ engine, player, city, assets, enemies, weapons, car, missions, input, pickups, combatHud, fx, minimap, audio, ads, touch, progression, debriefContinue, isUiPaused(), getLastDebrief(), step(dt, render) }`.
  `step()` deterministic frame advance ke liye (headless Chrome me rAF frozen hone par bhi test possible).
- Release se pehle `config.GAME.debugHook = false` kar do (ya `?debug=1` sirf dev/test ke liye). Default `true` rakha hai taaki automated tests chal sakein.
- Automated tests (developer temp folder, headless Chrome + CDP, deterministic `__apex.step` loops): `apex_phase1.mjs` (combat/arsenal/enemies/boss/pickups/armor), `apex_phase2.mjs` (campaign/progression/rank/debrief/save), `apex_phase3.mjs` (audio decode/buses/jingles/voices, rain, decals, casings, shake, lightning, minimap pixels, mobile layout, zero 4xx + zero external requests), `apex_touch.mjs` (mobile controls/ads branding).
- Manual smoke: `PLAY_APEX_RAID.bat` → ENTER THE CITY → khelo → mission complete → debrief → next op → death → redeploy.

---

## 9. Known Limits / Roadmap

- Phase 1 (done): arsenal, grenades, enemy variety, pickups, hit feedback.
- Phase 2 (done): campaign progression — 12 operations, complete/fail rank screen, score save, XP/levels.
- Phase 3 (done): visual/audio polish — rain + wet ground, lightning, decals, scorch, casings, camera shake, minimap, 3-bus audio, Kenney SFX/jingles/voice, procedural synthwave music.
- Phase 4 (next): vehicles / open-world expansion.
- Phase 5 (done): menus/settings (master/SFX/music/voice, sensitivity, quality low/med/high, saved to localStorage).
- Phase 6 (next): performance & auto-quality (Intel HD 520 target: 60 fps low, adaptive) + final portal QA.

Performance note: target hardware Intel HD 520 (8 GB RAM laptop) — bloom composer currently used; quality presets Phase 6 me.
