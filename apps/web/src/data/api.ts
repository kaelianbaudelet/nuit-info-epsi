import { useQuery } from '@tanstack/react-query';
import type { ZodType } from 'zod';
import {
  AuthResponseSchema,
  DialoguesSchema,
  LeaderboardSchema,
  PlayerSchema,
  ScoreResultSchema,
  ExhibitListSchema,
  ExhibitSchema,
  RoomListSchema,
  RoomWithExhibitsSchema,
  type Exhibit,
  type Login,
  type Register,
  type Room,
  type ScoreSubmit,
} from '@musee/shared';

const BASE = (import.meta.env.VITE_API_URL as string | undefined) ?? '/api';

/** Client typé : chaque réponse est validée par le schéma Zod partagé. */
async function get<T>(path: string, schema: ZodType<T>): Promise<T> {
  const res = await fetch(`${BASE}${path}`);
  if (!res.ok) throw new Error(`Erreur API ${res.status} sur ${path}`);
  return schema.parse(await res.json());
}

/** Erreur de l'API avec un message lisible (premier problème de validation, ou message du serveur). */
export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

async function send<T>(method: string, path: string, schema: ZodType<T> | null, body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${BASE}${path}`, {
      method,
      credentials: 'include', // cookie de session HttpOnly posé par l'API
      headers: body ? { 'content-type': 'application/json' } : {},
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError('Serveur injoignable. L’API est-elle lancée ?', 0);
  }
  if (!res.ok) {
    const err = (await res.json().catch(() => null)) as { message?: string | { message?: string }[] } | null;
    const msg = Array.isArray(err?.message) ? err.message[0]?.message : err?.message;
    throw new ApiError(msg || `Erreur ${res.status}`, res.status);
  }
  return schema ? schema.parse(await res.json()) : (undefined as T);
}

export const api = {
  rooms: () => get('/rooms', RoomListSchema),
  room: (slug: string) => get(`/rooms/${encodeURIComponent(slug)}`, RoomWithExhibitsSchema),
  exhibits: (roomId?: string) => get(roomId ? `/exhibits?roomId=${encodeURIComponent(roomId)}` : '/exhibits', ExhibitListSchema),
  exhibit: (id: string) => get(`/exhibits/${encodeURIComponent(id)}`, ExhibitSchema),
  dialogues: () => get('/dialogues', DialoguesSchema),
  register: (body: Register) => send('POST', '/auth/register', AuthResponseSchema, body),
  login: (body: Login) => send('POST', '/auth/login', AuthResponseSchema, body),
  me: () => send('GET', '/auth/me', PlayerSchema),
  logout: () => send('POST', '/auth/logout', null),
  submitScore: (body: ScoreSubmit) => send('POST', '/scores', ScoreResultSchema, body),
  leaderboard: (limit = 10) => send('GET', `/scores/leaderboard?limit=${limit}`, LeaderboardSchema),
};

/** Dialogues de la mascotte (textes modifiables dans apps/api/data/dialogues.json). */
export function useDialogues() {
  return useQuery({ queryKey: ['dialogues'], queryFn: api.dialogues, staleTime: Infinity, retry: 2 });
}

export interface MuseumData {
  rooms: Room[];
  exhibits: Exhibit[];
}

/** Tout le musée (salles + œuvres) : la scène 3D et la visite 2D en dérivent. */
export function useMuseum() {
  return useQuery({
    queryKey: ['museum'],
    queryFn: async (): Promise<MuseumData> => {
      const [rooms, exhibits] = await Promise.all([api.rooms(), api.exhibits()]);
      return { rooms, exhibits };
    },
    staleTime: Infinity,
    retry: 2,
  });
}
