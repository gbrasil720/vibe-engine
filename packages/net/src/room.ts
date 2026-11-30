/**
 * Salas (RFC-004): tipos de sala em `src/*.room.ts`, cada um com cena, limite de
 * jogadores e regras validadas por schema. O servidor roda várias instâncias por
 * processo; o lobby é código do jogo (cena comum) que conversa por eventos.
 */
import { createFromFields, defineEvent, type Fields, type InferFields } from '@vibe-engine/core';

export interface RoomDef<R extends Fields = Fields> {
  readonly id: string;
  readonly scene: string;
  readonly maxPlayers: number;
  readonly rules: R;
  /** Quantas salas deste tipo ficam sempre abertas (mesmo vazias). Padrão 1. */
  readonly open: number;
  /** Nome padrão das salas criadas sem nome. */
  readonly name: string;
  /** Regras completas (defaults + valores), ou erro com o campo. */
  resolveRules(values?: Partial<InferFields<R>>): InferFields<R>;
}

const ID = /^[a-z0-9]+(-[a-z0-9]+)*$/;

export function defineRoom<R extends Fields>(id: string, spec: { scene: string; maxPlayers: number; rules?: R; open?: number; name?: string }): RoomDef<R> {
  if (!ID.test(id)) throw new Error(`defineRoom: id '${id}' must be kebab-case (ex.: 'arena')`);
  if (!Number.isInteger(spec.maxPlayers) || spec.maxPlayers < 1) throw new Error(`defineRoom('${id}'): maxPlayers must be a positive integer`);
  const rules = (spec.rules ?? {}) as R;
  return {
    id, scene: spec.scene, maxPlayers: spec.maxPlayers, rules, open: spec.open ?? 1, name: spec.name ?? id,
    resolveRules: (values) => createFromFields(rules, values, `room '${id}' rules`),
  };
}

/** O que o lobby vê de cada sala aberta. */
export interface RoomInfo {
  id: string;
  type: string;
  name: string;
  players: number;
  maxPlayers: number;
  rules: Record<string, unknown>;
}

/** O que a cena da sala recebe em `params` (igual no servidor e no cliente). */
export interface RoomParams<R = Record<string, unknown>> {
  room: { id: string; type: string; name: string };
  rules: R;
}

// Pedidos do jogo (emitidos por systems do lobby; o runtime de rede atende fora do tick).
export const NetListRooms = defineEvent<Record<string, never>>('net.list-rooms');
export const NetJoinRoom = defineEvent<{ room?: string; type?: string; create?: { type: string; name?: string; rules?: Record<string, unknown> } }>('net.join-room');
// Respostas (injetadas no world pelo runtime de rede).
export const NetRoomsListed = defineEvent<{ rooms: RoomInfo[]; types: Array<{ type: string; maxPlayers: number; rules: Record<string, unknown> }> }>('net.rooms-listed');
export const NetJoined = defineEvent<{ room: RoomInfo; player: string }>('net.joined');
export const NetFailed = defineEvent<{ code: string; message: string }>('net.failed');
/** Sair da sala e voltar ao lobby (emitido pelo jogo, ex.: Esc). */
export const NetLeaveRoom = defineEvent<Record<string, never>>('net.leave-room');
/** Conexão caiu e o cliente está voltando (`reconnecting`), voltou (`connected`) ou desistiu (`lost`, de volta ao lobby). */
export const NetConnection = defineEvent<{ status: 'reconnecting' | 'connected' | 'lost' }>('net.connection');
