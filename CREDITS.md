# NEON RAID · SECTOR 7 — Asset Credits & License

Ye game **100% copyright-free / commercial-safe** assets par bana hai.
Koi bhi asset kisi aur game (Free Fire, PUBG, Apex Legends, CS, etc.) se nahi liya gaya hai.
Koi third-party game ka naam, logo ya trademark UI me use nahi hota.

## 3D Models (`assets/models/**`)

| Source | Pack | License |
|---|---|---|
| [Kenney.nl](https://kenney.nl) | City Kit (buildings A–T, water tower, tanks, chimneys, containers) | CC0 1.0 (Public Domain) |
| Kenney.nl | City Kit — Roads (barriers, cones, signs, lights, dumpster) | CC0 1.0 |
| Kenney.nl | City Kit — Industrial / Factory (boxes, hopper, machine, warning) | CC0 1.0 |
| Kenney.nl | Animated Characters (character-medium, -large, -small, -feminine + anim_idle/walk/run/jump/crouch/death/shoot) | CC0 1.0 |

CC0 ka matlab: commercial use, modification, redistribution allowed — attribution optional (phir bhi credit diya gaya hai).

## Audio (`assets/audio/**`)

| Source | Pack | License | Use |
|---|---|---|---|
| Kenney.nl | Sci-Fi Sounds (`assets/audio/sfx/scifi/`) | CC0 1.0 | weapon fire, explosions, engine, ambient, thunder, car door/hit |
| Kenney.nl | Impact Sounds (`assets/audio/sfx/impact/`) | CC0 1.0 | footsteps, bullet impacts, hurt, shell-casing tink |
| Kenney.nl | Interface Sounds / UI Audio (`assets/audio/ui/`) | CC0 1.0 | click, reload, empty, pickup confirmation |
| Kenney.nl | Music Jingles (`assets/audio/music/8-Bit jingles`, `Steel jingles`) | CC0 1.0 | `jingleWin` (mission complete), `jingleFail` (mission failed / K.I.A.) |
| Kenney.nl | Voiceover Pack (Male) (`assets/audio/voice/Male/`) | CC0 1.0 | radio announcer: mission start, boss warning, complete, failed, time over, level up, game over |

**Original / procedural audio (no asset file):** background music ek **procedural synthwave loop** hai jo `js/core/audio.js` me WebAudio oscillators se live generate hota hai (bass, pad, kick, hat, clap, arp — A-minor, 96 BPM). Ye game ke liye specially likha gaya original code hai, kisi existing track ka sample nahi.

**Procedural visuals (`js/world/effects.js`, `js/world/city.js`, `js/core/engine.js`):** bullet-hole aur scorch textures runtime par canvas se bante hain; rain lines, sky dome, lights, buildings signage — sab code-generated ya Kenney CC0.

## Engine / Libraries (`vendor/three/**`)

| Library | Version | License |
|---|---|---|
| [three.js](https://threejs.org) (three.module.js + jsm addons used: GLTFLoader, SkeletonUtils, EffectComposer, RenderPass, UnrealBloomPass, OutputPass, shaders, utils) | r160 | MIT License — Copyright © 2010–2024 three.js authors |

MIT requires license text retention: `vendor/three/LICENSE` (three.js MIT license copy) ko release me rakhna. (Agar file missing ho to https://github.com/mrdoob/three.js/blob/r160/LICENSE se copy kar lo.)

## Not used / not present

- Koi paid ya copyrighted model, texture, sound, font, ya music nahi.
- Koi external font/CDN nahi — sab kuch local hai, isliye game 100% offline chalta hai.
- `vendor/three/jsm/libs` (draco/basis/rhino3dm — 16.9 MB) aur unused audio files (8.4 MB) hata diye gaye hain taaki build light rahe.
- Phase 3 me `assets/audio/sfx/` aur `assets/audio/ui/` ki zaroori Kenney CC0 files wapas add ki gayi hain (~930 KB) taaki game me real SFX ho; `AUDIO_FILES` (js/main.js) me referenced har file project me maujood hai aur test me HTTP 200 verify hoti hai.

## Reskin note

Agar buyer naye assets daale, to `DOCUMENTATION.md` ke "Reskin Checklist" ko follow kare aur naye assets ka license bhi `CREDITS.md` me likhe.

## Delivered Asset Pack (integrated 2026-12-22)

| Asset | Source | License |
|---|---|---|
| `assets/models/characters/enemy-drone.glb` | Quaternius "Animated Robot Pack" (Robot) | CC0 1.0 |
| `assets/models/characters/enemy-boss.glb` | Quaternius "Animated Mech Pack" (George) | CC0 1.0 |
| `assets/models/vehicles/bike-neon.glb` | Mint "Low Poly Sport Bike" | CC0 1.0 |
| `assets/models/factory/prop-intel-terminal.glb` | Original procedural GLB (this project) | Original / commercial-safe |
| `assets/models/weapons/wpn-*.glb`, `wpn-grenade.glb` | Kenney Blaster Kit | CC0 1.0 |
| `assets/models/vehicles/car-sedan.glb`, `car-suv.glb`, `car-sports-neon.glb` | Kenney Car Kit | CC0 1.0 |
| `assets/models/weapons/Textures/colormap.png`, `assets/models/vehicles/Textures/colormap.png` | Kenney kit palette atlas, copied from local Kenney CC0 kits (GLBs reference `Textures/colormap.png`) | CC0 1.0 |
| `assets/audio/voice/Male/*.ogg` (mission start/success/failed, time_over, level_up, boss_warning) | Original TTS (Windows SAPI), converted to OGG | Original / commercial-safe |
| `assets/audio/music/mission_complete_*.ogg`, `mission_fail_*.ogg`, `boss_intro_sting.ogg` | Kenney Music Jingles | CC0 1.0 |
| `assets/ui/**` (logo, app icons, poster, marketing banners, weapon/mission/ammo/health icons) | Original, generated for this project (Python/PIL) | Original / commercial-safe |

Full per-file details: `assets/LICENSES_AND_SOURCES.md`, `assets/models/MODEL_INTEGRATION_NOTES.txt`, `ASSET_DELIVERY_REPORT.md`.
