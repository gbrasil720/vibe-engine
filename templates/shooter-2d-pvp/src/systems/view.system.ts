import { UiText, defineSystem } from '@vibe-engine/core';
import { Camera2D } from '@vibe-engine/2d';
import { Fighter } from '../components/fighter.component.ts';
import { Arena } from '../components/gun.component.ts';

/** Câmera e HUD são de cada cliente (`net: 'local'`): seguem e mostram o lutador de `localPlayer`. */
export const LocalView = defineSystem('view.local', {
  stage: 'update',
  update({ world, localPlayer }) {
    const mine = `fighter-${localPlayer}`;
    const cam = world.entity('camera');
    if (cam.read(Camera2D).follow !== mine && world.exists(mine)) cam.write(Camera2D).follow = mine;
    const text = (id: string, value: string) => { if (world.exists(id) && world.entity(id).read(UiText).text !== value) world.entity(id).write(UiText).text = value; };
    const fighters = world.query(Fighter).map((e) => e.read(Fighter));
    const me = world.exists(mine) ? world.entity(mine).read(Fighter) : null;
    text('hud/hp', me ? `vida ${'■'.repeat(me.hp)}${'□'.repeat(me.maxHp - me.hp)}` : '');
    text('scoreboard', [...fighters].sort((a, b) => b.kills - a.kills || a.deaths - b.deaths).map((f) => `${f.owner === localPlayer ? '> ' : '  '}${f.color.padEnd(7)} ${f.kills}/${f.deaths}`).join('\n'));
    const arena = world.entity('arena').read(Arena);
    const winner = fighters.find((f) => f.owner === arena.winner);
    text('waiting', arena.status === 'over' ? `${winner?.owner === localPlayer ? 'você venceu!' : `${winner?.color ?? '?'} venceu`}  ·  nova partida em ${Math.ceil(arena.resetIn / 60)}`
      : !me ? 'conectando...' : me.respawn > 0 ? `renascendo em ${Math.ceil(me.respawn / 60)}` : fighters.length < 2 ? 'abra outra aba para ter um rival' : '');
    text('hud/score', me ? `abates ${me.kills}/${arena.killLimit}  mortes ${me.deaths}${arena.room ? `  ·  ${arena.room}` : ''}` : '');
  },
});
