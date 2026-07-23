# boilerplate

A NestJS starter artifact — not a project in its own right, but a base to
copy or scaffold new projects from.

## Module guides

Each library under `libs/` ships a task-oriented `AGENTS.md` usage guide — import path, common
recipes, and its env vars. The sections below summarize each module; the guides are the reference:

- [`libs/config/AGENTS.md`](libs/config/AGENTS.md) — typed, validated env configuration
- [`libs/logger/AGENTS.md`](libs/logger/AGENTS.md) — wide-event structured logging
- [`libs/common/AGENTS.md`](libs/common/AGENTS.md) — shared pagination / query DTOs
- [`libs/docs/AGENTS.md`](libs/docs/AGENTS.md) — OpenAPI + Scalar API reference
- [`libs/database/AGENTS.md`](libs/database/AGENTS.md) — Prisma 7 / Postgres access
- [`libs/auth/AGENTS.md`](libs/auth/AGENTS.md) — Better Auth session authentication
- [`libs/storage/AGENTS.md`](libs/storage/AGENTS.md) — file storage (local / S3) + upload API
- [`libs/cache/AGENTS.md`](libs/cache/AGENTS.md) — key/value cache with pluggable stores
- [`libs/rate-limit/AGENTS.md`](libs/rate-limit/AGENTS.md) — global API rate limiting on top of `libs/cache`

## Stack

- [NestJS](https://nestjs.com) + TypeScript
- [Bun](https://bun.sh) as package manager and runtime
- [pino](https://getpino.io) for structured, file-based logging (`libs/logger`)
- [class-validator](https://github.com/typestack/class-validator) + [class-transformer](https://github.com/typestack/class-transformer) for validated, typed env config (`libs/config`) and request DTOs (`libs/common`)
- [@nestjs/swagger](https://docs.nestjs.com/openapi/introduction) + [Scalar](https://github.com/scalar/scalar) for OpenAPI docs (`libs/docs`)
- [Vitest](https://vitest.dev) for unit and e2e tests
- [oxlint](https://oxc.rs) / [oxfmt](https://oxc.rs) for linting and formatting
- [commitlint](https://commitlint.js.org) + [husky](https://typicode.github.io/husky) enforcing conventional commits and pre-commit checks

## Usage

```bash
bun install
bun run start:dev
```

```bash
bun run lint
bun run format
bun run test
bun run test:e2e
```

### Docker (dev)

A one-command alternative to the bare-metal setup above: the app plus Postgres, Redis, and
an S3-compatible store (RustFS), wired together and pre-configured.

```bash
cd docker/dev
docker compose up --build   # first run: builds the app image, starts services, runs migrations
docker compose up           # subsequent runs
docker compose down         # stop (add -v to also wipe data volumes)
```

Then visit:

- App: http://localhost:3000 (docs at http://localhost:3000/docs)
- RustFS console: http://localhost:9001 (login `rustfsadmin` / `rustfsadmin`)

The `app` container waits for Postgres, runs `db:generate`, `db:migrate:deploy`, and
`storage:ensure-bucket`, then launches `bun run start:dev` with the whole repo bind-mounted —
edits on the host trigger the in-container watcher, and `node_modules`/the generated Prisma
client are a single copy shared between host and container. Env for the container lives in
[`docker/dev/app.env`](docker/dev/app.env) (service hostnames instead of `localhost`); see
[`docker/dev/README.md`](docker/dev/README.md) for the full service table, common tasks
(`db:migrate`, `db:studio`, `psql`, `redis-cli`, uid/gid mismatches), and details.

## Config (`libs/config`)

A shared `ConfigModule`/`ConfigService` that loads, validates, and types every env var up front at
bootstrap, instead of scattering `process.env` reads (and their defaults) across the codebase.
Env vars are grouped into scoped namespaces, one file per concern:

| File               | Namespace | Env vars                                    |
| ------------------ | --------- | -------------------------------------------- |
| `app.config.ts`     | `app`     | `NODE_ENV`, `PORT`                            |
| `logger.config.ts`  | `logger`  | `LOG_FILE_PATH`, `LOG_LEVEL`, `SERVICE_NAME`, `LOG_CONSOLE` |
| `docs.config.ts`    | `docs`    | `DOCS_TITLE`, `DOCS_DESCRIPTION`, `DOCS_VERSION`, `DOCS_OPENAPI_PATH`, `DOCS_PATH` |

Each namespace is a `class-validator`-decorated class (e.g. `AppConfig`) plus a `load*(env)`
function that reads `process.env` and applies defaults. `validate-config.ts` runs every
namespace's validation, aggregates *all* failing fields (not just the first) into one
`ConfigValidationError`, and freezes the merged result.

`ConfigModule.forRoot()` (imported once in `AppModule`, `@Global()` so `ConfigService` is
available everywhere) validates on startup and injects `LoggerService` to log failures before
re-throwing — this aborts `NestFactory.create(...)` so the app never boots with bad config.
Access values with a type-checked dot path:

```ts
this.configService.get('app.port'); // number
this.configService.get('logger.level'); // 'fatal' | 'error' | 'warn' | 'info' | 'debug' | 'trace'
```

Adding a new namespace (e.g. a future `database.config.ts`) means: a decorated class, a
`load*(env)` builder, one line each in `config.schema.ts`'s `AppConfigSchema` and
`validate-config.ts`'s aggregation — the same pattern `app`/`logger` already follow.

Copy `.env.example` to `.env` to override any of the values above.

## Logger (`libs/logger`)

A shared `LoggerModule`/`LoggerService` that emits one structured JSON "wide event" per HTTP
request (canonical log line) to a file, instead of scattering many ad hoc log lines. `LoggerService`
extends Nest's `ConsoleLogger`, so it doubles as both the app's framework-wide logger and the
object feature code injects to call `log`/`warn`/`debug`/`verbose`/`error`.

Configured once in `AppModule` via `LoggerModule.forRootAsync()`, reading directly from
`process.env` (deliberately independent of `libs/config`, so the logger can boot — and log
`libs/config`'s own validation errors — before config validation runs):

| Env var        | Default                                      | Purpose                                   |
| -------------- | --------------------------------------------- | ------------------------------------------ |
| `LOG_FILE_PATH` | `logs/app.log`                               | NDJSON output file (`pino/file` target)   |
| `LOG_LEVEL`     | `info`                                        | pino level                                 |
| `SERVICE_NAME`  | `boilerplate`                                 | Stamped on every log line as `service`     |
| `LOG_CONSOLE`   | `true` (`false` when `NODE_ENV=production`)   | Also pretty-print every event to stdout, via `pino-pretty` |

Copy `.env.example` to `.env` to override these.

A `LoggingInterceptor`, wired in automatically when the module is imported, tags every request
with a `request_id`, timing, and outcome (`success`/`error`) and emits exactly one line per
request. Feature code can enrich that line via `LoggerService.addContext(fields)` or mark it as
errored via the standard `error(message, stack?, context?)` override.

The file target is always on; `LOG_CONSOLE` adds a second, human-readable target for local
development so you're not stuck tailing the NDJSON file to see what's happening. Pino's
`transport({ targets: [...] })` array (see `libs/logger/src/pino-logger.provider.ts`) is the
extension point for adding further targets (e.g. Loki/Grafana) later without touching
`LoggerService` or `LoggingInterceptor`.

## Common (`libs/common`)

Shared, reusable base classes for list endpoints, so each module doesn't reinvent page/limit
parsing and response shaping — import from `common/common`:

- `PageOptionsDto` — request DTO with `page` (default `1`), `limit` (default `10`, max `100`),
  and `order` (`Order.ASC`/`Order.DESC`, default `ASC`), plus a computed `skip` getter for
  building ORM queries. Query-string values are coerced to numbers via `class-transformer`'s
  `@Type(() => Number)`; `CommonModule` registers the global `ValidationPipe({ transform: true })`
  that makes that coercion run.
- `QueryDto extends PageOptionsDto` — adds optional `search` (free-text) and `sortBy` (field
  name) string fields for list endpoints that also filter/sort. Resource-specific query DTOs
  can extend `QueryDto` to add their own filters on top.
- `PageMetaDto` — built from `{ pageOptionsDto, itemCount }`; derives `pageCount`,
  `hasPreviousPage`, and `hasNextPage`.
- `PageDto<T>` — generic response wrapper: `{ data: T[], meta: PageMetaDto }`.

### Error handling

`CommonModule` (imported by `AppModule`) registers a global `ValidationPipe` and a global
`AllExceptionsFilter`, so every failure — thrown by a controller, a guard, Prisma, or an
unhandled library — leaves the process in one shape:

```jsonc
{ "error": { "code": "RESOURCE_CONFLICT", "message": "…", "details": [], "requestId": "…" } }
```

`code` is the stable contract; clients should switch on it rather than on the status or the
message. `requestId` matches the `request_id` of this request's log line.

Feature code just throws. `AppException(code, message, status, details?)` is the base class for
deliberate domain failures; plain Nest exceptions (`NotFoundException`, …) work too and get a code
derived from their status. Controllers should not `try/catch`, and nothing should catch-log-rethrow
— the wide event already records the error once.

The translation table lives in one pure function, `mapError` (`libs/common/src/errors/map-error.ts`):

| Thrown | Response |
| --- | --- |
| `AppException` | its own `status` / `code` / `details` |
| Nest `HttpException` | its status, code derived from it (`404` → `NOT_FOUND`), message preserved |
| Validation failure | `400 VALIDATION_FAILED`, offending fields in `details` |
| Prisma `P2002` / `P2025` / `P2003` / `P2000` | `409` / `404` / `409` / `400`, Prisma `meta` withheld |
| `LockTimeoutException` (`libs/cache`) | `503 LOCK_TIMEOUT` |
| anything else | `500 INTERNAL_ERROR` with a generic message |

`LoggingInterceptor` calls the same `mapError`, which is why the `status_code` on the log line
always matches what the client received. The filter therefore does no logging of its own — except
for failures raised in a guard or middleware, which run before the interceptor and would otherwise
be logged nowhere.

`ConfigurationError` is the odd one out: it marks a wiring mistake (a missing driver config) and is
thrown during bootstrap so the process dies before serving traffic, rather than becoming a 500.

## Docs (`libs/docs`)

A `DocsModule` (imported in `AppModule`) that imports `ConfigModule` and resolves docs options
(title, description, version, paths) from `ConfigService` into a `DOCS_OPTIONS` provider.
`setupApiDocs(app)`, called once in `main.ts` before `app.listen(...)`, reads that provider off
the app container, generates an OpenAPI document via `@nestjs/swagger`, and serves it two ways:

- the raw JSON at `DOCS_OPENAPI_PATH` (default `/openapi.json`)
- a [Scalar](https://github.com/scalar/scalar) reference UI at `DOCS_PATH` (default `/docs`)

Env vars, read via `ConfigService`:

| Env var             | Default            | Purpose                          |
| -------------------- | ------------------ | --------------------------------- |
| `DOCS_TITLE`          | `API Docs`         | OpenAPI document title            |
| `DOCS_DESCRIPTION`    | *(empty)*          | OpenAPI document description      |
| `DOCS_VERSION`        | `1.0`               | OpenAPI document version          |
| `DOCS_OPENAPI_PATH`   | `/openapi.json`     | Where the raw OpenAPI JSON is served |
| `DOCS_PATH`           | `/docs`             | Where the Scalar UI is served     |

Copy `.env.example` to `.env` to override these. On startup it logs the resolved paths under the
`DocsModule` context.

## Database (`libs/database`)

A `@Global()` `DatabaseModule` (imported once in `AppModule`) providing a `PrismaService` —
[Prisma ORM 7](https://www.prisma.io/docs/guides/upgrade-prisma-orm/v7) against Postgres via the
`@prisma/adapter-pg` driver adapter (Prisma 7 requires a driver adapter — there's no direct-url
connection option anymore). Because the module is global, any provider can inject `PrismaService`
directly without importing `DatabaseModule` itself.

The schema's generator uses `provider = "prisma-client-js"` rather than the newer
`provider = "prisma-client"`: the latter ships its WASM query compiler as `.wasm-base64.mjs`
files that crash this repo's rspack builder on `bun run build`/`start:dev` (`should be a path:
()`, no useful backtrace). `prisma-client-js` emits an actual `.wasm` asset instead, which rspack
bundles without issue — it's still the same rust-free, driver-adapter-based client under the
hood in Prisma 7, just a different generator/bundling strategy for the query compiler.

```ts
constructor(private readonly prisma: PrismaService) {}

this.prisma.user.findMany();
```

Schema and migrations live at the repo root (Prisma's own convention), not inside the lib:

- `prisma/schema.prisma` — models (currently a simple `User` table)
- `prisma/migrations/` — committed SQL migrations, generated by `prisma migrate dev`
- `prisma.config.ts` — repo-root Prisma 7 config (schema/migrations paths, `DATABASE_URL`).
  Kept free of any `libs/config` imports on purpose: Prisma's config loader transpiles this
  file standalone, without `experimentalDecorators`/`emitDecoratorMetadata`, so importing a
  `class-validator`-decorated class here breaks that transform.

The generated client is written to `libs/database/src/generated/prisma` (gitignored, regenerated
via `prisma generate`).

| Env var        | Purpose                   |
| -------------- | --------------------------- |
| `DATABASE_URL` | Postgres connection string  |

Copy `.env.example` to `.env` to override it (defaults to a local Postgres at
`postgresql://postgres:postgres@localhost:5432/boilerplate`).

```bash
bun run db:migrate          # create + apply a migration in dev
bun run db:migrate:deploy   # apply committed migrations (CI/prod)
bun run db:generate         # regenerate the Prisma client
bun run db:studio           # browse data in Prisma Studio
```

## Cache (`libs/cache`)

A `@Global()` `CacheModule` (imported once in `AppModule` via `CacheModule.forRoot()`) providing a
`CacheService` for key/value caching with pluggable stores. It's built as two layers: low-level
**stores** (drivers) that only do raw reads/writes, and a **repository** wrapper that adds the
higher-level ergonomics (`remember`, `pull`, `has`, defaults, locks, tags) so every store gets
them for free. Because the module is global, any provider can inject `CacheService` directly.

Two stores ship in the box, selected by `CACHE_DRIVER`:

- **`memory`** — in-process `Map`, zero external dependencies, with optional size-based eviction.
  The default; ideal for dev and tests.
- **`redis`** — [ioredis](https://github.com/redis/ioredis)-backed, JSON-serialised values, for
  production and multi-instance deployments.

Both support **atomic locks** and **tags**. The `memory` store is always registered (so
`store('memory')` works even in production); the `redis` store is instantiated when it's the
selected default, or when another module needs it regardless of the default (e.g. `libs/rate-limit`
with `RATE_LIMIT_DRIVER=redis`) — otherwise no stray connection is opened.

```ts
constructor(private readonly cache: CacheService) {}

// core get/put with a TTL in seconds (Date or null/omitted = forever)
await this.cache.put('user:1', user, 60);
const user = await this.cache.get<User>('user:1');

// compute-and-store on miss
const stats = await this.cache.remember('stats', 300, () => this.compute());

// reach a specific store
await this.cache.store('redis').put('k', v, 60);

// atomic lock around a critical section (auto-released after the callback)
await this.cache.lock('report:generate', 30).get(() => this.generateReport());

// tag-scoped invalidation
await this.cache.tags(['users']).put('user:1', user, 60);
await this.cache.tags(['users']).flush(); // drops everything tagged 'users'
```

When `CACHE_LOG_HITS=true`, each hit/miss/write is recorded on the request's wide event via
`LoggerService` (`cache_hit`, `cache_key`, `cache_store`) rather than through a separate event bus.

| Env var                 | Default             | Purpose                                             |
| ----------------------- | ------------------- | --------------------------------------------------- |
| `CACHE_DRIVER`          | `memory`            | Default store: `memory` or `redis`                  |
| `CACHE_PREFIX`          | `boilerplate_cache` | Key prefix applied by every store                   |
| `CACHE_DEFAULT_TTL`     | *(none = forever)*  | Default TTL (seconds) for `put`/`add`/`remember`    |
| `CACHE_LOG_HITS`        | `false`             | Record hit/miss/write on the request wide event     |
| `CACHE_MEMORY_MAX_ITEMS`| `0`                 | Memory store entry cap (0 = unbounded)              |
| `CACHE_REDIS_URL`       | *(none)*            | Redis connection string (overrides host/port/db)    |
| `CACHE_REDIS_HOST`      | `localhost`         | Redis host (when no URL)                             |
| `CACHE_REDIS_PORT`      | `6379`              | Redis port (when no URL)                             |
| `CACHE_REDIS_PASSWORD`  | *(none)*            | Redis password                                      |
| `CACHE_REDIS_DB`        | `0`                 | Redis database index                                |

Copy `.env.example` to `.env` to override these. See `libs/cache/AGENTS.md` for the full
architecture, the store/lock/tag contracts, and a guide to adding a new store.

## Rate limiting (`libs/rate-limit`)

A `@Global()` `RateLimitModule` (imported once in `AppModule` via `RateLimitModule.forRoot()`) that
registers a `RateLimitGuard` as `APP_GUARD`, so every endpoint is rate-limited by default with no
per-route wiring. Rather than shipping its own memory/redis drivers, it counts requests through
`libs/cache`'s `CacheService` — `RATE_LIMIT_DRIVER` just picks which already-configured cache store
(`memory` or `redis`) backs the counters, under its own key prefix.

Each request consumes one point from a fixed window keyed by client IP. Every response carries
`X-RateLimit-Limit` / `X-RateLimit-Remaining` / `X-RateLimit-Reset`; once the window's budget is
exhausted, requests get a `429` (`RATE_LIMIT_EXCEEDED`) with a `Retry-After` header until it resets.

```ts
import { RateLimit, SkipRateLimit } from 'rate-limit/rate-limit';

@RateLimit({ points: 5, duration: 60 }) // override: 5 requests / 60s for this route
@Post('login')
login() { /* ... */ }

@SkipRateLimit() // exempt entirely
@Get('health')
health() { /* ... */ }
```

| Env var               | Default   | Purpose                                                  |
| ---------------------- | --------- | --------------------------------------------------------- |
| `RATE_LIMIT_DRIVER`    | `memory`  | Which `CacheService` store backs the counters: `memory` or `redis` |
| `RATE_LIMIT_PREFIX`    | `rl:`     | Key namespace within the shared cache                     |
| `RATE_LIMIT_POINTS`    | `100`     | Default requests allowed per window                       |
| `RATE_LIMIT_DURATION`  | `60`      | Default window length, in seconds                          |

When `RATE_LIMIT_DRIVER=redis`, it reuses the same Redis connection as `libs/cache`
(`CACHE_REDIS_*`) rather than opening a second one. Copy `.env.example` to `.env` to override these.

Keying is IP-only today, not per-authenticated-user — see `libs/rate-limit/AGENTS.md` for why (Nest
runs global guards before any per-route `AuthGuard`) and the trust-proxy caveat for `request.ip`
behind a reverse proxy.
