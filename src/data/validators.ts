import { AIRCRAFT_ROSTER } from './aircraft';
import { ENEMY_DEFS } from './enemies';
import { QualityTier, ValidationIssue } from './types';
import { ZONES } from './zones';

export interface QualityProfile {
  tier: QualityTier;
  label: string;
  pixelRatioCap: number;
  shadowMapSize: number;
  shadows: boolean;
  cloudCount: number;
  treeCount: number;
  buildingCount: number;
  particlePool: number;
  weatherCount: number;
  waterSegments: number;
  terrainSegments: number;
  targetFps: string;
  notes: string;
}

export const QUALITY_PROFILES: Record<QualityTier, QualityProfile> = {
  low: {
    tier: 'low',
    label: 'Low',
    pixelRatioCap: 1.0,
    shadowMapSize: 512,
    shadows: false,
    cloudCount: 16,
    treeCount: 160,
    buildingCount: 70,
    particlePool: 160,
    weatherCount: 180,
    waterSegments: 48,
    terrainSegments: 80,
    targetFps: '30–60 FPS (entry mobile)',
    notes: 'Shadows disabled, simplified water grid, lower particle cap, full gameplay fidelity.',
  },
  medium: {
    tier: 'medium',
    label: 'Medium',
    pixelRatioCap: 1.35,
    shadowMapSize: 1024,
    shadows: true,
    cloudCount: 28,
    treeCount: 380,
    buildingCount: 130,
    particlePool: 280,
    weatherCount: 360,
    waterSegments: 72,
    terrainSegments: 112,
    targetFps: '60 FPS (mid-range mobile)',
    notes: 'Soft PCF shadows, Gerstner ocean, instanced vegetation, balanced VFX.',
  },
  high: {
    tier: 'high',
    label: 'High',
    pixelRatioCap: 1.75,
    shadowMapSize: 2048,
    shadows: true,
    cloudCount: 42,
    treeCount: 700,
    buildingCount: 210,
    particlePool: 420,
    weatherCount: 620,
    waterSegments: 104,
    terrainSegments: 144,
    targetFps: '60 FPS (flagship / laptop)',
    notes: '2K soft shadows, dense clouds & trees, crisp PBR panel maps, full tracers/smoke.',
  },
  ultra: {
    tier: 'ultra',
    label: 'Ultra',
    pixelRatioCap: 2.0,
    shadowMapSize: 2048,
    shadows: true,
    cloudCount: 58,
    treeCount: 1100,
    buildingCount: 290,
    particlePool: 560,
    weatherCount: 900,
    waterSegments: 128,
    terrainSegments: 168,
    targetFps: '60 FPS (desktop GPU)',
    notes: 'Max DPR, dense volumetric-style cloud strata, rich city skyline & weather.',
  },
};

/** Automated real-world metric scale & data-integrity validator (1 unit = 1 meter). */
export function runStaticValidation(): ValidationIssue[] {
  const issues: ValidationIssue[] = [];

  for (const ac of AIRCRAFT_ROSTER) {
    const { lengthM, wingspanM, heightM } = ac.dimensions;
    const isGunship = ac.id === 'titan-gunship';
    const maxLen = isGunship ? 40 : 24;
    if (lengthM < 12 || lengthM > maxLen) {
      issues.push({ severity: 'error', category: 'scale', target: ac.name, message: `Length ${lengthM}m outside expected real-world envelope.` });
    }
    if (wingspanM < 7 || wingspanM > (isGunship ? 45 : 22)) {
      issues.push({ severity: 'error', category: 'scale', target: ac.name, message: `Wingspan ${wingspanM}m outside expected envelope.` });
    }
    if (heightM < 3 || heightM > (isGunship ? 14 : 7)) {
      issues.push({ severity: 'warn', category: 'scale', target: ac.name, message: `Height ${heightM}m unusual for class.` });
    }
    if (ac.minSpeedMs >= ac.cruiseSpeedMs || ac.cruiseSpeedMs >= ac.maxSpeedMs || ac.maxSpeedMs >= ac.afterburnerSpeedMs) {
      issues.push({ severity: 'error', category: 'physics', target: ac.name, message: 'Speed envelope ordering violated (stall < cruise < max < AB).' });
    }
    if (ac.skins.length < 4) {
      issues.push({ severity: 'warn', category: 'performance', target: ac.name, message: 'Expected at least 4 unlockable paint skins.' });
    }
  }

  for (const def of Object.values(ENEMY_DEFS)) {
    if (def.domain === 'sea' && def.lengthM < 40) {
      issues.push({ severity: 'warn', category: 'scale', target: def.name, message: `Naval vessel length ${def.lengthM}m smaller than warship class.` });
    }
    if (def.usesMissiles && def.missileDamage <= 0) {
      issues.push({ severity: 'error', category: 'physics', target: def.name, message: 'usesMissiles=true but missileDamage <= 0.' });
    }
  }

  for (const zone of ZONES) {
    if (zone.missions.length !== 11) {
      issues.push({ severity: 'error', category: 'placement', target: zone.name, message: `Expected 11 missions (10 + boss), found ${zone.missions.length}.` });
    }
    if (Math.abs(zone.lat) > 90 || Math.abs(zone.lon) > 180) {
      issues.push({ severity: 'error', category: 'placement', target: zone.name, message: 'Invalid georeferenced lat/lon.' });
    }
    for (const m of zone.missions) {
      for (const sp of m.spawns) {
        const ed = ENEMY_DEFS[sp.type];
        if (ed.domain === 'sea' && !zone.hasOcean) {
          issues.push({ severity: 'error', category: 'placement', target: `${m.code}`, message: `Sea unit ${ed.name} placed in landlocked zone ${zone.name}.` });
        }
      }
    }
  }

  if (issues.length === 0) {
    issues.push({
      severity: 'info',
      category: 'scale',
      target: 'All 10 Aircraft / 18 Enemy Classes / 55 Missions',
      message: 'All real-world metric bounds (1u = 1m), physics envelopes, and georeferenced domain checks PASSED.',
    });
  }
  return issues;
}

export interface RealityCheckRow {
  asset: string;
  scale: string;
  pbr: boolean;
  movingParts: string;
  damageStates: boolean;
  audio: boolean;
  lod: string;
}

export const REALITY_CHECKLIST: RealityCheckRow[] = [
  { asset: '10 Playable Aircraft', scale: '14.9–28.5 m (1u=1m)', pbr: true, movingParts: 'Ailerons, elevators, rudders, flaps, gear, AB nozzles, rotors/fans', damageStates: true, audio: true, lod: 'Procedural multi-part + quality DPR' },
  { asset: 'Armored Cruiser / Destroyer', scale: '142–196 m', pbr: true, movingParts: 'Tracking turrets, rotating radar, wave buoyancy, wake foam', damageStates: true, audio: true, lod: 'Distance-culled + simplified wake' },
  { asset: 'SAM / AA / Radar / Tank', scale: '6.5–18 m', pbr: true, movingParts: 'Rotating radar dish, tracking turret & barrels, chassis movement', damageStates: true, audio: true, lod: 'Instanced bases / fog cull' },
  { asset: 'Attack Helicopter', scale: '15.2 m', pbr: true, movingParts: 'Spinning main rotor & tail rotor, pitch-into-flight', damageStates: true, audio: true, lod: 'Fog cull' },
  { asset: 'Airfield & Harbor (Z1)', scale: '1,200 m runway', pbr: true, movingParts: 'Control tower radar, runway markings, lighthouse beacon', damageStates: false, audio: true, lod: 'Static batched' },
  { asset: 'Neon Metropolis Grid (Z4)', scale: '80–360 m towers', pbr: true, movingParts: 'Moving traffic lights, rooftop beacons, substation blackout', damageStates: true, audio: true, lod: 'Quality-scaled count' },
  { asset: 'Ocean / Magma Shader', scale: '24 km × 24 km', pbr: true, movingParts: 'Multi-wave Gerstner displacement, Fresnel, sun glitter, foam', damageStates: false, audio: true, lod: '48–128 segment grid' },
];
