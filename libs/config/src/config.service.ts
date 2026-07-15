import { Inject, Injectable } from '@nestjs/common';
import { CONFIG } from './config.tokens.js';
import type { AppConfigSchema } from './config.schema.js';

type Primitive = string | number | boolean | undefined | null;

type Path<T> = T extends Primitive
  ? never
  : {
      [K in keyof T & string]: T[K] extends Primitive
        ? K
        : K | `${K}.${Path<T[K]>}`;
    }[keyof T & string];

type PathValue<T, P extends string> = P extends `${infer K}.${infer Rest}`
  ? K extends keyof T
    ? PathValue<T[K], Rest>
    : never
  : P extends keyof T
    ? T[P]
    : never;

@Injectable()
export class ConfigService {
  constructor(@Inject(CONFIG) private readonly config: AppConfigSchema) {}

  get<P extends Path<AppConfigSchema>>(path: P): PathValue<AppConfigSchema, P> {
    return path
      .split('.')
      .reduce<unknown>(
        (value, key) => (value as Record<string, unknown>)[key],
        this.config,
      ) as PathValue<AppConfigSchema, P>;
  }
}
