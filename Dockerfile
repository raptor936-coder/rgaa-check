# RGAA ESIEE-IT – image pour un hébergement interne.
# Construction : docker build -t rgaa-esiee-it .
# Lancement   : docker run --rm -p 8787:8787 --init --ipc=host rgaa-esiee-it

# 1) Compilation de l'application web
FROM node:24-bookworm-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
COPY packages/core/package.json packages/core/
COPY packages/web/package.json packages/web/
COPY packages/server/package.json packages/server/
ENV PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1
RUN npm ci
COPY . .
RUN npm run build

# 2) Exécution : serveur Fastify + Chromium (analyse d'URL)
FROM node:24-bookworm-slim
WORKDIR /app
ENV PLAYWRIGHT_BROWSERS_PATH=/ms-playwright \
    HOST=0.0.0.0 \
    PORT=8787
COPY package.json package-lock.json ./
COPY packages/core/package.json packages/core/
COPY packages/web/package.json packages/web/
COPY packages/server/package.json packages/server/
RUN PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1 npm ci --omit=dev \
 && npx playwright install --with-deps --only-shell chromium \
 && npm cache clean --force
COPY packages/core packages/core
COPY packages/server packages/server
COPY --from=build /app/packages/web/dist packages/web/dist
# Utilisateur sans privilèges
RUN useradd --create-home --uid 10001 rgaa && chown -R rgaa /app
USER rgaa
EXPOSE 8787
HEALTHCHECK --interval=30s --timeout=5s CMD node -e "fetch('http://127.0.0.1:8787/api/health').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"
CMD ["node", "packages/server/src/index.ts"]
