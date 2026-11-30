/** Mensagens cliente ↔ servidor (RFC-004, perfil realtime-authoritative). JSON; o transporte é trocável. */
import type { InputValue, NetState } from '@vibe-engine/core';

export const PROTOCOL = 1;

export type ClientMessage =
  | { t: 'hello'; protocol: number; version: string }
  /** Input amostrado de um tick do cliente (o cliente roda à frente do servidor). */
  | { t: 'input'; tick: number; values: Record<string, InputValue> };

export type ServerMessage =
  | { t: 'welcome'; player: string; tick: number; tickRate: number }
  | { t: 'reject'; code: 'version-mismatch' | 'room-full'; message: string }
  /**
   * Estado oficial depois do tick `tick - 1`. `ack`: último tick de input deste
   * jogador aplicado. `buffer`: quantos ticks de input dele o servidor tem na
   * fila (o cliente ajusta o quanto roda à frente para manter isso em ~2).
   */
  | { t: 'snapshot'; tick: number; ack: number; buffer: number; state: NetState; events?: RemoteEvent[] };

/** Evento que o servidor simulou desde o snapshot anterior (som e partículas de ações dos outros). */
export interface RemoteEvent { frame: number; name: string; payload: unknown }

/** Um lado de uma conexão confiável e ordenada (WebSocket, loopback). */
export interface Link {
  send(message: unknown): void;
  /** Mensagens que chegaram desde a última chamada. */
  receive(): unknown[];
  close(): void;
  readonly closed: boolean;
}
