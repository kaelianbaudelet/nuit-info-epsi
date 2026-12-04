import type { Room, Wall as WallSide } from '@musee/shared';
import { DOOR_H, WALL_T, onWall, wallGeom, wallHoles, wallSegments, type Segment, type WallGeom } from '../../lib/layout';
import { mat, unitBox } from '../../lib/materials';
import type * as THREE from 'three';
import { DOOR_SIGN_Y, DoorSign } from './Signs';

interface Props {
  room: Room;
  wall: WallSide;
  rooms: Room[];
}

const WAINSCOT_H = 0.8;
/** Largeur d'un montant de chambranle. */
const ARCH_W = 0.14;

/** Bloc parallélépipédique le long du mur : de `from` à `to`, de y0 à y1, à `depth` de la limite de salle. */
function Strip({ g, from, to, y0, y1, depth, thick, material, clip }: {
  g: WallGeom; from: number; to: number; y0: number; y1: number; depth: number; thick: number; material: THREE.Material;
  /** Bornes le long du mur : la moulure s'arrête net (aboutement) au lieu de chevaucher sa voisine. */
  clip?: [number, number];
}) {
  if (clip) {
    from = Math.max(from, clip[0]);
    to = Math.min(to, clip[1]);
  }
  const len = to - from;
  if (len <= 0.001) return null;
  const pos = onWall(g, (from + to) / 2, depth, (y0 + y1) / 2);
  const scale: [number, number, number] = g.alongX ? [len, y1 - y0, thick] : [thick, y1 - y0, len];
  return <mesh geometry={unitBox} material={material} position={pos} scale={scale} receiveShadow />;
}

/**
 * Un mur découpé autour des portes, avec lambris, cimaise, plinthe, corniche à gradins,
 * chambranles autour des portes et panneaux de destination.
 */
export function Wall({ room, wall, rooms }: Props) {
  const g = wallGeom(room, wall);
  const { solid, lintels } = wallSegments(room, wall, rooms);
  const dark = room.features.includes('dark');
  const isAccent = room.accentWall === wall;
  const face = isAccent ? mat.accent(room.accentColor, dark) : dark ? mat.wallDark() : mat.wall();
  const wainscot = dark ? mat.wainscotDark() : mat.wainscot();
  const trimMat = dark ? mat.plinth() : mat.trim();
  const h = room.size.h;
  const trim = g.alongX ? 0 : WALL_T;
  const lo = g.center - g.length / 2 + trim;
  const hi = g.center + g.length / 2 - trim;
  const holes = wallHoles(room, wall, rooms).filter((o) => o.at + o.width / 2 > lo && o.at - o.width / 2 < hi);
  const T = WALL_T;

  // Les murs E/O s'arrêtent sur les moulures des murs N/S (qui couvrent les coins) : pas de chevauchement.
  const corner = (protrude: number): [number, number] => (g.alongX ? [lo, hi] : [lo + protrude, hi - protrude]);
  // Les moulures basses s'arrêtent sur les chambranles des portes.
  const trimRanges = solid.map((s) => ({
    from: holes.some((o) => Math.abs(o.at + o.width / 2 - s.from) < 0.01) ? s.from + ARCH_W : s.from,
    to: holes.some((o) => Math.abs(o.at - o.width / 2 - s.to) < 0.01) ? s.to - ARCH_W : s.to,
  }));

  return (
    <group>
      {[...solid, ...lintels].map((s: Segment, i) => (
        <Strip key={`w${i}`} g={g} from={s.from} to={s.to} y0={s.y0} y1={s.y1} depth={T / 2} thick={T} material={face} />
      ))}
      {trimRanges.map((s, i) => (
        <group key={`l${i}`}>
          <Strip g={g} from={s.from} to={s.to} y0={0.16} y1={WAINSCOT_H - 0.02} depth={T + 0.01} thick={0.02} material={wainscot} clip={corner(0.02)} />
          <Strip g={g} from={s.from} to={s.to} y0={WAINSCOT_H - 0.02} y1={WAINSCOT_H + 0.05} depth={T + 0.025} thick={0.05} material={trimMat} clip={corner(0.05)} />
          <Strip g={g} from={s.from} to={s.to} y0={0.002} y1={0.16} depth={T + 0.03} thick={0.06} material={mat.plinth()} clip={corner(0.06)} />
        </group>
      ))}
      {/* Corniche à gradins */}
      <Strip g={g} from={lo} to={hi} y0={h - 0.22} y1={h - 0.14} depth={T + 0.03} thick={0.06} material={trimMat} clip={corner(0.06)} />
      <Strip g={g} from={lo} to={hi} y0={h - 0.14} y1={h - 0.002} depth={T + 0.06} thick={0.12} material={trimMat} clip={corner(0.12)} />
      {/* Chambranles des portes, posés sur un socle plus épais que la plinthe */}
      {holes.map((o, i) => {
        const a = o.at - o.width / 2;
        const b = o.at + o.width / 2;
        const top = Math.min(DOOR_H, h);
        return (
          <group key={`d${i}`}>
            {[[a - ARCH_W, a], [b, b + ARCH_W]].map(([f, t]) => (
              <group key={f}>
                <Strip g={g} from={f!} to={t!} y0={0.22} y1={top + 0.14} depth={T + 0.035} thick={0.07} material={trimMat} clip={corner(0.07)} />
                <Strip g={g} from={f! - 0.01} to={t! + 0.01} y0={0.002} y1={0.22} depth={T + 0.04} thick={0.08} material={mat.plinth()} clip={corner(0.08)} />
              </group>
            ))}
            {h > DOOR_H + 0.2 && <Strip g={g} from={a - 0.2} to={b + 0.2} y0={top + 0.14} y1={top + 0.3} depth={T + 0.045} thick={0.09} material={trimMat} clip={corner(0.09)} />}
          </group>
        );
      })}
      {room.features.includes('neon') && (
        <>
          <Strip g={g} from={lo} to={hi} y0={h - 0.5} y1={h - 0.45} depth={T + 0.02} thick={0.03} material={mat.neon(room.accentColor)} />
          {solid.map((s, i) => (
            <Strip key={`n${i}`} g={g} from={s.from} to={s.to} y0={WAINSCOT_H + 0.08} y1={WAINSCOT_H + 0.11} depth={T + 0.02} thick={0.03} material={mat.neon('#35e0ff')} />
          ))}
        </>
      )}
      {h >= DOOR_H + 0.75 &&
        room.doors
          .filter((d) => d.wall === wall && d.to !== null)
          .map((d) => {
            const target = rooms.find((r) => r.id === d.to);
            if (!target) return null;
            return (
              <DoorSign
                key={d.to}
                text={target.name}
                color={target.accentColor}
                position={onWall(g, g.center + d.offset, T + 0.09, DOOR_SIGN_Y)}
                rotY={g.rotY}
                width={Math.min(Math.max(d.width, 2.6), 3.6)}
              />
            );
          })}
    </group>
  );
}
