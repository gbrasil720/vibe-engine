# Git-native Project Format & Workflow

**Decisão confirmada:** código, cenas, configs, testes, sistemas e propriedades devem ser versionáveis via Git/GitHub. GitHub é integração opcional, não servidor obrigatório. Git versiona o **projeto**, não os saves do jogador nem todas as telemetrias e artifacts pesados.

## Estrutura de jogo desejada

```text
my-game/
├── .gitignore
├── .gitattributes
├── package.json
├── pnpm-lock.yaml
├── game.config.ts
├── engine.lock.json
├── src/
│   ├── client/
│   ├── server/
│   └── shared/
├── scenes/Arena.scene.ts
├── prefabs/Player.prefab.ts
├── assets/models/player.glb
├── assets/models/player.glb.meta.json
├── tests/gameplay.test.ts
└── .engine/cache/  # ignorado
```

**Code-first:** cenas TS são funções e módulos arbitrários, logo o Studio **não promete rewrite AST bidirecional** na primeira fase. Inspector/Hierarchy read-only obtidos por introspecção do mundo instanciado. JSON e outros recursos textuais podem existir para datasets grandes/tilemaps, mas não substituir a programabilidade por UI como fonte da verdade.

## IDs e assets

Entidade: ID declarativo estável para inspeção/replay/refs, único no contexto de scene/instance. Assets com ID em `.meta` + hash de conteúdo; rename/move não altera identidade. Build gera manifests com hash. Migrations só quando modelos serializados reais precisarem, sem adicionar pipeline pesado de scene editor no MVP.

## `.gitignore` proposto

```gitignore
node_modules/
.engine/cache/
.engine/tmp/
dist/
coverage/
*.log
.env
.env.*
!.env.example
```

## Git LFS proposto

Modelos 3D grandes, texturas e áudio binário podem usar Git LFS, levando em conta limites e custo do hosting. Git repo não deve carregar binários gerados que possam ser reconstruídos; lockfile e `.meta` ficam versionados.

## Ciclo de agente + Git

1. Salvar baseline commit ou usar worktree isolada.
2. Agente modifica TS/scenes/tests/assets com write permissions explícitas.
3. Executa typecheck, test, replay e build; registra artifacts associados a SHA.
4. Mostra diff com semântica de jogo (arquivos + preview/snapshot) sem requerer editor visual.
5. Humano aprova merge ou reverte; commits claros e assinaturas opcionais.
6. Duas execuções paralelas usam worktrees distintas; resolver conflitos sem sobrescrever mudanças silenciosamente.

**Importante:** Git diff em cenas TS continua textual, embora o Studio futuro possa usar um viewer visual baseado em snapshots. Git LFS não resolve sozinho colaboração simultânea com assets binários; avaliar locks para projetos maiores.
