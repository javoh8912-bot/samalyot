import * as THREE from 'three';
import { getGlowTexture } from './textures';

export interface PooledParticle {
  active: boolean;
  sprite: THREE.Sprite;
  vel: THREE.Vector3;
  age: number;
  life: number;
  startScale: number;
  endScale: number;
  startAlpha: number;
  gravity: number;
}

export interface PooledShockwave {
  active: boolean;
  mesh: THREE.Mesh;
  age: number;
  life: number;
  maxScale: number;
}

/**
 * Zero-allocation object pool for smoke, fireballs, wingtip vapor, sparks,
 * water splashes, missile trails, and expanding shockwave rings.
 */
export class VfxPool {
  readonly group = new THREE.Group();
  private particles: PooledParticle[] = [];
  private shockwaves: PooledShockwave[] = [];
  private cursor = 0;
  private swCursor = 0;
  activeCount = 0;

  constructor(maxParticles: number) {
    const tex = getGlowTexture();
    for (let i = 0; i < maxParticles; i++) {
      const mat = new THREE.SpriteMaterial({
        map: tex,
        color: '#ffffff',
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      const sp = new THREE.Sprite(mat);
      sp.visible = false;
      this.group.add(sp);
      this.particles.push({
        active: false,
        sprite: sp,
        vel: new THREE.Vector3(),
        age: 0,
        life: 1,
        startScale: 1,
        endScale: 2,
        startAlpha: 1,
        gravity: 0,
      });
    }

    const ringGeo = new THREE.RingGeometry(0.72, 1.0, 28);
    for (let i = 0; i < 16; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: '#ffd166',
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      const mesh = new THREE.Mesh(ringGeo, mat);
      mesh.visible = false;
      this.group.add(mesh);
      this.shockwaves.push({ active: false, mesh, age: 0, life: 0.6, maxScale: 40 });
    }
  }

  spawn(opts: {
    x: number;
    y: number;
    z: number;
    vx?: number;
    vy?: number;
    vz?: number;
    color: string;
    life: number;
    startScale: number;
    endScale: number;
    alpha?: number;
    gravity?: number;
    additive?: boolean;
  }): void {
    const p = this.particles[this.cursor];
    this.cursor = (this.cursor + 1) % this.particles.length;
    p.active = true;
    p.age = 0;
    p.life = opts.life;
    p.startScale = opts.startScale;
    p.endScale = opts.endScale;
    p.startAlpha = opts.alpha ?? 0.9;
    p.gravity = opts.gravity ?? 0;
    p.vel.set(opts.vx ?? 0, opts.vy ?? 0, opts.vz ?? 0);
    p.sprite.position.set(opts.x, opts.y, opts.z);
    p.sprite.scale.set(opts.startScale, opts.startScale, 1);
    const mat = p.sprite.material as THREE.SpriteMaterial;
    mat.color.set(opts.color);
    mat.opacity = p.startAlpha;
    mat.blending = opts.additive ? THREE.AdditiveBlending : THREE.NormalBlending;
    p.sprite.visible = true;
  }

  spawnExplosion(pos: THREE.Vector3, scale = 1, isWater = false): void {
    // Bright fireball core
    const count = Math.min(18, Math.round(10 * scale));
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = (12 + Math.random() * 48) * scale;
      const vy = (Math.random() - (isWater ? 0.05 : 0.35)) * 52 * scale;
      this.spawn({
        x: pos.x + (Math.random() - 0.5) * 6 * scale,
        y: pos.y + (Math.random() - 0.5) * 6 * scale,
        z: pos.z + (Math.random() - 0.5) * 6 * scale,
        vx: Math.cos(ang) * spd,
        vy,
        vz: Math.sin(ang) * spd,
        color: isWater ? '#dff4ff' : i % 3 === 0 ? '#fff3b0' : i % 2 === 0 ? '#ff6a1a' : '#ff2e2e',
        life: 0.45 + Math.random() * 0.45,
        startScale: 10 * scale,
        endScale: 34 * scale,
        alpha: 0.95,
        gravity: isWater ? -45 : 8,
        additive: !isWater,
      });
    }
    // Lingering dark smoke plume
    for (let i = 0; i < Math.round(6 * scale); i++) {
      this.spawn({
        x: pos.x + (Math.random() - 0.5) * 10 * scale,
        y: pos.y + Math.random() * 6 * scale,
        z: pos.z + (Math.random() - 0.5) * 10 * scale,
        vx: (Math.random() - 0.5) * 18,
        vy: 14 + Math.random() * 22,
        vz: (Math.random() - 0.5) * 18,
        color: isWater ? '#b8e0f5' : '#2c2f36',
        life: 1.4 + Math.random() * 1.1,
        startScale: 16 * scale,
        endScale: 52 * scale,
        alpha: 0.58,
        gravity: 4,
      });
    }
    this.spawnShockwave(pos, 55 * scale, isWater ? '#bce8ff' : '#ffb347');
  }

  spawnShockwave(pos: THREE.Vector3, maxScale: number, color = '#ffb347', life = 0.55): void {
    const sw = this.shockwaves[this.swCursor];
    this.swCursor = (this.swCursor + 1) % this.shockwaves.length;
    sw.active = true;
    sw.age = 0;
    sw.life = life;
    sw.maxScale = maxScale;
    sw.mesh.position.copy(pos);
    sw.mesh.scale.setScalar(1);
    sw.mesh.rotation.set(Math.random() * Math.PI, Math.random() * Math.PI, 0);
    (sw.mesh.material as THREE.MeshBasicMaterial).color.set(color);
    (sw.mesh.material as THREE.MeshBasicMaterial).opacity = 0.85;
    sw.mesh.visible = true;
  }

  update(dt: number, camera: THREE.Camera): void {
    let active = 0;
    for (const p of this.particles) {
      if (!p.active) continue;
      p.age += dt;
      if (p.age >= p.life) {
        p.active = false;
        p.sprite.visible = false;
        continue;
      }
      active++;
      const t = p.age / p.life;
      p.vel.y += p.gravity * dt;
      p.sprite.position.addScaledVector(p.vel, dt);
      const s = p.startScale + (p.endScale - p.startScale) * t;
      p.sprite.scale.set(s, s, 1);
      (p.sprite.material as THREE.SpriteMaterial).opacity = p.startAlpha * (1 - t);
    }
    this.activeCount = active;

    for (const sw of this.shockwaves) {
      if (!sw.active) continue;
      sw.age += dt;
      if (sw.age >= sw.life) {
        sw.active = false;
        sw.mesh.visible = false;
        continue;
      }
      const t = sw.age / sw.life;
      const ease = 1 - Math.pow(1 - t, 3);
      sw.mesh.scale.setScalar(1 + sw.maxScale * ease);
      sw.mesh.lookAt(camera.position);
      (sw.mesh.material as THREE.MeshBasicMaterial).opacity = 0.82 * (1 - t);
    }
  }

  clear(): void {
    for (const p of this.particles) {
      p.active = false;
      p.sprite.visible = false;
    }
    for (const sw of this.shockwaves) {
      sw.active = false;
      sw.mesh.visible = false;
    }
    this.activeCount = 0;
  }
}
