import { UiAnchor, UiButton, UiFocus, UiStack, UiText, definePrefab } from '@vibe-engine/core';

/** Lobby: título, salas abertas (botões criados pelo `lobby.rooms`), entrar rápido e criar com presets. */
export const lobbyPanel = definePrefab('lobby', () => ({
  components: [UiAnchor({ corner: 'center' }), UiStack({ gap: 10, padding: 18, background: '#f4f4f2e6' }), UiFocus()],
  children: {
    title: [UiText({ text: 'shooter 2d pvp', size: 30 })],
    status: [UiText({ text: 'procurando salas...', size: 13, color: '#4a4a4a' })],
    rooms: [UiStack({ gap: 6 })],
    quick: [UiButton({ label: 'entrar rápido' })],
    classic: [UiButton({ label: 'criar sala: clássica (10 abates)' })],
    blitz: [UiButton({ label: 'criar sala: rápida (3 abates, gravidade baixa)' })],
  },
}));

export const roomButton = definePrefab('lobby-room', (p: { label: string; disabled: boolean }) => [UiButton({ label: p.label, disabled: p.disabled })]);
