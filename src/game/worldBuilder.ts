import * as THREE from 'three';
import { QualityTier, ZoneDef } from '../data/types';
import { QUALITY_PROFILES } from '../data/validators';
import { createOceanMaterial, createSkyMaterial } from './shaders';
import { getBuildingTexture, getCloudTexture, getHangarFloorTexture, getRunwayTexture } from './textures';

export interface CloudVolume {
  x: number;
  y: number;
  z: number;
  r: number;
}

export interface BuildingCollider {
  x: number;
  z: number;
  halfW: number;
  halfD: number;
  topY: number;
}

export interface BuiltWorld {
  group: THREE.Group;
  sunDir: THREE.Vector3;
  sunLight: THREE.DirectionalLight;
  oceanMat: THREE.ShaderMaterial | null;
  clouds: CloudVolume[];
  cloudGroup: THREE.Group;
  weatherPoints: THREE.Points | null;
  animatedRadars: THREE.Object3D[];
  animatedPumpjacks: THREE.Object3D[];
  trafficMeshes: THREE.Object3D[];
  districtMaterials: THREE.MeshStandardMaterial[];
  buildingColliders: BuildingCollider[];
  getHeight: (x: number, z: number) => number;
  findLandPoint: (cx: number, cz: number, spread: number, seed: number) => [number, number, number];
  findSeaPoint: (cx: number, cz: number, spread: number, seed: number) => [number, number];
  update: (time: number, dt: number, playerPos: THREE.Vector3) => void;
  dispose: () => void;
}

function hash2(x: number, z: number): number {
  const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

function valueNoise(x: number, z: number): number {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx);
  const uz = fz * fz * (3 - 2 * fz);
  const a = hash2(ix, iz);
  const b = hash2(ix + 1, iz);
  const c = hash2(ix, iz + 1);
  const d = hash2(ix + 1, iz + 1);
  return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz;
}

function fbm(x: number, z: number, octaves = 4): number {
  let v = 0;
  let amp = 0.5;
  let freq = 1;
  for (let i = 0; i < octaves; i++) {
    v += amp * valueNoise(x * freq, z * freq);
    freq *= 2.04;
    amp *= 0.5;
  }
  return v;
}

function seeded(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/** Deterministic metric terrain heightmap (1u = 1m, sea level = 0). */
export function sampleZoneHeight(zoneId: string, x: number, z: number): number {
  if (zoneId === 'azure-coast') {
    // Multi-island archipelago with a flat airfield plateau on Kestrel Island (0, -1650)
    const islands: Array<[number, number, number, number]> = [
      [0, -1650, 950, 92],
      [-2350, -900, 1050, 165],
      [2450, -2200, 1180, 195],
      [-1400, -3900, 880, 130],
      [1900, 950, 900, 120],
      [-2900, 2200, 1100, 155],
      [3400, -400, 820, 115],
    ];
    let h = -28;
    for (const [ix, iz, r, peak] of islands) {
      const d = Math.hypot(x - ix, z - iz) / r;
      if (d < 1.35) {
        const falloff = Math.max(0, 1 - d * d);
        h = Math.max(h, -24 + falloff * falloff * peak);
      }
    }
    const n = (fbm(x * 0.0012 + 3.1, z * 0.0012 - 1.7, 4) - 0.45) * 68;
    h += n * Math.max(0, Math.min(1, (h + 18) / 40));

    // Flatten Kestrel Island airfield strip (runway around x=0, z=-1650)
    const dx = Math.abs(x);
    const dz = Math.abs(z + 1650);
    if (dx < 360 && dz < 680) {
      const blend = Math.max(0, Math.min(1, Math.max((dx - 220) / 140, (dz - 520) / 160)));
      h = THREE.MathUtils.lerp(18, h, blend);
    }
    return h;
  }

  if (zoneId === 'crimson-desert') {
    const dunes = Math.sin(x * 0.0024 + fbm(x * 0.0008, z * 0.0008, 3) * 4.2) * 26;
    const base = 18 + fbm(x * 0.0007 + 7, z * 0.0007 + 2, 4) * 145;
    // Flat-topped canyon mesas on flanks
    const mesa = fbm(x * 0.0009 - 4, z * 0.0009 + 6, 3);
    const plateau = mesa > 0.64 ? 140 : mesa > 0.56 ? ((mesa - 0.56) / 0.08) * 140 : 0;
    // Keep central corridor relatively navigable for ground targets
    const corridor = Math.min(1, Math.abs(x) / 1400);
    return 12 + dunes * 0.6 + base * 0.45 + plateau * corridor;
  }

  if (zoneId === 'frozen-peaks') {
    const ridge = 1 - Math.abs(fbm(x * 0.0009 + 11, z * 0.0009 - 5, 4) * 2 - 1);
    const fjord = Math.abs(x + Math.sin(z * 0.0006) * 650);
    const fjordMask = THREE.MathUtils.smoothstep(fjord, 350, 1750);
    const h = -22 + fjordMask * (ridge * ridge * 460 + 28);
    // Flat plateau for target base near (650, -1800)
    const bd = Math.hypot(x - 650, z + 1800);
    if (bd < 460) {
      return THREE.MathUtils.lerp(42, h, THREE.MathUtils.smoothstep(bd, 260, 460));
    }
    return h;
  }

  if (zoneId === 'neon-metropolis') {
    // Flat coastal megacity peninsula along z < 400, bay to the south/west
    const coast = x * 0.25 + z * 0.12 + Math.sin(x * 0.0008) * 220;
    if (z < -600 && Math.abs(x) < 2800) return 6;
    if (coast > 520) return -18;
    const d = Math.hypot(x, z + 1800);
    if (d < 2900) return 6;
    return -18 + Math.max(0, 1 - (d - 2900) / 800) * 24;
  }

  // Volcanic Inferno — caldera rim + basalt islands rising from magma sea
  const r = Math.hypot(x, z + 1800);
  const rim = Math.exp(-Math.pow((r - 2400) / 720, 2)) * 280;
  const cone = Math.exp(-Math.pow(r / 760, 2)) * 165;
  const rough = (fbm(x * 0.0014 + 2, z * 0.0014 - 9, 4) - 0.45) * 140;
  return -18 + rim + cone + rough;
}

export function buildZoneWorld(zone: ZoneDef, quality: QualityTier): BuiltWorld {
  const prof = QUALITY_PROFILES[quality];
  const group = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];

  // Sun direction from real elevation/azimuth
  const el = THREE.MathUtils.degToRad(zone.sunElevationDeg);
  const az = THREE.MathUtils.degToRad(zone.sunAzimuthDeg);
  const sunDir = new THREE.Vector3(
    Math.cos(el) * Math.sin(az),
    Math.sin(el),
    Math.cos(el) * Math.cos(az)
  ).normalize();

  // Sky dome
  const skyGeo = new THREE.SphereGeometry(18000, 32, 20);
  const skyMat = createSkyMaterial(
    zone.skyTop,
    zone.skyHorizon,
    sunDir,
    zone.sunHex,
    zone.timeOfDay === 'night' || zone.timeOfDay === 'volcanic'
  );
  const sky = new THREE.Mesh(skyGeo, skyMat);
  group.add(sky);
  disposables.push(skyGeo, skyMat);

  // Lighting: Hemisphere + Directional Sun with soft shadows
  const hemi = new THREE.HemisphereLight(zone.ambientHex, zone.timeOfDay === 'volcanic' ? '#5c1a08' : '#2a3644', zone.timeOfDay === 'night' ? 0.95 : 1.05);
  group.add(hemi);

  const sunLight = new THREE.DirectionalLight(zone.sunHex, zone.sunIntensity);
  sunLight.position.copy(sunDir).multiplyScalar(1400);
  sunLight.castShadow = prof.shadows;
  if (prof.shadows) {
    sunLight.shadow.mapSize.set(prof.shadowMapSize, prof.shadowMapSize);
    sunLight.shadow.camera.near = 100;
    sunLight.shadow.camera.far = 4200;
    const d = 650;
    sunLight.shadow.camera.left = -d;
    sunLight.shadow.camera.right = d;
    sunLight.shadow.camera.top = d;
    sunLight.shadow.camera.bottom = -d;
    sunLight.shadow.bias = -0.0005;
  }
  group.add(sunLight);
  group.add(sunLight.target);

  // Terrain heightmap mesh (16 km × 16 km)
  const size = 16000;
  const segs = prof.terrainSegments;
  const tGeo = new THREE.PlaneGeometry(size, size, segs, segs);
  tGeo.rotateX(-Math.PI / 2);
  const pos = tGeo.attributes.position as THREE.BufferAttribute;
  const colors = new Float32Array(pos.count * 3);
  const col = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const h = sampleZoneHeight(zone.id, x, z);
    pos.setY(i, h);

    if (zone.id === 'azure-coast') {
      if (h < 1.5) col.set('#d8c79e');
      else if (h < 9) col.set('#e2d2a8');
      else if (h < 58) col.set('#3f7044');
      else if (h < 115) col.set('#4c6348');
      else col.set('#6d7278');
    } else if (zone.id === 'crimson-desert') {
      if (h < 55) col.set('#c98f5b');
      else if (h < 120) col.set('#b36f42');
      else col.set('#84492d');
    } else if (zone.id === 'frozen-peaks') {
      if (h < 6) col.set('#7a8c99');
      else if (h < 85) col.set('#586b78');
      else if (h < 165) col.set('#c8d8e6');
      else col.set('#eef5fc');
    } else if (zone.id === 'neon-metropolis') {
      col.set(h > 0 ? '#1b2230' : '#0b1424');
    } else {
      // volcanic
      if (h < 4) col.set('#7d2208');
      else if (h < 60) col.set('#2c2222');
      else col.set('#1b1618');
    }
    // Subtle micro-variation
    const jitter = (hash2(x * 0.05, z * 0.05) - 0.5) * 0.06;
    colors[i * 3] = Math.max(0, Math.min(1, col.r + jitter));
    colors[i * 3 + 1] = Math.max(0, Math.min(1, col.g + jitter));
    colors[i * 3 + 2] = Math.max(0, Math.min(1, col.b + jitter));
  }
  tGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  tGeo.computeVertexNormals();

  const tMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: zone.id === 'neon-metropolis' ? 0.55 : 0.88,
    metalness: zone.id === 'neon-metropolis' ? 0.25 : 0.04,
  });
  const terrain = new THREE.Mesh(tGeo, tMat);
  terrain.receiveShadow = true;
  group.add(terrain);
  disposables.push(tGeo, tMat);

  // Ocean / Magma shader plane
  let oceanMat: THREE.ShaderMaterial | null = null;
  if (zone.hasOcean) {
    const oGeo = new THREE.PlaneGeometry(26000, 26000, prof.waterSegments, prof.waterSegments);
    oGeo.rotateX(-Math.PI / 2);
    oceanMat = createOceanMaterial(
      zone.waterColorDeep,
      zone.waterColorShallow,
      zone.skyHorizon,
      sunDir,
      zone.sunHex,
      zone.fogColor,
      zone.fogNear,
      zone.fogFar,
      zone.id === 'volcanic-inferno'
    );
    const ocean = new THREE.Mesh(oGeo, oceanMat);
    ocean.position.y = 0;
    group.add(ocean);
    disposables.push(oGeo, oceanMat);
  }

  const animatedRadars: THREE.Object3D[] = [];
  const animatedPumpjacks: THREE.Object3D[] = [];
  const trafficMeshes: THREE.Object3D[] = [];
  const districtMaterials: THREE.MeshStandardMaterial[] = [];
  const buildingColliders: BuildingCollider[] = [];
  const rand = seeded(zone.index * 9001);

  // --- Zone-specific landmark infrastructure ---
  if (zone.id === 'azure-coast') {
    // Kestrel Island Airfield (1,100 m runway, hangars, control tower, fuel tanks)
    const rwGeo = new THREE.PlaneGeometry(58, 1080);
    rwGeo.rotateX(-Math.PI / 2);
    const rwMat = new THREE.MeshStandardMaterial({ map: getRunwayTexture(), roughness: 0.78 });
    const rw = new THREE.Mesh(rwGeo, rwMat);
    rw.position.set(0, 18.25, -1650);
    rw.receiveShadow = true;
    group.add(rw);
    disposables.push(rwGeo, rwMat);

    // Apron & hangars
    const apron = new THREE.Mesh(new THREE.BoxGeometry(110, 0.5, 420), new THREE.MeshStandardMaterial({ color: '#3b424c', roughness: 0.85 }));
    apron.position.set(95, 18.1, -1650);
    group.add(apron);
    for (let i = 0; i < 3; i++) {
      const h = new THREE.Mesh(new THREE.CylinderGeometry(22, 22, 46, 12, 1, false, 0, Math.PI), new THREE.MeshStandardMaterial({ color: '#7c8794', roughness: 0.6, metalness: 0.35 }));
      h.rotation.z = Math.PI / 2;
      h.rotation.y = Math.PI / 2;
      h.position.set(125, 18, -1780 + i * 110);
      group.add(h);
    }
    // Control tower + rotating radar
    const tower = new THREE.Mesh(new THREE.BoxGeometry(12, 34, 12), new THREE.MeshStandardMaterial({ color: '#cfd6de', roughness: 0.6 }));
    tower.position.set(78, 35, -1490);
    group.add(tower);
    const cab = new THREE.Mesh(new THREE.CylinderGeometry(10, 8, 6, 8), new THREE.MeshStandardMaterial({ color: '#2b5575', metalness: 0.7, roughness: 0.15 }));
    cab.position.set(78, 54, -1490);
    group.add(cab);
    const tRadar = new THREE.Mesh(new THREE.BoxGeometry(12, 2.2, 0.8), new THREE.MeshStandardMaterial({ color: '#ff6a1a' }));
    tRadar.position.set(78, 60, -1490);
    group.add(tRadar);
    animatedRadars.push(tRadar);

    // Friendly 310m Aircraft Carrier in southern bay (behind spawn)
    const carrier = new THREE.Group();
    carrier.position.set(-420, 0, 1550);
    carrier.rotation.y = 0.18;
    const cHull = new THREE.Mesh(new THREE.BoxGeometry(44, 16, 300), new THREE.MeshStandardMaterial({ color: '#5d6875', metalness: 0.45, roughness: 0.55 }));
    cHull.position.y = 6;
    const cDeck = new THREE.Mesh(new THREE.BoxGeometry(68, 1.5, 316), new THREE.MeshStandardMaterial({ color: '#2f3640', roughness: 0.82 }));
    cDeck.position.y = 14.5;
    const cIsland = new THREE.Mesh(new THREE.BoxGeometry(12, 24, 48), new THREE.MeshStandardMaterial({ color: '#6b7785', roughness: 0.5 }));
    cIsland.position.set(22, 27, -20);
    const cStripe = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.3, 290), new THREE.MeshBasicMaterial({ color: '#f1f5f9' }));
    cStripe.position.set(-4, 15.4, 0);
    carrier.add(cHull, cDeck, cIsland, cStripe);
    group.add(carrier);

    // Instanced tropical trees (strictly placed by altitude & outside runway)
    addInstancedTrees(group, zone.id, prof.treeCount, '#2e6b38', '#4f3a28', 11, 88, rand, disposables, (x, z) => !(Math.abs(x) < 260 && Math.abs(z + 1650) < 620));
  } else if (zone.id === 'crimson-desert') {
    // Oil refinery tanks & animated pumpjacks
    const tankMat = new THREE.MeshStandardMaterial({ color: '#d8d2c7', roughness: 0.5, metalness: 0.4 });
    const darkMat = new THREE.MeshStandardMaterial({ color: '#2e3033', roughness: 0.6, metalness: 0.5 });
    for (let i = 0; i < 10; i++) {
      const tx = -380 + (i % 5) * 140;
      const tz = -1900 + Math.floor(i / 5) * 160;
      const ty = sampleZoneHeight(zone.id, tx, tz);
      const cyl = new THREE.Mesh(new THREE.CylinderGeometry(28, 28, 24, 16), tankMat);
      cyl.position.set(tx, ty + 11, tz);
      group.add(cyl);
    }
    for (let i = 0; i < 8; i++) {
      const px = 420 + (i % 4) * 160;
      const pz = -1650 - Math.floor(i / 4) * 220;
      const py = sampleZoneHeight(zone.id, px, pz);
      const base = new THREE.Mesh(new THREE.BoxGeometry(8, 12, 8), darkMat);
      base.position.set(px, py + 6, pz);
      group.add(base);
      const beam = new THREE.Mesh(new THREE.BoxGeometry(22, 2.4, 2.4), new THREE.MeshStandardMaterial({ color: '#e8590c' }));
      beam.position.set(px, py + 13, pz);
      group.add(beam);
      animatedPumpjacks.push(beam);
    }
  } else if (zone.id === 'frozen-peaks') {
    // Arctic research/radar domes + alpine pines
    const domeMat = new THREE.MeshStandardMaterial({ color: '#e6eff7', roughness: 0.45 });
    for (let i = 0; i < 4; i++) {
      const dx = 520 + (i % 2) * 220;
      const dz = -1920 + Math.floor(i / 2) * 220;
      const dy = sampleZoneHeight(zone.id, dx, dz);
      const dome = new THREE.Mesh(new THREE.SphereGeometry(26, 16, 12, 0, Math.PI * 2, 0, Math.PI / 2), domeMat);
      dome.position.set(dx, dy, dz);
      group.add(dome);
    }
    addInstancedTrees(group, zone.id, Math.floor(prof.treeCount * 0.7), '#274c43', '#3b2e26', 14, 110, rand, disposables);
  } else if (zone.id === 'neon-metropolis') {
    // Real-grid coastal megacity skyscrapers with illuminated curtain walls + power-grid dimming
    const mats: THREE.MeshStandardMaterial[] = [];
    for (let v = 0; v < 4; v++) {
      const tex = getBuildingTexture(true, v);
      const m = new THREE.MeshStandardMaterial({
        map: tex.map,
        emissive: new THREE.Color('#ffffff'),
        emissiveMap: tex.emissiveMap,
        emissiveIntensity: 1.05,
        roughness: 0.25,
        metalness: 0.65,
      });
      mats.push(m);
      districtMaterials.push(m);
      disposables.push(m);
    }
    const beaconMat = new THREE.MeshBasicMaterial({ color: '#ff2e43' });
    const gridStep = 210;
    let placed = 0;
    for (let gx = -9; gx <= 9 && placed < prof.buildingCount; gx++) {
      for (let gz = -18; gz <= -4 && placed < prof.buildingCount; gz++) {
        // Leave central avenue & target plaza clear
        if (Math.abs(gx) <= 1 && gz > -12 && gz < -6) continue;
        if (rand() < 0.24) continue;
        const bx = gx * gridStep + (rand() - 0.5) * 35;
        const bz = gz * gridStep + (rand() - 0.5) * 35;
        const w = 48 + rand() * 58;
        const d = 48 + rand() * 58;
        const centerFactor = Math.max(0.3, 1 - Math.hypot(bx, bz + 2000) / 2800);
        const h = 75 + rand() * 265 * centerFactor;
        const bGeo = new THREE.BoxGeometry(w, h, d);
        const mesh = new THREE.Mesh(bGeo, mats[placed % mats.length]);
        mesh.position.set(bx, 6 + h / 2, bz);
        group.add(mesh);
        buildingColliders.push({ x: bx, z: bz, halfW: w / 2 + 4, halfD: d / 2 + 4, topY: 6 + h });
        if (h > 190) {
          const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 1.4, 24, 6), new THREE.MeshStandardMaterial({ color: '#495057' }));
          spire.position.set(bx, 6 + h + 12, bz);
          group.add(spire);
          const beacon = new THREE.Mesh(new THREE.SphereGeometry(2.2, 6, 6), beaconMat);
          beacon.position.set(bx, 6 + h + 25, bz);
          group.add(beacon);
        }
        placed++;
      }
    }
    // Moving highway traffic streaks
    const carGeo = new THREE.BoxGeometry(3.5, 1.2, 16);
    for (let i = 0; i < 28; i++) {
      const lane = i % 2 === 0 ? -18 : 18;
      const car = new THREE.Mesh(carGeo, new THREE.MeshBasicMaterial({ color: i % 2 === 0 ? '#ffd166' : '#ff3b4e' }));
      car.position.set(lane, 7.5, -800 - i * 110);
      car.userData.dir = i % 2 === 0 ? -1 : 1;
      group.add(car);
      trafficMeshes.push(car);
    }
  }

  // --- Volumetric-style layered cloud banks ---
  const cloudGroup = new THREE.Group();
  const clouds: CloudVolume[] = [];
  const cloudTex = getCloudTexture();
  const cloudTint =
    zone.timeOfDay === 'night' ? '#3a4f78' :
    zone.timeOfDay === 'volcanic' ? '#5c342a' :
    zone.timeOfDay === 'sunset' ? '#ffd6b0' : '#ffffff';

  for (let i = 0; i < prof.cloudCount; i++) {
    const cx = (rand() - 0.5) * 11500;
    const cz = (rand() - 0.5) * 11500 - 1200;
    const cy = 620 + rand() * 720;
    const r = 240 + rand() * 340;
    const mat = new THREE.SpriteMaterial({
      map: cloudTex,
      color: cloudTint,
      transparent: true,
      opacity: zone.timeOfDay === 'night' ? 0.34 : 0.72,
      depthWrite: false,
    });
    const sp = new THREE.Sprite(mat);
    sp.position.set(cx, cy, cz);
    sp.scale.set(r * 3.4, r * 1.45, 1);
    cloudGroup.add(sp);
    clouds.push({ x: cx, y: cy, z: cz, r: r * 0.85 });
  }
  group.add(cloudGroup);

  // --- Weather particles (sandstorm / blizzard / ash fall) ---
  let weatherPoints: THREE.Points | null = null;
  if (zone.weather === 'sandstorm' || zone.weather === 'blizzard' || zone.weather === 'ash_storm') {
    const count = prof.weatherCount;
    const arr = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      arr[i * 3] = (rand() - 0.5) * 900;
      arr[i * 3 + 1] = (rand() - 0.5) * 450;
      arr[i * 3 + 2] = (rand() - 0.5) * 900;
    }
    const wGeo = new THREE.BufferGeometry();
    wGeo.setAttribute('position', new THREE.BufferAttribute(arr, 3));
    const wColor = zone.weather === 'blizzard' ? '#ffffff' : zone.weather === 'sandstorm' ? '#e8b982' : '#ff8a47';
    const wMat = new THREE.PointsMaterial({
      color: wColor,
      size: zone.weather === 'blizzard' ? 3.2 : 3.8,
      transparent: true,
      opacity: zone.weather === 'blizzard' ? 0.7 : 0.55,
      depthWrite: false,
    });
    weatherPoints = new THREE.Points(wGeo, wMat);
    group.add(weatherPoints);
    disposables.push(wGeo, wMat);
  }

  const getHeight = (x: number, z: number) => sampleZoneHeight(zone.id, x, z);

  const findLandPoint = (cx: number, cz: number, spread: number, seed: number): [number, number, number] => {
    const r = seeded(seed);
    for (let attempt = 0; attempt < 40; attempt++) {
      const x = cx + (r() - 0.5) * 2 * Math.max(80, spread);
      const z = cz + (r() - 0.5) * 2 * Math.max(80, spread);
      const h = getHeight(x, z);
      const hx = getHeight(x + 12, z);
      const hz = getHeight(x, z + 12);
      const slope = Math.max(Math.abs(hx - h), Math.abs(hz - h)) / 12;
      if ((!zone.hasOcean || h > 4) && slope < 0.65) {
        return [x, h, z];
      }
    }
    // Safe fallback on known island/plateau
    const fx = zone.id === 'frozen-peaks' ? 650 : 0;
    const fz = -1650;
    const ox = fx + (r() - 0.5) * 320;
    const oz = fz + (r() - 0.5) * 320;
    return [ox, Math.max(6, getHeight(ox, oz)), oz];
  };

  const findSeaPoint = (cx: number, cz: number, spread: number, seed: number): [number, number] => {
    const r = seeded(seed);
    for (let attempt = 0; attempt < 40; attempt++) {
      const x = cx + (r() - 0.5) * 2 * Math.max(200, spread + attempt * 60);
      const z = cz + (r() - 0.5) * 2 * Math.max(200, spread + attempt * 60);
      if (getHeight(x, z) < -6) return [x, z];
    }
    return [-1400, -2900];
  };

  return {
    group,
    sunDir,
    sunLight,
    oceanMat,
    clouds,
    cloudGroup,
    weatherPoints,
    animatedRadars,
    animatedPumpjacks,
    trafficMeshes,
    districtMaterials,
    buildingColliders,
    getHeight,
    findLandPoint,
    findSeaPoint,
    update(time, dt, playerPos) {
      if (oceanMat) oceanMat.uniforms.uTime.value = time;
      // Keep shadow frustum anchored around player for crisp soft shadows
      sunLight.position.copy(playerPos).addScaledVector(sunDir, 1200);
      sunLight.target.position.copy(playerPos);
      sunLight.target.updateMatrixWorld();
      sky.position.copy(playerPos);

      for (const rad of animatedRadars) rad.rotation.y += dt * 1.4;
      for (let i = 0; i < animatedPumpjacks.length; i++) {
        animatedPumpjacks[i].rotation.z = Math.sin(time * 2.1 + i) * 0.32;
      }
      for (const car of trafficMeshes) {
        car.position.z += (car.userData.dir as number) * dt * 42;
        if (car.position.z < -3900) car.position.z = -750;
        if (car.position.z > -750) car.position.z = -3900;
      }
      if (weatherPoints) {
        weatherPoints.position.set(playerPos.x, playerPos.y, playerPos.z);
        const attr = weatherPoints.geometry.attributes.position as THREE.BufferAttribute;
        for (let i = 0; i < attr.count; i++) {
          let x = attr.getX(i) + zone.windMs[0] * dt * 3.5;
          let y = attr.getY(i) - dt * (zone.weather === 'blizzard' ? 28 : 16);
          let z = attr.getZ(i) + zone.windMs[1] * dt * 3.5;
          if (x > 450) x -= 900;
          if (x < -450) x += 900;
          if (y < -225) y += 450;
          if (z > 450) z -= 900;
          if (z < -450) z += 900;
          attr.setXYZ(i, x, y, z);
        }
        attr.needsUpdate = true;
      }
    },
    dispose() {
      for (const d of disposables) d.dispose();
    },
  };
}

function addInstancedTrees(
  group: THREE.Group,
  zoneId: string,
  count: number,
  leafHex: string,
  trunkHex: string,
  minH: number,
  maxH: number,
  rand: () => number,
  disposables: Array<{ dispose: () => void }>,
  filter?: (x: number, z: number) => boolean
) {
  const trunkGeo = new THREE.CylinderGeometry(0.45, 0.7, 7, 5);
  trunkGeo.translate(0, 3.5, 0);
  const leafGeo = new THREE.ConeGeometry(4.2, 11, 6);
  leafGeo.translate(0, 10, 0);
  const trunkMat = new THREE.MeshStandardMaterial({ color: trunkHex, roughness: 0.9 });
  const leafMat = new THREE.MeshStandardMaterial({ color: leafHex, roughness: 0.82 });
  const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, count);
  const leaves = new THREE.InstancedMesh(leafGeo, leafMat, count);
  const dummy = new THREE.Object3D();
  let placed = 0;
  let tries = 0;
  while (placed < count && tries < count * 12) {
    tries++;
    const x = (rand() - 0.5) * 9000;
    const z = (rand() - 0.5) * 9000 - 1000;
    if (filter && !filter(x, z)) continue;
    const h = sampleZoneHeight(zoneId, x, z);
    if (h < minH || h > maxH) continue;
    const s = 0.8 + rand() * 1.1;
    dummy.position.set(x, h - 0.5, z);
    dummy.rotation.set(0, rand() * Math.PI * 2, 0);
    dummy.scale.set(s, s, s);
    dummy.updateMatrix();
    trunks.setMatrixAt(placed, dummy.matrix);
    leaves.setMatrixAt(placed, dummy.matrix);
    placed++;
  }
  trunks.count = placed;
  leaves.count = placed;
  trunks.instanceMatrix.needsUpdate = true;
  leaves.instanceMatrix.needsUpdate = true;
  group.add(trunks, leaves);
  disposables.push(trunkGeo, leafGeo, trunkMat, leafMat);
}

/** Realistic lit military hangar bay for 360° aircraft inspection. */
export function buildHangarEnvironment(): THREE.Group {
  const g = new THREE.Group();

  const floor = new THREE.Mesh(
    new THREE.CircleGeometry(70, 48),
    new THREE.MeshStandardMaterial({ map: getHangarFloorTexture(), roughness: 0.42, metalness: 0.32 })
  );
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  g.add(floor);

  // Turntable ring with orange accent
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(13.5, 14.1, 64),
    new THREE.MeshBasicMaterial({ color: '#ff6a1a', side: THREE.DoubleSide })
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.03;
  g.add(ring);

  const innerRing = new THREE.Mesh(
    new THREE.RingGeometry(9.5, 9.75, 64),
    new THREE.MeshBasicMaterial({ color: '#38d9ff', transparent: true, opacity: 0.45, side: THREE.DoubleSide })
  );
  innerRing.rotation.x = -Math.PI / 2;
  innerRing.position.y = 0.03;
  g.add(innerRing);

  // Arched steel hangar ribs
  const ribMat = new THREE.MeshStandardMaterial({ color: '#1b2636', roughness: 0.55, metalness: 0.65 });
  for (let i = -3; i <= 3; i++) {
    const arch = new THREE.Mesh(new THREE.TorusGeometry(38, 0.75, 8, 32, Math.PI), ribMat);
    arch.position.set(0, 0, i * 14);
    g.add(arch);
  }
  // Overhead LED light bars
  const stripMat = new THREE.MeshBasicMaterial({ color: '#d9ecff' });
  for (let i = -2; i <= 2; i++) {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(18, 0.35, 0.9), stripMat);
    bar.position.set(0, 26, i * 14);
    g.add(bar);
  }

  // Three-point dramatic lighting
  const hemi = new THREE.HemisphereLight('#9ec5f8', '#1b2430', 1.2);
  g.add(hemi);
  const key = new THREE.DirectionalLight('#fff2df', 2.8);
  key.position.set(22, 32, 18);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  g.add(key);
  const rim = new THREE.DirectionalLight('#38d9ff', 1.4);
  rim.position.set(-24, 14, -20);
  g.add(rim);
  const warmFill = new THREE.PointLight('#ff8a3d', 35, 65);
  warmFill.position.set(14, 6, -12);
  g.add(warmFill);

  return g;
}
