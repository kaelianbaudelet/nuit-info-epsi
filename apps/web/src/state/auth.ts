import { create } from 'zustand';
import type { Login, Player, Register } from '@musee/shared';
import { api } from '../data/api';

interface AuthState {
  player: Player | null;
  /** Vérification de la session (cookie) en cours, au chargement de la page. */
  checking: boolean;
  login: (body: Login) => Promise<void>;
  register: (body: Register) => Promise<void>;
  logout: () => void;
  /** Reprend la session du cookie (au chargement de la page). */
  restore: () => Promise<void>;
  setPlayer: (player: Player) => void;
}

/**
 * Compte du joueur : connexion obligatoire avant la visite, scores associés au compte. La session est un
 * cookie HttpOnly posé par l'API (30 jours) : elle survit au rechargement et n'est jamais lisible en JS.
 */
export const useAuth = create<AuthState>()((set) => ({
  player: null,
  checking: true,
  login: async (body) => set({ player: (await api.login(body)).player }),
  register: async (body) => set({ player: (await api.register(body)).player }),
  logout: () => {
    void api.logout().catch(() => undefined);
    set({ player: null });
  },
  restore: async () => {
    try {
      set({ player: await api.me(), checking: false });
    } catch {
      set({ player: null, checking: false }); // pas de session (ou expirée) : écran de connexion
    }
  },
  setPlayer: (player) => set({ player }),
}));
