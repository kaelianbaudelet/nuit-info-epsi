import { Injectable, Logger } from '@nestjs/common';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DialoguesSchema, ExhibitListSchema, RoomListSchema, type Dialogues, type Exhibit, type Room } from '@musee/shared';

export const DATA_DIR = process.env.DATA_DIR ?? resolve(dirname(fileURLToPath(import.meta.url)), '../../data');

function readJson(file: string): unknown {
  return JSON.parse(readFileSync(resolve(DATA_DIR, file), 'utf8'));
}

/**
 * Accès aux données du musée. V1 : fichiers JSON validés par Zod au démarrage.
 * Seule classe à remplacer pour passer à Prisma : les contrôleurs n'en dépendent que via son interface.
 */
@Injectable()
export class MuseumRepository {
  private readonly logger = new Logger(MuseumRepository.name);
  private readonly rooms: Room[];
  private readonly exhibits: Exhibit[];
  private readonly dialogues: Dialogues;

  constructor() {
    this.rooms = RoomListSchema.parse(readJson('rooms.json'));
    this.exhibits = ExhibitListSchema.parse(readJson('exhibits.json'));
    this.dialogues = DialoguesSchema.parse(readJson('dialogues.json'));
    this.checkIntegrity();
    this.logger.log(`Seed chargé : ${this.rooms.length} salles, ${this.exhibits.length} œuvres`);
  }

  private checkIntegrity(): void {
    const ids = new Set(this.rooms.map((r) => r.id));
    const errors: string[] = [];
    for (const room of this.rooms) {
      for (const door of room.doors) {
        if (door.to !== null && !ids.has(door.to)) errors.push(`Salle ${room.id} : porte vers ${door.to} inconnue`);
      }
    }
    const exhibitIds = new Set<string>();
    for (const e of this.exhibits) {
      if (!ids.has(e.roomId)) errors.push(`Œuvre ${e.id} : salle ${e.roomId} inconnue`);
      if (exhibitIds.has(e.id)) errors.push(`Œuvre ${e.id} : identifiant dupliqué`);
      exhibitIds.add(e.id);
    }
    // Dialogues : chaque clé citée existe, la mascotte est dans une vraie salle, anecdotes sur de vraies œuvres.
    const d = this.dialogues;
    if (!ids.has(d.mascot.roomId)) errors.push(`Mascotte : salle ${d.mascot.roomId} inconnue`);
    for (const key of [...d.sequence, d.afterDestruction, d.replay, d.anecdote]) {
      if (!d.dialogues[key]) errors.push(`Dialogue « ${key} » introuvable`);
    }
    for (const id of Object.keys(d.anecdotes)) if (!exhibitIds.has(id)) errors.push(`Anecdote : œuvre ${id} inconnue`);
    if (errors.length) throw new Error(`Seed invalide :\n${errors.join('\n')}`);
  }

  findRooms(): Room[] {
    return this.rooms;
  }

  findRoomBySlug(slug: string): Room | undefined {
    return this.rooms.find((r) => r.slug === slug);
  }

  findExhibits(roomId?: string): Exhibit[] {
    return roomId ? this.exhibits.filter((e) => e.roomId === roomId) : this.exhibits;
  }

  findDialogues(): Dialogues {
    return this.dialogues;
  }

  findExhibit(id: string): Exhibit | undefined {
    return this.exhibits.find((e) => e.id === id);
  }
}
