import { useEffect, useMemo } from 'react';
import { useFrame, useLoader } from '@react-three/fiber';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { Exhibit, Room, Wall } from '@musee/shared';
import type { MuseumData } from '../../data/api';
import { canStep, type Agent } from '../../lib/crowd';
import type { Box } from '../../lib/layout';
import { blockAround, buildNav, findPath, nearestFree, type Pt } from '../../lib/nav';
import { anecdoteVars, mascotDialogueKey, useDialogue } from '../../state/dialogue';
import { cinema, crowd, player, useGame } from '../../state/store';
import { makeCharacter } from '../player/character';
import { enterPlay, releasePointer } from '../player/pointer';
import { registerInteractable } from '../player/registry';

/**
 * Tux, la mascotte du grand hall : on lui parle (E ou clic), il raconte des anecdotes sur les œuvres.
 * Pour une anecdote, il vient jusqu'au joueur (la caméra le suit), parle, puis retourne à son poste.
 * Position et textes : apps/api/data/dialogues.json. Modèle : public/models/tux.glb.
 */
export const TUX_URL = '/models/tux.glb';
const HEIGHT = 1.15;
const WALK = 1.3; // m/s
const RUN = 3.8; // m/s : il accourt quand on l'appelle
/** Les personnages sont contournés à cette distance (m) dans le calcul du chemin. */
const AVOID_R = 0.8;
/** Le chemin est recalculé régulièrement (les bots bougent). */
const REPLAN = 1;
/** Bloqué plus longtemps que ça : il se faufile (traverse les personnages, jamais les murs). */
const SQUEEZE_AFTER = 2.5;
/** Zone d'arrivée (m) : assez près du but, il s'arrête (pas besoin d'être pile dessus). */
const ARRIVE = 0.6;
/** Près du but (moins de NEAR m) depuis plus de SETTLE s sans y arriver : il se pose là où il est. */
const NEAR = 1.6;
const SETTLE = 1.5;
/** À son poste, il ne repart que s'il a été poussé plus loin que ça. */
const HOME_LEAVE = 1.5;
const TURN = 5; // rad/s
/** Distance au joueur à laquelle Tux s'arrête pour parler. */
const TALK_DIST = 1.5;

type State = 'home' | 'coming' | 'talking' | 'returning';

/** État hors React (le Canvas peut être recréé) ; `agent` est inscrit dans `crowd` : on ne le traverse pas. */
const tux = {
  agent: { x: 0, z: 0 } as Agent,
  yaw: 0,
  state: 'home' as State,
  path: [] as Pt[],
  exhibit: null as Exhibit | null,
  running: false,
  moving: false,
  gait: 0,
  stuck: 0,
  /** Temps avant le prochain recalcul du chemin. */
  replan: 0,
  /** Temps restant en mode « se faufiler ». */
  squeeze: 0,
  /** Temps passé près du but sans l'atteindre. */
  near: 0,
  /** La caméra le suit (cinématique). */
  watching: false,
  placed: false,
};

const FACING: Record<Wall, number> = { N: 0, S: Math.PI, E: -Math.PI / 2, W: Math.PI / 2 };
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const yawTo = (dx: number, dz: number) => Math.atan2(-dx, -dz);

function home(rooms: Room[]): { at: Pt; yaw: number } | null {
  const m = useDialogue.getState().data?.mascot;
  const room = m && rooms.find((r) => r.id === m.roomId);
  if (!m || !room) return null;
  return { at: [room.position.x + m.position.x, room.position.z + m.position.z], yaw: FACING[m.facing] };
}

/** Parler à Tux (E ou clic en le visant) : dialogue choisi par le compteur de conversations. */
export function talkToTux() {
  const key = mascotDialogueKey();
  // Seulement à son poste : pas de conversation pendant qu'il vient vers le joueur ou qu'il rentre.
  if (!key || tux.state !== 'home') return;
  releasePointer();
  tux.state = 'talking';
  useDialogue.setState((s) => ({ talks: s.talks + 1 }));
  useDialogue.getState().play(key, {}, () => {
    tux.state = 'home';
  });
}

/** « Demander une anecdote à Tux » depuis une fiche : il vient jusqu'au joueur, puis raconte. */
export function summonTux(e: Exhibit) {
  // Sur le chemin du retour, il fait demi-tour. Sinon (déjà en train de parler), on rend la main au joueur :
  // la fiche vient de se fermer, ne jamais rester dans un mode sans rien à l'écran.
  if (tux.state !== 'home' && tux.state !== 'returning') {
    enterPlay();
    return;
  }
  tux.exhibit = e;
  tux.state = 'coming';
  tux.path = [];
  tux.stuck = 0;
  useGame.getState().setMode('dialogue'); // le joueur attend Tux sans bouger (pas encore de réplique)
}

export function Tux({ data, colliders }: { data: MuseumData; colliders: Box[] }) {
  const gltf = useLoader(GLTFLoader, TUX_URL);
  const mascot = useDialogue((s) => s.data?.mascot);
  const grid = useMemo(() => buildNav(data.rooms, colliders), [data.rooms, colliders]);
  const rig = useMemo(() => {
    const c = makeCharacter(gltf, undefined, HEIGHT);
    // Zone de visée invisible, enfant du pivot : elle suit Tux (« E – Parler à Tux »). Plus haute que lui
    // (2 m) : il suffit de le regarder droit devant, viseur à hauteur des yeux.
    const hit = new THREE.Mesh(new THREE.BoxGeometry(0.9, 2, 0.9), new THREE.MeshBasicMaterial({ visible: false }));
    hit.position.y = 1;
    hit.name = 'tux-hitbox';
    c.root.add(hit);
    return c;
  }, [gltf]);

  useEffect(() => {
    crowd.push(tux.agent);
    return () => {
      const i = crowd.indexOf(tux.agent);
      if (i >= 0) crowd.splice(i, 1);
    };
  }, []);
  useEffect(() => {
    const hit = rig.root.getObjectByName('tux-hitbox')!;
    registerInteractable('tux')(hit);
    return () => registerInteractable('tux')(null); // mixeur jamais arrêté : StrictMode figerait la pose
  }, [rig]);

  useFrame((_, rawDt) => {
    const post = home(data.rooms);
    rig.root.visible = !!post;
    if (!post) return;
    const dt = Math.min(rawDt, 0.1);
    const a = tux.agent;
    if (!tux.placed) {
      [a.x, a.z] = post.at;
      tux.yaw = post.yaw;
      tux.placed = true;
    }
    const others = crowd.filter((o) => o !== a);
    if (useGame.getState().mode !== 'start') others.push(player);
    const toPlayer = Math.hypot(player.x - a.x, player.z - a.z);
    let faceYaw = tux.yaw;
    tux.moving = false;

    /** Chemin sur la grille où les autres personnages sont bloqués (repli : grille seule). */
    const plan = (target: Pt, ignore: Agent | null) => {
      const pts = others.filter((o) => o !== ignore && Math.hypot(o.x - target[0], o.z - target[1]) > AVOID_R + 0.3).map((o): Pt => [o.x, o.z]);
      tux.path = findPath(blockAround(grid, pts, AVOID_R), [a.x, a.z], target) ?? findPath(grid, [a.x, a.z], target) ?? [];
      tux.replan = REPLAN;
    };

    const walk = (target: Pt, stopAt: number, ignore: Agent | null) => {
      const left = Math.hypot(target[0] - a.x, target[1] - a.z);
      tux.near = left < NEAR ? tux.near + dt : 0;
      // Arrivé dans la zone, ou tourne autour du but depuis trop longtemps : il se pose.
      if (left < stopAt || tux.near > SETTLE) {
        tux.near = 0;
        return true;
      }
      if (!tux.path.length || (tux.replan -= dt) <= 0) plan(target, ignore);
      let next = tux.path[0];
      while (next && Math.hypot(next[0] - a.x, next[1] - a.z) < 0.3 && tux.path.length > 1) {
        tux.path.shift();
        next = tux.path[0];
      }
      if (!next) {
        // Aucun chemin (cas extrême) : il se faufile tout droit, les murs l'arrêtent quand même.
        next = target;
        tux.squeeze = Math.max(tux.squeeze, 0.5);
      }
      let dx = next[0] - a.x;
      let dz = next[1] - a.z;
      const len = Math.hypot(dx, dz) || 1;
      dx /= len;
      dz /= len;
      // Évitement local comme les bots : on serre à droite devant un personnage qui approche.
      const rx = -dz;
      const rz = dx;
      let wx = dx;
      let wz = dz;
      // Pas d'évitement sur les derniers mètres : il irait tourner autour du but.
      for (const o of left > NEAR ? others : []) {
        const ox = o.x - a.x;
        const oz = o.z - a.z;
        const d = Math.hypot(ox, oz);
        if (d > 1.6 || d < 1e-3) continue;
        const ahead = (ox * dx + oz * dz) / d;
        if (ahead < 0.2) continue;
        const side = (ox * rx + oz * rz) / d > 0.15 ? -1 : 1;
        const k = ((1.6 - d) / 1.6) * ahead * 1.4 * side;
        wx += rx * k;
        wz += rz * k;
      }
      const wl = Math.hypot(wx, wz) || 1;
      wx /= wl;
      wz /= wl;
      faceYaw = yawTo(wx, wz);
      const off = Math.abs(wrap(faceYaw - tux.yaw));
      const speed = (tux.running ? RUN : WALK) * Math.max(0.35, Math.cos(off));
      const d = Math.min(len, speed * dt);
      tux.squeeze = Math.max(0, tux.squeeze - dt);
      const blockers = tux.squeeze > 0 ? [] : others;
      for (const ang of [0, -0.6, 0.6, -1.2, 1.2]) {
        const c = Math.cos(ang);
        const sn = Math.sin(ang);
        const mx = wx * c + wz * sn;
        const mz = -wx * sn + wz * c;
        if (canStep(a, a.x + mx * d, a.z + mz * d, blockers, grid.colliders)) {
          a.x += mx * d;
          a.z += mz * d;
          tux.moving = true;
          break;
        }
      }
      if (tux.moving) tux.stuck = Math.max(0, tux.stuck - dt);
      else {
        tux.stuck += dt;
        if (tux.stuck > 0.5) tux.replan = 0; // bloqué : nouveau chemin autour des personnages
        if (tux.stuck > SQUEEZE_AFTER) {
          tux.squeeze = 1.5;
          tux.stuck = 0;
        }
      }
      return false;
    };

    switch (tux.state) {
      case 'home':
        // À son poste ; se tourne vers le joueur qui s'approche.
        faceYaw = toPlayer < 4 ? yawTo(player.x - a.x, player.z - a.z) : post.yaw;
        if (Math.hypot(post.at[0] - a.x, post.at[1] - a.z) > HOME_LEAVE) tux.state = 'returning';
        break;
      case 'talking':
        faceYaw = yawTo(player.x - a.x, player.z - a.z);
        break;
      case 'coming': {
        // Il accourt, puis ralentit sur les derniers mètres. Le joueur attend sans bouger : on vise une case
        // libre à côté de lui et on s'arrête à portée de voix.
        tux.running = toPlayer > 3;
        const near = nearestFree(grid, player.x, player.z) ?? [player.x, player.z];
        if (toPlayer < TALK_DIST || walk(near, 0.1, player)) {
          tux.state = 'talking';
          tux.path = [];
          const e = tux.exhibit;
          if (e) {
            useDialogue.getState().play(useDialogue.getState().data?.anecdote ?? 'anecdote', anecdoteVars(e), () => {
              tux.state = 'returning';
              tux.path = [];
            });
          }
        }
        break;
      }
      case 'returning':
        tux.running = Math.hypot(post.at[0] - a.x, post.at[1] - a.z) > 10;
        if (walk(post.at, ARRIVE, null)) {
          tux.state = 'home';
          tux.path = [];
        }
        break;
    }
    tux.yaw += Math.max(-TURN * dt, Math.min(TURN * dt, wrap(faceYaw - tux.yaw)));

    // Caméra : suit Tux pendant qu'il arrive et pendant qu'il parle.
    const watched = tux.state === 'coming' || (tux.state === 'talking' && useGame.getState().mode === 'dialogue');
    // Ne libère la caméra que s'il la tenait (un bot peut aussi s'en servir pendant une conversation).
    if (watched) cinema.look = { x: a.x, y: HEIGHT * 0.8, z: a.z };
    else if (tux.watching) cinema.look = null;
    tux.watching = watched;

    const target = tux.moving ? (tux.running ? 1.6 : 1) : 0;
    tux.gait += (target - tux.gait) * Math.min(1, dt * 7);
    rig.anim.update(dt, tux.gait, tux.moving, 1, rig.anim.rate('Walking', WALK, 1.6), rig.anim.rate('Running', RUN, 1.5));
    // Zone de visée active seulement à son poste (sinon : ni « E – Parler », ni clic).
    const hit = rig.root.getObjectByName('tux-hitbox');
    if (hit) hit.layers.set(tux.state === 'home' ? 0 : 31);
    rig.root.position.set(a.x, 0, a.z);
    rig.root.rotation.y = tux.yaw;
  });

  if (!mascot) return null;
  return <primitive object={rig.root} />;
}

useLoader.preload(GLTFLoader, TUX_URL);
