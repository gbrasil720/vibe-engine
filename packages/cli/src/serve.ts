/** `vibe serve`: servidor de jogo multiplayer (Node, WebSocket) para projetos com `net` no config. */
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { CliError, defineCommand } from './registry.ts';
import { CONFIG_FILE, PROJECT_ERRORS, createWorld, loadProject, projectVersion } from './project.ts';
import { DEFAULT_NET_PORT } from './vite-plugin.ts';


export const serve = defineCommand<{ url: string; port: number; scene: string; version: string }>({
  name: 'serve',
  summary: 'Run the multiplayer game server (authoritative, WebSocket) for a project with net in vibe.config.ts',
  flags: {
    port: { type: 'number', doc: `port (default: net.port or ${DEFAULT_NET_PORT})` },
    host: { type: 'string', default: '127.0.0.1', doc: "interface ('0.0.0.0' to accept other machines)" },
  },
  output: { url: 'ws:// address', port: 'port', scene: 'scene the room runs', version: 'game version; clients built from other code are refused' },
  errors: { ...PROJECT_ERRORS, 'net-not-configured': 'vibe.config.ts has no net, or @vibe-engine/net is not installed', 'port-in-use': 'the port is taken' },
  async run({ flags, io }) {
    const project = await loadProject(io.cwd);
    const net = project.config.net;
    if (!net) throw new CliError('net-not-configured', 'this project is single-player (no net in vibe.config.ts)', { source: CONFIG_FILE, hint: 'add net: {} to vibe.config.ts' });
    let entry: string;
    try { entry = createRequire(join(io.cwd, CONFIG_FILE)).resolve('@vibe-engine/net/node'); } catch {
      throw new CliError('net-not-configured', '@vibe-engine/net is not installed in this project', { hint: 'add @vibe-engine/net to package.json' });
    }
    const { startGameServer } = await import(pathToFileURL(entry).href);
    const world = await createWorld(project, 1);
    const scene = project.config.startScene ?? project.scenes[0]?.id;
    if (!scene) throw new CliError('scene-not-found', 'the project has no scenes', { hint: 'add a src/<id>.scene.ts' });
    await world.start(scene);
    const port = (flags.port as number | undefined) ?? net.port ?? DEFAULT_NET_PORT;
    const version = projectVersion(io.cwd);
    try {
      await startGameServer(world, { port, host: flags.host as string, version, ...(net.snapshotEvery ? { snapshotEvery: net.snapshotEvery } : {}), ...(net.maxPlayers ? { maxPlayers: net.maxPlayers } : {}) });
    } catch (err) {
      if ((err as { code?: string }).code === 'EADDRINUSE') throw new CliError('port-in-use', `port ${port} is in use`, { hint: `vibe serve --port ${port + 1}` });
      throw err;
    }
    return { url: `ws://${flags.host}:${port}`, port, scene, version };
  },
  human: (o) => `vibe serve: ${o.url}  (scene ${o.scene}, version ${o.version})\nCtrl+C stops`,
});
