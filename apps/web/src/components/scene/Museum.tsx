import { useMemo } from 'react';
import type { MuseumData } from '../../data/api';
import { spotFor } from '../../lib/layout';
import { useGame } from '../../state/store';
import { Frame } from './Frame';
import { Lighting, SpotFixtures } from './Lighting';
import { Pedestal } from './Pedestal';
import { Room } from './Room';

/** Génère tout le musée depuis les données de l'API : aucune salle n'est écrite en dur. */
export function Museum({ data, shadows }: { data: MuseumData; shadows: boolean }) {
  const destroyed = useGame((s) => s.destroyed);
  const currentRoomId = useGame((s) => s.currentRoomId);
  const inMenu = useGame((s) => s.mode === 'start');
  // Chargement paresseux : images de la salle courante et des salles voisines (visibles par les portes).
  const near = useMemo(() => {
    const set = new Set<string>();
    // Au menu principal (aucune salle courante), on charge la salle filmée en arrière-plan.
    const biggest = data.rooms.reduce((a, b) => (a.size.w * a.size.d >= b.size.w * b.size.d ? a : b), data.rooms[0]!);
    const current = inMenu ? biggest?.id : currentRoomId;
    if (!current) return set;
    set.add(current);
    for (const r of data.rooms) {
      for (const d of r.doors) {
        if (r.id === current && d.to) set.add(d.to);
        if (d.to === current) set.add(r.id);
      }
    }
    return set;
  }, [currentRoomId, inMenu, data.rooms]);
  const roomById = useMemo(() => new Map(data.rooms.map((r) => [r.id, r])), [data.rooms]);
  const exhibits = data.exhibits.filter((e) => !destroyed[e.id] && roomById.has(e.roomId));
  const spots = useMemo(
    () => exhibits.map((e) => spotFor(roomById.get(e.roomId)!, e)),
    [data.exhibits, destroyed, roomById],
  );

  return (
    <group name="musee">
      <Lighting spots={spots} shadows={shadows} />
      <SpotFixtures spots={spots} />
      {data.rooms.map((r) => (
        <Room key={r.id} room={r} rooms={data.rooms} />
      ))}
      {exhibits.map((e) => {
        const room = roomById.get(e.roomId)!;
        return e.kind === 'frame' ? (
          <Frame key={e.id} e={e} room={room} near={near.has(room.id)} />
        ) : (
          <Pedestal key={e.id} e={e} room={room} near={near.has(room.id)} />
        );
      })}
    </group>
  );
}
