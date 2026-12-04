import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { ConflictException, Injectable, UnauthorizedException, type OnModuleDestroy } from '@nestjs/common';
import type { LeaderboardEntry, Login, Player, Register, ScoreResult, ScoreSubmit } from '@musee/shared';

/** Cookie de session (HttpOnly, SameSite=Lax : non envoyé par les requêtes d'autres sites). */
export const SESSION_COOKIE = 'musee_session';
export const SESSION_DAYS = 30;
/** Base SQLite (module natif de Node 22, aucune dépendance) : comptes, sessions, scores. */
export const DB_PATH = process.env.DB_PATH ?? resolve(dirname(fileURLToPath(import.meta.url)), '../../.data/musee.db');

/** Session ouverte : le jeton part dans le cookie, le joueur dans la réponse. */
export interface Session {
  token: string;
  player: Player;
}

interface UserRow {
  id: number;
  pseudo: string;
  hash: string;
  salt: string;
}

const hashPassword = (password: string, salt: string) => scryptSync(password, salt, 64).toString('hex');

@Injectable()
export class PlayersService implements OnModuleDestroy {
  private readonly db: DatabaseSync;

  constructor() {
    if (DB_PATH !== ':memory:') mkdirSync(dirname(DB_PATH), { recursive: true });
    this.db = new DatabaseSync(DB_PATH);
    this.db.exec(`
      PRAGMA journal_mode = WAL;
      PRAGMA foreign_keys = ON;
      CREATE TABLE IF NOT EXISTS users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        pseudo TEXT NOT NULL UNIQUE COLLATE NOCASE,
        email TEXT UNIQUE COLLATE NOCASE,
        hash TEXT NOT NULL,
        salt TEXT NOT NULL,
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      );
      CREATE TABLE IF NOT EXISTS sessions (
        token TEXT PRIMARY KEY,
        user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        expires_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS scores (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        score INTEGER NOT NULL,
        exhibits INTEGER NOT NULL,
        props INTEGER NOT NULL,
        shots INTEGER NOT NULL,
        best_combo INTEGER NOT NULL,
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      );
      CREATE INDEX IF NOT EXISTS scores_user ON scores(user_id, score);
    `);
  }

  onModuleDestroy() {
    this.db.close();
  }

  register({ pseudo, email, password }: Register): Session {
    const taken = this.db.prepare('SELECT pseudo, email FROM users WHERE pseudo = ? OR (email IS NOT NULL AND email = ?)').get(pseudo, email ?? null) as
      | { pseudo: string; email: string | null }
      | undefined;
    if (taken) throw new ConflictException(taken.pseudo.toLowerCase() === pseudo.toLowerCase() ? 'Ce pseudo est déjà pris' : 'Cette adresse e-mail est déjà utilisée');
    const salt = randomBytes(16).toString('hex');
    const { lastInsertRowid } = this.db.prepare('INSERT INTO users (pseudo, email, hash, salt) VALUES (?, ?, ?, ?)').run(pseudo, email ?? null, hashPassword(password, salt), salt);
    return this.openSession(Number(lastInsertRowid));
  }

  login({ login, password }: Login): Session {
    const user = this.db.prepare('SELECT id, pseudo, hash, salt FROM users WHERE pseudo = ? OR email = ?').get(login, login) as UserRow | undefined;
    // Même calcul (et même message) que le compte existe ou non : rien n'indique lequel des deux est faux.
    const hash = Buffer.from(hashPassword(password, user?.salt ?? 'absent'), 'hex');
    if (!user || !timingSafeEqual(hash, Buffer.from(user.hash, 'hex'))) throw new UnauthorizedException('Identifiants incorrects');
    return this.openSession(user.id);
  }

  logout(token: string) {
    this.db.prepare('DELETE FROM sessions WHERE token = ?').run(token);
  }

  /** Joueur du cookie de session (ou, pour un client d'API, de l'en-tête `Authorization: Bearer`), sinon 401. */
  authenticate(cookie: string | undefined, header?: string): { id: number; token: string } {
    const fromCookie = cookie?.split(';').map((c) => c.trim().split('=')).find(([k]) => k === SESSION_COOKIE)?.[1];
    const token = [fromCookie, /^Bearer (.+)$/.exec(header ?? '')?.[1]].find((t) => t && /^[a-f0-9]{64}$/.test(t));
    const row = token && (this.db.prepare("SELECT user_id FROM sessions WHERE token = ? AND expires_at > datetime('now')").get(token) as { user_id: number } | undefined);
    if (!token || !row) throw new UnauthorizedException('Session expirée : reconnectez-vous');
    return { id: row.user_id, token };
  }

  player(id: number): Player {
    const row = this.db
      .prepare('SELECT u.id, u.pseudo, COUNT(s.id) AS games, COALESCE(MAX(s.score), 0) AS best FROM users u LEFT JOIN scores s ON s.user_id = u.id WHERE u.id = ? GROUP BY u.id')
      .get(id) as unknown as Player | undefined;
    if (!row) throw new UnauthorizedException('Compte introuvable');
    return { id: row.id, pseudo: row.pseudo, games: Number(row.games), best: Number(row.best) };
  }

  submitScore(userId: number, s: ScoreSubmit): ScoreResult {
    const before = this.player(userId);
    this.db
      .prepare('INSERT INTO scores (user_id, score, exhibits, props, shots, best_combo) VALUES (?, ?, ?, ?, ?, ?)')
      .run(userId, s.score, s.exhibits, s.props, s.shots, s.bestCombo);
    const player = this.player(userId);
    const better = this.db
      .prepare('SELECT COUNT(*) AS n FROM (SELECT MAX(score) AS best FROM scores GROUP BY user_id) WHERE best > ?')
      .get(player.best) as { n: number };
    const players = this.db.prepare('SELECT COUNT(DISTINCT user_id) AS n FROM scores').get() as { n: number };
    return { rank: Number(better.n) + 1, players: Number(players.n), record: s.score > before.best || before.games === 0, player, top: this.leaderboard(5) };
  }

  /** Classement général : meilleur score de chaque joueur (ex aequo : même rang). */
  leaderboard(limit: number): LeaderboardEntry[] {
    const rows = this.db
      .prepare('SELECT u.pseudo, MAX(s.score) AS score FROM scores s JOIN users u ON u.id = s.user_id GROUP BY s.user_id ORDER BY score DESC, MIN(s.created_at) LIMIT ?')
      .all(limit) as { pseudo: string; score: number }[];
    let rank = 0;
    return rows.map((r, i) => {
      if (i === 0 || r.score !== rows[i - 1]!.score) rank = i + 1;
      return { rank, pseudo: r.pseudo, score: Number(r.score) };
    });
  }

  private openSession(userId: number): Session {
    const token = randomBytes(32).toString('hex');
    this.db.prepare(`INSERT INTO sessions (token, user_id, expires_at) VALUES (?, ?, datetime('now', '+${SESSION_DAYS} days'))`).run(token, userId);
    this.db.prepare("DELETE FROM sessions WHERE expires_at <= datetime('now')").run();
    return { token, player: this.player(userId) };
  }
}
