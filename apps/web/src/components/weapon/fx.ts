import * as THREE from 'three';
import { collides, type Box } from '../../lib/layout';
import { outline, toonGradient } from '../../lib/materials';
import { IMPACT_VARIANTS, impactTexture } from '../../lib/textures';

/**
 * Effets du bazooka, en cubes (placeholders) : un InstancedMesh par système, donc un draw call
 * chacun quel que soit le nombre de particules. Fumée/feu, débris physiques, marques d'impact.
 */

const cube = new THREE.BoxGeometry(1, 1, 1);
const m4 = new THREE.Matrix4();
const q = new THREE.Quaternion();
const e = new THREE.Euler();
const sc = new THREE.Vector3();
const col = new THREE.Color();
export const rand = (a: number, b: number) => a + Math.random() * (b - a);

// ---------- Fumée, feu ----------

/** Dégradés de couleur au fil de la vie d'une bouffée. */
const STOPS = {
  fire: ['#fffbe0', '#ffd23a', '#ff7a1a', '#c2361c', '#3b3330'].map((c) => new THREE.Color(c)),
  smoke: ['#f2efe9', '#bdb7ae', '#7f7973'].map((c) => new THREE.Color(c)),
  dark: ['#6d655e', '#4a4440', '#2d2927'].map((c) => new THREE.Color(c)),
};
export type PuffKind = keyof typeof STOPS;

interface Puff {
  p: THREE.Vector3;
  v: THREE.Vector3;
  age: number;
  life: number;
  size: number;
  kind: PuffKind;
  /** Poussée verticale (m/s²) : la fumée monte. */
  rise: number;
  /** Freinage (1/s). */
  drag: number;
  rot: THREE.Vector3;
  spin: number;
}

export interface PuffOpts {
  kind: PuffKind;
  v?: THREE.Vector3;
  life?: number;
  size?: number;
  rise?: number;
  drag?: number;
}

export class Puffs {
  readonly mesh: THREE.InstancedMesh;
  private list: Puff[] = [];

  constructor(private readonly cap = 600) {
    const material = outline(new THREE.MeshBasicMaterial({ color: '#ffffff' }), { visible: false });
    this.mesh = new THREE.InstancedMesh(cube, material, cap);
    this.mesh.setColorAt(0, col.set('#ffffff')); // alloue instanceColor
    this.mesh.count = 0;
    this.mesh.frustumCulled = false;
  }

  add(p: THREE.Vector3, o: PuffOpts) {
    if (this.list.length >= this.cap) this.list.shift();
    this.list.push({
      p: p.clone(),
      v: o.v?.clone() ?? new THREE.Vector3(),
      age: 0,
      life: o.life ?? 1,
      size: o.size ?? 0.3,
      kind: o.kind,
      rise: o.rise ?? 0,
      drag: o.drag ?? 2,
      rot: new THREE.Vector3(Math.random() * 6, Math.random() * 6, Math.random() * 6),
      spin: rand(-3, 3),
    });
  }

  clear() {
    this.list = [];
    this.mesh.count = 0;
  }

  update(dt: number) {
    this.list = this.list.filter((f) => (f.age += dt) < f.life);
    this.list.forEach((f, i) => {
      f.v.multiplyScalar(Math.max(0, 1 - f.drag * dt));
      f.v.y += f.rise * dt;
      f.p.addScaledVector(f.v, dt);
      f.rot.addScalar(f.spin * dt);
      const t = f.age / f.life;
      // Gonfle très vite, puis rétrécit jusqu'à disparaître.
      const s = f.size * Math.sqrt(Math.min(1, t / 0.12)) * (1 - Math.max(0, (t - 0.55) / 0.45));
      m4.compose(f.p, q.setFromEuler(e.set(f.rot.x, f.rot.y, f.rot.z)), sc.setScalar(Math.max(s, 1e-4)));
      this.mesh.setMatrixAt(i, m4);
      const stops = STOPS[f.kind];
      const k = Math.min(0.999, t) * (stops.length - 1);
      const a = Math.floor(k);
      this.mesh.setColorAt(i, col.copy(stops[a]!).lerp(stops[a + 1]!, k - a));
    });
    this.mesh.count = this.list.length;
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }
}

// ---------- Débris physiques ----------

interface Shard {
  p: THREE.Vector3;
  v: THREE.Vector3;
  r: THREE.Vector3;
  w: THREE.Vector3;
  s: THREE.Vector3;
  awake: boolean;
}

const GRAVITY = 9.8;

/**
 * Morceaux qui volent, rebondissent sur le sol et les murs, puis restent par terre.
 * Tampon circulaire : au-delà de `cap`, les plus anciens sont réutilisés.
 */
export class Debris {
  readonly mesh: THREE.InstancedMesh;
  private shards: Shard[] = [];
  private next = 0;
  colliders: Box[] = [];

  constructor(private readonly cap = 2500) {
    const material = new THREE.MeshToonMaterial({ color: '#ffffff', gradientMap: toonGradient });
    this.mesh = new THREE.InstancedMesh(cube, material, cap);
    this.mesh.setColorAt(0, col.set('#ffffff'));
    this.mesh.count = 0;
    this.mesh.frustumCulled = false;
  }

  add(p: THREE.Vector3, v: THREE.Vector3, size: THREE.Vector3, color: THREE.Color) {
    const i = this.next;
    this.next = (this.next + 1) % this.cap;
    const w = new THREE.Vector3(rand(-12, 12), rand(-12, 12), rand(-12, 12));
    const r = new THREE.Vector3(Math.random() * 6, Math.random() * 6, Math.random() * 6);
    this.shards[i] = { p: p.clone(), v: v.clone(), r, w, s: size.clone(), awake: true };
    this.mesh.setColorAt(i, color);
    this.mesh.count = Math.max(this.mesh.count, i + 1);
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }

  clear() {
    this.shards = [];
    this.next = 0;
    this.mesh.count = 0;
  }

  update(dt: number) {
    let dirty = false;
    this.shards.forEach((d, i) => {
      if (!d.awake) return;
      dirty = true;
      const rad = Math.min(d.s.x, d.s.z) / 2;
      d.v.y -= GRAVITY * dt;
      // Murs : on rebondit axe par axe (même logique que le joueur).
      const nx = d.p.x + d.v.x * dt;
      if (collides(nx, d.p.z, rad, this.colliders)) d.v.x *= -0.35;
      else d.p.x = nx;
      const nz = d.p.z + d.v.z * dt;
      if (collides(d.p.x, nz, rad, this.colliders)) d.v.z *= -0.35;
      else d.p.z = nz;
      d.p.y += d.v.y * dt;
      d.r.addScaledVector(d.w, dt);
      const ground = d.s.y / 2;
      if (d.p.y <= ground) {
        d.p.y = ground;
        if (d.v.y < -1.2) {
          d.v.y *= -0.3;
          d.v.x *= 0.6;
          d.v.z *= 0.6;
          d.w.multiplyScalar(0.5);
        } else {
          // Glisse puis s'immobilise à plat (le cube reste posé sur une face).
          d.v.y = 0;
          const f = Math.max(0, 1 - 8 * dt);
          d.v.x *= f;
          d.v.z *= f;
          d.w.multiplyScalar(f);
          d.r.x += (Math.round(d.r.x / Math.PI) * Math.PI - d.r.x) * Math.min(1, dt * 12);
          d.r.z += (Math.round(d.r.z / Math.PI) * Math.PI - d.r.z) * Math.min(1, dt * 12);
          if (Math.hypot(d.v.x, d.v.z) < 0.05) {
            d.awake = false;
            d.r.x = Math.round(d.r.x / Math.PI) * Math.PI;
            d.r.z = Math.round(d.r.z / Math.PI) * Math.PI;
          }
        }
      }
      m4.compose(d.p, q.setFromEuler(e.set(d.r.x, d.r.y, d.r.z)), d.s);
      this.mesh.setMatrixAt(i, m4);
    });
    if (dirty) this.mesh.instanceMatrix.needsUpdate = true;
  }
}

// ---------- Marques d'impact ----------

const FORWARD = new THREE.Vector3(0, 0, 1);
const RIGHT = new THREE.Vector3();
const UP = new THREE.Vector3();
const roll = new THREE.Quaternion();

/**
 * Marques d'impact plaquées sur les murs, sols et plafonds : une variante tirée au hasard parmi
 * IMPACT_VARIANTS (un InstancedMesh chacune), taille et rotation aléatoires, étirée dans le sens
 * du tir quand il arrive en biais. Matériau éclairé : la marque suit la lumière de la salle.
 */
export class Decals {
  readonly group = new THREE.Group();
  private readonly sets: { mesh: THREE.InstancedMesh; next: number }[] = [];

  constructor(private readonly cap = 24) {
    const plane = new THREE.PlaneGeometry(1, 1);
    for (let v = 0; v < IMPACT_VARIANTS; v++) {
      const material = outline(
        new THREE.MeshToonMaterial({
          map: impactTexture(v),
          gradientMap: toonGradient,
          transparent: true,
          depthWrite: false,
          polygonOffset: true,
          polygonOffsetFactor: -4,
          polygonOffsetUnits: -4,
        }),
        { visible: false },
      );
      const mesh = new THREE.InstancedMesh(plane, material, cap);
      mesh.count = 0;
      mesh.frustumCulled = false;
      mesh.renderOrder = 1; // après les surfaces opaques
      this.sets.push({ mesh, next: 0 });
      this.group.add(mesh);
    }
  }

  clear() {
    for (const set of this.sets) {
      set.mesh.count = 0;
      set.next = 0;
    }
  }

  /** `dir` : direction du projectile (étire la marque quand l'impact est rasant). */
  add(point: THREE.Vector3, normal: THREE.Vector3, size: number, dir?: THREE.Vector3) {
    const set = this.sets[Math.floor(Math.random() * this.sets.length)]!;
    q.setFromUnitVectors(FORWARD, normal);
    let stretch = 1;
    let angle = Math.random() * Math.PI * 2;
    const along = dir ? dir.clone().addScaledVector(normal, -dir.dot(normal)) : null;
    if (dir && along && along.lengthSq() > 1e-4) {
      // Angle de la direction projetée dans le repère local du decal.
      const cos = Math.abs(dir.dot(normal));
      stretch = 1 + Math.min(0.9, (1 / Math.max(cos, 0.2) - 1) * 0.35);
      RIGHT.set(1, 0, 0).applyQuaternion(q);
      UP.set(0, 1, 0).applyQuaternion(q);
      along.normalize();
      if (stretch > 1.05) angle = Math.atan2(along.dot(UP), along.dot(RIGHT)) + (Math.random() - 0.5) * 0.3;
      point = point.clone().addScaledVector(along, size * (stretch - 1) * 0.3);
    }
    q.multiply(roll.setFromAxisAngle(FORWARD, angle));
    m4.compose(point.clone().addScaledVector(normal, 0.008), q, sc.set(size * stretch, size / Math.sqrt(stretch), 1));
    set.mesh.setMatrixAt(set.next, m4);
    set.next = (set.next + 1) % this.cap;
    set.mesh.count = Math.min(this.cap, Math.max(set.mesh.count, set.next || this.cap));
    set.mesh.instanceMatrix.needsUpdate = true;
  }
}
