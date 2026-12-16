# syntax=docker/dockerfile:1

# ---------- dipendenze e build ----------
FROM node:22-alpine AS build
WORKDIR /app

RUN apk add --no-cache python3 make g++

COPY package.json package-lock.json tsconfig.base.json ./
COPY shared/package.json ./shared/package.json
COPY backend/package.json ./backend/package.json
COPY frontend/package.json ./frontend/package.json

RUN npm ci --no-audit --no-fund \
    && test -d backend/node_modules/zod

COPY shared ./shared
COPY backend ./backend
COPY frontend ./frontend

RUN npm run build

# ---------- sole dipendenze runtime del backend ----------
FROM node:22-alpine AS prod-deps
WORKDIR /app

RUN apk add --no-cache python3 make g++

COPY package.json package-lock.json ./
COPY shared/package.json ./shared/package.json
COPY backend/package.json ./backend/package.json
COPY frontend/package.json ./frontend/package.json

# Solo backend + shared: evita di installare React e le dipendenze del frontend.
RUN npm ci --omit=dev --workspace @kitvault/backend --workspace @kitvault/shared --include-workspace-root=false --no-audit --no-fund

# ---------- runtime ----------
FROM node:22-alpine AS runtime
WORKDIR /app

RUN apk add --no-cache tini libheif-tools ca-certificates tzdata \
    && rm -rf /var/cache/apk/* \
    && rm -rf /usr/local/lib/node_modules/npm /usr/local/lib/node_modules/corepack /opt/yarn-v1.22.22 \
    /usr/local/include/node /usr/local/share/doc /usr/local/share/man \
    /usr/local/bin/npm /usr/local/bin/npx /usr/local/bin/corepack /usr/local/bin/yarn /usr/local/bin/yarnpkg

ENV NODE_ENV=production \
    DATA_DIR=/data \
    PORT=8080 \
    HOST=0.0.0.0 \
    FRONTEND_DIR=/app/frontend \
    TZ=Europe/Rome

COPY --from=prod-deps --chown=node:node /app/node_modules ./node_modules
COPY --from=build --chown=node:node /app/backend/node_modules/zod ./node_modules/zod
COPY --from=build --chown=node:node /app/package.json ./package.json
COPY --from=build --chown=node:node /app/shared/package.json ./shared/package.json
COPY --from=build --chown=node:node /app/shared/dist ./shared/dist
COPY --from=build --chown=node:node /app/backend/package.json ./backend/package.json
COPY --from=build --chown=node:node /app/backend/dist ./backend/dist
COPY --from=build --chown=node:node /app/frontend/dist ./frontend

RUN mkdir -p /data/database /data/uploads/teams /data/uploads/locations /data/backups /data/tmp \
    && chown -R node:node /data \
    && chmod 700 /data /data/database /data/uploads /data/uploads/teams /data/uploads/locations /data/backups /data/tmp

USER node

EXPOSE 8080
VOLUME ["/data"]

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD ["node", "-e", "fetch('http://127.0.0.1:8080/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"]

ENTRYPOINT ["/sbin/tini", "--"]
CMD ["node", "backend/dist/index.js"]
