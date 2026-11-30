/**
 * CONCEITUAL. Shared: o servidor cria, os clientes recebem por replicação.
 * Câmera NÃO fica aqui: só o cliente dono anexa câmera (client/world.client.ts).
 */
import { definePrefab } from '@vibe-engine/engine';
import { Transform3D, Model } from '@vibe-engine/engine/3d';
import { NetworkIdentity } from '@vibe-engine/engine/net';
import { Player } from '../components/player.component.ts';
import { Inventory } from '../components/inventory.component.ts';

type Slot = { block: number; count: number };

export const player = definePrefab('player', (p: {
  ownerId: string; name: string; at: { x: number; y: number; z: number }; yaw?: number; inventory?: Slot[];
}) => [
  Transform3D({ position: p.at }),
  Model({ asset: 'models/blocky-player', hiddenForOwner: true }), // os outros veem o boneco; você não vê o próprio
  Player({ ownerId: p.ownerId, name: p.name, yaw: p.yaw ?? 0 }),
  Inventory({ slots: p.inventory ?? [] }),
  NetworkIdentity({ owner: p.ownerId, interpolate: true }), // remotos: interpolados; dono: predito
]);
