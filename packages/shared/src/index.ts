import { z } from 'zod';

/**
 * Source unique de vérité du musée : ces schémas valident les données seed
 * côté API et les réponses côté front.
 *
 * Conventions de repère (mètres) :
 * - x vers l'Est, z vers le Sud. N = mur à z minimal, S = z maximal,
 *   W = x minimal, E = x maximal.
 * - `offset` : position le long du mur, mesurée depuis le centre du mur
 *   (axe +x pour les murs N/S, axe +z pour les murs E/W).
 */

export const WallSchema = z.enum(['N', 'S', 'E', 'W']);
export type Wall = z.infer<typeof WallSchema>;

export const Vec2Schema = z.object({ x: z.number(), z: z.number() });

export const DoorSchema = z.object({
  wall: WallSchema,
  offset: z.number(),
  width: z.number().positive(),
  /** Salle de destination. `null` = sortie vers le vide (voyage dans le temps). */
  to: z.string().min(1).nullable(),
});
export type Door = z.infer<typeof DoorSchema>;

/** Décors optionnels générés automatiquement dans une salle. */
export const RoomFeatureSchema = z.enum([
  'welcome-sign',
  'reception-desk',
  'museum-map',
  'benches',
  'neon',
  'dark',
  'plants',
]);
export type RoomFeature = z.infer<typeof RoomFeatureSchema>;

const hexColor = z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Couleur hexadécimale #rrggbb attendue');

export const RoomSchema = z.object({
  id: z.string().min(1),
  slug: z.string().regex(/^[a-z0-9-]+$/),
  name: z.string().min(1),
  theme: z.string().min(1),
  accentColor: hexColor,
  accentWall: WallSchema.default('N'),
  position: Vec2Schema,
  size: z.object({ w: z.number().positive(), d: z.number().positive(), h: z.number().positive() }),
  doors: z.array(DoorSchema),
  features: z.array(RoomFeatureSchema).default([]),
});
export type Room = z.infer<typeof RoomSchema>;

export const ExhibitKindSchema = z.enum(['frame', 'pedestal']);
export type ExhibitKind = z.infer<typeof ExhibitKindSchema>;

export const PedestalShapeSchema = z.enum(['icosahedron', 'torus', 'box', 'sphere', 'cone', 'knot']);
export type PedestalShape = z.infer<typeof PedestalShapeSchema>;

export const ExhibitSchema = z.object({
  id: z.string().min(1),
  roomId: z.string().min(1),
  kind: ExhibitKindSchema,
  title: z.string().min(1),
  year: z.number().int(),
  author: z.string().min(1),
  description: z.string().min(1),
  whyItMatters: z.string().min(1),
  /** Image haute résolution (fiche, visite 2D). `null` : carton titre/année généré côté client. */
  imageUrl: z.string().nullable(),
  /** Version allégée (~960 px) utilisée comme texture 3D. */
  thumbnailUrl: z.string().nullable().default(null),
  imageAlt: z.string().min(1),
  /** Auteur et licence (domaine public ou licence libre uniquement). */
  imageCredit: z.string().optional(),
  /** Page source de l'image (ex. Wikimedia Commons). */
  imageSource: z.string().url().optional(),
  /** Mur du cadre (obligatoire pour kind = frame). */
  wall: WallSchema.optional(),
  offset: z.number().default(0),
  /** Hauteur du centre du cadre (m). */
  heightOnWall: z.number().default(1.6),
  size: z.object({ w: z.number().positive(), h: z.number().positive() }),
  /** Position relative au centre de la salle (obligatoire pour kind = pedestal). */
  position: Vec2Schema.optional(),
  shape: PedestalShapeSchema.default('icosahedron'),
  featured: z.boolean().default(false),
  /** Œuvre imaginaire « vue dans le futur ». */
  fictional: z.boolean().default(false),
}).superRefine((e, ctx) => {
  if (e.kind === 'frame' && !e.wall) ctx.addIssue({ code: 'custom', message: 'Un cadre doit avoir un mur', path: ['wall'] });
  if (e.kind === 'pedestal' && !e.position) ctx.addIssue({ code: 'custom', message: 'Un présentoir doit avoir une position', path: ['position'] });
});
export type Exhibit = z.infer<typeof ExhibitSchema>;

export const RoomWithExhibitsSchema = RoomSchema.extend({ exhibits: z.array(ExhibitSchema) });
export type RoomWithExhibits = z.infer<typeof RoomWithExhibitsSchema>;

export const RoomListSchema = z.array(RoomSchema);
export const ExhibitListSchema = z.array(ExhibitSchema);

/** Paramètres d'entrée de l'API. */
export const SlugParamSchema = z.string().regex(/^[a-z0-9-]+$/);
export const IdParamSchema = z.string().regex(/^[a-zA-Z0-9_-]+$/);
export const ExhibitQuerySchema = z.object({ roomId: IdParamSchema.optional() });

// ---------- Mascotte et dialogues ----------

/** Qui parle : la mascotte ou le joueur. Le nom affiché vient de `speakers`. */
export const SpeakerSchema = z.enum(['tux', 'player']);
export type Speaker = z.infer<typeof SpeakerSchema>;

/** Une réplique. `text` peut contenir des variables : {title}, {year}, {anecdote}. */
export const DialogueLineSchema = z.object({ speaker: SpeakerSchema, text: z.string().min(1) });
export type DialogueLine = z.infer<typeof DialogueLineSchema>;

/** Action d'un choix : `destruction` lance le mode destruction, `close` ferme simplement le dialogue. */
/** `destruction` : 1re partie (modale des règles) ; `replay` : partie suivante, lancée directement. */
export const DialogueActionSchema = z.enum(['destruction', 'replay', 'close']);
export type DialogueAction = z.infer<typeof DialogueActionSchema>;

export const DialogueSchema = z.object({
  lines: z.array(DialogueLineSchema).min(1),
  /** Choix proposés après la dernière réplique (aucun : le dialogue se ferme). */
  choices: z.array(z.object({ label: z.string().min(1), action: DialogueActionSchema })).default([]),
  /** Débloqué à la fin du dialogue : `anecdotes` ajoute « Demander une anecdote à Tux » aux fiches. */
  unlock: z.enum(['anecdotes']).optional(),
});
export type Dialogue = z.infer<typeof DialogueSchema>;

export const VisitorSchema = z.object({
  name: z.string().min(1),
  /** Petite description (annoncée aux lecteurs d'écran). */
  role: z.string().min(1),
  /** Apparence : fichier apps/web/public/models/bots/<skin>.glb (tools/import-bot-skin.mjs). */
  skin: z.string().regex(/^[a-z0-9_-]+$/).optional(),
  lines: z.array(z.string().min(1)).min(25, 'Au moins 25 répliques par visiteur'),
  /** Indices sous-entendus sur l'œuvre piège (anomalie du musée), jamais nommée. */
  hints: z.array(z.string().min(1)).default([]),
});
export type Visitor = z.infer<typeof VisitorSchema>;

export const DialoguesSchema = z.object({
  speakers: z.record(SpeakerSchema, z.string().min(1)),
  mascot: z.object({
    name: z.string().min(1),
    roomId: z.string().min(1),
    /** Position relative au centre de la salle (m). */
    position: Vec2Schema,
    /** Mur vers lequel la mascotte regarde à son poste. */
    facing: WallSchema,
  }),
  /**
   * Dialogue joué selon le nombre de conversations : 1re → sequence[0], 2e → sequence[1]…
   * Au-delà, le dernier est rejoué (le choix final est reproposé tant qu'il est refusé).
   */
  sequence: z.array(z.string().min(1)).min(1),
  /** Dialogue joué pendant une partie de « Destruction du musée ». */
  afterDestruction: z.string().min(1),
  /** Dialogue joué quand le joueur a déjà fait au moins une partie (propose de rejouer). */
  replay: z.string().min(1),
  /** Dialogue de l'anecdote : {title}, {year} et {anecdote} sont remplacés. */
  anecdote: z.string().min(1),
  dialogues: z.record(z.string(), DialogueSchema),
  /** Anecdote par œuvre (id → texte). Sans entrée : on reprend « Pourquoi c'est important ». */
  anecdotes: z.record(z.string(), z.string().min(1)),
  /**
   * Personnalités des visiteurs (bots) à qui l'on peut parler : le bot n° i prend visitors[i % n].
   * À chaque conversation, une réplique tirée au hasard dans `lines` (au moins 25 pour varier).
   */
  visitors: z.array(VisitorSchema).min(1),
  /** Probabilité qu'un visiteur glisse un indice (`hints`) plutôt qu'une réplique ordinaire. */
  hintChance: z.number().min(0).max(1).default(0.5),
});
export type Dialogues = z.infer<typeof DialoguesSchema>;

// ---------- Comptes joueurs et scores (mini-jeu « Destruction du musée ») ----------

export const PseudoSchema = z
  .string()
  .trim()
  .min(3, 'Pseudo : 3 caractères minimum')
  .max(20, 'Pseudo : 20 caractères maximum')
  .regex(/^[\p{L}\p{N}_.-]+$/u, 'Pseudo : lettres, chiffres, « _ », « . » ou « - » uniquement');
export const PasswordSchema = z.string().min(8, 'Mot de passe : 8 caractères minimum').max(128);

export const RegisterSchema = z.object({
  pseudo: PseudoSchema,
  email: z.email('Adresse e-mail invalide').max(200).optional(),
  password: PasswordSchema,
});
export type Register = z.infer<typeof RegisterSchema>;

/** Connexion : `login` = pseudo ou adresse e-mail. */
export const LoginSchema = z.object({
  login: z.string().trim().min(1, 'Pseudo ou e-mail requis').max(200),
  password: z.string().min(1, 'Mot de passe requis').max(128),
});
export type Login = z.infer<typeof LoginSchema>;

export const PlayerSchema = z.object({
  id: z.number().int(),
  pseudo: z.string(),
  /** Nombre de parties jouées. */
  games: z.number().int().min(0),
  /** Meilleur score (0 sans partie). */
  best: z.number().int().min(0),
});
export type Player = z.infer<typeof PlayerSchema>;

/** Réponse de connexion : la session elle-même part dans un cookie HttpOnly (illisible en JavaScript). */
export const AuthResponseSchema = z.object({ player: PlayerSchema });
export type AuthResponse = z.infer<typeof AuthResponseSchema>;

/** Fin de partie envoyée par le client. */
export const ScoreSubmitSchema = z.object({
  score: z.number().int().min(0).max(1_000_000),
  exhibits: z.number().int().min(0).max(10_000),
  props: z.number().int().min(0).max(10_000),
  shots: z.number().int().min(0).max(10_000),
  bestCombo: z.number().int().min(0).max(10_000),
});
export type ScoreSubmit = z.infer<typeof ScoreSubmitSchema>;

export const LeaderboardEntrySchema = z.object({ rank: z.number().int().min(1), pseudo: z.string(), score: z.number().int().min(0) });
export type LeaderboardEntry = z.infer<typeof LeaderboardEntrySchema>;
export const LeaderboardSchema = z.array(LeaderboardEntrySchema);

export const ScoreResultSchema = z.object({
  /** Place du joueur au classement général (sur son meilleur score). */
  rank: z.number().int().min(1),
  /** Nombre de joueurs classés. */
  players: z.number().int().min(1),
  /** Ce score bat l'ancien record personnel. */
  record: z.boolean(),
  player: PlayerSchema,
  top: LeaderboardSchema,
});
export type ScoreResult = z.infer<typeof ScoreResultSchema>;
