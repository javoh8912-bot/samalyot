import * as THREE from 'three';
import { AircraftDef, AircraftSkin } from '../data/types';
import { getAircraftPBR } from './textures';

export interface AircraftRig {
  root: THREE.Group;
  body: THREE.Group;
  leftAileron: THREE.Object3D;
  rightAileron: THREE.Object3D;
  leftElevator: THREE.Object3D;
  rightElevator: THREE.Object3D;
  rudders: THREE.Object3D[];
  airbrake: THREE.Object3D | null;
  landingGear: THREE.Group;
  nozzles: THREE.Mesh[];
  afterburners: THREE.Mesh[];
  afterburnerInner: THREE.Mesh[];
  rotors: THREE.Object3D[];
  missileMeshes: THREE.Object3D[];
  bombMeshes: THREE.Object3D[];
  wingtipLeft: THREE.Object3D;
  wingtipRight: THREE.Object3D;
  muzzlePoint: THREE.Object3D;
  strobe: THREE.Mesh;
  hullMaterials: THREE.MeshStandardMaterial[];
  vtolNozzle: THREE.Object3D | null;
}

function makeWingShape(points: Array<[number, number]>, thickness: number, bevel = 0.04): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(points[0][0], points[0][1]);
  for (let i = 1; i < points.length; i++) shape.lineTo(points[i][0], points[i][1]);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: thickness,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel * 0.8,
    bevelSegments: 2,
  });
  // Rotate so shape X->X (span), shape Y->-Z (forward), depth->Y (thickness)
  geo.rotateX(-Math.PI / 2);
  geo.translate(0, -thickness / 2, 0);
  geo.computeVertexNormals();
  return geo;
}

function makeFinShape(points: Array<[number, number]>, thickness: number): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(points[0][0], points[0][1]);
  for (let i = 1; i < points.length; i++) shape.lineTo(points[i][0], points[i][1]);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: thickness,
    bevelEnabled: true,
    bevelThickness: 0.025,
    bevelSize: 0.025,
    bevelSegments: 1,
  });
  // Shape X->Z (aft), Y->Y (up), depth->X
  geo.rotateY(-Math.PI / 2);
  geo.translate(thickness / 2, 0, 0);
  geo.computeVertexNormals();
  return geo;
}

function makeMissileMesh(matBody: THREE.Material, matTip: THREE.Material): THREE.Group {
  const g = new THREE.Group();
  const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 2.6, 8), matBody);
  tube.rotation.x = Math.PI / 2;
  g.add(tube);
  const tip = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.45, 8), matTip);
  tip.rotation.x = -Math.PI / 2;
  tip.position.z = -1.5;
  g.add(tip);
  const finGeo = new THREE.BoxGeometry(0.42, 0.02, 0.36);
  const f1 = new THREE.Mesh(finGeo, matTip);
  f1.position.z = 1.05;
  const f2 = f1.clone();
  f2.rotation.z = Math.PI / 2;
  g.add(f1, f2);
  return g;
}

function makeBombMesh(mat: THREE.Material): THREE.Group {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.18, 1.35, 6, 10), mat);
  body.rotation.x = Math.PI / 2;
  g.add(body);
  const fin = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.03, 0.35), mat);
  fin.position.z = 0.78;
  const fin2 = fin.clone();
  fin2.rotation.z = Math.PI / 2;
  g.add(fin, fin2);
  return g;
}

/**
 * Builds a metric-scaled (1 unit = 1 meter) original military aircraft with animated
 * control surfaces, retractable landing gear, cockpit interior, PBR panel-line skin,
 * hardpoint ordnance, and glowing afterburner plumes. Nose faces -Z.
 */
export function buildAircraftRig(def: AircraftDef, skin: AircraftSkin): AircraftRig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const pbr = getAircraftPBR(skin);
  const hullMat = new THREE.MeshStandardMaterial({
    map: pbr.map,
    bumpMap: pbr.bumpMap,
    bumpScale: 0.035,
    roughnessMap: pbr.roughnessMap,
    metalness: skin.metallic,
    roughness: Math.max(0.18, skin.roughness),
  });
  const secMat = new THREE.MeshStandardMaterial({
    color: skin.secondary,
    bumpMap: pbr.bumpMap,
    bumpScale: 0.025,
    metalness: skin.metallic * 0.9,
    roughness: Math.min(0.85, skin.roughness + 0.08),
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: skin.accent,
    metalness: 0.4,
    roughness: 0.35,
  });
  const darkMetal = new THREE.MeshStandardMaterial({
    color: '#2b3038',
    metalness: 0.85,
    roughness: 0.34,
  });
  const titaniumMat = new THREE.MeshStandardMaterial({
    color: '#5c6066',
    metalness: 0.92,
    roughness: 0.28,
  });
  const intakeMat = new THREE.MeshStandardMaterial({
    color: '#0c1016',
    metalness: 0.2,
    roughness: 0.9,
  });
  const canopyMat = new THREE.MeshPhysicalMaterial({
    color: def.id === 'aurora-zero' || def.id === 'raptor-shadow' ? '#d4a343' : '#3a6b8c',
    metalness: 0.15,
    roughness: 0.06,
    transmission: 0.45,
    transparent: true,
    opacity: 0.78,
    reflectivity: 0.95,
    clearcoat: 1.0,
  });
  const missileBodyMat = new THREE.MeshStandardMaterial({ color: '#dde3ea', roughness: 0.4, metalness: 0.3 });
  const missileTipMat = new THREE.MeshStandardMaterial({ color: '#2f3640', roughness: 0.5, metalness: 0.5 });
  const bombMat = new THREE.MeshStandardMaterial({ color: '#495240', roughness: 0.65, metalness: 0.25 });

  const hullMaterials = [hullMat, secMat, accentMat];

  const L = def.dimensions.lengthM;
  const W = def.dimensions.wingspanM;
  const halfW = W * 0.5;
  const isTwin = ['raptor-shadow', 'thunderbolt-a9', 'phantom-edge', 'storm-eagle', 'nighthawk-prime', 'aurora-zero'].includes(def.id);
  const isQuad = def.id === 'titan-gunship';
  const isStealth = ['raptor-shadow', 'nighthawk-prime', 'aurora-zero'].includes(def.id);
  const isCanard = def.id === 'viper-mk2' || def.id === 'aurora-zero';
  const isVtol = def.id === 'cyclone-vtol';
  const isCAS = def.id === 'thunderbolt-a9';

  // --- Fuselage (sculpted multi-station Lathe / tapered segments) ---
  const fuseRadius = isQuad ? 2.1 : isStealth ? 1.05 : isTwin ? 1.02 : 0.88;
  const fuseWidthScale = isStealth ? 1.65 : isTwin ? 1.38 : isQuad ? 1.08 : 1.15;
  const fuseHeightScale = isStealth ? 0.68 : isQuad ? 1.1 : 0.82;

  const lathePts: THREE.Vector2[] = [
    new THREE.Vector2(0.01, -L * 0.5),
    new THREE.Vector2(fuseRadius * 0.36, -L * 0.42),
    new THREE.Vector2(fuseRadius * 0.72, -L * 0.3),
    new THREE.Vector2(fuseRadius * 0.98, -L * 0.14),
    new THREE.Vector2(fuseRadius * 1.04, L * 0.08),
    new THREE.Vector2(fuseRadius * 0.96, L * 0.28),
    new THREE.Vector2(fuseRadius * (isTwin ? 0.92 : 0.68), L * 0.44),
    new THREE.Vector2(fuseRadius * (isTwin ? 0.78 : 0.52), L * 0.5),
  ];
  const fuseGeo = new THREE.LatheGeometry(lathePts, isStealth ? 8 : 16);
  fuseGeo.rotateX(Math.PI / 2); // +Y of lathe becomes +Z (aft), so -L*0.5 is nose at -Z
  const fuse = new THREE.Mesh(fuseGeo, hullMat);
  fuse.scale.set(fuseWidthScale, fuseHeightScale, 1);
  fuse.castShadow = true;
  fuse.receiveShadow = true;
  body.add(fuse);

  // Radome nose tip (slightly contrasting dielectric cone)
  const radome = new THREE.Mesh(
    new THREE.ConeGeometry(fuseRadius * 0.42 * fuseWidthScale * 0.82, L * 0.14, isStealth ? 8 : 14),
    secMat
  );
  radome.rotation.x = -Math.PI / 2;
  radome.position.set(0, -0.02, -L * 0.45);
  radome.scale.set(1, 1, fuseHeightScale);
  body.add(radome);

  // Pitot probe on non-stealth fighters
  if (!isStealth && !isQuad) {
    const pitot = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.04, 1.1, 6), titaniumMat);
    pitot.rotation.x = Math.PI / 2;
    pitot.position.set(0, -0.02, -L * 0.54);
    body.add(pitot);
  }

  // Dorsal spine fairing
  if (!isQuad) {
    const spine = new THREE.Mesh(new THREE.BoxGeometry(fuseRadius * 0.55, fuseRadius * 0.36, L * 0.48), secMat);
    spine.position.set(0, fuseRadius * fuseHeightScale * 0.68, L * 0.06);
    spine.castShadow = true;
    body.add(spine);
  }

  // --- Cockpit interior + pilot + canopy glass ---
  const cockpitZ = isQuad ? -L * 0.36 : -L * 0.22;
  const cockpitY = fuseRadius * fuseHeightScale * (isQuad ? 0.42 : 0.72);
  const tub = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.35, 2.2), intakeMat);
  tub.position.set(0, cockpitY - 0.12, cockpitZ);
  body.add(tub);
  // Ejection seat + pilot helmet
  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.58, 0.32), darkMetal);
  seat.position.set(0, cockpitY + 0.1, cockpitZ + 0.25);
  seat.rotation.x = -0.22;
  body.add(seat);
  const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 10), new THREE.MeshStandardMaterial({ color: '#eef2f6', roughness: 0.25 }));
  helmet.position.set(0, cockpitY + 0.34, cockpitZ + 0.05);
  body.add(helmet);
  const visor = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 8), new THREE.MeshStandardMaterial({ color: '#111827', metalness: 0.9, roughness: 0.08 }));
  visor.position.set(0, cockpitY + 0.34, cockpitZ - 0.06);
  body.add(visor);

  const canopyGeo = new THREE.SphereGeometry(0.58, isStealth ? 8 : 14, 10);
  const canopy = new THREE.Mesh(canopyGeo, canopyMat);
  canopy.scale.set(isQuad ? 1.8 : 0.92, isQuad ? 0.75 : 0.78, isQuad ? 2.4 : 2.95);
  canopy.position.set(0, cockpitY + 0.18, cockpitZ + 0.08);
  body.add(canopy);
  // Canopy bow frame
  const bow = new THREE.Mesh(new THREE.TorusGeometry(0.52, 0.035, 6, 12, Math.PI), darkMetal);
  bow.position.set(0, cockpitY + 0.12, cockpitZ - 0.25);
  body.add(bow);

  // --- Air intakes ---
  if (isCAS) {
    // High-mounted aft twin turbofan pods (Thunderbolt A9)
    [-1.45, 1.45].forEach((x) => {
      const pod = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.58, 3.6, 14), hullMat);
      pod.rotation.x = Math.PI / 2;
      pod.position.set(x, 1.15, L * 0.2);
      pod.castShadow = true;
      body.add(pod);
      const hole = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.2, 12), intakeMat);
      hole.rotation.x = Math.PI / 2;
      hole.position.set(x, 1.15, L * 0.2 - 1.75);
      body.add(hole);
      const strut = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.24, 1.4), secMat);
      strut.position.set(x * 0.55, 0.85, L * 0.2);
      strut.rotation.z = x > 0 ? 0.45 : -0.45;
      body.add(strut);
    });
    // Nose rotary cannon
    const gun = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 1.8, 10), darkMetal);
    gun.rotation.x = Math.PI / 2;
    gun.position.set(-0.12, -0.42, -L * 0.5);
    body.add(gun);
  } else if (!isQuad) {
    const intakeX = isTwin ? fuseRadius * 1.18 : 0;
    const intakeY = isTwin ? -0.1 : -fuseRadius * 0.72;
    const xs = isTwin ? [-intakeX, intakeX] : [0];
    xs.forEach((x) => {
      const duct = new THREE.Mesh(
        new THREE.BoxGeometry(isTwin ? 0.88 : 1.32, isTwin ? 0.78 : 0.62, L * 0.34),
        secMat
      );
      duct.position.set(x, intakeY, -L * 0.02);
      duct.castShadow = true;
      body.add(duct);
      const mouth = new THREE.Mesh(
        new THREE.BoxGeometry(isTwin ? 0.72 : 1.14, isTwin ? 0.6 : 0.46, 0.22),
        intakeMat
      );
      mouth.position.set(x, intakeY, -L * 0.02 - L * 0.17);
      body.add(mouth);
    });
  }

  // --- Main Wings (distinct aerodynamic planform per aircraft) ---
  let wingPts: Array<[number, number]>;
  const wingThick = isQuad ? 0.42 : isCAS ? 0.28 : 0.18;
  const wingY = isQuad ? fuseRadius * 0.72 : isCAS ? -0.22 : -0.05;

  if (def.id === 'viper-mk2') {
    // Pure cropped delta
    wingPts = [
      [0.7, L * 0.22],
      [halfW, -L * 0.34],
      [halfW, -L * 0.42],
      [0.7, -L * 0.42],
    ];
  } else if (def.id === 'raptor-shadow') {
    // Diamond stealth trapezoidal wing
    wingPts = [
      [1.1, L * 0.14],
      [halfW, -L * 0.18],
      [halfW * 0.92, -L * 0.3],
      [1.1, -L * 0.34],
    ];
  } else if (def.id === 'thunderbolt-a9' || def.id === 'titan-gunship') {
    // High-aspect straight/lightly tapered wing
    wingPts = [
      [isQuad ? 1.8 : 0.9, L * 0.12],
      [halfW, L * 0.04],
      [halfW, -L * 0.1],
      [isQuad ? 1.8 : 0.9, -L * 0.16],
    ];
  } else if (def.id === 'nighthawk-prime') {
    // Deep swept faceted delta bomber
    wingPts = [
      [0.9, L * 0.28],
      [halfW, -L * 0.36],
      [halfW * 0.65, -L * 0.42],
      [0.9, -L * 0.32],
    ];
  } else if (def.id === 'aurora-zero') {
    // Cranked-arrow hypersonic wing
    wingPts = [
      [1.0, L * 0.24],
      [halfW * 0.52, -L * 0.04],
      [halfW, -L * 0.24],
      [halfW * 0.88, -L * 0.38],
      [1.0, -L * 0.35],
    ];
  } else {
    // Classic swept cropped fighter wing (Falcon, Phantom, Storm Eagle, Cyclone)
    wingPts = [
      [0.85, L * 0.14],
      [halfW, -L * 0.16],
      [halfW, -L * 0.28],
      [0.85, -L * 0.3],
    ];
  }

  const rightWingGeo = makeWingShape(wingPts, wingThick);
  const rightWing = new THREE.Mesh(rightWingGeo, hullMat);
  rightWing.position.y = wingY;
  rightWing.castShadow = true;
  rightWing.receiveShadow = true;
  body.add(rightWing);

  const leftWingPts = wingPts.map(([x, y]) => [-x, y] as [number, number]).reverse();
  const leftWing = new THREE.Mesh(makeWingShape(leftWingPts, wingThick), hullMat);
  leftWing.position.y = wingY;
  leftWing.castShadow = true;
  leftWing.receiveShadow = true;
  body.add(leftWing);

  // Wingtip accent stripes / missile rails
  [-1, 1].forEach((side) => {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 2.2), accentMat);
    rail.position.set(side * (halfW - 0.08), wingY, L * (isCAS || isQuad ? 0.03 : 0.22));
    body.add(rail);
  });

  // Animated Ailerons (trailing edge outboard)
  const aileronGeo = new THREE.BoxGeometry(halfW * 0.32, 0.08, 0.65);
  const leftAileron = new THREE.Mesh(aileronGeo, secMat);
  leftAileron.position.set(-halfW * 0.68, wingY, L * (isCAS || isQuad ? 0.13 : 0.28));
  const rightAileron = new THREE.Mesh(aileronGeo, secMat);
  rightAileron.position.set(halfW * 0.68, wingY, L * (isCAS || isQuad ? 0.13 : 0.28));
  body.add(leftAileron, rightAileron);

  // Canards (Viper MK2, Aurora Zero) or Horizontal Stabilators
  const elevSpan = isQuad ? 6.2 : isCAS ? 3.2 : 2.55;
  const elevZ = isCanard ? -L * 0.22 : L * 0.41;
  const elevPts: Array<[number, number]> = [
    [0.55, 0.85],
    [elevSpan, -0.35],
    [elevSpan * 0.92, -1.1],
    [0.55, -0.95],
  ];
  const rightElevator = new THREE.Group();
  rightElevator.position.set(0.35, isQuad ? 1.8 : 0.02, elevZ);
  rightElevator.add(new THREE.Mesh(makeWingShape(elevPts, 0.12, 0.02), hullMat));

  const leftElevator = new THREE.Group();
  leftElevator.position.set(-0.35, isQuad ? 1.8 : 0.02, elevZ);
  leftElevator.add(new THREE.Mesh(makeWingShape(elevPts.map(([x, y]) => [-x, y] as [number, number]).reverse(), 0.12, 0.02), hullMat));
  body.add(leftElevator, rightElevator);

  // --- Vertical Stabilizers & Rudders ---
  const rudders: THREE.Object3D[] = [];
  const finH = isQuad ? 5.6 : def.id === 'nighthawk-prime' ? 2.4 : 3.0;
  const finPts: Array<[number, number]> = [
    [-1.6, 0],
    [0.2, finH],
    [1.45, finH],
    [1.85, 0],
  ];
  const finGeo = makeFinShape(finPts, 0.14);
  const twinTail = ['raptor-shadow', 'storm-eagle', 'cyclone-vtol', 'nighthawk-prime', 'aurora-zero', 'thunderbolt-a9'].includes(def.id);
  const tailCant = ['raptor-shadow', 'cyclone-vtol', 'nighthawk-prime', 'aurora-zero'].includes(def.id) ? 0.42 : 0;

  if (twinTail) {
    const tx = isCAS ? 3.2 : 1.08;
    [-1, 1].forEach((side) => {
      const fg = new THREE.Group();
      fg.position.set(side * tx, isCAS ? 0.1 : 0.45, L * 0.36);
      fg.rotation.z = -side * tailCant;
      const fin = new THREE.Mesh(finGeo, hullMat);
      fin.castShadow = true;
      fg.add(fin);
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.42, 1.35), accentMat);
      stripe.position.set(0, finH * 0.78, 0.85);
      fg.add(stripe);
      const rud = new THREE.Mesh(new THREE.BoxGeometry(0.1, finH * 0.7, 0.55), secMat);
      rud.position.set(0, finH * 0.42, 1.65);
      fg.add(rud);
      rudders.push(rud);
      body.add(fg);
    });
  } else {
    const fg = new THREE.Group();
    fg.position.set(0, isQuad ? 1.8 : 0.5, L * 0.35);
    const fin = new THREE.Mesh(finGeo, hullMat);
    fin.castShadow = true;
    fg.add(fin);
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.48, 1.4), accentMat);
    stripe.position.set(0, finH * 0.8, 0.85);
    fg.add(stripe);
    const rud = new THREE.Mesh(new THREE.BoxGeometry(0.1, finH * 0.72, 0.6), secMat);
    rud.position.set(0, finH * 0.44, 1.68);
    fg.add(rud);
    rudders.push(rud);
    body.add(fg);
  }

  // Dorsal airbrake
  let airbrake: THREE.Object3D | null = null;
  if (!isQuad) {
    const abPivot = new THREE.Group();
    abPivot.position.set(0, fuseRadius * fuseHeightScale * 0.88, L * 0.08);
    const panel = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.08, 1.6), secMat);
    panel.position.z = 0.8;
    abPivot.add(panel);
    body.add(abPivot);
    airbrake = abPivot;
  }

  // --- Exhaust Nozzles & Afterburner Plumes ---
  const nozzles: THREE.Mesh[] = [];
  const afterburners: THREE.Mesh[] = [];
  const afterburnerInner: THREE.Mesh[] = [];
  const rotors: THREE.Object3D[] = [];
  let vtolNozzle: THREE.Object3D | null = null;

  const plumeColor = def.id === 'aurora-zero' ? '#38e8ff' : '#ff7b1a';
  const innerColor = def.id === 'aurora-zero' ? '#e0fbff' : '#fff2b2';

  const nozzlePositions: Array<[number, number, number, number]> = isQuad
    ? [
        [-5.2, wingY - 0.5, -1.8, 0.55],
        [-10.4, wingY - 0.5, -1.2, 0.55],
        [5.2, wingY - 0.5, -1.8, 0.55],
        [10.4, wingY - 0.5, -1.2, 0.55],
      ]
    : isCAS
    ? [
        [-1.45, 1.15, L * 0.2 + 1.9, 0.52],
        [1.45, 1.15, L * 0.2 + 1.9, 0.52],
      ]
    : isTwin
    ? [
        [-0.68, 0, L * 0.5, 0.5],
        [0.68, 0, L * 0.5, 0.5],
      ]
    : [[0, 0, L * 0.5, 0.58]];

  if (isQuad) {
    // 4 wing-mounted turboprop/ducted-fan nacelles + side gunship turrets
    nozzlePositions.forEach(([nx, ny, nz, nr]) => {
      const nac = new THREE.Mesh(new THREE.CylinderGeometry(nr * 1.35, nr * 1.2, 4.4, 12), secMat);
      nac.rotation.x = Math.PI / 2;
      nac.position.set(nx, ny, nz);
      body.add(nac);
      const propGroup = new THREE.Group();
      propGroup.position.set(nx, ny, nz - 2.35);
      for (let b = 0; b < 4; b++) {
        const blade = new THREE.Mesh(new THREE.BoxGeometry(0.28, 3.6, 0.06), darkMetal);
        blade.rotation.z = (b * Math.PI) / 2;
        propGroup.add(blade);
      }
      const spinner = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.7, 8), accentMat);
      spinner.rotation.x = -Math.PI / 2;
      propGroup.add(spinner);
      body.add(propGroup);
      rotors.push(propGroup);
    });
    // Side cannon turret & dorsal radome
    const radomeDish = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 2.6, 0.5, 16), secMat);
    radomeDish.position.set(0, 3.2, 2.5);
    body.add(radomeDish);
    rotors.push(radomeDish);
  } else {
    nozzlePositions.forEach(([nx, ny, nz, nr]) => {
      const pivot = new THREE.Group();
      pivot.position.set(nx, ny, nz);
      const noz = new THREE.Mesh(new THREE.CylinderGeometry(nr, nr * 0.82, 1.05, isStealth ? 8 : 14, 1, true), titaniumMat);
      noz.rotation.x = Math.PI / 2;
      noz.position.z = 0.25;
      pivot.add(noz);
      nozzles.push(noz);

      const glowDisc = new THREE.Mesh(
        new THREE.CircleGeometry(nr * 0.76, 12),
        new THREE.MeshBasicMaterial({ color: plumeColor })
      );
      glowDisc.position.z = 0.1;
      pivot.add(glowDisc);

      const outer = new THREE.Mesh(
        new THREE.ConeGeometry(nr * 0.85, 5.2, 12, 1, true),
        new THREE.MeshBasicMaterial({
          color: plumeColor,
          transparent: true,
          opacity: 0.72,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          side: THREE.DoubleSide,
        })
      );
      outer.rotation.x = Math.PI / 2;
      outer.position.z = 3.1;
      pivot.add(outer);
      afterburners.push(outer);

      const inner = new THREE.Mesh(
        new THREE.ConeGeometry(nr * 0.45, 3.2, 10, 1, true),
        new THREE.MeshBasicMaterial({
          color: innerColor,
          transparent: true,
          opacity: 0.9,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          side: THREE.DoubleSide,
        })
      );
      inner.rotation.x = Math.PI / 2;
      inner.position.z = 2.0;
      pivot.add(inner);
      afterburnerInner.push(inner);

      body.add(pivot);
      if (isVtol) vtolNozzle = pivot;
    });
  }

  // Cyclone VTOL dorsal lift-fan
  if (isVtol) {
    const fan = new THREE.Group();
    fan.position.set(0, fuseRadius * 0.78, -0.8);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.65, 0.08, 6, 16), darkMetal);
    ring.rotation.x = Math.PI / 2;
    fan.add(ring);
    const blades = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.04, 0.2), titaniumMat);
    const blades2 = blades.clone();
    blades2.rotation.y = Math.PI / 2;
    fan.add(blades, blades2);
    body.add(fan);
    rotors.push(fan);
  }

  // --- Underwing Hardpoints with visible missiles & bombs ---
  const missileMeshes: THREE.Object3D[] = [];
  const bombMeshes: THREE.Object3D[] = [];
  const pylonXs = isQuad ? [-3.5, 3.5, -7.8, 7.8] : [-halfW * 0.48, halfW * 0.48, -halfW * 0.74, halfW * 0.74];
  pylonXs.forEach((px, idx) => {
    const pylon = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.48, 1.3), secMat);
    pylon.position.set(px, wingY - 0.28, L * 0.08);
    body.add(pylon);
    if (idx < 2 && (isCAS || isQuad || def.id === 'nighthawk-prime')) {
      const b = makeBombMesh(bombMat);
      b.position.set(px, wingY - 0.65, L * 0.08);
      body.add(b);
      bombMeshes.push(b);
    } else {
      const m = makeMissileMesh(missileBodyMat, missileTipMat);
      m.position.set(px, wingY - 0.6, L * 0.08);
      body.add(m);
      missileMeshes.push(m);
    }
  });
  // Wingtip missiles on fighters
  if (!isQuad && !isStealth) {
    [-1, 1].forEach((side) => {
      const m = makeMissileMesh(missileBodyMat, missileTipMat);
      m.position.set(side * (halfW + 0.02), wingY, L * 0.2);
      body.add(m);
      missileMeshes.push(m);
    });
  }

  // --- Retractable Landing Gear ---
  const landingGear = new THREE.Group();
  const wheelGeo = new THREE.CylinderGeometry(0.34, 0.34, 0.22, 12);
  wheelGeo.rotateZ(Math.PI / 2);
  const tireMat = new THREE.MeshStandardMaterial({ color: '#17191c', roughness: 0.9 });
  const gearY = -fuseRadius * fuseHeightScale - 0.95;
  const gearSpecs: Array<[number, number, number]> = [
    [0, gearY, -L * 0.28],
    [-1.45, gearY, L * 0.12],
    [1.45, gearY, L * 0.12],
  ];
  gearSpecs.forEach(([gx, gy, gz]) => {
    const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.07, 1.45, 8), titaniumMat);
    strut.position.set(gx, gy + 0.72, gz);
    landingGear.add(strut);
    const wheel = new THREE.Mesh(wheelGeo, tireMat);
    wheel.position.set(gx, gy, gz);
    landingGear.add(wheel);
    const door = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.65, 1.1), secMat);
    door.position.set(gx + (gx >= 0 ? 0.28 : -0.28), gy + 1.15, gz);
    landingGear.add(door);
  });
  body.add(landingGear);

  // --- Navigation lights & strobe ---
  const navL = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), new THREE.MeshBasicMaterial({ color: '#ff2e43' }));
  navL.position.set(-halfW, wingY + 0.08, L * 0.2);
  const navR = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), new THREE.MeshBasicMaterial({ color: '#2eff8a' }));
  navR.position.set(halfW, wingY + 0.08, L * 0.2);
  const strobe = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 8), new THREE.MeshBasicMaterial({ color: '#ffffff' }));
  strobe.position.set(0, finH + 0.45, L * 0.38);
  body.add(navL, navR, strobe);

  // Anchors for wingtip vortices & gun muzzle
  const wingtipLeft = new THREE.Object3D();
  wingtipLeft.position.set(-halfW, wingY, L * 0.28);
  const wingtipRight = new THREE.Object3D();
  wingtipRight.position.set(halfW, wingY, L * 0.28);
  const muzzlePoint = new THREE.Object3D();
  muzzlePoint.position.set(0, -0.2, -L * 0.56);
  body.add(wingtipLeft, wingtipRight, muzzlePoint);

  return {
    root,
    body,
    leftAileron,
    rightAileron,
    leftElevator,
    rightElevator,
    rudders,
    airbrake,
    landingGear,
    nozzles,
    afterburners,
    afterburnerInner,
    rotors,
    missileMeshes,
    bombMeshes,
    wingtipLeft,
    wingtipRight,
    muzzlePoint,
    strobe,
    hullMaterials,
    vtolNozzle,
  };
}

export function updateAircraftRig(
  rig: AircraftRig,
  opts: {
    time: number;
    pitchInput: number;
    rollInput: number;
    yawInput: number;
    throttle: number;
    afterburner: boolean;
    braking: boolean;
    gearProgress: number; // 0 = retracted, 1 = deployed
    missilesLeft: number;
    bombsLeft: number;
    cloaked?: boolean;
    hovering?: boolean;
    gLoad?: number;
  }
): void {
  const { time, pitchInput, rollInput, yawInput, throttle, afterburner, braking, gearProgress } = opts;

  rig.leftAileron.rotation.x = THREE.MathUtils.lerp(rig.leftAileron.rotation.x, rollInput * 0.45, 0.2);
  rig.rightAileron.rotation.x = THREE.MathUtils.lerp(rig.rightAileron.rotation.x, -rollInput * 0.45, 0.2);
  rig.leftElevator.rotation.x = THREE.MathUtils.lerp(rig.leftElevator.rotation.x, pitchInput * 0.38, 0.2);
  rig.rightElevator.rotation.x = THREE.MathUtils.lerp(rig.rightElevator.rotation.x, pitchInput * 0.38, 0.2);
  for (const r of rig.rudders) {
    r.rotation.y = THREE.MathUtils.lerp(r.rotation.y, yawInput * 0.38, 0.2);
  }
  if (rig.airbrake) {
    rig.airbrake.rotation.x = THREE.MathUtils.lerp(rig.airbrake.rotation.x, braking ? -0.78 : 0, 0.14);
  }

  // Landing gear smooth retraction
  rig.landingGear.visible = gearProgress > 0.02;
  rig.landingGear.scale.set(1, Math.max(0.01, gearProgress), 1);
  rig.landingGear.position.y = (1 - gearProgress) * 1.1;

  // Afterburner flame flicker & nozzle dilation
  const flicker = 0.88 + Math.sin(time * 58) * 0.12 + Math.cos(time * 91) * 0.06;
  const lenScale = afterburner ? 1.45 * flicker : (0.18 + throttle * 0.55) * flicker;
  const radScale = afterburner ? 1.12 : 0.72 + throttle * 0.24;
  for (const ab of rig.afterburners) {
    ab.visible = throttle > 0.08 || afterburner;
    ab.scale.set(radScale, lenScale, radScale);
    (ab.material as THREE.MeshBasicMaterial).opacity = afterburner ? 0.82 : 0.35 + throttle * 0.3;
  }
  for (const abi of rig.afterburnerInner) {
    abi.visible = throttle > 0.2 || afterburner;
    abi.scale.set(radScale * 0.9, lenScale * 0.85, radScale * 0.9);
  }
  for (const noz of rig.nozzles) {
    const open = afterburner ? 1.12 : 0.95 + throttle * 0.08;
    noz.scale.set(open, 1, open);
  }

  // VTOL nozzle swivel
  if (rig.vtolNozzle) {
    rig.vtolNozzle.rotation.x = THREE.MathUtils.lerp(rig.vtolNozzle.rotation.x, opts.hovering ? Math.PI * 0.46 : 0, 0.1);
  }

  // Rotors / turboprops / lift fan
  for (const rot of rig.rotors) {
    if (rot.children.length > 0 && rot.children[0] instanceof THREE.Mesh && (rot.children[0].geometry as THREE.BufferGeometry).type === 'TorusGeometry') {
      rot.rotation.y += opts.hovering ? 0.65 : 0.12;
    } else {
      rot.rotation.z += 0.55 + throttle * 0.5;
    }
  }

  // Subtle wing flex under G-load
  const g = opts.gLoad ?? 1;
  rig.body.scale.y = THREE.MathUtils.lerp(rig.body.scale.y, 1 + Math.max(-0.02, Math.min(0.04, (g - 1) * 0.008)), 0.15);

  // Visible ordnance matches remaining count
  rig.missileMeshes.forEach((m, i) => {
    m.visible = i < opts.missilesLeft;
  });
  rig.bombMeshes.forEach((b, i) => {
    b.visible = i < opts.bombsLeft;
  });

  // Tail anti-collision strobe
  rig.strobe.visible = Math.sin(time * 7.5) > 0.82;

  // Cloak shimmer
  const cloaked = Boolean(opts.cloaked);
  for (const mat of rig.hullMaterials) {
    if (cloaked) {
      mat.transparent = true;
      mat.opacity = 0.24 + Math.sin(time * 18) * 0.06;
    } else if (mat.transparent) {
      mat.transparent = false;
      mat.opacity = 1;
    }
  }
}
