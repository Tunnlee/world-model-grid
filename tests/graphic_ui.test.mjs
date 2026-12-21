import test from "node:test";
import assert from "node:assert/strict";
import { pairs, variant } from "../src/world_model_grid/graphic_ui/cast.js";
import { project } from "../src/world_model_grid/graphic_ui/geometry.js";

test("every foot stays inside its cell across views, banks and viewport sizes", () => {
  for (const [width, height] of [[320, 288], [590, 530], [960, 798]]) {
    for (const dream of [false, true]) {
      for (const overhead of [false, true]) {
        const { point, cell } = project(width, height, dream, overhead);
        for (let key = 0; key < 64; key++) {
          const col = key % 8, row = key >> 3;
          const { x, y, foot, size } = cell(key);
          const [x0, y0] = point(col, row), [x1, y1] = point(col + 1, row + 1);
          assert.ok(0 < x0 && x0 < x && x < x1 && x1 < width);
          assert.ok(0 < y0 && y0 < y && y < foot && foot < y1 && y1 < height);
          assert.ok(size > 0);
          if (overhead) assert.ok(Math.abs((x1 - x0) - (y1 - y0)) < 1e-6);
        }
      }
    }
  }
});

test("whispers use disjoint adjacent pairs without wrapping across a row", () => {
  assert.deepEqual(pairs([7, 8]), []);
  assert.deepEqual(pairs([0, 9, 10, 11, 62, 63]), [[0, 9], [10, 11]]);
  assert.deepEqual(pairs([0, 9, 63]), [[0, 9]]);
  assert.deepEqual(pairs([9, 63]), []);
});

test("the pig cast is independent of decode order, world and replay", () => {
  const keys = Array.from({ length: 64 }, (_, i) => i);
  const cast = (seed) => keys.map((key) => variant(seed, key));
  for (const seed of [0, 42, 2 ** 32 - 1]) {
    const initial = cast(seed);
    assert.deepEqual(new Set(initial), new Set([1, 2, 3]));
    assert.deepEqual(keys.toReversed().map((k) => variant(seed, k)).reverse(), initial);
    assert.deepEqual(cast(seed), initial);
  }
  assert.notDeepEqual(cast(0), cast(42));
});
