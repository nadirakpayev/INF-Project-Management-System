# syntax=docker/dockerfile:1.7

ARG NODE_IMAGE=node:22.23.1-alpine3.23

FROM ${NODE_IMAGE} AS dependencies
WORKDIR /app
RUN corepack enable && corepack prepare pnpm@11.7.0 --activate
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile

FROM dependencies AS build
ARG APP_GIT_SHA=development
ARG APP_VERSION=0.8.0
ARG VITE_API_BASE_URL=/api
ARG VITE_DATA_MODE=shared
ENV VITE_API_BASE_URL=${VITE_API_BASE_URL}
ENV VITE_DATA_MODE=${VITE_DATA_MODE}
COPY . .
RUN pnpm build

FROM nginx:1.29.8-alpine3.23 AS web
ARG APP_GIT_SHA=development
ARG APP_VERSION=0.8.0
LABEL org.opencontainers.image.revision=${APP_GIT_SHA}
LABEL org.opencontainers.image.version=${APP_VERSION}
COPY infra/nginx/container.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 80
HEALTHCHECK --interval=15s --timeout=3s --start-period=5s --retries=5 \
  CMD wget -qO- http://127.0.0.1/healthz >/dev/null || exit 1

FROM ${NODE_IMAGE} AS api
ARG APP_GIT_SHA=development
ARG APP_VERSION=0.8.0
LABEL org.opencontainers.image.revision=${APP_GIT_SHA}
LABEL org.opencontainers.image.version=${APP_VERSION}
WORKDIR /app
RUN corepack enable && corepack prepare pnpm@11.7.0 --activate
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --prod --frozen-lockfile --ignore-scripts
COPY --from=build /app/dist-server ./dist-server
ENV API_HOST=0.0.0.0
ENV API_PORT=3000
ENV NODE_ENV=production
USER node
EXPOSE 3000
CMD ["node", "dist-server/main.mjs"]
