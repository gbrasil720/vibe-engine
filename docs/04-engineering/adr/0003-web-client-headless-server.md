# ADR-0003 — Build Web separado do servidor Node headless

- **Data:** 2026-11-29
- **Status:** ACEITO (direção); toolchain exata PROPOSTA
- **Decisão:** primeira exportação client Web (HTML/JS/WASM/assets) por CLI; em multiplayer gera server bundle Node separado; código de cliente, servidor e shared tem fronteiras verificáveis.
- **Consequências:** cada build possui manifest e protocol version; nenhuma secret/regra server-only no bundle; exportação e self-host independentes de Game Cloud.
- **Validação:** browser smoke test, servidor headless, test client/server e snapshot de artifact manifest.
