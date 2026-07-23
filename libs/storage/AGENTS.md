# `libs/storage` — Usage Guide

File storage with a pluggable driver (`local` filesystem or `s3`), a ready-made upload/download REST
controller, and signed shareable links. Import path: `storage/storage`.

---

## Getting started

Register the module once in `AppModule`:

```ts
import { StorageModule } from 'storage/storage';

@Module({ imports: [StorageModule.forRoot() /* , ... */] })
export class AppModule {}
```

`forRoot()` reads the `storage` config namespace, picks the driver, and configures multer (max file
size + allowed MIME-type filter) for uploads. It exports `StorageService` and mounts
`StorageController` at `storage/files`.

Inject `StorageService` wherever you handle files:

```ts
import { StorageService } from 'storage/storage';

@Injectable()
export class AvatarService {
  constructor(private readonly storage: StorageService) {}
}
```

---

## The REST API (built in)

Registering the module exposes these routes (also documented via Swagger under the `storage` tag):

| Method & path                             | Purpose                                                                                                                                         |
| ----------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| `POST /storage/files`                     | Upload one file (`multipart/form-data`, field `file`). Returns the stored file (`key`, `originalName`, `mimeType`, `size`).                     |
| `GET /storage/files/:key`                 | Stream the file back.                                                                                                                           |
| `GET /storage/files/:key/link?expiresIn=` | Get a shareable URL. Omit `expiresIn` for the configured default lifetime; pass seconds for a custom one.                                       |
| `GET /storage/files/:key/access?token=`   | Public endpoint that serves a **local-driver** signed link (verifies the token, then streams). Unused for S3, whose links point straight at S3. |

Upload validation (size + MIME type) is enforced by multer from config; violations return `400`. A
missing file also returns `400`.

**Keys**: the upload discards the original filename for storage and generates a `cuid2` key (plus the
original extension) — that `key` is what you persist and use for later download/link calls.

---

## Using `StorageService` from code

```ts
// Store bytes you already have (e.g. a generated report, an imported file)
const stored = await this.storage.upload({
  buffer,
  originalName: 'report.pdf',
  mimeType: 'application/pdf',
  size: buffer.length,
}); // -> { key, originalName, mimeType, size }

// Read it back (streams + metadata)
const { stream, mimeType, size } = await this.storage.download(stored.key);

// Links
const url = await this.storage.getLink(stored.key); // default lifetime
const temp = await this.storage.getExpiringLink(stored.key, 3600); // valid 1 hour
```

`StorageService` is a thin, driver-agnostic facade — the same calls work whether the backend is
`local` or `s3`. `verifyLocalAccessToken(key, token)` is local-only (the controller uses it for the
`/access` route) and throws for the S3 driver.

---

## Drivers

Selected by `STORAGE_DRIVER`. Both implement the same `StorageDriver` interface (`upload`,
`download`, `getUrl`, `getSignedUrl`), so feature code doesn't care which is active.

- **`local`** — writes files (plus a `.meta.json` sidecar) under `STORAGE_LOCAL_ROOT`. Links are
  self-contained: an HMAC-signed, expiring token (`STORAGE_LOCAL_SIGNING_SECRET`) pointing at the
  `/access` route, which verifies the signature + expiry and streams the file. Good for dev / single
  host.
- **`s3`** — stores objects in a bucket; links are presigned S3 URLs. Use for production / multi-host.

---

## Configuration

Set via env (see `.env.example`); read through `libs/config` (`storage` namespace).

| Env var                           | Default                 | Purpose                                           |
| --------------------------------- | ----------------------- | ------------------------------------------------- |
| `STORAGE_DRIVER`                  | `local`                 | `local` or `s3`                                   |
| `STORAGE_BASE_URL`                | `http://localhost:3000` | Base URL used to build local links                |
| `STORAGE_MAX_FILE_SIZE`           | `10485760` (10 MiB)     | Upload size limit (bytes) enforced by multer      |
| `STORAGE_ALLOWED_MIME_TYPES`      | _(any)_                 | Comma-separated MIME allowlist; empty = allow all |
| `STORAGE_DEFAULT_LINK_EXPIRES_IN` | `604800` (7 days)       | Default link lifetime (seconds)                   |

**Local driver** (`STORAGE_DRIVER=local`):

| Env var                        | Default                | Purpose                             |
| ------------------------------ | ---------------------- | ----------------------------------- |
| `STORAGE_LOCAL_ROOT`           | `storage/uploads`      | Directory files are written to      |
| `STORAGE_LOCAL_SIGNING_SECRET` | _(required for local)_ | HMAC secret for signed access links |

**S3 driver** (`STORAGE_DRIVER=s3`):

| Env var                                                     | Default             | Purpose                                               |
| ----------------------------------------------------------- | ------------------- | ----------------------------------------------------- |
| `STORAGE_S3_BUCKET` / `STORAGE_S3_REGION`                   | _(required for s3)_ | Target bucket + region                                |
| `STORAGE_S3_ACCESS_KEY_ID` / `STORAGE_S3_SECRET_ACCESS_KEY` | _(required for s3)_ | Credentials                                           |
| `STORAGE_S3_ENDPOINT`                                       | _(none)_            | Custom endpoint (MinIO / S3-compatible)               |
| `STORAGE_S3_FORCE_PATH_STYLE`                               | `false`             | Path-style addressing (needed by some S3-compatibles) |

Driver-specific vars are only required when that driver is selected (enforced by `@ValidateIf` in
config validation).

---

## Advanced

Use `forRootAsync({ useFactory, inject, imports })` to build options from a custom source. To change
storage behaviour (e.g. add a driver), implement `StorageDriver` and extend `createDriver` in
`storage.module.ts`.
