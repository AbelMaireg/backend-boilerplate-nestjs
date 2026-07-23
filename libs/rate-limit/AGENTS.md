# `libs/rate-limit` — Usage Guide

Fixed-window request rate limiting, applied globally to every endpoint. Built on top of `libs/cache`
(`CacheService`) rather than its own drivers — the `memory`/`redis` store is whichever one
`RATE_LIMIT_DRIVER` selects from the already-configured cache. Import path: `rate-limit/rate-limit`.

---

## How it works

`RateLimitGuard` is registered as `APP_GUARD`, so it runs on every request before any per-route
guard. Each request consumes 1 point from a fixed window keyed by client IP
(`ip:<request.ip>`). When the window's point budget is exhausted, the guard throws a `429` with code
`RATE_LIMIT_EXCEEDED` until the window resets.

Every response carries:

| Header                  | Meaning                                          |
| ----------------------- | ------------------------------------------------ |
| `X-RateLimit-Limit`     | Points allowed in the current window             |
| `X-RateLimit-Remaining` | Points left (0 once exceeded)                    |
| `X-RateLimit-Reset`     | Seconds until the window resets                  |
| `Retry-After`           | Same as `X-RateLimit-Reset`, only set on a `429` |

The error body follows the standard shape from `common/common`:

```jsonc
{
  "error": {
    "code": "RATE_LIMIT_EXCEEDED",
    "message": "...",
    "details": { "retryAfter": 42 },
    "requestId": "...",
  },
}
```

---

## Overriding per route

```ts
import { RateLimit, SkipRateLimit } from 'rate-limit/rate-limit';

@RateLimit({ points: 5, duration: 60 }) // 5 requests / 60s for this route
@Post('login')
login() { /* ... */ }

@SkipRateLimit() // exempt entirely (health checks, webhooks, etc.)
@Get('health')
health() { /* ... */ }
```

Both decorators work on a controller class (applies to every route in it) or a single handler.

---

## Manual use

Inject `RateLimiterService` directly when a route needs to reset a limiter early (e.g. clearing a
login-attempt counter after a successful login):

```ts
import { RateLimiterService } from 'rate-limit/rate-limit';

@Injectable()
export class AuthService {
  constructor(private readonly rateLimiter: RateLimiterService) {}

  async onLoginSuccess(ip: string) {
    await this.rateLimiter.reset(`ip:${ip}`);
  }
}
```

`consume(key, points?, duration?)` and `reset(key)` are the only two methods; `points`/`duration`
default to the module's configured values when omitted.

---

## Configuration

| Env var               | Default  | Purpose                                                                      |
| --------------------- | -------- | ---------------------------------------------------------------------------- |
| `RATE_LIMIT_DRIVER`   | `memory` | Which `CacheService` store backs the counters: `memory` or `redis`           |
| `RATE_LIMIT_PREFIX`   | `rl:`    | Key namespace within the shared cache (avoids colliding with app cache keys) |
| `RATE_LIMIT_POINTS`   | `100`    | Default requests allowed per window                                          |
| `RATE_LIMIT_DURATION` | `60`     | Default window length, in seconds                                            |

When `RATE_LIMIT_DRIVER=redis`, it uses the **same Redis connection** as `libs/cache`
(`CACHE_REDIS_*`) — just a different key prefix — even if `CACHE_DRIVER` itself is `memory`.
`CacheModule` provisions the `redis` store whenever either driver needs it.

---

## Known limitations

- **Keyed by IP only, not by authenticated user.** Nest runs all global guards (this one) before any
  per-route `@UseGuards()` guard, so `RateLimitGuard` can never see `request.user` set by `AuthGuard`
  (applied only on specific routes, e.g. `GET /me`) — even on those routes. Keying by user id would
  silently degrade to "always IP" today. If per-user limiting is needed later, session resolution
  would need to move somewhere that runs before global guards (e.g. middleware), or `AuthGuard`
  would need to become global too.
- **`request.ip` requires a trusted proxy setup to be accurate.** Behind a reverse proxy/load
  balancer, Express needs `app.set('trust proxy', ...)` (in `src/main.ts`) for `request.ip` to
  reflect the real client rather than the proxy. Not configured today — add it before relying on
  this in a proxied deployment.
