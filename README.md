# SKYSTRIKE: AERIAL WARFARE

A complete, mobile-first 3D arcade air-combat game built with **Three.js, React, TypeScript, and Tailwind CSS** (WebGL2, exportable to Android/iOS via Capacitor, with 1:1 data parity for Unity URP ScriptableObjects).

## Key Features
- **Strict 1 unit = 1 meter metric scale** across all aircraft (14.9–28.5 m), warships (142–196 m), skyscrapers (75–340 m), airfield runway (1,080 m), and 16 km × 16 km theaters.
- **10 Original Playable Aircraft** (`Falcon-X1`, `Viper MK2`, `Raptor Shadow`, `Thunderbolt A9`, `Phantom Edge`, `Storm Eagle`, `Nighthawk Prime`, `Cyclone VTOL`, `Titan Gunship`, `Aurora Zero`), each with:
  - Distinct aerodynamic 3D geometry & procedural PBR panel-line/rivet/weathering maps (albedo, bump, roughness).
  - Animated ailerons, elevators/canards, rudders, airbrake, retracting landing gear, opening afterburner nozzles with shock-diamond inner cones, VTOL nozzle swivel, spinning turboprops, visible hardpoint ordnance, cockpit interior & pilot, and wingtip nav lights.
  - 4 unlockable paint skins, 5 upgrade categories (Engine, Armor, Guns, Missiles, Special, Lv 1–10), and a unique Special Ability.
- **5 Georeferenced Zones × (10 Missions + 1 Multi-Phase Boss) = 55 Missions**:
  1. *Azure Coast* (26.21°N, 127.68°E) — Boss: ISS Kraken Armored Cruiser
  2. *Crimson Desert* (24.63°N, 46.71°E) — Boss: Scorpion-IX Sand Fortress
  3. *Frozen Peaks* (64.14°N, 18.52°W) — Boss: Borealis Arctic Carrier Jet
  4. *Neon Metropolis* (35.67°N, 139.76°E) — Boss: Aether-0 Mega Mothership Drone (with working substation power-grid dimming!)
  5. *Volcanic Inferno* (19.41°N, 155.28°W) — Boss: The Sky Titan Orbital Dreadnought
- **Playable Vertical Slice Unlocked Immediately**: `Falcon-X1` & `Viper MK2`, Zone 1 Missions 1–3, and the Zone 1 Boss (`Armored Cruiser`).
- **6 Mission Types**: Dogfight, Ground Assault, Escort (allied `ALBATROSS-4` cargo plane), Survival, Bombing Run (with live CCIP impact reticle), and Multi-Phase Boss Battle.
- **Controls**: Mobile virtual joystick or tilt/gyro steering, ergonomic right-hand action cluster, adjustable auto-aim assist & control scale, keyboard/mouse, and Gamepad API.
- **Visuals & Audio**: Custom GLSL Rayleigh/Mie atmospheric sky dome, animated Gerstner-wave ocean / volcanic magma shader, ACES Filmic HDR tone mapping, PMREM PBR environment reflections, object-pooled VFX (fireballs, smoke, shockwaves, wingtip vortices, water splashes), and procedural Web Audio synthesis (turbine whine, afterburner roar, distance-delayed explosions, RWR/lock tones, zone pulse music).
- **Localization**: English (`en`), Uzbek (`uz`), Russian (`ru`), Turkish (`tr`).
- **Progression & Save**: Local JSON save with Export/Import backup, daily login rewards, daily missions, 14 achievements, global leaderboard, fair non-P2W shop, and automated in-app scale/placement validator & self-test suite.

## Controls (Desktop)
| Key | Action |
|---|---|
| `W/A/S/D` or Arrows | Pitch & Bank/Turn |
| `Q / E` | Yaw |
| `Shift` | Afterburner (Boost) |
| `Ctrl / Z` | Airbrake / Throttle Down |
| `Space` / Left Click | Machine Gun (Hold) |
| `F` / Right Click | Homing Missile (Lock-on) |
| `B` | Heavy Bomb (CCIP reticle) |
| `X` | Flares / Countermeasures |
| `R` | Special Ability |
| `Tab` | Cycle Target |
| `C` | Toggle Chase / Cockpit HUD Camera |
| `G` | Toggle Reality & Physics Debug Overlay |
| `P / Esc` | Pause |

## Project Structure
```text
src/
  data/
    types.ts          # Core interfaces & HUD telemetry contracts
    aircraft.ts       # 10 aircraft specs, skins, upgrade scaling (ScriptableObject-style)
    enemies.ts        # 18 enemy & boss definitions + difficulty multipliers
    zones.ts          # 5 georeferenced zones & 55 missions
    progression.ts    # Daily rewards, daily missions, achievements, shop, leaderboard
    i18n.ts           # EN / UZ / RU / TR string table
    saveSystem.ts     # Versioned JSON localStorage save + quality auto-detect
    validators.ts     # Quality tiers, metric scale/placement validator, reality checklist
  game/
    engine.ts         # Persistent Three.js simulation, flight physics, AI, combat, camera
    aircraftBuilder.ts# Procedural PBR 3D builder & rig animator for all 10 aircraft
    entityBuilder.ts  # Enemy units, warships, helicopters, allied cargo plane, 5 bosses
    worldBuilder.ts   # Heightmaps, terrain, airfield, carrier, city grid, clouds, weather, hangar
    shaders.ts        # GLSL atmospheric sky dome & Gerstner ocean/magma shaders
    textures.ts       # Procedural PBR canvas textures (panel lines, rivets, windows, runway)
    vfxPool.ts        # Zero-allocation particle & shockwave object pool
    audio.ts          # Procedural Web Audio synthesizer & zone soundtrack
    selfTest.ts       # Automated simulation & data integrity tests
  components/
    HudOverlay.tsx    # Fighter HUD, projected reticles, radar, CCIP, mobile touch controls
    HangarScreen.tsx  # 360° 3D hangar UI, stats comparison, upgrades, skins
    ZoneScreens.tsx   # Theater/zone selector & mission briefing
    MetaScreens.tsx   # Pause, Results, Shop, Records, Settings, Engineering Docs
  App.tsx             # Top-level state machine & screen routing
docs/
  BALANCING.md        # Aircraft, enemy, upgrade, and reward spreadsheet
  ASSET_PIPELINE.md   # PBR workflow, naming, polycount/texture budgets, sourcing plan
  BUILD_GUIDE.md      # WebGL, Android (Capacitor/Unity), and iOS export guide
  ROADMAP.md          # Post-launch content & PvP roadmap
  REALITY_CHECKLIST.md# Per-asset realism & quality-tier fidelity boundaries
```

## Development
```bash
npm install
npm run dev
npm run build
```
