import { useEffect } from 'react';
import { playMusic, playResume, setVolumes, unlockAudio, type Track } from '../lib/audio';
import { useMinigame } from '../state/minigame';
import { useGame, useSettings } from '../state/store';

/** Fondu menu ↔ visite, et fondu « DJ » visite ↔ mini-jeu (s). */
const MENU_FADE = 1.2;
const GAME_FADE = 1;

function trackFor(): Track {
  const { mode } = useGame.getState();
  if (mode !== 'playing' && mode !== 'panel' && mode !== 'dialogue' && mode !== 'modal') return 'menu';
  return useMinigame.getState().phase === 'running' ? 'minigame' : 'game';
}

/**
 * Ambiance sonore : musique du menu (menu principal et pause), musique de visite en jeu, musique du
 * mini-jeu « Destruction du musée » pendant la partie (fondu « DJ »), son de reprise quand on (re)entre
 * dans le musée depuis un menu. Rien à l'écran.
 */
export function Audio() {
  useEffect(() => {
    const unlock = () => unlockAudio();
    window.addEventListener('pointerdown', unlock);
    window.addEventListener('keydown', unlock);
    let current = trackFor();
    void playMusic(current, MENU_FADE);
    const unsubGame = useGame.subscribe((s, prev) => {
      if (s.mode !== prev.mode) {
        current = trackFor();
        void playMusic(current, MENU_FADE);
        if (s.mode === 'playing' && (prev.mode === 'paused' || prev.mode === 'start')) void playResume();
      }
    });
    // Début et fin de partie : fondu « DJ » (filtre + fondu croisé) entre visite et mini-jeu.
    const unsubGameMode = useMinigame.subscribe((s, prev) => {
      if (s.phase === prev.phase) return;
      const next = trackFor();
      if (next !== current) {
        current = next;
        void playMusic(next, GAME_FADE);
      }
    });
    const apply = () => {
      const { musicVolume, sfxVolume } = useSettings.getState().settings;
      setVolumes(musicVolume, sfxVolume);
    };
    apply();
    const unsubSettings = useSettings.subscribe(apply);
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
      unsubGame();
      unsubGameMode();
      unsubSettings();
      void playMusic(null);
    };
  }, []);
  return null;
}
