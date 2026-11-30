export { main, COMMANDS, type MainIO } from './main.ts';
export { CliError, SCHEMA, defineCommand, type CommandSpec, type FlagSpec } from './registry.ts';
export { fileSaveStore } from './save-store.ts';
export { loadProject, createWorld, openScene, scanAssets, type Project, type AssetEntry } from './project.ts';
export { vibePlugin } from './vite-plugin.ts';
