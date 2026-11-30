import { defineComponent, t } from '@vibe-engine/core';

/** A arma de um lutador (`gun-<player>`). Segurar o tiro dispara a cada `rate` ticks. */
export const Gun = defineComponent('Gun', {
  owner: t.string({ doc: 'id do jogador' }),
  rate: t.int({ default: 12, min: 1 }),
  cooldown: t.int({ min: 0 }),
  bulletSpeed: t.number({ default: 340, unit: 'px/s' }),
  recoil: t.number({ default: 80, min: 0, unit: 'px/s' }),
  kick: t.number({ min: 0, unit: 'px' }),
  shots: t.int({ min: 0, doc: 'contador para ids estáveis das balas (bullet-<player>-<n>), iguais no cliente e no servidor' }),
  aim: t.vec2({ default: { x: 1, y: 0 } }),
});

export const Bullet = defineComponent('Bullet', {
  owner: t.string(),
  ttl: t.int({ default: 70, min: 0 }),
  damage: t.int({ default: 1, min: 1 }),
});

/** A partida (entidade `arena`): tamanho, regras da sala e estado. */
export const Arena = defineComponent('Arena', {
  width: t.number({ unit: 'px' }),
  height: t.number({ unit: 'px' }),
  room: t.string({ doc: 'nome da sala' }),
  killLimit: t.int({ default: 10, min: 1 }),
  respawnTicks: t.int({ default: 120, min: 1 }),
  gravityScale: t.number({ default: 1, min: 0 }),
  status: t.enum(['playing', 'over'] as const, { default: 'playing' }),
  winner: t.string(),
  resetIn: t.int({ min: 0, doc: 'ticks até a próxima partida (depois de alguém vencer)' }),
});

/** Estado da conexão deste cliente (entidade `connection`, só local: não vai para a rede). */
export const Connection = defineComponent('Connection', {
  status: t.enum(['connected', 'reconnecting', 'lost'] as const, { default: 'connected' }),
}, { net: 'local' });
