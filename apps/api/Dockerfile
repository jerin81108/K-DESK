FROM node:22-alpine AS base
WORKDIR /app
RUN corepack enable

COPY pnpm-workspace.yaml package.json pnpm-lock.yaml tsconfig.base.json ./
COPY packages/core/package.json packages/core/package.json
COPY apps/api/package.json apps/api/package.json

RUN pnpm install --filter @kdesk/api... --frozen-lockfile

COPY packages/core packages/core
COPY apps/api apps/api

RUN pnpm --filter @kdesk/core build && pnpm --filter @kdesk/api build

ENV NODE_ENV=production
EXPOSE 3001
CMD ["node", "apps/api/dist/server.js"]
