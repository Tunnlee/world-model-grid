import { fit, gradient, glow, oval, polygon, spark } from "./geometry.js";
import { crane } from "./fold.js";

const gold = "#ffcf78",
  pale = "#fff3c4",
  night = "#221b35";
const clamp = (x) => Math.max(0, Math.min(1, x));
const beat = (x, d) => Math.sin(Math.PI * clamp(x / d));
const tau = 2 * Math.PI;

// The elevator opens briefly, then closes. Its rotating indicator and the
// pendants have different masses and keep moving between arrivals.
function lobby(c, t, aspect) {
  const phase = t % 16;
  const door = clamp((phase - 4) / 1.2) - clamp((phase - 8) / 1.5);
  const gap = 19 * (0.5 - 0.5 * Math.cos(Math.PI * door));
  for (const sign of [-1, 1]) {
    const x = 300 + sign * 143;
    glow(c, x, 107, 62, "#ffe4a341", 1.18);
    for (let i = 0; i < 5; i++) {
      c.save();
      c.translate(x + (i - 2) * 13, 112);
      c.rotate(Math.sin(t * 1.12 + sign + i * 0.25) * 0.065);
      const length = 73 - Math.abs(i - 2) * 14;
      c.fillStyle = "#ffdc92";
      c.fillRect(-0.7, 0, 1.4, length);
      polygon(
        c,
        [
          [-3, length],
          [0, length - 9],
          [3, length],
          [0, length + 10],
        ],
        pale,
        gold,
      );
      spark(c, 0, length, 5 + 5 * Math.sin(t * 2.7 + i + sign), pale);
      c.restore();
    }
  }
  c.save();
  c.translate(300, 168);
  c.scale(0.89 * aspect, 1);
  oval(c, 0, 0, 34, 30, gradient(c, -34, 0, 68, 0, "#744225", pale, "#a95c35"), gold, 2);
  oval(c, 0, 0, 30, 26, "#19292b", night, 1);
  for (let i = 0; i < 11; i++) {
    const a = (i - 5) * 0.42;
    oval(c, Math.sin(a) * 24, -Math.cos(a) * 20, 1.3, 1.3, pale);
  }
  c.save();
  c.rotate(Math.sin(t * 0.4) * 1.74);
  polygon(
    c,
    [
      [-2, 7],
      [0, -23],
      [2, 7],
    ],
    gold,
    pale,
  );
  c.restore();
  oval(c, 0, 0, 4, 4, gold);
  c.restore();
  if (gap > 0) {
    glow(c, 300, 242, 2 * gap, "#fff09888", 2);
    c.fillStyle = gradient(c, 300 - gap, 0, gap * 2, 0, "#ffab4e", "#fffee0", "#ffab4e");
    c.fillRect(300 - gap, 212, 2 * gap, 65);
    polygon(
      c,
      [
        [300 - gap, 277],
        [300 + gap, 277],
        [300 + gap * 2, 320],
        [300 - gap * 2, 320],
      ],
      "#ffcc6860",
    );
  }
}

function bowler(c, y, a) {
  c.save();
  c.translate(0, y);
  c.rotate(a);
  const silk = gradient(c, -24, 0, 48, 0, night, "#78497c", "#2d2851", "#101229");
  polygon(
    c,
    [
      [-16, 0],
      [-22, -28],
      [22, -28],
      [16, 0],
    ],
    silk,
    gold,
    1.5,
  );
  oval(c, 0, -28, 22, 5, "#583266", gold);
  c.fillStyle = "#e75744";
  c.fillRect(-17, -9, 34, 8);
  oval(c, 0, 0, 30, 5, night, gold, 1.5);
  spark(c, 12, -6, 6, pale);
  c.restore();
}

function skyline(c, t, aspect, fade) {
  // A silent-film double take. A passing flock knocks off the moon's hat.
  // The hat hovers, drops, then coughs up a much smaller hat.
  const p = t % 14;
  const hop = beat(p - 3.5, 2.2),
    recoil = beat(p - 5.6, 0.45);
  const puff = beat(p - 6.4, 2.7);
  c.save();
  c.translate(300, 119 + 4 * Math.sin(t * 1.1));
  c.scale(aspect * (1 - fade * 0.99), 1);
  c.translate(0, fade * fade * 102);
  c.rotate(fade * 2);
  c.rotate(-0.15 + Math.sin(t * 0.8) * 0.05 + recoil * 0.1);
  c.scale(1 + 0.08 * recoil, 1 - 0.12 * recoil);
  glow(c, 0, 0, 123, "#ffa85872");
  c.beginPath();
  c.arc(0, 0, 55, -1.39, 1.21, true);
  c.bezierCurveTo(-28, 37, -27, -31, 10, -54);
  c.fillStyle = gradient(c, -52, 0, 63, 0, "#fba045", "#ffde86", "#fffbd9");
  c.fill();
  c.strokeStyle = pale;
  c.lineWidth = 2;
  c.stroke();
  polygon(
    c,
    [
      [-20, -6],
      [-4, 6],
      [-24, 11],
    ],
    gold,
    pale,
  );
  const blink = beat((p % 4) - 2.2, 0.23);
  oval(c, -31, -8, 4, (1 - blink) * 9 + 1, night);
  oval(c, -30, -11, 1.4, (1 - blink) * 2, pale);
  oval(c, -40, 8, 7, 4, "#ff9374");
  c.beginPath();
  c.moveTo(-39, 18);
  c.quadraticCurveTo(-27, 29, -19, 18);
  c.strokeStyle = night;
  c.lineWidth = 2.5;
  c.stroke();
  bowler(c, -43 - hop * 43, -0.23 + hop * 0.75);
  if (puff > 0) {
    c.save();
    c.translate(8 + puff * 64, -60 - puff * 23);
    c.scale(puff * 0.53, puff * 0.53);
    bowler(c, 0, puff);
    c.restore();
  }
  c.restore();
  if (p > 1 && p < 7)
    for (let i = 0; i < 4; i++) {
      const u = (p - 1 - i * 0.22) / 4.8;
      if (u <= 0 || u >= 1) continue;
      const x = 600 * u,
        y = 112 + Math.sin(u * tau + 1) * 40 + i * 6;
      crane(c, x, y, 1.12 - i * 0.1, t * 8 + i);
    }
  // The sky piano fires a chord: notes leave the keys one by one and
  // ricochet toward the horn on the opposite bank.
  for (let i = 0; i < 6; i++) {
    const f = (p - 9 - i * 0.14) / 3.6;
    if (f < 0 || f > 1) continue;
    const x = 528 - f * 395,
      y = 260 - 142 * f - 156 * beat(f, 1) + i * 6;
    c.save();
    c.translate(x, y);
    c.rotate(0.28 + tau * f);
    glow(c, 0, 0, 17, "#ffbd5477");
    oval(c, 0, 0, 6, 4, pale);
    c.fillStyle = gold;
    c.fillRect(4, -18, 2, 18);
    polygon(
      c,
      [
        [4, -18],
        [14, -15],
        [14, -9],
        [4, -13],
      ],
      gold,
    );
    c.restore();
  }
  for (let i = 0; i < 11; i++) {
    const x = (i * 107 + 28) % 580,
      y = 30 + ((i * 59) % 154);
    spark(c, x, y, 3 + 3 * Math.sin(t * 2 + i * 1.8), pale);
  }
}

export class Theatre {
  constructor(root, dream) {
    this.canvas = root.querySelector(".show");
    this.paint = dream ? skyline : lobby;
    this.dream = dream;
  }
  resize(w, h) {
    const height = Math.ceil(h * 0.4);
    this.canvas.style.left = this.dream ? "0" : "12%";
    if (!this.dream) w *= 0.76;
    this.aspect = Math.min(1.1, (h * (this.dream ? 0.85 : 0.74)) / (this.dream ? w : w / 0.76));
    this.canvas.style.width = w + "px";
    this.canvas.style.height = height + "px";
    this.c = fit(this.canvas, w, height);
    this.c.scale(w / (this.dream ? 600 : 456), (h * (this.dream ? 0.85 : 0.74)) / 600);
    if (!this.dream) this.c.translate(-72, 0);
  }
  clear() {
    this.c.clearRect(0, 0, 600, 330);
  }
  draw(t, age) {
    if (this.overhead) return;
    const fade = this.ended ? clamp(age / 1300) : 0;
    if (fade === 1 && this.dark) return;
    this.dark = fade === 1;
    const c = this.c;
    this.clear();
    if (this.dark) return;
    c.globalAlpha = 1 - fade;
    this.paint(c, t, this.aspect, fade);
    c.globalAlpha = 1;
  }
}
