# boilerplate

A NestJS starter artifact — not a project in its own right, but a base to
copy or scaffold new projects from.

## Stack

- [NestJS](https://nestjs.com) + TypeScript
- [Bun](https://bun.sh) as package manager and runtime
- [pino](https://getpino.io) for structured, file-based logging (`libs/logger`)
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

## Logger (`libs/logger`)

A shared `LoggerModule`/`LoggerService` that emits one structured JSON "wide event" per HTTP
request (canonical log line) to a file, instead of scattering many ad hoc log lines. `LoggerService`
extends Nest's `ConsoleLogger`, so it doubles as both the app's framework-wide logger and the
object feature code injects to call `log`/`warn`/`debug`/`verbose`/`error`.

Configured once in `AppModule` via `LoggerModule.forRootAsync()`, reading from `@nestjs/config`:

| Env var        | Default            | Purpose                                   |
| -------------- | ------------------ | ------------------------------------------ |
| `LOG_FILE_PATH` | `logs/app.log`     | NDJSON output file (`pino/file` target)   |
| `LOG_LEVEL`     | `info`             | pino level                                 |
| `SERVICE_NAME`  | `boilerplate`      | Stamped on every log line as `service`     |

Copy `.env.example` to `.env` to override these.

A `LoggingInterceptor`, wired in automatically when the module is imported, tags every request
with a `request_id`, timing, and outcome (`success`/`error`) and emits exactly one line per
request. Feature code can enrich that line via `LoggerService.addContext(fields)` or mark it as
errored via the standard `error(message, stack?, context?)` override.

File-based output is deliberately the only transport today; pino's `transport({ targets: [...] })`
array (see `libs/logger/src/pino-logger.provider.ts`) is the intended extension point for adding a
Loki/Grafana target later without touching `LoggerService` or `LoggingInterceptor`.
