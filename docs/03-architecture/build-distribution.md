# Build, Export, Deploy e Instalação

**Decisão confirmada:** **build Web é o primeiro target**, e deve funcionar por CLI sem Studio. Multiplayer gera build Node headless separado. “Build” compila artifacts; “Deploy” publica; “Runtime” os executa.

## Pipeline de cliente Web

`TS game + declarative scenes + asset refs` → resolve e typecheck → pack code client-only → import/cook textures/models/audio → chunk/split JS/WASM → generate hashes + manifest → `dist/client/index.html`, scripts, .wasm, assets → validar import graph e smoke test.

## Pipeline de servidor

`src/server + shared simulation + room logic` → typecheck/pack Node → garantir ausência de `window`, DOM, renderer, frontend UI e segredos exportados → metadata de deploy → `dist/server/index.mjs` e dependências WASM/Node necessárias → container opcional. Snapshot/protocol/build versions devem combinar com client.

## Exemplo de saída (proposta)

```text
dist/
├── client/
│   ├── index.html
│   ├── assets/{bundle-hash}.js
│   ├── assets/{texture-hash}.ktx2
│   ├── assets/{model-hash}.glb
│   ├── physics.wasm
│   └── game-manifest.json
├── server/
│   ├── index.mjs
│   ├── physics.wasm
│   └── server-manifest.json
└── build-manifest.json
```

## CLI (especificação de intenção, não implementada)

```bash
engine create mygame --template 3d-arena
engine dev --open
engine run --headless --scene arena --seed 42
engine test --report json
engine test multiplayer --clients 2 --latency 100
engine build --target web
engine build --target server
engine publish --environment staging  # futuro/Cloud opcional
```

## Manifesto de compatibilidade

`{ gameId, buildId, engineVersion, schemaVersion, protocolVersion, gitCommit, assetsHash, target, createdAt }`. Um servidor precisa recusar clientes incompatíveis de modo explícito, não falhar silenciosamente; manter versões antigas durante encerramento gracioso de partidas. O `publish` Cloud não deve ser requisito para usar uma CDN externa ou próprio Docker.

## Plataformas

- Web: HTML/JS/WebGL/WebGPU conforme capabilities + WASM, testando fallbacks.
- Dedicated Server: Node.js headless, containers em Linux.
- Windows/macOS/Linux game export: futuro empacotamento de runtime web/desktop, com considerações de tamanho/assinatura.
- Android/iOS: futuro, via runtime web e integrações nativas, sujeito a desempenho e loja.
- Studio desktop: futuro Electron/React/Monaco; `.exe`, `.dmg`, `.AppImage`/`.deb` conforme distribuição definida. **Primeira interface pode rodar em localhost.**

## Testes necessários

Rodar game Web em navegador limpo; conferir que o bundle não contém `src/server` ou secrets; importar GLB e WASM; rodar session preview com controle de inputs; smoke multiplayer Web ↔ Node com versão igual/incompatível; publicar estático para provedores distintos; assets com cache hashed e invalidação; engine runtime lockfile por projeto.


## Implementado (2026-11-30, #29 e #46)

- `vibe build` gera um site estático em `dist/` (caminhos relativos), que roda de qualquer pasta ou host estático.
- **Projeto multiplayer** (`net` no config):
  - `dist/client/` é o jogo.
  - `dist/server/server.mjs` é o servidor em **um arquivo**: engine, jogo, física com o wasm embutido e `ws`. Roda com Node 24 sem `npm install`.
  - `dist/Dockerfile` (node:24-slim, usuário não-root) e `dist/DEPLOY.md` (Docker, Caddy para HTTPS/wss, Fly/Railway/Render, cliente em CDN).
- **O servidor de produção usa uma porta só:** serve `client/`, `/health` (`{ ok, rooms }`) e o WebSocket em `/ws`.
  - O cliente do build conecta sozinho em `ws(s)://<mesmo host>/ws`; `net.url` muda isso, inclusive com caminho relativo.
  - `PORT` e `HOST` por variável de ambiente (padrão `0.0.0.0`).
  - Assets com hash têm cache longo e `index.html` não tem cache.
  - Caminho fora de `client/` dá 403. Mensagens WebSocket acima de 16 KiB são recusadas.
  - World envenenado encerra o processo, para o supervisor reiniciar.
- A versão do cliente e do servidor é o hash do código. Uma página antiga recebe "recarregue a página".
- **Teste:** o build do `shooter-2d-pvp` é copiado para uma pasta sem `node_modules`, roda e responde página, `/health` e lobby pelo WebSocket. Verificado no Chrome jogando contra esse servidor.
- **Ainda não feito:** manifest por versão e commit, smoke test do artefato no CI, bundle do servidor sem dependência de Node (edge).
