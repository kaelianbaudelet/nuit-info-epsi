import { useEffect, useId, useMemo, useRef, type SVGProps } from 'react';
import type { Room } from '@musee/shared';
import { bounds, wallGeom } from '../../lib/layout';
import { player } from '../../state/store';

const SIZE = 170;
/** Demi-épaisseur des murs sur la carte (m) : les salles sont séparées par un vide, les portes le franchissent. */
const GAP = 0.45;
const INK = '#2b1d14';

interface Shape {
  x: number;
  y: number;
  w: number;
  h: number;
  r: number;
}

/** Salles (en retrait du mur) et passages des portes, en coordonnées monde (x, z). */
function plan(rooms: Room[]): { rooms: (Shape & { id: string })[]; doors: Shape[] } {
  const out = rooms.map((room) => {
    const b = bounds(room);
    return { id: room.id, x: b.minX + GAP, y: b.minZ + GAP, w: room.size.w - 2 * GAP, h: room.size.d - 2 * GAP, r: 1.2 };
  });
  const doors: Shape[] = [];
  for (const room of rooms)
    for (const d of room.doors) {
      if (!d.to) continue; // sortie vers le vide noir : pas de passage
      const g = wallGeom(room, d.wall);
      const at = g.center + d.offset;
      const t = GAP * 2 + 0.6;
      doors.push(g.alongX ? { x: at - d.width / 2, y: g.line - t / 2, w: d.width, h: t, r: 0 } : { x: g.line - t / 2, y: at - d.width / 2, w: t, h: d.width, r: 0 });
    }
  return { rooms: out, doors };
}

const Rect = ({ s, ...rest }: { s: Shape } & SVGProps<SVGRectElement>) => <rect x={s.x} y={s.y} width={s.w} height={s.h} rx={s.r} {...rest} />;

/**
 * Mini-carte façon jeu vidéo, sans cadre ni fond : salles incolores et translucides, contour encré
 * (une seule silhouette pour salles + portes), salle courante éclairée, flèche du joueur et son champ
 * de vision. La position du joueur est mise à jour hors de React.
 */
export function Minimap({ rooms, currentRoomId }: { rooms: Room[]; currentRoomId: string | null }) {
  const marker = useRef<SVGGElement>(null);
  const ring = `minimap-ring-${useId().replace(/:/g, '')}`;
  const view = useMemo(() => {
    const all = rooms.map(bounds);
    const minX = Math.min(...all.map((b) => b.minX)) - 2;
    const maxX = Math.max(...all.map((b) => b.maxX)) + 2;
    const minZ = Math.min(...all.map((b) => b.minZ)) - 2;
    const maxZ = Math.max(...all.map((b) => b.maxZ)) + 2;
    return { minX, minZ, w: maxX - minX, h: maxZ - minZ };
  }, [rooms]);
  const shapes = useMemo(() => plan(rooms), [rooms]);
  const all = [...shapes.rooms, ...shapes.doors];

  useEffect(() => {
    let raf = 0;
    const tick = () => {
      marker.current?.setAttribute('transform', `translate(${player.x} ${player.z}) rotate(${(-player.yaw * 180) / Math.PI})`);
      raf = requestAnimationFrame(tick);
    };
    tick();
    return () => cancelAnimationFrame(raf);
  }, []);

  const current = rooms.find((r) => r.id === currentRoomId);
  const here = shapes.rooms.find((s) => s.id === currentRoomId);
  return (
    <figure className="minimap">
      <svg
        width={SIZE}
        height={(SIZE * view.h) / view.w}
        viewBox={`${view.minX} ${view.minZ} ${view.w} ${view.h}`}
        role="img"
        aria-label={`Mini-carte du musée${current ? `, vous êtes dans : ${current.name}` : ''}`}
      >
        <defs>
          {/* Contour extérieur de la silhouette (salles + portes) : trait large moins l'intérieur. */}
          <mask id={ring} maskUnits="userSpaceOnUse" x={view.minX} y={view.minZ} width={view.w} height={view.h}>
            {all.map((s, i) => (
              <Rect key={`o${i}`} s={s} fill="#fff" stroke="#fff" strokeWidth={1.3} strokeLinejoin="round" />
            ))}
            {all.map((s, i) => (
              <Rect key={`i${i}`} s={s} fill="#000" />
            ))}
          </mask>
        </defs>
        {/* Sol translucide (opacité de groupe : les recouvrements salle/porte ne se voient pas). */}
        <g opacity={0.28}>
          {all.map((s, i) => (
            <Rect key={i} s={s} fill="#fff" />
          ))}
        </g>
        {here && <Rect s={here} fill="#fff" opacity={0.45} />}
        <rect x={view.minX} y={view.minZ} width={view.w} height={view.h} fill={INK} mask={`url(#${ring})`} opacity={0.9} />
        <g ref={marker}>
          <path d="M0 0 L-5 -9 A10 10 0 0 1 5 -9 Z" fill="#fff" opacity={0.35} />
          <path d="M0 -2.9 L1.9 1.6 L0 0.7 L-1.9 1.6 Z" fill="#ffc93c" stroke={INK} strokeWidth={0.55} strokeLinejoin="round" />
        </g>
      </svg>
      {current && <figcaption>{current.name}</figcaption>}
    </figure>
  );
}
