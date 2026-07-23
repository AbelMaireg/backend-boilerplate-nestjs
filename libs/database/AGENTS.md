# `libs/database` — Usage Guide

Prisma 7 ORM access to Postgres, wrapped as an injectable Nest service. Import path:
`database/database`.

---

## Getting started

`DatabaseModule` is `@Global` — it's registered once (imported in `AppModule` and by
`AuthModule`), so you can inject `PrismaService` anywhere without importing the module:

```ts
import { PrismaService } from 'database/database';

@Injectable()
export class UserService {
  constructor(private readonly prisma: PrismaService) {}

  findById(id: string) {
    return this.prisma.user.findUnique({ where: { id } });
  }
}
```

`PrismaService` **extends `PrismaClient`**, so every model accessor and query method
(`this.prisma.user.findMany(...)`, `this.prisma.$transaction(...)`, `this.prisma.$queryRaw...`) is
available directly on the injected instance.

---

## Lifecycle

The service manages the connection through Nest's lifecycle hooks — you never call `$connect` /
`$disconnect` yourself:

- `onModuleInit` → `$connect()` opens the pool at startup.
- `onModuleDestroy` → `$disconnect()` closes it on shutdown.

Shutdown hooks fire only if `app.enableShutdownHooks()` is called in `main.ts` (it is), so the pool is
drained cleanly on SIGTERM.

The connection uses the `@prisma/adapter-pg` driver adapter, built from `database.url` (read via
`ConfigService`).

---

## Transactions

Use the inherited Prisma APIs:

```ts
// Sequential array — all-or-nothing
await this.prisma.$transaction([
  this.prisma.account.update({
    where: { id: from },
    data: { balance: { decrement: amount } },
  }),
  this.prisma.account.update({
    where: { id: to },
    data: { balance: { increment: amount } },
  }),
]);

// Interactive — logic between queries
await this.prisma.$transaction(async (tx) => {
  const acct = await tx.account.findUniqueOrThrow({ where: { id } });
  if (acct.balance < amount)
    throw new BadRequestException('insufficient funds');
  await tx.account.update({
    where: { id },
    data: { balance: { decrement: amount } },
  });
});
```

---

## Schema, client generation & migrations

The Prisma **schema** lives at the project root (`prisma/`), configured via `prisma.config.ts`. The
generated client is checked in under `src/generated/prisma` and imported by `prisma.service.ts` — so
after any schema change you must regenerate it.

Typical workflow (run from the repo root):

```bash
bunx prisma migrate dev --name <change>   # create + apply a migration in dev, regenerates client
bunx prisma generate                       # regenerate the client only
bunx prisma migrate deploy                 # apply pending migrations (CI / prod)
bunx prisma studio                         # browse data
```

After regenerating, the new models/fields are immediately typed on `PrismaService`. If you add a
model that another lib depends on (e.g. Better Auth's `user`/`session` tables), migrate before
running that feature.

---

## Configuration

Set via env (see `.env.example`); read through `libs/config` (`database` namespace).

| Env var        | Default      | Purpose                                                  |
| -------------- | ------------ | -------------------------------------------------------- |
| `DATABASE_URL` | _(required)_ | Postgres connection string used by the pg driver adapter |

Example: `postgresql://postgres:postgres@localhost:5432/boilerplate?schema=public`.

---

## Notes

- **One pool per process.** Because the module is `@Global` and `PrismaService` is a singleton, inject
  it — never `new PrismaClient()` in feature code, or you'll leak connections.
- For tests, override the `PrismaService` provider with a mock, or point `DATABASE_URL` at a
  disposable test database.
