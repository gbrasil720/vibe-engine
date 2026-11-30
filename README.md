# Studio Engine — Handoff para Claude Code · v0.2

**Atualizado em 29 de novembro de 2026.** Pacote integral de planejamento e referências para uma game engine de verdade, TypeScript/open source, agora **100% code-first, headless-first e AI-native**. O diferencial estratégico é o **Agent Runtime** que dá à IA condições de criar/rodar/jogar/testar/depurar/compilar jogos 2D/3D/multiplayer por código. A interface visual passa a priorizar preview/observability; editor de cenas Unity-like fica para uma fase posterior.

**IMPORTANTE:** isto é um **pacote de documentação e handoff**, não a engine executável. Snippets em `examples/` e nos RFCs ilustram APIs desejadas, ainda não implementadas. O nome “Studio” é placeholder.

## Comece aqui

1. Leia `CLAUDE.md`.
2. Leia `docs/README.md` e os RFCs prioritários.
3. Consulte `STUDIO_MASTER_HANDOFF.md` para todo o histórico, justificativas, exemplos e decisões.
4. Abra `assets/referencia-aprovada-layout.jpg`: direção visual aprovada. As telas em `assets/tela-*.png` são mockups conceituais da mesma linguagem.
5. Cole `PROMPT_PARA_CLAUDE.txt` na primeira conversa com Claude ou deixe `CLAUDE.md` no repositório do Claude Code.

## Conteúdo

- `STUDIO_MASTER_HANDOFF.md`: contexto consolidado v0.2, com histórico v0.1 e todas as decisões.
- `STUDIO_MASTER_HANDOFF.pdf` / `.docx`: versão para leitura e edição.
- `CLAUDE.md`: instruções para agente.
- `PROMPT_PARA_CLAUDE.txt`: prompt pronto para iniciar.
- `docs/01-product`: Product Vision/PRD.
- `docs/02-design`: UX, design system, referência de interface.
- `docs/03-architecture`: overview, core, Agent Runtime, protocolo, multiplayer, Cloud, Git, game systems, build.
- `docs/04-engineering`: fases, acceptance tests, ADRs.
- `examples`: exemplos de API **conceitual** 2D, 3D, multiplayer e testing.
- `assets`: referência aprovada + três telas individuais.
- `archive`: handoff original de 11/11 para rastreabilidade, não versão atual.

## Escopo atual x visão futura

**Agora:** CLI, game core, dois runtimes 2D e 3D, preview, Agent Runtime com tools/playtests, Git e build Web; multiplayer de duas instâncias como slice.

**Depois:** cloud backend pronto, autoscaling de servidores, multiplayer presets avançados, friends/chat/parties, marketplace, app desktop completo, editor visual sofisticado e builds multiplataforma.

**Regra:** nunca transformar uma proposta técnica em decisão fechada sem spike/ADR; sempre testar comportamentos reais. Nenhum cronograma ou preço foi aprovado.

## Licença

Licença dupla, à escolha de quem usa: [MIT](LICENSE-MIT) ou [Apache-2.0](LICENSE-APACHE) (`MIT OR Apache-2.0`). Contribuições enviadas ao projeto são licenciadas nos mesmos termos, salvo indicação explícita em contrário. Decisão em `docs/04-engineering/adr/0007-license.md`.
