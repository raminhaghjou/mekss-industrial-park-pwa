# Build stage
FROM node:20-bookworm-slim AS builder

RUN sed -i 's|deb.debian.org|mirror.iranserver.com|g' /etc/apt/sources.list.d/debian.sources 2>/dev/null || true \
 && sed -i 's|security.debian.org|mirror.iranserver.com|g' /etc/apt/sources.list.d/debian.sources 2>/dev/null || true

RUN apt-get update \
    && apt-get install -y --no-install-recommends openssl python3 make g++ ca-certificates \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

RUN npm install -g npm@10.9.2

RUN npm config set registry https://registry.npmmirror.com/ \
 && npm config set fetch-retries 5 \
 && npm config set fetch-retry-mintimeout 10000 \
 && npm config set fetch-retry-maxtimeout 60000 \
 && npm config set fetch-timeout 120000 \
 && npm config set maxsockets 4

ENV NODE_OPTIONS="--max-old-space-size=1536"

COPY package.json package-lock.json ./
RUN --mount=type=cache,target=/root/.npm,sharing=locked \
    npm ci --include=dev --no-audit --no-fund \
    && echo "Checking Prisma installation..." \
    && npm ls prisma \
    && test -f node_modules/prisma/build/index.js

COPY prisma ./prisma
COPY tsconfig*.json nest-cli.json ./
COPY src ./src
RUN node ./node_modules/prisma/build/index.js generate && npm run build

# Runtime stage
FROM node:20-bookworm-slim AS runtime

RUN sed -i 's|deb.debian.org|mirror.iranserver.com|g' /etc/apt/sources.list.d/debian.sources 2>/dev/null || true \
 && sed -i 's|security.debian.org|mirror.iranserver.com|g' /etc/apt/sources.list.d/debian.sources 2>/dev/null || true

RUN apt-get update \
    && apt-get install -y --no-install-recommends dumb-init openssl ca-certificates \
    && rm -rf /var/lib/apt/lists/* \
    && groupadd --gid 1001 --system mekss \
    && useradd --uid 1001 --system --gid mekss --no-create-home mekss

WORKDIR /app

RUN npm config set registry https://registry.npmmirror.com/ \
 && npm config set fetch-retries 5 \
 && npm config set fetch-retry-mintimeout 10000 \
 && npm config set fetch-retry-maxtimeout 60000 \
 && npm config set fetch-timeout 120000 \
 && npm config set maxsockets 4

COPY package.json package-lock.json ./
# The npm cache lives in a BuildKit cache mount, outside the image, so there is nothing to clean;
# `npm cache clean` on the mount fails (ENOTEMPTY) while the parallel builder stage still uses it.
RUN --mount=type=cache,target=/root/.npm,sharing=locked \
    npm ci --omit=dev --no-audit --no-fund

COPY --from=builder --chown=mekss:mekss /app/dist ./dist
COPY --from=builder --chown=mekss:mekss /app/prisma ./prisma
COPY --from=builder --chown=mekss:mekss /app/node_modules/.prisma ./node_modules/.prisma
COPY --from=builder --chown=mekss:mekss /app/node_modules/@prisma/client ./node_modules/@prisma/client

RUN mkdir -p uploads logs models/iran-plate && chown -R mekss:mekss uploads logs models

ENV ANPR_MODEL_DIR=/app/models/iran-plate
USER 1001
EXPOSE 3000

HEALTHCHECK --interval=10s --timeout=5s --start-period=20s --retries=12 \
  CMD node -e "require('http').get('http://127.0.0.1:3000/health', r => process.exit(r.statusCode === 200 ? 0 : 1)).on('error', () => process.exit(1))"

ENTRYPOINT ["dumb-init", "--"]
CMD ["node", "dist/main"]

LABEL org.opencontainers.image.title="Karoum backend" \
      org.opencontainers.image.description="Karoum Industrial Park NestJS API"
