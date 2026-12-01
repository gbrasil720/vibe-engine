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
- O fluxo completo funciona sem UI desktop (loop altera → testa → falha → corrige → reexecuta: `demo-gate.md`, no `pnpm check`).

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

## Observabilidade mínima

- Sim ticks e fps separados, total entity/system counts, tempo por system, uso de memória por processo e logs estruturados.
- Physics event trace com entity IDs e contacts; asset import errors com source path.
- Net metrics: RTT/jitter, input queue, ackSeq, correction distance, snapshot bytes, player count, roomId/version.
- Test run artifacts indexados por commit/build/run/session para comparação histórica.

## Riscos a não esconder

Physics float determinism, GPU screenshot variance, browser input timing, render backend fallback, plugin supply chain, code isolation e multiplayer latency em condições adversas. Não prometer estado “testado” quando só passou em testes estáticos; não prometer suporte genérico a qualquer jogo com presets.
