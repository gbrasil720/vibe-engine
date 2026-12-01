# Mapa de funcionalidades da engine

**Status:** PROPOSTO (2026-11-30). Inventário do que uma engine completa precisa ter, com formato de arquivo, API proposta e prioridade. Nada aqui está implementado além de `@vibe-engine/core` (`World` mínimo). Itens marcados **ADR** precisam de decisão antes de implementar.

**Prioridades:** **P0** = MVP/vertical slice (Fases 0–4). **P1** = beta (Fase 5). **P2** = depois do beta. **POST** = visão preservada, sem data.

Cada subsistema segue as mesmas regras: definido em TS ou em arquivo de dados com `.meta.json`; inspecionável (estado/eventos/métricas visíveis via MCP); funciona headless quando faz sentido; testável.

---

## 1. Projeto e arquivos

| Item | Como é | Prioridade |
|---|---|---|
| Config do projeto | `vibe.config.ts` (`defineConfig`) | P0 |
| Convenção de sufixos | `*.scene.ts`, `*.component.ts`, `*.system.ts`... (ver `docs/01-product/developer-experience.md` §3) | P0 |
| Lockfile da engine | `vibe.lock.json`: versão da engine, protocolo, schema dos saves | P0 |
| Cache/artefatos locais | `.vibe/` (ignorado no Git): cache de assets, runs, traces, saves de dev | P0 |
| Templates | `npm create vibe-engine` | P0 (2), P1 (resto) |
| Game kits | `vibe add @vibe-engine/kit-inventory` | P2 |

## 2. Assets

Tudo que não é código fica em `assets/`. Cada arquivo tem um `.meta.json` ao lado, gerado automaticamente na primeira vez que o `vibe dev` vê o arquivo.

```text
assets/
├── textures/   *.png *.jpg *.webp *.ktx2       (+ .meta.json)
├── sprites/    *.png + .meta.json (frames, animações)
├── models/     *.glb *.gltf                    (+ .meta.json)
├── audio/      *.ogg *.mp3 *.wav               (+ .meta.json)
├── fonts/      *.woff2 *.ttf                   (+ .meta.json)
├── tilemaps/   *.tmj (Tiled) *.ldtk (LDtk)     (+ .meta.json)
├── shaders/    *.wgsl *.glsl                   (ver §5)
├── data/       *.json *.csv (tabelas: itens, diálogos, balanceamento)
└── locales/    pt-BR.json en.json ...
```

| Item | Detalhe | Prioridade |
|---|---|---|
| **ID lógico** | `.meta.json` tem `id` (`sprites/player`). Código usa o id, nunca o caminho. Mover/renomear o arquivo não quebra nada. | P0 |
| **Import pipeline** | Por tipo: texturas → mipmaps/compressão (KTX2/Basis quando habilitado); GLB → validação, Draco/Meshopt opcional; áudio → normalização opcional. Roda no `vibe dev` (incremental) e no `vibe build`. | P0 (básico), P1 (compressão) |
| **Hash e cache** | Hash de conteúdo no `.meta`; cache em `.vibe/cache`; build gera nomes com hash. | P0 |
| **Validação** | `vibe check`: id duplicado, asset referenciado e ausente, asset órfão, `.meta` sem arquivo. Erro com caminho. | P0 |
| **Validação offline de import** | `vibe check` faz um "dry-cook": processa os assets sem gravar e acusa GLB/textura/áudio inválidos | P1 |
| **Resolver id** | `vibe asset resolve <id> --json` → arquivo, meta, hash, quem usa | P1 |
| **Tipos gerados** | `vibe dev` gera `.vibe/types/assets.d.ts`: `Sprite({ asset: 'sprites/plyer' })` vira erro de compilação. | P1 |
| **Carregamento** | Por cena (`defineScene({ preload: [...] })`) + sob demanda (`assets.load(id)`); barra de progresso via evento. | P0 |
| **Asset bundles / streaming** | Agrupar assets por fase para baixar sob demanda. | P2 |
| **Git LFS** | Template configura `.gitattributes` para binários grandes. | P1 |
| **Assets gerados por código** | Texturas/malhas criadas em runtime (`Texture.fromPixels`, `Mesh.setBuffers`). | P0 (malha), P1 (textura) |

## 3. Render 2D

| Item | API / formato | Prioridade |
|---|---|---|
| Sprite | `Sprite({ asset, frame, anchor, flipX, tint, alpha })` | P0 |
| Spritesheet + animação de frames | `.meta.json` com `frame` e `animations`; `Sprite.animation = 'run'` | P0 |
| Câmera 2D | `Camera2D({ follow, deadzone, bounds, zoom, shake })` | P0 |
| Tilemap | `Tilemap({ asset: 'tilemaps/level-1', collisionLayer })` (Tiled/LDtk) | P0 |
| Camadas e ordenação | `Sprite({ layer: 'fg', z })`; camadas em `vibe.config.ts` | P0 |
| Texto no mundo | `Text2D({ font, size, text })` | P1 |
| Partículas 2D | `Particles2D({ preset | config, seed })`: CPU, com seed (mesmo resultado em screenshots de teste), visual | P1 |
| Rastros (trails) | `Trail2D({ width, seconds })` | P2 |
| Iluminação 2D / normal maps | adapter | P2 |
| Nine-slice, tiling sprites | `Sprite({ slice: [l,t,r,b] })` | P1 |
| Pixel-perfect | `render.scale: 'integer'` | P0 |

## 4. Render 3D

| Item | API / formato | Prioridade |
|---|---|---|
| Malha primitiva | `Mesh({ primitive: 'box' | 'sphere' | 'plane' | 'cylinder' | 'capsule', ... })` | P0 |
| Modelo GLB/glTF | `Model({ asset: 'models/robot', animation })` com hierarquia, materiais e animações do arquivo | P0 |
| Malha dinâmica | `Mesh.setBuffers({ positions, normals, uvs, indices })` (voxel, procedural) | P0 |
| Câmeras | `Camera3D({ fov, near, far, orthographic })`; helpers: órbita, primeira pessoa, seguir | P0 |
| Luzes | `DirectionalLight`, `PointLight`, `SpotLight`, `AmbientLight`, `HemisphereLight` | P0 (dir/amb), P1 (resto) |
| Sombras | `castShadow`/`receiveShadow`; `render.shadows: 'off' | 'hard' | 'soft'` | P1 |
| Céu e névoa | `Sky({ preset | texture })`, `render.fog` | P1 |
| Instancing | `Mesh({ instances })` automático para malhas repetidas | P1 |
| Partículas 3D | `Particles3D({ preset | config, seed })`: CPU, com seed, billboards e malhas | P1 |
| Rastros e feixes | `Trail3D`, `Beam3D` | P2 |
| LOD | `Model({ lods: [...] })` | P2 |
| Pós-processamento | `render.post: [bloom(), toneMapping(), fxaa(), vignette()]` | P2 |
| Decals, reflexos, GI | — | POST |
| Backend | WebGL2 obrigatório; WebGPU quando disponível. **ADR** (Babylon.js proposto, não decidido). | P0 |

## 5. Materiais e shaders

O maior risco de acoplamento com o renderer. A proposta: **materiais declarativos** cobrem quase tudo; shader custom é escape para quem precisa.

| Item | API / formato | Prioridade |
|---|---|---|
| Material inline | `Mesh({ material: { color, texture, roughness, metalness, emissive, alphaMode } })` | P0 |
| Material reutilizável | `*.material.ts` → `defineMaterial('stone', { model: 'standard', map: 'textures/stone', roughness: 0.9 })` | P1 |
| Modelos de material | `unlit`, `standard` (PBR metallic-roughness, igual glTF), `toon` | P0 (unlit, standard), P1 (toon) |
| Materiais do GLB | Importados como estão; sobrescrevíveis por nome (`Model({ materials: { Body: 'materials/metal' } })`) | P0 |
| Texturas | `.meta.json`: `filter`, `wrap`, `mipmaps`, `colorSpace`, `compression` | P0 |
| Atlas | `type: 'texture-atlas'` com `tile` (voxel, UI) | P0 |
| **Shader custom** | `*.shader.ts` → `defineShader({ vertex?, fragment, uniforms: { time: t.number() } })` apontando para `assets/shaders/*.wgsl` (e `*.glsl` fallback). **ADR:** WGSL-first vs linguagem de nós em TS (estilo TSL) vs só GLSL. → ADR-0010 (Proposta): GLSL ES 3.0, código dentro do `*.shader.ts` (#125). | P2 |
| Uniforms animados | `material.uniforms.time = ctx.time.elapsed` em system | P2 |
| Shader em headless | Ignorado (sem GPU). Testes de shader são visuais (`gameTest.render`). | — |

## 6. Animação

| Item | API / formato | Prioridade |
|---|---|---|
| Frames de sprite | `.meta.json > animations` | P0 |
| Clipes de GLB (tocar, parar, transição suave) | `Animator({ clip: 'run' })`, `animator.play('jump', { fade: 0.2, once: true })` | **P0** (slice 3D) |
| Blend space 1D (andar ↔ correr pela velocidade) | `Animator({ blend: { param: 'speed', clips: { 0: 'idle', 2: 'walk', 6: 'run' } } })` | P1 |
| Máscaras e camadas (correr e atirar ao mesmo tempo) | `animator.layer('upper', { mask: 'spine', clip: 'shoot' })` | P1 |
| Eventos de animação | `on(AnimationEvent, ...)` (passo no frame 4 → som) | P1 |
| Cadência no tick fixo | `Animator({ cadence: 'fixed' })` para animação que afeta gameplay (hitbox); padrão é por frame | P1 |
| Controle por estado | sem asset de "animator" separado: o `defineStateMachine` (§11) ou um system escolhe o clipe. Estado de controle fica em componente | P1 |
| Tweens | `tween(entity, Transform2D, { to: { y: 10 }, seconds: 0.3, ease: 'outBack' })` | P1 |
| IK (dois ossos, look-at) | `Ik({ chain: ['upperArm', 'forearm'], target })` | P2 |
| Retargeting, blend trees 2D, IK completo | via adapter | POST |

Animação que afeta gameplay roda no tick fixo; animação só visual roda por frame. (Revisado em 2026-11-30 a partir da comparação em `docs/01-product/landscape.md`.)

## 7. Áudio

| Item | API | Prioridade |
|---|---|---|
| Efeitos | `playSound('audio/coin', { volume, pitch })` | P0 |
| Música por cena | `defineScene({ music: 'audio/theme' })` com crossfade | P1 |
| Buses / mixer | `audio.bus('music' | 'sfx' | 'ui').volume` (ligado a `settings.save.ts`) | P1 |
| Áudio espacial 2D/3D | `AudioSource({ asset, spatial: true, maxDistance })` | P1 |
| Headless | Sem saída de som; chamadas viram eventos (`audio.played`) para testes | P0 |
| Política de autoplay do browser | Engine desbloqueia no primeiro input; documentado | P0 |

## 8. Física

| Item | API | Prioridade |
|---|---|---|
| Corpos 2D/3D | `RigidBody2D/3D({ type: 'dynamic' | 'kinematic' | 'static' })` | P0 |
| Colisores | `Collider2D/3D.box/circle/capsule/polygon/mesh`, `trigger: true` | P0 |
| Eventos | `CollisionStart/End`, `TriggerEnter/Exit` (lidos em system ou listener) | P0 |
| Character controller | `CharacterBody2D/3D` (escada, rampa, degrau) | P0 |
| Queries | `physics.raycast/shapecast/overlap` | P0 |
| Camadas/máscaras | `Collider({ layer: 'enemy', collidesWith: ['player','world'] })` | P1 |
| Joints | `Joint.hinge/spring/fixed` | P2 |
| Sem física | `physics: { engine: 'none' }` (voxel, jogos de grade) | P0 |
| Backend | **ADR** (Rapier proposto). Determinismo: spike #7. | P0 |

## 9. Input

| Item | API | Prioridade |
|---|---|---|
| Ações abstratas | `*.input.ts` → `defineInput({ jump: { type: 'button', keyboard, gamepad } })` | P0 |
| Dispositivos | teclado, mouse, gamepad, toque (botões virtuais via UI) | P0 (teclado/mouse/gamepad), P1 (toque) |
| Rebind pelo jogador | override salvo em `settings.save.ts` | P1 |
| Pointer lock | `pointerLock: true` | P0 |
| Input injetado | MCP `send_input`, testes `game.input.*` | P0 |
| Multi-jogador local | `inputOf(playerId)` com dispositivos atribuídos | P2 |

## 10. UI do jogo

| Item | API | Prioridade |
|---|---|---|
| Elementos | `UiText`, `UiButton`, `UiImage`, `UiSlider`, `UiToggle`, `UiTextField`, `UiSlot` | P0 (text/button/image), P1 (resto) |
| Layout | `UiAnchor`, `UiStack` (flex simplificado), `padding`, `gap` | P0 |
| Binding a estado | `bind: { entity, component }` + `text: (state) => ...` | P0 |
| Foco e navegação | `UiFocus`, teclado/gamepad nativos, ordem = ordem de spawn | P0 |
| Temas | `*.theme.ts` → cores, fontes, espaçamentos (padrão monocromático) | P1 |
| Fontes | `assets/fonts` + `.meta.json`; bitmap fonts para pixel art | P0 |
| Texto rico, scroll, listas virtuais | — | P2 |
| Testes | `game.ui.click(id)`, `game.ui.focused()`, `game.ui.value(id)` | P0 |
| Acessibilidade | tamanho de fonte escalável, contraste, legendas, navegação sem mouse | P1 |

## 11. Mundo, cenas e lógica

| Item | API | Prioridade |
|---|---|---|
| Entidades e componentes com schema | `defineComponent(id, { campo: t.* })` (RFC-001 §3) | P0 |
| Hierarquia | `spawnChild`, `entity.child('camera')`, transform relativo | P0 |
| Systems com stages | `defineSystem(id, { stage: 'fixedUpdate' \| 'postPhysics' \| 'update' \| 'render', after, before, every })` (RFC-001 §5) | P0 |
| Eventos e listeners | `defineEvent`, `defineListener` | P0 |
| Resources | `defineResource` com `ops`, `inspect`, `queries` | P0 |
| Cenas e transições | `scene.go(id, { params, delay })`, `scene.restart({ delay })`, `scene.next` (RFC-001 §9) | P0 |
| Prefabs | `definePrefab(id, params => componentes \| { components, children })` (RFC-001 §8) | P0 |
| Tempo | `ctx.time` (`tick`, `dt`, `elapsed`, `sinceLastRun`, em segundos), timers por tick | P0 |
| Aleatoriedade | `ctx.random` com seed (int, pick, id, shuffle) | P0 |
| Pausa de gameplay | `world.pause()` / `world.resume()`: congela simulação, `update` continua | P0 |
| Estados do jogo e escopo de vida | estados (menu, jogando, pausado) com `onEnter`/`onExit`; entidades presas a um estado ou cena somem ao sair (`spawn(id, comps, { scope })`). Contrato na #13 | **P0** |
| Máquina de estados (gameplay/IA/animação) | `*.fsm.ts` → `defineStateMachine`, estado em componente | P1 |
| Behavior trees / utility AI | game kit | P2 |
| Pathfinding | grid A* (P1), navmesh 3D (P2) | P1 / P2 |
| Workers | `*.worker.ts` → `defineWorker` | P1 |

## 12. Dados, save e localização

| Item | API / formato | Prioridade |
|---|---|---|
| Save | `*.save.ts` → `defineSave(id, { version, schema, migrations, storage })` | P0 |
| Storage | IndexedDB (browser), arquivo (Node), memória (testes), Cloud (futuro) | P0 / POST |
| Save corrompido | defaults + diagnóstico `save.corrupted`, nunca crash | P0 |
| Tabelas de dados | `assets/data/*.json|csv` + `*.data.ts` → `defineData('items', { schema })` tipado e validado | P1 |
| Localização | `assets/locales/*.json`, `t('menu.newGame')`, troca em runtime, pluralização | P1 |
| Configurações do jogador | `settings.save.ts` (volume, rebind, idioma, acessibilidade) | P1 |

## 13. Multiplayer

| Item | API | Prioridade |
|---|---|---|
| Rooms autoritativas | `*.room.ts` → `defineRoom` | P0 |
| Entrada do cliente | `*.client.ts` → `defineClient` | P0 |
| Autoridade por campo | `t.*({ net: 'server' | 'predicted' | 'local' })`, `visibility: 'owner'` | P0 |
| Predição/reconciliação/interpolação | `net: 'predicted'` em systems, `NetworkIdentity({ interpolate })` | P0 |
| Ops replicáveis em resources | `ops` + `net.predicted` | P1 |
| Interesse (AOI) | `interest: { radius }` | P1 |
| Servidor local (single-player) | `net.host({ local: true })` | P1 |
| Reconexão, versão de protocolo | `reconnect`, `protocolVersion` | P0 |
| Emulador de rede | testes `netTest` + `vibe dev --net-latency 120` | P0 |
| Transporte | WebSocket (P0), WebTransport/WebRTC (P2). **ADR** (Colyseus proposto como adapter, não decidido). | P0 |
| Lobby, matchmaking, party, chat | Game Cloud / kits | POST |

## 14. Ferramentas, observabilidade e testes

| Item | Como | Prioridade |
|---|---|---|
| Runtime Controller | start/pause/step/reset/observe | P0 |
| CLI para agentes | `vibe ... --json` versionado (ADR-0009) + queries custom de resources | P0 |
| Descoberta de comandos | `vibe help --tree --json`, `vibe help <comando> --json` (sai do registro de comandos) | **P0** |
| Modelo de erro | `{ code, message, expected, detail, hint, source }`, códigos fechados por comando; exceção não tratada em system "envenena" o world (sessão para e reporta, sem seguir com estado inconsistente) | **P0** |
| `revision` nas observações | toda leitura de sessão devolve `revision`; comando com revision velha falha (`session-revision-stale`) em vez de agir sobre outro estado | **P0** (RFC-003) |
| MCP | gerado do registro de comandos | P1 |
| Saída compacta | `--json` resumido com orçamento de tamanho; `--detail` para o relatório completo | P1 |
| Recibos | cada chamada da CLI grava argumentos, resultado e artefatos em `.vibe/receipts/` | P1 |
| `vibe verify` | falha com canvas vazio, erro de console ou world envenenado; mínimo do `gameTest.render` | P1 |
| Skills por subsistema | `vibe skill install` copia skills (física, UI, rede, animação...) para o projeto; o `AGENTS.md` fica curto e aponta para elas | P1 |
| Testes | `test`, `gameTest`, `gameTest.render`, `netTest`, `perfTest`, replay | P0 (test/gameTest/replay), P1 (resto) |
| Gravação de inputs | F9 no `vibe dev`, `capture_trace` no MCP | P0 |
| Debug draw | `debug.line/box/text` (colisores, raycasts) visível no preview, ignorado em build | P1 |
| Inspector read-only | painel no preview | P1 |
| Métricas | tick p50/p95, fps, memória, entidades, rede, `metrics.record()` custom | P0 |
| Profiler | tempo por system, por frame | P1 |
| Logs estruturados | `log.info('x', { data })` → ndjson com tick e entidade | P0 |
| Diagnósticos | erros com arquivo/linha/entidade/system | P0 |

## 15. Build, plataformas e distribuição

| Item | Como | Prioridade |
|---|---|---|
| Web client | `vibe build web` → `dist/client` estático + manifest | P0 |
| Servidor | `vibe build server` → `dist/server` Node | P0 |
| Checagens | fronteira client/server, secrets, assets ausentes | P0 |
| PWA / offline | manifest + service worker opcional | P2 |
| Desktop (Win/macOS/Linux) | empacotar build web | POST |
| Mobile | empacotar build web | POST |
| Console | — | POST |

## 16. Extensibilidade

| Item | Como | Prioridade |
|---|---|---|
| Game kits (pacotes npm) | `defineGameKit({ components, systems, templates })` | P2 |
| Adapters de renderer/física/rede | interfaces internas; jogo não importa a lib | P0 (interno) |
| Plugins reversíveis | `definePlugin({ install, dispose })`: tudo que um plugin registra (systems, componentes, recursos) sai no `dispose`; base do HMR seguro e dos kits | P1 |
| Escape hatch | acesso ao objeto nativo do adapter (`render.native()`), marcado instável | P1 |
| Marketplace | — | POST |

---

## 17. Geração de assets com IA (RFC-005, PROPOSTO)

Detalhes: `ai-asset-generation.md`. É autoria, não runtime: gera arquivos em `assets/`, que vão para o Git com proveniência.

| Item | API / formato | Prioridade |
|---|---|---|
| CLI | `vibe gen sprite\|image\|texture\|model\|sfx\|music\|voice "<prompt>" --style --out` | P1 |
| Proveniência | `.meta.json > generated` (provedor, modelo, prompt, estilo, seed, custo, licença) | P0 (campo reservado em #15) |
| Estilos | `*.style.ts` → `defineAssetStyle(id, { prompt, negative, palette, reference })` | P1 |
| Provedores | `defineAssetProvider(id, { kinds, estimate, generate, license })`, um pacote por provedor | P1 |
| 3D em etapas | conceitos (imagem) → `vibe gen pick` → imagem → 3D; `--from <imagem>`, `--direct`, jobs em `.vibe/gen/` | P1 |
| Pós-processamento | fatiar sprites, paleta, tile, decimar e normalizar GLB, normalizar e fazer loop de áudio | P1 |
| Sem chave | provedor `placeholder` offline | P1 |
| Custo e permissão | `budget`, `--dry-run`, capability `generate:assets` | P1 |
| Variantes, regenerar, licenças | `vibe gen variants\|regenerate\|list\|licenses` | P2 |

## Decisões abertas que este mapa depende (ADRs a escrever)

1. Renderer 2D e 3D (spikes #5, #6).
2. Física e determinismo (spike #7).
3. Linguagem de shader custom (WGSL / nós em TS / GLSL). → ADR-0010 (Proposta, #125).
4. Transporte e biblioteca de rede.
5. Compressão de texturas e malhas no build (KTX2/Basis, Draco/Meshopt): custo de tooling vs tamanho.
6. Formato de tabelas de dados (`*.data.ts` + JSON/CSV).
