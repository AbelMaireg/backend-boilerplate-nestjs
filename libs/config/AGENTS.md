# `libs/config` — Usage Guide

Typed, validated access to environment configuration. Import path: `config/config`.

---

## Getting started

`ConfigModule` is `@Global` — call `ConfigModule.forRoot()` **once** in `AppModule` and inject
`ConfigService` anywhere without re-importing:

```ts
import { ConfigModule } from 'config/config';

@Module({
  imports: [ConfigModule.forRoot() /* , ... */],
})
export class AppModule {}
```

```ts
import { ConfigService } from 'config/config';

@Injectable()
export class ReportService {
  constructor(private readonly config: ConfigService) {}
}
```

`forRoot()` reads `process.env` **once at startup**, validates it, and freezes the result. Invalid
config throws `ConfigValidationError` before the app boots — there is no partial/degraded start.

> `process.env` is populated from `.env` by `import 'dotenv/config'` at the top of `src/main.ts`.
> Config reads a snapshot at boot; mutating `process.env` afterwards has no effect.

---

## Reading values

`get()` takes a **dot path** into the config tree and returns a fully-typed value — the path is
autocompleted and the return type is inferred, so a typo or wrong-type usage fails at compile time:

```ts
this.config.get('app.port'); // number
this.config.get('app.nodeEnv'); // 'development' | 'production' | 'test'
this.config.get('logger.level'); // 'fatal' | ... | 'trace'
this.config.get('auth.trustedOrigins'); // string[]
this.config.get('storage.driver'); // 'local' | 's3'
this.config.get('cache.defaultTtl'); // number | undefined
```

Only leaf (primitive/array) paths are valid — `get('app')` is a type error; read `app.port`.

---

## Config namespaces

The tree (`AppConfigSchema`) has one namespace per concern. Each is loaded and validated
independently, so a bad var is reported with its namespace:

| Namespace  | Backing class    | Owned by                        |
| ---------- | ---------------- | ------------------------------- |
| `app`      | `AppConfig`      | app runtime (`nodeEnv`, `port`) |
| `logger`   | `LoggerConfig`   | `libs/logger`                   |
| `docs`     | `DocsConfig`     | `libs/docs`                     |
| `storage`  | `StorageConfig`  | `libs/storage`                  |
| `database` | `DatabaseConfig` | `libs/database`                 |
| `auth`     | `AuthConfig`     | `libs/auth`                     |
| `cache`    | `CacheConfig`    | `libs/cache`                    |

Feature modules don't read `process.env` directly — they inject `ConfigService` (or receive values
through their own `forRoot()`, which reads from `ConfigService`). See each module's own guide for its
env vars.

---

## Environment variables (`app` namespace)

Set via env (see `.env.example`). Other namespaces' vars live in their respective module guides.

| Env var    | Default       | Purpose                                 |
| ---------- | ------------- | --------------------------------------- |
| `NODE_ENV` | `development` | `development` \| `production` \| `test` |
| `PORT`     | `3000`        | HTTP listen port (0–65535)              |

---

## Validation

- Each `load*Config` reads env with defaults and coercion (`Number(...)`, comma-splitting, etc.).
- `class-validator` decorators on the config classes enforce types/ranges.
- `@ValidateIf` gates driver-specific fields — e.g. S3 credentials are only required when
  `STORAGE_DRIVER=s3`; redis host/port only when `CACHE_DRIVER=redis` and no `CACHE_REDIS_URL`.
- All namespaces are validated together; **every** failing field is collected into one
  `ConfigValidationError` whose message lists `- [namespace] field: constraints`.

```
Invalid configuration:
  - [auth] secret: secret must be longer than or equal to 32 characters
  - [app] port: port must not be greater than 65535
```

---

## Adding a new config value

1. Add the field (with a `class-validator` decorator) to the relevant `*.config.ts` class, and read
   it from env in that file's `load*Config`.
2. For a brand-new namespace: create `foo.config.ts` (class + `loadFooConfig`), add it to
   `AppConfigSchema`, and wire `loadFooConfig` + `validateSync` into `validate-config.ts`.
3. Export any new public type from `index.ts`.
4. Document the env var in `.env.example` and the owning module's guide.

Consumers then read it type-safely via `config.get('foo.bar')` — no other wiring needed.
