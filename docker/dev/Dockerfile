# Development image for the NestJS app.
#
# NestJS runs on the Node runtime (the `nest` CLI and `node dist/main` both use
# node); Bun is only the package/project manager, installed globally via npm.
#
# The repo (source + node_modules + generated Prisma client) is bind-mounted at
# runtime, so this image only provides the toolchain — nothing is COPYed in except
# the entrypoint. Host and container therefore share one identical node_modules.
FROM node:24-bookworm-slim

# Bun as the package/project manager (Node stays the runtime).
RUN npm install -g bun@1.3.14

WORKDIR /app

# netcat for the DB wait loop, curl for ad-hoc debugging inside the container.
# procps provides `ps`, which `nest start --watch`'s tree-kill relies on to find
# and kill the full process tree of the previous run on every rebuild; without it,
# stale `node dist/main` processes leak, keep holding :3000, and the next rebuild
# dies with EADDRINUSE.
RUN apt-get update \
  && apt-get install -y --no-install-recommends curl netcat-openbsd procps \
  && rm -rf /var/lib/apt/lists/*

# Base image ships a "node" user at uid/gid 1000, which matches most single-user
# Linux dev boxes. Remap it when the host user differs (pass --build-arg UID=$(id -u)
# GID=$(id -g)) so files this container writes into the bind-mounted repo — dist/,
# the generated Prisma client, etc. — come out owned by the host user instead of root.
ARG UID=1000
ARG GID=1000
RUN if [ "$UID" != "1000" ] || [ "$GID" != "1000" ]; then \
  groupmod -o -g "$GID" node && usermod -o -u "$UID" -g "$GID" node; \
  fi

# Path is relative to the build context, which is the repo root (see compose).
COPY docker/dev/entrypoint.sh /usr/local/bin/entrypoint.sh
RUN chmod +x /usr/local/bin/entrypoint.sh

EXPOSE 3000

USER node

ENTRYPOINT ["/usr/local/bin/entrypoint.sh"]
