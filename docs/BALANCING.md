# SKYSTRIKE — Balancing Spreadsheet

## 1. Aircraft Base Stats (Level 1, 1 unit = 1 meter)
| ID | Name | Tier | Length (m) | Span (m) | Stall / Max / AB (m/s) | HP / Armor | Gun (dmg×rps) | Missiles | Bombs | Flares | Special (CD) | Unlock (Coins / Gems / Missions) |
|---|---|---:|---:|---:|---|---:|---|---:|---:|---:|---|---|
| falcon-x1 | Falcon-X1 | 1 | 15.8 | 10.2 | 68 / 265 / 365 | 120 / 80 | 14×14 | 16 (95) | 6 (190) | 8 | Quick Dash (10s) | Free |
| viper-mk2 | Viper MK2 | 1 | 14.9 | 9.4 | 74 / 305 / 420 | 98 / 55 | 13×16 | 14 (92) | 4 (170) | 9 | Overdrive AB (14s) | Free (Vertical Slice) |
| raptor-shadow | Raptor Shadow | 2 | 18.4 | 13.4 | 72 / 300 / 410 | 135 / 95 | 16×15 | 18 (112) | 6 (200) | 10 | Active Cloak (16s) | 4,500 / 60 / 3 |
| thunderbolt-a9 | Thunderbolt A9 | 2 | 16.4 | 17.2 | 56 / 215 / 285 | 210 / 170 | 24×18 | 14 (105) | 18 (260) | 12 | Carpet Bombing (15s) | 5,200 / 65 / 4 |
| phantom-edge | Phantom Edge | 3 | 17.6 | 12.1 | 70 / 290 / 395 | 155 / 120 | 18×15 | 24 (118) | 10 (220) | 10 | Dual Missile Salvo (13s) | 8,500 / 95 / 8 |
| storm-eagle | Storm Eagle | 3 | 19.2 | 13.1 | 73 / 318 / 430 | 170 / 135 | 22×17 | 22 (125) | 8 (215) | 12 | Shockwave Pulse (15s) | 12,000 / 120 / 12 |
| nighthawk-prime | Nighthawk Prime | 4 | 20.1 | 15.8 | 66 / 255 / 335 | 185 / 150 | 18×13 | 16 (135) | 22 (320) | 12 | Cluster Bomb Rain (16s) | 16,500 / 150 / 18 |
| cyclone-vtol | Cyclone VTOL | 4 | 15.6 | 10.9 | 28 / 282 / 380 | 155 / 125 | 20×17 | 20 (122) | 10 (230) | 12 | Hover Strafe (14s) | 20,000 / 180 / 24 |
| titan-gunship | Titan Gunship | 5 | 28.5 | 34.0 | 52 / 210 / 270 | 310 / 260 | 28×18 | 28 (135) | 26 (310) | 16 | Turret Barrage (17s) | 28,000 / 240 / 32 |
| aurora-zero | Aurora Zero | 5 | 21.0 | 14.2 | 78 / 365 / 495 | 220 / 190 | 26×20 | 28 (155) | 14 (290) | 16 | Plasma Lance (18s) | 42,000 / 350 / 42 |

## 2. Upgrade Formula (Levels 1 → 10)
- **Cost**: `round(280 × 1.42^(lv - 1) × (0.75 + tier × 0.35) × keyMult)` (`special=1.25`, `missiles=1.1`, others `1.0`).
- **Engine**: `+4%` speed, `+2.5%` turn rate, `+2%` roll rate per level.
- **Armor**: `+8%` HP & Armor, `+0.5` flare per level.
- **Guns**: `+9%` damage, `+2.5%` fire rate per level.
- **Missiles**: `+9%` missile/bomb damage, `+1.2` missiles, `+0.7` bombs per level.
- **Special**: `+7%` power, `-4%` cooldown (min 5s), `+4%` duration per level.

## 3. Difficulty Multipliers
| Tier | Enemy HP | Enemy Damage | Accuracy | Fire Rate | Reward |
|---|---:|---:|---:|---:|---:|
| Rookie | 0.82× | 0.65× | 0.62× | 0.78× | 1.00× |
| Veteran | 1.00× | 1.00× | 0.88× | 1.00× | 1.25× |
| Ace | 1.32× | 1.42× | 1.15× | 1.28× | 1.65× |
