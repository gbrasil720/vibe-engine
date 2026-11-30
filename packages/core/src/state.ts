/**
 * Estados do jogo (menu, jogando, pausado...) com escopo de vida (RFC-001 §9).
 * Entidades com `scope: Estado` somem quando o estado sai. Systems com
 * `when: [Estado]` só rodam com o estado ativo. Os estados ativos entram no
 * snapshot e no hash.
 */
import type { ListenerContext } from './world.ts';

export interface StateDef {
  readonly id: string;
  readonly onEnter: ((ctx: ListenerContext) => void) | undefined;
  readonly onExit: ((ctx: ListenerContext) => void) | undefined;
}

const ID = /^[a-z0-9]+(-[a-z0-9]+)*$/;

export function defineState(id: string, hooks: { onEnter?: (ctx: ListenerContext) => void; onExit?: (ctx: ListenerContext) => void } = {}): StateDef {
  if (!ID.test(id)) throw new Error(`defineState: id '${id}' must be kebab-case (ex.: 'paused')`);
  return { id, onEnter: hooks.onEnter, onExit: hooks.onExit };
}
