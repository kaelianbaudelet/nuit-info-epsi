import { Controller, Get, NotFoundException, Param, Query } from '@nestjs/common';
import { ApiOkResponse, ApiQuery, ApiTags } from '@nestjs/swagger';
import {
  DialoguesSchema,
  ExhibitListSchema,
  ExhibitQuerySchema,
  ExhibitSchema,
  IdParamSchema,
  RoomListSchema,
  RoomWithExhibitsSchema,
  SlugParamSchema,
  type Dialogues,
  type Exhibit,
  type Room,
  type RoomWithExhibits,
} from '@musee/shared';
import { MuseumRepository } from './museum.repository.js';
import { out, ZodPipe } from '../zod.js';

const ref = (name: string) => ({ schema: { $ref: `#/components/schemas/${name}` } });
const listOf = (name: string) => ({ schema: { type: 'array' as const, items: { $ref: `#/components/schemas/${name}` } } });

@ApiTags('rooms')
@Controller('rooms')
export class RoomsController {
  constructor(private readonly repo: MuseumRepository) {}

  @Get()
  @ApiOkResponse(listOf('Room'))
  list(): Room[] {
    return out(RoomListSchema, this.repo.findRooms());
  }

  @Get(':slug')
  @ApiOkResponse(ref('RoomWithExhibits'))
  get(@Param('slug', new ZodPipe(SlugParamSchema)) slug: string): RoomWithExhibits {
    const room = this.repo.findRoomBySlug(slug);
    if (!room) throw new NotFoundException(`Salle « ${slug} » introuvable`);
    return out(RoomWithExhibitsSchema, { ...room, exhibits: this.repo.findExhibits(room.id) });
  }
}

@ApiTags('exhibits')
@Controller('exhibits')
export class ExhibitsController {
  constructor(private readonly repo: MuseumRepository) {}

  @Get()
  @ApiQuery({ name: 'roomId', required: false })
  @ApiOkResponse(listOf('Exhibit'))
  list(@Query(new ZodPipe(ExhibitQuerySchema)) query: { roomId?: string }): Exhibit[] {
    return out(ExhibitListSchema, this.repo.findExhibits(query.roomId));
  }

  @Get(':id')
  @ApiOkResponse(ref('Exhibit'))
  get(@Param('id', new ZodPipe(IdParamSchema)) id: string): Exhibit {
    const exhibit = this.repo.findExhibit(id);
    if (!exhibit) throw new NotFoundException(`Œuvre « ${id} » introuvable`);
    return out(ExhibitSchema, exhibit);
  }
}

@ApiTags('dialogues')
@Controller('dialogues')
export class DialoguesController {
  constructor(private readonly repo: MuseumRepository) {}

  /** Dialogues de la mascotte (Tux), séquence selon le nombre de conversations, anecdotes par œuvre. */
  @Get()
  @ApiOkResponse(ref('Dialogues'))
  get(): Dialogues {
    return out(DialoguesSchema, this.repo.findDialogues());
  }
}
