import type { Exhibit } from '@musee/shared';
import { mat, unitBox, unitPlane } from '../../lib/materials';
import { labelTexture } from '../../lib/textures';

/** Cartel : plaque crème sur support laiton (titre, année, auteur). `position` = point de fixation au mur. */
export function Cartel({ e, position }: { e: Exhibit; position: [number, number, number] }) {
  const map = labelTexture(`cartel:${e.id}`, {
    width: 512,
    height: 340,
    bg: '#fbf5e6',
    fg: '#2a1f17',
    align: 'left',
    lines: [
      { text: e.title, size: 40, weight: 700, maxLines: 3 },
      { text: e.fictional ? `${e.year} · vu dans le futur` : String(e.year), size: 34, weight: 600, color: '#9a5b00' },
      { text: e.author, size: 28, maxLines: 2, color: '#5a4a3c' },
    ],
  });
  return (
    <group position={position}>
      <mesh geometry={unitBox} material={mat.brass()} position={[0, 0, 0.008]} scale={[0.48, 0.34, 0.016]} />
      <mesh geometry={unitPlane} material={mat.picture(map)} position={[0, 0, 0.0165]} scale={[0.44, 0.3, 1]} />
    </group>
  );
}
