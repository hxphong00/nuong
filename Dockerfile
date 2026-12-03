# syntax=docker/dockerfile:1
FROM node:24.19.0-bookworm-slim AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY apps ./apps
COPY scripts ./scripts
RUN npm run build && npm test && find dist/api -type d -name tests -prune -exec rm -rf {} +

FROM node:24.19.0-bookworm-slim AS runtime
ENV NODE_ENV=production PORT=8077 HOST=0.0.0.0 DATA_DIR=/data DATABASE_PATH=/data/restaurant.sqlite3
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends cups-client && rm -rf /var/lib/apt/lists/* \
    && mkdir -p /data && chown node:node /data
COPY package*.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY --from=build --chown=node:node /app/dist ./dist
USER node
EXPOSE 8077
VOLUME ["/data"]
HEALTHCHECK --interval=15s --timeout=3s --start-period=15s --retries=3 CMD node -e "fetch('http://127.0.0.1:8077/api/health').then(r=>{if(!r.ok)process.exit(1)}).catch(()=>process.exit(1))"
CMD ["node","dist/api/main.js"]
