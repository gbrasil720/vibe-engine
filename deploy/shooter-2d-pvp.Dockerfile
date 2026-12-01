# Demo pública do template shooter-2d-pvp (Dokploy builda direto do repositório, contexto = raiz).
# Etapa 1: instala só o template e a engine e roda `vibe build`. Etapa 2: a mesma imagem que o `vibe build` gera.
FROM node:24-slim AS build
WORKDIR /src
RUN corepack enable
COPY . .
RUN pnpm install --frozen-lockfile --filter "@vibe-engine/template-shooter-2d-pvp..."
RUN cd templates/shooter-2d-pvp && node ../../packages/cli/src/bin.ts build --out /out

FROM node:24-slim
WORKDIR /app
COPY --from=build /out/client ./client
COPY --from=build /out/server ./server
ENV PORT=8080 HOST=0.0.0.0 NODE_ENV=production
EXPOSE 8080
USER node
CMD ["node", "server/server.mjs"]
