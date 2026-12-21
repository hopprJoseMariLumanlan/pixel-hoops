import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Particles } from '../src/particles.js';

test('burst creates 16 particles', () => {
  const p = new Particles();
  p.burst(100, 100, '#FFC800');
  assert.equal(p.list.length, 16);
});

test('dead particles are recycled through the pool, not reallocated', () => {
  const p = new Particles();
  p.burst(100, 100, '#FFC800');
  const firstBatch = [...p.list];
  p.list.forEach((particle) => { particle.life = 1; });
  p.update();
  assert.equal(p.list.length, 0);
  assert.equal(p.pool.length, 16);
  p.burst(100, 100, '#FFC800');
  assert.equal(p.list.length, 16);
  // Every recycled particle is one of the original objects.
  assert.ok(p.list.every((particle) => firstBatch.includes(particle)));
});

test('reset clears live particles', () => {
  const p = new Particles();
  p.burst(1, 1, '#fff');
  p.reset();
  assert.equal(p.list.length, 0);
});
