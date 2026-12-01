/** raycast/overlap 2D: geometria contra colliders e tilemap, direto do ECS. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { World } from '@vibe-engine/core';
import { Collider2D, Tilemap, Transform2D, overlap, raycast } from '@vibe-engine/2d';

function arena() {
  const w = new World({ seed: 1 });
  // Parede de tiles 16 px na coluna 10 (x 160–176), linhas 0–9.
  const width = 20, height = 10;
  const tiles = Array.from({ length: width * height }, (_, i) => (i % width === 10 ? 0 : -1));
  w.spawn('map', [Transform2D(), Tilemap({ width, height, tileWidth: 16, tileHeight: 16, layers: [{ name: 'g', tiles, collides: true, z: 0 }] })]);
  w.spawn('shooter', [Transform2D({ x: 20, y: 80 }), Collider2D.box({ width: 16, height: 24 })]);
  w.spawn('box', [Transform2D({ x: 100, y: 80 }), Collider2D.box({ width: 16, height: 24 })]);
  w.spawn('ball', [Transform2D({ x: 100, y: 20 }), Collider2D.circle({ radius: 8 })]);
  w.spawn('pill', [Transform2D({ x: 120, y: 140 }), Collider2D.capsule({ radius: 6, height: 28 })]);
  w.spawn('coin', [Transform2D({ x: 60, y: 80 }), Collider2D.circle({ radius: 4, trigger: true })]);
  w.step(1); // spawns entram no fim do tick
  return w;
}

test('raycast: first solid collider in the way, with point and normal; triggers and ignored entities are skipped', () => {
  const w = arena();
  const hit = raycast(w, { from: { x: 20, y: 80 }, dir: { x: 1, y: 0 }, range: 500, ignore: ['shooter'] });
  assert.equal(hit?.entity, 'box'); // passa pela moeda (trigger)
  assert.deepEqual(hit?.point, { x: 92, y: 80 });
  assert.deepEqual(hit?.normal, { x: -1, y: 0 });
  assert.equal(hit?.distance, 72);
  assert.deepEqual(hit?.at, { x: 100, y: 80, z: 0 });
  // Sem ignore, o raio começa dentro do atirador.
  assert.equal(raycast(w, { from: { x: 20, y: 80 }, dir: { x: 1, y: 0 }, range: 500 })?.entity, 'shooter');
  // Alcance curto: nada.
  assert.equal(raycast(w, { from: { x: 20, y: 80 }, dir: { x: 1, y: 0 }, range: 50, ignore: ['shooter'] }), null);
});

test('raycast: circle, capsule and the tilemap wall', () => {
  const w = arena();
  const ball = raycast(w, { from: { x: 0, y: 20 }, dir: { x: 2, y: 0 }, range: 500 });
  assert.equal(ball?.entity, 'ball');
  assert.ok(Math.abs(ball!.point.x - 92) < 1e-9);
  // A cápsula (raio 6, altura 28) é atingida na ponta de cima, vindo de cima.
  const pill = raycast(w, { from: { x: 120, y: 100 }, dir: { x: 0, y: 1 }, range: 100 });
  assert.equal(pill?.entity, 'pill');
  assert.ok(Math.abs(pill!.point.y - 126) < 1e-9);
  assert.deepEqual(pill?.normal, { x: 0, y: -1 });
  // Atrás da caixa, a parede de tiles: filtro que só aceita a bola deixa a caixa ser atravessada.
  const wall = raycast(w, { from: { x: 20, y: 80 }, dir: { x: 1, y: 0 }, range: 500, filter: (e) => e.id === 'ball' });
  assert.equal(wall?.entity, 'map');
  assert.deepEqual(wall?.point, { x: 160, y: 80 });
  assert.deepEqual(wall?.normal, { x: -1, y: 0 });
  // Diagonal entra na parede pela face certa.
  const diag = raycast(w, { from: { x: 150, y: 10 }, dir: { x: 1, y: 1 }, range: 500, filter: () => false });
  assert.equal(diag?.entity, 'map');
  assert.deepEqual(diag?.point, { x: 160, y: 20 });
});

test('overlap: circle and arc, nearest first; a wall between protects', () => {
  const w = arena();
  w.spawn('behind', [Transform2D({ x: 190, y: 80 }), Collider2D.box({ width: 16, height: 24 })]);
  w.step(1);
  assert.deepEqual(overlap(w, { at: { x: 100, y: 60 }, radius: 40 }).map((h) => h.entity), ['box', 'ball']);
  // Arco para baixo: só a caixa.
  assert.deepEqual(overlap(w, { at: { x: 100, y: 60 }, radius: 40, dir: { x: 0, y: 1 }, angle: 0.6 }).map((h) => h.entity), ['box']);
  // Do lado esquerdo da parede: 'behind' está no raio mas atrás dos tiles.
  assert.deepEqual(overlap(w, { at: { x: 150, y: 80 }, radius: 40, ignore: ['box'] }).map((h) => h.entity), []);
  assert.deepEqual(overlap(w, { at: { x: 150, y: 80 }, radius: 40, ignore: ['box'], walls: false }).map((h) => h.entity), ['behind']);
});

test('without the network, `by` changes nothing', () => {
  const w = arena();
  const a = raycast(w, { from: { x: 20, y: 80 }, dir: { x: 1, y: 0 }, range: 500, ignore: ['shooter'] });
  const b = raycast(w, { from: { x: 20, y: 80 }, dir: { x: 1, y: 0 }, range: 500, ignore: ['shooter'], by: 'local' });
  assert.deepEqual(a, b);
});
