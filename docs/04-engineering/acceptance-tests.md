# Acceptance Tests, Quality Gates e Observabilidade

## POC-A: Scriptable 2D

- CLI cria template e inicializa preview localhost.
- Input move personagem e executa jump/collision com estado queryable.
- `game.step(60)` avança exatamente 60 fixed ticks em sessão pausada.
- `entity.inspect` retorna player ID, transform e estado de grounded.
- Testes com mesma seed/input produzem snapshots equivalentes no ambiente suportado.
- Build Web carregado em navegador limpo oferece mesmo gameplay esperado.

## POC-B: Scriptable 3D

- Cria arena e jogador usando TS; importa GLB; mostra câmera/luz/mesh e física.
- Agente inicia sessão, injeta movimento/jump, observa transform e colisão.
- Screenshot de backend gráfico gera PNG de frame específico e passa assert visual com tolerância configurada.
- Headless Node executa simulação sem canvas; não exigir screenshot em headless puro.
- Build Web renderiza assets com path/hash correto e não vaza secrets/server code.

## POC-C: Agent Runtime

- MCP client externo consegue listar project/cenas, start session, send input, inspect state, capture e stop.
- Execução tem runId, sessionId, status, steps, tools usadas e artifacts.
- Falha de TS compila com source path e linha; agente vê diagnóstico.
- Test runner gera JSON com pass/fail, traces e screenshots; `retry` não duplica processos zumbis.
- Policy bloqueia tool não autorizada (escrita fora repo, cloud publish, install package) e registra motivo.
- O fluxo completo funciona sem UI desktop.

## POC-D: Multiplayer Arena

- Server headless mais dois clientes; cada jogador vê os dois personagens.
- Inputs têm sequence/ACK; server mantém posição authoritative.
- Com RTT simulado, predição local reage antes de resposta do servidor; reconciliation converge dentro da tolerância definida para o teste.
- Snapshot do cliente remoto é suavizado por interpolation.
- Cliente envia `setHealth(9999)`/score falso e servidor rejeita.
- Reconnect com token válido funciona dentro de janela configurada; token inválido é rejeitado.
- Stress/loss/jitter registra tick p95, memória, bytes/client e correções de posição.
- Build client incompatível com server retorna incompatibilidade explícita.

## POC-E: Build/Git/Distribuição

- `engine build --target web` funciona sem Studio e gera artefatos estáticos.
- `engine build --target server` gera app Node isolado; sem DOM/render import no server.
- Manifest tem engineVersion, gitCommit, protocolVersion, buildId e hashes de assets.
- CI reconstrói artifacts a partir do commit e lockfile; tolerâncias de reproducibility documentadas.
- Não comitar `.env`, cache, logs/trace enormes, `dist` gerado por default.
- Self-host demonstrado sem exigir conta Game Cloud.

## Determinismo da física (#7): medido

`node scripts/determinism.ts [--runs N] [--frames F]` roda a mesma simulação, com a mesma seed (1) e o mesmo roteiro de inputs, N vezes no Node e N vezes num Chromium sem janela (o Playwright da CLI, o mesmo do `vibe screenshot`), e compara o hash do estado final. Falha se, num caso, aparecer mais de um hash (entre execuções ou entre Node e Chromium). O CI roda com `--runs 3`.

Casos:

- `spike-2d` e `spike-3d`: Rapier direto (`spikes/*/src/sim.ts`), hash FNV-1a do JSON do snapshot.
- `platformer-2d/level-1` e `arena-3d/arena`: cena do template pelo World da engine (`openScene` no Node, `?vibe-agent` + `__vibe.advance` no browser), inputs fixos agendados por tick (`world.input.schedule`), `world.hash()`.

| Ambiente | N × ticks | spike-2d | spike-3d | platformer-2d/level-1 | arena-3d/arena |
|---|---|---|---|---|---|
| macOS 27.2.1 arm64, Node 24.18.0 | 5 × 600 | `ba411ebd` | `745ddbc5` | `d3ca916b` | `d9c47c48` |
| macOS 27.2.1 arm64, Chromium 159.0.8154.6 (headless shell, Playwright 1.65.1) | 5 × 600 | `ba411ebd` | `745ddbc5` | `d3ca916b` | `d9c47c48` |
| macOS 27.2.1 arm64, Node 24.18.0 | 5 × 3600 | `21382622` | `ac780004` | `1d3dbb90` | `b91a6916` |
| macOS 27.2.1 arm64, Chromium 159.0.8154.6 | 5 × 3600 | `21382622` | `ac780004` | `1d3dbb90` | `b91a6916` |
| Linux x86_64 (GitHub Actions, ubuntu-26.04), Node 24.22.3 | 3 × 600 | `ba411ebd` | `745ddbc5` | `d3ca916b` | `d9c47c48` |
| Linux x86_64 (GitHub Actions, ubuntu-26.04), Chromium 159.0.8154.6 (headless shell) | 3 × 600 | `ba411ebd` | `745ddbc5` | `d3ca916b` | `d9c47c48` |

Medido em 2026-12-01 (Linux: run 46655898824 do CI, PR #165), Rapier `-deterministic-compat` 0.21.0, Vite 8.4.0, engine em `17aec2e` (main). Os hashes dos templates mudam sempre que a cena, os sistemas ou os inputs do script mudam; por isso o script compara ambientes entre si e não fixa hash. Os spikes continuam com hash fixo no CI (`EXPECT_HASH`), o que compara plataformas diferentes.

Limitações (o que **não** foi medido ou não está garantido):

- **Só V8.** Node e Chromium usam o mesmo motor JS. Firefox (SpiderMonkey) e Safari (JavaScriptCore) não foram testados. A física roda em WASM (build `deterministic` do Rapier), mas a lógica de jogo é JS: os templates usam `Math.sin`, `Math.cos`, `Math.atan2` (ex.: `player-controller.system.ts` do arena-3d, `gun.system.ts` do platformer) e `packages/2d`/`3d` usam funções transcendentais em `query.ts`. A especificação do JS não exige o mesmo resultado bit a bit nessas funções entre motores, então hash igual em outro motor não está garantido.
- **Plataformas.** Medido em macOS arm64 e Linux x86_64, Node e Chromium: os mesmos hashes nas duas arquiteturas (600 ticks; 3600 só no macOS). Windows, Android/iOS e o Chrome completo (só o headless shell do Playwright) não foram medidos.
- **Versões.** Hash igual vale para a mesma versão de engine, Rapier e template. Atualizar o Rapier (ou o V8, em tese) pode mudar o estado; os replays devem gravar as versões.
- **Cenário.** 600 e 3600 ticks, um jogador, poucas dezenas de corpos. Cenas grandes, muitos contatos simultâneos e partidas longas não foram medidas.
- **Só estado, não pixels.** O hash cobre o World/snapshot. A imagem renderizada (GPU, antialias, fontes) varia entre máquinas; para isso, `vibe screenshot --compare` com tolerância.
- **Rede fora.** Multiplayer (ordem de chegada de pacotes, predição/reconciliação) não entra neste teste; ali o servidor é a autoridade.

## Observabilidade mínima

- Sim ticks e fps separados, total entity/system counts, tempo por system, uso de memória por processo e logs estruturados.
- Physics event trace com entity IDs e contacts; asset import errors com source path.
- Net metrics: RTT/jitter, input queue, ackSeq, correction distance, snapshot bytes, player count, roomId/version.
- Test run artifacts indexados por commit/build/run/session para comparação histórica.

## Riscos a não esconder

Physics float determinism, GPU screenshot variance, browser input timing, render backend fallback, plugin supply chain, code isolation e multiplayer latency em condições adversas. Não prometer estado “testado” quando só passou em testes estáticos; não prometer suporte genérico a qualquer jogo com presets.
