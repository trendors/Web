# Trendors web app (Angular with server rendering).
FROM node:22-alpine AS builder
WORKDIR /app
COPY package*.json ./
RUN npm ci --legacy-peer-deps
COPY . .
RUN npx ng build --configuration production

FROM node:22-alpine
ENV NODE_ENV=production PORT=4000
USER node
WORKDIR /home/node
# The server bundle includes its dependencies; only the build output is needed.
COPY --from=builder --chown=node:node /app/dist/trendors-web-frontend ./dist/trendors-web-frontend
EXPOSE 4000
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=3 \
  CMD wget -q -O /dev/null "http://127.0.0.1:${PORT}/terms" || exit 1
CMD ["node", "dist/trendors-web-frontend/server/server.mjs"]
