import type * as THREE from 'three';
import type { Exhibit, Room } from '@musee/shared';
import { FRAME_GAP, ROPE_DEPTH, WALL_T, framePlacement } from '../../lib/layout';
import { moulding, sagRope, stanchionPost } from '../../lib/geometry';
import { mat, unitBox, unitPlane } from '../../lib/materials';
import { placeholderTexture } from '../../lib/textures';
import { registerInteractable } from '../player/registry';
import { Cartel } from './Cartel';
import { useExhibitTexture } from './useExhibitTexture';

/** Taille de l'image dans le passe-partout, en conservant ses proportions. */
function fit(tex: THREE.Texture | null, w: number, h: number): [number, number] {
  const margin = Math.min(w, h) * 0.08;
  const aw = w - 2 * margin;
  const ah = h - 2 * margin;
  const img = tex?.image as { width?: number; height?: number } | undefined;
  if (!img?.width || !img.height) return [w, h];
  const ratio = img.width / img.height;
  return ratio > aw / ah ? [aw, aw / ratio] : [ah * ratio, ah];
}

interface Props {
  e: Exhibit;
  room: Room;
  /** Salle courante ou voisine : on charge l'image réelle. */
  near: boolean;
}

/** z local de la face du mur (le groupe est placé à FRAME_GAP devant). */
const WALL_Z = -FRAME_GAP;

/**
 * Cadre accroché au mur : moulure biseautée, filet doré, passe-partout, image, halo du spot,
 * cartel en laiton, et pour les œuvres phares une applique de tableau et un cordon.
 * Un groupe par œuvre (destructible plus tard).
 */
export function Frame({ e, room, near }: Props) {
  const { position, rotY } = framePlacement(room, e);
  const tex = useExhibitTexture(e, near);
  const { w, h } = e.size;
  const [iw, ih] = fit(tex, w, h);
  const b = e.featured ? 0.16 : 0.1;
  const outer = e.featured ? mat.gold() : e.fictional ? mat.frameBlack() : mat.frameDark();
  return (
    <group position={position} rotation={[0, rotY, 0]} name={`oeuvre-${e.id}`}>
      <mesh geometry={unitPlane} material={mat.glow()} position={[0, 0.25, WALL_Z + 0.004]} scale={[w * 1.9, h * 2.1, 1]} />
      <mesh geometry={moulding(w + 2 * b, h + 2 * b, w, h, 0.1, 0.025)} material={outer} position={[0, 0, WALL_Z]} castShadow />
      <mesh geometry={moulding(w + 0.06, h + 0.06, w, h, 0.06, 0.008)} material={e.featured ? mat.goldDeep() : mat.gold()} position={[0, 0, WALL_Z]} />
      <mesh ref={registerInteractable(e.id)} geometry={unitPlane} material={mat.passePartout()} position={[0, 0, WALL_Z + 0.03]} scale={[w, h, 1]} />
      <mesh
        geometry={unitPlane}
        material={mat.picture(tex ?? placeholderTexture(e, room.accentColor))}
        position={[0, 0, WALL_Z + 0.032]}
        scale={[iw, ih, 1]}
      />
      <Cartel e={e} position={[w / 2 + b + 0.38, 1.35 - e.heightOnWall, WALL_Z]} />
      {e.featured && <PictureLight y={h / 2 + b} width={Math.min(w * 0.6, 1.4)} />}
      {e.featured && <Rope width={w + 0.6} depth={ROPE_DEPTH - WALL_T - FRAME_GAP} baseY={-e.heightOnWall} />}
    </group>
  );
}

/** Applique de tableau en laiton au-dessus des œuvres phares. */
function PictureLight({ y, width }: { y: number; width: number }) {
  return (
    <group position={[0, y + 0.12, WALL_Z]}>
      <mesh geometry={unitBox} material={mat.brass()} position={[0, 0, 0.02]} scale={[0.12, 0.08, 0.04]} />
      <mesh material={mat.brass()} position={[0, 0.03, 0.12]} rotation={[Math.PI / 2 - 0.5, 0, 0]}>
        <cylinderGeometry args={[0.012, 0.012, 0.24, 8]} />
      </mesh>
      <mesh material={mat.brass()} position={[0, 0.08, 0.23]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.04, 0.05, width, 16, 1, false, 0, Math.PI * 1.3]} />
      </mesh>
      <mesh geometry={unitBox} material={mat.bulb()} position={[0, 0.055, 0.24]} scale={[width * 0.92, 0.012, 0.03]} />
    </group>
  );
}

/** Cordon de sécurité : deux poteaux tournés en laiton et une corde de velours affaissée. */
function Rope({ width, depth, baseY }: { width: number; depth: number; baseY: number }) {
  const half = width / 2;
  return (
    <group position={[0, baseY, depth]}>
      {[-half, half].map((x) => (
        <mesh key={x} geometry={stanchionPost()} material={mat.brass()} position={[x, 0, 0]} castShadow />
      ))}
      <mesh geometry={sagRope(width, 0.09)} material={mat.rope()} position={[0, 0.94, 0]} />
    </group>
  );
}
