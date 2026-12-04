import { Suspense, useEffect, useLayoutEffect, useMemo } from 'react';
import { Canvas } from '@react-three/fiber';
import type { MuseumData } from '../data/api';
import { EYE_H, buildColliders, spawnPoint } from '../lib/layout';
import { player, useGame, useSettings } from '../state/store';
import { Bots } from './scene/Bots';
import { Museum } from './scene/Museum';
import { Weapon } from './weapon/Weapon';
import { Tux, talkToTux } from './npc/Tux';
import { talkToBot } from './scene/Bots';
import { Outlines } from './scene/Outlines';
import { Body } from './player/Body';
import { Player } from './player/Player';
import { enterPlay, isLocked, releasePointer, setPointerTarget } from './player/pointer';

let spawned = false;

/** Outil de dev : `?at=x,z,yaw` place le joueur, `&play` saute l'écran d'accueil. */
function debugSpawn(): Partial<typeof player> {
  const params = new URLSearchParams(location.search);
  if (params.has('play')) useGame.getState().setMode('playing');
  const [x, z, yaw] = (params.get('at') ?? '').split(',').map(Number);
  return Number.isFinite(x) && Number.isFinite(z) && params.has('at') ? { x, z, yaw: yaw || 0 } : {};
}

/** Interagir avec ce qui est visé : parler à Tux ou ouvrir la fiche de l'œuvre. */
function interact() {
  const g = useGame.getState();
  if (g.mode !== 'playing' || !g.targetId) return;
  if (g.targetId === 'tux') return talkToTux();
  if (g.targetId.startsWith('bot-')) return talkToBot(Number(g.targetId.slice(4)));
  g.openExhibit(g.targetId);
  releasePointer();
}

/** Raccourcis globaux : E pour examiner, Échap pour la pause, suivi de la capture souris. */
function useGlobalControls() {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const g = useGame.getState();
      if (g.mode !== 'playing') return;
      if ((e.code === 'KeyE' || e.code === 'Enter') && g.targetId) {
        e.preventDefault();
        interact();
      } else if (e.code === 'Escape' && !isLocked()) {
        g.setMode('paused');
      }
    };
    const onLock = () => {
      const g = useGame.getState();
      g.setLocked(isLocked());
      if (!isLocked() && g.mode === 'playing') g.setMode('paused');
    };
    window.addEventListener('keydown', onKey);
    document.addEventListener('pointerlockchange', onLock);
    return () => {
      window.removeEventListener('keydown', onKey);
      document.removeEventListener('pointerlockchange', onLock);
    };
  }, []);
}

export function Experience({ data }: { data: MuseumData }) {
  const quality = useSettings((s) => s.settings.quality);
  const destroyed = useGame((s) => s.destroyed);
  const high = quality === 'high';
  const colliders = useMemo(() => buildColliders(data.rooms, data.exhibits, destroyed), [data, destroyed]);
  useGlobalControls();

  useLayoutEffect(() => {
    if (spawned) return;
    Object.assign(player, spawnPoint(data.rooms), { pitch: 0 }, debugSpawn());
    spawned = true;
  }, [data.rooms]);

  return (
    <div
      className="scene"
      role="application"
      aria-label="Visite 3D du musée. Utilisez ZQSD ou WASD pour vous déplacer, les flèches pour tourner, E ou clic pour examiner une œuvre ou parler à Tux et aux autres visiteurs, Échap pour la pause."
    >
      {/* key : changer la qualité recrée le rendu (ombres activées ou non). La position est conservée. */}
      <Canvas
        key={quality}
        flat
        shadows={high ? 'percentage' : false}
        dpr={high ? [1, 2] : 1}
        gl={{ antialias: high, powerPreference: 'high-performance' }}
        camera={{ fov: 70, near: 0.05, far: 150, position: [player.x, EYE_H, player.z] }}
        onCreated={({ gl }) => setPointerTarget(gl.domElement)}
        onClick={() => {
          const g = useGame.getState();
          if (g.mode !== 'playing') return;
          if (!isLocked()) enterPlay();
          // Clic sur une œuvre ou sur Tux (pendant la Destruction du musée, le clic tire : E reste disponible).
          else if (!g.destruction) interact();
        }}
      >
        <color attach="background" args={['#000000']} />
        <fog attach="fog" args={['#e9dcc2', 30, 85]} />
        <Museum data={data} shadows={high} />
        <Player rooms={data.rooms} colliders={colliders} />
        <Weapon data={data} colliders={colliders} />
        <Suspense fallback={null}>
          <Body />
          <Bots data={data} colliders={colliders} />
          <Tux data={data} colliders={colliders} />
        </Suspense>
        <Outlines />
      </Canvas>
    </div>
  );
}
