/**
 * CONCEITUAL. Preferências ficam separadas do progresso: resetar o jogo não
 * apaga volume nem teclas.
 */
import { defineSave, t } from '@vibe-engine/engine/save';

export const Settings = defineSave('settings', {
  version: 1,
  schema: {
    musicVolume: t.number({ default: 0.7, min: 0, max: 1 }),
    sfxVolume: t.number({ default: 0.8, min: 0, max: 1 }),
    fullscreen: t.boolean({ default: false }),
    keybindings: t.record(t.string(), t.array(t.string()), { default: {} }), // override de input.ts
  },
});
