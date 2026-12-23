# syntax=docker/dockerfile:1.7
# DentaCarve API (NestJS) — ECS Fargate image. Build context = repo root:
#   docker build -f infra/docker/api.Dockerfile -t dentaforge-api .
# One image, three ECS uses:
#   API (default CMD)          node dist/main.js
#   queue worker service       node dist/worker.js         (src/worker.ts; AWS only, never on Neon)
#   one-off migration task     npx prisma migrate deploy   (run before each deploy)
ARG NODE_VERSION=22
ARG PNPM_VERSION=9.15.9

FROM node:${NODE_VERSION}-bookworm-slim AS base
ARG PNPM_VERSION
ENV PNPM_HOME=/pnpm PATH=/pnpm:$PATH CI=true NEXT_TELEMETRY_DISABLED=1
RUN corepack enable && corepack prepare pnpm@${PNPM_VERSION} --activate \
 && apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates \
 && rm -rf /var/lib/apt/lists/*
WORKDIR /repo

# 1) Prune the monorepo to @dd/api and its workspace deps (smaller cache key).
FROM base AS prune
COPY . .
RUN pnpm dlx turbo@2 prune @dd/api --docker

# 2) Install from the pruned lockfile, then build packages + API.
FROM base AS build
COPY --from=prune /repo/out/json/ .
RUN --mount=type=cache,id=pnpm,target=/pnpm/store pnpm install --frozen-lockfile
COPY --from=prune /repo/out/full/ .
# devDependencies stay: the prisma CLI (migrate deploy) and tsx (seed) run from this image.
RUN pnpm --filter @dd/api exec prisma generate \
 && pnpm exec turbo run build --filter=@dd/api

# 3) Runtime: non-root, only what the API needs.
FROM base AS runtime
ENV NODE_ENV=production PORT=4000
COPY --from=build --chown=node:node /repo /repo
USER node
WORKDIR /repo/apps/api
EXPOSE 4000
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||4000)+'/v1/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "dist/main.js"]
