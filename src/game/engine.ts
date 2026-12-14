import * as THREE from 'three';
import { computeCombatSpecs, getAircraftById } from '../data/aircraft';
import { DIFFICULTY_MULT, ENEMY_DEFS } from '../data/enemies';
import {
  AIState,
  AircraftDef,
  AircraftUpgrades,
  Difficulty,
  EnemyDef,
  EnemyTypeId,
  HudSnapshot,
  HudTargetInfo,
  MissionDef,
  MissionResult,
  RadarBlip,
  SettingsState,
  ValidationIssue,
  ZoneDef,
} from '../data/types';
import { QUALITY_PROFILES } from '../data/validators';
import { getZoneById } from '../data/zones';
import { AircraftRig, buildAircraftRig, updateAircraftRig } from './aircraftBuilder';
import { soundEngine } from './audio';
import { buildAllyCargoPlane, buildEnemyVisual, EnemyVisual } from './entityBuilder';
import { VfxPool } from './vfxPool';
import { buildHangarEnvironment, buildZoneWorld, BuiltWorld } from './worldBuilder';

export interface TouchInputState {
  joyX: number; // -1..1 (right)
  joyY: number; // -1..1 (up)
  gun: boolean;
  afterburner: boolean;
  brake: boolean;
}

interface Bullet {
  active: boolean;
  fromPlayer: boolean;
  mesh: THREE.Mesh;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  damage: number;
  life: number;
}

interface Missile {
  active: boolean;
  fromPlayer: boolean;
  mesh: THREE.Group;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  targetId: number; // -1 = player, -2 = ally, >=0 = enemy id
  damage: number;
  age: number;
  life: number;
  turnRate: number;
  smokeAcc: number;
  decoyed: boolean;
}

interface Bomb {
  active: boolean;
  mesh: THREE.Mesh;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  damage: number;
  radius: number;
  isCluster?: boolean;
  splitDone?: boolean;
}

interface Pickup {
  id: number;
  kind: 'health' | 'ammo' | 'shield' | 'magnet' | 'double';
  mesh: THREE.Group;
  pos: THREE.Vector3;
  age: number;
}

interface EnemyEntity {
  id: number;
  def: EnemyDef;
  visual: EnemyVisual;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  yaw: number;
  pitch: number;
  roll: number;
  hp: number;
  maxHp: number;
  state: AIState;
  stateTimer: number;
  fireTimer: number;
  missileTimer: number;
  flareTimer: number;
  patrolCenter: THREE.Vector3;
  phase: number;
  telegraphTimer: number;
  telegraphLabel: string;
  alive: boolean;
  hitFlash: number;
}

interface AllyEntity {
  visual: { root: THREE.Group; rotors: THREE.Object3D[] };
  pos: THREE.Vector3;
  hp: number;
  maxHp: number;
  route: THREE.Vector3[];
  wpIndex: number;
  alive: boolean;
}

type EngineMode = 'menu' | 'hangar' | 'mission';

const WORLD_BOUND = 6800;
const GRAVITY = 28; // arcade-tuned gravity for punchy bomb/bullet arcs

export class SkystrikeEngine {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private pmrem: THREE.PMREMGenerator;
  private envRT: THREE.WebGLRenderTarget | null = null;

  private mode: EngineMode = 'menu';
  private paused = false;
  private rafId = 0;
  private lastTs = 0;
  private elapsed = 0;
  private hudAcc = 0;
  private fpsSmooth = 60;
  private frameAccum = 0;

  private settings: SettingsState;
  private onHud: (snap: HudSnapshot) => void;
  private onResult: (res: MissionResult) => void;

  // World & Hangar
  private world: BuiltWorld | null = null;
  private hangarGroup: THREE.Group | null = null;
  private hangarRig: AircraftRig | null = null;
  private hangarYaw = 0.65;
  private hangarPitch = 0.22;
  private hangarDist = 26;
  private hangarDragging = false;
  private hangarLastX = 0;
  private hangarLastY = 0;

  // Active mission state
  private zone: ZoneDef = getZoneById('azure-coast');
  private mission: MissionDef | null = null;
  private difficulty: Difficulty = 'veteran';
  private aircraftDef: AircraftDef = getAircraftById('falcon-x1');
  private specs = computeCombatSpecs(this.aircraftDef, { engine: 1, armor: 1, guns: 1, missiles: 1, special: 1 });
  private playerRig: AircraftRig | null = null;
  private plasmaBeam: THREE.Mesh | null = null;

  private playerPos = new THREE.Vector3(0, 320, 800);
  private playerQuat = new THREE.Quaternion();
  private playerYaw = 0;
  private playerPitch = 0;
  private playerRoll = 0;
  private playerSpeed = 185;
  private throttle = 0.68;
  private boostFuel = 1;
  private afterburner = false;
  private gLoad = 1;
  private aoaDeg = 0;
  private gearProgress = 1;
  private cameraMode: 'chase' | 'cockpit' = 'chase';
  private camPos = new THREE.Vector3(0, 332, 832);
  private camLook = new THREE.Vector3(0, 320, 700);
  private shake = 0;

  private hp = 120;
  private armor = 80;
  private damageZones = { engine: 1, wings: 1, tail: 1, avionics: 1 };
  private crashing = false;
  private crashTimer = 0;
  private missionEnded = false;

  private gunHeat = 0;
  private gunOverheated = false;
  private gunTimer = 0;
  private missilesLeft = 16;
  private bombsLeft = 6;
  private flaresLeft = 8;
  private flareCooldown = 0;
  private specialCooldown = 0;
  private specialActive = 0;
  private carpetTimer = 0;
  private carpetLeft = 0;
  private turretTimer = 0;

  private shieldTimer = 0;
  private doubleDmgTimer = 0;
  private magnetTimer = 0;
  private cloakTimer = 0;
  private hoverTimer = 0;

  private lockedTargetId: number | null = null;
  private lockProgress = 0;
  private manualTargetCycle = 0;

  private score = 0;
  private kills = 0;
  private shotsFired = 0;
  private shotsHit = 0;
  private missionTime = 0;
  private currentWave = 1;
  private maxWave = 1;
  private survivalSpawnTimer = 0;
  private initialEnemyCount = 0;
  private hitMarker = 0;
  private killFlash = 0;
  private damageFlash = 0;
  private radio: { speaker: string; text: string; tone: 'info' | 'warn' | 'good'; until: number } | null = null;
  private inCloud = 0;
  private smokeAcc = 0;
  private vortexAcc = 0;
  private lastLiftN = 0;
  private lastDragN = 0;
  private lastAirDensity = 1.225;

  // Pools & Entities
  private vfx: VfxPool;
  private bullets: Bullet[] = [];
  private missiles: Missile[] = [];
  private bombs: Bomb[] = [];
  private pickups: Pickup[] = [];
  private enemies: EnemyEntity[] = [];
  private ally: AllyEntity | null = null;
  private entityGroup = new THREE.Group();
  private nextId = 1;

  // Input
  private keys = new Set<string>();
  private mouseFire = false;
  private gyro = { enabled: false, beta: 0, gamma: 0, baseBeta: 0, baseGamma: 0 };
  touchInput: TouchInputState = { joyX: 0, joyY: 0, gun: false, afterburner: false, brake: false };

  // Scratch vectors
  private tmpV1 = new THREE.Vector3();
  private tmpV2 = new THREE.Vector3();
  private tmpV3 = new THREE.Vector3();
  private tmpEuler = new THREE.Euler(0, 0, 0, 'YXZ');

  constructor(
    container: HTMLElement,
    settings: SettingsState,
    onHud: (snap: HudSnapshot) => void,
    onResult: (res: MissionResult) => void
  ) {
    this.container = container;
    this.settings = settings;
    this.onHud = onHud;
    this.onResult = onResult;

    const prof = QUALITY_PROFILES[settings.quality];
    this.renderer = new THREE.WebGLRenderer({
      antialias: settings.quality !== 'low',
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, prof.pixelRatioCap));
    this.renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.shadowMap.enabled = prof.shadows;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(
      62,
      (container.clientWidth || window.innerWidth) / Math.max(1, container.clientHeight || window.innerHeight),
      0.8,
      24000
    );

    // Subtle procedural environment reflection for realistic PBR aircraft & glass
    this.pmrem = new THREE.PMREMGenerator(this.renderer);
    this.buildEnvMap('#8ec5f0', '#2b3e54');

    this.vfx = new VfxPool(prof.particlePool);
    this.scene.add(this.vfx.group);
    this.scene.add(this.entityGroup);
    this.initProjectilePools();

    this.bindEvents();
    this.enterMenuFlyby('falcon-x1', 'std');

    this.lastTs = performance.now();
    this.loop(this.lastTs);
  }

  private buildEnvMap(topHex: string, botHex: string): void {
    const envScene = new THREE.Scene();
    const geo = new THREE.SphereGeometry(20, 16, 12);
    const mat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      uniforms: {
        uTop: { value: new THREE.Color(topHex) },
        uBot: { value: new THREE.Color(botHex) },
      },
      vertexShader: 'varying vec3 vP; void main(){ vP=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
      fragmentShader: 'uniform vec3 uTop; uniform vec3 uBot; varying vec3 vP; void main(){ float h=clamp(normalize(vP).y*0.5+0.5,0.0,1.0); gl_FragColor=vec4(mix(uBot,uTop,h),1.0); }',
    });
    envScene.add(new THREE.Mesh(geo, mat));
    if (this.envRT) this.envRT.dispose();
    this.envRT = this.pmrem.fromScene(envScene, 0.04);
    this.scene.environment = this.envRT.texture;
    geo.dispose();
    mat.dispose();
  }

  private initProjectilePools(): void {
    const bGeo = new THREE.BoxGeometry(0.32, 0.32, 7.5);
    const bMatPlayer = new THREE.MeshBasicMaterial({ color: '#ffe066' });
    const bMatEnemy = new THREE.MeshBasicMaterial({ color: '#ff4d4d' });
    for (let i = 0; i < 120; i++) {
      const mesh = new THREE.Mesh(bGeo, i < 80 ? bMatPlayer : bMatEnemy);
      mesh.visible = false;
      this.entityGroup.add(mesh);
      this.bullets.push({ active: false, fromPlayer: true, mesh, pos: new THREE.Vector3(), vel: new THREE.Vector3(), damage: 10, life: 0 });
    }

    const mBodyGeo = new THREE.CylinderGeometry(0.18, 0.18, 3.6, 8);
    mBodyGeo.rotateX(Math.PI / 2);
    const mTipGeo = new THREE.ConeGeometry(0.18, 0.65, 8);
    mTipGeo.rotateX(-Math.PI / 2);
    for (let i = 0; i < 42; i++) {
      const g = new THREE.Group();
      g.add(new THREE.Mesh(mBodyGeo, new THREE.MeshBasicMaterial({ color: '#f1f5f9' })));
      const tip = new THREE.Mesh(mTipGeo, new THREE.MeshBasicMaterial({ color: '#ff6a1a' }));
      tip.position.z = -2.1;
      g.add(tip);
      const flame = new THREE.Mesh(new THREE.ConeGeometry(0.28, 2.4, 6), new THREE.MeshBasicMaterial({ color: '#ffd166', transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending }));
      flame.rotation.x = Math.PI / 2;
      flame.position.z = 2.8;
      g.add(flame);
      g.visible = false;
      this.entityGroup.add(g);
      this.missiles.push({ active: false, fromPlayer: true, mesh: g, pos: new THREE.Vector3(), vel: new THREE.Vector3(), targetId: -99, damage: 90, age: 0, life: 7, turnRate: 2.8, smokeAcc: 0, decoyed: false });
    }

    const bombGeo = new THREE.CapsuleGeometry(0.32, 1.8, 5, 8);
    bombGeo.rotateX(Math.PI / 2);
    const bombMat = new THREE.MeshStandardMaterial({ color: '#3b4433', roughness: 0.6 });
    for (let i = 0; i < 32; i++) {
      const mesh = new THREE.Mesh(bombGeo, bombMat);
      mesh.visible = false;
      this.entityGroup.add(mesh);
      this.bombs.push({ active: false, mesh, pos: new THREE.Vector3(), vel: new THREE.Vector3(), damage: 200, radius: 75 });
    }
  }

  applySettings(settings: SettingsState): void {
    const qualityChanged = this.settings.quality !== settings.quality;
    this.settings = settings;
    soundEngine.setVolumes(settings.masterVolume, settings.sfxVolume, settings.musicVolume);
    if (qualityChanged) {
      const prof = QUALITY_PROFILES[settings.quality];
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, prof.pixelRatioCap));
      this.renderer.shadowMap.enabled = prof.shadows;
    }
  }

  private clearWorld(): void {
    if (this.world) {
      this.scene.remove(this.world.group);
      this.world.dispose();
      this.world = null;
    }
    if (this.hangarGroup) {
      this.scene.remove(this.hangarGroup);
      this.hangarGroup = null;
    }
    if (this.hangarRig) {
      this.scene.remove(this.hangarRig.root);
      this.hangarRig = null;
    }
    if (this.playerRig) {
      this.scene.remove(this.playerRig.root);
      this.playerRig = null;
    }
    if (this.plasmaBeam) {
      this.scene.remove(this.plasmaBeam);
      this.plasmaBeam = null;
    }
    for (const e of this.enemies) this.entityGroup.remove(e.visual.root);
    this.enemies = [];
    if (this.ally) {
      this.entityGroup.remove(this.ally.visual.root);
      this.ally = null;
    }
    for (const p of this.pickups) this.entityGroup.remove(p.mesh);
    this.pickups = [];
    for (const b of this.bullets) { b.active = false; b.mesh.visible = false; }
    for (const m of this.missiles) { m.active = false; m.mesh.visible = false; }
    for (const b of this.bombs) { b.active = false; b.mesh.visible = false; }
    this.vfx.clear();
  }

  enterMenuFlyby(aircraftId: string, skinId: string): void {
    this.clearWorld();
    this.mode = 'menu';
    this.paused = false;
    soundEngine.setEngineActive(false);
    soundEngine.setZoneMusic(1);

    const z = getZoneById('azure-coast');
    this.zone = z;
    this.scene.background = null;
    this.scene.fog = new THREE.Fog(z.fogColor, z.fogNear, z.fogFar);
    this.buildEnvMap(z.skyHorizon, z.waterColorDeep);
    this.world = buildZoneWorld(z, this.settings.quality);
    this.scene.add(this.world.group);

    const ac = getAircraftById(aircraftId);
    const skin = ac.skins.find((s) => s.id === skinId) ?? ac.skins[0];
    this.playerRig = buildAircraftRig(ac, skin);
    this.scene.add(this.playerRig.root);
  }

  enterHangar(aircraftId: string, skinId: string): void {
    this.clearWorld();
    this.mode = 'hangar';
    this.paused = false;
    soundEngine.setEngineActive(false);
    this.scene.fog = new THREE.Fog('#0a1422', 45, 130);
    this.scene.background = new THREE.Color('#091320');
    this.buildEnvMap('#a6c8e8', '#1b2636');
    this.hangarGroup = buildHangarEnvironment();
    this.scene.add(this.hangarGroup);
    this.setHangarAircraft(aircraftId, skinId);
  }

  setHangarAircraft(aircraftId: string, skinId: string): void {
    if (this.mode !== 'hangar') return;
    if (this.hangarRig) this.scene.remove(this.hangarRig.root);
    const ac = getAircraftById(aircraftId);
    const skin = ac.skins.find((s) => s.id === skinId) ?? ac.skins[0];
    this.hangarRig = buildAircraftRig(ac, skin);
    const liftY = ac.id === 'titan-gunship' ? 3.4 : 2.05;
    this.hangarRig.root.position.set(0, liftY, 0);
    this.scene.add(this.hangarRig.root);
    this.hangarDist = Math.max(22, ac.dimensions.wingspanM * 1.45);
  }

  startMission(
    zone: ZoneDef,
    mission: MissionDef,
    aircraftId: string,
    skinId: string,
    upgrades: AircraftUpgrades,
    difficulty: Difficulty
  ): void {
    this.clearWorld();
    this.mode = 'mission';
    this.paused = false;
    this.missionEnded = false;
    this.crashing = false;
    this.crashTimer = 0;

    this.zone = zone;
    this.mission = mission;
    this.difficulty = difficulty;
    this.aircraftDef = getAircraftById(aircraftId);
    this.specs = computeCombatSpecs(this.aircraftDef, upgrades);

    this.scene.background = null;
    this.scene.fog = new THREE.Fog(zone.fogColor, zone.fogNear, zone.fogFar);
    this.buildEnvMap(zone.skyHorizon, zone.timeOfDay === 'night' ? '#0a1528' : '#2a3d52');
    this.world = buildZoneWorld(zone, this.settings.quality);
    this.scene.add(this.world.group);

    const skin = this.aircraftDef.skins.find((s) => s.id === skinId) ?? this.aircraftDef.skins[0];
    this.playerRig = buildAircraftRig(this.aircraftDef, skin);
    this.scene.add(this.playerRig.root);

    // Plasma lance beam (Aurora Zero)
    const beamGeo = new THREE.CylinderGeometry(1.4, 2.2, 1600, 10, 1, true);
    beamGeo.rotateX(Math.PI / 2);
    beamGeo.translate(0, 0, -805);
    this.plasmaBeam = new THREE.Mesh(
      beamGeo,
      new THREE.MeshBasicMaterial({ color: '#5ef2ff', transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false })
    );
    this.plasmaBeam.visible = false;
    this.playerRig.root.add(this.plasmaBeam);

    // Spawn player cleanly above southern approach facing north (-Z)
    this.playerPos.set(0, zone.id === 'neon-metropolis' ? 360 : 300, 950);
    this.playerYaw = 0;
    this.playerPitch = 0.02;
    this.playerRoll = 0;
    this.playerSpeed = this.specs.cruiseSpeedMs;
    this.throttle = 0.68;
    this.boostFuel = 1;
    this.afterburner = false;
    this.gearProgress = 0.85; // retracts cleanly right after launch!
    this.gLoad = 1;
    this.shake = 0;

    this.hp = this.specs.maxHp;
    this.armor = this.specs.maxArmor;
    this.damageZones = { engine: 1, wings: 1, tail: 1, avionics: 1 };
    this.gunHeat = 0;
    this.gunOverheated = false;
    this.missilesLeft = this.specs.missileCount;
    this.bombsLeft = this.specs.bombCount;
    this.flaresLeft = this.specs.flareCount;
    this.flareCooldown = 0;
    this.specialCooldown = 0;
    this.specialActive = 0;
    this.carpetLeft = 0;
    this.shieldTimer = 0;
    this.doubleDmgTimer = 0;
    this.magnetTimer = 0;
    this.cloakTimer = 0;
    this.hoverTimer = 0;

    this.lockedTargetId = null;
    this.lockProgress = 0;
    this.score = 0;
    this.kills = 0;
    this.shotsFired = 0;
    this.shotsHit = 0;
    this.missionTime = 0;
    this.currentWave = 1;
    this.maxWave = Math.max(1, ...mission.spawns.map((s) => s.wave ?? 1));
    this.survivalSpawnTimer = 14;
    this.initialEnemyCount = mission.spawns.reduce((s, sp) => s + sp.count, 0);

    this.spawnWave(1);

    // Escort ally cargo plane
    if (mission.type === 'escort' && mission.escortRoute && mission.escortRoute.length > 0) {
      const vis = buildAllyCargoPlane();
      const route = mission.escortRoute.map(([x, y, z]) => new THREE.Vector3(x, y, z));
      vis.root.position.copy(route[0]);
      this.entityGroup.add(vis.root);
      this.ally = { visual: vis, pos: route[0].clone(), hp: 420, maxHp: 420, route, wpIndex: 1, alive: true };
    }

    // Seed two helpful tactical pickups ahead
    this.spawnPickup('ammo', new THREE.Vector3(260, 290, -800));
    this.spawnPickup('health', new THREE.Vector3(-280, 310, -1400));

    this.camPos.set(0, this.playerPos.y + 10, this.playerPos.z + 36);
    this.camLook.set(0, this.playerPos.y, this.playerPos.z - 120);

    soundEngine.setZoneMusic(zone.index);
    soundEngine.setEngineActive(true);
    this.pushRadio('AWACS HORIZON', `${this.aircraftDef.callsign}, cleared hot. ${mission.objectiveLabel}.`, 'info');
  }

  revivePlayer(): void {
    if (this.mode !== 'mission') return;
    this.missionEnded = false;
    this.crashing = false;
    this.crashTimer = 0;
    this.hp = this.specs.maxHp;
    this.armor = this.specs.maxArmor;
    this.damageZones = { engine: 1, wings: 1, tail: 1, avionics: 1 };
    this.missilesLeft = Math.max(this.missilesLeft, Math.ceil(this.specs.missileCount * 0.6));
    this.flaresLeft = Math.max(this.flaresLeft, 4);
    this.playerPos.y = Math.max(320, (this.world?.getHeight(this.playerPos.x, this.playerPos.z) ?? 0) + 220);
    this.playerPitch = 0.05;
    this.playerRoll = 0;
    this.playerSpeed = this.specs.cruiseSpeedMs;
    this.shieldTimer = 4.0;
    this.paused = false;
    soundEngine.setEngineActive(true);
    this.pushRadio('AWACS HORIZON', 'Backup systems online! Back in the fight, Vanguard!', 'good');
  }

  setPaused(p: boolean): void {
    this.paused = p;
    soundEngine.setEngineActive(!p && this.mode === 'mission');
  }

  toggleCamera(): void {
    this.cameraMode = this.cameraMode === 'chase' ? 'cockpit' : 'chase';
  }

  cycleTarget(): void {
    const alive = this.enemies.filter((e) => e.alive);
    if (alive.length === 0) return;
    this.manualTargetCycle = (this.manualTargetCycle + 1) % alive.length;
    this.lockedTargetId = alive[this.manualTargetCycle].id;
    this.lockProgress = 0.15;
  }

  private pushRadio(speaker: string, text: string, tone: 'info' | 'warn' | 'good'): void {
    this.radio = { speaker, text, tone, until: this.elapsed + 4.8 };
    soundEngine.playRadioClick();
  }

  private spawnWave(wave: number): void {
    if (!this.mission || !this.world) return;
    const dMult = DIFFICULTY_MULT[this.difficulty];
    let seed = wave * 733 + this.mission.index * 97;

    for (const sp of this.mission.spawns) {
      if ((sp.wave ?? 1) !== wave) continue;
      const def = ENEMY_DEFS[sp.type];
      for (let i = 0; i < sp.count; i++) {
        seed += 37;
        this.spawnEnemy(def, sp.x ?? 0, sp.y ?? 340, sp.z ?? -1800, sp.spreadM ?? 600, seed, dMult.hp);
      }
    }
    if (wave > 1) {
      this.pushRadio('AWACS HORIZON', `Bandits inbound! Wave ${wave} on radar.`, 'warn');
    }
  }

  private spawnEnemy(def: EnemyDef, cx: number, cy: number, cz: number, spread: number, seed: number, hpMult: number): void {
    if (!this.world) return;
    const pos = new THREE.Vector3();
    if (def.domain === 'sea') {
      const [sx, sz] = this.world.findSeaPoint(cx, cz, spread, seed);
      pos.set(sx, 0, sz);
    } else if (def.domain === 'ground') {
      const [lx, ly, lz] = this.world.findLandPoint(cx, cz, spread, seed);
      pos.set(lx, ly, lz);
    } else {
      const ang = (seed * 1.618) % (Math.PI * 2);
      const rad = spread * (0.25 + ((seed % 100) / 100) * 0.75);
      const x = cx + Math.cos(ang) * rad;
      const z = cz + Math.sin(ang) * rad;
      const minY = Math.max(120, this.world.getHeight(x, z) + 95);
      pos.set(x, Math.max(minY, cy + ((seed % 7) - 3) * 28), z);
    }

    const visual = buildEnemyVisual(def.id);
    visual.root.position.copy(pos);
    this.entityGroup.add(visual.root);

    const maxHp = Math.round((def.hp + def.armor * 0.5) * hpMult);
    this.enemies.push({
      id: this.nextId++,
      def,
      visual,
      pos,
      vel: new THREE.Vector3(0, 0, def.speedMs),
      yaw: Math.PI, // face toward player
      pitch: 0,
      roll: 0,
      hp: maxHp,
      maxHp,
      state: 'PATROL',
      stateTimer: 1 + (seed % 5) * 0.4,
      fireTimer: 1.5 + Math.random() * 1.8,
      missileTimer: 3.5 + Math.random() * 3.5,
      flareTimer: 0,
      patrolCenter: pos.clone(),
      phase: 1,
      telegraphTimer: 0,
      telegraphLabel: '',
      alive: true,
      hitFlash: 0,
    });
  }

  private spawnPickup(kind: Pickup['kind'], pos: THREE.Vector3): void {
    const colorMap = {
      health: '#42f59b',
      ammo: '#ffd166',
      shield: '#38d9ff',
      magnet: '#c77dff',
      double: '#ff6a1a',
    };
    const g = new THREE.Group();
    const core = new THREE.Mesh(
      new THREE.OctahedronGeometry(7, 0),
      new THREE.MeshBasicMaterial({ color: colorMap[kind] })
    );
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(11, 0.9, 6, 18),
      new THREE.MeshBasicMaterial({ color: colorMap[kind], transparent: true, opacity: 0.75 })
    );
    g.add(core, ring);
    g.position.copy(pos);
    this.entityGroup.add(g);
    this.pickups.push({ id: this.nextId++, kind, mesh: g, pos: pos.clone(), age: 0 });
  }

  // --- Player Weapon Actions (callable by keyboard, gamepad, or touch UI) ---
  fireMissile(): void {
    if (this.mode !== 'mission' || this.paused || this.crashing || this.missionEnded) return;
    if (this.missilesLeft <= 0) return;
    const target = this.enemies.find((e) => e.alive && e.id === this.lockedTargetId);
    const hasLock = Boolean(target && this.lockProgress >= 0.95);
    if (!hasLock) {
      // Allow dumbfire? No, prompt says lock-on required, give crisp feedback if close
      if (target && this.lockProgress > 0.25) {
        this.pushRadio('HUD', 'Hold target in reticle to complete lock.', 'info');
      }
      return;
    }
    this.missilesLeft--;
    this.shotsFired++;
    this.launchMissile(true, this.playerPos, this.getForward(), target!.id, this.specs.missileDamage * (this.doubleDmgTimer > 0 ? 2 : 1));
    soundEngine.playMissile();
    this.vibrate(25);
  }

  dropBomb(): void {
    if (this.mode !== 'mission' || this.paused || this.crashing || this.missionEnded) return;
    if (this.bombsLeft <= 0) return;
    this.bombsLeft--;
    this.spawnBomb(this.playerPos, this.getForward().multiplyScalar(this.playerSpeed * 0.85), this.specs.bombDamage * (this.doubleDmgTimer > 0 ? 2 : 1), 85, false);
    soundEngine.playMissile();
    this.vibrate(20);
  }

  deployFlare(): void {
    if (this.mode !== 'mission' || this.paused || this.crashing || this.missionEnded) return;
    if (this.flaresLeft <= 0 || this.flareCooldown > 0) return;
    this.flaresLeft--;
    this.flareCooldown = 2.6;
    soundEngine.playFlare();
    this.vibrate(30);

    // Eject bright decoy flare cluster & break incoming missiles
    for (let i = 0; i < 8; i++) {
      this.vfx.spawn({
        x: this.playerPos.x + (Math.random() - 0.5) * 6,
        y: this.playerPos.y - 2,
        z: this.playerPos.z + (Math.random() - 0.5) * 6,
        vx: (Math.random() - 0.5) * 55,
        vy: -18 - Math.random() * 25,
        vz: (Math.random() - 0.5) * 55,
        color: '#fff3b0',
        life: 1.8,
        startScale: 9,
        endScale: 3,
        alpha: 1,
        gravity: -14,
        additive: true,
      });
    }
    for (const m of this.missiles) {
      if (m.active && !m.fromPlayer && m.targetId === -1 && m.pos.distanceTo(this.playerPos) < 1200) {
        m.decoyed = true;
        m.targetId = -99;
      }
    }
  }

  triggerSpecial(): void {
    if (this.mode !== 'mission' || this.paused || this.crashing || this.missionEnded) return;
    if (this.specialCooldown > 0) return;
    this.specialCooldown = this.specs.specialCooldown;
    this.specialActive = this.specs.specialDuration;
    soundEngine.playSpecial();
    this.vibrate(55);

    const id = this.aircraftDef.specialId;
    const dmgMult = this.specs.specialPower * (this.doubleDmgTimer > 0 ? 2 : 1);

    if (id === 'quick_dash') {
      this.playerSpeed = this.specs.afterburnerSpeedMs * 1.42;
      this.shieldTimer = Math.max(this.shieldTimer, 1.0);
      this.vfx.spawnShockwave(this.playerPos, 70, '#38d9ff', 0.45);
      for (const m of this.missiles) {
        if (m.active && !m.fromPlayer && m.targetId === -1 && m.pos.distanceTo(this.playerPos) < 900) m.decoyed = true;
      }
    } else if (id === 'overdrive_ab') {
      this.boostFuel = 1;
    } else if (id === 'cloak') {
      this.cloakTimer = this.specs.specialDuration;
      for (const m of this.missiles) {
        if (m.active && !m.fromPlayer && m.targetId === -1) m.decoyed = true;
      }
    } else if (id === 'carpet_bomb') {
      this.carpetLeft = 8;
      this.carpetTimer = 0;
    } else if (id === 'dual_salvo') {
      const fwd = this.getForward();
      const cands = this.enemies
        .filter((e) => e.alive && e.pos.distanceTo(this.playerPos) < 3200)
        .sort((a, b) => a.pos.distanceTo(this.playerPos) - b.pos.distanceTo(this.playerPos));
      for (let i = 0; i < 4; i++) {
        const tgt = cands[i % Math.max(1, cands.length)];
        this.launchMissile(true, this.playerPos, fwd, tgt ? tgt.id : -99, this.specs.missileDamage * 0.9 * dmgMult);
      }
      soundEngine.playMissile();
    } else if (id === 'shockwave') {
      this.vfx.spawnShockwave(this.playerPos, 460, '#38d9ff', 0.75);
      this.shake = Math.max(this.shake, 1.0);
      for (const e of this.enemies) {
        if (e.alive && e.pos.distanceTo(this.playerPos) < 620) {
          this.damageEnemy(e, 145 * dmgMult);
        }
      }
      for (const m of this.missiles) {
        if (m.active && !m.fromPlayer && m.pos.distanceTo(this.playerPos) < 680) {
          m.active = false;
          m.mesh.visible = false;
          this.vfx.spawnExplosion(m.pos, 0.45);
        }
      }
    } else if (id === 'cluster_rain') {
      const fwd = this.getForward().multiplyScalar(this.playerSpeed * 0.8);
      for (let i = -1; i <= 1; i++) {
        const v = fwd.clone().add(new THREE.Vector3(i * 22, -6, 0));
        this.spawnBomb(this.playerPos, v, this.specs.bombDamage * 0.75 * dmgMult, 95, true);
      }
    } else if (id === 'hover_strafe') {
      this.hoverTimer = this.specs.specialDuration;
      this.gunHeat = 0;
      this.gunOverheated = false;
    } else if (id === 'turret_barrage') {
      this.turretTimer = 0;
    } else if (id === 'plasma_lance') {
      if (this.plasmaBeam) this.plasmaBeam.visible = true;
    }

    this.pushRadio(this.aircraftDef.callsign, `${this.aircraftDef.specialName} engaged!`, 'good');
  }

  private getForward(out = new THREE.Vector3()): THREE.Vector3 {
    return out.set(0, 0, -1).applyQuaternion(this.playerQuat).normalize();
  }

  private spawnBullet(fromPlayer: boolean, origin: THREE.Vector3, dir: THREE.Vector3, speed: number, damage: number): void {
    const start = fromPlayer ? 0 : 80;
    const end = fromPlayer ? 80 : 120;
    let slot: Bullet | null = null;
    for (let i = start; i < end; i++) {
      if (!this.bullets[i].active) { slot = this.bullets[i]; break; }
    }
    if (!slot) slot = this.bullets[start];
    slot.active = true;
    slot.fromPlayer = fromPlayer;
    slot.pos.copy(origin);
    slot.vel.copy(dir).normalize().multiplyScalar(speed);
    slot.damage = damage;
    slot.life = fromPlayer ? 1.55 : 2.2;
    slot.mesh.position.copy(origin);
    slot.mesh.lookAt(this.tmpV3.copy(origin).add(slot.vel));
    slot.mesh.visible = true;
  }

  private launchMissile(fromPlayer: boolean, origin: THREE.Vector3, dir: THREE.Vector3, targetId: number, damage: number): void {
    const slot = this.missiles.find((m) => !m.active) ?? this.missiles[0];
    slot.active = true;
    slot.fromPlayer = fromPlayer;
    slot.pos.copy(origin).addScaledVector(dir, 10);
    slot.pos.y -= fromPlayer ? 2.2 : 0;
    slot.vel.copy(dir).normalize().multiplyScalar(fromPlayer ? 340 : 250);
    slot.targetId = targetId;
    slot.damage = damage;
    slot.age = 0;
    slot.life = fromPlayer ? 7.5 : 8.5;
    slot.turnRate = fromPlayer ? 3.8 : 2.1 * DIFFICULTY_MULT[this.difficulty].accuracy;
    slot.smokeAcc = 0;
    slot.decoyed = false;
    slot.mesh.position.copy(slot.pos);
    slot.mesh.visible = true;
  }

  private spawnBomb(origin: THREE.Vector3, vel: THREE.Vector3, damage: number, radius: number, isCluster: boolean): void {
    const slot = this.bombs.find((b) => !b.active) ?? this.bombs[0];
    slot.active = true;
    slot.pos.copy(origin);
    slot.pos.y -= 2.5;
    slot.vel.copy(vel);
    slot.damage = damage;
    slot.radius = radius;
    slot.isCluster = isCluster;
    slot.splitDone = false;
    slot.mesh.position.copy(slot.pos);
    slot.mesh.visible = true;
  }

  private damageEnemy(e: EnemyEntity, amount: number): void {
    if (!e.alive) return;
    e.hp -= amount;
    e.hitFlash = 0.14;
    this.hitMarker = 1.0;

    // Boss phase transition feedback
    if (e.def.isBoss && e.def.phases && e.hp > 0) {
      const pct = e.hp / e.maxHp;
      const newPhase = Math.min(e.def.phases, Math.floor((1 - pct) * e.def.phases) + 1);
      if (newPhase > e.phase) {
        e.phase = newPhase;
        this.vfx.spawnExplosion(e.pos.clone().add(new THREE.Vector3(0, 18, 0)), 2.2);
        this.shake = Math.max(this.shake, 1.3);
        soundEngine.playExplosion(e.pos.distanceTo(this.playerPos), 1.4);
        const wp = e.def.weakPointNames?.[newPhase - 1] ?? 'Core';
        this.pushRadio('AWACS HORIZON', `Boss entering Phase ${newPhase}! Target the ${wp}!`, 'warn');
      }
    }

    if (e.hp <= 0) {
      e.alive = false;
      e.visual.root.visible = false;
      this.kills++;
      this.killFlash = 1.0;
      this.score += e.def.scoreValue;
      const scale = e.def.isBoss ? 3.8 : e.def.domain === 'sea' ? 2.4 : e.def.id === 'heavy_bomber' ? 2.0 : 1.15;
      this.vfx.spawnExplosion(e.pos, scale, e.def.domain === 'sea');
      soundEngine.playExplosion(e.pos.distanceTo(this.playerPos), scale * 0.7);
      this.shake = Math.max(this.shake, Math.min(1.6, scale * 0.45));
      this.vibrate(e.def.isBoss ? 140 : 35);

      // Power grid effect in Neon Metropolis!
      if (e.def.id === 'substation' && this.world && this.world.districtMaterials.length > 0) {
        for (const m of this.world.districtMaterials) {
          m.emissiveIntensity = Math.max(0.08, m.emissiveIntensity * 0.45);
        }
        this.pushRadio('AWACS HORIZON', 'Substation offline — city district lights dropping!', 'good');
      }

      // Chance to drop pickup
      if (!e.def.isBoss && Math.random() < 0.42) {
        const kinds: Pickup['kind'][] = ['health', 'ammo', 'shield', 'magnet', 'double'];
        const k = kinds[Math.floor(Math.random() * kinds.length)];
        const dropPos = e.pos.clone();
        dropPos.y = Math.max(dropPos.y, (this.world?.getHeight(dropPos.x, dropPos.z) ?? 0) + 75);
        this.spawnPickup(k, dropPos);
      }

      if (e.def.isBoss) {
        this.pushRadio('AWACS HORIZON', `SPLASH! ${e.def.name} neutralized!`, 'good');
      }
    }
  }

  private damagePlayer(amount: number, source = 'combat'): void {
    if (this.crashing || this.missionEnded || this.shieldTimer > 0) return;
    let rem = amount;
    if (this.armor > 0) {
      const absorbed = Math.min(this.armor, rem * 0.65);
      this.armor -= absorbed;
      rem -= absorbed;
    }
    this.hp = Math.max(0, this.hp - rem);
    this.damageFlash = Math.min(1, this.damageFlash + 0.55);
    this.shake = Math.max(this.shake, Math.min(1.4, amount * 0.04));
    this.vibrate(45);

    // Realistic subsystem damage zone degradation
    if (amount >= 10) {
      const r = Math.random();
      const hit = Math.min(0.32, amount / 140);
      if (r < 0.28) this.damageZones.engine = Math.max(0.35, this.damageZones.engine - hit);
      else if (r < 0.56) this.damageZones.wings = Math.max(0.35, this.damageZones.wings - hit);
      else if (r < 0.8) this.damageZones.tail = Math.max(0.4, this.damageZones.tail - hit);
      else this.damageZones.avionics = Math.max(0.4, this.damageZones.avionics - hit);
    }

    if (this.hp <= 0) {
      this.crashing = true;
      this.crashTimer = 2.0;
      this.vfx.spawnExplosion(this.playerPos, 1.8);
      soundEngine.playExplosion(10, 1.2);
      this.pushRadio('AWACS HORIZON', source === 'terrain' ? 'Terrain impact! Eject, eject!' : 'Vanguard is down! Eject!', 'warn');
    }
  }

  private vibrate(ms: number): void {
    if (this.settings.vibration && typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      try { navigator.vibrate(ms); } catch { /* ignore */ }
    }
  }

  // --- Main Loop ---
  private loop = (ts: number): void => {
    this.rafId = requestAnimationFrame(this.loop);
    const rawDt = Math.min(0.05, Math.max(0.001, (ts - this.lastTs) / 1000));
    this.lastTs = ts;

    // Battery saver 30 FPS cap
    if (this.settings.batterySaver) {
      this.frameAccum += rawDt;
      if (this.frameAccum < 1 / 31) return;
      this.frameAccum = 0;
    }

    this.fpsSmooth = this.fpsSmooth * 0.92 + (1 / rawDt) * 0.08;
    if (!this.paused) {
      this.elapsed += rawDt;
      if (this.mode === 'menu') this.updateMenuFlyby(rawDt);
      else if (this.mode === 'hangar') this.updateHangar(rawDt);
      else if (this.mode === 'mission') this.updateMission(rawDt);
    }

    this.renderer.render(this.scene, this.camera);
  };

  private updateMenuFlyby(dt: number): void {
    if (!this.world || !this.playerRig) return;
    const t = this.elapsed * 0.14;
    const px = Math.sin(t) * 1450;
    const pz = -1200 + Math.cos(t) * 1350;
    const py = 260 + Math.sin(t * 2.1) * 38;
    const nx = Math.sin(t + 0.03) * 1450;
    const nz = -1200 + Math.cos(t + 0.03) * 1350;
    this.playerRig.root.position.set(px, py, pz);
    // Aircraft nose faces local -Z; orient forward vector along flight path
    this.playerRig.root.lookAt(px - (nx - px), py - Math.cos(t * 2.1) * 6, pz - (nz - pz));
    this.playerRig.body.rotation.z = -0.42 + Math.sin(t * 1.5) * 0.08;

    updateAircraftRig(this.playerRig, {
      time: this.elapsed,
      pitchInput: 0.08,
      rollInput: -0.25,
      yawInput: 0,
      throttle: 0.78,
      afterburner: Math.sin(this.elapsed * 0.5) > 0.35,
      braking: false,
      gearProgress: 0,
      missilesLeft: 6,
      bombsLeft: 4,
    });

    const camAngle = t - 0.18;
    this.camera.position.set(
      px + Math.cos(camAngle * 1.6) * 28,
      py + 7 + Math.sin(this.elapsed * 0.4) * 3,
      pz + Math.sin(camAngle * 1.6) * 28
    );
    this.camera.lookAt(px, py, pz);
    this.camera.fov = 54;
    this.camera.updateProjectionMatrix();
    this.world.update(this.elapsed, dt, this.playerRig.root.position);
  }

  private updateHangar(_dt: number): void {
    if (!this.hangarRig) return;
    if (!this.hangarDragging) {
      this.hangarYaw += 0.0032;
    }
    const cx = Math.sin(this.hangarYaw) * Math.cos(this.hangarPitch) * this.hangarDist;
    const cy = Math.max(1.8, 3.2 + Math.sin(this.hangarPitch) * this.hangarDist);
    const cz = Math.cos(this.hangarYaw) * Math.cos(this.hangarPitch) * this.hangarDist;
    this.camera.position.set(cx, cy, cz);
    this.camera.lookAt(0, 2.4, 0);
    this.camera.fov = 44;
    this.camera.updateProjectionMatrix();

    // Subtle animated pre-flight control-surface check
    updateAircraftRig(this.hangarRig, {
      time: this.elapsed,
      pitchInput: Math.sin(this.elapsed * 1.2) * 0.35,
      rollInput: Math.cos(this.elapsed * 0.9) * 0.35,
      yawInput: Math.sin(this.elapsed * 0.7) * 0.25,
      throttle: 0.18,
      afterburner: false,
      braking: false,
      gearProgress: 1,
      missilesLeft: 6,
      bombsLeft: 4,
    });
  }

  private readInputs() {
    let steerX = this.touchInput.joyX;
    let steerY = this.touchInput.joyY;
    let yaw = 0;
    let gun = this.touchInput.gun || this.mouseFire || this.keys.has('Space');
    let ab = this.touchInput.afterburner || this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');
    let brake = this.touchInput.brake || this.keys.has('ControlLeft') || this.keys.has('KeyZ');

    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) steerX -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) steerX += 1;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) steerY += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) steerY -= 1;
    if (this.keys.has('KeyQ')) yaw += 1;
    if (this.keys.has('KeyE')) yaw -= 1;

    // Tilt/Gyro mode
    if (this.settings.controlMode === 'tilt' && this.gyro.enabled) {
      steerX += THREE.MathUtils.clamp((this.gyro.gamma - this.gyro.baseGamma) / 28, -1, 1);
      steerY += THREE.MathUtils.clamp(-(this.gyro.beta - this.gyro.baseBeta) / 24, -1, 1);
    }

    // Gamepad API
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    const gp = pads[0];
    if (gp) {
      if (Math.abs(gp.axes[0]) > 0.12) steerX += gp.axes[0];
      if (Math.abs(gp.axes[1]) > 0.12) steerY -= gp.axes[1];
      if (gp.buttons[7]?.pressed || gp.buttons[0]?.pressed) gun = true;
      if (gp.buttons[5]?.pressed) ab = true;
      if (gp.buttons[6]?.pressed) brake = true;
    }

    steerX = THREE.MathUtils.clamp(steerX, -1, 1);
    steerY = THREE.MathUtils.clamp(steerY, -1, 1);
    if (this.settings.invertY) steerY = -steerY;

    return { steerX, steerY, yaw, gun, ab, brake };
  }

  private updateMission(dt: number): void {
    if (!this.world || !this.playerRig || !this.mission) return;
    if (!this.missionEnded) this.missionTime += dt;

    // Decay timers
    this.hitMarker = Math.max(0, this.hitMarker - dt * 4.5);
    this.killFlash = Math.max(0, this.killFlash - dt * 2.4);
    this.damageFlash = Math.max(0, this.damageFlash - dt * 2.2);
    this.shake = Math.max(0, this.shake - dt * 2.6);
    this.flareCooldown = Math.max(0, this.flareCooldown - dt);
    this.specialCooldown = Math.max(0, this.specialCooldown - dt);
    this.specialActive = Math.max(0, this.specialActive - dt);
    this.shieldTimer = Math.max(0, this.shieldTimer - dt);
    this.doubleDmgTimer = Math.max(0, this.doubleDmgTimer - dt);
    this.magnetTimer = Math.max(0, this.magnetTimer - dt);
    this.cloakTimer = Math.max(0, this.cloakTimer - dt);
    this.hoverTimer = Math.max(0, this.hoverTimer - dt);

    const inp = this.readInputs();
    const isOverdrive = this.aircraftDef.specialId === 'overdrive_ab' && this.specialActive > 0;
    const isHover = this.hoverTimer > 0;

    if (this.crashing) {
      this.crashTimer -= dt;
      this.playerRoll += dt * 4.8;
      this.playerPitch = Math.max(-1.1, this.playerPitch - dt * 0.9);
      this.tmpEuler.set(this.playerPitch, this.playerYaw, this.playerRoll, 'YXZ');
      this.playerQuat.setFromEuler(this.tmpEuler);
      this.playerPos.y -= dt * 75;
      this.playerPos.addScaledVector(this.getForward(this.tmpV1), this.playerSpeed * 0.6 * dt);
      this.vfx.spawn({ x: this.playerPos.x, y: this.playerPos.y, z: this.playerPos.z, color: '#ff6a1a', life: 0.7, startScale: 10, endScale: 28, alpha: 0.85, additive: true });
      this.vfx.spawn({ x: this.playerPos.x, y: this.playerPos.y, z: this.playerPos.z, color: '#24272c', life: 1.4, startScale: 12, endScale: 36, alpha: 0.6 });
      if (this.crashTimer <= 0 && !this.missionEnded) {
        this.finishMission(false, 'Aircraft destroyed');
      }
    } else if (!this.missionEnded) {
      // --- Hybrid Physics-Backed Arcade Flight Model ---
      const alt = Math.max(0, this.playerPos.y);
      const airDensity = 1.225 * Math.exp(-alt / 8500); // ISA exponential approximation
      this.lastAirDensity = airDensity;
      const engineHealth = this.damageZones.engine;
      const wingHealth = this.damageZones.wings;
      const tailHealth = this.damageZones.tail;

      // Throttle & afterburner
      if (inp.ab && (this.boostFuel > 0.02 || isOverdrive)) {
        this.afterburner = true;
        this.throttle = THREE.MathUtils.lerp(this.throttle, 1, dt * 4);
        if (!isOverdrive) this.boostFuel = Math.max(0, this.boostFuel - dt * 0.22);
      } else {
        this.afterburner = false;
        this.boostFuel = Math.min(1, this.boostFuel + dt * 0.14);
        if (inp.brake) this.throttle = Math.max(0.18, this.throttle - dt * 0.7);
        else this.throttle = THREE.MathUtils.lerp(this.throttle, 0.68, dt * 0.5);
      }

      const targetSpeed = isHover
        ? 38
        : this.afterburner
        ? this.specs.afterburnerSpeedMs * (isOverdrive ? 1.15 : 1) * engineHealth
        : THREE.MathUtils.lerp(this.specs.minSpeedMs * 1.1, this.specs.maxSpeedMs * engineHealth, this.throttle);

      // Gravity climb/dive energy exchange
      const climbPenalty = Math.sin(this.playerPitch) * 42;
      this.playerSpeed = THREE.MathUtils.lerp(this.playerSpeed, Math.max(isHover ? 20 : this.specs.minSpeedMs * 0.75, targetSpeed - climbPenalty), dt * 2.2);

      // Telemetry lift & drag estimates (for debug/HUD realism)
      const q = 0.5 * airDensity * this.playerSpeed * this.playerSpeed;
      const wingArea = this.aircraftDef.dimensions.wingspanM * 2.8;
      this.lastDragN = q * wingArea * (inp.brake ? 0.09 : 0.028);
      this.lastLiftN = q * wingArea * (0.32 + Math.abs(inp.steerY) * 0.45);

      // Turn authority scales smoothly with speed & damage
      const speedAuth = isHover ? 1.35 : THREE.MathUtils.clamp(this.playerSpeed / this.specs.cruiseSpeedMs, 0.55, 1.25);
      const turnMult = (isOverdrive ? 1.22 : 1) * speedAuth;

      // Subtle wing-damage roll drift
      const drift = (1 - wingHealth) * 0.22;
      const desiredRoll = -inp.steerX * 1.12 + drift;
      this.playerRoll = THREE.MathUtils.lerp(this.playerRoll, desiredRoll, dt * this.specs.rollRateRad * 2.2);

      const yawRate = (-inp.steerX * this.specs.turnRateRad * 0.92 + inp.yaw * 0.65) * turnMult * wingHealth;
      const pitchRate = inp.steerY * this.specs.turnRateRad * 0.85 * turnMult * tailHealth;
      this.playerYaw += yawRate * dt;
      this.playerPitch = THREE.MathUtils.clamp(this.playerPitch + pitchRate * dt, -1.18, 1.18);

      // Gentle stall recovery if too slow
      const stalling = !isHover && this.playerSpeed < this.specs.minSpeedMs;
      if (stalling) {
        this.playerPitch = THREE.MathUtils.lerp(this.playerPitch, -0.35, dt * 1.8);
      }

      // G-load & AoA readout
      const targetG = 1 + Math.abs(pitchRate) * (this.playerSpeed / 58) + Math.abs(yawRate) * (this.playerSpeed / 90);
      this.gLoad = THREE.MathUtils.lerp(this.gLoad, THREE.MathUtils.clamp(targetG, -2, 9.5), dt * 6);
      this.aoaDeg = THREE.MathUtils.lerp(this.aoaDeg, inp.steerY * 14 + (stalling ? 16 : 2), dt * 5);

      this.tmpEuler.set(this.playerPitch, this.playerYaw, this.playerRoll, 'YXZ');
      this.playerQuat.setFromEuler(this.tmpEuler);

      const fwd = this.getForward(this.tmpV1);
      this.playerPos.addScaledVector(fwd, this.playerSpeed * dt);
      // Wind push
      this.playerPos.x += this.zone.windMs[0] * dt * 0.45;
      this.playerPos.z += this.zone.windMs[1] * dt * 0.45;

      // Altitude ceiling & soft boundary return
      if (this.playerPos.y > 2400) {
        this.playerPos.y = 2400;
        this.playerPitch = Math.min(this.playerPitch, -0.05);
      }
      const distFromOrigin = Math.hypot(this.playerPos.x, this.playerPos.z + 1200);
      if (distFromOrigin > WORLD_BOUND) {
        const toCenter = Math.atan2(this.playerPos.x, this.playerPos.z + 1200);
        const diff = Math.atan2(Math.sin(toCenter - this.playerYaw), Math.cos(toCenter - this.playerYaw));
        this.playerYaw += diff * dt * 1.6;
      }

      // Terrain / water / skyscraper collision
      const groundY = Math.max(this.zone.hasOcean ? 0 : -999, this.world.getHeight(this.playerPos.x, this.playerPos.z));
      if (this.playerPos.y < groundY + 6) {
        this.playerPos.y = groundY + 10;
        this.playerPitch = Math.max(0.28, this.playerPitch);
        this.damagePlayer(48, 'terrain');
        this.vfx.spawnExplosion(new THREE.Vector3(this.playerPos.x, groundY + 2, this.playerPos.z), 0.9, groundY <= 0.5 && this.zone.hasOcean);
      }
      for (const bc of this.world.buildingColliders) {
        if (
          this.playerPos.y < bc.topY + 4 &&
          Math.abs(this.playerPos.x - bc.x) < bc.halfW &&
          Math.abs(this.playerPos.z - bc.z) < bc.halfD
        ) {
          this.playerPos.y = bc.topY + 12;
          this.damagePlayer(42, 'terrain');
          this.vfx.spawnExplosion(this.playerPos, 0.8);
          break;
        }
      }

      // Retract landing gear above 65 m AGL
      const agl = this.playerPos.y - groundY;
      this.gearProgress = THREE.MathUtils.lerp(this.gearProgress, agl < 55 && this.playerSpeed < 110 ? 1 : 0, dt * 1.6);

      // Wingtip condensation vortices at high G
      this.vortexAcc += dt;
      if ((this.gLoad > 3.2 || this.afterburner) && this.vortexAcc > 0.03) {
        this.vortexAcc = 0;
        this.playerRig.wingtipLeft.getWorldPosition(this.tmpV2);
        this.vfx.spawn({ x: this.tmpV2.x, y: this.tmpV2.y, z: this.tmpV2.z, color: '#ffffff', life: 0.48, startScale: 1.8, endScale: 5.5, alpha: 0.34 });
        this.playerRig.wingtipRight.getWorldPosition(this.tmpV2);
        this.vfx.spawn({ x: this.tmpV2.x, y: this.tmpV2.y, z: this.tmpV2.z, color: '#ffffff', life: 0.48, startScale: 1.8, endScale: 5.5, alpha: 0.34 });
      }

      // Low-HP physical damage trail (smoke + fire + sparks)
      const hpPct = this.hp / this.specs.maxHp;
      this.smokeAcc += dt;
      if (hpPct < 0.55 && this.smokeAcc > 0.06) {
        this.smokeAcc = 0;
        this.vfx.spawn({ x: this.playerPos.x, y: this.playerPos.y, z: this.playerPos.z, color: '#2b2e33', life: 1.2, startScale: 5, endScale: 18, alpha: 0.55 });
        if (hpPct < 0.3) {
          this.vfx.spawn({ x: this.playerPos.x, y: this.playerPos.y, z: this.playerPos.z, color: '#ff6a1a', life: 0.35, startScale: 4, endScale: 10, alpha: 0.85, additive: true });
        }
      }

      // Machine gun firing with overheat & adjustable auto-aim assist
      this.gunTimer = Math.max(0, this.gunTimer - dt);
      if (inp.gun && !this.gunOverheated && this.gunTimer <= 0) {
        this.gunTimer = 1 / this.specs.gunFireRate;
        this.gunHeat = Math.min(1, this.gunHeat + (isHover ? 0 : 0.028));
        if (this.gunHeat >= 1) this.gunOverheated = true;
        this.shotsFired++;
        this.playerRig.muzzlePoint.getWorldPosition(this.tmpV2);
        const aimDir = fwd.clone();
        const assistTarget = this.findBestGunAssistTarget(fwd);
        if (assistTarget && this.settings.aimAssist > 0.01) {
          const toT = this.tmpV3.copy(assistTarget.pos).sub(this.tmpV2).normalize();
          aimDir.lerp(toT, this.settings.aimAssist * 0.65).normalize();
        }
        this.spawnBullet(true, this.tmpV2, aimDir, 1180, this.specs.gunDamage * (this.doubleDmgTimer > 0 ? 2 : 1));
        soundEngine.playGun();
      } else {
        this.gunHeat = Math.max(0, this.gunHeat - dt * (this.gunOverheated ? 0.32 : 0.42));
        if (this.gunOverheated && this.gunHeat <= 0.25) this.gunOverheated = false;
      }

      // Ongoing special effects
      if (this.carpetLeft > 0) {
        this.carpetTimer -= dt;
        if (this.carpetTimer <= 0) {
          this.carpetTimer = 0.16;
          this.carpetLeft--;
          this.spawnBomb(this.playerPos, fwd.clone().multiplyScalar(this.playerSpeed * 0.8), this.specs.bombDamage * 0.85 * this.specs.specialPower, 90, false);
        }
      }
      if (this.aircraftDef.specialId === 'turret_barrage' && this.specialActive > 0) {
        this.turretTimer -= dt;
        if (this.turretTimer <= 0) {
          this.turretTimer = 0.09;
          const near = this.enemies.filter((e) => e.alive && e.pos.distanceTo(this.playerPos) < 1250);
          if (near.length > 0) {
            const tgt = near[Math.floor(Math.random() * near.length)];
            const d = this.tmpV3.copy(tgt.pos).sub(this.playerPos).normalize();
            this.spawnBullet(true, this.playerPos, d, 1100, this.specs.gunDamage * 1.15 * this.specs.specialPower);
            soundEngine.playGun();
          }
        }
      }
      if (this.plasmaBeam) {
        const beamOn = this.aircraftDef.specialId === 'plasma_lance' && this.specialActive > 0;
        this.plasmaBeam.visible = beamOn;
        if (beamOn) {
          const pulse = 0.8 + Math.sin(this.elapsed * 40) * 0.25;
          this.plasmaBeam.scale.set(pulse, pulse, 1);
          for (const e of this.enemies) {
            if (!e.alive) continue;
            const toE = this.tmpV3.copy(e.pos).sub(this.playerPos);
            const proj = toE.dot(fwd);
            if (proj > 0 && proj < 1600) {
              const perp = toE.addScaledVector(fwd, -proj).length();
              if (perp < Math.max(22, e.def.widthM * 0.6)) {
                this.damageEnemy(e, 340 * dt * this.specs.specialPower);
              }
            }
          }
        }
      }

      // Cloud fly-through mist feedback
      let cloudAmt = 0;
      for (const c of this.world.clouds) {
        const d = Math.hypot(this.playerPos.x - c.x, (this.playerPos.y - c.y) * 1.8, this.playerPos.z - c.z);
        if (d < c.r) cloudAmt = Math.max(cloudAmt, 1 - d / c.r);
      }
      this.inCloud = THREE.MathUtils.lerp(this.inCloud, cloudAmt, dt * 5);

      soundEngine.updateEngine(this.playerSpeed / this.specs.maxSpeedMs, this.afterburner, this.gLoad);
    }

    // Sync player rig transform & animated surfaces
    this.playerRig.root.position.copy(this.playerPos);
    this.playerRig.root.quaternion.copy(this.playerQuat);
    this.playerRig.root.visible = this.cameraMode === 'chase';
    updateAircraftRig(this.playerRig, {
      time: this.elapsed,
      pitchInput: inp.steerY,
      rollInput: inp.steerX,
      yawInput: inp.yaw,
      throttle: this.throttle,
      afterburner: this.afterburner,
      braking: inp.brake,
      gearProgress: this.gearProgress,
      missilesLeft: this.missilesLeft,
      bombsLeft: this.bombsLeft,
      cloaked: this.cloakTimer > 0,
      hovering: isHover,
      gLoad: this.gLoad,
    });

    // --- Chase / Cockpit Camera ---
    const fwd = this.getForward(this.tmpV1);
    if (this.cameraMode === 'cockpit') {
      this.camera.position.copy(this.playerPos).addScaledVector(fwd, 5);
      this.camera.position.y += 1.4;
      this.camera.quaternion.copy(this.playerQuat);
    } else {
      const dist = this.aircraftDef.id === 'titan-gunship' ? 52 : 30;
      const height = this.aircraftDef.id === 'titan-gunship' ? 12 : 7.5;
      const desiredPos = this.tmpV2.copy(this.playerPos).addScaledVector(fwd, -dist);
      desiredPos.y += height;
      const desiredLook = this.tmpV3.copy(this.playerPos).addScaledVector(fwd, 120);
      this.camPos.lerp(desiredPos, 1 - Math.exp(-dt * 8.5));
      this.camLook.lerp(desiredLook, 1 - Math.exp(-dt * 12));
      this.camera.position.copy(this.camPos);
      if (this.shake > 0.01) {
        this.camera.position.x += (Math.random() - 0.5) * this.shake * 2.4;
        this.camera.position.y += (Math.random() - 0.5) * this.shake * 2.4;
      }
      this.camera.lookAt(this.camLook);
      this.camera.rotateZ(this.playerRoll * 0.22);
    }
    const targetFov = this.afterburner ? 76 : 58 + (this.playerSpeed / this.specs.maxSpeedMs) * 10;
    this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, targetFov, dt * 5);
    this.camera.updateProjectionMatrix();

    // --- Update World, Lock-on, Enemies, Ally, Projectiles, Pickups, VFX ---
    this.world.update(this.elapsed, dt, this.playerPos);
    this.updateLockOn(dt, fwd);
    this.updateEnemies(dt);
    this.updateAlly(dt);
    this.updateProjectiles(dt);
    this.updatePickups(dt);
    this.vfx.update(dt, this.camera);
    this.checkMissionFlow(dt);

    // Push HUD snapshot at ~30 Hz
    this.hudAcc += dt;
    if (this.hudAcc >= 0.033) {
      this.hudAcc = 0;
      this.emitHud();
    }
  }

  private findBestGunAssistTarget(fwd: THREE.Vector3): EnemyEntity | null {
    let best: EnemyEntity | null = null;
    let bestScore = 0.94; // ~20 deg cone
    for (const e of this.enemies) {
      if (!e.alive) continue;
      const d = e.pos.distanceTo(this.playerPos);
      if (d > 1400) continue;
      const dot = this.tmpV3.copy(e.pos).sub(this.playerPos).normalize().dot(fwd);
      if (dot > bestScore) {
        bestScore = dot;
        best = e;
      }
    }
    return best;
  }

  private updateLockOn(dt: number, fwd: THREE.Vector3): void {
    const avionics = this.damageZones.avionics;
    let best: EnemyEntity | null = null;
    let bestMetric = Infinity;

    for (const e of this.enemies) {
      if (!e.alive) continue;
      const d = e.pos.distanceTo(this.playerPos);
      if (d > 3000) continue;
      const dir = this.tmpV2.copy(e.pos).sub(this.playerPos).normalize();
      const dot = dir.dot(fwd);
      if (dot < 0.78) continue; // forward seeker cone
      const metric = (1 - dot) * 2800 + d * 0.45;
      if (metric < bestMetric) {
        bestMetric = metric;
        best = e;
      }
    }

    if (best) {
      if (this.lockedTargetId !== best.id) {
        this.lockedTargetId = best.id;
        this.lockProgress = 0.1;
      } else {
        this.lockProgress = Math.min(1, this.lockProgress + dt * 1.15 * avionics);
      }
      if (this.missilesLeft > 0) soundEngine.playLockBeep(this.lockProgress >= 0.95);
    } else {
      this.lockProgress = Math.max(0, this.lockProgress - dt * 2.2);
      if (this.lockProgress <= 0) this.lockedTargetId = null;
    }
  }

  private updateEnemies(dt: number): void {
    if (!this.world) return;
    const dMult = DIFFICULTY_MULT[this.difficulty];
    const playerHidden = this.cloakTimer > 0;

    for (const e of this.enemies) {
      if (!e.alive) continue;
      e.hitFlash = Math.max(0, e.hitFlash - dt);
      e.flareTimer = Math.max(0, e.flareTimer - dt);

      // Animate working parts
      if (e.visual.radar) e.visual.radar.rotation.y += dt * 1.8;
      if (e.visual.rotors) {
        for (const r of e.visual.rotors) r.rotation.y += dt * 18;
      }
      if (e.visual.weakPointGlow) {
        const s = 0.9 + Math.sin(this.elapsed * 6) * 0.18 + (e.telegraphTimer > 0 ? 0.45 : 0);
        e.visual.weakPointGlow.scale.setScalar(s);
      }

      // Target selection (escort missions split attention to ally cargo plane)
      const targetAlly = Boolean(this.ally && this.ally.alive && e.def.domain === 'air' && e.id % 2 === 0);
      const targetPos = targetAlly ? this.ally!.pos : this.playerPos;
      const dist = e.pos.distanceTo(targetPos);
      const detectRange = e.def.detectRangeM * (playerHidden && !targetAlly ? 0.18 : this.specs.stealthFactor);

      // State machine: PATROL -> DETECT -> CHASE -> ATTACK -> EVADE -> RETREAT
      e.stateTimer -= dt;
      if (e.hp / e.maxHp < 0.2 && e.def.domain === 'air' && !e.def.isBoss && e.stateTimer <= 0) {
        e.state = 'RETREAT';
        e.stateTimer = 3.5;
      } else if (dist < 260 && e.def.domain === 'air' && !e.def.isBoss) {
        e.state = 'EVADE';
        e.stateTimer = 2.0;
      } else if (dist <= e.def.attackRangeM && (!playerHidden || targetAlly)) {
        e.state = 'ATTACK';
      } else if (dist <= detectRange) {
        e.state = dist < detectRange * 0.78 ? 'CHASE' : 'DETECT';
      } else {
        e.state = 'PATROL';
      }

      if (e.def.domain === 'air') {
        let goal = this.tmpV2.copy(targetPos);
        if (e.state === 'PATROL') {
          const a = this.elapsed * 0.35 + e.id;
          goal.set(e.patrolCenter.x + Math.cos(a) * 650, e.patrolCenter.y + Math.sin(a * 2) * 40, e.patrolCenter.z + Math.sin(a) * 650);
        } else if (e.state === 'EVADE' || e.state === 'RETREAT') {
          goal.copy(e.pos).sub(targetPos).normalize().multiplyScalar(900).add(e.pos);
          goal.y = Math.max(240, e.pos.y + 120);
        }
        const toG = this.tmpV3.copy(goal).sub(e.pos);
        const desiredYaw = Math.atan2(-toG.x, -toG.z);
        const yawDiff = Math.atan2(Math.sin(desiredYaw - e.yaw), Math.cos(desiredYaw - e.yaw));
        e.yaw += THREE.MathUtils.clamp(yawDiff, -e.def.turnRate * dt, e.def.turnRate * dt);
        const desiredPitch = THREE.MathUtils.clamp(Math.atan2(toG.y, Math.hypot(toG.x, toG.z)), -0.65, 0.65);
        e.pitch = THREE.MathUtils.lerp(e.pitch, desiredPitch, dt * 2.2);
        e.roll = THREE.MathUtils.lerp(e.roll, THREE.MathUtils.clamp(yawDiff * 1.4, -0.95, 0.95), dt * 3);

        const spd = e.def.speedMs * (e.state === 'EVADE' ? 1.18 : 1);
        e.vel.set(-Math.sin(e.yaw) * Math.cos(e.pitch) * spd, Math.sin(e.pitch) * spd, -Math.cos(e.yaw) * Math.cos(e.pitch) * spd);
        e.pos.addScaledVector(e.vel, dt);
        const floor = Math.max(this.zone.hasOcean ? 0 : -999, this.world.getHeight(e.pos.x, e.pos.z)) + 65;
        if (e.pos.y < floor) e.pos.y = floor;
        e.visual.root.position.copy(e.pos);
        this.tmpEuler.set(e.pitch, e.yaw, e.roll, 'YXZ');
        e.visual.root.quaternion.setFromEuler(this.tmpEuler);
      } else if (e.def.domain === 'sea') {
        // Naval buoyancy roll/pitch + slow cruising + progressive listing when damaged
        const a = this.elapsed * 0.06 + e.id;
        e.yaw += dt * e.def.turnRate * 0.35;
        const nx = e.pos.x - Math.sin(e.yaw) * e.def.speedMs * dt;
        const nz = e.pos.z - Math.cos(e.yaw) * e.def.speedMs * dt;
        if (this.world.getHeight(nx, nz) < -5) {
          e.pos.x = nx;
          e.pos.z = nz;
        } else {
          e.yaw += dt * 0.9;
        }
        const dmgList = (1 - e.hp / e.maxHp) * 0.22;
        e.pos.y = Math.sin(this.elapsed * 1.4 + e.id) * 1.2 - dmgList * 6;
        e.visual.root.position.copy(e.pos);
        e.visual.root.rotation.set(Math.sin(a * 8) * 0.025, e.yaw, Math.cos(a * 6) * 0.03 + dmgList);
      } else if (e.def.speedMs > 0) {
        // Ground vehicle slow patrol
        const nx = e.pos.x + Math.cos(this.elapsed * 0.2 + e.id) * e.def.speedMs * dt;
        const nz = e.pos.z + Math.sin(this.elapsed * 0.2 + e.id) * e.def.speedMs * dt;
        const nh = this.world.getHeight(nx, nz);
        if (!this.zone.hasOcean || nh > 4) {
          e.pos.set(nx, nh, nz);
          e.visual.root.position.copy(e.pos);
        }
      }

      // Tracking turret (barrels face local -Z)
      if (e.visual.turret && (!playerHidden || targetAlly)) {
        e.visual.turret.lookAt(targetPos);
        e.visual.turret.rotateY(Math.PI);
      }

      // Weapons & telegraphed boss salvos
      if (e.state === 'ATTACK' && !this.crashing && !this.missionEnded) {
        e.fireTimer -= dt * dMult.fireRate;
        if (e.def.bulletDamage > 0 && e.fireTimer <= 0 && dist < 1700) {
          e.fireTimer = e.def.fireCooldown;
          const dir = this.tmpV3.copy(targetPos).sub(e.pos).normalize();
          const spread = (1 - dMult.accuracy * 0.7) * 0.14;
          dir.x += (Math.random() - 0.5) * spread;
          dir.y += (Math.random() - 0.5) * spread;
          dir.z += (Math.random() - 0.5) * spread;
          this.spawnBullet(false, e.pos.clone().add(new THREE.Vector3(0, e.def.domain === 'air' ? 0 : 8, 0)), dir, 620, e.def.bulletDamage * dMult.dmg);
        }

        if (e.def.usesMissiles) {
          e.missileTimer -= dt * dMult.fireRate;
          if (e.def.isBoss && e.missileTimer < 1.8 && e.missileTimer > 0) {
            e.telegraphTimer = e.missileTimer;
            e.telegraphLabel = e.phase >= 2 ? 'MULTI-MISSILE BARRAGE' : 'VLS SALVO CHARGING';
          } else {
            e.telegraphTimer = 0;
            e.telegraphLabel = '';
          }
          if (e.missileTimer <= 0 && dist < e.def.attackRangeM) {
            e.missileTimer = e.def.isBoss ? Math.max(4.5, 8.2 - e.phase * 1.1) : 7.5 + Math.random() * 4;
            const salvo = e.def.isBoss ? Math.min(3, e.phase) : 1;
            const dir = this.tmpV3.copy(targetPos).sub(e.pos).normalize();
            for (let s = 0; s < salvo; s++) {
              const d2 = dir.clone().add(new THREE.Vector3((s - (salvo - 1) / 2) * 0.25, 0.2, 0)).normalize();
              this.launchMissile(false, e.pos.clone().add(new THREE.Vector3(0, 12, 0)), d2, targetAlly ? -2 : -1, e.def.missileDamage * dMult.dmg);
            }
          }
        }
      }
    }
  }

  private updateAlly(dt: number): void {
    if (!this.ally || !this.ally.alive) return;
    for (const r of this.ally.visual.rotors) r.rotation.z += dt * 22;
    const wp = this.ally.route[this.ally.wpIndex];
    if (!wp) return;
    const toWp = this.tmpV1.copy(wp).sub(this.ally.pos);
    const dist = toWp.length();
    if (dist < 120) {
      if (this.ally.wpIndex < this.ally.route.length - 1) {
        this.ally.wpIndex++;
      } else if (!this.missionEnded) {
        this.finishMission(true);
      }
    } else {
      toWp.normalize();
      this.ally.pos.addScaledVector(toWp, 62 * dt);
      this.ally.visual.root.position.copy(this.ally.pos);
      this.ally.visual.root.lookAt(this.tmpV2.copy(this.ally.pos).sub(toWp));
    }
  }

  private updateProjectiles(dt: number): void {
    if (!this.world) return;

    // Bullets (ballistic drop + hit detection)
    for (const b of this.bullets) {
      if (!b.active) continue;
      b.life -= dt;
      if (b.life <= 0) { b.active = false; b.mesh.visible = false; continue; }
      b.vel.y -= GRAVITY * 0.35 * dt;
      b.pos.addScaledVector(b.vel, dt);
      b.mesh.position.copy(b.pos);

      const gy = Math.max(this.zone.hasOcean ? 0 : -999, this.world.getHeight(b.pos.x, b.pos.z));
      if (b.pos.y <= gy) {
        b.active = false;
        b.mesh.visible = false;
        this.vfx.spawn({ x: b.pos.x, y: gy + 2, z: b.pos.z, color: gy <= 0.5 && this.zone.hasOcean ? '#dff4ff' : '#d6b48c', life: 0.4, startScale: 4, endScale: 14, alpha: 0.65 });
        continue;
      }

      if (b.fromPlayer) {
        for (const e of this.enemies) {
          if (!e.alive) continue;
          const hitR = e.def.isBoss ? 52 : Math.max(14, e.def.widthM * 0.9);
          if (b.pos.distanceTo(e.pos) < hitR) {
            this.shotsHit++;
            this.damageEnemy(e, b.damage);
            this.vfx.spawn({ x: b.pos.x, y: b.pos.y, z: b.pos.z, color: '#ffd166', life: 0.22, startScale: 6, endScale: 14, alpha: 0.9, additive: true });
            b.active = false;
            b.mesh.visible = false;
            break;
          }
        }
      } else {
        if (b.pos.distanceTo(this.playerPos) < 12) {
          this.damagePlayer(b.damage);
          b.active = false;
          b.mesh.visible = false;
        } else if (this.ally && this.ally.alive && b.pos.distanceTo(this.ally.pos) < 22) {
          this.ally.hp -= b.damage;
          b.active = false;
          b.mesh.visible = false;
          if (this.ally.hp <= 0) {
            this.ally.alive = false;
            this.vfx.spawnExplosion(this.ally.pos, 2.5);
            this.finishMission(false, 'Allied cargo plane lost');
          }
        }
      }
    }

    // Homing Missiles (boost/sustain + proportional-like steering + smoke trail)
    for (const m of this.missiles) {
      if (!m.active) continue;
      m.age += dt;
      if (m.age >= m.life) {
        m.active = false;
        m.mesh.visible = false;
        this.vfx.spawnExplosion(m.pos, 0.5);
        continue;
      }
      const speed = m.fromPlayer ? (m.age < 1.2 ? 520 : 440) : (m.age < 1.2 ? 360 : 300);
      let targetPos: THREE.Vector3 | null = null;
      if (!m.decoyed) {
        if (m.targetId === -1 && this.cloakTimer <= 0) targetPos = this.playerPos;
        else if (m.targetId === -2 && this.ally?.alive) targetPos = this.ally.pos;
        else if (m.targetId > 0) {
          const te = this.enemies.find((e) => e.id === m.targetId && e.alive);
          if (te) {
            targetPos = te.pos;
            // Elite/interceptor flare evasion chance
            if (te.def.usesFlares && te.flareTimer <= 0 && m.pos.distanceTo(te.pos) < 420 && Math.random() < 0.35) {
              te.flareTimer = 10;
              m.decoyed = true;
              this.vfx.spawn({ x: te.pos.x, y: te.pos.y, z: te.pos.z, color: '#fff3b0', life: 1.0, startScale: 10, endScale: 4, alpha: 1, additive: true });
            }
          }
        }
      }

      const curDir = this.tmpV1.copy(m.vel).normalize();
      if (targetPos) {
        const desired = this.tmpV2.copy(targetPos).sub(m.pos).normalize();
        if (curDir.dot(desired) > -0.25) {
          curDir.lerp(desired, Math.min(1, m.turnRate * dt)).normalize();
        }
      }
      m.vel.copy(curDir).multiplyScalar(speed);
      m.pos.addScaledVector(m.vel, dt);
      m.mesh.position.copy(m.pos);
      // Missile nose is at local -Z, exhaust flame at +Z
      m.mesh.lookAt(this.tmpV3.copy(m.pos).sub(curDir));

      m.smokeAcc += dt;
      if (m.smokeAcc > 0.03) {
        m.smokeAcc = 0;
        this.vfx.spawn({ x: m.pos.x, y: m.pos.y, z: m.pos.z, color: '#e9eef5', life: 0.75, startScale: 3.2, endScale: 11, alpha: 0.52 });
      }

      const gy = Math.max(this.zone.hasOcean ? 0 : -999, this.world.getHeight(m.pos.x, m.pos.z));
      if (m.pos.y <= gy) {
        this.vfx.spawnExplosion(m.pos, 0.9, gy <= 0.5 && this.zone.hasOcean);
        soundEngine.playExplosion(m.pos.distanceTo(this.playerPos), 0.7);
        m.active = false;
        m.mesh.visible = false;
        continue;
      }

      if (m.fromPlayer) {
        for (const e of this.enemies) {
          if (!e.alive) continue;
          const r = e.def.isBoss ? 58 : Math.max(18, e.def.widthM);
          if (m.pos.distanceTo(e.pos) < r) {
            this.shotsHit++;
            this.damageEnemy(e, m.damage);
            this.vfx.spawnExplosion(m.pos, 1.1);
            soundEngine.playExplosion(m.pos.distanceTo(this.playerPos), 0.8);
            m.active = false;
            m.mesh.visible = false;
            break;
          }
        }
      } else if (m.pos.distanceTo(this.playerPos) < 16) {
        this.damagePlayer(m.damage);
        this.vfx.spawnExplosion(m.pos, 0.9);
        soundEngine.playExplosion(12, 0.9);
        m.active = false;
        m.mesh.visible = false;
      } else if (this.ally && this.ally.alive && m.pos.distanceTo(this.ally.pos) < 26) {
        this.ally.hp -= m.damage;
        this.vfx.spawnExplosion(m.pos, 1.0);
        m.active = false;
        m.mesh.visible = false;
        if (this.ally.hp <= 0) {
          this.ally.alive = false;
          this.finishMission(false, 'Allied cargo plane lost');
        }
      }
    }

    // Gravity-drop bombs (+ cluster split)
    for (const b of this.bombs) {
      if (!b.active) continue;
      b.vel.y -= GRAVITY * 1.45 * dt;
      b.pos.addScaledVector(b.vel, dt);
      b.mesh.position.copy(b.pos);
      b.mesh.lookAt(this.tmpV3.copy(b.pos).add(b.vel));

      const gy = Math.max(this.zone.hasOcean ? 0 : -999, this.world.getHeight(b.pos.x, b.pos.z));
      if (b.isCluster && !b.splitDone && b.pos.y - gy < 120) {
        b.splitDone = true;
        for (let i = 0; i < 4; i++) {
          const sv = b.vel.clone().add(new THREE.Vector3((Math.random() - 0.5) * 90, -10, (Math.random() - 0.5) * 90));
          this.spawnBomb(b.pos, sv, b.damage * 0.65, 80, false);
        }
      }
      if (b.pos.y <= gy + 2) {
        const isWater = gy <= 0.5 && this.zone.hasOcean;
        this.vfx.spawnExplosion(new THREE.Vector3(b.pos.x, gy + 4, b.pos.z), 1.9, isWater);
        soundEngine.playExplosion(b.pos.distanceTo(this.playerPos), 1.2);
        for (const e of this.enemies) {
          if (!e.alive) continue;
          const d = e.pos.distanceTo(b.pos);
          if (d < b.radius + (e.def.isBoss ? 50 : 12)) {
            const falloff = 1 - (d / (b.radius + 70)) * 0.5;
            this.damageEnemy(e, b.damage * Math.max(0.4, falloff));
            this.shotsHit++;
          }
        }
        b.active = false;
        b.mesh.visible = false;
      }
    }
  }

  private updatePickups(dt: number): void {
    for (let i = this.pickups.length - 1; i >= 0; i--) {
      const p = this.pickups[i];
      p.age += dt;
      p.mesh.rotation.y += dt * 2.2;
      p.mesh.children[1].rotation.x += dt * 1.6;
      const pullR = this.magnetTimer > 0 ? 480 : 140;
      const d = p.pos.distanceTo(this.playerPos);
      if (d < pullR) {
        p.pos.lerp(this.playerPos, dt * 6);
        p.mesh.position.copy(p.pos);
      }
      if (d < 46) {
        soundEngine.playPickup();
        if (p.kind === 'health') {
          this.hp = Math.min(this.specs.maxHp, this.hp + this.specs.maxHp * 0.45);
          this.armor = Math.min(this.specs.maxArmor, this.armor + this.specs.maxArmor * 0.4);
          this.damageZones = { engine: 1, wings: 1, tail: 1, avionics: 1 };
          this.pushRadio('SYSTEM', 'Repair kit applied — subsystems restored.', 'good');
        } else if (p.kind === 'ammo') {
          this.missilesLeft = Math.min(this.specs.missileCount, this.missilesLeft + 8);
          this.bombsLeft = Math.min(this.specs.bombCount, this.bombsLeft + 5);
          this.flaresLeft = Math.min(this.specs.flareCount, this.flaresLeft + 4);
          this.pushRadio('SYSTEM', 'Ordnance resupplied.', 'good');
        } else if (p.kind === 'shield') {
          this.shieldTimer = 8;
          this.pushRadio('SYSTEM', 'Aegis shield active (8s).', 'good');
        } else if (p.kind === 'magnet') {
          this.magnetTimer = 14;
          this.score += 250;
          this.pushRadio('SYSTEM', 'Salvage magnet active (+250).', 'good');
        } else if (p.kind === 'double') {
          this.doubleDmgTimer = 10;
          this.pushRadio('SYSTEM', 'Double damage overcharge (10s)!', 'good');
        }
        this.entityGroup.remove(p.mesh);
        this.pickups.splice(i, 1);
      } else if (p.age > 55) {
        this.entityGroup.remove(p.mesh);
        this.pickups.splice(i, 1);
      }
    }
  }

  private checkMissionFlow(dt: number): void {
    if (!this.mission || this.missionEnded || this.crashing) return;
    const alive = this.enemies.filter((e) => e.alive);

    if (this.mission.type === 'survival') {
      const targetSec = this.mission.survivalSec ?? 95;
      this.survivalSpawnTimer -= dt;
      if (this.survivalSpawnTimer <= 0 && alive.length < 7) {
        this.survivalSpawnTimer = 12;
        const pool: EnemyTypeId[] = ['scout_drone', 'light_fighter', 'interceptor'];
        const t = pool[Math.floor(Math.random() * pool.length)];
        this.spawnEnemy(ENEMY_DEFS[t], this.playerPos.x, 360, this.playerPos.z - 1600, 900, Math.floor(this.elapsed * 100), DIFFICULTY_MULT[this.difficulty].hp);
        this.spawnEnemy(ENEMY_DEFS[t], this.playerPos.x + 400, 380, this.playerPos.z - 1800, 900, Math.floor(this.elapsed * 100) + 19, DIFFICULTY_MULT[this.difficulty].hp);
      }
      if (this.missionTime >= targetSec) {
        this.finishMission(true);
      }
      return;
    }

    if (this.mission.type === 'boss_battle') {
      const bossAlive = alive.some((e) => e.def.isBoss);
      if (!bossAlive) this.finishMission(true);
      return;
    }

    if (alive.length === 0) {
      if (this.currentWave < this.maxWave) {
        this.currentWave++;
        this.spawnWave(this.currentWave);
      } else if (this.mission.type !== 'escort') {
        this.finishMission(true);
      }
    }
  }

  private finishMission(victory: boolean, reason?: string): void {
    if (this.missionEnded || !this.mission) return;
    this.missionEnded = true;
    soundEngine.setEngineActive(false);

    const hpPct = Math.round((this.hp / this.specs.maxHp) * 100);
    const accuracyPct = this.shotsFired > 0 ? Math.min(100, Math.round((this.shotsHit / this.shotsFired) * 100)) : 100;
    let stars = 0;
    if (victory) {
      stars = 1;
      if (this.missionTime <= this.mission.parTimeSec) stars++;
      if (hpPct >= 50) stars++;
    }
    const dMult = DIFFICULTY_MULT[this.difficulty].reward;
    const coinsEarned = victory
      ? Math.round((this.mission.rewardCoins + this.kills * 45 + stars * 120) * dMult)
      : Math.round(this.kills * 25);
    const gemsEarned = victory ? Math.round((this.mission.rewardGems + (stars === 3 ? 5 : 0)) * (dMult > 1.2 ? 1.2 : 1)) : 0;

    this.onResult({
      victory,
      missionId: this.mission.id,
      zoneId: this.zone.id,
      stars,
      score: Math.round(this.score + (victory ? hpPct * 15 + Math.max(0, this.mission.parTimeSec - this.missionTime) * 8 : 0)),
      kills: this.kills,
      timeSec: Math.round(this.missionTime),
      hpPct,
      accuracyPct,
      coinsEarned,
      gemsEarned,
      reason,
    });
  }

  private emitHud(): void {
    if (!this.world || !this.mission) return;
    const groundY = Math.max(this.zone.hasOcean ? 0 : -999, this.world.getHeight(this.playerPos.x, this.playerPos.z));
    const headingDeg = ((THREE.MathUtils.radToDeg(-this.playerYaw) % 360) + 360) % 360;

    // Project targets to screen space
    const targets: HudTargetInfo[] = [];
    const radar: RadarBlip[] = [];
    const radarRange = 3600;
    const cosY = Math.cos(this.playerYaw);
    const sinY = Math.sin(this.playerYaw);

    const pushRadar = (wx: number, wz: number, kind: RadarBlip['kind']) => {
      const rx = wx - this.playerPos.x;
      const rz = wz - this.playerPos.z;
      // Rotate into player heading frame (-Z = up on radar)
      const lx = rx * cosY - rz * sinY;
      const ly = rx * sinY + rz * cosY;
      const nx = THREE.MathUtils.clamp(lx / radarRange, -0.96, 0.96);
      const ny = THREE.MathUtils.clamp(ly / radarRange, -0.96, 0.96);
      radar.push({ dx: nx, dy: ny, kind });
    };

    for (const e of this.enemies) {
      if (!e.alive) continue;
      const d = e.pos.distanceTo(this.playerPos);
      pushRadar(e.pos.x, e.pos.z, e.def.isBoss ? 'boss' : e.def.domain);
      if (d > 5500 && !e.def.isBoss) continue;
      this.tmpV1.copy(e.pos);
      if (e.def.domain !== 'air') this.tmpV1.y += e.def.heightM * 0.5;
      this.tmpV1.project(this.camera);
      const inFront = this.tmpV1.z < 1;
      const sx = (this.tmpV1.x + 1) * 0.5;
      const sy = (-this.tmpV1.y + 1) * 0.5;
      const onScreen = inFront && sx >= 0.04 && sx <= 0.96 && sy >= 0.06 && sy <= 0.94;
      targets.push({
        id: e.id,
        name: e.def.name,
        domain: e.def.domain,
        isBoss: Boolean(e.def.isBoss),
        screenX: sx,
        screenY: sy,
        inFront,
        onScreen,
        distanceM: Math.round(d),
        hpPct: Math.max(0, e.hp / e.maxHp),
        isLockedTarget: e.id === this.lockedTargetId,
        lockProgress: e.id === this.lockedTargetId ? this.lockProgress : 0,
        aiState: this.settings.showDebug ? e.state : undefined,
      });
    }

    if (this.ally && this.ally.alive) {
      pushRadar(this.ally.pos.x, this.ally.pos.z, 'ally');
      this.tmpV1.copy(this.ally.pos).project(this.camera);
      const inFront = this.tmpV1.z < 1;
      const sx = (this.tmpV1.x + 1) * 0.5;
      const sy = (-this.tmpV1.y + 1) * 0.5;
      targets.push({
        id: -2,
        name: 'ALBATROSS-4',
        domain: 'air',
        isBoss: false,
        isAlly: true,
        screenX: sx,
        screenY: sy,
        inFront,
        onScreen: inFront && sx >= 0.04 && sx <= 0.96 && sy >= 0.06 && sy <= 0.94,
        distanceM: Math.round(this.ally.pos.distanceTo(this.playerPos)),
        hpPct: Math.max(0, this.ally.hp / this.ally.maxHp),
        isLockedTarget: false,
        lockProgress: 0,
      });
    }

    let incomingMissiles = 0;
    for (const m of this.missiles) {
      if (m.active && !m.fromPlayer && !m.decoyed && m.targetId === -1) {
        incomingMissiles++;
        pushRadar(m.pos.x, m.pos.z, 'missile');
      }
    }
    if (incomingMissiles > 0) soundEngine.playMissileWarning();

    for (const p of this.pickups) pushRadar(p.pos.x, p.pos.z, 'pickup');

    // CCIP bomb release-point prediction
    let ccip: HudSnapshot['ccip'];
    if (this.bombsLeft > 0) {
      const agl = Math.max(10, this.playerPos.y - groundY);
      const g = GRAVITY * 1.45;
      const fwd = this.getForward(this.tmpV2);
      const vy0 = fwd.y * this.playerSpeed * 0.85;
      const disc = vy0 * vy0 + 2 * g * agl;
      const tFall = (vy0 + Math.sqrt(Math.max(0, disc))) / g;
      const imp = this.tmpV3.copy(this.playerPos).addScaledVector(fwd, this.playerSpeed * 0.85 * tFall);
      imp.y = Math.max(0, this.world.getHeight(imp.x, imp.z));
      imp.project(this.camera);
      ccip = {
        x: (imp.x + 1) * 0.5,
        y: (-imp.y + 1) * 0.5,
        visible: imp.z < 1 && Math.abs(imp.x) < 0.95 && Math.abs(imp.y) < 0.95,
      };
    }

    // Objective progress text
    const aliveCount = this.enemies.filter((e) => e.alive).length;
    let objProg = `${this.kills} / ${Math.max(this.kills + aliveCount, this.initialEnemyCount)}`;
    if (this.mission.type === 'survival') {
      const rem = Math.max(0, Math.ceil((this.mission.survivalSec ?? 95) - this.missionTime));
      objProg = `${rem}s`;
    } else if (this.mission.type === 'escort' && this.ally) {
      objProg = `WP ${this.ally.wpIndex}/${this.ally.route.length - 1}`;
    } else if (this.mission.type === 'boss_battle') {
      const b = this.enemies.find((e) => e.def.isBoss);
      objProg = b ? `${Math.max(0, Math.round((b.hp / b.maxHp) * 100))}%` : '0%';
    }

    const bossEnt = this.enemies.find((e) => e.alive && e.def.isBoss);
    const distFromOrigin = Math.hypot(this.playerPos.x, this.playerPos.z + 1200);

    // Georeferenced lat/lon conversion (1 deg lat ≈ 111,320 m)
    const lat = this.zone.lat - this.playerPos.z / 111320;
    const lon = this.zone.lon + this.playerPos.x / (111320 * Math.cos(THREE.MathUtils.degToRad(this.zone.lat)));

    this.onHud({
      speedMs: this.playerSpeed,
      altitudeM: this.playerPos.y,
      aglM: Math.max(0, this.playerPos.y - groundY),
      headingDeg,
      pitchDeg: THREE.MathUtils.radToDeg(this.playerPitch),
      rollDeg: THREE.MathUtils.radToDeg(this.playerRoll),
      gLoad: this.gLoad,
      aoaDeg: this.aoaDeg,
      throttle: this.throttle,
      afterburner: this.afterburner,
      boostFuel: this.boostFuel,
      hp: Math.round(this.hp),
      maxHp: this.specs.maxHp,
      armor: Math.round(this.armor),
      maxArmor: this.specs.maxArmor,
      shieldTimer: this.shieldTimer,
      doubleDmgTimer: this.doubleDmgTimer,
      magnetTimer: this.magnetTimer,
      cloakTimer: this.cloakTimer,
      hoverTimer: this.hoverTimer,
      gunHeat: this.gunHeat,
      gunOverheated: this.gunOverheated,
      missiles: this.missilesLeft,
      maxMissiles: this.specs.missileCount,
      bombs: this.bombsLeft,
      maxBombs: this.specs.bombCount,
      flares: this.flaresLeft,
      maxFlares: this.specs.flareCount,
      flareCooldown: this.flareCooldown,
      specialCooldown: this.specialCooldown,
      specialMaxCooldown: this.specs.specialCooldown,
      specialActive: this.specialActive,
      specialName: this.aircraftDef.specialName,
      incomingMissiles,
      stallWarning: this.hoverTimer <= 0 && this.playerSpeed < this.specs.minSpeedMs,
      boundaryWarning: distFromOrigin > WORLD_BOUND * 0.86,
      inCloud: this.inCloud,
      damageZones: { ...this.damageZones },
      gearDown: this.gearProgress > 0.5,
      cameraMode: this.cameraMode,
      score: this.score,
      kills: this.kills,
      timeSec: this.missionTime,
      objectiveText: this.mission.objectiveLabel,
      objectiveProgress: objProg,
      waveText: this.maxWave > 1 ? `WAVE ${this.currentWave}/${this.maxWave}` : undefined,
      escortHpPct: this.ally ? Math.max(0, Math.round((this.ally.hp / this.ally.maxHp) * 100)) : undefined,
      boss: bossEnt
        ? {
            name: bossEnt.def.name,
            hpPct: Math.max(0, bossEnt.hp / bossEnt.maxHp),
            phase: bossEnt.phase,
            maxPhases: bossEnt.def.phases ?? 3,
            telegraph: bossEnt.telegraphLabel || undefined,
            weakPoint: bossEnt.def.weakPointNames?.[bossEnt.phase - 1],
          }
        : undefined,
      targets,
      ccip,
      radar,
      radio: this.radio && this.elapsed < this.radio.until ? { speaker: this.radio.speaker, text: this.radio.text, tone: this.radio.tone } : undefined,
      hitMarker: this.hitMarker,
      killFlash: this.killFlash,
      damageFlash: this.damageFlash,
      debug: this.settings.showDebug
        ? {
            fps: Math.round(this.fpsSmooth),
            drawCalls: this.renderer.info.render.calls,
            triangles: this.renderer.info.render.triangles,
            x: Math.round(this.playerPos.x),
            y: Math.round(this.playerPos.y),
            z: Math.round(this.playerPos.z),
            lat,
            lon,
            airDensity: this.lastAirDensity,
            liftN: Math.round(this.lastLiftN),
            dragN: Math.round(this.lastDragN),
            activeBullets: this.bullets.filter((b) => b.active).length,
            activeMissiles: this.missiles.filter((m) => m.active).length,
            activeParticles: this.vfx.activeCount,
            activeEnemies: aliveCount,
          }
        : undefined,
    });
  }

  /** Runtime placement validator checking live entities against terrain/water. */
  validateLivePlacement(): ValidationIssue[] {
    const issues: ValidationIssue[] = [];
    if (!this.world) return issues;
    for (const e of this.enemies) {
      if (!e.alive) continue;
      const h = this.world.getHeight(e.pos.x, e.pos.z);
      if (e.def.domain === 'sea' && h > -1) {
        issues.push({ severity: 'error', category: 'placement', target: `${e.def.name} #${e.id}`, message: `Ship grounded on terrain (depth=${h.toFixed(1)}m).` });
      }
      if (e.def.domain === 'ground' && Math.abs(e.pos.y - h) > 2.5) {
        issues.push({ severity: 'warn', category: 'placement', target: `${e.def.name} #${e.id}`, message: `Ground unit offset ${(e.pos.y - h).toFixed(1)}m from terrain.` });
      }
    }
    if (issues.length === 0) {
      issues.push({ severity: 'info', category: 'placement', target: `Live Scene (${this.zone.name})`, message: `All ${this.enemies.filter((e) => e.alive).length} active entities verified on valid domain surfaces.` });
    }
    return issues;
  }

  calibrateGyro(): void {
    this.gyro.baseBeta = this.gyro.beta;
    this.gyro.baseGamma = this.gyro.gamma;
  }

  // --- Event Binding ---
  private handleResize = (): void => {
    const w = this.container.clientWidth || window.innerWidth;
    const h = Math.max(1, this.container.clientHeight || window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  private handleKeyDown = (e: KeyboardEvent): void => {
    this.keys.add(e.code);
    if (this.mode !== 'mission') return;
    if (e.code === 'KeyF') this.fireMissile();
    else if (e.code === 'KeyB') this.dropBomb();
    else if (e.code === 'KeyX') this.deployFlare();
    else if (e.code === 'KeyR') this.triggerSpecial();
    else if (e.code === 'KeyC') this.toggleCamera();
    else if (e.code === 'Tab') { e.preventDefault(); this.cycleTarget(); }
  };

  private handleKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
  };

  private handlePointerDown = (e: PointerEvent): void => {
    soundEngine.unlock();
    if (this.mode === 'hangar') {
      this.hangarDragging = true;
      this.hangarLastX = e.clientX;
      this.hangarLastY = e.clientY;
    } else if (this.mode === 'mission' && e.target === this.renderer.domElement) {
      if (e.button === 0) this.mouseFire = true;
      else if (e.button === 2) this.fireMissile();
    }
  };

  private handlePointerMove = (e: PointerEvent): void => {
    if (this.mode === 'hangar' && this.hangarDragging) {
      const dx = e.clientX - this.hangarLastX;
      const dy = e.clientY - this.hangarLastY;
      this.hangarLastX = e.clientX;
      this.hangarLastY = e.clientY;
      this.hangarYaw -= dx * 0.008;
      this.hangarPitch = THREE.MathUtils.clamp(this.hangarPitch + dy * 0.006, 0.04, 0.95);
    }
  };

  private handlePointerUp = (): void => {
    this.hangarDragging = false;
    this.mouseFire = false;
  };

  private handleWheel = (e: WheelEvent): void => {
    if (this.mode === 'hangar') {
      this.hangarDist = THREE.MathUtils.clamp(this.hangarDist + e.deltaY * 0.025, 14, 58);
    }
  };

  private handleContextMenu = (e: MouseEvent): void => {
    if (this.mode === 'mission') e.preventDefault();
  };

  private handleOrientation = (e: DeviceOrientationEvent): void => {
    if (e.beta !== null && e.gamma !== null) {
      this.gyro.enabled = true;
      this.gyro.beta = e.beta;
      this.gyro.gamma = e.gamma;
    }
  };

  private handleBlur = (): void => {
    this.keys.clear();
    this.mouseFire = false;
    this.hangarDragging = false;
  };

  private bindEvents(): void {
    window.addEventListener('resize', this.handleResize);
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleBlur);
    this.renderer.domElement.addEventListener('pointerdown', this.handlePointerDown);
    window.addEventListener('pointermove', this.handlePointerMove);
    window.addEventListener('pointerup', this.handlePointerUp);
    this.renderer.domElement.addEventListener('wheel', this.handleWheel, { passive: true });
    this.renderer.domElement.addEventListener('contextmenu', this.handleContextMenu);
    window.addEventListener('deviceorientation', this.handleOrientation);
  }

  dispose(): void {
    cancelAnimationFrame(this.rafId);
    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleBlur);
    this.renderer.domElement.removeEventListener('pointerdown', this.handlePointerDown);
    window.removeEventListener('pointermove', this.handlePointerMove);
    window.removeEventListener('pointerup', this.handlePointerUp);
    this.renderer.domElement.removeEventListener('wheel', this.handleWheel);
    this.renderer.domElement.removeEventListener('contextmenu', this.handleContextMenu);
    window.removeEventListener('deviceorientation', this.handleOrientation);
    this.clearWorld();
    if (this.envRT) this.envRT.dispose();
    this.pmrem.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
