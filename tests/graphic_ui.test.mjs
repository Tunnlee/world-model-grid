import test from "node:test";
import assert from "node:assert/strict";
import { pairs, Realm, variant } from "../src/world_model_grid/graphic_ui/cast.js";
import { project } from "../src/world_model_grid/graphic_ui/geometry.js";
import { Marks } from "../src/world_model_grid/graphic_ui/discrepancy.js";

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

test("a late frame still draws both stages and reuses the static floor", () => {
  const scenes = [];
  let rebuilds = 0, blits = 0;
  const worlds = ["reality", "dream"].map(id => Object.assign(Object.create(Realm.prototype), {
    state: { status: "running" }, dream: id === "dream", since: 0, duration: 225, from: null,
    floor: { width: 590, height: 530 }, floorTop: 120,
    order: [], front: { hidden: true }, w: 590, h: 530, floorDirty: true, whisper() {},
    prepareFloor() { this.floorDirty = false; rebuilds++; },
    actors: {
      clearRect() {}, save() {}, resetTransform() {}, restore() {},
      drawImage(image, ...rects) {
        assert.deepEqual(rects, [0, 120, 590, 410, 0, 120, 590, 410]);
        blits++;
      },
    },
    show: { draw(c, t) { scenes.push([id, t]); } },
  }));
  for (const t of [1000, 1016, 1100, 1117]) {
    for (const world of worlds) world.draw(t, false);
    assert.deepEqual(scenes.splice(0), [["reality", t / 1000], ["dream", t / 1000]]);
  }
  assert.equal(rebuilds, 2);
  assert.equal(blits, 8);
  worlds[1].floorDirty = true;
  for (const world of worlds) world.draw(1134, false);
  assert.equal(rebuilds, 3);
});

test("a disappeared piece keeps all six sprite fragments until the dissolve ends", () => {
  const marks = Object.assign(Object.create(Marks.prototype), {
    projection: project(590, 530, true, false), shards: [],
  });
  const sprite = { width: 53, height: 53 };
  const sources = [];
  const c = {
    save() {}, restore() {}, getTransform: () => ({ a: 1 }), setTransform() {},
    drawImage(node, x, y, width, height) {
      assert.equal(node, sprite);
      sources.push([x, y, width, height]);
    },
  };
  marks.dissolve(sprite, 15, 300);
  for (const t of [300, 449, 609]) {
    marks.draw(c, t);
    assert.equal(sources.length, 6);
    assert.equal(new Set(sources.map(rect => rect.join())).size, 6);
    assert.ok(Math.abs(sources.reduce((a, [, , w, h]) => a + w * h, 0) - 53 ** 2) < 1e-8);
    sources.length = 0;
  }
  marks.draw(c, 610);
  assert.equal(sources.length, 0);
  assert.equal(marks.shards.length, 0);
});

test("a new seed or a changed discrepancy invalidates the cached floor", () => {
  const marks = Object.create(Marks.prototype);
  const first = { extra: [[1, 2]], missing: [], agent_only: [] };
  assert.equal(marks.changed(first, 42), true);
  assert.equal(marks.changed(structuredClone(first), 42), false);
  assert.equal(marks.changed(first, 10), true);
  assert.equal(marks.changed({ ...first, extra: [[1, 3]] }, 10), true);
  assert.equal(marks.changed(null, 10), true);
  assert.equal(marks.changed(null, 10), false);
});

test("overlapping dissolves retain per-step opacity, rotation and DPR at 4×", () => {
  const projection = project(630, 562, true, false);
  const marks = Object.assign(Object.create(Marks.prototype), { projection, shards: [] });
  const sprite = { width: 59, height: 59 };
  marks.dissolve(sprite, 1, 0);
  marks.dissolve(sprite, 5, 160);
  marks.dissolve(sprite, 9, 160);
  const calls = [];
  const c = {
    save() {}, restore() {}, getTransform: () => ({ a: 1.25 }),
    setTransform(...args) { calls.push([this.globalAlpha, ...args]); },
    drawImage() {},
  };
  marks.draw(c, 160);
  assert.equal(calls.length, 18);
  const at = projection.cell(9);
  const side = at.size * 1.16;
  const [opacity, a, b, , d, x, y] = calls[0];
  // The easing lookup approximates its endpoints by bisection.
  assert.ok(Math.abs(opacity - .82) < 1e-8);
  assert.ok(Math.abs(a - 1.25) < 1e-8);
  assert.equal(d, a);
  assert.ok(Math.abs(b) < 1e-8);
  assert.ok(Math.abs(x - 1.25 * (at.x - side / 3)) < 1e-8);
  assert.ok(Math.abs(y - 1.25 * (at.foot - side / 2)) < 1e-8);
  assert.deepEqual(calls[6].slice(0, 5), calls[0].slice(0, 5));
  assert.ok(calls[12][0] > 0 && calls[12][0] < opacity);
  assert.ok(calls[12][2] < 0);
  calls.length = 0;
  marks.draw(c, 310);
  assert.equal(calls.length, 12);
  marks.cancel();
  assert.equal(marks.shards.length, 0);
});

test("only Reality can move a lone Red without invalidating the obstacle layer", () => {
  for (const dream of [false, true]) {
    const id = dream ? "dream" : "reality";
    const projection = project(630, 562, dream, false);
    const realm = Object.assign(Object.create(Realm.prototype), {
      root: { id }, dream, projection, entities: new Map(),
      cells: Array.from({ length: 64 }, (_, key) => projection.cell(key)),
      art: new Map(Array.from({ length: 32 }, (_, i) => [i, { contact: {}, node: {} }])),
      metrics: Array.from({ length: 5 }, () => ({ dataset: {}, querySelector: () => ({}) })),
      caption: { dataset: {} }, show: {}, shimmer: {}, track: { style: {} },
      back: { setAttribute() {} },
    });
    function update(step, birds, pig) {
      const grid = Array.from({ length: 8 }, () => Array(8).fill(0));
      for (const key of birds) grid[key >> 3][key % 8] = 2;
      grid[pig >> 3][pig % 8] = 1;
      realm.accept({
        [id]: { step, grid, status: "running", reward: 0, total: 0 },
        seed: 42, limit: 100,
      }, step === 0, 160, step * 160);
    }
    update(0, [1], 17);
    const pig = realm.entities.get(17);
    assert.equal(realm.floorDirty, true);
    realm.floorDirty = false;
    update(1, [2], 17);
    assert.equal(realm.floorDirty, dream);
    assert.equal(realm.from, 1);
    assert.equal(realm.entities.get(17), pig);
    assert.equal(realm.movingContact, dream ? null : realm.entities.get(2));
    realm.floorDirty = false;
    update(2, [3], 18);
    assert.equal(realm.floorDirty, true);
    if (dream) {
      update(3, [4, 5], 18);
      assert.equal(realm.from, null);
      update(4, [6], 18);
      assert.equal(realm.from, null);
    }
    update(0, [6], 18);
    assert.equal(realm.from, null);
    assert.equal(realm.floorDirty, true);
  }
});

test("Dream reuses its native fade and draws all 28 stars until it settles", () => {
  const realm = Object.assign(Object.create(Realm.prototype), {
    show: { ended: true }, shade: {}, w: 630, h: 562,
  });
  const fades = [];
  let stars = 0;
  const context = {
    globalAlpha: 1,
    save() { this.savedAlpha = this.globalAlpha; },
    restore() { this.globalAlpha = this.savedAlpha; },
    resetTransform() {},
    drawImage(image, ...args) {
      assert.equal(image, realm.shade);
      assert.deepEqual(args, [0, 0]);
      fades.push(this.globalAlpha);
    },
    beginPath() {}, moveTo() {}, lineTo() {}, closePath() {},
    fill() {
      assert.equal(this.globalAlpha, 1);
      stars++;
    },
  };
  for (const time of [0, 650, 1299, 1300]) {
    stars = 0;
    realm.finale(context, time, false, false);
    assert.equal(stars, time < 1300 ? 28 : 0);
    assert.equal(realm.settled, time >= 1300);
  }
  assert.deepEqual(fades, [0, .5, 1299 / 1300, 1]);
});
