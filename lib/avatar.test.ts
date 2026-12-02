import { test } from 'node:test';
import assert from 'node:assert/strict';
import { avatarSpec, isAvatarSeed, randomAvatarSeed } from './avatar.ts';

test('the same seed always draws the same face, and seeds vary', () => {
  assert.deepEqual(avatarSpec('k3x9q2'), avatarSpec('k3x9q2'));
  const faces = new Set(Array.from({ length: 200 }, (_, i) => JSON.stringify(avatarSpec(`seed${i}`))));
  assert.ok(faces.size > 150, `only ${faces.size} different faces`);
});

test('random seeds are valid seeds', () => {
  for (let i = 0; i < 100; i++) assert.ok(isAvatarSeed(randomAvatarSeed()));
  for (const bad of ['', 'abc', 'UPPER1', 'a b c d', 'x'.repeat(17), '<svg>']) assert.ok(!isAvatarSeed(bad), bad);
});
