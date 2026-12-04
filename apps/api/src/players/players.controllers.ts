import { Body, Controller, Get, Headers, HttpCode, Post, Query, Res } from '@nestjs/common';
import type { Response } from 'express';
import { ApiBearerAuth, ApiOkResponse, ApiQuery, ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import {
  AuthResponseSchema,
  LeaderboardSchema,
  LoginSchema,
  PlayerSchema,
  RegisterSchema,
  ScoreResultSchema,
  ScoreSubmitSchema,
  type AuthResponse,
  type LeaderboardEntry,
  type Login,
  type Player,
  type Register,
  type ScoreResult,
  type ScoreSubmit,
} from '@musee/shared';
import { out, ZodPipe } from '../zod.js';
import { PlayersService, SESSION_COOKIE, SESSION_DAYS, type Session } from './players.service.js';

/** Cookie HttpOnly limité à /api ; `Secure` si COOKIE_SECURE=1 (site servi en HTTPS). */
const cookieOptions = () => ({
  httpOnly: true,
  sameSite: 'lax' as const,
  secure: process.env.COOKIE_SECURE === '1',
  path: '/api',
});

function openSession(res: Response, s: Session): AuthResponse {
  res.cookie(SESSION_COOKIE, s.token, { ...cookieOptions(), maxAge: SESSION_DAYS * 24 * 3600 * 1000 });
  return out(AuthResponseSchema, { player: s.player });
}

const ref = (name: string) => ({ schema: { $ref: `#/components/schemas/${name}` } });
const LimitSchema = z.coerce.number().int().min(1).max(100).default(10);

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(private readonly players: PlayersService) {}

  @Post('register')
  @ApiOkResponse(ref('AuthResponse'))
  register(@Body(new ZodPipe(RegisterSchema)) body: Register, @Res({ passthrough: true }) res: Response): AuthResponse {
    return openSession(res, this.players.register(body));
  }

  @Post('login')
  @HttpCode(200)
  @ApiOkResponse(ref('AuthResponse'))
  login(@Body(new ZodPipe(LoginSchema)) body: Login, @Res({ passthrough: true }) res: Response): AuthResponse {
    return openSession(res, this.players.login(body));
  }

  @Get('me')
  @ApiBearerAuth()
  @ApiOkResponse(ref('Player'))
  me(@Headers('cookie') cookie?: string, @Headers('authorization') auth?: string): Player {
    return out(PlayerSchema, this.players.player(this.players.authenticate(cookie, auth).id));
  }

  @Post('logout')
  @HttpCode(204)
  @ApiBearerAuth()
  logout(@Headers('cookie') cookie: string | undefined, @Headers('authorization') auth: string | undefined, @Res({ passthrough: true }) res: Response): void {
    res.clearCookie(SESSION_COOKIE, cookieOptions());
    try {
      this.players.logout(this.players.authenticate(cookie, auth).token);
    } catch {
      /* session déjà expirée : le cookie est effacé quand même */
    }
  }
}

@ApiTags('scores')
@Controller('scores')
export class ScoresController {
  constructor(private readonly players: PlayersService) {}

  @Post()
  @ApiBearerAuth()
  @ApiOkResponse(ref('ScoreResult'))
  submit(
    @Headers('cookie') cookie: string | undefined,
    @Headers('authorization') auth: string | undefined,
    @Body(new ZodPipe(ScoreSubmitSchema)) body: ScoreSubmit,
  ): ScoreResult {
    return out(ScoreResultSchema, this.players.submitScore(this.players.authenticate(cookie, auth).id, body));
  }

  @Get('leaderboard')
  @ApiQuery({ name: 'limit', required: false })
  @ApiOkResponse(ref('Leaderboard'))
  leaderboard(@Query('limit', new ZodPipe(LimitSchema)) limit: number): LeaderboardEntry[] {
    return out(LeaderboardSchema, this.players.leaderboard(limit));
  }
}
