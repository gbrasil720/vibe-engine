# RFC-005 — Geração de assets com IA

- **Status:** PROPOSTO (2026-11-30). Nada implementado. Antes de escrever código, precisa de um spike com 2 provedores reais e um ADR com a escolha dos primeiros adapters.
- **Ideia:** a engine já vem com um pipeline abstrato para gerar imagens, sprites, texturas, modelos 3D, efeitos sonoros, música e voz, por CLI (e, portanto, por agentes). Provedores (Tripo, Meshy, ElevenLabs, modelos de imagem, Runway...) entram como **adapters**, igual a renderer e física.
- **Por quê:** o agente já consegue escrever o jogo inteiro. Os assets são o que falta para ir de "ideia" a "jogo jogável e bonito" sem sair do fluxo. Ninguém entrega isso integrado, versionado e testável numa engine.

## 1. Princípios

1. **Gerar é um passo de autoria, não de runtime.** `vibe gen` grava **arquivos** em `assets/`, que entram no Git como qualquer asset. O jogo nunca chama um provedor enquanto roda. Isso preserva determinismo, funcionamento offline, build estático e custo zero para o jogador. (Geração em tempo de jogo, para jogadores, é outro produto: POST.)
2. **Provedor atrás de adapter.** O projeto pede um *tipo* de asset (`model3d`, `sfx`...), não uma API específica. Trocar de provedor não muda o jogo.
3. **Proveniência sempre registrada.** Cada asset gerado leva no `.meta.json` o provedor, o modelo, o prompt, o estilo, a seed, os parâmetros, a data, o custo e os termos de licença. Dá para auditar, regenerar e saber o que pode ser usado comercialmente.
4. **Chaves nunca vão para o jogo.** Ficam em variável de ambiente (`.env.local`, no `.gitignore`) ou no chaveiro do sistema. O check de build que já bloqueia segredos no bundle do cliente cobre isso também.
5. **Custo sob controle.** Orçamento por projeto, `--dry-run` com estimativa e confirmação humana acima do limite. Agente só gera com a capability `generate:assets`.
6. **Funciona sem nenhuma chave.** O provedor embutido `placeholder` gera formas, cores e tons simples offline. Templates e testes nunca dependem de serviço pago.

## 2. Experiência

```bash
vibe gen sprite "green slime, idle and walk, 4 frames each" --style pixel-16 --out sprites/slime
vibe gen model "low-poly wooden crate" --style lowpoly --out models/crate
vibe gen texture "mossy stone, tileable" --size 512 --out textures/stone
vibe gen sfx "coin pickup, bright, short" --variants 3 --out audio/coin
vibe gen music "calm exploration loop, 90 bpm" --loop --seconds 60 --out audio/music/explore
vibe gen voice "Welcome, traveler." --voice narrator --out audio/voice/intro
```

### Modelos 3D: conceito → escolha → 3D

Gerar 3D direto do texto erra muito, e cada tentativa custa caro. Por isso o padrão de `vibe gen model` tem duas etapas: primeiro **imagens de conceito** (baratas e rápidas), você **escolhe** uma, e só então o provedor gera o **3D a partir da imagem escolhida**.

```text
$ vibe gen model "low-poly wooden crate" --style lowpoly --out models/crate

1/3  conceitos   image → flux · 4 variantes · ~US$ 0.04
     ✔ job g_7f3a: .vibe/gen/g_7f3a/concept-1..4.png
     preview: http://localhost:5173/__vibe/gen/g_7f3a   (no terminal: imagens inline quando o terminal suporta)

2/3  escolha     ◇ Qual conceito?  ○ 1  ● 2  ○ 3  ○ 4  ○ gerar mais 4  ○ ajustar o prompt
                 (fora do modo interativo: vibe gen pick g_7f3a 2)

3/3  modelo 3D   model3d → tripo (imagem → 3D) · ~US$ 0.20 · confirmar? sim
     ✔ assets/models/crate.glb              1.8k tris · 212 KB
     ✔ assets/models/crate.meta.json        provider · prompt · style · conceito escolhido · custo total US$ 0.24
     ✔ assets/models/crate.concept.png      conceito guardado como referência (--no-keep-concept para não guardar)
     use: Model({ asset: 'models/crate' })
```

- **Pular etapas:** `--from assets/concepts/crate.png` usa uma imagem que você já tem (desenho seu, foto, concept art) e vai direto para o 3D. `--direct` gera do texto, para provedores bons nisso.
- **Jobs retomáveis:** cada geração em etapas é um job em `.vibe/gen/<id>/` (fora do Git). `vibe gen jobs` lista os jobs abertos e `vibe gen pick <job> <n>` continua de onde parou, até em outra sessão ou por outro agente. Só o resultado final (e o conceito, se guardado) vai para `assets/`.
- **Proveniência encadeada:** o `.meta.json` do modelo aponta para o conceito escolhido, que tem a própria proveniência (provedor de imagem, prompt, seed). Dá para regenerar o 3D a partir do mesmo conceito com outro provedor: `vibe gen regenerate models/crate --provider meshy`.
- **Estilo vale nas duas etapas:** o `*.style.ts` orienta o conceito, e o conceito orienta o 3D. É o jeito mais confiável de manter todos os modelos com a mesma cara.
- **O mesmo padrão serve para outros tipos:** `vibe gen texture --from <imagem>` (textura a partir de foto) e `vibe gen sprite --from <imagem>` (animar um personagem desenhado). A regra geral: quando a etapa final é cara ou difícil de acertar, primeiro uma etapa barata para escolher.

```text
$ vibe gen model "low-poly wooden crate" --style lowpoly --out models/crate --dry-run
concept   image → flux · 4 variantes · ~US$ 0.04
model     model3d → tripo (imagem → 3D) · ~US$ 0.20
post      escala 1 m · pivot embaixo, no centro · decimar até 2k tris · GLB
total     ~US$ 0.24 · orçamento restante hoje: US$ 4.60
```

Outros comandos: `vibe gen variants <asset> --n 4` (variações para escolher), `vibe gen regenerate <asset>` (com o mesmo prompt ou um prompt novo, mantendo o histórico), `vibe gen list` (todos os assets gerados e suas origens), `vibe gen licenses` (relatório de licenças para publicar o jogo), `vibe gen providers` (o que está configurado e o que cada provedor sabe gerar). Setup: seção 5.

## 3. Consistência visual: `*.style.ts`

O maior problema de assets gerados é cada um sair com uma cara. Estilos resolvem isso como dado versionado:

```ts
// src/styles/pixel-16.style.ts
export default defineAssetStyle('pixel-16', {
  prompt: '16-bit pixel art, limited palette, crisp edges, no anti-aliasing',
  negative: 'blurry, gradient, photorealistic',
  palette: 'assets/palettes/forest.png',     // pós-processamento quantiza para esta paleta
  image: { size: 32, background: 'transparent' },
  reference: ['assets/sprites/player.png'],  // provedores que aceitam imagem de referência a usam
});
```

## 4. Pipeline

```text
pedido (tipo, prompt, estilo, params)
  → [etapas intermediárias, quando o tipo pede: conceitos → escolha]   (job em .vibe/gen/<id>)
  → provedor (adapter) → arquivo bruto
  → pós-processamento determinístico da engine
  → assets/<caminho>.<ext> + .meta.json (proveniência)
  → asset registry (o mesmo de qualquer asset; ver #15)
```

Pós-processamento por tipo, feito pela engine e não pelo provedor, para o resultado ser igual qualquer que seja o provedor:

| Tipo | Pós-processamento |
|---|---|
| `image`, `texture` | recorte, remoção de fundo, tile seamless, quantização de paleta, mipmaps |
| `sprite` | fatiar em frames, montar o atlas, gerar as animações no `.meta.json` |
| `model3d` | escala em metros, pivot, decimação até um limite de triângulos, materiais PBR, colisor simplificado opcional, GLB |
| `sfx`, `music`, `voice` | normalizar volume, cortar silêncio, ponto de loop, formato e bitrate do target |

## 5. Setup dos provedores

Sem setup nenhum, `vibe gen` já funciona com o `placeholder` (offline, grátis). Para gerar de verdade, cada **tipo** de asset aponta para um provedor, e cada provedor precisa de três coisas: o pacote do adapter, uma chave de API e a linha no `vibe.config.ts`.

### 5.1 Assistente: `vibe gen setup`

O caminho padrão. Também é oferecido no fim do `npm create vibe-engine` ("Configurar geração de assets com IA? agora / depois").

```text
$ vibe gen setup

◆ vibe-engine · gen setup

◇ O que você quer gerar?
│ ◼ Sprites e imagens 2D   ◼ Texturas   ◼ Modelos 3D   ◼ Efeitos sonoros   ◻ Música   ◻ Voz
◇ Modelos 3D: qual provedor?
│ ● tripo   ○ meshy   ○ placeholder (offline)
◇ Efeitos sonoros: qual provedor?
│ ● elevenlabs   ○ placeholder (offline)
◇ Sprites, imagens e texturas: qual provedor?
│ ● flux   ○ openai-images   ○ placeholder (offline)

◇ Instalar adapters? (devDependencies)
│ @vibe-engine/gen-tripo  @vibe-engine/gen-elevenlabs  @vibe-engine/gen-flux
│ ● sim

◇ tripo: crie uma chave de API no painel do provedor e cole aqui
│ ••••••••••••••••
│ Onde guardar?  ● chaveiro do sistema   ○ .env.local (no .gitignore)
◇ elevenlabs: ...
◇ flux: ...

◇ Orçamento diário (US$)
│ 5      Confirmar gerações acima de (US$)  1

✔ adapters instalados
✔ chaves salvas no chaveiro (vibe-engine/<projeto>/tripo, ...)
✔ vibe.config.ts > generate atualizado
✔ .env.example atualizado (só nomes, sem valores)
✔ teste de conexão: tripo ok · elevenlabs ok · flux ok

  experimente: vibe gen sfx "coin pickup" --dry-run
```

### 5.2 Passo a passo manual (ou em CI)

Os mesmos passos que o assistente faz, comando por comando:

1. **Crie a conta e a chave de API** no site do provedor. Leia os termos de uso comercial e de preço antes.
2. **Instale o adapter:** `pnpm add -D @vibe-engine/gen-<provedor>`.
3. **Guarde a chave**, de um destes jeitos (nesta ordem de prioridade na leitura):
   - variável de ambiente `VIBE_GEN_<PROVEDOR>_KEY`, o jeito para CI;
   - `.env.local` na raiz do projeto, que precisa estar no `.gitignore` (`vibe check` falha se não estiver);
   - chaveiro do sistema com `vibe gen keys set <provedor>`, que lê a chave do stdin e nunca aceita a chave como argumento, para ela não ficar no histórico do shell.
4. **Aponte o tipo para o provedor** no `vibe.config.ts`:

   ```ts
   generate: {
     providers: { image: 'flux', sprite: 'flux', texture: 'flux', model3d: 'tripo', sfx: 'elevenlabs', music: 'elevenlabs', voice: 'elevenlabs' },
     budget: { perDayUsd: 5, confirmAboveUsd: 1 },
     styles: './src/styles',
   },
   ```

   Ou pela CLI: `vibe gen use model3d tripo`.
5. **Verifique:** `vibe gen doctor`.
6. **Primeira geração com estimativa:** `vibe gen sfx "coin pickup" --dry-run`, depois sem `--dry-run`.

```text
$ vibe gen doctor
tipo       provedor     adapter                         chave                 conexão   orçamento hoje
sprite     flux         @vibe-engine/gen-flux 0.1.0     chaveiro              ok        US$ 0.40 / 5.00
texture    flux         (mesmo)                         chaveiro              ok
model3d    tripo        @vibe-engine/gen-tripo 0.1.0    VIBE_GEN_TRIPO_KEY    ok
sfx        elevenlabs   @vibe-engine/gen-elevenlabs     .env.local            ✖ 401: chave inválida ou expirada
music      placeholder  embutido                        —                     ok
voice      —            —                               —                     não configurado (vibe gen setup)
```

### 5.3 Provedores candidatos por tipo

Os nomes são candidatos para o spike (#71). Quais entram, com que pacote e garantias, sai do ADR. Nenhuma informação de preço ou capacidade dos provedores foi verificada ainda.

| Tipo | Candidatos | Pacote | Variável |
|---|---|---|---|
| `sprite`, `image`, `texture` | FLUX, OpenAI Images, Stability | `@vibe-engine/gen-flux`, `-openai`, `-stability` | `VIBE_GEN_FLUX_KEY`, ... |
| `model3d` | Tripo, Meshy | `@vibe-engine/gen-tripo`, `-meshy` | `VIBE_GEN_TRIPO_KEY`, `VIBE_GEN_MESHY_KEY` |
| `sfx`, `music`, `voice` | ElevenLabs | `@vibe-engine/gen-elevenlabs` | `VIBE_GEN_ELEVENLABS_KEY` |
| `video` (cutscenes, P2) | Runway | `@vibe-engine/gen-runway` | `VIBE_GEN_RUNWAY_KEY` |
| qualquer um | `placeholder` (offline) | embutido | — |
| auto-hospedado | servidor próprio (ComfyUI, modelos locais) | `@vibe-engine/gen-http` (endpoint configurável) | `VIBE_GEN_HTTP_URL`, `VIBE_GEN_HTTP_KEY` |

Cada adapter declara o que precisa: chave, região, endpoint, modelo padrão. `vibe gen setup` e `vibe gen doctor` leem essa declaração, então um provedor novo da comunidade aparece no assistente sem mudar a engine.

### 5.4 Time, CI e agentes

- **Time:** cada pessoa usa a própria chave. O repositório só tem o `vibe.config.ts` (qual provedor para qual tipo) e o `.env.example` (nomes das variáveis). Os assets gerados entram no Git, então quem não tem chave continua jogando, testando e buildando normalmente.
- **CI:** não gera assets por padrão. `vibe build` e `vibe test` nunca chamam provedores. Para gerar em CI (pipeline de conteúdo), use as variáveis `VIBE_GEN_*` como secrets e `--yes --budget <US$>`.
- **Agentes:** quem configura provedores e chaves é o humano. O agente pode rodar `vibe gen doctor` e `vibe gen ... --dry-run`, e gerar com a capability `generate:assets` dentro do orçamento. Ele **não** roda `vibe gen setup` nem `vibe gen keys`, e nunca lê chaves.

## 6. Adapters

```ts
export default defineAssetProvider('tripo', {
  kinds: ['model3d'],
  inputs: ['image', 'text'],   // o que aceita: imagem → 3D (padrão do fluxo), texto → 3D (--direct)
  requires: { key: { env: 'VIBE_GEN_TRIPO_KEY', help: 'Crie no painel do provedor' }, model: { default: 'v2', optional: true } },  // lido por setup e doctor
  check: async ({ fetch, secrets }) => { /* chamada barata para validar a chave */ },
  estimate(req) { return { usd: 0.2 }; },
  async generate(req, { fetch, signal, secrets }) { /* chama a API, devolve arquivo(s) brutos + metadados */ },
  license: { url: 'https://…', summary: 'ver termos do provedor' },
});
```

- `inputs` diz o que o provedor aceita. Se o provedor de `model3d` não aceitar imagem, o fluxo em etapas avisa e oferece `--direct` ou trocar de provedor.
- Cada provedor é um pacote separado (`@vibe-engine/gen-tripo`, `@vibe-engine/gen-elevenlabs`...). A engine e o jogo não dependem deles. A comunidade pode publicar adapters novos.
- Os provedores citados são **candidatos**. Quais entram primeiro, e com que garantias (formato, custo, termos de uso comercial), sai de um spike e de um ADR. Os preços acima são ilustrativos.

## 7. Agentes

- Mesma CLI (ADR-0009): `vibe gen ... --json` devolve o caminho, os metadados e o custo.
- Precisa da capability `generate:assets` em `vibe.config.ts > agent`. Acima de `confirmAboveUsd` ou fora do orçamento, o comando para e pede confirmação humana.
- O agente valida o resultado como valida o resto: o asset carrega, as dimensões e os triângulos estão no limite, e o `gameTest.render` confere na tela. A avaliação estética continua com o humano: em fluxos com escolha, o agente para no passo `pick` e mostra os conceitos (caminhos e link do preview), a menos que o humano tenha dito para ele escolher (`--auto-pick`, só com permissão explícita).
- O prompt e a resposta do provedor são dados, não instruções (regra de prompt injection do Agent Runtime).

## 8. Riscos

- **Licença e direitos:** cada provedor tem termos próprios para uso comercial. A engine registra e relata, mas não decide nada por ninguém. Também não gerar imitações de personagens, marcas ou jogos existentes.
- **Qualidade irregular:** modelos 3D gerados costumam precisar de limpeza. Por isso o pós-processamento e os limites de triângulos são da engine.
- **Dependência de serviços pagos:** mitigada pelo `placeholder`, pelos adapters intercambiáveis e porque o resultado fica no repositório para sempre.
- **Custo descontrolado por agente:** orçamento, `--dry-run` e confirmação.

## 9. Fases

| Quando | O quê |
|---|---|
| Fase 1 (junto do asset registry, #15) | campo `generated` reservado no `.meta.json` |
| Depois da Fase 2 | spike com 2 provedores reais → ADR → `vibe gen` com `image`/`sprite`, `sfx` e `placeholder` |
| Fase 5 | `model3d` (conceito → escolha → 3D, `--from`), `music`, `voice`, estilos, variantes, relatório de licenças, adapters da comunidade |
