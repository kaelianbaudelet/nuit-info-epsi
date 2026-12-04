import type { Exhibit, Room } from '@musee/shared';
import { ROPE_DEPTH, bounds, collides, onWall, pedestalPlacement, roomAt, wallGeom, type Box } from './layout';

/** Navigation des bots (sans three.js) : grille de cases libres, A*, chemin lissé, points de vue des œuvres. */

export const BOT_R = 0.3;
const CELL = 0.3;
/** Marge en plus du rayon : la grille garde les bots à distance des murs et des cordons. */
const CLEAR = BOT_R + 0.12;

export interface NavGrid {
  x0: number;
  z0: number;
  nx: number;
  nz: number;
  free: Uint8Array;
  colliders: Box[];
}

export type Pt = [number, number];

export function buildNav(rooms: Room[], colliders: Box[]): NavGrid {
  const b = rooms.map(bounds);
  const x0 = Math.min(...b.map((r) => r.minX));
  const z0 = Math.min(...b.map((r) => r.minZ));
  const nx = Math.ceil((Math.max(...b.map((r) => r.maxX)) - x0) / CELL);
  const nz = Math.ceil((Math.max(...b.map((r) => r.maxZ)) - z0) / CELL);
  const free = new Uint8Array(nx * nz);
  for (let j = 0; j < nz; j++) {
    for (let i = 0; i < nx; i++) {
      const x = x0 + (i + 0.5) * CELL;
      const z = z0 + (j + 0.5) * CELL;
      free[j * nx + i] = roomAt(x, z, rooms) && !collides(x, z, CLEAR, colliders) ? 1 : 0;
    }
  }
  return { x0, z0, nx, nz, free, colliders };
}

const center = (g: NavGrid, c: number): Pt => [g.x0 + ((c % g.nx) + 0.5) * CELL, g.z0 + (Math.floor(c / g.nx) + 0.5) * CELL];

/** Case libre la plus proche de (x, z), ou -1. */
function nearestCell(g: NavGrid, x: number, z: number): number {
  const ci = Math.floor((x - g.x0) / CELL);
  const cj = Math.floor((z - g.z0) / CELL);
  for (let r = 0; r < 12; r++) {
    let best = -1;
    let bestD = Infinity;
    for (let j = cj - r; j <= cj + r; j++) {
      for (let i = ci - r; i <= ci + r; i++) {
        if (Math.max(Math.abs(i - ci), Math.abs(j - cj)) !== r || i < 0 || j < 0 || i >= g.nx || j >= g.nz) continue;
        const c = j * g.nx + i;
        if (!g.free[c]) continue;
        const [px, pz] = center(g, c);
        const d = (px - x) ** 2 + (pz - z) ** 2;
        if (d < bestD) [best, bestD] = [c, d];
      }
    }
    if (best >= 0) return best;
  }
  return -1;
}

export function nearestFree(g: NavGrid, x: number, z: number): Pt | null {
  const c = nearestCell(g, x, z);
  return c < 0 ? null : center(g, c);
}

export function randomFree(g: NavGrid): Pt {
  for (;;) {
    const c = Math.floor(Math.random() * g.free.length);
    if (g.free[c]) return center(g, c);
  }
}

/** Segment praticable : toutes les cases traversées sont libres (échantillonné tous les 10 cm). */
export function lineFree(g: NavGrid, a: Pt, b: Pt): boolean {
  const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.1);
  for (let k = 1; k <= n; k++) {
    const t = k / n;
    const i = Math.floor((a[0] + (b[0] - a[0]) * t - g.x0) / CELL);
    const j = Math.floor((a[1] + (b[1] - a[1]) * t - g.z0) / CELL);
    if (i < 0 || j < 0 || i >= g.nx || j >= g.nz || !g.free[j * g.nx + i]) return false;
  }
  return true;
}

/** Tas binaire minimal (case, coût estimé), sans allocation par échange. */
class Heap {
  private c: number[] = [];
  private f: number[] = [];
  get size() { return this.c.length; }
  push(c: number, f: number) {
    let i = this.c.length;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (this.f[p]! <= f) break;
      this.c[i] = this.c[p]!;
      this.f[i] = this.f[p]!;
      i = p;
    }
    this.c[i] = c;
    this.f[i] = f;
  }
  pop(): number {
    const top = this.c[0]!;
    const c = this.c.pop()!;
    const f = this.f.pop()!;
    const n = this.c.length;
    if (!n) return top;
    let i = 0;
    for (;;) {
      const l = 2 * i + 1;
      if (l >= n) break;
      const m = l + 1 < n && this.f[l + 1]! < this.f[l]! ? l + 1 : l;
      if (this.f[m]! >= f) break;
      this.c[i] = this.c[m]!;
      this.f[i] = this.f[m]!;
      i = m;
    }
    this.c[i] = c;
    this.f[i] = f;
    return top;
  }
}

const DIRS: [number, number, number][] = [
  [1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1],
  [1, 1, Math.SQRT2], [1, -1, Math.SQRT2], [-1, 1, Math.SQRT2], [-1, -1, Math.SQRT2],
];

/** A* 8-voisins sur la grille, puis lissage (on saute les points visibles en ligne droite). */
export function findPath(g: NavGrid, from: Pt, to: Pt): Pt[] | null {
  const s = nearestCell(g, from[0], from[1]);
  const t = nearestCell(g, to[0], to[1]);
  if (s < 0 || t < 0) return null;
  const ti = t % g.nx;
  const tj = Math.floor(t / g.nx);
  const h = (c: number) => {
    const dx = Math.abs((c % g.nx) - ti);
    const dz = Math.abs(Math.floor(c / g.nx) - tj);
    return Math.max(dx, dz) + (Math.SQRT2 - 1) * Math.min(dx, dz);
  };
  const cost = new Float32Array(g.free.length).fill(Infinity);
  const prev = new Int32Array(g.free.length).fill(-1);
  const done = new Uint8Array(g.free.length);
  const open = new Heap();
  cost[s] = 0;
  open.push(s, h(s));
  while (open.size) {
    const c = open.pop();
    if (c === t) break;
    if (done[c]) continue;
    done[c] = 1;
    const i = c % g.nx;
    const j = Math.floor(c / g.nx);
    for (const [di, dj, w] of DIRS) {
      const ni = i + di;
      const nj = j + dj;
      if (ni < 0 || nj < 0 || ni >= g.nx || nj >= g.nz) continue;
      const n = nj * g.nx + ni;
      // Diagonale seulement si les deux cases orthogonales sont libres (pas de coin coupé).
      if (!g.free[n] || (di && dj && (!g.free[j * g.nx + ni] || !g.free[nj * g.nx + i]))) continue;
      const nc = cost[c]! + w;
      if (nc < cost[n]!) {
        cost[n] = nc;
        prev[n] = c;
        open.push(n, nc + 1.2 * h(n)); // heuristique gonflée : beaucoup plus rapide, le chemin est lissé ensuite
      }
    }
  }
  if (t !== s && prev[t]! < 0) return null;
  const cells: Pt[] = [];
  for (let c = t; c !== s; c = prev[c]!) cells.push(center(g, c));
  cells.reverse();
  cells[cells.length - 1] = to;
  const path: Pt[] = [];
  let at: Pt = from;
  for (let k = 0; k < cells.length; ) {
    let far = k;
    while (far + 1 < cells.length && lineFree(g, at, cells[far + 1]!)) far++;
    at = cells[far]!;
    path.push(at);
    k = far + 1;
  }
  return path;
}

/** Endroit d'où un visiteur regarde une œuvre, et point regardé. */
export interface ViewSpot {
  id: string;
  roomId: string;
  at: Pt;
  look: Pt;
}

export function viewSpots(g: NavGrid, rooms: Room[], exhibits: Exhibit[], destroyed: Record<string, true>): ViewSpot[] {
  const byId = new Map(rooms.map((r) => [r.id, r]));
  const spots: ViewSpot[] = [];
  for (const e of exhibits) {
    const room = byId.get(e.roomId);
    if (!room || destroyed[e.id]) continue;
    let want: Pt;
    let look: Pt;
    if (e.kind === 'frame') {
      const wg = wallGeom(room, e.wall ?? 'N');
      const along = wg.center + e.offset;
      const [lx, , lz] = onWall(wg, along, 0, 0);
      const [x, , z] = onWall(wg, along, (e.featured ? ROPE_DEPTH : 0.4) + 1.2, 0);
      want = [x, z];
      look = [lx, lz];
    } else {
      const [px, , pz] = pedestalPlacement(room, e).position;
      // Côté du socle tourné vers le centre de la salle.
      const dx = room.position.x - px;
      const dz = room.position.z - pz;
      const len = Math.hypot(dx, dz);
      want = len < 0.01 ? [px, pz + 1.3] : [px + (dx / len) * 1.3, pz + (dz / len) * 1.3];
      look = [px, pz];
    }
    const at = nearestFree(g, want[0], want[1]);
    if (at) spots.push({ id: e.id, roomId: room.id, at, look });
  }
  return spots;
}

/**
 * Copie de la grille où les cases autour de `pts` (visiteurs à l'arrêt, bots…) sont bloquées :
 * un chemin calculé dessus contourne les personnages au lieu de buter dedans.
 */
export function blockAround(g: NavGrid, pts: Pt[], r: number): NavGrid {
  const free = g.free.slice();
  const k = Math.ceil(r / CELL);
  for (const [x, z] of pts) {
    const ci = Math.floor((x - g.x0) / CELL);
    const cj = Math.floor((z - g.z0) / CELL);
    for (let j = cj - k; j <= cj + k; j++) {
      for (let i = ci - k; i <= ci + k; i++) {
        if (i < 0 || j < 0 || i >= g.nx || j >= g.nz) continue;
        const cx = g.x0 + (i + 0.5) * CELL;
        const cz = g.z0 + (j + 0.5) * CELL;
        if ((cx - x) ** 2 + (cz - z) ** 2 <= r * r) free[j * g.nx + i] = 0;
      }
    }
  }
  return { ...g, free };
}
