/**
 * Entrada padrão do jogo no browser (`vibe dev`/`vibe build`, #27): monta o World
 * como o `vibe run` (config, input, cenas, física da dimensão) e liga renderer,
 * som, UI e saves. Quem gera a chamada é o plugin da CLI, a partir da descoberta;
 * o jogo não precisa de `main.ts`.
 */
import { createDebugPanel } from './debug.ts';
import { fitToWindow } from './fit.ts';
import { World, shadersFromModules, type AssetKind, type InputDef, type PhysicsStep, type SceneDef, type ShaderDef, type ShaderOrigin, type SpriteSheetMeta, type VibeConfig } from '@vibe-engine/core';
import { startGame, type RunningGame, type WebRenderer } from './index.ts';
import { createAudioPlayer } from './audio.ts';
import { createUiOverlay } from './ui.ts';
import { indexedDbSaveStore } from './save-store.ts';

export interface BootOptions {
  config: VibeConfig;
  input?: InputDef;
  scenes: Record<string, SceneDef>;
  /** id → URL, por tipo (o plugin separa com `import.meta.glob`). */
  images: Record<string, string>;
  sounds: Record<string, string>;
  models: Record<string, string>;
  /** Fontes (`assets/**\/*.woff2|ttf`), para o tema da UI. */
  fonts?: Record<string, string>;
  meta: Record<string, SpriteSheetMeta>;
  /** Módulos `src/**\/*.shader.ts` (glob eager) e o texto de cada um (`?raw`, para o erro de compilação apontar a linha). */
  shaders?: Record<string, unknown>;
  shaderSources?: Record<string, string>;
  physics?: (config: VibeConfig) => Promise<PhysicsStep>;
  renderer: (opts: { parent: HTMLElement; width: number; height: number; background?: string; pixelPerfect: boolean; images: Record<string, string>; models: Record<string, string>; meta: Record<string, SpriteSheetMeta>; shaders: { defs: ShaderDef[]; origins: Record<string, ShaderOrigin> } }) => Promise<WebRenderer>;
  parent?: HTMLElement;
  /** Linhas do painel de debug (F3 / `?debug`), ex.: estatísticas de rede. */
  debug?: () => string[];
  /** Escala o contêiner para caber na janela (padrão true; a página gerada pelo `vibe dev`/`build` conta com isso). */
  fit?: boolean;
  seed?: number;
  /** Multiplayer: conecta e devolve o passo do relógio fixo (`client.tick`). Sem isto, o jogo roda local. */
  connect?: (world: World) => Promise<() => void>;
  /**
   * Modo agente (`?vibe-agent` na URL, usado pelo `vibe screenshot`): cena e seed da URL
   * (`scene`, `seed`), sem relógio, sem rede, sem saves persistentes; `__vibe.advance(n)` avança.
   */
  agent?: { scene?: string; seed?: number };
}

/** Lê `?vibe-agent&scene=...&seed=...` da URL da página. */
export function agentParams(search = globalThis.location?.search ?? ''): BootOptions['agent'] {
  const q = new URLSearchParams(search);
  if (!q.has('vibe-agent')) return undefined;
  const seed = Number(q.get('seed'));
  return { ...(q.get('scene') ? { scene: q.get('scene')! } : {}), ...(q.get('seed') !== null && Number.isInteger(seed) ? { seed } : {}) };
}

export async function bootGame(o: BootOptions): Promise<{ world: World; game: RunningGame }> {
  const { config } = o;
  const parent = o.parent ?? document.getElementById('game')!;
  const kinds = (urls: Record<string, string>, kind: AssetKind) => Object.keys(urls).map((id) => [id, kind] as const);
  const assets = Object.fromEntries([...kinds(o.images, 'image'), ...kinds(o.sounds, 'audio'), ...kinds(o.models, 'model'), ...kinds(o.fonts ?? {}, 'font')]);
  const agent = o.agent ?? agentParams();
  const saves = agent ? undefined : await indexedDbSaveStore(config.name ?? 'vibe-game'); // agente: saves em memória (mesmo estado do headless)
  const world = new World({ seed: agent?.seed ?? o.seed ?? 1, assets, ...(saves ? { saves } : {}), tickRate: config.tickRate ?? 60, ...(o.input ? { input: o.input } : {}), scenes: o.scenes });
  if (config.physics !== false && o.physics) world.setPhysics(await o.physics(config));
  const start = agent?.scene ?? config.startScene ?? Object.keys(o.scenes)[0];
  if (!start) throw new Error('vibe: the project has no scenes (add src/<id>.scene.ts)');
  await world.start(start);

  const { width = 960, height = 540, background } = config.render ?? {};
  if (o.fit !== false) fitToWindow(parent, width, height, config.render?.scale === 'integer');
  const renderer = await o.renderer({ parent, width, height, ...(background ? { background } : {}), pixelPerfect: config.render?.scale === 'integer', images: o.images, models: o.models, meta: o.meta, shaders: shadersFromModules(o.shaders ?? {}, o.shaderSources) });
  const { volumes, ...spatial } = config.audio ?? {};
  const audio = createAudioPlayer({ assets: o.sounds, ...(volumes ? { volumes } : {}), spatial });
  await audio.load();
  const ui = createUiOverlay({ parent, world, assets: o.images, meta: o.meta, fonts: o.fonts ?? {}, ...(config.ui ? { theme: config.ui } : {}) });
  const step = o.connect && !agent ? await o.connect(world) : undefined;
  const game = startGame(world, {
    expose: true,
    ...(agent ? { manual: true } : {}),
    ...(step ? { step } : {}),
    audio,
    renderer: {
      ...(renderer.screenToWorld ? { screenToWorld: (x: number, y: number) => renderer.screenToWorld!(x, y) } : {}),
      beforeTick: (w) => renderer.beforeTick?.(w),
      listener: () => renderer.listener?.() ?? null,
      ready: async () => { await renderer.ready?.(); },
      render(w, alpha) { renderer.render(w, alpha); ui.render(w); },
    },
  });
  if (agent) Object.assign((globalThis as any).__vibe, { advance: (n: number) => { game.advance(n); ui.render(world); }, settle: () => game.settle(), ready: true });
  if (o.debug) createDebugPanel(parent, o.debug, { storageKey: `vibe:${config.name ?? 'game'}:debug` });
  return { world, game };
}
