/**
 * CONCEITUAL. Componente = só dados, com schema.
 *
 * O schema (`t.*`) dá: tipos TS inferidos, validação e defaults no spawn, e
 * introspecção (`component_schema` no MCP e inspector read-only do preview
 * conhecem campos, tipos e limites sem ler o código).
 *
 * Arquivos `*.component.ts` são registrados automaticamente: o MCP lista
 * todos os componentes do projeto mesmo que nenhuma cena os use ainda.
 */
import { defineComponent, t } from '@vibe-engine/engine';

export const Player = defineComponent('Player', {
  speed: t.number({ default: 140, min: 0, unit: 'px/s' }),
  jumpSpeed: t.number({ default: 360, min: 0, unit: 'px/s' }),
  coyoteFrames: t.int({ default: 6, doc: 'ticks em que ainda pode pular após sair da borda' }),
  jumpBufferFrames: t.int({ default: 5, doc: 'ticks em que um pulo apertado antes de tocar o chão é lembrado' }),
  // estado interno do controller
  framesSinceGrounded: t.int({ default: 0 }),
  framesSinceJumpPressed: t.int({ default: 999 }),
  facing: t.enum(['left', 'right'], { default: 'right' }),
  invulnerableFrames: t.int({ default: 0 }),
});
