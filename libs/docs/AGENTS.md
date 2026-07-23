# `libs/docs` — Usage Guide

OpenAPI generation + a [Scalar](https://scalar.com) API reference UI, configured from
`libs/config`. Import path: `docs/docs`.

---

## Getting started

Two pieces, both required:

**1. Import `DocsModule`** in `AppModule` (it provides the resolved options):

```ts
import { DocsModule } from 'docs/docs';

@Module({ imports: [DocsModule /* , ... */] })
export class AppModule {}
```

`DocsModule` is a plain module (no `forRoot()`) — it reads the `docs` config namespace via
`ConfigService` and exposes a `DOCS_OPTIONS` provider.

**2. Call `setupApiDocs(app)`** in `main.ts`, after the app is created:

```ts
import { setupApiDocs } from 'docs/docs';

const app = await NestFactory.create(AppModule);
// ...
setupApiDocs(app);
await app.listen(port);
```

`setupApiDocs` reads `DOCS_OPTIONS` from the container, builds the OpenAPI document from your Nest
metadata, serves the JSON, and mounts the Scalar UI.

---

## What you get

With defaults:

- **`GET /openapi.json`** — the generated OpenAPI document (JSON).
- **`GET /docs`** — the Scalar interactive API reference, reading that JSON.

Both paths are configurable (see below). Swagger's own UI is disabled (`ui: false`) — Scalar is the
front end.

---

## Documenting your endpoints

The document is generated from standard `@nestjs/swagger` decorators — this module doesn't change how
you annotate. Decorate controllers/DTOs as usual and they appear automatically:

```ts
@ApiTags('storage')
@Controller('storage/files')
export class StorageController {
  @Post()
  @ApiOperation({ summary: 'Upload a file' })
  @ApiOkResponse({ type: StoredFileResponse })
  upload() {
    /* ... */
  }
}
```

```ts
export class StoredFileResponse {
  @ApiProperty({ description: 'Storage key the file was saved under.' })
  key!: string;
}
```

See `libs/storage`'s controller and `libs/common`'s DTOs for worked examples (tags, bodies, params,
query, response types, `@ApiProperty`).

---

## Configuration

Set via env (see `.env.example`); read through `libs/config` (`docs` namespace).

| Env var             | Default         | Purpose                            |
| ------------------- | --------------- | ---------------------------------- |
| `DOCS_TITLE`        | `API Docs`      | Document title                     |
| `DOCS_DESCRIPTION`  | _(empty)_       | Document description               |
| `DOCS_VERSION`      | `1.0`           | Document version                   |
| `DOCS_OPENAPI_PATH` | `/openapi.json` | Path the OpenAPI JSON is served at |
| `DOCS_PATH`         | `/docs`         | Path the Scalar UI is mounted at   |

---

## Notes

- Docs are **not** access-controlled here. If you don't want them public in production, guard the
  paths at the edge or gate the `setupApiDocs(app)` call by `NODE_ENV`.
- To customize the document (auth schemes, servers, tags), extend the `DocumentBuilder` chain in
  `setup-api-docs.ts`.
