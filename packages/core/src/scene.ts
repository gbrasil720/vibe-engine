/**
 * `defineScene({ systems, listeners, next, setup })` (RFC-001 §9). O id é o
 * nome do arquivo (`level-1.scene.ts` → 'level-1'): a CLI descobre os arquivos
 * (#57) e monta `new World({ scenes })` com essas chaves.
 */
import type { SystemDef } from './system.ts';
import type { ListenerDef } from './event.ts';
import type { World } from './world.ts';
import type { ComponentInit } from './component.ts';
import type { SeededRandom } from './random.ts';
import type { StateDef } from './state.ts';
import type { ResourceDef } from './resource.ts';
import type { SavesApi } from './save.ts';

export interface SceneSetupContext {
  world: World;
  spawn(id: string, components: ComponentInit<any>[], opts?: { hidden?: boolean; scope?: StateDef }): void;
  /** Cria (com `params`) ou devolve o resource da cena. */
  resource<R extends ResourceDef<any, any, any>>(def: R, params?: unknown): R['Handle'];
  saves: SavesApi;
  params: unknown;
  random: SeededRandom;
}

export interface SceneDef {
  readonly systems: readonly SystemDef[];
  readonly listeners: readonly ListenerDef[];
  readonly next: string | null;
  /** Roda antes do primeiro tick da cena. Pode ser async (carregar listagem, assets). */
  readonly setup: ((ctx: SceneSetupContext) => void | Promise<void>) | undefined;
  /** Música da cena (em loop, com crossfade), emitida como `audio.music` no primeiro tick. `undefined` = não mexe. */
  readonly music: string | null | undefined;
  /** Arquivo onde a cena foi definida, para mensagens de erro. */
  readonly source: string | undefined;
}

export function defineScene(spec: { systems?: SystemDef[]; listeners?: ListenerDef[]; next?: string; music?: string | null; setup?: SceneDef['setup'] }): SceneDef {
  return {
    systems: spec.systems ?? [],
    listeners: spec.listeners ?? [],
    next: spec.next ?? null,
    setup: spec.setup,
    music: spec.music,
    source: callSite(),
  };
}

/** Primeiro `arquivo:linha` fora do pacote core na pilha atual. */
export function callSite(): string | undefined {
  const lines = (new Error().stack ?? '').split('\n').slice(1);
  for (const line of lines) {
    const m = /(?:\(|at )((?:file:\/\/)?[^()\s]+?):(\d+):\d+\)?$/.exec(line.trim());
    if (m && !m[1]!.includes('/packages/core/src/') && !m[1]!.startsWith('node:')) return `${m[1]!.replace(/^file:\/\//, '').split('/').slice(-2).join('/')}:${m[2]}`;
  }
  return undefined;
}
