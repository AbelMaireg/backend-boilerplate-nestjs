# `libs/common` — Usage Guide

Shared building blocks used across feature modules — the error-handling kernel, pagination + query
DTOs, and a placeholder `CommonService`. Import path: `common/common`.

---

## Getting started

`CommonModule` is imported once, by `AppModule`. It registers two global providers:

- `APP_FILTER` → `AllExceptionsFilter` — the single error response shape.
- `APP_PIPE` → `ValidationPipe({ transform: true, whitelist: true })` — required by the pagination
  DTOs, and wired to `validationExceptionFactory` so validation failures use the same envelope.

Everything else here is plain classes and functions — import them directly, no module import
needed:

```ts
import {
  AppException,
  PageOptionsDto,
  PageMetaDto,
  PageDto,
  QueryDto,
  Order,
} from 'common/common';
```

---

## Error handling

### Throwing

Throw; never `try/catch` in a controller, and never catch-log-rethrow (the wide event already
records the error exactly once — a second log line is noise, not redundancy).

```ts
// Deliberate domain failure: give it a stable code clients can branch on.
throw new AppException(
  'ORDER_ALREADY_PAID',
  'This order has already been paid.',
  HttpStatus.CONFLICT,
);

// With a machine-readable payload:
throw new AppException(
  'INSUFFICIENT_FUNDS',
  'Balance too low.',
  HttpStatus.PAYMENT_REQUIRED,
  { required: 500, available: 120 },
);

// Plain Nest exceptions are fine for trivial cases - the code is derived from the status.
throw new NotFoundException('no file for this key');
```

Subclass `AppException` when a failure is raised from more than one place:

```ts
export class OrderNotFoundException extends AppException {
  constructor(orderId: string) {
    super(
      'ORDER_NOT_FOUND',
      `Order ${orderId} does not exist.`,
      HttpStatus.NOT_FOUND,
    );
  }
}
```

Do **not** catch Prisma errors to translate them — `mapError` already maps `P2002` → 409,
`P2025` → 404, `P2003` → 409, `P2000` → 400. Catch only to add context or to genuinely recover.

For a wiring mistake found at startup (missing driver config, unknown default store), throw
`ConfigurationError`. It is not an `HttpException`: no client is waiting, and the right outcome is
a crash before the app accepts traffic.

### The response

Every failure leaves as:

```jsonc
{
  "error": {
    "code": "ORDER_ALREADY_PAID", // stable; the thing clients switch on
    "message": "This order has already been paid.",
    "details": { "orderId": "abc" }, // omitted when absent
    "requestId": "0d1c…", // == request_id on this request's log line
  },
}
```

Document it on controllers with the `ErrorResponse` DTO so it appears in the OpenAPI output:

```ts
@ApiNotFoundResponse({ type: ErrorResponse })
```

Unrecognised errors get `500 INTERNAL_ERROR` and a generic message — a driver's `message` is an
internal detail and must not reach a client. An explicitly thrown `HttpException` keeps its wording
even at 5xx, since a developer chose it deliberately.

### Why `mapError` is a standalone pure function

`LoggingInterceptor` (in `libs/logger`) and `AllExceptionsFilter` both need the status of a failed
request, and they run at different points: the interceptor's `finalize` has already emitted the
wide event by the time Nest hands the rejection to the filter. So the filter cannot annotate the
log, and the interceptor cannot read the filter's decision. Both calling the same pure function is
what keeps the logged `status_code` and the status on the wire from drifting apart.

That is also why `libs/logger` imports `common/common/errors/map-error.js` by deep path rather than
through the barrel — the barrel would pull in `CommonModule` → `AllExceptionsFilter` →
`logger/logger` and close a module cycle.

The filter deliberately logs nothing, with one exception: a failure with no active context store
never reached the interceptor (guards and middleware run before it), so the filter emits that wide
event itself.

### Adding a new mapping

Extend `mapError` in `src/errors/map-error.ts`, not the filter. Errors from other libs are matched
structurally (Prisma) or by `name` (`LockTimeoutException`) so `libs/common` stays free of
dependencies on the libs it maps for.

---

## Pagination DTOs

Three classes work together to give every list endpoint a consistent request/response shape.

### `PageOptionsDto` — request query params

Bind it as a `@Query()` on list endpoints. It validates and coerces the incoming query string:

```ts
@Get()
list(@Query() options: PageOptionsDto) { /* ... */ }
```

| Field   | Type                   | Default | Rules                               |
| ------- | ---------------------- | ------- | ----------------------------------- |
| `page`  | number                 | `1`     | integer ≥ 1                         |
| `limit` | number                 | `10`    | integer, 1–100                      |
| `order` | `Order` (`ASC`/`DESC`) | `ASC`   | enum                                |
| `skip`  | number (getter)        | —       | `(page - 1) * limit`, for DB offset |

Depends on the global `ValidationPipe` with `transform: true` (so `@Type(() => Number)` coercion
and defaults apply) — `CommonModule` registers it. Use `skip` + `limit` directly in your query:

```ts
const rows = await this.prisma.user.findMany({
  skip: options.skip,
  take: options.limit,
  orderBy: { createdAt: options.order.toLowerCase() as 'asc' | 'desc' },
});
```

### `QueryDto` — options + free-text search/sort

Extends `PageOptionsDto` with two optional string fields, for search endpoints:

| Field    | Purpose               |
| -------- | --------------------- |
| `search` | free-text search term |
| `sortBy` | field name to sort by |

```ts
@Get()
search(@Query() query: QueryDto) { /* query.search, query.sortBy, query.page, ... */ }
```

### `PageMetaDto` + `PageDto<T>` — the response envelope

Build the metadata from the request options and the total count, then wrap your rows:

```ts
const itemCount = await this.prisma.user.count();
const data = await this.prisma.user.findMany({
  skip: options.skip,
  take: options.limit,
});

const meta = new PageMetaDto({ pageOptionsDto: options, itemCount });
return new PageDto(data, meta);
```

`PageMetaDto` computes `pageCount`, `hasPreviousPage`, and `hasNextPage` for you. `PageDto<T>` is the
`{ data, meta }` envelope. Both are annotated with `@ApiProperty`, so they render correctly in the
OpenAPI docs (`libs/docs`).

**Response shape:**

```jsonc
{
  "data": [/* T[] */],
  "meta": {
    "page": 1,
    "limit": 10,
    "itemCount": 42,
    "pageCount": 5,
    "hasPreviousPage": false,
    "hasNextPage": true,
  },
}
```

---

## End-to-end recipe

```ts
@ApiOkResponse({ type: PageDto })
@Get()
async list(@Query() options: PageOptionsDto): Promise<PageDto<User>> {
  const [data, itemCount] = await Promise.all([
    this.prisma.user.findMany({ skip: options.skip, take: options.limit }),
    this.prisma.user.count(),
  ]);
  return new PageDto(data, new PageMetaDto({ pageOptionsDto: options, itemCount }));
}
```

---

## Adding shared code

`libs/common` is the home for cross-cutting DTOs, decorators, pipes, filters, and helpers reused by
multiple feature modules. When you add one:

1. Put it under `src/` (mirror the `dto/` grouping where it fits).
2. Re-export it from `index.ts` so it's reachable via `common/common`.
3. If it's a provider that should be injectable, register/export it from `CommonModule`.
