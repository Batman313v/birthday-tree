# ---------- base with native build tools ----------
# better-sqlite3 ships a binding.gyp, so stock npm auto-runs `node-gyp
# rebuild` for it. The toolchain lets that succeed. The runtime stage
# below stays slim and just copies the built node_modules.
FROM node:22-slim AS tools
RUN apt-get update \
    && apt-get install -y --no-install-recommends python3 make g++ \
    && rm -rf /var/lib/apt/lists/*

# ---------- build client ----------
FROM tools AS client
WORKDIR /app
COPY package.json package-lock.json* ./
COPY server/package.json server/
COPY client/package.json client/
RUN npm ci
COPY client/ client/
RUN npm run build -w client

# ---------- build server ----------
FROM tools AS server
WORKDIR /app
COPY package.json package-lock.json* ./
COPY server/package.json server/
COPY client/package.json client/
RUN npm ci
COPY server/ server/
RUN npm run build -w server

# ---------- production dependencies ----------
FROM tools AS prod
WORKDIR /app
COPY server/package.json package-lock.json* ./
RUN npm ci --omit=dev

# ---------- runtime ----------
FROM node:22-slim
ENV NODE_ENV=production
WORKDIR /app
# The server package is self-contained, so it becomes the root package here.
COPY server/package.json ./package.json
COPY --from=prod /app/node_modules ./node_modules
COPY --from=server /app/server/dist ./dist
COPY --from=client /app/client/dist ./client/dist
RUN mkdir -p /data && chown node:node /data
VOLUME /data
ENV DATA_DIR=/data \
    PORT=3000 \
    CLIENT_DIST=/app/client/dist
EXPOSE 3000
USER node
CMD ["node", "dist/index.js"]
