import * as THREE from 'three';
import { EnemyTypeId } from '../data/types';

export interface EnemyVisual {
  root: THREE.Group;
  turret?: THREE.Object3D;
  radar?: THREE.Object3D;
  rotors?: THREE.Object3D[];
  weakPointGlow?: THREE.Mesh;
  wake?: THREE.Mesh;
}

const matHostileGrey = new THREE.MeshStandardMaterial({ color: '#505864', metalness: 0.48, roughness: 0.48 });
const matHostileDark = new THREE.MeshStandardMaterial({ color: '#2b3038', metalness: 0.55, roughness: 0.46 });
const matHostileRed = new THREE.MeshStandardMaterial({ color: '#c92a2a', metalness: 0.35, roughness: 0.42 });
const matHostileOlive = new THREE.MeshStandardMaterial({ color: '#5b614b', metalness: 0.28, roughness: 0.66 });
const matHostileSand = new THREE.MeshStandardMaterial({ color: '#9c825c', metalness: 0.25, roughness: 0.7 });
const matNaval = new THREE.MeshStandardMaterial({ color: '#64707d', metalness: 0.52, roughness: 0.48 });
const matDeck = new THREE.MeshStandardMaterial({ color: '#3b434d', metalness: 0.3, roughness: 0.72 });
const matCanopy = new THREE.MeshStandardMaterial({ color: '#1b3b54', metalness: 0.85, roughness: 0.12 });
const matAlly = new THREE.MeshStandardMaterial({ color: '#cfd8e3', metalness: 0.38, roughness: 0.45 });
const matAllyStripe = new THREE.MeshStandardMaterial({ color: '#228be6', metalness: 0.3, roughness: 0.4 });

export function buildEnemyVisual(type: EnemyTypeId): EnemyVisual {
  const root = new THREE.Group();
  let turret: THREE.Object3D | undefined;
  let radar: THREE.Object3D | undefined;
  const rotors: THREE.Object3D[] = [];
  let weakPointGlow: THREE.Mesh | undefined;
  let wake: THREE.Mesh | undefined;

  if (type === 'scout_drone') {
    const body = new THREE.Mesh(new THREE.ConeGeometry(0.9, 7.2, 6), matHostileDark);
    body.rotation.x = -Math.PI / 2;
    body.scale.set(1.2, 1, 0.55);
    root.add(body);
    const wing = new THREE.Mesh(new THREE.BoxGeometry(9.5, 0.16, 1.5), matHostileGrey);
    wing.position.z = 0.5;
    root.add(wing);
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(9.6, 0.2, 0.32), matHostileRed);
    stripe.position.z = 0.5;
    root.add(stripe);
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.35, 8, 8), new THREE.MeshBasicMaterial({ color: '#ff3b4e' }));
    eye.position.set(0, 0.2, -2.4);
    root.add(eye);
  } else if (type === 'light_fighter' || type === 'interceptor' || type === 'elite_ace') {
    const s = type === 'elite_ace' ? 1.25 : type === 'interceptor' ? 1.12 : 1.0;
    const primary = type === 'elite_ace' ? matHostileDark : matHostileGrey;
    const fuse = new THREE.Mesh(new THREE.ConeGeometry(1.1 * s, 14.5 * s, 10), primary);
    fuse.rotation.x = -Math.PI / 2;
    fuse.scale.set(1.25, 1, 0.72);
    root.add(fuse);
    const wing = new THREE.Mesh(new THREE.BoxGeometry(10.2 * s, 0.22, 3.8 * s), primary);
    wing.position.z = 1.4 * s;
    root.add(wing);
    const band = new THREE.Mesh(new THREE.BoxGeometry(10.3 * s, 0.26, 0.65 * s), matHostileRed);
    band.position.z = 1.2 * s;
    root.add(band);
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.22, 2.8 * s, 2.4 * s), primary);
    tail.position.set(0, 1.4 * s, 5.2 * s);
    root.add(tail);
    if (type !== 'light_fighter') {
      tail.position.x = -0.9 * s;
      tail.rotation.z = 0.3;
      const tail2 = tail.clone();
      tail2.position.x = 0.9 * s;
      tail2.rotation.z = -0.3;
      root.add(tail2);
    }
    const can = new THREE.Mesh(new THREE.SphereGeometry(0.62 * s, 10, 8), matCanopy);
    can.scale.set(0.9, 0.7, 2.4);
    can.position.set(0, 0.65 * s, -2.2 * s);
    root.add(can);
    const glow = new THREE.Mesh(
      new THREE.ConeGeometry(0.55 * s, 3.6 * s, 8),
      new THREE.MeshBasicMaterial({ color: type === 'elite_ace' ? '#ff2e63' : '#ff8a1a', transparent: true, opacity: 0.75, blending: THREE.AdditiveBlending })
    );
    glow.rotation.x = Math.PI / 2;
    glow.position.z = 8.4 * s;
    root.add(glow);
  } else if (type === 'heavy_bomber') {
    const fuse = new THREE.Mesh(new THREE.CylinderGeometry(2.0, 1.6, 30, 12), matHostileDark);
    fuse.rotation.x = Math.PI / 2;
    root.add(fuse);
    const nose = new THREE.Mesh(new THREE.ConeGeometry(2.0, 5.5, 12), matHostileGrey);
    nose.rotation.x = -Math.PI / 2;
    nose.position.z = -17.5;
    root.add(nose);
    const wing = new THREE.Mesh(new THREE.BoxGeometry(38, 0.55, 6.2), matHostileGrey);
    wing.position.set(0, 0.4, 1);
    root.add(wing);
    [-11, -5.5, 5.5, 11].forEach((x) => {
      const eng = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.85, 4.8, 10), matHostileDark);
      eng.rotation.x = Math.PI / 2;
      eng.position.set(x, -0.4, -0.5);
      root.add(eng);
    });
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.4, 6.5, 5.5), matHostileRed);
    fin.position.set(0, 3.6, 12.5);
    root.add(fin);
  } else if (type === 'attack_heli') {
    const hull = new THREE.Mesh(new THREE.BoxGeometry(2.2, 2.2, 9.2), matHostileOlive);
    root.add(hull);
    const boom = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.8, 7.5), matHostileOlive);
    boom.position.set(0, 0.5, 7.8);
    root.add(boom);
    const stub = new THREE.Mesh(new THREE.BoxGeometry(6.2, 0.25, 1.4), matHostileDark);
    stub.position.set(0, -0.2, 0.2);
    root.add(stub);
    const glass = new THREE.Mesh(new THREE.BoxGeometry(1.9, 1.2, 2.6), matCanopy);
    glass.position.set(0, 0.4, -3.5);
    root.add(glass);
    const mainRotor = new THREE.Group();
    mainRotor.position.set(0, 1.6, 0);
    const b1 = new THREE.Mesh(new THREE.BoxGeometry(14, 0.08, 0.45), matHostileDark);
    const b2 = b1.clone();
    b2.rotation.y = Math.PI / 2;
    mainRotor.add(b1, b2);
    root.add(mainRotor);
    const tailRotor = new THREE.Mesh(new THREE.BoxGeometry(0.1, 2.8, 0.3), matHostileDark);
    tailRotor.position.set(0.55, 0.8, 11.2);
    root.add(tailRotor);
    rotors.push(mainRotor, tailRotor);
  } else if (type === 'tank') {
    const hull = new THREE.Mesh(new THREE.BoxGeometry(4.2, 1.7, 9.2), matHostileOlive);
    hull.position.y = 0.9;
    root.add(hull);
    const t = new THREE.Group();
    t.position.set(0, 2.1, -0.4);
    const dome = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.1, 4.2), matHostileSand);
    t.add(dome);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 6.2, 8), matHostileDark);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.1, -4.5);
    t.add(barrel);
    root.add(t);
    turret = t;
  } else if (type === 'sam_launcher') {
    const base = new THREE.Mesh(new THREE.BoxGeometry(4.6, 1.8, 11.2), matHostileOlive);
    base.position.y = 0.9;
    root.add(base);
    const t = new THREE.Group();
    t.position.set(0, 2.4, 0.6);
    for (let i = -1; i <= 1; i++) {
      const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 6.4, 8), matHostileGrey);
      tube.rotation.x = Math.PI * 0.3;
      tube.position.set(i * 1.1, 1.6, 0);
      t.add(tube);
    }
    root.add(t);
    turret = t;
    const dish = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.4, 0.25), matHostileRed);
    dish.position.set(0, 3.6, -3.5);
    root.add(dish);
    radar = dish;
  } else if (type === 'aa_turret' || type === 'laser_turret') {
    const ped = new THREE.Mesh(new THREE.CylinderGeometry(3.6, 4.4, 2.8, 8), matHostileDark);
    ped.position.y = 1.4;
    root.add(ped);
    const t = new THREE.Group();
    t.position.y = 3.2;
    const head = new THREE.Mesh(new THREE.BoxGeometry(3.4, 2.0, 3.8), type === 'laser_turret' ? matHostileRed : matHostileGrey);
    t.add(head);
    [-0.7, 0.7].forEach((x) => {
      const b = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 5.2, 8), matHostileDark);
      b.rotation.x = Math.PI * 0.35;
      b.position.set(x, 1.1, -2.6);
      t.add(b);
    });
    if (type === 'laser_turret') {
      const core = new THREE.Mesh(new THREE.SphereGeometry(0.7, 10, 10), new THREE.MeshBasicMaterial({ color: '#ff3b4e' }));
      core.position.set(0, 0.8, -1.8);
      t.add(core);
    }
    root.add(t);
    turret = t;
  } else if (type === 'radar_tower') {
    const bldg = new THREE.Mesh(new THREE.BoxGeometry(11, 6, 11), matHostileGrey);
    bldg.position.y = 3;
    root.add(bldg);
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.8, 10, 8), matHostileDark);
    mast.position.y = 10;
    root.add(mast);
    const r = new THREE.Group();
    r.position.y = 16;
    const dish = new THREE.Mesh(new THREE.BoxGeometry(9.5, 3.6, 0.6), matHostileRed);
    r.add(dish);
    const bar = new THREE.Mesh(new THREE.BoxGeometry(11, 0.5, 0.5), matAlly);
    bar.position.y = 2.4;
    r.add(bar);
    root.add(r);
    radar = r;
  } else if (type === 'substation') {
    const pad = new THREE.Mesh(new THREE.BoxGeometry(22, 1.5, 18), matDeck);
    pad.position.y = 0.75;
    root.add(pad);
    [-6, 0, 6].forEach((x) => {
      const tr = new THREE.Mesh(new THREE.BoxGeometry(4.2, 6.5, 8.5), matHostileGrey);
      tr.position.set(x, 4.5, 0);
      root.add(tr);
      const glow = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.6, 8.7), new THREE.MeshBasicMaterial({ color: '#00f5d4' }));
      glow.position.set(x, 6.5, 0);
      root.add(glow);
    });
  } else if (type === 'warship' || type === 'boss_cruiser') {
    const isBoss = type === 'boss_cruiser';
    const L = isBoss ? 196 : 142;
    const W = isBoss ? 28 : 18;
    const hull = new THREE.Mesh(new THREE.BoxGeometry(W, isBoss ? 11 : 8, L * 0.78), matNaval);
    hull.position.y = 2.5;
    root.add(hull);
    const bow = new THREE.Mesh(new THREE.ConeGeometry(W * 0.7, L * 0.24, 4), matNaval);
    bow.rotation.x = -Math.PI / 2;
    bow.rotation.y = Math.PI / 4;
    bow.scale.set(1, 1, 0.55);
    bow.position.set(0, 3.0, -L * 0.5);
    root.add(bow);
    const deck = new THREE.Mesh(new THREE.BoxGeometry(W * 0.92, 0.8, L * 0.78), matDeck);
    deck.position.y = isBoss ? 8.2 : 6.6;
    root.add(deck);
    // Superstructure bridge & stacks
    const sup1 = new THREE.Mesh(new THREE.BoxGeometry(W * 0.62, isBoss ? 14 : 10, L * 0.28), matNaval);
    sup1.position.set(0, isBoss ? 15 : 11.5, -L * 0.06);
    root.add(sup1);
    const sup2 = new THREE.Mesh(new THREE.BoxGeometry(W * 0.44, isBoss ? 10 : 7, L * 0.14), matHostileDark);
    sup2.position.set(0, isBoss ? 25 : 19, -L * 0.08);
    root.add(sup2);
    const r = new THREE.Mesh(new THREE.BoxGeometry(isBoss ? 14 : 9, 2.2, 0.8), matHostileRed);
    r.position.set(0, isBoss ? 33 : 25, -L * 0.08);
    root.add(r);
    radar = r;
    // Main turret
    const t = new THREE.Group();
    t.position.set(0, isBoss ? 10.5 : 8.5, -L * 0.3);
    const th = new THREE.Mesh(new THREE.BoxGeometry(isBoss ? 9 : 6, 3.5, isBoss ? 11 : 7), matHostileDark);
    t.add(th);
    [-1.8, 1.8].forEach((x) => {
      const b = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.55, isBoss ? 14 : 9, 8), matHostileDark);
      b.rotation.x = Math.PI / 2;
      b.position.set(x, 0.6, -9);
      t.add(b);
    });
    root.add(t);
    turret = t;
    // VLS deck hatch strip
    const vls = new THREE.Mesh(new THREE.BoxGeometry(W * 0.45, 0.6, 18), matHostileRed);
    vls.position.set(0, isBoss ? 8.8 : 7.1, L * 0.2);
    root.add(vls);
    // Wake foam plane
    wake = new THREE.Mesh(
      new THREE.PlaneGeometry(W * 1.9, L * 1.45),
      new THREE.MeshBasicMaterial({ color: '#e6f4ff', transparent: true, opacity: 0.28, depthWrite: false })
    );
    wake.rotation.x = -Math.PI / 2;
    wake.position.set(0, 0.6, L * 0.32);
    root.add(wake);
    if (isBoss) {
      weakPointGlow = new THREE.Mesh(
        new THREE.SphereGeometry(5.5, 14, 14),
        new THREE.MeshBasicMaterial({ color: '#ff5114', transparent: true, opacity: 0.72, blending: THREE.AdditiveBlending })
      );
      weakPointGlow.position.set(0, 20, -L * 0.06);
      root.add(weakPointGlow);
    }
  } else if (type === 'boss_sand_fortress') {
    const hull = new THREE.Mesh(new THREE.BoxGeometry(66, 16, 118), matHostileSand);
    hull.position.y = 10;
    root.add(hull);
    [-28, 28].forEach((x) => {
      const tread = new THREE.Mesh(new THREE.BoxGeometry(12, 12, 124), matHostileDark);
      tread.position.set(x, 6, 0);
      root.add(tread);
    });
    const citadel = new THREE.Mesh(new THREE.BoxGeometry(40, 14, 52), matHostileDark);
    citadel.position.set(0, 24, 4);
    root.add(citadel);
    const t = new THREE.Group();
    t.position.set(0, 32, -14);
    const th = new THREE.Mesh(new THREE.BoxGeometry(20, 7, 24), matHostileRed);
    t.add(th);
    [-4, 4].forEach((x) => {
      const b = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.4, 34, 8), matHostileDark);
      b.rotation.x = Math.PI / 2;
      b.position.set(x, 0, -24);
      t.add(b);
    });
    root.add(t);
    turret = t;
    weakPointGlow = new THREE.Mesh(
      new THREE.SphereGeometry(7, 14, 14),
      new THREE.MeshBasicMaterial({ color: '#ff922b', transparent: true, opacity: 0.75, blending: THREE.AdditiveBlending })
    );
    weakPointGlow.position.set(0, 28, 12);
    root.add(weakPointGlow);
  } else {
    // Airborne mega-bosses: Arctic Carrier, Mothership, Sky Titan
    const isTitan = type === 'boss_sky_titan';
    const isMother = type === 'boss_mothership';
    const span = isTitan ? 205 : isMother ? 130 : 158;
    const len = isTitan ? 175 : isMother ? 130 : 112;
    const coreMat = isTitan ? matHostileDark : isMother ? matHostileDark : matNaval;
    const accent = isTitan ? '#ff3b4e' : isMother ? '#00f5d4' : '#38d9ff';

    if (isMother) {
      const disc = new THREE.Mesh(new THREE.CylinderGeometry(span * 0.5, span * 0.42, 20, 12), coreMat);
      root.add(disc);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(span * 0.44, 3.2, 8, 24), new THREE.MeshBasicMaterial({ color: accent }));
      ring.rotation.x = Math.PI / 2;
      root.add(ring);
      rotors.push(ring);
    } else {
      const spine = new THREE.Mesh(new THREE.BoxGeometry(28, 16, len), coreMat);
      root.add(spine);
      const wing = new THREE.Mesh(new THREE.BoxGeometry(span, 5.5, 42), matHostileGrey);
      wing.position.z = 8;
      root.add(wing);
      const strip = new THREE.Mesh(new THREE.BoxGeometry(span * 0.9, 6.2, 4), new THREE.MeshBasicMaterial({ color: accent }));
      strip.position.z = 8;
      root.add(strip);
      [-span * 0.34, -span * 0.18, span * 0.18, span * 0.34].forEach((x) => {
        const eng = new THREE.Mesh(new THREE.CylinderGeometry(5.2, 4.4, 24, 10), matHostileDark);
        eng.rotation.x = Math.PI / 2;
        eng.position.set(x, -2, 26);
        root.add(eng);
        const glow = new THREE.Mesh(new THREE.ConeGeometry(4.2, 22, 10), new THREE.MeshBasicMaterial({ color: accent, transparent: true, opacity: 0.7, blending: THREE.AdditiveBlending }));
        glow.rotation.x = Math.PI / 2;
        glow.position.set(x, -2, 46);
        root.add(glow);
      });
    }
    weakPointGlow = new THREE.Mesh(
      new THREE.SphereGeometry(isTitan ? 11 : 8, 16, 16),
      new THREE.MeshBasicMaterial({ color: accent, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending })
    );
    weakPointGlow.position.set(0, 6, 0);
    root.add(weakPointGlow);
  }

  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh && obj !== wake && obj !== weakPointGlow) {
      obj.castShadow = true;
      obj.receiveShadow = true;
    }
  });

  return { root, turret, radar, rotors, weakPointGlow, wake };
}

export function buildAllyCargoPlane(): { root: THREE.Group; rotors: THREE.Object3D[] } {
  const root = new THREE.Group();
  const rotors: THREE.Object3D[] = [];
  const fuse = new THREE.Mesh(new THREE.CylinderGeometry(2.4, 2.0, 29, 14), matAlly);
  fuse.rotation.x = Math.PI / 2;
  root.add(fuse);
  const nose = new THREE.Mesh(new THREE.SphereGeometry(2.4, 12, 10), matAlly);
  nose.scale.set(1, 0.95, 1.4);
  nose.position.z = -14.2;
  root.add(nose);
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(4.95, 0.7, 24), matAllyStripe);
  root.add(stripe);
  const wing = new THREE.Mesh(new THREE.BoxGeometry(36, 0.55, 4.8), matAlly);
  wing.position.set(0, 1.8, -1);
  root.add(wing);
  const tail = new THREE.Mesh(new THREE.BoxGeometry(0.45, 7.2, 4.8), matAllyStripe);
  tail.position.set(0, 4.2, 12);
  root.add(tail);
  [-10, -5, 5, 10].forEach((x) => {
    const nac = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.65, 3.8, 10), matHostileGrey);
    nac.rotation.x = Math.PI / 2;
    nac.position.set(x, 1.1, -2.5);
    root.add(nac);
    const prop = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.25, 0.08), matHostileDark);
    prop.position.set(x, 1.1, -4.6);
    root.add(prop);
    rotors.push(prop);
  });
  return { root, rotors };
}
