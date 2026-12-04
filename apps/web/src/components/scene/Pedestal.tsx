import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import type * as THREE from 'three';
import type { Exhibit, PedestalShape, Room } from '@musee/shared';
import { pedestalPlacement } from '../../lib/layout';
import { mat, toon, unitBox, unitPlane } from '../../lib/materials';
import { useSettings } from '../../state/store';
import { registerInteractable } from '../player/registry';
import { Cartel } from './Cartel';
import { useExhibitTexture } from './useExhibitTexture';

function ShapeGeometry({ shape }: { shape: PedestalShape }) {
  switch (shape) {
    case 'torus': return <torusGeometry args={[0.13, 0.05, 12, 24]} />;
    case 'box': return <boxGeometry args={[0.2, 0.2, 0.2]} />;
    case 'sphere': return <sphereGeometry args={[0.15, 20, 14]} />;
    case 'cone': return <coneGeometry args={[0.14, 0.3, 16]} />;
    case 'knot': return <torusKnotGeometry args={[0.1, 0.035, 80, 10]} />;
    default: return <icosahedronGeometry args={[0.16, 0]} />;
  }
}

type V3 = [number, number, number];
const GLASS = { w: 0.58, h: 0.56, y: 1.32 };

/** Arêtes en laiton de la vitrine (4 montants verticaux + 2 cadres horizontaux). */
function VitrineEdges() {
  const { w, h, y } = GLASS;
  const e = w / 2;
  const bars: { p: V3; s: V3 }[] = [];
  for (const x of [-e, e]) for (const z of [-e, e]) bars.push({ p: [x, y, z], s: [0.018, h, 0.018] });
  for (const yy of [y - h / 2, y + h / 2]) {
    for (const z of [-e, e]) bars.push({ p: [0, yy, z], s: [w + 0.018, 0.018, 0.018] });
    for (const x of [-e, e]) bars.push({ p: [x, yy, 0], s: [0.018, 0.018, w + 0.018] });
  }
  return (
    <>
      {bars.map((b, i) => (
        <mesh key={i} geometry={unitBox} material={mat.brass()} position={b.p} scale={b.s} />
      ))}
    </>
  );
}

/** Présentoir : socle à moulures, vitrine cerclée de laiton, objet qui tourne lentement, photo et cartel. */
export function Pedestal({ e, room, near }: { e: Exhibit; room: Room; near: boolean }) {
  const { position } = pedestalPlacement(room, e);
  const obj = useRef<THREE.Mesh>(null);
  const still = useSettings((s) => s.settings.reducedMotion);
  const tex = useExhibitTexture(e, near);
  const img = tex?.image as { width?: number; height?: number } | undefined;
  const ratio = img?.width && img.height ? img.width / img.height : 1.5;
  const [pw, ph] = ratio > 0.46 / 0.32 ? [0.46, 0.46 / ratio] : [0.32 * ratio, 0.32];
  useFrame((_, dt) => {
    if (obj.current && !still) obj.current.rotation.y += dt * 0.5;
  });
  return (
    <group position={position} name={`oeuvre-${e.id}`}>
      {/* Socle : plinthe, gradin, fût, corniche */}
      <mesh geometry={unitBox} material={mat.plinth()} position={[0, 0.04, 0]} scale={[0.74, 0.08, 0.74]} receiveShadow />
      <mesh geometry={unitBox} material={mat.pedestal()} position={[0, 0.11, 0]} scale={[0.68, 0.06, 0.68]} />
      <mesh geometry={unitBox} material={mat.pedestal()} position={[0, 0.56, 0]} scale={[0.6, 0.84, 0.6]} castShadow receiveShadow />
      <mesh geometry={unitBox} material={mat.pedestal()} position={[0, 0.995, 0]} scale={[0.66, 0.03, 0.66]} />
      <mesh geometry={unitBox} material={mat.trim()} position={[0, 1.025, 0]} scale={[0.7, 0.03, 0.7]} castShadow />
      {/* Petit support de l'objet */}
      <mesh material={mat.brass()} position={[0, 1.08, 0]}>
        <cylinderGeometry args={[0.03, 0.06, 0.08, 16]} />
      </mesh>
      <mesh ref={obj} position={[0, 1.3, 0]} rotation={[0.3, 0, 0.2]} material={toon(room.accentColor)} castShadow>
        <ShapeGeometry shape={e.shape} />
      </mesh>
      <mesh geometry={unitBox} material={mat.glass()} position={[0, GLASS.y, 0]} scale={[GLASS.w, GLASS.h, GLASS.w]} />
      <VitrineEdges />
      <mesh geometry={unitBox} material={mat.brass()} position={[0, GLASS.y + GLASS.h / 2 + 0.015, 0]} scale={[0.62, 0.02, 0.62]} />
      {/* Zone de visée invisible, plus haute que la vitrine : on vise facilement à hauteur des yeux. */}
      <mesh ref={registerInteractable(e.id)} geometry={unitBox} position={[0, 1.4, 0]} scale={[0.7, 1.1, 0.7]}>
        <meshBasicMaterial visible={false} />
      </mesh>
      {tex && (
        <group position={[0, 0.76, 0.3]}>
          <mesh geometry={unitBox} material={mat.frameDark()} position={[0, 0, 0.006]} scale={[pw + 0.04, ph + 0.04, 0.012]} />
          <mesh geometry={unitPlane} material={mat.picture(tex)} position={[0, 0, 0.0125]} scale={[pw, ph, 1]} />
        </group>
      )}
      <Cartel e={e} position={[0, tex ? 0.38 : 0.75, 0.3]} />
    </group>
  );
}
