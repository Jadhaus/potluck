# Potluck for the home server. See docs/home-server.md.

FROM node:24-alpine AS manifests
WORKDIR /app
COPY package.json package-lock.json ./
COPY shared/package.json shared/
COPY server/package.json server/
COPY client/package.json client/
COPY mcp/package.json mcp/

FROM manifests AS build
RUN npm ci
COPY . .
RUN npm run build:shared && npm run db:generate \
  && npm run build -w server && npm run build -w client

FROM manifests
RUN npm ci --omit=dev -w server -w shared && npm cache clean --force
COPY --from=build /app/shared/dist shared/dist
COPY --from=build /app/server/dist server/dist
COPY --from=build /app/client/dist client/dist
COPY server/prisma.config.ts server/
COPY server/prisma server/prisma
# A new photos volume takes its owner from here.
RUN mkdir /photos && chown node:node /photos
ENV NODE_ENV=production API_HOST=0.0.0.0 CLIENT_DIR=/app/client/dist PHOTOS_DIR=/photos
USER node
WORKDIR /app/server
EXPOSE 3011
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --start-interval=1s \
  CMD wget -q -O /dev/null "http://127.0.0.1:${API_PORT:-3011}/api/health"
CMD ["node", "dist/index.js"]
