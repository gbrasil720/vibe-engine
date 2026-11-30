/**
 * Plugin do Vite usado por `vibe dev` e `vibe build` (#27, #29): sem `index.html`
 * e `main.ts` no projeto, gera os dois a partir do `vibe.config.ts` e da
 * descoberta por sufixo (as mesmas regras do `vibe run`). Se o projeto tiver o
 * próprio `index.html`, ele manda.
 */
import { existsSync } from 'node:fs';
import { join, relative } from 'node:path';
import type { Plugin } from 'vite';
import type { VibeConfig } from '@vibe-engine/core';

const ENTRY = '/@vibe/entry.ts';
const RESOLVED = '\0vibe-entry.ts';

export function hasOwnHtml(root: string): boolean {
  return existsSync(join(root, 'index.html'));
}

export function entryCode(config: VibeConfig, root: string): string {
  const three = config.dimension === '3d';
  const input = config.input ? `/${relative(root, join(root, config.input)).replace(/\\/g, '/')}` : null;
  const physics = config.physics === false ? '' : three
    ? `import { createPhysics3D } from '@vibe-engine/3d';\nconst physics = (c) => { const g = c.physics?.gravity; return createPhysics3D(g ? { gravity: { x: g[0], y: g[1], z: g[2] ?? 0 } } : {}); };`
    : `import { createPhysics2D } from '@vibe-engine/2d';\nconst physics = (c) => { const g = c.physics?.gravity; return createPhysics2D({ ...(g ? { gravity: { x: g[0], y: g[1] } } : {}), ...(c.physics?.pixelsPerMeter ? { pixelsPerMeter: c.physics.pixelsPerMeter } : {}) }); };`;
  const renderer = three
    ? `import { createRenderer3D } from '@vibe-engine/renderer-3d';\nconst renderer = (o) => createRenderer3D({ parent: o.parent, width: o.width, height: o.height, assets: o.models, ...(o.background ? { background: o.background } : {}) });`
    : `import { createRenderer2D } from '@vibe-engine/renderer-2d';\nconst renderer = (o) => createRenderer2D({ parent: o.parent, width: o.width, height: o.height, assets: o.images, meta: o.meta, pixelPerfect: o.pixelPerfect, ...(o.background ? { background: o.background } : {}) });`;
  const url = (ext: string) => `assetUrls(import.meta.glob('/assets/**/*.{${ext}}', { eager: true, query: '?url', import: 'default' }))`;
  return `// Gerado pelo vibe dev/build a partir do vibe.config.ts e de src/ (não editar: não existe em disco).
import config from '/vibe.config.ts';
import { assetMetas, assetUrls } from '@vibe-engine/core';
import { bootGame } from '@vibe-engine/web';
${input ? `import input from '${input}';` : 'const input = undefined;'}
${physics}
${renderer}
const scenes = Object.fromEntries(Object.entries(import.meta.glob('/src/**/*.scene.ts', { eager: true, import: 'default' })).map(([f, d]) => [f.split('/').pop().slice(0, -'.scene.ts'.length), d]));
await bootGame({
  config, input, scenes, renderer, ${config.physics === false ? '' : 'physics, '}
  images: ${url('png,jpg,jpeg,webp')},
  sounds: ${url('wav,ogg,mp3')},
  models: ${url('glb,gltf')},
  meta: assetMetas(import.meta.glob('/assets/**/*.meta.json', { eager: true, import: 'default' })),
});
if (import.meta.hot) import.meta.hot.on('vibe:reload', (d) => console.info(\`[vibe] \${d.file} changed: session restarted (seed 1, tick 0)\`));
`;
}

export function htmlCode(config: VibeConfig): string {
  const { width = 960 } = config.render ?? {};
  const pixel = config.render?.scale === 'integer';
  return `<!doctype html>
<html>
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>${(config.name ?? 'game').replace(/[<&]/g, '')} · vibe-engine</title>
    <style>
      body { margin: 0; background: #f4f4f2; font: 13px ui-monospace, monospace; color: #1a1a1a; }
      #game { position: relative; width: ${width}px; margin: 24px auto; }
      #game canvas { display: block;${pixel ? ' image-rendering: pixelated;' : ''} }
    </style>
  </head>
  <body>
    <div id="game"></div>
    <script type="module" src="${ENTRY}"></script>
  </body>
</html>
`;
}

/** `config` é lido pela CLI (Node) antes de subir o Vite. */
export function vibePlugin(root: string, config: VibeConfig): Plugin {
  const own = hasOwnHtml(root);
  const html = join(root, 'index.html');
  return {
    name: 'vibe-engine',
    config: () => (own ? {} : { build: { rollupOptions: { input: html } } }),
    resolveId(id) {
      if (id === ENTRY) return RESOLVED;
      if (!own && id === html) return html;
      return null;
    },
    load(id) {
      if (id === RESOLVED) return entryCode(config, root);
      if (!own && id === html) return htmlCode(config);
      return null;
    },
    configureServer(server) {
      if (own) return;
      // Sem index.html em disco: serve o gerado (passando pelas transformações do Vite).
      server.middlewares.use(async (req, res, next) => {
        if (req.url !== '/' && req.url !== '/index.html') return next();
        res.setHeader('content-type', 'text/html');
        res.end(await server.transformIndexHtml('/index.html', htmlCode(config)));
      });
    },
    // Mudou código do jogo: recarrega a página inteira (sessão nova, determinística) e avisa nos dois logs.
    handleHotUpdate({ file, server }) {
      // Jogo ou engine (pacotes linkados): qualquer código muda → página nova. HMR parcial deixaria módulos misturados.
      if (!/\.(ts|json)$/.test(file) || file.includes('/node_modules/.vite/')) return;
      const rel = relative(root, file);
      console.log(`[${new Date().toLocaleTimeString()}] vibe dev: ${rel} changed → session restarted`);
      server.ws.send({ type: 'custom', event: 'vibe:reload', data: { file: rel } });
      server.ws.send({ type: 'full-reload' });
      return [];
    },
  };
}
