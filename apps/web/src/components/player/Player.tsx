import { useEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import type * as THREE from 'three';
import type { Room } from '@musee/shared';
import { EYE_H, PLAYER_R, collides, roomAt, type Box } from '../../lib/layout';
import { BOT_R } from '../../lib/nav';
import { cinema, crowd, motion, player, useGame, useSettings } from '../../state/store';
import { isLocked } from './pointer';
import { useInteraction } from './useInteraction';

/** Travelling lent dans la plus grande salle, derrière le menu principal. */
function menuCamera(camera: THREE.Camera, rooms: Room[], t: number) {
  const r = rooms.reduce((a, b) => (a.size.w * a.size.d >= b.size.w * b.size.d ? a : b));
  camera.position.set(
    r.position.x + r.size.w * 0.15 * Math.sin(t * 0.06),
    2.1,
    r.position.z + r.size.d * 0.28 + r.size.d * 0.06 * Math.sin(t * 0.045),
  );
  camera.rotation.set(0.02, 0.25 * Math.sin(t * 0.06 + 0.4), 0, 'YXZ');
}

/**
 * Caméra portée par le corps : elle suit la tête du personnage animé (balancement réel des pas,
 * respiration du repos), plus un roulis léger qui accompagne le transfert de poids et une micro-dérive
 * à l'arrêt. Coupé par « mouvements réduits » ou si le balancement de la tête est désactivé.
 */
/** Debug (F6) : caméra détachée, en orbite derrière le personnage, pilotée par la souris. */
function chase(camera: THREE.Camera) {
  const d = 3.2;
  const c = Math.cos(player.pitch);
  camera.position.set(
    player.x + Math.sin(player.yaw) * c * d,
    1.2 - Math.sin(player.pitch) * d,
    player.z + Math.cos(player.yaw) * c * d,
  );
  camera.rotation.set(player.pitch, player.yaw, 0, 'YXZ');
}

/** Part du mouvement de tête de l'animation transmise à la caméra. */
const BOB_WALK = 0.35;
const BOB_RUN = 0.7;

function shake(camera: THREE.Camera, t: number) {
  const { headBob, reducedMotion } = useSettings.getState().settings;
  const on = headBob && !reducedMotion ? 1 : 0;
  const idle = Math.max(0, 1 - motion.gait) * on;
  // Balancement atténué : léger en marchant, plus marqué en courant.
  const amp = on * (BOB_WALK + (BOB_RUN - BOB_WALK) * Math.min(1, Math.max(0, motion.gait - 1) / 0.6));
  const side = motion.headX * amp;
  camera.position.set(
    player.x + Math.cos(player.yaw) * side,
    // Pendant un saut, la caméra suit entièrement la tête (c'est un vrai déplacement, pas un balancement).
    EYE_H + motion.headY * (amp + (1 - amp) * Math.min(1, motion.jumpWeight * 2)),
    player.z - Math.sin(player.yaw) * side,
  );
  camera.rotation.set(
    player.pitch + (Math.sin(t * 0.83) * 0.003 + Math.sin(t * 1.5) * 0.002) * idle,
    player.yaw + Math.sin(t * 0.51) * 0.003 * idle,
    -motion.headX * 0.3 * amp + Math.sin(t * 0.67) * 0.002 * idle,
    'YXZ',
  );
}

/** Un bot gêne si le pas rapproche le joueur à moins de deux rayons (on peut toujours s'en écarter). */
function hitsCrowd(x: number, z: number) {
  const min = (PLAYER_R + BOT_R) ** 2;
  return crowd.some((b) => {
    const d = (b.x - x) ** 2 + (b.z - z) ** 2;
    return d < min && d < (b.x - player.x) ** 2 + (b.z - player.z) ** 2;
  });
}

export const WALK = 3.2;
export const RUN = 5.2;
const TURN = 2.2;
/** Tangage : vers le bas limité à la première personne (on ne regarde pas dans son propre torse). */
const PITCH_MAX = 1.45;
const PITCH_MIN_FP = -1.1;
const clampPitch = (p: number) => Math.max(motion.detached ? -PITCH_MAX : PITCH_MIN_FP, Math.min(PITCH_MAX, p));

/**
 * Joueur à la première personne : clavier (codes physiques, donc WASD sur QWERTY et ZQSD sur AZERTY),
 * flèches pour avancer/tourner sans souris, souris capturée pour regarder. Espace : saut (animation). F6 : caméra de debug détachée.
 */
export function Player({ rooms, colliders }: { rooms: Room[]; colliders: Box[] }) {
  const camera = useThree((s) => s.camera);
  const keys = useRef(new Set<string>());
  useInteraction();

  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      keys.current.add(e.code);
      if (e.code === 'Space' && useGame.getState().mode === 'playing') {
        e.preventDefault();
        if (!e.repeat) motion.jump = true;
      }
      if (e.code === 'F6') {
        e.preventDefault();
        motion.detached = !motion.detached;
      }
    };
    const up = (e: KeyboardEvent) => keys.current.delete(e.code);
    const blur = () => keys.current.clear();
    const move = (e: MouseEvent) => {
      if (!isLocked() || useGame.getState().mode !== 'playing') return;
      const { sensitivity, invertY } = useSettings.getState().settings;
      const k = 0.0022 * sensitivity;
      player.yaw -= e.movementX * k;
      player.pitch -= e.movementY * k * (invertY ? -1 : 1);
      player.pitch = clampPitch(player.pitch);
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', blur);
    document.addEventListener('mousemove', move);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      window.removeEventListener('blur', blur);
      document.removeEventListener('mousemove', move);
    };
  }, []);

  useFrame((state, rawDt) => {
    if (rooms.length && useGame.getState().mode === 'start') {
      const still = useSettings.getState().settings.reducedMotion;
      menuCamera(camera, rooms, still ? 0 : state.clock.elapsedTime);
      return;
    }
    const dt = Math.min(rawDt, 0.25);
    const k = keys.current;
    const playing = useGame.getState().mode === 'playing';
    let f = 0;
    let s = 0;
    let gait = 0;
    if (playing) {
      if (k.has('KeyW') || k.has('ArrowUp')) f += 1;
      if (k.has('KeyS') || k.has('ArrowDown')) f -= 1;
      if (k.has('KeyD')) s += 1;
      if (k.has('KeyA')) s -= 1;
      if (k.has('ArrowLeft')) player.yaw += TURN * dt;
      if (k.has('ArrowRight')) player.yaw -= TURN * dt;
      if (k.has('PageUp')) player.pitch = clampPitch(player.pitch + TURN * 0.5 * dt);
      if (k.has('PageDown')) player.pitch = clampPitch(player.pitch - TURN * 0.5 * dt);
    }
    if (f || s) {
      const len = Math.hypot(f, s);
      const running = k.has('ShiftLeft') || k.has('ShiftRight');
      const speed = (running ? RUN : WALK) * dt;
      const sin = Math.sin(player.yaw);
      const cos = Math.cos(player.yaw);
      const dx = ((-sin * f + cos * s) / len) * speed;
      const dz = ((-cos * f - sin * s) / len) * speed;
      // Sous-pas de 10 cm max (pas de traversée de mur même à faible fps),
      // résolution axe par axe : on glisse le long des murs au lieu de s'y bloquer.
      const steps = Math.ceil(Math.hypot(dx, dz) / 0.1);
      const blocked = (x: number, z: number) => collides(x, z, PLAYER_R, colliders) || hitsCrowd(x, z);
      for (let i = 0; i < steps; i++) {
        if (!blocked(player.x + dx / steps, player.z)) player.x += dx / steps;
        if (!blocked(player.x, player.z + dz / steps)) player.z += dz / steps;
      }
      gait = running ? 1.6 : 1;
      motion.dir = f < 0 ? -1 : 1;
    }
    motion.moving = gait > 0;
    motion.gait += (gait - motion.gait) * Math.min(1, dt * 7);
    if (cinema.look) {
      // Cinématique : la vue se tourne doucement vers ce qu'on regarde (Tux qui arrive, qui parle).
      const dx = cinema.look.x - player.x;
      const dz = cinema.look.z - player.z;
      const yaw = Math.atan2(-dx, -dz);
      const pitch = Math.atan2(cinema.look.y - EYE_H, Math.max(0.5, Math.hypot(dx, dz)));
      const k = Math.min(1, dt * 4);
      player.yaw += Math.atan2(Math.sin(yaw - player.yaw), Math.cos(yaw - player.yaw)) * k;
      player.pitch += (pitch - player.pitch) * k;
    }
    player.pitch = clampPitch(player.pitch);
    if (motion.detached) chase(camera);
    else shake(camera, state.clock.elapsedTime);

    const room = roomAt(player.x, player.z, rooms);
    const game = useGame.getState();
    if (room && room.id !== game.currentRoomId) game.setCurrentRoom(room.id);
  });

  return null;
}
