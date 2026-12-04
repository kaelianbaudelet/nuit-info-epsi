import 'reflect-metadata';
import { Module } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { z } from 'zod';
import {
  AuthResponseSchema,
  DialoguesSchema,
  ExhibitSchema,
  LeaderboardSchema,
  PlayerSchema,
  RoomSchema,
  RoomWithExhibitsSchema,
  ScoreResultSchema,
} from '@musee/shared';
import { DialoguesController, ExhibitsController, RoomsController } from './museum/museum.controllers.js';
import { DATA_DIR, MuseumRepository } from './museum/museum.repository.js';
import { resolve } from 'node:path';
import { AuthController, ScoresController } from './players/players.controllers.js';
import { PlayersService } from './players/players.service.js';

@Module({
  controllers: [RoomsController, ExhibitsController, DialoguesController, AuthController, ScoresController],
  providers: [MuseumRepository, PlayersService],
  exports: [MuseumRepository],
})
class AppModule {}

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  app.setGlobalPrefix('api');
  // Images des œuvres (domaine public ou licence libre), stockées avec les données (seed).
  app.useStaticAssets(resolve(DATA_DIR, 'images'), { prefix: '/api/images/', maxAge: '7d', immutable: false });
  const origins = (process.env.CORS_ORIGIN ?? 'http://localhost:5173,http://127.0.0.1:5173').split(',');
  app.enableCors({ origin: origins, credentials: true }); // credentials : cookie de session

  const config = new DocumentBuilder()
    .setTitle('Musée des réussites de l’Humanité')
    .setDescription('API des salles et des œuvres (2006 → 2046), comptes joueurs et scores')
    .setVersion('1.0')
    .addBearerAuth()
    .build();
  const document = SwaggerModule.createDocument(app, config);
  // Les schémas OpenAPI sont dérivés des schémas Zod partagés : aucune duplication.
  const toSchema = (s: z.ZodType) => z.toJSONSchema(s, { target: 'openapi-3.0', io: 'output' }) as object;
  document.components = {
    ...document.components,
    schemas: {
      ...document.components?.schemas,
      Room: toSchema(RoomSchema),
      Exhibit: toSchema(ExhibitSchema),
      RoomWithExhibits: toSchema(RoomWithExhibitsSchema),
      Dialogues: toSchema(DialoguesSchema),
      AuthResponse: toSchema(AuthResponseSchema),
      Player: toSchema(PlayerSchema),
      ScoreResult: toSchema(ScoreResultSchema),
      Leaderboard: toSchema(LeaderboardSchema),
    },
  };
  SwaggerModule.setup('api/docs', app, document);

  const port = Number(process.env.PORT ?? 3333);
  await app.listen(port, '0.0.0.0');
  console.log(`API prête sur http://localhost:${port}/api (Swagger : /api/docs)`);
}

void bootstrap();
