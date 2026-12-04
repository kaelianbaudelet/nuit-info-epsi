import type { Room } from '@musee/shared';
import { collides, roomAt, type Box } from './layout';
import { BOT_R, findPath, randomFree, type NavGrid, type Pt, type ViewSpot } from './nav';

/**
 * Comportement des visiteurs automatiques (sans three.js) : aller vers une œuvre, la regarder,
 * repartir vers une autre (de salle en salle), en serrant à droite devant un autre visiteur.
 * Le rendu (clones du personnage du joueur) est dans components/scene/Bots.tsx.
 */
const SPEED = [1.1, 1.45] as const; // m/s, propre à chaque bot
const LOOK = [4, 11] as const; // s devant une œuvre
const TURN = 4; // rad/s
/** Distance minimale entre deux centres (deux rayons + marge). */
const SEP = 2 * BOT_R + 0.06;
const AVOID = 1.6;

export interface Agent { x: number; z: number }
export interface Bot extends Agent {
  yaw: number;
  speed: number;
  path: Pt[];
  goal: ViewSpot | null;
  looking: number;
  wait: number;
  stuck: number;
  seen: string[];
  gait: number;
  moving: boolean;
  /** En conversation avec le joueur : arrêté, tourné vers lui (la visite reprend ensuite). */
  talking: boolean;
  /** Indices des dernières répliques dites (évite les répétitions). */
  said: number[];
  /** Derniers indices donnés (pour ne pas les répéter). */
  hinted: number[];
}

/** État hors React : il survit au remontage du Canvas (changement de qualité), comme `player`. */
export const bots: Bot[] = [];

const rand = ([a, b]: readonly [number, number]) => a + Math.random() * (b - a);
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const yawTo = (dx: number, dz: number) => Math.atan2(-dx, -dz);

/** Se tourne vers (x, z) sans bouger (conversation). */
export function faceTowards(b: Bot, x: number, z: number, dt: number) {
  b.moving = false;
  turn(b, yawTo(x - b.x, z - b.z), dt);
}

function turn(b: Bot, target: number, dt: number) {
  const d = wrap(target - b.yaw);
  b.yaw += Math.max(-TURN * dt, Math.min(TURN * dt, d));
  return d;
}

export function spawn(grid: NavGrid, player: Agent): Bot {
  let at = randomFree(grid);
  for (let k = 0; k < 50; k++) {
    const far = (a: Agent) => (a.x - at[0]) ** 2 + (a.z - at[1]) ** 2 > 4;
    if (far(player) && bots.every(far)) break;
    at = randomFree(grid);
  }
  return {
    x: at[0], z: at[1], yaw: Math.random() * Math.PI * 2, speed: rand(SPEED), path: [], goal: null,
    looking: 0, wait: Math.random() * 3, stuck: 0, seen: [], gait: 0, moving: false, talking: false, said: [], hinted: [],
  };
}

/** Prochaine œuvre : pas déjà vue récemment ni visée par un autre bot, de préférence dans la salle. */
function pickGoal(b: Bot, grid: NavGrid, spots: ViewSpot[], roomId: string | undefined) {
  const free = spots.filter((s) => !b.seen.includes(s.id) && !bots.some((o) => o !== b && o.goal?.id === s.id));
  const weights = free.map((s) => (s.roomId === roomId ? 3 : 1));
  let r = Math.random() * weights.reduce((a, w) => a + w, 0);
  const goal = free.find((_, i) => (r -= weights[i]!) <= 0);
  const path = goal && findPath(grid, [b.x, b.z], goal.at);
  if (!goal || !path) {
    b.wait = 1;
    b.seen = [];
    return;
  }
  b.goal = goal;
  b.path = path;
  b.stuck = 0;
  b.seen = [...b.seen, goal.id].slice(-8);
}

/** Pas possible : pas de mur, et on ne se rapproche pas d'un autre visiteur déjà trop près. */
export function canStep(b: Agent, x: number, z: number, others: Agent[], colliders: Box[]) {
  if (collides(x, z, BOT_R, colliders)) return false;
  return !others.some((o) => {
    const d = (o.x - x) ** 2 + (o.z - z) ** 2;
    return d < SEP * SEP && d < (o.x - b.x) ** 2 + (o.z - b.z) ** 2;
  });
}

export function step(b: Bot, dt: number, grid: NavGrid, spots: ViewSpot[], others: Agent[], rooms: Room[]) {
  b.moving = false;
  if (b.looking > 0) {
    turn(b, yawTo(b.goal!.look[0] - b.x, b.goal!.look[1] - b.z), dt);
    b.looking -= dt;
    if (b.looking <= 0) {
      b.goal = null;
      b.wait = rand([0.3, 1.5]);
    }
    return;
  }
  if (!b.goal) {
    b.wait -= dt;
    if (b.wait <= 0) pickGoal(b, grid, spots, roomAt(b.x, b.z, rooms)?.id);
    return;
  }
  let next = b.path[0];
  while (next && Math.hypot(next[0] - b.x, next[1] - b.z) < 0.25) {
    b.path.shift();
    next = b.path[0];
  }
  const arrive = () => {
    b.looking = rand(LOOK);
    b.path = [];
  };
  if (!next) return arrive();

  // Direction vers le prochain point, déviée vers la droite devant un visiteur qui approche.
  let dx = next[0] - b.x;
  let dz = next[1] - b.z;
  const len = Math.hypot(dx, dz);
  dx /= len;
  dz /= len;
  const rx = -dz; // droite de la marche
  const rz = dx;
  let sx = 0;
  let sz = 0;
  for (const o of others) {
    const ox = o.x - b.x;
    const oz = o.z - b.z;
    const d = Math.hypot(ox, oz);
    if (d > AVOID || d < 1e-3) continue;
    const ahead = (ox * dx + oz * dz) / d;
    if (ahead < 0.2) continue;
    const side = (ox * rx + oz * rz) / d > 0.15 ? -1 : 1; // déjà à notre droite : on passe à gauche
    const k = ((AVOID - d) / AVOID) * ahead * 1.4 * side;
    sx += rx * k;
    sz += rz * k;
  }
  let wx = dx + sx;
  let wz = dz + sz;
  const wl = Math.hypot(wx, wz) || 1;
  wx /= wl;
  wz /= wl;

  // On tourne avant d'avancer franchement (pas de glissade de côté).
  const off = turn(b, yawTo(wx, wz), dt);
  const dist = Math.min(len, b.speed * dt * Math.max(0.25, Math.cos(off)));
  for (const a of [0, -0.6, 0.6, -1.2, 1.2]) {
    // Angle négatif = vers la droite (repère : lacet croissant vers la gauche).
    const c = Math.cos(a);
    const s = Math.sin(a);
    const mx = wx * c + wz * s;
    const mz = -wx * s + wz * c;
    if (canStep(b, b.x + mx * dist, b.z + mz * dist, others, grid.colliders)) {
      b.x += mx * dist;
      b.z += mz * dist;
      b.moving = true;
      break;
    }
  }
  if (b.moving) b.stuck = Math.max(0, b.stuck - dt);
  else b.stuck += dt;
  if (b.stuck > 2) {
    // Bloqué près du but : on regarde d'ici. Sinon on recalcule le chemin, puis on abandonne.
    const g = b.goal;
    if (Math.hypot(g.at[0] - b.x, g.at[1] - b.z) < 1.6) return arrive();
    if (b.stuck > 5) {
      b.goal = null;
      b.wait = rand([0.5, 2]);
    } else if (b.stuck - dt <= 2) b.path = findPath(grid, [b.x, b.z], g.at) ?? b.path;
  }
}

