# ADR-0002 — Núcleo independente 2D/3D

- **Data:** 2026-11-29
- **Status:** ACEITO (objetivo arquitetural), implementação PROPOSTA
- **Decisão:** ECS, scene graph, scheduler, session control, build/MCP e netcode compartilham contratos; render e physics ficam em adapters próprios 2D/3D; world headless sem GPU.
- **Propostas a validar:** PixiJS 2D, Babylon.js 3D, Rapier 2D/3D. Não tornar esses nomes parte do contrato público da engine.
- **Condição de aceitação:** jogo 2D e arena 3D funcionam por TS/CLI e são inspecionáveis pelo mesmo protocolo; servidor de testes roda sem renderer.
