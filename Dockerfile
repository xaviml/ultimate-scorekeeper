# One image with the app and the server, which serves both on the same address.
FROM node:26 AS build
WORKDIR /repo
# A build of a commit, as in CI (see apps/web/scripts/version.mjs).
ENV CI=true

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
# The pnpm version pinned by packageManager.
RUN npm install --global "$(node -p "require('./package.json').packageManager")"
RUN pnpm fetch

COPY . .
RUN pnpm install --frozen-lockfile --offline
# Left out, the app uses the share server in apps/web/.env.production.
ARG VITE_SHARE_API_URL
# "true" shows tournament mode, which is unfinished.
ARG VITE_TOURNAMENTS
# Only for the pull request previews: "true" adds what writes their made-up data.
ARG DEMO_DATA
RUN pnpm build

FROM node:26-slim
WORKDIR /app
ENV NODE_ENV=production WEB_DIR=/app/web
COPY --from=build /repo/apps/server/dist server/dist
COPY --from=build /repo/apps/server/migrations server/migrations
COPY --from=build /repo/apps/web/dist web
USER node
EXPOSE 3000
CMD ["node", "server/dist/index.js"]
