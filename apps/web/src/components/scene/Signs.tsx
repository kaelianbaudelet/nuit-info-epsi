import type { Room } from '@musee/shared';
import { DOOR_H, WALL_T, onWall, wallGeom } from '../../lib/layout';
import { mat, unitBox, unitPlane } from '../../lib/materials';
import { labelTexture, mapTexture } from '../../lib/textures';

type V3 = [number, number, number];

/** Centre des panneaux de porte : au-dessus du fronton du chambranle (qui monte à DOOR_H + 0.3). */
export const DOOR_SIGN_Y = DOOR_H + 0.66;

/** Enseigne de porte : plaque sombre bordée de laiton, liseré à la couleur de la salle. */
export function DoorSign({ text, color, position, rotY, width }: { text: string; color: string; position: V3; rotY: number; width: number }) {
  const map = labelTexture(`door:${text}`, {
    width: 768,
    height: 128,
    bg: '#2a2522',
    fg: '#fff8ea',
    lines: [{ text, size: 54, weight: 700 }],
  });
  return (
    <group position={position} rotation={[0, rotY, 0]}>
      <mesh geometry={unitBox} material={mat.brass()} position={[0, -0.02, -0.012]} scale={[width + 0.08, 0.62, 0.024]} />
      <mesh geometry={unitPlane} material={mat.picture(map)} scale={[width, 0.5, 1]} position={[0, 0, 0.001]} />
      <mesh geometry={unitPlane} material={mat.neon(color)} position={[0, -0.27, 0.002]} scale={[width, 0.04, 1]} />
    </group>
  );
}

/** Panneau de bienvenue, au-dessus de la porte du mur nord. */
export function WelcomeSign({ room }: { room: Room }) {
  const g = wallGeom(room, 'N');
  const map = labelTexture('welcome', {
    width: 2048,
    height: 376,
    bg: '#1d2a4a',
    fg: '#fff8ea',
    lines: [
      { text: 'Musée des réussites de l’Humanité', size: 112, weight: 800 },
      { text: '2006 – 2046', size: 86, weight: 600, color: '#f2c14e' },
    ],
  });
  // Entre le panneau de porte (haut à DOOR_SIGN_Y + 0.32) et la corniche (bas à h - 0.22).
  const y = (DOOR_SIGN_Y + 0.32 + room.size.h - 0.22) / 2;
  return (
    <group position={onWall(g, g.center, WALL_T, y)} rotation={[0, g.rotY, 0]}>
      <mesh geometry={unitBox} material={mat.gold()} position={[0, 0, 0.02]} scale={[3.56, 0.76, 0.04]} />
      <mesh geometry={unitBox} material={mat.frameDark()} position={[0, 0, 0.045]} scale={[3.48, 0.69, 0.02]} />
      <mesh geometry={unitPlane} material={mat.picture(map)} position={[0, 0, 0.056]} scale={[3.4, 0.624, 1]} />
    </group>
  );
}

/** Plan du musée sur le mur est, dessiné depuis les données. */
export function MuseumMap({ room, rooms }: { room: Room; rooms: Room[] }) {
  const g = wallGeom(room, 'E');
  return (
    <group position={onWall(g, g.center, WALL_T + 0.08, 1.9)} rotation={[0, g.rotY, 0]}>
      <mesh scale={[2.6, 2, 0.04]} position={[0, 0, -0.02]} geometry={unitBox} material={mat.frameBlack()} />
      <mesh scale={[2.4, 1.8, 1]} position={[0, 0, 0.002]} geometry={unitPlane} material={mat.picture(mapTexture(rooms))} />
    </group>
  );
}

/** Banque d'accueil : caisson à panneaux, plateau en bois, plinthe et enseigne. */
export function ReceptionDesk({ position, rotY }: { position: V3; rotY: number }) {
  const sign = labelTexture('accueil', { width: 512, height: 128, bg: '#2b4c7e', fg: '#ffffff', lines: [{ text: 'Accueil', size: 64, weight: 700 }] });
  const panels = [-1.05, 1.05];
  return (
    <group position={position} rotation={[0, rotY, 0]}>
      <mesh geometry={unitBox} material={mat.plinth()} position={[0, 0.05, 0]} scale={[3.14, 0.1, 0.74]} />
      <mesh geometry={unitBox} material={mat.pedestal()} position={[0, 0.55, 0]} scale={[3.2, 0.9, 0.8]} castShadow receiveShadow />
      {panels.map((x) => (
        <mesh key={x} geometry={unitBox} material={mat.wainscot()} position={[x, 0.55, 0.405]} scale={[0.9, 0.62, 0.02]} />
      ))}
      <mesh geometry={unitBox} material={mat.brass()} position={[0, 0.55, 0.405]} scale={[1.3, 0.42, 0.016]} />
      <mesh geometry={unitPlane} material={mat.picture(sign)} position={[0, 0.55, 0.415]} scale={[1.2, 0.3, 1]} />
      <mesh geometry={unitBox} material={mat.trim()} position={[0, 1.02, 0]} scale={[3.26, 0.04, 0.86]} />
      <mesh geometry={unitBox} material={mat.wood()} position={[0, 1.07, 0]} scale={[3.34, 0.06, 0.94]} castShadow />
    </group>
  );
}
