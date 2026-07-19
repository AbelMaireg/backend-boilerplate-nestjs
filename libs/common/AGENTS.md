# `libs/common` — Usage Guide

Shared building blocks used across feature modules — currently pagination + query DTOs and a
placeholder `CommonService`. Import path: `common/common`.

---

## Getting started

Import the DTOs directly wherever you need them — no module import required for the DTOs (they're
plain classes):

```ts
import { PageOptionsDto, PageMetaDto, PageDto, QueryDto, Order } from 'common/common';
```

`CommonModule` exists and exports `CommonService`, but the service is currently an empty shell —
import the module only once it holds shared providers you need.

---

## Pagination DTOs

Three classes work together to give every list endpoint a consistent request/response shape.

### `PageOptionsDto` — request query params

Bind it as a `@Query()` on list endpoints. It validates and coerces the incoming query string:

```ts
@Get()
list(@Query() options: PageOptionsDto) { /* ... */ }
```

| Field | Type | Default | Rules |
| --- | --- | --- | --- |
| `page` | number | `1` | integer ≥ 1 |
| `limit` | number | `10` | integer, 1–100 |
| `order` | `Order` (`ASC`/`DESC`) | `ASC` | enum |
| `skip` | number (getter) | — | `(page - 1) * limit`, for DB offset |

Requires the global `ValidationPipe` with `transform: true` (so `@Type(() => Number)` coercion and
defaults apply). Use `skip` + `limit` directly in your query:

```ts
const rows = await this.prisma.user.findMany({
  skip: options.skip,
  take: options.limit,
  orderBy: { createdAt: options.order.toLowerCase() as 'asc' | 'desc' },
});
```

### `QueryDto` — options + free-text search/sort

Extends `PageOptionsDto` with two optional string fields, for search endpoints:

| Field | Purpose |
| --- | --- |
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
const data = await this.prisma.user.findMany({ skip: options.skip, take: options.limit });

const meta = new PageMetaDto({ pageOptionsDto: options, itemCount });
return new PageDto(data, meta);
```

`PageMetaDto` computes `pageCount`, `hasPreviousPage`, and `hasNextPage` for you. `PageDto<T>` is the
`{ data, meta }` envelope. Both are annotated with `@ApiProperty`, so they render correctly in the
OpenAPI docs (`libs/docs`).

**Response shape:**

```jsonc
{
  "data": [ /* T[] */ ],
  "meta": {
    "page": 1, "limit": 10, "itemCount": 42, "pageCount": 5,
    "hasPreviousPage": false, "hasNextPage": true
  }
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
