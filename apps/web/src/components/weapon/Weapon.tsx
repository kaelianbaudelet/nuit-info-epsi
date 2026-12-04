import { useEffect, useMemo, useRef, type RefObject } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import type { MuseumData } from '../../data/api';
import { roomAt, type Box } from '../../lib/layout';
import { outline, toonGradient } from '../../lib/materials';
import { motion, useGame, useSettings } from '../../state/store';
import { isLocked } from '../player/pointer';
import { useMinigame } from '../../state/minigame';
import { Debris, Decals, Puffs, rand, type PuffKind } from './fx';
import { Floaters } from './Floaters';
import { isSolid, shatter, solidBox } from './shatter';

/**
 * Bazooka (placeholder en cubes), disponible pendant une partie de « Destruction du musée » :
 * clic gauche (souris capturée) ou F pour tirer.
 * La roquette suit un raycast image par image contre le musée ; à l'impact : flash, boule de feu,
 * fumée, débris. Mur, sol, plafond : marque de brûlure. Œuvre ou objet du décor : il vole en éclats
 * (débris physiques qui retombent au sol) et disparaît du rendu et des collisions (useGame.destroy).
 */
export const COOLDOWN = 1.1; // s
/** Rechargement restant (s), lu par le HUD sans re-rendu React. */
export const weaponState = { cooldown: 0 };
const SPEED = 30; // m/s
const MAX_LIFE = 4; // s (dans le vide noir, la roquette se perd)
const SPLASH = 0.9; // m : œuvres et objets brisés autour de l'impact
/** Position de l'arme dans le repère de la caméra (à droite, en bas). */
const HOLD = new THREE.Vector3(0.32, -0.27, -0.66);
const MUZZLE = new THREE.Vector3(0, 0.02, -0.45);
const BACK = new THREE.Vector3(0, 0.02, 0.26);

/** Matériau de l'arme : dessinée par-dessus le décor (jamais plantée dans un mur), sans contour. */
function viewMat(color: string) {
  return outline(new THREE.MeshToonMaterial({ color, gradientMap: toonGradient, depthTest: false }), { visible: false });
}

function ViewModel({ group }: { group: RefObject<THREE.Group | null> }) {
  const [body, dark, accent] = useMemo(() => [viewMat('#5d6b45'), viewMat('#2c3024'), viewMat('#d9a441')], []);
  // Formes convexes dessinées dans l'ordre (de l'arrière vers l'avant) : pas besoin du tampon de profondeur.
  const parts: [THREE.Material, [number, number, number], [number, number, number]][] = [
    [dark, [0, -0.11, 0.04], [0.04, 0.11, 0.06]],
    [dark, [0, -0.09, -0.15], [0.035, 0.08, 0.05]],
    [body, [0, 0.02, -0.1], [0.11, 0.11, 0.7]],
    [dark, [0, 0.02, 0.24], [0.14, 0.14, 0.05]],
    [dark, [0, 0.02, -0.45], [0.14, 0.14, 0.05]],
    [accent, [-0.065, 0.09, -0.06], [0.035, 0.05, 0.12]],
  ];
  return (
    <group ref={group} visible={false}>
      {parts.map(([m, p, s], i) => (
        <mesh key={i} material={m} position={p} scale={s} renderOrder={1000 + i} frustumCulled={false}>
          <boxGeometry />
        </mesh>
      ))}
    </group>
  );
}

interface Rocket {
  pos: THREE.Vector3;
  dir: THREE.Vector3;
  age: number;
  mesh: THREE.Group;
}

function makeRocketMesh() {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.07, 0.3), new THREE.MeshToonMaterial({ color: '#4c5a38', gradientMap: toonGradient }));
  const tail = new THREE.Mesh(
    new THREE.BoxGeometry(0.06, 0.06, 0.06),
    outline(new THREE.MeshBasicMaterial({ color: '#ffb23a' }), { visible: false }),
  );
  tail.position.z = 0.18;
  g.add(body, tail);
  return g;
}

const FWD = new THREE.Vector3(0, 0, -1);
const v = new THREE.Vector3();

export function Weapon({ data, colliders }: { data: MuseumData; colliders: Box[] }) {
  const { camera, scene } = useThree();
  const view = useRef<THREE.Group>(null);
  const flash = useRef<THREE.PointLight>(null);
  const fx = useMemo(() => ({ puffs: new Puffs(), debris: new Debris(), decals: new Decals() }), []);
  const st = useRef({ cooldown: 0, recoil: 0, shake: 0, flash: 0, fire: false, rockets: [] as Rocket[] });
  const ray = useMemo(() => new THREE.Raycaster(), []);
  fx.debris.colliders = colliders;
  // Fin de partie : le musée est remis à neuf, plus aucune trace des tirs.
  const resets = useMinigame((s) => s.resets);
  useEffect(() => {
    if (!resets) return;
    for (const r of st.current.rockets) scene.remove(r.mesh);
    st.current.rockets = [];
    fx.puffs.clear();
    fx.debris.clear();
    fx.decals.clear();
  }, [resets, fx, scene]);

  useEffect(() => {
    const fire = () => {
      const g = useGame.getState();
      if (g.mode === 'playing' && g.destruction) st.current.fire = true;
    };
    const down = (e: MouseEvent) => {
      if (e.button === 0 && isLocked()) fire();
    };
    const key = (e: KeyboardEvent) => {
      if (e.code === 'KeyF' && !e.repeat) fire();
    };
    document.addEventListener('mousedown', down);
    window.addEventListener('keydown', key);
    return () => {
      document.removeEventListener('mousedown', down);
      window.removeEventListener('keydown', key);
    };
  }, []);

  /** Premier impact valide le long d'un segment (on ignore les halos additifs). */
  const cast = (from: THREE.Vector3, dir: THREE.Vector3, far: number) => {
    const root = scene.getObjectByName('musee');
    if (!root) return null;
    ray.set(from, dir);
    ray.far = far;
    return ray.intersectObject(root, true).find((h) => isSolid((Array.isArray((h.object as THREE.Mesh).material) ? undefined : (h.object as THREE.Mesh).material) as THREE.Material)) ?? null;
  };

  const puff = (p: THREE.Vector3, kind: PuffKind, n: number, speed: [number, number], o: { life: [number, number]; size: [number, number]; rise?: number; drag?: number; bias?: THREE.Vector3 }) => {
    for (let i = 0; i < n; i++) {
      const vel = new THREE.Vector3(rand(-1, 1), rand(-1, 1), rand(-1, 1)).normalize().multiplyScalar(rand(...speed));
      if (o.bias) vel.add(o.bias);
      fx.puffs.add(p, { kind, v: vel, life: rand(...o.life), size: rand(...o.size), rise: o.rise, drag: o.drag });
    }
  };

  /** Groupe destructible (œuvre ou objet du décor) contenant l'objet touché. */
  const destructible = (o: THREE.Object3D | null): THREE.Object3D | null => {
    for (let p = o; p; p = p.parent) if (p.name.startsWith('oeuvre-') || p.name.startsWith('prop-')) return p;
    return null;
  };

  const explode = (point: THREE.Vector3, normal: THREE.Vector3, hit: THREE.Object3D | null, dir?: THREE.Vector3) => {
    const s = st.current;
    const reduced = useSettings.getState().settings.reducedMotion;
    s.flash = reduced ? 0.35 : 1;
    s.shake = reduced ? 0 : Math.max(s.shake, 0.12 / (1 + camera.position.distanceTo(point) * 0.15));
    flash.current?.position.copy(point).addScaledVector(normal, 0.6);
    const out = normal.clone().multiplyScalar(2.5);
    puff(point, 'fire', 34, [2, 6], { life: [0.5, 0.95], size: [0.3, 0.75], drag: 5, bias: out });
    puff(point, 'dark', 18, [0.8, 2.5], { life: [1.4, 2.6], size: [0.4, 0.9], rise: 1.2, drag: 2, bias: normal.clone() });
    puff(point, 'smoke', 8, [0.4, 1.2], { life: [2, 3], size: [0.35, 0.7], rise: 0.8, drag: 1.5, bias: normal.clone() });

    // Œuvres et objets brisés : l'objet touché + ceux tout proches de l'explosion, dans la même salle
    // (le souffle ne traverse pas les murs).
    const here = roomAt(point.x + normal.x * 0.3, point.z + normal.z * 0.3, data.rooms);
    const center = new THREE.Vector3();
    const root = scene.getObjectByName('musee');
    const targets = new Set<THREE.Object3D>();
    const direct = destructible(hit);
    if (direct) targets.add(direct);
    root?.traverse((o) => {
      if (!o.name.startsWith('oeuvre-') && !o.name.startsWith('prop-')) return;
      const box = solidBox(o);
      box.getCenter(center);
      if (box.distanceToPoint(point) < SPLASH && roomAt(center.x, center.z, data.rooms) === here) targets.add(o);
    });
    const game = useGame.getState();
    const names: string[] = [];
    let props = 0;
    for (const t of targets) {
      shatter(t, point, fx.debris);
      const id = t.name.replace(/^(oeuvre|prop)-/, '');
      const ex = data.exhibits.find((e) => e.id === id);
      if (ex) names.push(ex.title);
      else props++;
      game.destroy(id);
    }
    if (names.length) game.announce(`Œuvre détruite : ${names.join(', ')}.`);
    // Points (et combo si l'explosion casse plusieurs choses), affichés au-dessus de l'impact.
    useMinigame.getState().hit(names.length, props, { x: point.x + normal.x * 0.4, y: point.y + 0.3, z: point.z + normal.z * 0.4 });

    if (!direct) {
      // Surface (mur, sol, plafond) : la structure tient, il reste une brûlure et des éclats de plâtre.
      fx.decals.add(point, normal, rand(1.6, 2.6), dir);
      const m = (hit as THREE.Mesh | null)?.material as (THREE.Material & { color?: THREE.Color }) | undefined;
      const color = m?.color?.clone() ?? new THREE.Color('#cccccc');
      for (let i = 0; i < 22; i++) {
        const vel = normal.clone().multiplyScalar(rand(1.5, 4.5)).add(new THREE.Vector3(rand(-2, 2), rand(0, 3), rand(-2, 2)));
        const sz = rand(0.025, 0.08);
        fx.debris.add(point.clone().addScaledVector(normal, 0.05), vel, new THREE.Vector3(sz, sz, sz), color.clone().multiplyScalar(rand(0.75, 1)));
      }
    }
  };

  const launch = () => {
    const s = st.current;
    const g = view.current;
    if (!g) return;
    const eye = camera.position.clone();
    const look = FWD.clone().applyQuaternion(camera.quaternion);
    const muzzle = g.localToWorld(MUZZLE.clone());
    // On vise ce qui est sous le viseur ; si un mur est entre l'œil et la bouche du canon, impact immédiat.
    const blocked = cast(eye, muzzle.clone().sub(eye).normalize(), eye.distanceTo(muzzle));
    const reduced = useSettings.getState().settings.reducedMotion;
    s.recoil = 1;
    s.cooldown = COOLDOWN;
    useMinigame.getState().shot();
    s.flash = reduced ? 0.15 : 0.45;
    flash.current?.position.copy(muzzle);
    // Brouillard de détonation : devant le canon, et le souffle arrière du bazooka.
    const back = g.localToWorld(BACK.clone());
    puff(muzzle, 'fire', 5, [0.5, 1.5], { life: [0.1, 0.2], size: [0.12, 0.25], drag: 8, bias: look.clone().multiplyScalar(2) });
    // Fumée de bouche discrète : à 60 cm de l'œil, de gros cubes masqueraient la cible qu'on vient de toucher.
    puff(muzzle, 'smoke', 9, [0.3, 1], { life: [0.5, 1], size: [0.05, 0.13], rise: 0.5, drag: 3, bias: look.clone().multiplyScalar(1.5) });
    puff(back, 'smoke', 8, [0.3, 1], { life: [0.4, 0.8], size: [0.04, 0.1], rise: 0.4, drag: 3, bias: look.clone().multiplyScalar(-2.5) });
    if (blocked) {
      explode(blocked.point, worldNormal(blocked, look), blocked.object, look);
      return;
    }
    const aim = cast(eye, look, 150);
    const target = aim ? aim.point : eye.clone().addScaledVector(look, 150);
    const dir = target.distanceTo(muzzle) > 1.5 ? target.clone().sub(muzzle).normalize() : look;
    const mesh = makeRocketMesh();
    mesh.position.copy(muzzle);
    mesh.quaternion.setFromUnitVectors(FWD, dir);
    scene.add(mesh);
    s.rockets.push({ pos: muzzle, dir, age: 0, mesh });
  };

  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.1);
    const s = st.current;
    const mode = useGame.getState().mode;
    s.cooldown = Math.max(0, s.cooldown - dt);
    weaponState.cooldown = s.cooldown;
    if (mode === 'playing') useMinigame.getState().tick(dt);
    if (s.fire) {
      s.fire = false;
      if (s.cooldown === 0 && view.current) launch();
    }

    // Roquettes : segment parcouru pendant l'image testé contre le musée.
    s.rockets = s.rockets.filter((r) => {
      const step = SPEED * dt;
      const hit = cast(r.pos, r.dir, step);
      if (hit || (r.age += dt) > MAX_LIFE) {
        scene.remove(r.mesh);
        if (hit) explode(hit.point, worldNormal(hit, r.dir), hit.object, r.dir);
        return false;
      }
      r.pos.addScaledVector(r.dir, step);
      r.mesh.position.copy(r.pos);
      fx.puffs.add(r.pos.clone().addScaledVector(r.dir, -0.22), { kind: 'smoke', v: v.set(rand(-0.3, 0.3), rand(-0.3, 0.3), rand(-0.3, 0.3)), life: rand(0.5, 0.9), size: rand(0.08, 0.16), rise: 0.3 });
      fx.puffs.add(r.pos.clone().addScaledVector(r.dir, -0.2), { kind: 'fire', life: 0.12, size: 0.1 });
      return true;
    });

    fx.puffs.update(dt);
    fx.debris.update(dt);
    s.flash = Math.max(0, s.flash - dt * 4);
    if (flash.current) flash.current.intensity = s.flash * 60;

    // Tremblement de caméra (après Player, qui vient de la placer). Coupé en « mouvements réduits ».
    if (s.shake > 0) {
      camera.position.x += rand(-1, 1) * s.shake;
      camera.position.y += rand(-1, 1) * s.shake;
      s.shake = Math.max(0, s.shake - dt * 0.5);
      if (s.shake < 0.002) s.shake = 0;
    }

    // Arme tenue en main : suit la caméra, léger balancement de la marche, recul au tir.
    const g = view.current;
    if (!g) return;
    g.visible = mode !== 'start' && !motion.detached && useGame.getState().destruction;
    s.recoil = Math.max(0, s.recoil - dt * 3);
    const kick = s.recoil * s.recoil;
    v.set(HOLD.x - motion.headX * 0.3, HOLD.y - motion.headY * 0.25 + kick * 0.03, HOLD.z + kick * 0.14);
    g.position.copy(v.applyQuaternion(camera.quaternion).add(camera.position));
    g.quaternion.copy(camera.quaternion).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), kick * 0.22));
  });

  return (
    <>
      <ViewModel group={view} />
      <pointLight ref={flash} color="#ffb35a" intensity={0} distance={14} decay={1.6} />
      <primitive object={fx.puffs.mesh} />
      <primitive object={fx.debris.mesh} />
      <primitive object={fx.decals.group} />
      <Floaters />
    </>
  );
}

/** Normale monde de la face touchée, tournée vers le tireur. */
function worldNormal(hit: THREE.Intersection, dir: THREE.Vector3): THREE.Vector3 {
  const n = hit.face ? hit.face.normal.clone().transformDirection(hit.object.matrixWorld) : dir.clone().negate();
  if (n.dot(dir) > 0) n.negate();
  return n;
}
