# RFC-001 — Engine Core, Scenes, Runtime 2D e 3D

**Status:** PROPOSTO, ainda não implementado. Contratos do produto: TypeScript, cenas por código, headless, 2D e 3D sem dependência de editor.

## World model

- `World`: ciclo de vida e relógio da simulação, armazenamento ECS e eventos.
- `Entity`: identidade estável, parent/children, composição de componentes.
- `Component`: dados tipados, schema, defaults, versão e tags de autoridade/rede.
- `System`: queries e prioridades do scheduler; side effects explícitos.
- `Scene`: entrada TS executável que descreve entidades, recursos e settings.
- `Prefab`: factory TypeScript reutilizável, com overrides e parâmetros.
- `Assets`: IDs lógicos e hashes, caminhos no projeto, import pipeline por target.

**Scheduler:** boot → input → fixed update (pre-physics/physics/gameplay) → snapshot/replication → variable update → render → teardown. Clock virtual `step(N)` e reset por seed para reproduzir testes. Não rodar física em timestep variável.

## Código conceitual: criar cena 3D

```ts
import { scene, entity, c } from '@studio/engine';

export default scene({
  id: 'arena', dimension: '3d',
  entities: [
    entity('floor', [
      c.transform3D({ position: [0, -0.5, 0] }),
      c.mesh({ primitive: 'box', size: [24, 1, 24] }),
      c.collider3D({ shape: 'box', size: [24, 1, 24] }),
    ]),
    entity('player', [
      c.transform3D({ position: [0, 2, 0] }),
      c.mesh({ asset: 'assets/player.glb' }),
      c.characterController3D({ speed: 6, jump: 7 }),
      c.input({ actionMap: 'player' }),
    ]),
    entity('camera', [
      c.transform3D({ position: [0, 4, -9] }),
      c.camera3D({ fov: 65, target: 'player' }),
    ]),
  ],
});
```

APIs acima são **ideais de DX**; nomes e tipos não foram implementados.

## Código conceitual: system de health

```ts
import { defineSystem } from '@studio/engine';

export const RegenSystem = defineSystem({
  id: 'health.regen', stage: 'fixedUpdate', query: ['Health'],
  update(world, dt) {
    for (const [id, h] of world.query('Health')) {
      world.set(id, 'Health', { ...h,
        current: Math.min(h.max, h.current + h.regen * dt),
      });
    }
  },
});
```

## 2D/3D boundary

2D e 3D compartilham ECS, scene lifecycle, input actions, events, systems, asset registry, CLI/MCP, test runner e rede. Transform2D (`x,y,rotation`) e Transform3D (vec3 + quaternion) são componentes distintos. Adapters PixiJS/Babylon.js e Rapier 2D/3D são **propostas**, não escolhas benchmarkadas. O server headless só executa simulação/regra e física necessária, sem canvas, GPU ou DOM.

**Validação 2D:** sprite, camera, keyboard, simple collision, gravity, tilemap inicial e animação. **Validação 3D:** GLB/glTF, mesh, material, camera, lighting, rigidbody, collider, raycast e personagem movível. Não prometer shaders avançados, terrain streaming, navmesh completo ou nível AAA no MVP.

## Inspectability como contrato de Core

`world.snapshot({ entityIds, componentTypes, depth })`, `world.getEvents(sinceFrame)`, `world.getSystems()`, `world.getDiagnostics()` com schema tipado e limites de payload; IDs declarativos estáveis para cruzar stack trace/scene/log e screenshot. Política de telemetria `disabled/basic/debug/full` para reduzir overhead.

## Determinismo e HMR

Resultados reproduzíveis exigem seed, fixed timestep, ordem estável de queries, controle de input e compatibilidade de física. Mesmo usando bibliotecas WASM, **não presumir determinismo universal** sem testes. HMR segura preserva estado somente com migração/contrato válido; caso contrário reinicia sessão de forma explícita e informa ao agente.

## Critérios de aceite

1. Mundo 2D jogável por TS e build web; mundo 3D jogável por TS com GLB + colisor.
2. Headless Node sem import de DOM/render/UI.
3. `pause/step/reset/observe` gera estado coerente e filtrável.
4. IDs estáveis e validadores de referência; erros apontam arquivo/entidade/sistema.
5. Simulação controlada produz mesmo snapshot sob mesmas condições (dentro do contrato documentado).
6. Sem editor de cena, inspector mutável ou Electron necessários para qualquer teste.

## Implementado até agora (2026-11-30)

`@vibe-engine/core` (`packages/core/src/world.ts`) contém um `World` headless mínimo, prova do gate da Fase 0 (#8):

- `new World({ tickRate })`, `spawn(id, components)`, `despawn`, `get`, `set`, `query(...components)` em ordem de spawn, `addSystem({ id, update(world, dt) })`, `emit(name, payload)`, `step(frames)`, `observe({ entityIds, sinceFrame })`.
- O World só avança via `step()`; pause/resume ficam no Runtime Controller (Fase 2).
- Componentes são objetos simples indexados por nome (string), sem schema. Não há scheduler por stages, scenes, prefabs nem assets ainda. Isso difere dos snippets acima (`defineSystem`, `scene()`, `c.*`) e será definido na RFC-001 detalhada (#2).
