NEON RAID · SECTOR 7 — Asset Licenses & Sources (2026-12-22)

== CC0 / Kenney (https://kenney.nl, CC0 1.0 Public Domain) ==
- weapons/wpn-*.glb, wpn-grenade.glb <- Kenney Blaster Kit (blaster-*.glb, grenade-a.glb)
- vehicles/car-sports-neon.glb <- Kenney Car Kit (race-future.glb)
- vehicles/car-sedan.glb <- Kenney Car Kit (sedan.glb)
- vehicles/car-suv.glb <- Kenney Car Kit (suv-luxury.glb)
- vehicles/bike-neon.glb <- Kenney Racing Kit (raceCarRed.glb) [stand-in]
- characters/player-operative.glb, enemy-grunt/rusher/sniper/heavy.glb <- Kenney Mini/Blocky Characters
- characters/enemy-drone.glb <- Kenney Space Kit (alien.glb) [stand-in]
- characters/enemy-boss.glb <- Kenney Tower Defense Kit (enemy-ufo-c-weapon.glb) [stand-in]
- characters/kenney-mini-characters/*, kenney-blocky-characters/* <- Kenney (CC0, License.txt included)
- models/city|roads|factory prop-*.glb, road-*.glb <- Kenney Space Kit / Car Kit / Racing Kit / Furniture Kit / Survival Kit / Blaster Kit
- audio/sfx/scifi/pistol|rifle|smg|shotgun|sniper|rocket|explosion *.ogg <- Kenney Sci-Fi Sounds (CC0)
- audio/sfx/impact/impact_* footstep_concrete_* *.ogg <- Kenney Impact Sounds (CC0)
- audio/ui/reload_mag.ogg, empty_click.ogg, interface/*.ogg <- Kenney UI/Interface Sounds (CC0)
- audio/music/mission_* boss_intro_sting.ogg <- Kenney Music Jingles (CC0)
- Existing city/roads/factory/characters base kits in project: Kenney/Quaternius CC0 as previously credited.

== Original (commercial-safe, created for this project) ==
- assets/ui/logo-neon-raid.png, icon-512.png, icon-1024.png, poster-menu-bg-1920x1080.png
- assets/ui/marketing/store-capsule-1200x630.png, store-banner-1920x1080.png
- assets/ui/icons/icon-wpn-*.png, icon-mission-*.png, icon-ammo.png, icon-health.png
- assets/audio/voice/Male/mission_start_01-03.wav, mission_success_01-02.wav, mission_failed_01-02.wav, time_over.wav, level_up.wav, boss_warning.wav (Windows SAPI TTS, original)

No copyrighted game/brand assets used.

== 2026-12-22 Remaining/Fix delivery ==
- assets/audio/voice/Male/mission_start_01.ogg, mission_start_02.ogg, mission_start_03.ogg, mission_success_01.ogg, mission_success_02.ogg, mission_failed_01.ogg, mission_failed_02.ogg, time_over.ogg, level_up.ogg, boss_warning.ogg
  Source: converted (ffmpeg, 44.1kHz mono, normalized) from original WAV voice lines delivered earlier (Windows SAPI TTS, original). License: Original / commercial-safe (same as source WAVs).
- assets/models/vehicles/bike-neon.glb (REPLACED stand-in)
  Source: Mint "Low Poly Sport Bike" (https://mint.gg/free-3d-models/low-poly-sport-bike), direct GLB download. License: CC0 1.0 Universal (https://creativecommons.org/publicdomain/zero/1.0/). No attribution required.
- assets/models/characters/enemy-drone.glb (REPLACED stand-in)
  Source: Quaternius "Animated Robot Pack" - Robot (https://quaternius.com/packs/animatedrobot.html). GLB (engine tier) via https://huggingface.co/datasets/codepawl/quaternius-glb (file: engine/animatedrobot__Robot/animatedrobot__Robot.glb). License: CC0 1.0.
- assets/models/characters/enemy-boss.glb (REPLACED stand-in)
  Source: Quaternius "Animated Mech Pack" - George (https://quaternius.com/packs/animatedmech.html). GLB (engine tier) via https://huggingface.co/datasets/codepawl/quaternius-glb (file: engine/animatedmech__George/animatedmech__George.glb). License: CC0 1.0.
- assets/models/factory/prop-intel-terminal.glb (NEW, missing named prop)
  Source: Original procedural GLB created for this project (Python/glTF). License: Original / CC0-equivalent (commercial-safe).
- assets/models/MODEL_INTEGRATION_NOTES.txt
  Source: Original notes for this project. License: Original.

== Integration fix (2026-12-22) ==
- assets/models/weapons/Textures/colormap.png and assets/models/vehicles/Textures/colormap.png
  Source: Kenney kit palette atlas copied from local Kenney CC0 kit assets in the workspace (the delivered GLBs reference Textures/colormap.png). License: CC0 1.0. Fixes 404 texture requests for weapon/vehicle GLBs.
- assets/ui/** icons wired into HUD/banner/debrief in game (weapon icon, ammo icon, mission type icons); original assets, no new licenses.
