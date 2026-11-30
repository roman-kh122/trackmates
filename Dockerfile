# syntax=docker/dockerfile:1
# Production image of TrackMates: backend API + built frontend served as static files.
#   docker build -t trackmates .
#   docker run --env-file apps/backend/.env -p 3001:3001 trackmates

ARG NODE_VERSION=24-alpine

# ---------- build ----------
FROM node:${NODE_VERSION} AS build
WORKDIR /app

COPY package.json package-lock.json .npmrc ./
COPY apps/backend/package.json apps/backend/
COPY apps/frontend/package.json apps/frontend/
COPY packages/shared/package.json packages/shared/
RUN npm ci --ignore-scripts

COPY tsconfig.json packages.d.ts ./
COPY packages/shared packages/shared
COPY apps/backend apps/backend
COPY apps/frontend apps/frontend
# Frontend build-time configuration (Vite inlines VITE_* variables).
RUN cp apps/frontend/.env.example apps/frontend/.env
RUN npm run build:shared \
    && npm run build:backend \
    && npm run build:frontend

# ---------- production dependencies ----------
FROM node:${NODE_VERSION} AS dependencies
WORKDIR /app

COPY package.json package-lock.json .npmrc ./
COPY apps/backend/package.json apps/backend/
COPY apps/frontend/package.json apps/frontend/
COPY packages/shared/package.json packages/shared/
# bcrypt 6 ships prebuilt binaries (incl. musl), so install scripts are not needed.
RUN npm ci --omit=dev --ignore-scripts --workspace=apps/backend --workspace=packages/shared \
    && npm cache clean --force

# ---------- runtime ----------
FROM node:${NODE_VERSION} AS runtime
ENV NODE_ENV=production \
    PORT=3001 \
    HOST=0.0.0.0 \
    LOG_FORMAT=json \
    UPLOADS_DIR=/app/uploads
WORKDIR /app

COPY --from=dependencies --chown=node:node /app/node_modules ./node_modules
COPY --from=dependencies --chown=node:node /app/package.json ./
COPY --from=build --chown=node:node /app/packages/shared/package.json packages/shared/
COPY --from=build --chown=node:node /app/packages/shared/build packages/shared/build
COPY --from=build --chown=node:node /app/apps/backend/build apps/backend/build
COPY --from=build --chown=node:node /app/apps/frontend/build apps/backend/build/public

# Hardening based on the Trivy report:
# - apply security updates of Alpine packages (e.g. OpenSSL);
# - remove npm/npx bundled with the base image: not needed at runtime and
#   its own dependencies (undici, brace-expansion, ip-address) had HIGH CVEs.
RUN apk upgrade --no-cache \
    && rm -rf /usr/local/lib/node_modules/npm /usr/local/bin/npm /usr/local/bin/npx \
        /usr/local/bin/corepack /usr/local/lib/node_modules/corepack /opt/yarn* \
    && mkdir -p /app/uploads && chown node:node /app/uploads
VOLUME ["/app/uploads"]

USER node
WORKDIR /app/apps/backend/build
EXPOSE 3001

HEALTHCHECK --interval=30s --timeout=5s --start-period=60s --retries=3 \
    CMD wget -qO- "http://127.0.0.1:${PORT}/health" > /dev/null || exit 1

# Apply migrations, then start the API with OpenTelemetry instrumentation.
CMD ["sh", "-c", "node ../../../node_modules/knex/bin/cli.js migrate:latest && exec node --import ./src/instrumentation.js ./src/index.js"]
