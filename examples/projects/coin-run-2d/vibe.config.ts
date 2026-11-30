/**
 * CONCEITUAL: @vibe-engine/engine ainda não existe. Exemplo de DX.
 *
 * Único arquivo de configuração do projeto. `vibe dev`, `vibe test`,
 * `vibe build` e o servidor MCP leem daqui.
 */
import { defineConfig } from '@vibe-engine/engine/config';

export default defineConfig({
  name: 'coin-run',
  dimension: '2d',

  // Simulação em passo fixo. Testes, replay e headless dependem disso.
  tickRate: 60,

  // Descoberta por sufixo: *.scene.ts viram cenas (id = nome do arquivo),
  // *.component.ts e *.save.ts são registrados para o MCP. Sem lista manual.
  startScene: 'main-menu',

  input: './src/controls.input.ts',

  render: {
    width: 480,
    height: 270,
    scale: 'integer', // pixel art nítido em qualquer tela
    background: '#f4f4f2',
  },

  physics: {
    gravity: [0, 980], // px/s², y para baixo
  },

  // O que um agente pode fazer via MCP neste projeto.
  agent: {
    capabilities: ['read', 'write:src', 'write:tests', 'run', 'test', 'build:web'],
    // Bloqueado por padrão: instalar pacotes, rede externa, publicar, escrever fora do projeto.
  },
});
