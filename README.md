# NEON RAID · SECTOR 7

Open-world 3D tactical shooter — **desktop + mobile**, **100% offline**, **portal-ready** (CrazyGames / SellAnyCode). Built with three.js r160 and Kenney CC0 assets.

## Play (Windows)
1. Double-click **`PLAY_APEX_RAID.bat`** (needs Python 3).
2. Open http://127.0.0.1:8080/ in Chrome/Edge.
3. Click **ENTER THE CITY**.

## Controls
- **PC:** WASD move · Shift sprint · Space jump · C crouch · LMB fire · RMB aim · R reload · 1–6 weapons · Q/wheel cycle · G grenade · E car · Esc pause
- **Mobile:** left joystick move (full push = sprint) · drag screen to look · FIRE / AIM / RELOAD / FRAG / SWAP / CAR / JUMP / CROUCH / II buttons

## Docs
- `DOCUMENTATION.md` — setup, controls, reskin (`js/config.js`), ads/CrazyGames hook, mobile, publishing checklist
- `CREDITS.md` — asset sources & licenses (all CC0 / MIT)
- `PROGRESS.md` — phase log, verified test evidence, rules

## Structure
- `js/config.js` — ★ all tunable data (names, weapons, enemies, 12 missions, pickups, vehicle, FX/weather, audio mix, ads, touch)
- **Phase 5 settings:** Pause → Settings (master/SFX/music/voice, sensitivity, graphics quality Low/Med/High, saved locally). Auto low-quality fallback for low-end devices.
- `js/` — modular ES modules (`core/`, `world/`, `player/`, `weapons/`, `enemies/`, `combat/`, `vehicles/`, `missions/`, `ui/`)
- `assets/` — models + audio (Kenney CC0) · `vendor/three/` — three.js r160 (MIT)

Total size: ~17.5 MB.
