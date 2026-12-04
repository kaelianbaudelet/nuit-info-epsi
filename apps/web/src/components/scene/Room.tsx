import { useMemo } from 'react';
import * as THREE from 'three';
import type { Room as RoomData } from '@musee/shared';
import { RAIL_DROP, WALLS, roomProps } from '../../lib/layout';
import { mat, toon, unitBox, unitPlane } from '../../lib/materials';
import { parquetTexture } from '../../lib/textures';
import { useGame } from '../../state/store';
import { Wall } from './Wall';
import { Bench, PendantLamp, Plant } from './Props';
import { MuseumMap, ReceptionDesk, WelcomeSign } from './Signs';

/** Plan avec UV en mètres : le parquet garde la même échelle quelle que soit la salle. */
function meterPlane(w: number, d: number, tile: number): THREE.PlaneGeometry {
  const geo = new THREE.PlaneGeometry(w, d);
  const uv = geo.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * w) / tile, (uv.getY(i) * d) / tile);
  return geo;
}

function Floor({ room }: { room: RoomData }) {
  const geo = useMemo(() => meterPlane(room.size.w, room.size.d, 4), [room.size.w, room.size.d]);
  const dark = room.features.includes('dark');
  return (
    <mesh
      geometry={geo}
      material={toon(dark ? '#6a6475' : '#ffffff', { map: parquetTexture(), noOutline: true })}
      rotation={[-Math.PI / 2, 0, 0]}
      position={[room.position.x, 0, room.position.z]}
      receiveShadow
    />
  );
}

/** Plafond à caissons (poutres sur le petit axe) et rails de spots, juste sous les poutres. */
function Ceiling({ room }: { room: RoomData }) {
  const { x, z } = room.position;
  const { w, d, h } = room.size;
  const dark = room.features.includes('dark');
  const inset = 1.4;
  const ry = h - RAIL_DROP;
  const rails: { pos: [number, number, number]; scale: [number, number, number] }[] = [
    { pos: [x, ry, z - d / 2 + inset], scale: [w - 2 * inset, 0.05, 0.08] },
    { pos: [x, ry, z + d / 2 - inset], scale: [w - 2 * inset, 0.05, 0.08] },
    { pos: [x - w / 2 + inset, ry, z], scale: [0.08, 0.05, d - 2 * inset - 0.08] },
    { pos: [x + w / 2 - inset, ry, z], scale: [0.08, 0.05, d - 2 * inset - 0.08] },
  ];
  const alongZ = d >= w;
  const long = alongZ ? d : w;
  const short = alongZ ? w : d;
  const n = Math.max(1, Math.round(long / 3));
  const beams = Array.from({ length: n - 1 }, (_, i) => -long / 2 + ((i + 1) * long) / n);
  return (
    <group>
      <mesh
        geometry={unitPlane}
        material={dark ? mat.ceilingDark() : mat.ceiling()}
        rotation={[Math.PI / 2, 0, 0]}
        position={[x, h, z]}
        scale={[w, d, 1]}
      />
      {beams.map((t) => (
        <mesh
          key={t}
          geometry={unitBox}
          material={dark ? mat.plinth() : mat.trim()}
          position={alongZ ? [x, h - 0.09, z + t] : [x + t, h - 0.09, z]}
          scale={alongZ ? [short - 0.4, 0.18, 0.2] : [0.2, 0.18, short - 0.4]}
        />
      ))}
      {rails.map((r, i) => (
        <mesh key={i} geometry={unitBox} material={mat.metal()} position={r.pos} scale={r.scale} />
      ))}
    </group>
  );
}

/** Une salle complète générée depuis ses données. Les œuvres sont ajoutées par Museum. */
export function Room({ room, rooms }: { room: RoomData; rooms: RoomData[] }) {
  const destroyed = useGame((s) => s.destroyed);
  const props = roomProps(room).filter((p) => !destroyed[p.id]);
  return (
    <group name={`salle-${room.slug}`}>
      <Floor room={room} />
      <Ceiling room={room} />
      {WALLS.map((w) => (
        <Wall key={w} room={room} wall={w} rooms={rooms} />
      ))}
      {/* Groupe nommé `prop-<id>` : repéré par le bazooka pour être brisé. */}
      {props.map((p) => (
        <group key={p.id} name={`prop-${p.id}`}>
          {p.kind === 'bench' && <Bench position={p.position} rotY={p.rotY} />}
          {p.kind === 'lamp' && <PendantLamp position={p.position} accent={room.accentColor} />}
          {p.kind === 'plant' && <Plant position={p.position} rotY={p.rotY} />}
          {p.kind === 'desk' && <ReceptionDesk position={p.position} rotY={p.rotY} />}
        </group>
      ))}
      {room.features.includes('welcome-sign') && <WelcomeSign room={room} />}
      {room.features.includes('museum-map') && <MuseumMap room={room} rooms={rooms} />}
    </group>
  );
}
