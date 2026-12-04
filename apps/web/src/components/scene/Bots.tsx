import { useEffect, useMemo } from 'react';
import { useFrame, useLoader } from '@react-three/fiber';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { MuseumData } from '../../data/api';
import { bots, faceTowards, spawn, step, type Agent } from '../../lib/crowd';
import type { Box } from '../../lib/layout';
import { buildNav, viewSpots } from '../../lib/nav';
import { cinema, crowd, player, useGame, useSettings } from '../../state/store';
import { pickLine, useDialogue } from '../../state/dialogue';
import { useMinigame } from '../../state/minigame';
import { releasePointer } from '../player/pointer';
import { registerInteractable } from '../player/registry';
import { CLIPS } from '../player/animator';
import { WALK_CAP } from '../player/Body';
import { makeCharacter } from '../player/character';

/**
 * Visiteurs automatiques : chacun a son apparence (skin Meshy, `skin` de sa personnalité) et les mêmes
 * animations que le joueur (reciblées à l'import), pilotés par lib/crowd.ts (d'œuvre en œuvre, de salle
 * en salle). Ils ne traversent ni les autres ni le joueur.
 */
const COUNT = { high: 8, low: 4 } as const;
/** Apparences par défaut (tant que dialogues.json n'est pas chargé, ou sans `skin`). */
const SKINS = ['casual_skirt', 'utility_vest', 'streetwear', 'flannel', 'artist_overall', 'sporty', 'skater', 'winter'];
const skinUrl = (skin: string) => `/models/bots/${skin}.glb`;
/** Hauteur visée par la caméra pendant une conversation (le visage du bot). */
const FACE_Y = 1.55;

/** Personnalité du bot n° i (nom et répliques dans dialogues.json). */
export function visitorOf(i: number) {
  const v = useDialogue.getState().data?.visitors;
  return v?.length ? v[i % v.length] : undefined;
}

/** Parler au bot n° i : il s'arrête, se tourne vers le joueur et dit une réplique tirée au hasard. */
export function talkToBot(i: number) {
  const b = bots[i];
  const v = visitorOf(i);
  if (!b || !v || b.talking) return;
  releasePointer();
  b.talking = true;
  cinema.look = { x: b.x, y: FACE_Y, z: b.z };
  // Une fois sur deux (hintChance), un indice sous-entendu sur l'œuvre piège plutôt qu'une banalité.
  const chance = useDialogue.getState().data?.hintChance ?? 0.5;
  const hint = v.hints.length > 0 && Math.random() < chance;
  useDialogue.getState().say(v.name, hint ? pickLine(v.hints, b.hinted) : pickLine(v.lines, b.said), () => {
    b.talking = false;
    cinema.look = null;
  });
}

const hitGeo = new THREE.BoxGeometry(0.6, 1.9, 0.6);
const hitMat = new THREE.MeshBasicMaterial({ visible: false });

export function Bots({ data, colliders }: { data: MuseumData; colliders: Box[] }) {
  const quality = useSettings((s) => s.settings.quality);
  const destroyed = useGame((s) => s.destroyed);
  const visitors = useDialogue((s) => s.data?.visitors);
  const count = COUNT[quality];
  /** Pendant « Destruction du musée », les visiteurs quittent le musée (on ne tire pas sur des gens) ; ils reviennent après. */
  const away = useMinigame((s) => s.phase === 'running');
  const skins = Array.from({ length: count }, (_, i) => (visitors?.length ? visitors[i % visitors.length]!.skin : undefined) ?? SKINS[i % SKINS.length]!).join();
  const urls = useMemo(() => skins.split(',').map(skinUrl), [skins]); // clé texte : pas de rechargement inutile
  const gltfs = useLoader(GLTFLoader, urls);
  const grid = useMemo(() => buildNav(data.rooms, colliders), [data.rooms, colliders]);
  const spots = useMemo(() => viewSpots(grid, data.rooms, data.exhibits, destroyed), [grid, data, destroyed]);

  const rigs = useMemo(() => {
    const shared = new Map<THREE.Material, THREE.Material>();
    return gltfs.map((gltf) => {
      const c = makeCharacter(gltf, shared);
      // Culling : sphère englobante calculée en pose de repos, élargie pour les bras en mouvement.
      c.model.traverse((o) => {
        const m = o as THREE.SkinnedMesh;
        if (!m.isSkinnedMesh) return;
        m.computeBoundingSphere();
        m.boundingSphere!.radius *= 1.4;
      });
      // Zone de visée invisible (« E – Parler ») qui suit le bot.
      const hit = new THREE.Mesh(hitGeo, hitMat);
      hit.position.y = 0.95;
      hit.name = 'bot-hitbox';
      c.root.add(hit);
      return c;
    });
  }, [gltfs]);

  // La grille change à chaque destruction (collisions recalculées) : ne touche qu'à la liste des bots.
  useEffect(() => {
    while (bots.length < count) bots.push(spawn(grid, player));
    if (away) return; // hors du musée : ni obstacles ni évitement
    const mine = bots.slice(0, count);
    crowd.push(...mine);
    return () => {
      for (const b of mine) if (crowd.includes(b)) crowd.splice(crowd.indexOf(b), 1);
    };
  }, [grid, count, away]);
  // Ne jamais arrêter les mixeurs ici : StrictMode rejoue les effets et les actions lancées par l'Animator
  // ne repartiraient pas (pose figée). Un rig abandonné part au ramasse-miettes avec son mixeur.
  useEffect(() => {
    if (away) return; // absents : on ne peut pas leur parler
    rigs.forEach((r, i) => registerInteractable(`bot-${i}`)(r.root.getObjectByName('bot-hitbox')!));
    return () => rigs.forEach((_, i) => registerInteractable(`bot-${i}`)(null));
  }, [rigs, away]);
  // Debug (dev) : `window.__bots()` = nombre d'animations actives par bot (0 = T-pose).
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    const running = () => rigs.map((r) => (r.anim.mixer as unknown as { _nActiveActions: number })._nActiveActions);
    Object.assign(window, { __bots: running });
  }, [rigs]);

  useFrame((_, rawDt) => {
    if (away) return; // figés là où ils étaient, repris à la fin de la partie
    const dt = Math.min(rawDt, 0.1);
    const withPlayer = useGame.getState().mode !== 'start'; // au menu, le joueur n'est pas là
    for (let i = 0; i < count; i++) {
      const b = bots[i];
      const rig = rigs[i];
      if (!b || !rig) continue;
      const others: Agent[] = crowd.filter((o) => o !== b);
      if (withPlayer) others.push(player);
      if (b.talking) {
        faceTowards(b, player.x, player.z, dt);
        cinema.look = { x: b.x, y: FACE_Y, z: b.z };
      } else step(b, dt, grid, spots, others, data.rooms);
      b.gait += ((b.moving ? 1 : 0) - b.gait) * Math.min(1, dt * 7);
      const rate = rig.anim.rate(CLIPS.walk, b.speed, WALK_CAP);
      rig.anim.update(dt, b.gait, b.moving, 1, rate, rate);
      rig.root.position.set(b.x, 0, b.z);
      rig.root.rotation.y = b.yaw;
    }
  });

  return (
    <group visible={!away}>
      {rigs.map((r, i) => (
        <primitive key={i} object={r.root} />
      ))}
    </group>
  );
}
