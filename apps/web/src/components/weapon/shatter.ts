import * as THREE from 'three';
import { rand, type Debris } from './fx';

/**
 * Bris d'un objet du décor (œuvre, banc, plante…) : son groupe est découpé en cubes de débris qui
 * reprennent ses couleurs ; sur une image, chaque éclat prend la couleur du pixel à sa place.
 */

type AnyMat = THREE.Material & { color?: THREE.Color; map?: THREE.Texture | null };

const matOf = (m: THREE.Mesh) => (Array.isArray(m.material) ? m.material[0] : m.material) as AnyMat | undefined;

/** Surface « solide » : ni halo additif, ni zone de visée invisible. */
export function isSolid(m: AnyMat | undefined): boolean {
  return !!m && m.visible && m.blending !== THREE.AdditiveBlending;
}

function solidMeshes(group: THREE.Object3D): THREE.Mesh[] {
  const out: THREE.Mesh[] = [];
  group.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.isMesh && !(m as THREE.InstancedMesh).isInstancedMesh && isSolid(matOf(m))) out.push(m);
  });
  return out;
}

/** Boîte monde des parties solides (sans le halo du spot, bien plus grand que le cadre). */
export function solidBox(group: THREE.Object3D): THREE.Box3 {
  const box = new THREE.Box3();
  for (const m of solidMeshes(group)) box.expandByObject(m);
  return box;
}

/** Pixels d'une texture réduite à 32×32 (mis en cache), pour colorer les éclats. */
const pixelCache = new Map<string, Uint8ClampedArray | null>();
const PX = 32;
function pixels(tex: THREE.Texture): Uint8ClampedArray | null {
  if (pixelCache.has(tex.uuid)) return pixelCache.get(tex.uuid)!;
  let data: Uint8ClampedArray | null = null;
  try {
    const c = document.createElement('canvas');
    c.width = c.height = PX;
    const ctx = c.getContext('2d');
    if (ctx && tex.image) {
      ctx.drawImage(tex.image as CanvasImageSource, 0, 0, PX, PX);
      data = ctx.getImageData(0, 0, PX, PX).data;
    }
  } catch {
    data = null; // image non lisible : couleur du matériau
  }
  pixelCache.set(tex.uuid, data);
  return data;
}

function colorAt(m: AnyMat, u: number, v: number, out: THREE.Color): THREE.Color {
  out.copy(m.color ?? out.set('#888888'));
  const data = m.map ? pixels(m.map) : null;
  if (data) {
    const x = Math.min(PX - 1, Math.max(0, Math.floor(u * PX)));
    const y = Math.min(PX - 1, Math.max(0, Math.floor((1 - v) * PX)));
    const k = (y * PX + x) * 4;
    out.multiply(new THREE.Color().setRGB(data[k]! / 255, data[k + 1]! / 255, data[k + 2]! / 255, THREE.SRGBColorSpace));
  }
  return out;
}

const local = new THREE.Vector3();
const world = new THREE.Vector3();
const wscale = new THREE.Vector3();
const c = new THREE.Color();

/** Brise le groupe en débris projetés depuis `impact`. Renvoie le nombre d'éclats. */
export function shatter(group: THREE.Object3D, impact: THREE.Vector3, debris: Debris): number {
  group.updateWorldMatrix(true, true);
  const parts = solidMeshes(group).map((mesh) => {
    const geo = mesh.geometry;
    if (!geo.boundingBox) geo.computeBoundingBox();
    const box = geo.boundingBox!;
    const size = box.getSize(new THREE.Vector3()).multiply(mesh.getWorldScale(wscale));
    const [a, b] = [size.x, size.y, size.z].sort((x, y) => y - x);
    return { mesh, box, area: Math.max(a! * b!, 0.002) };
  });
  const total = parts.reduce((s, p) => s + p.area, 0);
  // Beaucoup d'éclats sur les grandes surfaces (tableaux), plafonnés pour rester fluide.
  const budget = Math.min(260, Math.max(50, total * 140));
  let n = 0;
  for (const { mesh, box, area } of parts) {
    const count = Math.max(1, Math.round((budget * area) / total));
    const m = matOf(mesh)!;
    for (let k = 0; k < count; k++) {
      const u = Math.random();
      const v = Math.random();
      local.set(
        box.min.x + u * (box.max.x - box.min.x),
        box.min.y + v * (box.max.y - box.min.y),
        box.min.z + Math.random() * (box.max.z - box.min.z),
      );
      world.copy(local).applyMatrix4(mesh.matrixWorld);
      const out = world.clone().sub(impact);
      const d = out.length();
      out.normalize().multiplyScalar(rand(1.5, 5.5) / (1 + d * 0.5));
      out.x += rand(-1, 1);
      out.y += rand(0.5, 3.5);
      out.z += rand(-1, 1);
      const s = rand(0.03, 0.1);
      debris.add(world, out, new THREE.Vector3(s, s * rand(0.4, 1), s * rand(0.5, 1)), colorAt(m, u, v, c));
      n++;
    }
  }
  return n;
}
