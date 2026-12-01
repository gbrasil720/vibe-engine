/**
 * Lista compartilhada: as duas fases rodam as mesmas regras. Não define nada
 * (por isso não tem sufixo); cada cena faz `systems: gameplay`. A ordem da
 * lista é a ordem de execução dentro de cada stage. Uma fase com regra a mais
 * faz `systems: [...gameplay, BossFight]`.
 */
import { PlayerController } from './player-controller.system.ts';
import { EnemyPatrol } from './enemy-patrol.system.ts';
import { Contacts } from './contacts.system.ts';
import { PlayerDamage } from './player-damage.system.ts';
import { BulletLifetime, GunControl } from './gun.system.ts';
import { PlayerJuice } from './player-juice.system.ts';
import { Hud } from './hud.system.ts';
import { Pause } from './pause.system.ts';
import { ShockwaveFade } from './shockwave.system.ts';

export const gameplay = [PlayerController, PlayerJuice, GunControl, BulletLifetime, EnemyPatrol, Contacts, PlayerDamage, ShockwaveFade, Hud, Pause];
