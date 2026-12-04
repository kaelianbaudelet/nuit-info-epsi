import { useMemo } from 'react';
import { flowerPot, lampShade } from '../../lib/geometry';
import { mat, unitBox } from '../../lib/materials';

type V3 = [number, number, number];

/**
 * Banc de galerie : piètement métallique (deux cadres en tube), assise en lattes de bois.
 * Chaque objet est un groupe indépendant (destructible plus tard).
 */
export function Bench({ position, rotY }: { position: V3; rotY: number }) {
  const slats = [-0.18, -0.06, 0.06, 0.18];
  return (
    <group position={position} rotation={[0, rotY, 0]}>
      {slats.map((z) => (
        <mesh key={z} geometry={unitBox} material={mat.wood()} position={[0, 0.46, z]} scale={[2, 0.045, 0.1]} castShadow receiveShadow />
      ))}
      {/* Traverses sous l'assise */}
      {[-0.7, 0, 0.7].map((x) => (
        <mesh key={x} geometry={unitBox} material={mat.woodDark()} position={[x, 0.42, 0]} scale={[0.06, 0.04, 0.46]} />
      ))}
      {[-0.86, 0.86].map((x) => (
        <group key={x} position={[x, 0, 0]}>
          {[-0.2, 0.2].map((z) => (
            <mesh key={z} material={mat.metal()} position={[0, 0.2, z]} castShadow>
              <cylinderGeometry args={[0.022, 0.026, 0.4, 10]} />
            </mesh>
          ))}
          <mesh geometry={unitBox} material={mat.metal()} position={[0, 0.405, 0]} scale={[0.07, 0.03, 0.5]} />
          <mesh geometry={unitBox} material={mat.metal()} position={[0, 0.08, 0]} scale={[0.035, 0.035, 0.42]} />
          {[-0.2, 0.2].map((z) => (
            <mesh key={z} material={mat.metal()} position={[0, 0.008, z]}>
              <cylinderGeometry args={[0.04, 0.045, 0.016, 12]} />
            </mesh>
          ))}
        </group>
      ))}
      {/* Barre longitudinale */}
      <mesh material={mat.metal()} position={[0, 0.08, 0]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.018, 0.018, 1.72, 8]} />
      </mesh>
    </group>
  );
}

/** Suspension : patère au plafond, câble, abat-jour cloche et ampoule lumineuse. */
export function PendantLamp({ position, accent }: { position: V3; accent: string }) {
  const [x, ceiling, z] = position;
  const bottom = Math.max(2.9, ceiling - 1.6);
  const cord = ceiling - bottom - 0.36;
  const shadeMat = useMemo(() => mat.accent(accent), [accent]);
  return (
    <group position={[x, 0, z]}>
      <mesh material={mat.brass()} position={[0, ceiling - 0.02, 0]}>
        <cylinderGeometry args={[0.09, 0.11, 0.04, 16]} />
      </mesh>
      <mesh material={mat.metal()} position={[0, bottom + 0.36 + cord / 2, 0]}>
        <cylinderGeometry args={[0.008, 0.008, cord, 6]} />
      </mesh>
      <mesh material={mat.brass()} position={[0, bottom + 0.37, 0]}>
        <cylinderGeometry args={[0.035, 0.035, 0.06, 12]} />
      </mesh>
      <mesh geometry={lampShade()} material={shadeMat} position={[0, bottom, 0]} castShadow />
      <mesh material={mat.brass()} position={[0, bottom - 0.005, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.295, 0.012, 6, 32]} />
      </mesh>
      <mesh material={mat.bulb()} position={[0, bottom + 0.08, 0]}>
        <sphereGeometry args={[0.08, 16, 12]} />
      </mesh>
    </group>
  );
}

/** Plante en pot : pot tourné, terre, feuillage en boules facettées. */
export function Plant({ position, rotY }: { position: V3; rotY: number }) {
  const leaves: [V3, number, boolean][] = [
    [[0, 0.95, 0], 0.32, false],
    [[0.18, 0.78, 0.08], 0.24, true],
    [[-0.16, 0.8, -0.1], 0.25, true],
    [[0.02, 1.22, -0.05], 0.22, false],
    [[-0.08, 0.72, 0.18], 0.2, false],
  ];
  return (
    <group position={position} rotation={[0, rotY, 0]}>
      <mesh geometry={flowerPot()} material={mat.pot()} castShadow />
      <mesh material={mat.soil()} position={[0, 0.455, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[0.235, 20]} />
      </mesh>
      <mesh material={mat.woodDark()} position={[0, 0.65, 0]}>
        <cylinderGeometry args={[0.025, 0.035, 0.45, 6]} />
      </mesh>
      {leaves.map(([p, r, darker], i) => (
        <mesh key={i} material={darker ? mat.leafDark() : mat.leaf()} position={p} rotation={[i, i * 0.7, 0]} castShadow>
          <icosahedronGeometry args={[r, 1]} />
        </mesh>
      ))}
    </group>
  );
}
