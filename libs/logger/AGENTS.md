# `libs/logger` — Usage Guide

Structured logging built around **wide events** (one rich, canonical log line per request) on top of
pino. Import path: `logger/logger`.

---

## The model: one event per request

Instead of scattering many log lines through a request, this logger emits **a single structured event
per HTTP request** — the "wide event" (a.k.a. canonical log line). A `LoggingInterceptor` (registered
globally) opens an `AsyncLocalStorage` context at the start of every request, everything you log or
attach during that request accumulates into it, and the interceptor emits **one** pino line in its
`finalize()` — with method, url, status_code, duration_ms, outcome, request_id, and your custom
fields.

So in request-handling code you rarely call `log()` to emit — you **enrich the current event** with
`addContext()`.

---

## Getting started

`LoggerModule` is `@Global`. Register it once in `AppModule`, and set it as the app logger in
`main.ts`:

```ts
// app.module.ts
@Module({ imports: [LoggerModule.forRoot() /* , ... */] })
export class AppModule {}
```

```ts
// main.ts
const app = await NestFactory.create(AppModule, { bufferLogs: true });
app.useLogger(app.get(LoggerService));
app.enableShutdownHooks();
```

`bufferLogs: true` holds Nest's bootstrap logs until `useLogger` is wired, so they flow through pino
too. Then inject `LoggerService` anywhere:

```ts
import { LoggerService } from 'logger/logger';

@Injectable()
export class CheckoutService {
  constructor(private readonly logger: LoggerService) {}
}
```

---

## Enriching the request event (the main API)

```ts
// Attach structured business/context fields to THIS request's wide event.
this.logger.addContext({ user_id: user.id, cart_size: items.length, plan: 'pro' });

// Correlation id for the current request (from the wide event).
const requestId = this.logger.getRequestId();
```

`addContext()` merges fields into the active event; call it as many times as you like — the keys land
on the single emitted line. Outside a request (bootstrap, cron, background job) there's no active
event, so it's a safe no-op.

Prefer many fields on one event over many log lines. Good wide-event fields: identifiers
(`user_id`, `order_id`), counts, flags, chosen branch, downstream latencies, feature flags.

---

## Standard logging methods

`LoggerService` extends Nest's `ConsoleLogger`, so the usual methods work and Nest uses them
internally:

```ts
this.logger.log('cache warmed', 'CacheService');
this.logger.warn('retrying upstream', 'PaymentService');
this.logger.debug(...); this.logger.verbose(...);
this.logger.error('charge failed', err.stack, 'PaymentService');
```

Behaviour depends on whether a request is active:

- **Inside a request** — these do **not** emit immediately. Each is buffered into the event's `logs[]`
  array (so it rides along on the one canonical line). An `error(...)` additionally flags the event
  `outcome: 'error'` and records the error message/stack.
- **Outside a request** — there's nothing to attach to, so it emits a pino line right away
  (`info`, or `error` for `error`).

`error` outcomes are also set automatically when a handler throws: the interceptor catches it,
records `status_code`, `outcome: 'error'`, and a normalized `error` object.

---

## What every event contains

Emitted by the interceptor per request:

| Field | Source |
| --- | --- |
| `request_id` | generated per request (UUID) |
| `method`, `url`, `user_agent` | request |
| `status_code` | response (or mapped from a thrown `HttpException`) |
| `outcome` | `success` \| `error` |
| `duration_ms` | wall time from request start |
| `timestamp` | ISO time |
| `error` | present on failures (normalized message/stack) |
| `logs` | array of any `log/warn/debug/error` calls made during the request |
| *your fields* | anything passed to `addContext()` |

Plus pino's base fields on every line: `pid`, `hostname`, `service`, `node_env`, and anything from
`environment`.

---

## Output & transports

`forRoot()` reads config and writes:

- **A file** at `logger.filePath` (NDJSON, one JSON object per line; directory auto-created).
- **stdout** (pretty, single-line, colorized) when `logger.console` is true — on by default outside
  production.

Both use in-process pino streams (not worker-thread transports) so bootstrap logs aren't dropped —
see the comment block in `pino-logger.provider.ts` for the reasoning.

---

## Configuration

Set via env (see `.env.example`); read through `libs/config` (`logger` namespace).

| Env var | Default | Purpose |
| --- | --- | --- |
| `LOG_FILE_PATH` | `logs/app.log` | NDJSON output file (dir auto-created) |
| `LOG_LEVEL` | `info` | pino level: `fatal`/`error`/`warn`/`info`/`debug`/`trace` |
| `SERVICE_NAME` | `boilerplate` | Stamped as `service` on every line |
| `LOG_CONSOLE` | `true` in dev, `false` in prod | Also pretty-print to stdout |

For wide events, only `info` and `error` are meaningfully distinct outcomes.

---

## Advanced

- `forRootAsync({ useFactory, inject, imports })` — supply options from a custom source, or pass
  `environment` (extra base fields like `commit_hash`, `region`, `instance_id` present on every line).
- The interceptor is registered as `APP_INTERCEPTOR`; you don't wire it per-controller.
