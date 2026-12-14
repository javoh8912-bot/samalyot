# Asset Pipeline & Sourcing Plan

## 1. Authoring Workflow (Production Photorealism)
1. **Modeling**: Blender / Maya at strict **1 unit = 1 meter**, Y-up, forward = `-Z`. Separate pivot bones for `aileron_L/R`, `elevator_L/R`, `rudder_L/R`, `airbrake`, `gear_nose/L/R`, `gear_doors`, `nozzle_L/R`, `canopy`, and `weapon_bay`.
2. **PBR Texturing**: Substance 3D Painter using Metallic/Roughness workflow. Pack `AO (R) / Roughness (G) / Metallic (B)` into a single ORM map to save VRAM and texture fetches on mobile.
3. **Terrain**: Gaea / World Machine driven by real SRTM/ASTER DEM tiles and OpenStreetMap road/building footprints for each zone's lat/lon reference.
4. **Compression & Export**: glTF 2.0 (`.glb`) with Draco mesh compression + KTX2/BasisU textures (transcoding to ASTC on iOS/modern Android and ETC2 fallback).

## 2. Naming Conventions
- Static/Skeletal Meshes: `SM_<Category>_<Name>_LOD<0..3>.glb` (e.g. `SM_AC_FalconX1_LOD0.glb`)
- Textures: `T_<Category>_<Name>_<Map>_<Res>.ktx2` (`Albedo`, `Normal`, `ORM`, `Emissive`)
- Materials: `MI_<Category>_<Name>_<Variant>`
- Audio: `SFX_<System>_<Event>_<Var>.ogg` / `MUS_Z<1..5>_<Layer>.ogg`

## 3. Polycount & Texture Budgets
| Asset Class | LOD0 Tris | LOD1 Tris | LOD2 Tris | Texture Cap |
|---|---:|---:|---:|---|
| Player Aircraft | 28,000 | 12,000 | 4,000 | 2048×2048 (Albedo+N+ORM) |
| Enemy Fighter / Heli | 10,000 | 4,000 | 1,200 | 1024×1024 |
| Warship / Boss | 35,000 | 14,000 | 4,000 | 2048×2048 (tiled + trim) |
| Ground Vehicle / SAM | 6,000 | 2,000 | 600 | 1024×1024 |
| Skyscraper / Hangar | 1,500 | 400 | 12 | 1024×1024 atlas |
| Vegetation (instanced) | 400 | 120 | billboard | 512×512 alpha-cutout |

## 4. Placeholder Assets & Sourcing Plan
The current playable build uses **100% original procedural 3D geometry, procedural PBR CanvasTextures, GLSL shaders, and Web Audio synthesis** — zero external copyrighted files. For commercial shipping, replace with:
- Custom-modeled original aircraft & bosses (in-house or commissioned Blender artists; avoid trademarked airframe silhouettes and real national insignia).
- Environment/foliage/rock kits: Quixel Megascans / Fab / Unity Asset Store (confirm commercial licensing and redistribution rights per engine).
- Terrain DEMs: NASA SRTM / ASTER GDEM (public domain) + OpenStreetMap (ODbL attribution).
- Audio: Licensed orchestral-electronic stems + recorded turbine/cannon Foley + FMOD/Wwise integration.

## 5. Mobile Optimization Checklist
- [ ] Merge static props & use GPU instancing (`InstancedMesh`) for trees, rocks, and windows.
- [ ] Pool all bullets, missiles, bombs, particles, and shockwaves (zero runtime allocations).
- [ ] Keep draw calls < 180 on Low/Medium mobile tiers.
- [ ] Limit shadow map to 512–1024 on mobile; disable on Low preset.
- [ ] Use KTX2 ASTC/ETC2 compressed mipmapped textures and `anisotropy <= 4`.
- [ ] Verify 60 FPS on mid-range Snapdragon 7-series / Apple A14 at Medium preset.
