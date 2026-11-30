# Game Cloud & Social — visão completa, execução futura

**Status:** visão de produto confirmada; implementação pós-MVP, exceto uma integração mínima de servidor local. O Game Cloud é opcional e a engine/CLI/exportação funcionam em self-host.

## Serviços propostos

- **Developer Control Plane:** organizações, projetos, membros, billing, environments, deploys, artifacts, logs.
- **Game Server Fleet:** allocator, regions, containers isolados, scaling, room routing e server health.
- **Player Auth:** guest, email e provedores sociais; game-scoped player IDs inicialmente.
- **Game Database:** coleções versionadas, tipos TS, permissões e server functions validadas.
- **Cloud Saves:** por jogador/slot/versão, conflict resolution e migration.
- **Leaderboards:** rankings/temporadas com anti-tamper e write authority server-side.
- **Matchmaking:** filas e tickets de party, critérios por gênero/região/rank.
- **Presence/Friends:** requests, blocks, lista e online status.
- **Chat/Parties:** mensagens e convites fora da Room, moderação, rate limits, report/mute.
- **Analytics/Storage/Hosting:** eventos, performance, game client CDN e assets.

## Fluxo match

Client login → matchmaking ticket → room compatible ou allocator → process e room versionada → join admission token → authoritative game server → resultados validados → leaderboard/save. Lobby/chat/presence operam em serviços separados da simulação. Não gravar posições de cada frame no SQL.

## API SDK ilustrativa

```ts
import { gameCloud } from '@vibe-engine/cloud';
const player = await gameCloud.auth.signInGuest();
await gameCloud.saves.set('campaign', { level: 3, inventory: ['sword'] });
const save = await gameCloud.saves.get('campaign');
const party = await gameCloud.parties.create({ maxPlayers: 4 });
await party.invite('friend-player-id');
await gameCloud.matchmaking.joinQueue({ queue: 'ranked-2v2', partyId: party.id });
await gameCloud.chat.send({ channel: 'party', channelId: party.id, message: 'Bora jogar!' });
```

API somente conceitual. Dados econômicos, scores, inventories compartilhados e resultados competitivos devem ter **write authority no backend ou servidor de jogo**, não uma mutação irrestrita do cliente.

## Infra inicial proposta

Monólito modular Node/TS para Control Plane, Postgres, Redis e S3/R2; worker de build isolado; game server fleet separada que executa código de terceiros, quotas por CPU/RAM/network. VPS/Docker no laboratório, arquitetura preparada para escalonamento sem forçar microserviços imediatamente. Deploy com `buildId`, `gitCommit`, `protocolVersion`, migrations compatíveis e draining de Rooms. Segredos no secret store; jamais no bundle client.

## Política social e privacidade

ID de jogador por game e opt-in para relações cross-game no futuro. Friends/block/report, limites anti-spam, moderação e retenção definidos formalmente. Chat de crianças/adolescentes exige política adicional e avaliação legal. Privacy-by-design, minimização de dados e controles de acesso são requisitos mesmo no beta.
