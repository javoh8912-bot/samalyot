# Reality Checklist & Technical Boundaries

## Per-Asset Checklist (1 unit = 1 meter)
| Asset | Real-World Size | PBR Maps | Working Moving Parts | Damage States | Audio | LOD / Tiering |
|---|---|---|---|---|---|---|
| 10 Playable Aircraft | 14.9–28.5 m | Albedo, Bump, Roughness | Ailerons, elevators/canards, rudders, airbrake, landing gear, AB nozzles, VTOL swivel, rotors | Smoke, fire, subsystem degradation (ENG/WNG/TAI/AVI), spiral crash | Turbine, AB roar, wind, weapons | DPR + quality preset |
| Warship / Armored Cruiser | 142–196 m | Standard PBR | Tracking dual turrets, rotating radar, wave buoyancy roll/pitch, wake | Progressive listing, explosions, sinking | Naval guns, missiles, explosions | Fog cull |
| Ground Units (Tank/SAM/AA/Radar) | 6.5–18 m | Standard PBR | Rotating radar dish, tracking turret, vehicle patrol | Explosion + smoke | Gun/SAM launch | Terrain-snapped |
| Attack Helicopter | 15.2 m | Standard PBR | Spinning main & tail rotors | Explosion + smoke | Rotor/weapon SFX | Fog cull |
| Kestrel Airfield & Carrier (Z1) | 1,080 m runway / 316 m carrier | Runway markings, PBR | Control tower radar | — | Ambient | Static |
| Neon Metropolis (Z4) | 75–340 m towers | Emissive curtain-wall | Moving highway traffic, aviation beacons, **substation blackout** | District light drop | Ambient | Quality-scaled count |
| Ocean / Magma (Z1,3,4,5) | 26 km × 26 km | Custom GLSL | Gerstner waves, Fresnel, sun glitter, whitecap foam | Water splash VFX | — | 48–128 grid segs |

## Honest Technical Boundaries (Mobile/WebGL Hybrid Fidelity)
- **Near-player (full fidelity)**: Animated aircraft control surfaces, full AI state machine, ballistic bullet/bomb drop, proportional-navigation homing, subsystem damage, soft PCF shadows (Medium–Ultra), volumetric-style cloud fly-through mist, and live PBR reflections.
- **Distant (simplified)**: Fog-blended vertex-colored heightmap terrain, GPU-instanced vegetation, simplified collision bounds for distant skyscrapers, and pooled sprite VFX.
- **Quality Presets**: `Low` (no shadows, 1.0 DPR, 48-seg water), `Medium` (1K shadows, 1.35 DPR, 60 FPS mid-range target), `High` (2K shadows, 1.75 DPR), `Ultra` (2K shadows, 2.0 DPR, dense clouds/city). Optional **Battery Saver** caps rendering to 30 FPS.
