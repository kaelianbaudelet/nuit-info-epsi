import { create } from 'zustand';
import { persist } from 'zustand/middleware';

/**
 * `dialogue` : conversation (déplacements et interactions bloqués). `modal` : règles ou récapitulatif du
 * mini-jeu « Destruction du musée » (souris libérée, chrono arrêté).
 */
export type Mode = 'start' | 'playing' | 'paused' | 'panel' | 'dialogue' | 'modal';
export type Quality = 'low' | 'high';

export interface Settings {
  sensitivity: number;
  invertY: boolean;
  quality: Quality;
  headBob: boolean;
  /** Pas de balancement, pas de rotation automatique, pas de fondus. */
  reducedMotion: boolean;
  textScale: number;
  /** Volumes (0 à 1) de la musique et des effets sonores. */
  musicVolume: number;
  sfxVolume: number;
}

const prefersReduced =
  typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export const defaultSettings: Settings = {
  sensitivity: 1,
  invertY: false,
  quality: 'high',
  headBob: !prefersReduced,
  reducedMotion: prefersReduced,
  textScale: 1,
  musicVolume: 0.6,
  sfxVolume: 0.8,
};

interface SettingsState {
  settings: Settings;
  setSettings: (patch: Partial<Settings>) => void;
}

export const useSettings = create<SettingsState>()(
  persist(
    (set) => ({
      settings: defaultSettings,
      setSettings: (patch) => set((s) => ({ settings: { ...s.settings, ...patch } })),
    }),
    { name: 'musee-settings', merge: (p, c) => ({ ...c, settings: { ...defaultSettings, ...(p as SettingsState | undefined)?.settings } }) },
  ),
);

interface GameState {
  mode: Mode;
  currentRoomId: string | null;
  /** Œuvre visée à moins de 2,5 m. */
  targetId: string | null;
  /** Œuvre dont la fiche est ouverte. */
  openExhibitId: string | null;
  /** Objets détruits (prévu pour les mini-jeux : ils disparaissent du rendu et des collisions). */
  destroyed: Record<string, true>;
  /** Souris capturée (pointer lock). */
  locked: boolean;
  /**
   * Le navigateur a refusé de recapturer la souris (Échap n'est pas un geste utilisateur, et Chrome bloque
   * la capture ~1 s après qu'on l'a quittée) : le HUD invite à cliquer pour reprendre.
   */
  relock: boolean;
  /** La visite a commencé au moins une fois (le menu propose alors « Reprendre »). */
  started: boolean;
  /** Dernière annonce pour les lecteurs d'écran (ex. œuvre détruite). */
  message: string;
  announce: (message: string) => void;
  /** Partie de « Destruction du musée » en cours : le bazooka apparaît (voir state/minigame.ts). */
  destruction: boolean;
  setDestruction: (on: boolean) => void;
  setLocked: (locked: boolean) => void;
  setMode: (mode: Mode) => void;
  setCurrentRoom: (id: string | null) => void;
  setTarget: (id: string | null) => void;
  openExhibit: (id: string) => void;
  closeExhibit: () => void;
  destroy: (id: string) => void;
}

export const useGame = create<GameState>()((set) => ({
  mode: 'start',
  currentRoomId: null,
  targetId: null,
  openExhibitId: null,
  destroyed: {},
  locked: false,
  relock: false,
  started: false,
  message: '',
  announce: (message) => set({ message }),
  destruction: false,
  setDestruction: (destruction) => set({ destruction }),
  setLocked: (locked) => set((s) => ({ locked, relock: locked ? false : s.relock })),
  setMode: (mode) => set((s) => ({ mode, started: s.started || mode === 'playing' })),
  setCurrentRoom: (currentRoomId) => set({ currentRoomId }),
  setTarget: (targetId) => set({ targetId }),
  openExhibit: (id) => set({ openExhibitId: id, mode: 'panel' }),
  closeExhibit: () => set({ openExhibitId: null }),
  destroy: (id) => set((s) => ({ destroyed: { ...s.destroyed, [id]: true } })),
}));

/**
 * Position du joueur, mutée à chaque image hors de React (pas de re-rendu).
 * Lue par la mini-carte et conservée si la scène est recréée (changement de qualité).
 */
export const player = { x: 0, z: 23, yaw: 0, pitch: 0 };

/**
 * État de la marche : `gait` vaut 0 à l'arrêt, 1 en marche, 1.6 en course (lissé), écrit par Player
 * et lu par Body pour mélanger les animations ; `dir` = -1 en reculant (cycle joué à l'envers). `headX`/`headY` : déplacement de la tête produit par
 * l'animation du corps (m), écrit par Body et suivi par la caméra. `detached` : caméra de debug à la
 * troisième personne (F6), le joueur garde le contrôle. `moving` : touche de déplacement enfoncée ;
 * `jump` : saut demandé (Espace), consommé par Body ; `jumpWeight` : part du saut dans la pose (0 à 1).
 */
export const motion = { gait: 0, dir: 1 as 1 | -1, headX: 0, headY: 0, detached: false, moving: false, jump: false, jumpWeight: 0 };

/**
 * Visiteurs automatiques (bots, voir Bots.tsx) : positions au sol, mutées à chaque image.
 * Lues par Player pour ne pas les traverser, et par les bots entre eux.
 */
export const crowd: { x: number; z: number }[] = [];

/**
 * Caméra de cinématique : tant que `look` est défini, la vue du joueur se tourne doucement vers ce
 * point (la mascotte qui arrive, puis qui parle). Écrit par Tux, lu par Player.
 */
export const cinema = { look: null as { x: number; y: number; z: number } | null };
