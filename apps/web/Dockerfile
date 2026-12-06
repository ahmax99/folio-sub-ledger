ARG NODE_VERSION=24
# -------------------
# Bun base
# -------------------
FROM public.ecr.aws/lambda/nodejs:${NODE_VERSION} AS bun-base

ENV BUN_INSTALL="/usr/local/bun"
ENV PATH="$BUN_INSTALL/bin:$PATH"

# Install unzip (required by Bun installer) and Bun runtime, clean up in same layer
COPY .bun-version /tmp/.bun-version
ADD --chmod=755 https://bun.sh/install /tmp/bun-install.sh
RUN dnf install -y unzip && \
    bash /tmp/bun-install.sh "bun-v$(cat /tmp/.bun-version)" && \
    rm /tmp/bun-install.sh /tmp/.bun-version && \
    dnf clean all && \
    rm -rf /var/cache/dnf/*

WORKDIR /app

# -------------------
# Build base
# -------------------
FROM bun-base AS build-base

ARG NODE_VERSION

# Install Node.js 24.x (required by Vite+, whose vp CLI runs on Node)
ADD --chmod=755 https://rpm.nodesource.com/setup_${NODE_VERSION}.x /tmp/nodesource-setup.sh
RUN bash /tmp/nodesource-setup.sh && \
    rm /tmp/nodesource-setup.sh && \
    dnf install -y nodejs && \
    dnf clean all && \
    rm -rf /var/cache/dnf/*

# -------------------
# Builder stage
# -------------------
FROM build-base AS builder

# No git hooks inside the image
ENV VP_GIT_HOOKS=0

# All workspace manifests, for `--frozen-lockfile` (keep in sync across both Dockerfiles)
COPY package.json bun.lock bunfig.toml ./
COPY apps/api/package.json ./apps/api/
COPY apps/web/package.json ./apps/web/
COPY shared/config/package.json ./shared/config/
COPY shared/neon/package.json ./shared/neon/
COPY shared/typescript-config/package.json ./shared/typescript-config/
# The root (`.`) brings in vite-plus; `web` brings in web and its workspace deps
RUN bun install --frozen-lockfile --filter . --filter web
# Copy source code
COPY shared/ ./shared/
COPY apps/web/ ./apps/web/
# Build the TanStack Start app (Nitro bun-preset output in .output/)
RUN ./node_modules/.bin/vp run --no-cache -t web#build

# -------------------
# Runner stage
# -------------------
FROM bun-base AS runner

# Copy AWS Lambda Web Adapter
COPY --from=public.ecr.aws/awsguru/aws-lambda-adapter:1.0.0 /lambda-adapter /opt/extensions/lambda-adapter

# Nitro bundles the server and its dependencies into .output, so no node_modules are needed at runtime
COPY --from=builder /app/apps/web/.output ./apps/web/.output

# Sentry release: the image tag, passed by deploy.yml and read from the environment at runtime
ARG SENTRY_RELEASE
ENV SENTRY_RELEASE=${SENTRY_RELEASE}

# Lambda Web Adapter configuration
ENV PORT=3000
ENV NODE_ENV=production

# Run as non-root user (numeric UID)
RUN chown -R 1001:1001 /app
USER 1001

WORKDIR /app/apps/web

# Override ENTRYPOINT for AWS Lambda base image; the Lambda Web Adapter proxies to this server on $PORT
ENTRYPOINT []
CMD ["bun", "--no-install", ".output/server/index.mjs"]
