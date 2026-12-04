import { useEffect, useRef, useState } from 'react';
import { useDialogues, useMuseum } from './data/api';
import { useDialogue } from './state/dialogue';
import { useAuth } from './state/auth';
import { useMinigame } from './state/minigame';
import { useGame, useSettings } from './state/store';
import { Experience } from './components/Experience';
import { MainMenu } from './components/ui/menu/MainMenu';
import { AuthScreen } from './components/ui/menu/AuthScreen';
import { GameIntro, GameOver } from './components/ui/GameModals';
import { HUD } from './components/ui/HUD';
import { PauseMenu } from './components/ui/PauseMenu';
import { ExhibitPanel } from './components/ui/ExhibitPanel';
import { DialogueBox } from './components/ui/DialogueBox';
import { Audio } from './components/Audio';

/** Fondu au noir quand on quitte le menu principal pour entrer dans le musée. */
function useEntryCurtain(): number {
  const mode = useGame((s) => s.mode);
  const prev = useRef(mode);
  const [count, setCount] = useState(0);
  useEffect(() => {
    if (prev.current === 'start' && mode === 'playing') setCount((c) => c + 1);
    prev.current = mode;
  }, [mode]);
  return count;
}

export function App() {
  const { data, isPending, isError, refetch } = useMuseum();
  const { mode, openExhibitId } = useGame();
  const reduced = useSettings((s) => s.settings.reducedMotion);
  const curtain = useEntryCurtain();
  const exhibit = data?.exhibits.find((e) => e.id === openExhibitId);
  const dialogues = useDialogues().data;
  const { player, checking } = useAuth();
  const phase = useMinigame((s) => s.phase);
  const authed = !!player;

  // Connexion obligatoire : session enregistrée revalidée au chargement, sinon écran de connexion.
  useEffect(() => void useAuth.getState().restore(), []);
  useEffect(() => {
    if (!authed && mode !== 'start') useGame.getState().setMode('start');
  }, [authed, mode]);
  // Un joueur qui a déjà joué a vu l'introduction de Tux : anecdotes disponibles d'emblée.
  useEffect(() => {
    if (player && player.games > 0) useDialogue.setState({ anecdotes: true });
  }, [player]);

  useEffect(() => {
    if (dialogues) useDialogue.getState().setData(dialogues);
  }, [dialogues]);

  useEffect(() => {
    document.body.classList.toggle('reduce-motion', reduced);
  }, [reduced]);

  return (
    <div className="app">
      <Audio />
      {data && <Experience data={data} />}
      {data && authed && mode === 'playing' && <HUD data={data} />}
      {!authed && <AuthScreen checking={checking} />}
      {authed && mode === 'start' && <MainMenu status={isError ? 'error' : isPending ? 'loading' : 'ready'} onRetry={() => refetch()} />}
      {mode === 'modal' && phase === 'intro' && <GameIntro />}
      {mode === 'modal' && phase === 'over' && <GameOver />}
      {mode === 'paused' && <PauseMenu />}
      {mode === 'dialogue' && <DialogueBox />}
      {mode === 'panel' && exhibit && <ExhibitPanel exhibit={exhibit} room={data?.rooms.find((r) => r.id === exhibit.roomId)} />}
      {curtain > 0 && <div key={curtain} className="curtain" aria-hidden="true" />}
    </div>
  );
}
