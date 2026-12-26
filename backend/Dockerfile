# Multi-stage build for NestJS application
FROM node:24.13.1-bookworm-slim@sha256:a81a03dd965b4052269a57fac857004022b522a4bf06e7a739e25e18bce45af2 AS base

ENV PNPM_HOME="/pnpm"
ENV PATH="$PNPM_HOME:$PATH"
ENV CI="true"
ENV NODE_ENV="production"

RUN corepack enable
WORKDIR /app

# Install curl for health checks
RUN apt-get update && apt-get install -y curl openssl \
    && rm -rf /var/lib/apt/lists/*

FROM base AS builder

# DevDependencies are required for `nest build` (@nestjs/cli, typescript, etc.).
# `base` sets NODE_ENV=production; override for this stage only.
ENV NODE_ENV=development

# Copy package files and install all dependencies
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./

# RUN --mount=type=cache,id=pnpm,target=/pnpm/store pnpm install --frozen-lockfile
RUN pnpm install --frozen-lockfile

# Copy configuration files
COPY tsconfig.json nest-cli.json ./

# Copy prisma schema directory and generate client
COPY prisma ./prisma
RUN pnpm exec prisma generate

# Copy source code and build
COPY src ./src
RUN pnpm run build

# Prune dev dependencies after build
# RUN --mount=type=cache,id=pnpm,target=/pnpm/store pnpm prune --prod
RUN pnpm prune --prod

# Production image
FROM base AS runner

# Create non-root user with specific home directory
RUN addgroup --system --gid 1001 nodejs && \
    adduser --system --uid 1001 --ingroup nodejs --home /app nestjs

RUN chown -R nestjs:nodejs /app

# Copy necessary files from build stage
COPY --from=builder --chown=nestjs:nodejs /app/dist ./dist
COPY --from=builder --chown=nestjs:nodejs /app/node_modules ./node_modules
COPY --from=builder --chown=nestjs:nodejs /app/package.json ./package.json
COPY --from=builder --chown=nestjs:nodejs /app/prisma ./prisma
COPY --chown=nestjs:nodejs docker-entrypoint.sh ./docker-entrypoint.sh
RUN chmod +x docker-entrypoint.sh

# TODO: cover swagger later
# COPY --chown=nestjs:nodejs /app/swagger.yaml ./swagger.yaml
# COPY --chown=nestjs:nodejs /app/swagger ./swagger

USER nestjs

EXPOSE 3000

ENTRYPOINT ["./docker-entrypoint.sh"]
CMD ["node", "dist/main.js"]
