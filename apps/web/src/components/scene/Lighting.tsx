import { useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { RAIL_DROP, type SpotInfo } from '../../lib/layout';
import { mat } from '../../lib/materials';

const POOL = 6;

/**
 * Éclairage : ambiance douce + hémisphère, et un spot par œuvre.
 * Pour tenir 60 fps, seules les POOL œuvres les plus proches reçoivent un vrai SpotLight
 * (nombre de lumières constant = pas de recompilation des shaders) ; les autres gardent
 * leur halo peint sur le mur (voir Frame).
 */
export function Lighting({ spots, shadows }: { spots: SpotInfo[]; shadows: boolean }) {
  const scene = useThree((s) => s.scene);
  const camera = useThree((s) => s.camera);
  const lights = useMemo(
    () =>
      Array.from({ length: POOL }, () => {
        const l = new THREE.SpotLight('#fff1dc', 22, 9, 0.42, 0.5, 1.6);
        l.castShadow = shadows;
        l.shadow.mapSize.set(512, 512);
        l.shadow.bias = -0.0004;
        l.shadow.normalBias = 0.02;
        return l;
      }),
    [shadows],
  );
  useLayoutEffect(() => {
    lights.forEach((l) => scene.add(l, l.target));
    return () => lights.forEach((l) => scene.remove(l, l.target));
  }, [lights, scene]);

  const elapsed = useRef(1);
  useFrame((_, dt) => {
    elapsed.current += dt;
    if (elapsed.current < 0.25) return;
    elapsed.current = 0;
    const nearest = spots
      .map((s) => ({ s, d: (s.target[0] - camera.position.x) ** 2 + (s.target[2] - camera.position.z) ** 2 }))
      .sort((a, b) => a.d - b.d)
      .slice(0, POOL);
    lights.forEach((l, i) => {
      const n = nearest[i];
      l.visible = !!n;
      if (!n) return;
      l.position.set(...n.s.from);
      l.target.position.set(...n.s.target);
      l.target.updateMatrixWorld();
    });
  });

  return (
    <>
      <ambientLight intensity={0.35} />
      <hemisphereLight args={['#fff6e4', '#8a7258', 0.9]} />
      {/* Lumière directionnelle sans ombre : donne les aplats francs du cel shading. */}
      <directionalLight position={[8, 20, 6]} intensity={0.9} color="#fff4e0" />
    </>
  );
}

type Part = { geo: THREE.BufferGeometry; mat: THREE.Material; at: (s: SpotInfo, m: THREE.Matrix4) => THREE.Matrix4 };

const UP = new THREE.Vector3(0, 1, 0);
const ONE = new THREE.Vector3(1, 1, 1);
const qAim = new THREE.Quaternion();
const qId = new THREE.Quaternion();
const v = new THREE.Vector3();
const dirOf = (s: SpotInfo) => v.set(...s.target).sub(new THREE.Vector3(...s.from)).normalize().clone();
const along = (s: SpotInfo, d: number) => new THREE.Vector3(...s.from).addScaledVector(dirOf(s), d);

/** Pièces d'un projecteur sur rail : tige, rotule, corps conique, bague et lentille. */
const PARTS: Part[] = [
  {
    // Tige du rail jusqu'à la rotule (cylindre unitaire étiré).
    geo: new THREE.CylinderGeometry(0.012, 0.012, 1, 6),
    mat: mat.metal(),
    at: (s, m) => {
      const top = s.ceiling - RAIL_DROP - 0.025;
      const len = Math.max(0.02, top - s.from[1]);
      return m.compose(new THREE.Vector3(s.from[0], s.from[1] + len / 2, s.from[2]), qId, new THREE.Vector3(1, len, 1));
    },
  },
  { geo: new THREE.SphereGeometry(0.03, 10, 8), mat: mat.brass(), at: (s, m) => m.compose(new THREE.Vector3(...s.from), qId, ONE) },
  {
    geo: new THREE.CylinderGeometry(0.075, 0.05, 0.2, 14),
    mat: mat.metal(),
    at: (s, m) => m.compose(along(s, 0.1), qAim.setFromUnitVectors(UP, dirOf(s)), ONE),
  },
  {
    geo: new THREE.CylinderGeometry(0.05, 0.05, 0.03, 14),
    mat: mat.brass(),
    at: (s, m) => m.compose(along(s, -0.005), qAim.setFromUnitVectors(UP, dirOf(s)), ONE),
  },
  {
    geo: new THREE.TorusGeometry(0.075, 0.012, 6, 18).rotateX(Math.PI / 2),
    mat: mat.brass(),
    at: (s, m) => m.compose(along(s, 0.2), qAim.setFromUnitVectors(UP, dirOf(s)), ONE),
  },
  {
    geo: new THREE.CylinderGeometry(0.066, 0.066, 0.01, 14),
    mat: mat.bulb(),
    at: (s, m) => m.compose(along(s, 0.205), qAim.setFromUnitVectors(UP, dirOf(s)), ONE),
  },
];

function FixturePart({ part, spots }: { part: Part; spots: SpotInfo[] }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    const m = new THREE.Matrix4();
    spots.forEach((s, i) => mesh.setMatrixAt(i, part.at(s, m)));
    mesh.instanceMatrix.needsUpdate = true;
  }, [spots, part]);
  return <instancedMesh ref={ref} args={[part.geo, part.mat, spots.length]} frustumCulled={false} />;
}

/** Projecteurs sur rail, instanciés : un draw call par pièce pour tous les spots du musée. */
export function SpotFixtures({ spots }: { spots: SpotInfo[] }) {
  if (!spots.length) return null;
  return (
    <>
      {PARTS.map((p, i) => (
        <FixturePart key={`${i}-${spots.length}`} part={p} spots={spots} />
      ))}
    </>
  );
}
