# Game Systems, Components, Templates e Extensões

**Visão confirmada:** oferecer sistemas reutilizáveis prontos em TypeScript e editáveis para não recriar gameplay e backend. Diferenciar **engine primitives** (render, physics, input, entity) de **game systems** (inventory, quests, health, combat, dialogue, camera controller, multiplayer lobby).

## Taxonomia

| Categoria | Componentes/sistemas |
|---|---|
| Gameplay básico | Health, Damage, CharacterController2D/3D, Inventory, Item, Quest, Dialogue, Save |
| Rendering/UI | Camera, Sprite, Mesh, Animator, Canvas UI, Text, HUD, Particle |
| Física | RigidBody2D/3D, Collider, Raycast, Trigger, Vehicle (futuro) |
| Networking | NetworkIdentity, NetworkTransform, NetworkInput, NetworkAnimator, Room, Lobby |
| Social | Friends UI, Party UI, Chat UI, Invite Widget |
| Cloud | Auth, Database, Saves, Leaderboards, Analytics |
| Tooling | test helper, replay schema, debugging instrumentation |

## Templates oficiais

- `blank-2d`: world, input, camera e render.
- `2d-platformer`: controller, pulo, colisão, inimigo e teste de movimento.
- `3d-arena`: GLB, physics, TPS/FPS camera, movement e HUD.
- `network-arena`: room, 2 players, prediction/reconciliation e testes de latência.
- `topdown-rpg`: inventories, dialogue, quests; posterior.
- `turnbased`: actions/turn validation; posterior.

## Contrato de pacote ilustrativo

```ts
import { defineGameKit } from '@vibe-engine/engine';
export default defineGameKit({
  id: '@vibe-engine/kit-inventory', version: '0.1.0',
  components: [InventoryComponent, ItemComponent],
  systems: [InventorySystem, InventoryPersistence],
  permissions: ['local-storage'],
  templates: ['basic-inventory'],
});
```

A engine registra schemas de componentes para API, TypeScript autocomplete, MCP introspection e teste. Packages vêm com docs, versões, peer dependencies, exemplo executável e testes. Plugin marketplace futuro exige revisão de supply chain, execução isolada, licença e transparência de permissões.

## MVP de sistemas

CharacterController 2D/3D, Physics, Input Actions, Camera, Sprite/Mesh, Audio básico, HUD simples, NetworkIdentity + NetworkController e testes oficiais. Inventário, quests, diálogo, chat UI e serviços Cloud são prioridade posterior, sem removê-los do roadmap.
