# RFC-004 — Multiplayer, Server Runtime & Netcode

**Visão confirmada:** multiplayer é capacidade nativa completa: server creation, rooms, matchmaking, lobby, state replication, prediction, reconciliation, interpolation, interest management, reconnection e testes. **Não** assumir que uma estratégia serve para jogos FPS, cartas, corrida, RPG e MMO. Colyseus é **candidato de adapter**, não API pública obrigatória.

## Camadas

1. **Game Transport:** inicialmente WebSocket para browsers, com interface para outras opções futuras (WebRTC/UDP conforme target).
2. **Room Lifecycle:** instance management, join/leave, ownership, auth admission token, capacity, reconnection, shutdown/draining.
3. **State Replication:** schemas tipados, snapshots/deltas, per-client visibility, tick IDs, baselines, serializers, bandwidth budgets.
4. **Netcode:** input buffer, client prediction, authoritative reconciliation, interpolation/extrapolation controlada, lag compensation, rollback apenas onde apropriado.
5. **Matchmaking:** filas, região, skill, parties, capacity allocator e version routing.
6. **Social:** players/friends/presence/chat/parties independentes da simulação.
7. **Fleet:** game server containers, várias rooms por processo quando viável, autoscaling e observability.
8. **Agent QA:** sessão multi-client, network emulator, divergence detector, perf metrics.

## Perfis por gênero

| Perfil | Exemplos | Particularidade |
|---|---|---|
| `realtime-authoritative` | FPS, arena, plataforma PvP | prediction/reconciliation e hitscan lag compensation específico |
| `realtime-casual` | co-op, party games | replication simples e interpolation |
| `turnbased` | cartas, xadrez | commands validados e estado por turno, sem prediction de física |
| `lockstep` | alguns RTS | inputs no tick + sim deterministic; exige validação forte |
| `persistent-world` | mundos RPG/MMO | AOI/zones/persistence/migration complexos; fora do MVP |

## Client prediction / reconciliation

- `InputCommand { seq, tick, move, actions }`; client registra, simula localmente e envia.
- Server valida bounds, rate-limits e sequência, simula um fixed tick autoritativo.
- Server emite `{ ackSeq, tick, authoritativeState }` e snapshots relevantes.
- Cliente substitui estado previsto pelo oficial, reaplica inputs posteriores ao `ackSeq`, suaviza correções visuais.
- Outros jogadores são interpolados entre snapshots recebidos; networking não deve teletransportar sem política de correção.
- Health, hits, score, inventory economic persistente e results são server-only-authoritative, nunca crédito concedido por cliente.

## Código ilustrativo

```ts
import { defineRoom, networkProfile } from '@vibe-engine/engine/net';

export const ArenaRoom = defineRoom({
  id: 'arena', maxPlayers: 8,
  profile: networkProfile('realtime-authoritative', {
    tickRate: 30, snapshotRate: 15, prediction: true,
    reconciliation: true, interpolation: true,
  }),
  onJoin(ctx, player) {
    ctx.spawn('player', { ownerId: player.id, position: ctx.spawns.next() });
  },
  onInput(ctx, player, input) {
    ctx.validateAndApplyMovement(player, input);
  },
});
```

SDK externo não deve obrigar developer a importar Colyseus diretamente. Essa API é proposta; ainda não existe.

## Multiplayer Lab / agente testador

O runner inicia **1 servidor headless + 2 clientes**, define RTT/jitter/loss e inspeciona state client/server. Testes:

- player1 entra, player2 entra, ambos recebem `NetworkIdentity` e spawn válido;
- player1 move; server confirma; player2 observa posição remota interpolada;
- client prediction não bloqueia esperando server; drift converge após ACK;
- tentativa de cliente aumentar score/health é rejeitada;
- desconexão/reconexão conforme grace period; falha segura fora da janela;
- vários rooms e bots sintéticos, tick CPU/memory, bytes/client, p95 tick e packet queue;
- version mismatch recusa join com erro acionável.

**Não inventar metas** como 200 jogadores/processo ou 120 FPS em qualquer máquina; medir por cenário. Mínimo inicial: duas instâncias estáveis em uma arena simples.

## Headless fleet e Cloud

Um container por build/versão de jogo pode hospedar múltiplas rooms; room por processo para workloads grandes. Control Plane publica artifacts, aloca região/worker e emite token; data plane executa simulação. Redis pode coordenar descoberta; Postgres mantém dados persistentes de jogo sem writes de posição por tick. Game Cloud opcional; servidor local/self-host deve continuar suportado. Segurança: sandbox/process isolation por deploy, quotas, secrets separados, logs por tenant, draining na atualização e rollback.

## Dependências e riscos a validar

Browser transport (latência e confiabilidade), physics determinism client-server, servidor tick vs snapshot, pace de input, replay semantics, payload binary, delta baseline invalidation, interest management, rollback/hit-reg, versioning, cloud region and allocator. Nenhum protocolo universal foi confirmado neste chat.
