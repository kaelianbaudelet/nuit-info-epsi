import { BadRequestException, PipeTransform } from '@nestjs/common';
import type { ZodType } from 'zod';

/** Valide une entrée (param, query, body) avec un schéma Zod partagé. */
export class ZodPipe<T> implements PipeTransform<unknown, T> {
  constructor(private readonly schema: ZodType<T>) {}

  transform(value: unknown): T {
    const result = this.schema.safeParse(value);
    if (!result.success) throw new BadRequestException(result.error.issues);
    return result.data;
  }
}

/** Valide une sortie : une réponse non conforme est une erreur serveur, jamais envoyée telle quelle. */
export function out<T>(schema: ZodType<T>, value: unknown): T {
  return schema.parse(value);
}
