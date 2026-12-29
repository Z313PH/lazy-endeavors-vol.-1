import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createRng } from '../src/core/math.ts';
import { Timeline } from '../src/core/timeline.ts';
import { buildPeony, PEONY } from '../src/flowers/peony.ts';
import { mergePatches, sampleGlyphs } from '../src/flowers/surface.ts';

test('timeline runs each phase in order and holds finished ones at 1', () => {
  const timeline = new Timeline();
  timeline.phases.forEach((phase, i) => {
    const s = timeline.sample(timeline.startOf(i) + phase.seconds / 2);
    assert.equal(s.phase.id, phase.id);
    timeline.phases.forEach((other, j) => {
      const value = s.values[other.id];
      if (j < i) assert.equal(value, 1);
      else if (j > i) assert.equal(value, 0);
      else assert.ok(value > 0 && value < 1);
    });
  });
});

test('peony geometry is finite, indexed in range and reproducible from its seed', () => {
  const { attributes, index } = mergePatches(buildPeony().patches);
  const vertices = attributes.aLocal.array.length / 4;
  for (const { array } of Object.values(attributes)) assert.ok(array.every(Number.isFinite));
  assert.ok(index.every((i) => i < vertices));
  assert.deepEqual(buildPeony().patches[3].data, buildPeony().patches[3].data);
  assert.notDeepEqual(buildPeony({ ...PEONY, seed: 8 }).patches[3].data, buildPeony().patches[3].data);
});

test('glyphs on tight folds are smaller than glyphs on flat areas', () => {
  const g = sampleGlyphs(buildPeony().patches, 5000, createRng(1), 64, 4);
  assert.equal(g.aGlyph.array.length, 5000 * 4);
  const rows = Array.from({ length: 5000 }, (_, i) => ({ k: g.aShade.array[i * 4 + 2], size: g.aGlyph.array[i * 4 + 1] }));
  rows.sort((a, b) => a.k - b.k);
  assert.ok(rows[4900].size < rows[100].size);
});
