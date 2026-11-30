# Panorama: outras engines e onde a vibe-engine se diferencia

**Atualizado em 2026-11-30.** Comparação feita para decidir prioridades, não para marketing. Tudo sobre outros projetos vem da documentação e do código público deles, e pode mudar.

## Resumo

| | Phaser | Godot | ForgeAX | vibe-engine |
|---|---|---|---|---|
| Linguagem | JS/TS | GDScript/C# | TS | TS |
| Fluxo principal | código, 2D | editor | CLI para agentes | CLI para agentes, headless |
| 3D | não | sim | sim, renderer WebGPU próprio | sim, Babylon atrás de adapter |
| Simulação determinística com replay de input | não | não | tick fixo e RNG com seed; replay é de frames de render | **sim (núcleo do produto)** |
| Testes de gameplay | por conta do jogo | GUT/plugins | jogando num Chromium real (Playwright) | **`gameTest` headless por tick, hash, replay de partida** |
| Multiplayer | não | APIs de rede de baixo nível | servidor autoritativo, replicação delta | **autoritativo com predição e reconciliação, `netTest`** |
| Assets com IA generativa | não | não | não (assets procedurais em TS) | **`vibe gen` (planejado)** |

## ForgeAX

Projeto mais próximo do nosso (https://github.com/ForgeAX/forgeax-engine, Apache-2.0, desde 15/10/2026). TypeScript, ECS, Rapier, CLI-first com JSON, skills para agentes, Web e várias plataformas. Já tem jogos 3D publicados.

**Onde eles estão à frente, e não vamos competir:** renderer WebGPU de alto nível (GI, SSR, TAA, volumétricos), VFX compilado para GPU, kernel de modelagem estilo CAD, camada de compatibilidade com Three.js, alvos WeChat/Steam/Switch, importador de UI em HTML/CSS. Nós continuamos com renderer de terceiros atrás de adapter (ADR-0006).

**Onde não achamos equivalente** (confiança média: o repositório tem cerca de 23 mil arquivos e a leitura foi por amostragem):
- gravação de input por tick com replay como teste de regressão e hash de estado (o replay deles é de frames de GPU, e testes de gameplay rodam num browser real);
- predição no cliente, reconciliação, interpolação, rooms e emulador de rede (a rede deles é replicação de snapshot autoritativa, bem feita, com epochs, ACKs e visibilidade por receptor);
- geração de assets com IA.

**O que adotamos deles** (aplicado no `engine-feature-map.md`, no ADR-0009 e nas issues):

| Ideia | Onde entrou |
|---|---|
| Clipes de GLB como P0 no slice 3D; blend space 1D, máscaras e eventos de animação como P1 | feature map §6 |
| Sem asset de "animator" separado: estado de controle em ECS, `defineStateMachine` escolhe o clipe | feature map §6 e §11 |
| Partículas simples com seed para 2D e 3D | feature map §3 e §4 |
| Estados do jogo com entidades presas ao estado (`despawnOnExit` deles) | feature map §11, RFC-001 §9, #13 |
| `help --tree --json` para descoberta de comandos | ADR-0009, feature map §14 |
| Erros com `expected` e `detail` tipado; world "envenenado" após exceção | ADR-0009, feature map §14 |
| `revision` em cada observação | ADR-0009, RFC-003 |
| Saída `--json` compacta com `--detail`; recibos por chamada; gate `verify` | ADR-0009, feature map §14 |
| Skills por subsistema instaláveis no projeto | feature map §14, #67 |
| Plugins com instalação reversível (base do HMR) | feature map §16 |
| Dry-cook de assets no `check`; `asset resolve --json` | feature map §2 |
| Forks de RNG com rótulo, epochs de rede e visibilidade por receptor | a considerar na RFC-004 |

**Não verificado:** se a física deles é determinística entre máquinas (usam Rapier, como nós; o determinismo também depende da build `deterministic` e do passo fixo), se o CI passa, e se a API documentada bate com o pacote publicado.

## Phaser e Godot

Ver a seção "Why not Phaser or Godot?" do README. Resumo: Phaser é um framework de render 2D, e estrutura, testes, 3D e rede ficam por conta do jogo. Godot é centrado no editor, com cenas e recursos em formatos do editor.
