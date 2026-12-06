ARG NODE_VERSION=24
# -------------------
# Bun base
# -------------------
FROM public.ecr.aws/lambda/nodejs:${NODE_VERSION} AS bun-base

# Install unzip (required by Bun installer) and Bun runtime, clean up in same layer
COPY .bun-version /tmp/.bun-version
ADD --chmod=755 https://bun.sh/install /tmp/bun-install.sh
RUN dnf install -y unzip && \
    bash /tmp/bun-install.sh "bun-v$(cat /tmp/.bun-version)" && \
    rm /tmp/bun-install.sh /tmp/.bun-version && \
    dnf clean all && \
    rm -rf /var/cache/dnf/*
ENV BUN_INSTALL="/root/.bun"
ENV PATH="$BUN_INSTALL/bin:$PATH"

WORKDIR /app

# -------------------
# Build base
# -------------------
FROM bun-base AS build-base

ARG NODE_VERSION

# Install Node.js 24.x (required by Vite+, whose vp CLI runs on Node, and Prisma)
ADD --chmod=755 https://rpm.nodesource.com/setup_${NODE_VERSION}.x /tmp/nodesource-setup.sh
RUN bash /tmp/nodesource-setup.sh && \
    rm /tmp/nodesource-setup.sh && \
    dnf install -y nodejs && \
    dnf clean all && \
    rm -rf /var/cache/dnf/*

# -------------------
# Workspace manifests
# -------------------
FROM build-base AS manifests

# All workspace manifests, for `--frozen-lockfile` (keep in sync across both Dockerfiles)
COPY package.json bun.lock bunfig.toml ./
COPY apps/api/package.json ./apps/api/
COPY apps/web/package.json ./apps/web/
COPY shared/config/package.json ./shared/config/
COPY shared/neon/package.json ./shared/neon/
COPY shared/typescript-config/package.json ./shared/typescript-config/

# -------------------
# Builder stage
# -------------------
FROM manifests AS builder

# Accept DATABASE_URL as build argument for Prisma generation
ARG DATABASE_URL
# No git hooks inside the image
ENV VP_GIT_HOOKS=0

# The root (`.`) brings in vite-plus; `api` brings in api and its workspace deps
RUN bun install --frozen-lockfile --filter . --filter api
# Copy source code
COPY shared/ ./shared/
COPY apps/api/ ./apps/api/
# Build api and its shared deps; --no-cache, because Vite Task's file tracking breaks prisma's spawn here
RUN ./node_modules/.bin/vp run --no-cache -t api#build

# -------------------
# Production dependencies stage
# -------------------
FROM manifests AS prod-deps
# Install only production dependencies
RUN bun install --frozen-lockfile --production --ignore-scripts --filter api && \
    bun pm cache rm

# -------------------
# Runner stage
# -------------------
# Use official Bun image — the Lambda Node.js base image rejects non-Node CMD formats
FROM oven/bun:1-slim AS runner

# Copy AWS Lambda Web Adapter
COPY --from=public.ecr.aws/awsguru/aws-lambda-adapter:1.0.0 /lambda-adapter /opt/extensions/lambda-adapter

WORKDIR /app

# Copy only production dependencies
COPY --from=prod-deps /app/node_modules ./node_modules
COPY --from=prod-deps /app/package.json ./package.json

# Copy built application
COPY --from=builder /app/apps/api/dist ./apps/api/dist
COPY --from=builder /app/apps/api/package.json ./apps/api/package.json
COPY --from=prod-deps /app/apps/api/node_modules ./apps/api/node_modules

# Copy workspace packages (config, neon) with their dependencies
COPY --from=builder /app/shared/config/dist ./shared/config/dist
COPY --from=builder /app/shared/config/package.json ./shared/config/package.json
COPY --from=prod-deps /app/shared/config/node_modules ./shared/config/node_modules

COPY --from=builder /app/shared/neon/dist ./shared/neon/dist
COPY --from=builder /app/shared/neon/prisma ./shared/neon/prisma
COPY --from=builder /app/shared/neon/package.json ./shared/neon/package.json
COPY --from=prod-deps /app/shared/neon/node_modules ./shared/neon/node_modules

# Sentry release: the image tag, passed by deploy.yml and read from the environment at runtime
ARG SENTRY_RELEASE
ENV SENTRY_RELEASE=${SENTRY_RELEASE}

# Lambda Web Adapter configuration
ENV PORT=4000
ENV NODE_ENV=production

# Run as non-root user (numeric UID so it resolves without /etc/passwd lookup)
RUN chown -R 1000:1000 /app
USER 1000

WORKDIR /app/apps/api

# Override ENTRYPOINT for AWS Lambda base image and run with Bun
ENTRYPOINT []
CMD ["bun", "dist/index.js"]
