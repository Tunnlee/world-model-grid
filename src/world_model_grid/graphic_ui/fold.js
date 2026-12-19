import { fit, glow, gradient, hash, oval, polygon, spark } from "./geometry.js";

const brass = "#ffdd94";
const pearl = "#fff6d9";
const ink = "#15232e";
const tau = 2 * Math.PI;
const root = (y) => 64 + 9 * Math.sin(y * 0.028) + 4 * Math.cos(y * 0.066);

function page(c) {
  const metal = gradient(
    c,
    26,
    0,
    44,
    0,
    "#291c25",
    "#bd8141",
    brass,
    "#614127",
    ink,
    "#ffe6a0",
    "#af6d41",
  );
  c.fillStyle = metal;
  c.fillRect(26, 0, 43, 600);
  for (let i = 0; i < 24; i++) {
    const y = i * 26;
    polygon(
      c,
      [
        [29, y],
        [39, y - 13],
        [49, y],
        [39, y + 13],
      ],
      ink,
      "#ffd895",
    );
    spark(c, 39, y, 6, brass);
  }
  // The engraved edge of the book is continuous on the left. Each individual
  // leaf loses its binding on the right, at the same contour the flock uses.
  for (let y = -15; y < 625; y += 5) {
    const end = root(y);
    const turn = 9 * Math.sin(y * 0.046);
    const sep = hash(y) % 9;
    polygon(
      c,
      [
        [49, y],
        [end, y + turn],
        [end + sep, y + turn - 1],
        [end - 2, y + turn + 7],
        [49, y + 6],
      ],
      gradient(c, 49, 0, end - 45, 0, "#854124", "#ffdc8c", "#fff5cf", "#fffabb"),
      "#6334227d",
      0.65,
    );
  }
  // Strips of gilding peel away in staggered fans. Narrow inner folds
  // remain attached to each page, the outer faces turn cool and translucent.
  for (const [y, reach, sweep, count] of [
    [65, 95, -62, 6],
    [136, 58, -39, 4],
    [223, 76, -97, 5],
    [364, 60, -42, 3],
    [480, 80, -115, 6],
    [565, 55, -46, 4],
    [616, 77, -42, 6],
  ]) {
    for (let n = 0; n < count; n++) {
      const yy = y + n * 4,
        x = root(yy) - 5,
        end = x + reach - n * 6,
        tip = yy + sweep + 3 * n;
      c.beginPath();
      c.moveTo(x, yy);
      c.bezierCurveTo(x + 24, yy + 9, x + 14, tip + 7, end, tip);
      c.bezierCurveTo(x + 24, tip + 9, x + 23, yy + 17, x, yy + 4);
      c.fillStyle = gradient(
        c,
        x,
        yy,
        end - x,
        tip - yy,
        "#ffe699",
        n % 2 ? pearl : "#ffb345",
        "#fff8e9",
        "#94efff00",
      );
      c.fill();
      if (n % 2 === 0) {
        const xx = end - 5;
        polygon(
          c,
          [
            [xx, tip],
            [xx + 9, tip - 13],
            [xx + 7, tip - 3],
            [xx + 13, tip + 2],
          ],
          n % 4 ? "#affbffb3" : "#fff4c0dc",
        );
      }
    }
  }
  for (let y = 0; y < 600; y += 6) {
    const x = root(y);
    glow(c, x + 5, y, 20, "#ffe99444", 0.75);
    const k = hash(y);
    spark(c, x + (k % 44), y - (k % 7), 1 + (k % 4), k % 2 ? pearl : "#a6faff");
  }
  // The folio clasp: nested diamond with an open book and a polar star.
  c.save();
  c.translate(53, 284);
  for (const sign of [1, -1]) {
    c.save();
    c.scale(1, sign);
    for (let i = 0; i < 5; i++) {
      const x = (i - 2) * 8;
      polygon(
        c,
        [
          [0, 0],
          [x - 4, 40],
          [x, 105 - Math.abs(x) * 3],
          [x + 4, 40],
        ],
        ink,
        brass,
      );
    }
    c.restore();
  }
  for (const r of [46, 39, 35]) {
    polygon(
      c,
      [
        [-r, 0],
        [0, -r * 1.47],
        [r, 0],
        [0, r * 1.47],
      ],
      ink,
      brass,
      r === 39 ? 3 : 1,
    );
  }
  for (let i = 0; i < 60; i++) {
    const a = (i * tau) / 60;
    oval(c, Math.cos(a) * 28, Math.sin(a) * 28, i % 5 ? 0.65 : 1.8, i % 5 ? 0.65 : 1.8, brass);
  }
  glow(c, 0, 0, 28, "#ffe6ae85");
  for (const side of [-1, 1]) {
    c.save();
    c.scale(side, 1);
    polygon(
      c,
      [
        [0, 14],
        [20, 6],
        [22, -6],
        [5, 1],
      ],
      "#bc7836",
      brass,
    );
    polygon(
      c,
      [
        [0, 14],
        [14, 3],
        [17, -13],
        [3, -3],
      ],
      pearl,
      brass,
    );
    c.restore();
  }
  spark(c, 0, -7, 15, "#ffcd68");
  c.restore();
}

export function crane(c, x, y, size, phase) {
  c.save();
  c.translate(x, y);
  c.scale(size, size);
  const lift = Math.sin(phase) * 0.72;
  polygon(
    c,
    [
      [-3, 2],
      [-9, -8 + lift * 9],
      [5, 0],
    ],
    "#ffb06a",
  );
  polygon(
    c,
    [
      [-16, -3],
      [-2, 6],
      [9, 1],
    ],
    "#ffc875",
    pearl,
    0.45,
  );
  polygon(
    c,
    [
      [-2, 6],
      [10, -7],
      [7, 1],
    ],
    pearl,
  );
  polygon(
    c,
    [
      [10, -7],
      [14, -4],
      [8, -5],
    ],
    "#ffb961",
  );
  polygon(
    c,
    [
      [-3, 5],
      [-10, -6 - lift * 12],
      [6, -1],
    ],
    "#fff9d9",
  );
  polygon(
    c,
    [
      [-3, 5],
      [-10, -6 - lift * 12],
      [0, 1],
    ],
    "#ffe090",
  );
  c.restore();
}

export class Fold {
  constructor() {
    this.box = document.querySelector("#fold");
    this.still = this.box.querySelector("#page");
    this.live = this.box.querySelector("#flight");
  }
  resize() {
    const { clientWidth: w, clientHeight: h } = this.box;
    const narrow = w > h;
    const base = fit(this.still, w, h);
    this.c = fit(this.live, w, h);
    for (const c of [base, this.c]) {
      if (narrow) {
        c.translate(w, 0);
        c.rotate(Math.PI / 2);
      }
      c.scale((narrow ? h : w) / 200, (narrow ? w : h) / 600);
    }
    page(base);
  }
  draw(t) {
    const c = this.c;
    c.clearRect(0, 0, 200, 600);
    for (let i = 0; i < 43; i++) {
      const f = (t * (0.21 + (hash(i) % 14) * 0.01) + i * 0.618) % 1;
      const y = hash(i + 50) % 630;
      const x = root(y) + (y < 215 ? 120 : 82) * f;
      const dy = y - 60 * f + 14 * Math.sin(6 * f + i) * f;
      c.globalAlpha = Math.sin(Math.PI * f);
      if (i % 6 === 0) crane(c, x, dy, 0.35 + f * 1.15, t * 5 + i);
      else spark(c, x, dy, 2 + (hash(i) % 6), i % 3 ? pearl : "#8ffaff");
    }
    c.globalAlpha = 1;
    spark(c, 53, 269, 7 + Math.sin(t * 2) * 3, "#ffffff");
  }
}
