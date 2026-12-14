import assert from 'node:assert/strict';
import test from 'node:test';
import { createCombat, tickCombat, GUARDIAN_HEALTH, MAX_HEALTH, WIDTH } from './combat.ts';

const idle = { direction: { x: 0, y: 0 }, pulse: false, dash: false };
function start() {
  const game = createCombat();
  game.status = 'running';
  return game;
}
function advance(game, count, input = idle) {
  for (let index = 0; index < count; index++) tickCombat(game, input);
}

test('fixed input reproduces the same encounter and respects arena bounds', () => {
  const first = start();
  const second = start();
  for (const game of [first, second]) {
    advance(game, 100, { ...idle, direction: { x: 1, y: 0 } });
    assert.equal(game.player.x, WIDTH - 20);
    advance(game, 72, { ...idle, direction: { x: -1, y: -1 }, pulse: true, dash: true });
  }
  assert.deepEqual(first, second);
});

test('one pulse hits the guardian only once and the next pulse respects recharge', () => {
  const game = start();
  game.player = { x: 180, y: 211 };
  advance(game, 26, { ...idle, pulse: true });
  assert.equal(game.guardianHealth, GUARDIAN_HEALTH - 15);
  assert.ok(game.pulseCooldown > 0);
});

test('blast is announced before applying damage and a dash evades the blast', () => {
  const game = start();
  advance(game, 108);
  assert.equal(game.health, MAX_HEALTH);
  assert.ok(game.warning);
  advance(game, game.warning.ticks - 1);
  const dashing = structuredClone(game);
  tickCombat(game, idle);
  tickCombat(dashing, { ...idle, dash: true });
  assert.equal(game.health, MAX_HEALTH - 25);
  assert.equal(dashing.health, MAX_HEALTH);
});

test('an unresponsive traveler loses and a near-range pulse sequence can win', () => {
  const idleGame = start();
  advance(idleGame, 1600);
  assert.equal(idleGame.status, 'lost');
  const active = start();
  active.player = { x: 180, y: 207 };
  advance(active, 620, { ...idle, pulse: true });
  assert.equal(active.status, 'won');
  assert.equal(active.guardianHealth, 0);
  assert.equal(active.warning, null);
});
