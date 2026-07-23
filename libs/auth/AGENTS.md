# `libs/auth` — Usage Guide

Session authentication backed by [Better Auth](https://better-auth.com), wired to Prisma and
`libs/config`. Import path: `auth/auth`.

---

## Getting started

Register the module **once** in `AppModule`:

```ts
import { AuthModule } from 'auth/auth';

@Module({
  imports: [AuthModule.forRoot() /* , ... */],
})
export class AppModule {}
```

`forRoot()` pulls `auth.secret`, `auth.baseUrl`, and `auth.trustedOrigins` from `ConfigService`, then
builds a Better Auth instance on top of `PrismaService` (Postgres adapter) with email + password
sign-in enabled. `AuthModule` already imports `DatabaseModule`, so the schema tables Better Auth
needs (`user`, `session`, `account`, …) must exist in your Prisma schema and be migrated.

The module exports two things: the `AUTH_INSTANCE` provider (the Better Auth object) and the
`AuthGuard`.

---

## Mounting the HTTP handler

Better Auth owns its own routes (sign-up, sign-in, sign-out, session, …). Mount its Node handler in
`src/main.ts` **before** any body parser — it needs the raw request body:

```ts
const auth = app.get<AuthInstance>(AUTH_INSTANCE);
const httpAdapter = app.getHttpAdapter().getInstance();

// Must be mounted BEFORE express.json()/urlencoded()
httpAdapter.all('/api/auth/*splat', toNodeHandler(auth));

httpAdapter.use(express.json());
httpAdapter.use(express.urlencoded({ extended: true }));
```

This is why the app is created with `bodyParser: false` and re-enables parsing manually for every
other route. All auth endpoints then live under `/api/auth/*`.

---

## Protecting routes

Apply `AuthGuard` to any controller or handler. It reads the session from the request headers via
Better Auth; on success it attaches `request.user` and `request.session`, otherwise it throws
`401 Unauthorized`:

```ts
import { AuthGuard, CurrentUser } from 'auth/auth';

@Controller()
export class AppController {
  @Get('me')
  @UseGuards(AuthGuard)
  getMe(@CurrentUser() user: unknown) {
    return user; // request.user, populated by the guard
  }
}
```

- `@UseGuards(AuthGuard)` — per-handler or per-controller.
- `@CurrentUser()` — param decorator returning `request.user` (undefined if the route isn't guarded).
- `request.user` / `request.session` are typed globally via `express.d.ts` (module augmentation), so
  they're available on any `express` `Request` without extra imports.

To require auth app-wide, register `AuthGuard` as an `APP_GUARD` instead of per-route.

---

## Using the Better Auth instance directly

For server-side calls (e.g. issuing a session in a seed script, admin actions), inject the instance
by token:

```ts
import { Inject } from '@nestjs/common';
import { AUTH_INSTANCE, type AuthInstance } from 'auth/auth';

@Injectable()
export class AccountService {
  constructor(@Inject(AUTH_INSTANCE) private readonly auth: AuthInstance) {}

  getSession(headers: Headers) {
    return this.auth.api.getSession({ headers });
  }
}
```

`AuthInstance` is the typed `ReturnType` of Better Auth's `betterAuth(...)` — its `.api.*` methods
mirror the HTTP routes.

---

## Configuration

Set via env (see `.env.example`); the module reads them through `libs/config` (`auth` namespace).

| Env var                       | Default                 | Purpose                                                            |
| ----------------------------- | ----------------------- | ------------------------------------------------------------------ |
| `BETTER_AUTH_SECRET`          | _(required)_            | Signing secret — **must be ≥ 32 chars** or config validation fails |
| `BETTER_AUTH_URL`             | `http://localhost:3000` | Public base URL Better Auth builds links/cookies against           |
| `BETTER_AUTH_TRUSTED_ORIGINS` | `http://localhost:3000` | Comma-separated allowed origins (CSRF / CORS)                      |

`BETTER_AUTH_TRUSTED_ORIGINS` is split on commas and trimmed, so
`http://localhost:3000, https://app.example.com` becomes two origins.

---

## Advanced: custom wiring

`forRoot()` is the common path. Use `forRootAsync()` to supply options from a different source (or to
add imports), following the standard Nest async pattern:

```ts
AuthModule.forRootAsync({
  imports: [ConfigModule],
  useFactory: (config: ConfigService) => ({
    secret: config.get('auth.secret'),
    baseUrl: config.get('auth.baseUrl'),
    trustedOrigins: config.get('auth.trustedOrigins'),
  }),
  inject: [ConfigService],
});
```

To change enabled auth methods, providers, or adapters, edit `createAuthInstance` in
`auth-instance.factory.ts` — that factory is the single place the Better Auth instance is configured.
