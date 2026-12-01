/**
 * Mapa do Tiled (JSON: .tmj/.json, camadas de tile sem compressão) → valores do
 * componente Tilemap. LDtk e mapas infinitos ficam para depois.
 */
import type { Tilemap } from './components.ts';

interface TiledMap {
  width: number;
  height: number;
  tilewidth: number;
  tileheight: number;
  infinite?: boolean;
  tilesets: Array<{ firstgid: number }>;
  layers: Array<{ type: string; name: string; data?: number[] | string; encoding?: string; visible?: boolean }>;
}

const GID_MASK = 0x1fffffff; // bits altos = espelhamento, ignorado por enquanto

export function tilemapFromTiled(json: unknown, opts: { tileset: string; collides?: string[] }): typeof Tilemap.Type {
  const map = json as TiledMap;
  if (!map || typeof map !== 'object' || !Array.isArray(map.layers)) throw new Error('tilemapFromTiled: expected a Tiled JSON map (export as .tmj/.json)');
  if (map.infinite) throw new Error('tilemapFromTiled: infinite maps are not supported yet; uncheck "Infinite" in Tiled');
  const firstgid = map.tilesets?.[0]?.firstgid ?? 1;
  const layers = map.layers.filter((l) => l.type === 'tilelayer').map((l, z) => {
    if (!Array.isArray(l.data)) throw new Error(`tilemapFromTiled: layer '${l.name}' uses ${l.encoding ?? 'an'} encoding; set Tile Layer Format to CSV in Tiled`);
    if (l.data.length !== map.width * map.height) throw new Error(`tilemapFromTiled: layer '${l.name}' has ${l.data.length} tiles, expected ${map.width * map.height}`);
    return { name: l.name, tiles: l.data.map((gid) => (gid === 0 ? -1 : (gid & GID_MASK) - firstgid)), collides: opts.collides?.includes(l.name) ?? false, z };
  });
  for (const name of opts.collides ?? []) if (!layers.some((l) => l.name === name)) throw new Error(`tilemapFromTiled: no tile layer named '${name}' (layers: ${layers.map((l) => l.name).join(', ')})`);
  return { tileset: opts.tileset, tileWidth: map.tilewidth, tileHeight: map.tileheight, width: map.width, height: map.height, layers, version: 0, indestructible: [] };
}
