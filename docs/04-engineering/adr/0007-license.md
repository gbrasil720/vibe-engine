# ADR-0007 — Licença

- **Data:** 2026-11-30
- **Status:** ACEITO
- **Issue:** #9

## Decisão

Engine, CLI, templates e exemplos: licença dupla **MIT OR Apache-2.0** (`LICENSE-MIT`, `LICENSE-APACHE`). Quem usa escolhe qualquer uma das duas. Contribuições entram nos mesmos termos.

## Por quê

- Permissiva: qualquer pessoa pode fazer e vender jogos, inclusive fechados, sem royalties. Requisito para uma engine aberta ser adotada.
- MIT é curta e familiar; Apache-2.0 acrescenta concessão explícita de patentes e proteção contra litígio de patente. A dupla dá as duas coisas sem obrigar ninguém a aceitar a Apache.
- Padrão de engines e ecossistemas abertos comparáveis (Bevy e grande parte do ecossistema Rust usam a mesma dupla; Godot usa MIT).

## Alternativas descartadas

- **Só MIT:** sem concessão de patentes.
- **MPL-2.0 / LGPL:** copyleft por arquivo/biblioteca afasta estúdios e complica bundling na Web.
- **Licença com royalty ou source-available:** contradiz "engine e CLI abertas" (CLAUDE.md).

## Fora do escopo

Game Cloud (serviço hospedado, opcional) pode ter termos próprios; decisão futura. Assets de terceiros em exemplos devem ter licença compatível e estar listados.
