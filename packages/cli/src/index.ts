export { main, COMMANDS, type MainIO } from './main.ts';
export { CliError, SCHEMA, defineCommand, type CommandSpec, type FlagSpec } from './registry.ts';
export { loadProject, createWorld, openScene, scanAssets, type Project, type AssetEntry } from './project.ts';
