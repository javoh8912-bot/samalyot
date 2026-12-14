export type ScreenId =
  | 'splash'
  | 'menu'
  | 'zones'
  | 'briefing'
  | 'hangar'
  | 'playing'
  | 'paused'
  | 'results'
  | 'shop'
  | 'settings'
  | 'achievements'
  | 'docs';

export type Language = 'en' | 'uz' | 'ru' | 'tr';

export type Difficulty = 'rookie' | 'veteran' | 'ace';

export type QualityTier = 'low' | 'medium' | 'high' | 'ultra';

export type ControlMode = 'joystick' | 'tilt';

export type UnitSystem = 'metric' | 'aviation'; // km/h+m vs kts+ft

export type UpgradeKey = 'engine' | 'armor' | 'guns' | 'missiles' | 'special';

export type SpecialId =
  | 'quick_dash'
  | 'overdrive_ab'
  | 'cloak'
  | 'carpet_bomb'
  | 'dual_salvo'
  | 'shockwave'
  | 'cluster_rain'
  | 'hover_strafe'
  | 'turret_barrage'
  | 'plasma_lance';

export interface AircraftSkin {
  id: string;
  name: string;
  primary: string;
  secondary: string;
  accent: string;
  underside: string;
  metallic: number;
  roughness: number;
  unlockCostCoins: number;
  unlockCostGems?: number;
  pattern: 'tactical' | 'camo' | 'stealth' | 'ace';
}

export interface AircraftStats {
  speed: number;      // 1-100 display rating
  agility: number;    // 1-100
  armor: number;      // 1-100
  firepower: number;  // 1-100
  special: number;    // 1-100
}

export interface AircraftDimensions {
  lengthM: number;
  wingspanM: number;
  heightM: number;
  emptyMassKg: number;
}

export interface AircraftDef {
  id: string;
  name: string;
  callsign: string;
  role: string;
  tier: number; // 1..5
  description: string;
  dimensions: AircraftDimensions;
  baseStats: AircraftStats;
  // Real-unit simulation parameters (1 unit = 1 meter)
  minSpeedMs: number;      // stall threshold
  cruiseSpeedMs: number;
  maxSpeedMs: number;
  afterburnerSpeedMs: number;
  turnRateRad: number;     // pitch/yaw base authority
  rollRateRad: number;
  maxHp: number;
  maxArmor: number;
  gunDamage: number;
  gunFireRate: number;     // rounds/sec
  missileCount: number;
  missileDamage: number;
  bombCount: number;
  bombDamage: number;
  flareCount: number;
  stealthFactor: number;   // 1 = normal, 0.5 = harder for enemies to lock
  specialId: SpecialId;
  specialName: string;
  specialDesc: string;
  specialCooldown: number; // seconds
  specialDuration: number; // seconds (0 = instant)
  unlock: {
    unlockedByDefault?: boolean;
    coins: number;
    gems: number;
    minMissionsCleared: number;
  };
  skins: AircraftSkin[];
}

export type AircraftUpgrades = Record<UpgradeKey, number>; // 1..10

export type MissionType =
  | 'dogfight'
  | 'ground_assault'
  | 'escort'
  | 'survival'
  | 'bombing_run'
  | 'boss_battle';

export type EnemyTypeId =
  | 'scout_drone'
  | 'light_fighter'
  | 'interceptor'
  | 'heavy_bomber'
  | 'attack_heli'
  | 'elite_ace'
  | 'tank'
  | 'sam_launcher'
  | 'aa_turret'
  | 'radar_tower'
  | 'laser_turret'
  | 'warship'
  | 'substation'
  | 'boss_cruiser'
  | 'boss_sand_fortress'
  | 'boss_arctic_carrier'
  | 'boss_mothership'
  | 'boss_sky_titan';

export type AIState = 'PATROL' | 'DETECT' | 'CHASE' | 'ATTACK' | 'EVADE' | 'RETREAT';

export interface EnemyDef {
  id: EnemyTypeId;
  name: string;
  domain: 'air' | 'ground' | 'sea';
  isBoss?: boolean;
  lengthM: number;
  widthM: number;
  heightM: number;
  hp: number;
  armor: number;
  speedMs: number;
  turnRate: number;
  detectRangeM: number;
  attackRangeM: number;
  fireCooldown: number;
  bulletDamage: number;
  missileDamage: number;
  usesMissiles: boolean;
  usesFlares?: boolean;
  scoreValue: number;
  coinReward: number;
  phases?: number;
  weakPointNames?: string[];
}

export interface MissionSpawn {
  type: EnemyTypeId;
  count: number;
  wave?: number;
  x?: number;
  y?: number;
  z?: number;
  headingDeg?: number;
  spreadM?: number;
  tag?: string;
}

export interface MissionDef {
  id: string;
  zoneId: string;
  index: number; // 1..11 (11 = boss)
  code: string;  // e.g. "Z1-01"
  name: string;
  type: MissionType;
  isBoss: boolean;
  briefing: string;
  objectiveLabel: string;
  parTimeSec: number;
  survivalSec?: number;
  rewardCoins: number;
  rewardGems: number;
  recommendedTier: number;
  spawns: MissionSpawn[];
  escortRoute?: Array<[number, number, number]>;
  weatherOverride?: WeatherType;
}

export type WeatherType = 'clear' | 'sandstorm' | 'blizzard' | 'night_haze' | 'ash_storm' | 'thunderstorm';

export interface ZoneDef {
  id: string;
  index: number; // 1..5
  name: string;
  subtitle: string;
  regionRef: string;
  lat: number;
  lon: number;
  weather: WeatherType;
  windMs: [number, number]; // [x, z]
  timeOfDay: 'day' | 'sunset' | 'overcast' | 'night' | 'volcanic';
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
  missions: MissionDef[];
}

export interface SettingsState {
  language: Language;
  controlMode: ControlMode;
  invertY: boolean;
  aimAssist: number;        // 0..1
  controlScale: number;     // 0.75..1.35
  showTouchControls: 'auto' | 'always' | 'never';
  vibration: boolean;
  colorblind: boolean;
  quality: QualityTier;
  batterySaver: boolean;
  units: UnitSystem;
  masterVolume: number;     // 0..1
  sfxVolume: number;        // 0..1
  musicVolume: number;      // 0..1
  showDebug: boolean;
}

export interface MissionProgress {
  cleared: boolean;
  stars: number; // 0..3
  bestScore: number;
  bestTimeSec: number;
}

export interface SaveState {
  version: number;
  coins: number;
  gems: number;
  selectedAircraftId: string;
  selectedSkins: Record<string, string>;
  unlockedAircraft: string[];
  unlockedSkins: Record<string, string[]>;
  upgrades: Record<string, AircraftUpgrades>;
  missions: Record<string, MissionProgress>;
  difficulty: Difficulty;
  totalKills: number;
  totalBossKills: number;
  totalFlightSec: number;
  totalScore: number;
  totalCoinsEarned: number;
  achievementsClaimed: string[];
  dailyLoginDay: number;       // 0..6
  dailyLoginLastDate: string;  // YYYY-MM-DD
  dailyMissionsDate: string;
  dailyMissionProgress: Record<string, number>;
  dailyMissionClaimed: string[];
  settings: SettingsState;
}

export interface HudTargetInfo {
  id: number;
  name: string;
  domain: 'air' | 'ground' | 'sea';
  isBoss: boolean;
  isAlly?: boolean;
  screenX: number; // 0..1
  screenY: number; // 0..1
  inFront: boolean;
  onScreen: boolean;
  distanceM: number;
  hpPct: number;
  isLockedTarget: boolean;
  lockProgress: number; // 0..1
  aiState?: AIState;
}

export interface RadarBlip {
  dx: number; // normalized -1..1 relative to player heading
  dy: number;
  kind: 'air' | 'ground' | 'sea' | 'boss' | 'ally' | 'missile' | 'pickup';
}

export interface HudSnapshot {
  speedMs: number;
  altitudeM: number;
  aglM: number;
  headingDeg: number;
  pitchDeg: number;
  rollDeg: number;
  gLoad: number;
  aoaDeg: number;
  throttle: number;       // 0..1
  afterburner: boolean;
  boostFuel: number;      // 0..1
  hp: number;
  maxHp: number;
  armor: number;
  maxArmor: number;
  shieldTimer: number;
  doubleDmgTimer: number;
  magnetTimer: number;
  cloakTimer: number;
  hoverTimer: number;
  gunHeat: number;        // 0..1
  gunOverheated: boolean;
  missiles: number;
  maxMissiles: number;
  bombs: number;
  maxBombs: number;
  flares: number;
  maxFlares: number;
  flareCooldown: number;
  specialCooldown: number;
  specialMaxCooldown: number;
  specialActive: number;
  specialName: string;
  incomingMissiles: number;
  stallWarning: boolean;
  boundaryWarning: boolean;
  inCloud: number;        // 0..1
  damageZones: {
    engine: number; // 1 = intact, 0 = destroyed
    wings: number;
    tail: number;
    avionics: number;
  };
  gearDown: boolean;
  cameraMode: 'chase' | 'cockpit';
  score: number;
  kills: number;
  timeSec: number;
  objectiveText: string;
  objectiveProgress: string;
  waveText?: string;
  escortHpPct?: number;
  boss?: {
    name: string;
    hpPct: number;
    phase: number;
    maxPhases: number;
    telegraph?: string;
    weakPoint?: string;
  };
  targets: HudTargetInfo[];
  ccip?: { x: number; y: number; visible: boolean };
  radar: RadarBlip[];
  radio?: { speaker: string; text: string; tone: 'info' | 'warn' | 'good' };
  hitMarker: number;      // 0..1 decay
  killFlash: number;      // 0..1 decay
  damageFlash: number;    // 0..1 decay
  debug?: {
    fps: number;
    drawCalls: number;
    triangles: number;
    x: number;
    y: number;
    z: number;
    lat: number;
    lon: number;
    airDensity: number;
    liftN: number;
    dragN: number;
    activeBullets: number;
    activeMissiles: number;
    activeParticles: number;
    activeEnemies: number;
  };
}

export interface MissionResult {
  victory: boolean;
  missionId: string;
  zoneId: string;
  stars: number;
  score: number;
  kills: number;
  timeSec: number;
  hpPct: number;
  accuracyPct: number;
  coinsEarned: number;
  gemsEarned: number;
  reason?: string;
}

export interface ValidationIssue {
  severity: 'info' | 'warn' | 'error';
  category: 'scale' | 'placement' | 'physics' | 'performance';
  target: string;
  message: string;
}
