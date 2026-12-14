import { EnemyTypeId, MissionDef, MissionSpawn, MissionType, ZoneDef } from './types';

interface ZoneTemplate {
  id: string;
  index: number;
  name: string;
  subtitle: string;
  regionRef: string;
  lat: number;
  lon: number;
  weather: ZoneDef['weather'];
  windMs: [number, number];
  timeOfDay: ZoneDef['timeOfDay'];
  sunElevationDeg: number;
  sunAzimuthDeg: number;
  skyTop: string;
  skyHorizon: string;
  fogColor: string;
  fogNear: number;
  fogFar: number;
  waterColorDeep: string;
  waterColorShallow: string;
  hasOcean: boolean;
  ambientHex: string;
  sunHex: string;
  sunIntensity: number;
  hazard: string;
  bossId: EnemyTypeId;
  bossName: string;
  unlockStars: number;
  accentColor: string;
  airPool: EnemyTypeId[];
  groundPool: EnemyTypeId[];
  seaPool: EnemyTypeId[];
  missionNames: string[];
}

const MISSION_CYCLE: MissionType[] = [
  'dogfight',
  'ground_assault',
  'escort',
  'dogfight',
  'bombing_run',
  'survival',
  'ground_assault',
  'dogfight',
  'escort',
  'bombing_run',
];

function buildZoneMissions(tpl: ZoneTemplate): MissionDef[] {
  const list: MissionDef[] = [];
  const z = tpl.index;

  for (let i = 1; i <= 10; i++) {
    const type = MISSION_CYCLE[i - 1];
    const code = `Z${z}-${String(i).padStart(2, '0')}`;
    const baseReward = Math.round((420 + i * 95) * (0.85 + z * 0.35));
    const rewardGems = 4 + Math.floor(i / 3) + z * 2;
    const scale = 1 + (i - 1) * 0.14;
    const spawns: MissionSpawn[] = [];
    let briefing = '';
    let objectiveLabel = '';
    let parTimeSec = 150;
    let survivalSec: number | undefined;
    let escortRoute: Array<[number, number, number]> | undefined;

    if (type === 'dogfight') {
      const a0 = tpl.airPool[0];
      const a1 = tpl.airPool[1 % tpl.airPool.length];
      spawns.push(
        { type: a0, count: Math.round(3 * scale), wave: 1, z: -1800, y: 340, spreadM: 900 },
        { type: a1, count: Math.max(2, Math.round(2 * scale)), wave: 2, z: -2600, y: 420, spreadM: 1100 }
      );
      if (i >= 8 && tpl.airPool[2]) {
        spawns.push({ type: tpl.airPool[2], count: 2, wave: 2, z: -3000, y: 480, spreadM: 900 });
      }
      briefing = `Hostile air patrol detected inside ${tpl.name} airspace. Sweep the sector and achieve total air superiority.`;
      objectiveLabel = 'Eliminate all hostile aircraft';
      parTimeSec = 155 + i * 8;
    } else if (type === 'ground_assault') {
      const g0 = tpl.groundPool[0];
      const g1 = tpl.groundPool[1 % tpl.groundPool.length];
      spawns.push(
        { type: g0, count: Math.round(3 * scale), wave: 1, x: 0, z: -1600, spreadM: 900 },
        { type: g1, count: Math.max(2, Math.round(2 * scale)), wave: 1, x: 600, z: -2200, spreadM: 800 },
        { type: tpl.airPool[0], count: 2, wave: 1, z: -1900, y: 320, spreadM: 700 }
      );
      if (tpl.seaPool.length > 0 && i >= 6) {
        spawns.push({ type: tpl.seaPool[0], count: 1, wave: 1, x: -1200, z: -2500, spreadM: 300 });
      }
      briefing = `Strike fortified enemy installations across ${tpl.name}. Use bombs and missiles on radar, armor, and SAM batteries.`;
      objectiveLabel = 'Destroy all ground & naval targets';
      parTimeSec = 180 + i * 8;
    } else if (type === 'escort') {
      escortRoute = [
        [0, 310, 800],
        [400, 320, -900],
        [-200, 330, -2800],
        [0, 340, -4400],
      ];
      spawns.push(
        { type: tpl.airPool[0], count: 3, wave: 1, z: -1100, y: 350, spreadM: 900 },
        { type: tpl.airPool[1 % tpl.airPool.length], count: 3, wave: 2, z: -2600, y: 380, spreadM: 1000 }
      );
      briefing = `Allied transport ALBATROSS-4 is crossing ${tpl.name}. Intercept incoming raiders and keep the cargo aircraft intact.`;
      objectiveLabel = 'Protect allied cargo plane';
      parTimeSec = 165;
    } else if (type === 'bombing_run') {
      const g0 = tpl.groundPool[0];
      const g1 = tpl.groundPool[tpl.groundPool.length - 1];
      spawns.push(
        { type: g1, count: 3, wave: 1, x: -200, z: -1750, spreadM: 650 },
        { type: g0, count: 3, wave: 1, x: 550, z: -2300, spreadM: 650 },
        { type: 'aa_turret', count: 2, wave: 1, x: 150, z: -1950, spreadM: 500 }
      );
      briefing = `High-value strategic targets painted by recon. Line up the CCIP bomb reticle and flatten the marked sites.`;
      objectiveLabel = 'Neutralize strategic bomb targets';
      parTimeSec = 175;
    } else {
      // survival
      survivalSec = 95 + z * 10;
      spawns.push(
        { type: tpl.airPool[0], count: 3, wave: 1, z: -1600, y: 360, spreadM: 1100 },
        { type: tpl.airPool[1 % tpl.airPool.length], count: 2, wave: 2, z: -2000, y: 400, spreadM: 1200 }
      );
      briefing = `Hold the corridor over ${tpl.name} against relentless enemy waves until fleet reinforcements arrive.`;
      objectiveLabel = `Survive for ${survivalSec}s`;
      parTimeSec = survivalSec + 10;
    }

    list.push({
      id: `${tpl.id}-m${i}`,
      zoneId: tpl.id,
      index: i,
      code,
      name: tpl.missionNames[i - 1],
      type,
      isBoss: false,
      briefing,
      objectiveLabel,
      parTimeSec,
      survivalSec,
      rewardCoins: baseReward,
      rewardGems,
      recommendedTier: Math.min(5, Math.max(1, z)),
      spawns,
      escortRoute,
    });
  }

  // Hand-tune Zone 1 vertical slice (M1-M3) for crisp onboarding & immediate spectacle
  if (tpl.id === 'azure-coast') {
    list[0] = {
      ...list[0],
      name: 'First Light Patrol',
      briefing: 'Welcome to Azure Coast, pilot. Hostile recon drones and a pair of light fighters breached the outer atoll. Lock on with missiles and clear the sky.',
      objectiveLabel: 'Destroy 6 hostile aircraft',
      parTimeSec: 160,
      rewardCoins: 650,
      rewardGems: 10,
      spawns: [
        { type: 'scout_drone', count: 4, wave: 1, x: 0, y: 300, z: -1350, spreadM: 650 },
        { type: 'light_fighter', count: 2, wave: 2, x: 200, y: 360, z: -2100, spreadM: 600 },
      ],
    };
    list[1] = {
      ...list[1],
      name: 'Atoll Radar Sweep',
      briefing: 'Enemy radar towers and AA emplacements on Kestrel Island are guiding raiders inland. Knock out the radar net and its escort patrol.',
      objectiveLabel: 'Destroy island defenses & escorts',
      parTimeSec: 190,
      rewardCoins: 850,
      rewardGems: 12,
      spawns: [
        { type: 'radar_tower', count: 2, wave: 1, x: 0, z: -1550, spreadM: 520 },
        { type: 'aa_turret', count: 2, wave: 1, x: 220, z: -1680, spreadM: 500 },
        { type: 'sam_launcher', count: 1, wave: 1, x: -240, z: -1820, spreadM: 120 },
        { type: 'scout_drone', count: 2, wave: 1, x: 0, y: 310, z: -1750, spreadM: 700 },
      ],
    };
    list[2] = {
      ...list[2],
      name: 'Albatross Lifeline',
      briefing: 'Allied cargo plane ALBATROSS-4 carries medical supplies to our carrier group. Screen its flight path from incoming fighter waves.',
      objectiveLabel: 'Escort ALBATROSS-4 to safety',
      parTimeSec: 170,
      rewardCoins: 1050,
      rewardGems: 15,
      escortRoute: [
        [0, 290, 500],
        [350, 300, -1000],
        [-150, 310, -2500],
        [0, 320, -3900],
      ],
      spawns: [
        { type: 'scout_drone', count: 3, wave: 1, x: 250, y: 330, z: -900, spreadM: 700 },
        { type: 'light_fighter', count: 3, wave: 2, x: -200, y: 350, z: -2300, spreadM: 800 },
      ],
    };
  }

  // Add Boss Mission (index 11)
  list.push({
    id: `${tpl.id}-boss`,
    zoneId: tpl.id,
    index: 11,
    code: `Z${z}-BOSS`,
    name: `Operation: ${tpl.bossName}`,
    type: 'boss_battle',
    isBoss: true,
    briefing: `Priority Omega target confirmed in ${tpl.name}: ${tpl.bossName}. Watch for telegraphed salvos, deploy flares against missile barrages, and cripple each phase weak point.`,
    objectiveLabel: `Destroy ${tpl.bossName}`,
    parTimeSec: 260,
    rewardCoins: 1800 * z,
    rewardGems: 25 + z * 10,
    recommendedTier: Math.min(5, z),
    spawns: [
      {
        type: tpl.bossId,
        count: 1,
        wave: 1,
        x: 0,
        y: tpl.bossId === 'boss_cruiser' ? 0 : tpl.bossId === 'boss_sand_fortress' ? 0 : 420,
        z: -2400,
        spreadM: 0,
      },
      { type: tpl.airPool[0], count: 2, wave: 1, x: 400, y: 360, z: -2200, spreadM: 600 },
    ],
  });

  return list;
}

const ZONE_TEMPLATES: ZoneTemplate[] = [
  {
    id: 'azure-coast',
    index: 1,
    name: 'Azure Coast',
    subtitle: 'Sunlit Archipelago & Naval Lanes',
    regionRef: 'East Pacific Atoll Sector (26.21°N, 127.68°E)',
    lat: 26.2124,
    lon: 127.6809,
    weather: 'clear',
    windMs: [4, -2],
    timeOfDay: 'day',
    sunElevationDeg: 38,
    sunAzimuthDeg: 132,
    skyTop: '#1658a8',
    skyHorizon: '#a9d6f5',
    fogColor: '#9ccbe8',
    fogNear: 2600,
    fogFar: 13500,
    waterColorDeep: '#093863',
    waterColorShallow: '#1ca3a8',
    hasOcean: true,
    ambientHex: '#b9d8f2',
    sunHex: '#fff3d6',
    sunIntensity: 3.1,
    hazard: 'Coastal crosswinds & naval SAM umbrellas',
    bossId: 'boss_cruiser',
    bossName: 'Armored Cruiser',
    unlockStars: 0,
    accentColor: '#38d9ff',
    airPool: ['scout_drone', 'light_fighter', 'interceptor'],
    groundPool: ['radar_tower', 'aa_turret', 'sam_launcher'],
    seaPool: ['warship'],
    missionNames: [
      'First Light Patrol',
      'Atoll Radar Sweep',
      'Albatross Lifeline',
      'Coral Strait Clash',
      'Harbor Depot Strike',
      'Breaker Line Hold',
      'Lighthouse Battery',
      'Blue Horizon Intercept',
      'Convoy Shield',
      'Drydock Hammer',
    ],
  },
  {
    id: 'crimson-desert',
    index: 2,
    name: 'Crimson Desert',
    subtitle: 'Dunes, Canyons & Oil Fields',
    regionRef: 'Red Basin Plateau (24.63°N, 46.71°E)',
    lat: 24.6333,
    lon: 46.7167,
    weather: 'sandstorm',
    windMs: [14, 6],
    timeOfDay: 'sunset',
    sunElevationDeg: 22,
    sunAzimuthDeg: 240,
    skyTop: '#6b3e2e',
    skyHorizon: '#e9a96b',
    fogColor: '#d79b66',
    fogNear: 1400,
    fogFar: 9200,
    waterColorDeep: '#3a2b1c',
    waterColorShallow: '#6e5233',
    hasOcean: false,
    ambientHex: '#e8bfa0',
    sunHex: '#ffcf91',
    sunIntensity: 3.2,
    hazard: 'Sandstorm gusts, canyon walls & dense SAM sites',
    bossId: 'boss_sand_fortress',
    bossName: 'Giant Sand Fortress',
    unlockStars: 6,
    accentColor: '#ff922b',
    airPool: ['attack_heli', 'light_fighter', 'interceptor'],
    groundPool: ['tank', 'sam_launcher', 'radar_tower'],
    seaPool: [],
    missionNames: [
      'Dune Runner',
      'Refinery Lockdown',
      'Mirage Convoy',
      'Canyon Ambush',
      'Pipeline Sever',
      'Sirocco Holdout',
      'Mesa SAM Hunt',
      'Sunburst Duel',
      'Oasis Airlift',
      'Iron Depot Purge',
    ],
  },
  {
    id: 'frozen-peaks',
    index: 3,
    name: 'Frozen Peaks',
    subtitle: 'Glaciers, Fjords & Ice Bases',
    regionRef: 'North Ridge Fjord (64.14°N, 18.52°W)',
    lat: 64.1466,
    lon: -18.52,
    weather: 'blizzard',
    windMs: [-16, 9],
    timeOfDay: 'overcast',
    sunElevationDeg: 16,
    sunAzimuthDeg: 165,
    skyTop: '#3c5a78',
    skyHorizon: '#c5d8e8',
    fogColor: '#bdd0e0',
    fogNear: 1100,
    fogFar: 8200,
    waterColorDeep: '#0d2638',
    waterColorShallow: '#3e738c',
    hasOcean: true,
    ambientHex: '#c8dcef',
    sunHex: '#e8f3ff',
    sunIntensity: 2.4,
    hazard: 'Blizzard whiteout, mountain ridges & turbulence',
    bossId: 'boss_arctic_carrier',
    bossName: 'Arctic Carrier Jet',
    unlockStars: 16,
    accentColor: '#74c0fc',
    airPool: ['interceptor', 'light_fighter', 'heavy_bomber'],
    groundPool: ['aa_turret', 'sam_launcher', 'radar_tower'],
    seaPool: ['warship'],
    missionNames: [
      'Whiteout Scramble',
      'Glacier Relay',
      'Polar Express',
      'Frostbite Intercept',
      'Silo Cracking',
      'Blizzard Watch',
      'Fjord Blockade',
      'Aurora Hunters',
      'Icebreaker Screen',
      'Permafrost Strike',
    ],
  },
  {
    id: 'neon-metropolis',
    index: 4,
    name: 'Neon Metropolis',
    subtitle: 'Night Megacity & Skyscraper Grid',
    regionRef: 'Kanto Bay Sector (35.67°N, 139.76°E)',
    lat: 35.6762,
    lon: 139.765,
    weather: 'night_haze',
    windMs: [6, -5],
    timeOfDay: 'night',
    sunElevationDeg: 8,
    sunAzimuthDeg: 310,
    skyTop: '#070d1f',
    skyHorizon: '#1c2d52',
    fogColor: '#162340',
    fogNear: 1500,
    fogFar: 9800,
    waterColorDeep: '#050c1a',
    waterColorShallow: '#13314f',
    hasOcean: true,
    ambientHex: '#6c8ec9',
    sunHex: '#9ec5ff',
    sunIntensity: 1.55,
    hazard: 'High-rise obstacle corridors & drone swarms',
    bossId: 'boss_mothership',
    bossName: 'Mega Mothership Drone',
    unlockStars: 28,
    accentColor: '#00f5d4',
    airPool: ['scout_drone', 'interceptor', 'heavy_bomber'],
    groundPool: ['substation', 'aa_turret', 'sam_launcher'],
    seaPool: ['warship'],
    missionNames: [
      'Midnight Sweep',
      'Grid Blackout',
      'Skyline Escort',
      'Swarm Protocol',
      'Tower Top Purge',
      'Neon Siege',
      'Bay Bridge Defense',
      'Phantom Traffic',
      'VIP Extraction',
      'Substation Cascade',
    ],
  },
  {
    id: 'volcanic-inferno',
    index: 5,
    name: 'Volcanic Inferno',
    subtitle: 'Caldera Magma & Orbit Edge',
    regionRef: 'Caldera Rift (19.41°N, 155.28°W)',
    lat: 19.4069,
    lon: -155.2834,
    weather: 'ash_storm',
    windMs: [18, -11],
    timeOfDay: 'volcanic',
    sunElevationDeg: 14,
    sunAzimuthDeg: 75,
    skyTop: '#160914',
    skyHorizon: '#8a2b14',
    fogColor: '#4e1d14',
    fogNear: 1300,
    fogFar: 9000,
    waterColorDeep: '#7a1904',
    waterColorShallow: '#ff5a14',
    hasOcean: true, // rendered as glowing magma sea!
    ambientHex: '#d98a6c',
    sunHex: '#ff8a47',
    sunIntensity: 2.6,
    hazard: 'Ash plumes, updrafts, laser turrets & elite aces',
    bossId: 'boss_sky_titan',
    bossName: 'The Sky Titan',
    unlockStars: 40,
    accentColor: '#ff4d2e',
    airPool: ['interceptor', 'elite_ace', 'heavy_bomber'],
    groundPool: ['laser_turret', 'sam_launcher', 'radar_tower'],
    seaPool: [],
    missionNames: [
      'Cinder Gate',
      'Magma Battery',
      'Ashfall Lifeline',
      'Ace Squadron',
      'Caldera Forge',
      'Pyroclast Stand',
      'Obsidian Spire',
      'Stratosphere Duel',
      'Orbital Relay',
      'Final Ignition',
    ],
  },
];

export const ZONES: ZoneDef[] = ZONE_TEMPLATES.map((tpl) => ({
  id: tpl.id,
  index: tpl.index,
  name: tpl.name,
  subtitle: tpl.subtitle,
  regionRef: tpl.regionRef,
  lat: tpl.lat,
  lon: tpl.lon,
  weather: tpl.weather,
  windMs: tpl.windMs,
  timeOfDay: tpl.timeOfDay,
  sunElevationDeg: tpl.sunElevationDeg,
  sunAzimuthDeg: tpl.sunAzimuthDeg,
  skyTop: tpl.skyTop,
  skyHorizon: tpl.skyHorizon,
  fogColor: tpl.fogColor,
  fogNear: tpl.fogNear,
  fogFar: tpl.fogFar,
  waterColorDeep: tpl.waterColorDeep,
  waterColorShallow: tpl.waterColorShallow,
  hasOcean: tpl.hasOcean,
  ambientHex: tpl.ambientHex,
  sunHex: tpl.sunHex,
  sunIntensity: tpl.sunIntensity,
  hazard: tpl.hazard,
  bossId: tpl.bossId,
  bossName: tpl.bossName,
  unlockStars: tpl.unlockStars,
  accentColor: tpl.accentColor,
  missions: buildZoneMissions(tpl),
}));

export function getZoneById(id: string): ZoneDef {
  return ZONES.find((z) => z.id === id) ?? ZONES[0];
}

export function getMissionById(id: string): { zone: ZoneDef; mission: MissionDef } {
  for (const zone of ZONES) {
    const mission = zone.missions.find((m) => m.id === id);
    if (mission) return { zone, mission };
  }
  return { zone: ZONES[0], mission: ZONES[0].missions[0] };
}
