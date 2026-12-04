import type { Exhibit, Room, Wall } from '@musee/shared';

/** Géométrie pure (sans three.js) : tout le plan est déduit des données. */

export const WALL_T = 0.2;
export const DOOR_H = 3;
export const EYE_H = 1.65;
export const PLAYER_R = 0.3;
export const WALLS: Wall[] = ['N', 'S', 'E', 'W'];

export interface Box {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  id?: string;
}

export interface WallGeom {
  wall: Wall;
  /** true : le mur suit l'axe x (murs N/S). */
  alongX: boolean;
  /** Coordonnée fixe de la limite de salle (z pour N/S, x pour E/W). */
  line: number;
  /** Centre du mur le long de son axe. */
  center: number;
  length: number;
  /** Direction vers l'intérieur de la salle (+1/-1 sur l'axe fixe). */
  inward: 1 | -1;
  /** Rotation Y d'un objet plaqué sur le mur et tourné vers la salle. */
  rotY: number;
}

export function bounds(r: Room): Box {
  return {
    minX: r.position.x - r.size.w / 2,
    maxX: r.position.x + r.size.w / 2,
    minZ: r.position.z - r.size.d / 2,
    maxZ: r.position.z + r.size.d / 2,
  };
}

export function wallGeom(r: Room, wall: Wall): WallGeom {
  const b = bounds(r);
  switch (wall) {
    case 'N': return { wall, alongX: true, line: b.minZ, center: r.position.x, length: r.size.w, inward: 1, rotY: 0 };
    case 'S': return { wall, alongX: true, line: b.maxZ, center: r.position.x, length: r.size.w, inward: -1, rotY: Math.PI };
    case 'W': return { wall, alongX: false, line: b.minX, center: r.position.z, length: r.size.d, inward: 1, rotY: Math.PI / 2 };
    case 'E': return { wall, alongX: false, line: b.maxX, center: r.position.z, length: r.size.d, inward: -1, rotY: -Math.PI / 2 };
  }
}

/** Convertit (position le long du mur, distance au mur, hauteur) en coordonnées monde. */
export function onWall(g: WallGeom, along: number, depth: number, y: number): [number, number, number] {
  const fixed = g.line + g.inward * depth;
  return g.alongX ? [along, y, fixed] : [fixed, y, along];
}

export interface Hole {
  /** Centre de l'ouverture (coordonnée monde le long du mur). */
  at: number;
  width: number;
}

/**
 * Ouvertures d'un mur : ses propres portes ET celles des salles voisines déclarées sur la même ligne.
 * Une porte déclarée d'un seul côté est donc percée des deux côtés.
 */
export function wallHoles(room: Room, wall: Wall, rooms: Room[]): Hole[] {
  const g = wallGeom(room, wall);
  const lo = g.center - g.length / 2;
  const hi = g.center + g.length / 2;
  const holes: Hole[] = [];
  for (const other of rooms) {
    for (const door of other.doors) {
      const og = wallGeom(other, door.wall);
      if (og.alongX !== g.alongX || Math.abs(og.line - g.line) > 0.3) continue;
      const at = og.center + door.offset;
      if (at - door.width / 2 < hi && at + door.width / 2 > lo) holes.push({ at, width: door.width });
    }
  }
  // Fusion des ouvertures qui se chevauchent (porte déclarée des deux côtés).
  holes.sort((a, b) => a.at - b.at);
  const merged: Hole[] = [];
  for (const h of holes) {
    const last = merged[merged.length - 1];
    if (last && h.at - h.width / 2 <= last.at + last.width / 2 + 0.01) {
      const start = last.at - last.width / 2;
      const end = Math.max(last.at + last.width / 2, h.at + h.width / 2);
      last.at = (start + end) / 2;
      last.width = end - start;
    } else merged.push({ ...h });
  }
  return merged;
}

export interface Segment {
  from: number;
  to: number;
  /** Bas et haut du segment (linteau au-dessus d'une porte). */
  y0: number;
  y1: number;
}

/**
 * Découpe un mur en blocs pleins autour des ouvertures.
 * Les murs E/W sont raccourcis de l'épaisseur aux extrémités pour éviter les recouvrements aux angles.
 */
export function wallSegments(room: Room, wall: Wall, rooms: Room[]): { solid: Segment[]; lintels: Segment[] } {
  const g = wallGeom(room, wall);
  const trim = g.alongX ? 0 : WALL_T;
  const lo = g.center - g.length / 2 + trim;
  const hi = g.center + g.length / 2 - trim;
  const h = room.size.h;
  const solid: Segment[] = [];
  const lintels: Segment[] = [];
  let cursor = lo;
  for (const hole of wallHoles(room, wall, rooms)) {
    const a = Math.max(lo, hole.at - hole.width / 2);
    const b = Math.min(hi, hole.at + hole.width / 2);
    if (a > cursor) solid.push({ from: cursor, to: a, y0: 0, y1: h });
    if (h > DOOR_H) lintels.push({ from: a, to: b, y0: DOOR_H, y1: h });
    cursor = Math.max(cursor, b);
  }
  if (cursor < hi) solid.push({ from: cursor, to: hi, y0: 0, y1: h });
  return { solid, lintels };
}

/** Boîte monde (XZ) d'un segment de mur. */
export function segmentBox(room: Room, wall: Wall, s: Segment): Box {
  const g = wallGeom(room, wall);
  const f0 = g.line;
  const f1 = g.line + g.inward * WALL_T;
  const fixMin = Math.min(f0, f1);
  const fixMax = Math.max(f0, f1);
  return g.alongX
    ? { minX: s.from, maxX: s.to, minZ: fixMin, maxZ: fixMax }
    : { minX: fixMin, maxX: fixMax, minZ: s.from, maxZ: s.to };
}

export function boxAround(x: number, z: number, hw: number, hd: number, id?: string): Box {
  return { minX: x - hw, maxX: x + hw, minZ: z - hd, maxZ: z + hd, id };
}

// ---------- Placement des œuvres ----------

export interface Placement {
  position: [number, number, number];
  rotY: number;
}

/** Écart entre la face du mur et le dos du cadre (laisse passer la cimaise du lambris). */
export const FRAME_GAP = 0.07;
const FRAME_DEPTH = WALL_T + FRAME_GAP;

export function framePlacement(room: Room, e: Exhibit): Placement {
  const g = wallGeom(room, e.wall ?? 'N');
  return { position: onWall(g, g.center + e.offset, FRAME_DEPTH, e.heightOnWall), rotY: g.rotY };
}

export function pedestalPlacement(room: Room, e: Exhibit): Placement {
  const p = e.position ?? { x: 0, z: 0 };
  return { position: [room.position.x + p.x, 0, room.position.z + p.z], rotY: 0 };
}

/** Distance au mur des cordons de sécurité. */
export const ROPE_DEPTH = 0.9;

/** Spot dirigé sur une œuvre : position du projecteur au plafond et point visé. */
export interface SpotInfo {
  id: string;
  roomId: string;
  from: [number, number, number];
  target: [number, number, number];
  /** Hauteur du plafond (la tige du projecteur y monte). */
  ceiling: number;
}

/** Hauteur des rails de spots sous le plafond (sous les poutres). */
export const RAIL_DROP = 0.24;

export function spotFor(room: Room, e: Exhibit): SpotInfo {
  const y = room.size.h - RAIL_DROP - 0.16;
  if (e.kind === 'frame') {
    const g = wallGeom(room, e.wall ?? 'N');
    const along = g.center + e.offset;
    return { id: e.id, roomId: room.id, from: onWall(g, along, 1.4, y), target: onWall(g, along, WALL_T, e.heightOnWall), ceiling: room.size.h };
  }
  const [x, , z] = pedestalPlacement(room, e).position;
  return { id: e.id, roomId: room.id, from: [x + 0.8, y, z + 0.8], target: [x, 1.1, z], ceiling: room.size.h };
}

// ---------- Décors (bancs, comptoir…) ----------

export interface Prop {
  id: string;
  kind: 'bench' | 'desk' | 'lamp' | 'plant';
  position: [number, number, number];
  rotY: number;
  /** Demi-dimensions au sol pour la collision ([0, 0] : pas de collision, ex. lampe suspendue). */
  half: [number, number];
}

export function roomProps(room: Room): Prop[] {
  const props: Prop[] = [];
  const { x, z } = room.position;
  if (room.features.includes('benches')) {
    const alongZ = room.size.d >= room.size.w;
    const step = (alongZ ? room.size.d : room.size.w) / 5;
    [-1, 1].forEach((s, i) => {
      props.push({
        id: `${room.id}-banc-${i}`,
        kind: 'bench',
        position: alongZ ? [x, 0, z + s * step] : [x + s * step, 0, z],
        rotY: alongZ ? Math.PI / 2 : 0,
        half: alongZ ? [0.3, 1.05] : [1.05, 0.3],
      });
    });
  }
  // Suspensions le long du grand axe de la salle.
  const alongZ = room.size.d >= room.size.w;
  const long = alongZ ? room.size.d : room.size.w;
  const count = Math.max(1, Math.round(long / 8));
  for (let i = 0; i < count; i++) {
    const t = (i + 0.5) / count - 0.5;
    props.push({
      id: `${room.id}-lampe-${i}`,
      kind: 'lamp',
      position: alongZ ? [x, room.size.h, z + t * long] : [x + t * long, room.size.h, z],
      rotY: 0,
      half: [0, 0],
    });
  }
  if (room.features.includes('plants')) {
    const b = bounds(room);
    const inset = WALL_T + 0.55;
    [
      [b.minX + inset, b.minZ + inset],
      [b.maxX - inset, b.minZ + inset],
      [b.minX + inset, b.maxZ - inset],
      [b.maxX - inset, b.maxZ - inset],
    ].forEach(([px, pz], i) => {
      props.push({ id: `${room.id}-plante-${i}`, kind: 'plant', position: [px!, 0, pz!], rotY: i * 1.3, half: [0.3, 0.3] });
    });
  }
  if (room.features.includes('reception-desk')) {
    const b = bounds(room);
    props.push({ id: `${room.id}-comptoir`, kind: 'desk', position: [b.minX + 2.2, 0, z], rotY: Math.PI / 2, half: [0.45, 1.6] });
  }
  return props;
}

// ---------- Collisions ----------

export function buildColliders(rooms: Room[], exhibits: Exhibit[], destroyed: Record<string, true>): Box[] {
  const boxes: Box[] = [];
  const byId = new Map(rooms.map((r) => [r.id, r]));
  for (const room of rooms) {
    for (const wall of WALLS) {
      for (const s of wallSegments(room, wall, rooms).solid) boxes.push(segmentBox(room, wall, s));
    }
    // Les sorties vers le vide sont infranchissables.
    for (const door of room.doors) {
      if (door.to !== null) continue;
      const g = wallGeom(room, door.wall);
      const at = g.center + door.offset;
      boxes.push(segmentBox(room, door.wall, { from: at - door.width / 2, to: at + door.width / 2, y0: 0, y1: DOOR_H }));
    }
    for (const p of roomProps(room)) {
      if (!destroyed[p.id] && p.half[0] > 0) boxes.push(boxAround(p.position[0], p.position[2], p.half[0], p.half[1], p.id));
    }
  }
  for (const e of exhibits) {
    const room = byId.get(e.roomId);
    if (!room || destroyed[e.id]) continue;
    if (e.kind === 'pedestal') {
      const [x, , z] = pedestalPlacement(room, e).position;
      boxes.push(boxAround(x, z, 0.45, 0.45, e.id));
    } else if (e.featured) {
      const g = wallGeom(room, e.wall ?? 'N');
      const along = g.center + e.offset;
      const half = e.size.w / 2 + 0.25;
      const [px, , pz] = onWall(g, along, ROPE_DEPTH, 0);
      boxes.push(g.alongX ? boxAround(px, pz, half, 0.05, e.id) : boxAround(px, pz, 0.05, half, e.id));
    }
  }
  return boxes;
}

export function collides(x: number, z: number, r: number, boxes: Box[]): boolean {
  for (const b of boxes) {
    if (x + r > b.minX && x - r < b.maxX && z + r > b.minZ && z - r < b.maxZ) return true;
  }
  return false;
}

export function roomAt(x: number, z: number, rooms: Room[]): Room | undefined {
  return rooms.find((r) => {
    const b = bounds(r);
    return x >= b.minX && x <= b.maxX && z >= b.minZ && z <= b.maxZ;
  });
}

/** Point de départ : la première salle, près de son mur sud, face au nord. */
export function spawnPoint(rooms: Room[]): { x: number; z: number; yaw: number } {
  const r = rooms[0];
  if (!r) return { x: 0, z: 0, yaw: 0 };
  return { x: r.position.x, z: r.position.z + r.size.d / 2 - 2.2, yaw: 0 };
}
