/** Systems das fases, na ordem em que rodam dentro de cada stage. */
import { PlayerController } from './player-controller.system.ts';
import { EnemyPatrol } from './enemy-patrol.system.ts';
import { Contacts } from './contacts.system.ts';
import { PlayerDamage } from './player-damage.system.ts';
import { FlipbookAnimation } from './flipbook.system.ts';

export const gameplay = [PlayerController, EnemyPatrol, Contacts, PlayerDamage, FlipbookAnimation];
