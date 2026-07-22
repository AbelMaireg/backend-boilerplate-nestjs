#!/usr/bin/env sh
set -e

# Deps live in the bind-mounted node_modules shared with the host editor.
# Only install if they're missing (fast no-op when the host already installed).
if [ ! -d node_modules ]; then
  echo "[entrypoint] node_modules missing, running bun install..."
  bun install
fi

# Wait for Postgres to accept connections.
echo "[entrypoint] waiting for postgres at ${DB_HOST}:${DB_PORT}..."
until nc -z "$DB_HOST" "$DB_PORT"; do
  sleep 1
done
echo "[entrypoint] postgres is up"

# Generate the Prisma client into libs/database/src/generated (shared with host editor).
echo "[entrypoint] generating prisma client..."
bun run db:generate

# Apply pending migrations (idempotent, non-interactive).
echo "[entrypoint] applying migrations..."
bun run db:migrate:deploy

# Create the storage bucket if it doesn't exist yet (no-op unless STORAGE_DRIVER=s3).
# compose gates this container's start on rustfs being healthy, so it's ready by now.
echo "[entrypoint] ensuring storage bucket exists..."
bun run storage:ensure-bucket

# Start Nest in watch mode.
echo "[entrypoint] starting app in watch mode..."
exec bun run start:dev
