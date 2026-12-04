import { create } from 'zustand';
import type { ScoreResult } from '@musee/shared';
import { api } from '../data/api';
import { enterPlay, releasePointer } from '../components/player/pointer';
import { useAuth } from './auth';
import { useGame } from './store';

/**
 * Mini-jeu « Destruction du musée » : 60 s pour casser un maximum d'œuvres et d'objets au bazooka.
 * Phases : idle → intro (modale des règles, 1re partie) → running → over (récapitulatif, score enregistré)
 * → idle (musée remis à neuf). Le chrono ne tourne qu'en mode `playing` (pause, fiche ou dialogue l'arrêtent).
 */
export const DURATION = 60; // s
export const POINTS = { exhibit: 100, prop: 40 } as const;
/** Multiplicateur d'une explosion qui casse `n` choses d'un coup : ×1, ×1,5, ×2, ×2,5… */
export const comboMultiplier = (n: number) => (n < 2 ? 1 : 1 + (n - 1) * 0.5);

export type Phase = 'idle' | 'intro' | 'running' | 'over';

/** Gain d'une explosion, affiché en 3D à l'endroit de l'impact (consommé par Floaters). */
export interface Gain {
  id: number;
  points: number;
  combo: number;
  x: number;
  y: number;
  z: number;
}
export const gains: Gain[] = [];

interface MiniGameState {
  phase: Phase;
  /** Secondes restantes, arrondies au supérieur (affichage). */
  seconds: number;
  score: number;
  exhibits: number;
  props: number;
  shots: number;
  /** Plus grand nombre de choses cassées par une seule explosion. */
  bestCombo: number;
  /** Dernier gain (animation du HUD). */
  last: Gain | null;
  /** Résultat renvoyé par l'API (rang…), ou erreur d'enregistrement. */
  result: ScoreResult | null;
  error: string | null;
  /** Incrémenté à chaque remise à neuf du musée (efface décals, débris…). */
  resets: number;
  openIntro: () => void;
  cancelIntro: () => void;
  start: () => void;
  tick: (dt: number) => void;
  shot: () => void;
  hit: (exhibits: number, props: number, at: { x: number; y: number; z: number }) => void;
  submit: () => Promise<void>;
  close: () => void;
  /** Partie abandonnée (déconnexion) : musée remis à neuf, rien n'est enregistré. */
  abort: () => void;
}

let remaining = DURATION;
let nextId = 1;
const fresh = { score: 0, exhibits: 0, props: 0, shots: 0, bestCombo: 0, last: null, result: null, error: null };

export const useMinigame = create<MiniGameState>()((set, get) => ({
  phase: 'idle',
  seconds: DURATION,
  ...fresh,
  resets: 0,
  openIntro: () => {
    useGame.getState().setMode('modal');
    releasePointer();
    set({ phase: 'intro' });
  },
  cancelIntro: () => {
    set({ phase: 'idle' });
    enterPlay();
  },
  start: () => {
    remaining = DURATION;
    gains.length = 0;
    set({ phase: 'running', seconds: DURATION, ...fresh });
    const game = useGame.getState();
    game.setDestruction(true);
    game.announce(`Destruction du musée : ${DURATION} secondes. Appuyez sur F ou cliquez pour tirer.`);
    enterPlay();
  },
  tick: (dt) => {
    if (get().phase !== 'running') return;
    remaining = Math.max(0, remaining - dt);
    const seconds = Math.ceil(remaining);
    if (seconds !== get().seconds) {
      set({ seconds });
      if (seconds === 30 || seconds === 10) useGame.getState().announce(`Plus que ${seconds} secondes.`);
    }
    if (remaining > 0) return;
    // Fin : l'arme est rangée tout de suite, récapitulatif et enregistrement du score.
    const game = useGame.getState();
    game.setDestruction(false);
    game.setMode('modal');
    releasePointer();
    set({ phase: 'over' });
    game.announce(`Temps écoulé ! Score final : ${get().score} points.`);
    void get().submit();
  },
  shot: () => {
    if (get().phase === 'running') set((s) => ({ shots: s.shots + 1 }));
  },
  hit: (exhibits, props, at) => {
    const n = exhibits + props;
    if (get().phase !== 'running' || n === 0) return;
    const points = Math.round((exhibits * POINTS.exhibit + props * POINTS.prop) * comboMultiplier(n));
    const gain = { id: nextId++, points, combo: n, ...at };
    gains.push(gain);
    set((s) => ({ score: s.score + points, exhibits: s.exhibits + exhibits, props: s.props + props, bestCombo: Math.max(s.bestCombo, n), last: gain }));
    useGame.getState().announce(n > 1 ? `Combo ×${comboMultiplier(n)} : plus ${points} points.` : `Plus ${points} points.`);
  },
  submit: async () => {
    const { score, exhibits, props, shots, bestCombo } = get();
    set({ result: null, error: null });
    try {
      const result = await api.submitScore({ score, exhibits, props, shots, bestCombo });
      useAuth.getState().setPlayer(result.player);
      set({ result });
    } catch (e) {
      set({ error: e instanceof Error ? e.message : 'Score non enregistré' });
    }
  },
  close: () => {
    // Musée remis à neuf : œuvres et objets réapparaissent, marques et débris effacés.
    useGame.setState({ destroyed: {} });
    gains.length = 0;
    set((s) => ({ phase: 'idle', resets: s.resets + 1 }));
    useGame.getState().announce('Le musée a retrouvé son état d’origine.');
    enterPlay();
  },
  abort: () => {
    useGame.setState({ destroyed: {}, destruction: false });
    gains.length = 0;
    set((s) => ({ phase: 'idle', resets: s.resets + 1, ...fresh }));
  },
}));
