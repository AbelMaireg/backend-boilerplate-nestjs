# Development Docker stack

A one-command dev environment for the NestJS app plus its backing services.

## Services

| Service        | Image                 | Host ports        | Purpose                                  |
| -------------- | --------------------- | ----------------- | ---------------------------------------- |
| `app`          | custom (Node + Bun)   | `3000`            | NestJS app in watch mode                 |
| `postgres`     | `postgres:18`         | `5432`            | Database (Prisma / `DATABASE_URL`)       |
| `redis`        | `redis:8-alpine`      | `6379`            | Cache backend (`CACHE_DRIVER=redis`)     |
| `rustfs`       | `rustfs/rustfs:latest`| `9000`, `9001`    | S3-compatible storage (`STORAGE_DRIVER=s3`) |

- App: http://localhost:3000 (docs at http://localhost:3000/docs)
- RustFS S3 API: http://localhost:9000 — Console: http://localhost:9001 (login `rustfsadmin` / `rustfsadmin`)

## Usage

```sh
cd docker/dev

docker compose up --build   # first run: builds app image, starts services, runs migrations
docker compose up           # subsequent runs
docker compose down         # stop (add -v to also wipe data volumes)
docker compose logs -f app  # tail app logs
```

The `app` container runs as the image's built-in `node` user (uid/gid 1000) so
files it writes into the bind-mounted repo (`dist/`, the generated Prisma
client) come out owned by you, not root. If your host user isn't uid/gid 1000,
rebuild with matching build args:

```sh
docker compose build --build-arg UID=$(id -u) --build-arg GID=$(id -g) app
```

On startup the app container waits for Postgres, runs `db:generate`,
`db:migrate:deploy`, and `storage:ensure-bucket` (creates the S3 bucket via the
same `@aws-sdk/client-s3` the app uses, no-op unless `STORAGE_DRIVER=s3`), then
launches `bun run start:dev`.

### Common tasks

```sh
# Create a new migration (interactive)
docker compose exec app bun run db:migrate

# Prisma Studio / arbitrary commands
docker compose exec app bun run db:studio
docker compose exec app sh

# Inspect the services
docker compose exec postgres psql -U postgres -d boilerplate -c '\dt'
docker compose exec redis redis-cli keys '*'
aws --endpoint-url http://localhost:9000 s3 ls s3://boilerplate
```

## How node_modules is shared

The whole repo (`../..`) is bind-mounted into the container at `/app`, so
`node_modules` and the generated Prisma client are a single copy shared between
your host editor and the running container — no duplicate install, no drift.
Editing a file on the host triggers the in-container Nest watcher to recompile.

## Environment

Container env lives in [`app.env`](./app.env), which is mounted over `/app/.env`
inside the container so it overrides the repo's root `.env` (service hostnames
like `postgres`/`redis`/`rustfs` instead of `localhost`). The app is wired to use
redis + rustfs by default; switch back to `memory`/`local` by editing `app.env`.

> The credentials here are dev-only defaults. Change `BETTER_AUTH_SECRET` and the
> RustFS/Postgres passwords before using this anywhere non-local.
