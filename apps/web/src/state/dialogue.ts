import { create } from 'zustand';
import type { Dialogue, DialogueAction, Dialogues, Exhibit, Speaker } from '@musee/shared';
import { useAuth } from './auth';
import { useMinigame } from './minigame';
import { useGame } from './store';

/** Réplique prête à afficher : nom du locuteur et variables ({title}, {year}, {anecdote}) résolus. */
export interface Line {
  /** `visitor` : un bot (nom propre à sa personnalité). */
  speaker: Speaker | 'visitor';
  name: string;
  text: string;
}

interface DialogueState {
  /** Textes chargés depuis l'API (/api/dialogues). */
  data: Dialogues | null;
  /** Compteur de conversations avec la mascotte : choisit le dialogue dans `data.sequence`. */
  talks: number;
  /** Option « Demander une anecdote à Tux » débloquée sur les fiches d'œuvre. */
  anecdotes: boolean;
  /** Dialogue en cours (vide : aucun, ou la mascotte est en chemin). */
  current: Dialogue | null;
  lines: Line[];
  index: number;
  /** Dernière réplique atteinte : les choix sont affichés. */
  choosing: boolean;
  /** Appelé à la fin du dialogue (la mascotte retourne à son poste…). */
  onEnd: (() => void) | null;
  setData: (data: Dialogues) => void;
  /** Ouvre le dialogue `key` (mode « dialogue » : le joueur ne bouge plus). */
  play: (key: string, vars?: Record<string, string>, onEnd?: () => void) => void;
  /** Réplique suivante. Renvoie true si le dialogue vient de se fermer. */
  next: () => boolean;
  /** Choix final. Ferme toujours le dialogue. */
  choose: (action: DialogueAction) => void;
  /** Réplique isolée d'un visiteur (bot), une seule bulle. */
  say: (name: string, text: string, onEnd?: () => void) => void;
}

const fill = (text: string, vars: Record<string, string>) => text.replace(/\{(\w+)\}/g, (m, k: string) => vars[k] ?? m);

export const useDialogue = create<DialogueState>()((set, get) => {
  const finish = (action: DialogueAction) => {
    const { current, onEnd } = get();
    if (current?.unlock === 'anecdotes') set({ anecdotes: true });
    set({ current: null, lines: [], index: 0, choosing: false, onEnd: null });
    onEnd?.();
    useGame.getState().setMode('playing');
    // 1re partie : modale des règles ; parties suivantes : le chrono part tout de suite.
    if (action === 'destruction') useMinigame.getState().openIntro();
    else if (action === 'replay') useMinigame.getState().start();
  };
  return {
    data: null,
    talks: 0,
    anecdotes: false,
    current: null,
    lines: [],
    index: 0,
    choosing: false,
    onEnd: null,
    setData: (data) => set({ data }),
    play: (key, vars = {}, onEnd) => {
      const { data } = get();
      const d = data?.dialogues[key];
      if (!data || !d) return;
      const lines = d.lines.map((l) => ({ speaker: l.speaker, name: data.speakers[l.speaker] ?? l.speaker, text: fill(l.text, vars) }));
      set({ current: d, lines, index: 0, choosing: false, onEnd: onEnd ?? null });
      useGame.getState().setMode('dialogue');
    },
    next: () => {
      const { lines, index, current, choosing } = get();
      if (choosing || !current) return false;
      if (index < lines.length - 1) {
        set({ index: index + 1 });
        return false;
      }
      if (current.choices.length) {
        set({ choosing: true });
        return false;
      }
      finish('close');
      return true;
    },
    choose: (action) => finish(action),
    say: (name, text, onEnd) => {
      set({ current: { lines: [{ speaker: 'tux', text }], choices: [] }, lines: [{ speaker: 'visitor', name, text }], index: 0, choosing: false, onEnd: onEnd ?? null });
      useGame.getState().setMode('dialogue');
    },
  };
});

/**
 * Dialogue de la mascotte selon le compteur : 1re conversation → sequence[0] (introduction), 2e → sequence[1]
 * (proposition de destruction, reproposée tant qu'elle est refusée). Pendant une partie : `afterDestruction`.
 * Si le joueur a déjà joué (compte), Tux ne refait pas son introduction : il propose de rejouer (`replay`).
 */
export function mascotDialogueKey(): string | null {
  const { data, talks } = useDialogue.getState();
  if (!data) return null;
  if (useMinigame.getState().phase === 'running') return data.afterDestruction;
  if ((useAuth.getState().player?.games ?? 0) > 0) return data.replay;
  return data.sequence[Math.min(talks, data.sequence.length - 1)] ?? null;
}

/** Variables du dialogue d'anecdote pour une œuvre (repli : « Pourquoi c'est important »). */
export function anecdoteVars(e: Exhibit): Record<string, string> {
  const anecdote = useDialogue.getState().data?.anecdotes[e.id] ?? e.whyItMatters;
  return { title: e.title, year: String(e.year), anecdote };
}

/** Nombre de dernières répliques qu'un visiteur évite de répéter. */
const RECENT = 5;

/**
 * Tirage d'une réplique au hasard, en évitant les RECENT dernières de ce visiteur (`recent` est mis à jour).
 * Avec 25+ répliques, les répétitions restent rares ; une phrase peut revenir plus tard par hasard.
 */
export function pickLine(lines: string[], recent: number[]): string {
  const pool = lines.map((_, i) => i).filter((i) => !recent.includes(i));
  const i = pool[Math.floor(Math.random() * pool.length)] ?? 0;
  recent.push(i);
  if (recent.length > Math.min(RECENT, lines.length - 1)) recent.shift();
  return lines[i] ?? '';
}
