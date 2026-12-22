import { fit, glow, gradient, hash, oval, polygon, spark, stamp } from "./geometry.js";

const brass = "#ffdd94", pearl = "#fff6d9", ink = "#112032";
const tau = 2 * Math.PI;
const spine = y => 60 + 7 * Math.sin(y * .019 - 1) + 4 * Math.sin(y * .036);
const dialY = 284;
const dialX = 62.5; // The seam is 5/16 of the way across the original fold.

function thread(c, lane, color, width) {
  c.beginPath();
  for (let y = -5; y <= 605; y += 5) c.lineTo(spine(y) + lane, y);
  c.lineWidth = width;
  c.strokeStyle = color;
  c.stroke();
}

// The stable bank is inked once. The graduated marks share the curve of
// the gold pulses so their spacing stays constant even on a narrow screen.
function channel(c) {
  c.fillStyle = gradient(c, 0, 0, 130, 0, "#06121c00", "#091924c7", "#11152cfc", "#19173c9a", "#1a103100");
  c.fillRect(0, 0, 130, 600);
  thread(c, 0, "#071a29cf", 56);
  thread(c, -9, "#164145ab", 30);
  thread(c, 13, "#322956bc", 26);
  const gilt = gradient(c, 0, 0, 0, 600, "#9d6745", pearl, brass, "#c48e50", pearl, brass, "#bb7b4a");
  for (const [lane, width] of [[-27, 1], [-24, 2], [-15, .85], [-7, 1], [0, 1.8]]) {
    thread(c, lane, gilt, width);
  }
  thread(c, -10, "#ffba4344", 8);
  thread(c, -10, pearl, 1.2);
  for (let y = 0; y <= 600; y += 5) {
    const major = y % 30 === 0;
    const x = spine(y);
    c.fillStyle = major ? brass : "#f7cf8ab5";
    c.fillRect(x - 24, y, major ? 9 : 4, major ? 1.4 : .75);
    if (major) {
      polygon(c, [[x - 10,y - 6],[x - 6,y],[x - 10,y + 6],[x - 14,y]], ink, brass);
      spark(c, x - 10, y, 3, pearl);
    }
  }
  for (let i = 0; i < 9; i++) {
    const lane = i * 2.7 + 2;
    thread(c, lane, i % 2 ? "#7ffaff63" : "#fee3ff58", .8);
  }
  for (let i = 0; i < 90; i++) {
    const y = hash(i) % 600;
    spark(c, spine(y) + (hash(i + 7) % 72) - 34, y, i % 7 ? 1 : 2.7, "#fff3bcad");
  }
}

// Reuse the folio's open book and Art Deco points as a clock escapement.
function clasp(c) {
  const metal = gradient(c, -40, -40, 74, 74, "#9b5b36", pearl, "#ba7734", brass, "#ffefb9");
  glow(c, 0, 0, 61, "#ffbd4e61", 1.5);
  for (const side of [-1, 1]) {
    c.save();
    c.scale(1, side);
    for (let i = -2; i <= 2; i++) {
      const x = i * 8;
      polygon(c, [[0, 0], [x - 4, 35], [x, 99 - Math.abs(i) * 19], [x + 4, 35]], ink, metal);
    }
    polygon(c, [[0, 26], [-7, 51], [0, 81], [7, 51]], metal, brass);
    spark(c, 0, 60, 7, ink);
    c.restore();
  }
  polygon(c, [[-51, 0], [0, -65], [51, 0], [0, 65]], ink, metal, 2);
  for (const r of [45, 42, 34, 30]) {
    oval(c, 0, 0, r, r, ink, metal, r === 42 ? 3 : 1);
  }
  c.save();
  for (let i = 0; i < 60; i++) {
    c.fillStyle = i % 5 ? "#c7a776" : pearl;
    c.fillRect(-.75, -39, 1.5, i % 5 ? 2 : 5);
    c.rotate(tau / 60);
  }
  c.restore();
  glow(c, 0, 0, 29, "#ffcf6d6e");
  for (const side of [-1, 1]) {
    c.save();
    c.scale(side, 1);
    polygon(c, [[0, 14], [20, 6], [22, -6], [5, 1]], "#bc7836", brass);
    polygon(c, [[0, 14], [14, 3], [17, -13], [3, -3]], pearl, brass);
    c.restore();
  }
  spark(c, 0, -8, 15, brass);
}

// The five tributaries and twelve flecks per branch share fixed offsets.
// Keep the phase, spread and alpha continuous on every frame.
const branches = [-43, 82, 218, 346, 477].map((y, index) => ({
  y, x: spine(y) + 6, tip: spine(y + 149) + 12,
  tint: index % 2 ? "#aafaff" : "#ffc1f6",
}));
const flecks = Array.from({ length: 12 }, (_, i) => ({
  offset: i * .618, travel: 19 + hash(i) % 31, rise: hash(i + 6) % 38,
  radius: i % 3 ? 4 : 8,
}));

// Bezier forks share a source, but each sweep separates into a curved
// translucent ribbon, a filament, and small detached flecks downstream.
function fork(c, index, reach, amplitude, phase) {
  const { x, y, tip, tint } = branches[index];
  const wave = Math.sin(phase), drift = amplitude * wave;
  const width = reach * (.82 + .17 * wave);
  const crest = x + width, turn = y + 68 + 12 * Math.sin(phase + 1);
  const wash = gradient(c, x, y, width, 0, "#81faff0a", "#93c5ff51", tint + "99", "#fff1ddbb");
  c.beginPath();
  c.moveTo(x, y);
  c.bezierCurveTo(x + 3, y + 50, crest + drift, turn - 28, crest, turn);
  c.bezierCurveTo(crest, turn + 34, tip, y + 95, tip, y + 149);
  c.bezierCurveTo(tip - 9, y + 100, crest - 12, turn + 25, crest - 14, turn);
  c.bezierCurveTo(crest - 18, turn - 28, x, y + 50, x, y);
  c.fillStyle = wash;
  c.fill();
  for (let i = 0; i < 5; i++) {
    const split = i * i * .055;
    const edge = crest + (split - .25) * width * .76;
    c.beginPath();
    c.moveTo(x + i, y);
    c.bezierCurveTo(x + i, y + 50, edge + drift, turn - 32, edge, turn);
    if (i === 4) {
      // The outside filament breaks away and folds into a paper bird.
      const end = edge + width * .34;
      c.quadraticCurveTo(edge - 2, turn + 22, end, turn + 28);
    } else {
      c.bezierCurveTo(edge, turn + 31, tip + 6 * i, y + 94, tip + wave * i, y + 149);
    }
    c.strokeStyle = i === 3 ? "#fff9e4" : tint + (i % 2 ? "c2" : "8a");
    c.lineWidth = i === 3 ? 1.6 : .8;
    c.stroke();
  }
  if (index === 1 || index === 3) {
    const age = (phase / tau) % 1;
    c.globalAlpha = Math.sin(age * Math.PI);
    crane(c, crest + width * .72 + age * 26, turn + 30 - age * 59,
      .46 + age * .53, phase * 6);
  }
  for (let i = 0; i < flecks.length; i++) {
    const { offset, travel, rise, radius } = flecks[i];
    const f = (phase * .22 + offset) % 1;
    const px = crest - 4 + f * travel;
    const py = turn + 58 * f - rise;
    c.globalAlpha = Math.sin(Math.PI * f);
    spark(c, px, py, (1 - f) * radius, i % 2 ? tint : pearl);
  }
  c.globalAlpha = 1;
}

// The paper body is rigid. Only the two wings change shape.
let paper;
export function crane(c, x, y, size, phase) {
  paper ??= {
    hull: new Path2D("M-16 -3L-2 6L9 1Z"),
    neck: new Path2D("M-2 6L10 -7L7 1Z"),
    beak: new Path2D("M10 -7L14 -4L8 -5Z"),
  };
  c.save();
  c.translate(x, y);
  c.scale(size, size);
  const lift = Math.sin(phase) * .72;
  c.beginPath();
  c.moveTo(-3, 2);
  c.lineTo(-9, -8 + lift * 9);
  c.lineTo(5, 0);
  c.fillStyle = "#ffb06a";
  c.fill();
  c.fillStyle = "#ffc875";
  c.fill(paper.hull);
  c.strokeStyle = pearl;
  c.lineWidth = .45;
  c.stroke(paper.hull);
  c.fillStyle = pearl;
  c.fill(paper.neck);
  c.fillStyle = "#ffb961";
  c.fill(paper.beak);
  for (let i = 0; i < 2; i++) {
    c.beginPath();
    c.moveTo(-3, 5);
    c.lineTo(-10, -6 - lift * 12);
    c.lineTo(i ? 0 : 6, i ? 1 : -1);
    c.fillStyle = i ? "#ffe090" : "#fff9d9";
    c.fill();
  }
  c.restore();
}

export class Fold {
  constructor() {
    this.box = document.querySelector("#fold");
    this.still = this.box.querySelector("#page");
    this.live = this.box.querySelector("#flight");
    this.energy = this.target = 0;
  }

  compare(sync, diff, reset) {
    // A pulse is launched by a new aligned snapshot, never by the animation clock.
    this.pulse = diff && !reset ? performance.now() / 1000 : null;
    this.target = sync ? (diff ? Math.sqrt(diff.different / diff.cells) : 0) : .28;
    if (reset || !diff) this.energy = this.target;
  }

  resize() {
    const { clientWidth: w, clientHeight: h } = this.box;
    const narrow = w > h;
    if (!w || !h) return;
    const base = fit(this.still, w, h);
    this.c = fit(this.live, w, h, { desynchronized: true });
    this.aspect = (narrow ? w / h : h / w) / 3;
    for (const c of [base, this.c]) {
      if (narrow) {
        c.translate(w, 0);
        c.rotate(Math.PI / 2);
      }
      c.scale((narrow ? h : w) / 200, (narrow ? w : h) / 600);
    }
    channel(base);
    // On very wide displays preserve a circular dial within the gap.
    this.dialScale = Math.min(1, this.aspect * 1.25);
    base.translate(dialX, dialY);
    base.scale(this.dialScale, this.dialScale / this.aspect);
    clasp(base);

    // Copy the opaque dial once, in device pixels. Stamping it over the
    // river avoids running every curved filament through an inverse clip.
    const { e, f, a, b } = base.getTransform();
    const radius = 45 * Math.hypot(a, b);
    const x = Math.floor(e - radius), y = Math.floor(f - radius);
    const dial = document.createElement("canvas");
    dial.width = dial.height = Math.ceil(2 * radius) + 2;
    const ctx = dial.getContext("2d");
    ctx.beginPath();
    ctx.arc(e - x, f - y, radius, 0, tau);
    ctx.clip();
    ctx.drawImage(this.still, -x, -y);
    this.dial = { dial, x, y };

    // Only the vertical bank fades into the HUD. Apply its fixed mask at
    // resize so the compositor can present both canvases without a mask pass.
    if (!matchMedia("(max-width: 740px)").matches) {
      const { width, height } = this.still;
      base.save();
      base.resetTransform();
      base.globalCompositeOperation = "destination-in";
      base.fillStyle = gradient(base, 0, height * .92, 0, height * .08, "#000", "#0000");
      base.fillRect(0, 0, width, height);
      base.restore();
    }
    this.beacon = stamp(this.c, -10, -18, 20, 36, c => {
      glow(c, 0, 0, 10, "#ffd072ae", 1.8);
      spark(c, 0, 0, 7, pearl);
    });
  }

  draw(t, quiet) {
    const c = this.c;
    if (!c) return;
    const dt = Math.max(0, t - (this.lastTime ?? t));
    this.lastTime = t;
    this.energy = quiet ? this.target : this.target + (this.energy - this.target) * Math.exp(-10 * dt);
    c.clearRect(0, 0, 200, 600);
    for (let i = 0; i < 10; i++) {
      const y = (t * 30 + 60 * i) % 600;
      if (Math.abs(y - dialY) < 62 / this.aspect * this.dialScale) continue;
      const x = spine(y) - 10;
      this.beacon(c, x, y);
    }
    for (let i = 0; i < branches.length; i++) {
      const phase = t * 1.1 + i * 2.42;
      const reach = (i < 2 ? 30 : 20) + (i < 2 ? 76 : 32) * this.energy;
      fork(c, i, reach, 4 + 21 * this.energy, phase);
    }
    if (!quiet && this.pulse !== null) {
      const age = (t - this.pulse) / .62;
      if (age >= 0 && age < 1) {
        const y = 600 * age;
        const x = spine(y);
        glow(c, x, y, 23, "#fff1afc4", 1.8);
        spark(c, x, y, 11, pearl);
        spark(c, x + 14 + 20 * this.energy, y - 8, 9, "#bafaff");
      }
    }
    const { dial, x, y } = this.dial;
    c.save();
    c.resetTransform();
    c.drawImage(dial, x, y);
    c.restore();
    c.save();
    c.translate(dialX, dialY);
    c.scale(this.dialScale, this.dialScale / this.aspect);
    // The gold hand completes one turn per minute.
    c.rotate(tau * (t % 60) / 60);
    polygon(c, [[0,-46],[-3,-36],[0,-32],[3,-36]], pearl, brass);
    spark(c, 0, -41, 7, "#ffffff");
    c.restore();
    // A sheet crosses the binding just before the flock reaches the moon.
    for (let i = 0; i < 4; i++) {
      const u = ((t + 2 - i * .22) % 14) / 4;
      if (u < 0 || u > 1) continue;
      c.globalAlpha = Math.min(1, 8 * u, 8 * (1 - u));
      crane(c, 190 * u, 176 - 128 * u + i * 9 + 15 * Math.sin(u * tau), 1.22 - .13 * i, t * 8 + i);
    }
    c.globalAlpha = 1;
  }
}
