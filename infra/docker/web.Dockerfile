# syntax=docker/dockerfile:1.7
# DentaCarve web (Next.js 16). Build context = repo root:
#   docker build -f infra/docker/web.Dockerfile -t dentacarve-web .
# The web app talks to the API only server-side (BFF) via API_URL — point it at
# the gateway (https://api.<domain>) or, inside the VPC, at KrakenD.
ARG NODE_VERSION=22
ARG PNPM_VERSION=9.15.9

FROM node:${NODE_VERSION}-bookworm-slim AS base
ARG PNPM_VERSION
ENV PNPM_HOME=/pnpm PATH=/pnpm:$PATH CI=true NEXT_TELEMETRY_DISABLED=1
RUN corepack enable && corepack prepare pnpm@${PNPM_VERSION} --activate
WORKDIR /repo

FROM base AS prune
COPY . .
RUN pnpm dlx turbo@2 prune @dd/web --docker

FROM base AS build
COPY --from=prune /repo/out/json/ .
RUN --mount=type=cache,id=pnpm,target=/pnpm/store pnpm install --frozen-lockfile --config.ignore-scripts=true
COPY --from=prune /repo/out/full/ .
RUN pnpm exec turbo run build --filter=@dd/web

FROM base AS runtime
ENV NODE_ENV=production PORT=3000
COPY --from=build --chown=node:node /repo /repo
USER node
WORKDIR /repo/apps/web
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:3000/login').then(r=>process.exit(r.status<500?0:1)).catch(()=>process.exit(1))"
CMD ["node", "../../node_modules/next/dist/bin/next", "start", "--port", "3000"]
