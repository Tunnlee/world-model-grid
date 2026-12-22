import { fit, gradient, glow, oval, polygon, spark, stamp } from "./geometry.js";
import { crane } from "./fold.js";

const gold = "#ffcf78",
  pale = "#fff3c4",
  night = "#221b35";
const clamp = (x) => Math.max(0, Math.min(1, x));
const beat = (x, d) => Math.sin(Math.PI * clamp(x / d));
const tau = 2 * Math.PI;

// The elevator opens briefly, then closes. Its rotating indicator and the
// pendants have different masses and keep moving between arrivals.
// The panorama maps each bank to a 600 × 600 design space. Repaint
// only the small moving details from their existing locations in the artwork.
function detail(c, image, x, y, w, h, dream) {
  const k = image.naturalHeight / 600;
  c.drawImage(image, (x + (dream ? 600 : 0)) * k, y * k, w * k, h * k, x, y, w, h);
}

function lobbyArt(ctx, image) {
  const lamps = {};
  for (const sign of [-1, 1]) {
    const x = 300 + sign * 143;
    lamps[sign] = stamp(ctx, x - 51, 15, 102, 177, c => {
      c.beginPath();
      c.moveTo(x - 8, 17);
      c.lineTo(x - 9, 53);
      c.lineTo(x - 49, 80);
      c.lineTo(x - 42, 124);
      c.lineTo(x, 190);
      c.lineTo(x + 42, 124);
      c.lineTo(x + 49, 80);
      c.lineTo(x + 9, 53);
      c.lineTo(x + 8, 17);
      c.clip();
      detail(c, image, x - 51, 15, 102, 177, false);
    });
  }
  const halo = stamp(ctx, -62, -74, 124, 148, c => glow(c, 0, 0, 62, "#ffe4a341", 1.18));
  const clock = stamp(ctx, -36, -32, 72, 64, c => {
    oval(c, 0, 0, 34, 30, gradient(c, -34, 0, 68, 0, "#744225", pale, "#a95c35"), gold, 2);
    oval(c, 0, 0, 30, 26, "#19292b", night, 1);
    for (let i = 0; i < 12; i++) {
      const a = i * tau / 12;
      oval(c, Math.sin(a) * 24, -Math.cos(a) * 20, 1.3, 1.3, pale);
    }
  });
  // The ten swinging crystals share three lengths. Keep their outlines
  // as vectors, including at fractional zoom and during rotation.
  const pendants = [73, 59, 45].map(length => {
    const crystal = new Path2D();
    crystal.moveTo(-3, length);
    crystal.lineTo(0, length - 9);
    crystal.lineTo(3, length);
    crystal.lineTo(0, length + 10);
    crystal.closePath();
    return { length, crystal };
  });
  return { lamps, halo, clock, pendants };
}

function lobby(c, t, aspect, fade, art) {
  const phase = t % 16;
  const door = clamp((phase - 4) / 1.2) - clamp((phase - 8) / 1.5);
  const gap = 19 * (0.5 - 0.5 * Math.cos(Math.PI * door));
  for (const sign of [-1, 1]) {
    const x = 300 + sign * 143;
    c.save();
    c.translate(x, 15);
    c.rotate(.018 * Math.sin(t * 1.12 + sign));
    c.translate(-x, -15);
    art.lamps[sign](c);
    c.restore();
    art.halo(c, x, 107);
    for (let i = 0; i < 5; i++) {
      c.save();
      c.translate(x + (i - 2) * 13, 112);
      c.rotate(Math.sin(t * 1.12 + sign + i * 0.25) * 0.065);
      const { length, crystal } = art.pendants[Math.abs(i - 2)];
      c.fillStyle = "#ffdc92";
      c.fillRect(-0.7, 0, 1.4, length);
      c.fillStyle = pale;
      c.fill(crystal);
      c.strokeStyle = gold;
      c.lineWidth = 1;
      c.stroke(crystal);
      spark(c, 0, length, 5, pale);
      c.restore();
    }
  }
  c.save();
  c.translate(300, 168);
  c.scale(0.89 * aspect, 1);
  art.clock(c);
  for (const [angle, length, width] of [[-1 + t * tau / 43200, 13, 3], [1 + t * tau / 3600, 18, 2], [t * tau / 60, 21, 1]]) {
    c.save();
    c.rotate(angle);
    c.fillStyle = width === 1 ? "#ff976d" : pale;
    c.fillRect(-width / 2, -length, width, length + 4);
    c.restore();
  }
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

// Pairs of hinges and tips follow the painted keyboard on the right balcony.
const keys = [
  [469,255,445,280], [480,251,460,280], [491,248,475,279],
  [501,244,489,277], [511,241,503,274], [522,237,517,271],
  [533,233,532,267], [544,230,547,262], [554,226,560,257],
  [562,222,572,251], [569,218,584,245], [575,214,593,238],
];

function skylineArt(ctx, image) {
  const face = stamp(ctx, -124, -124, 248, 248, c => {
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
  });
  const note = stamp(ctx, -18, -19, 36, 37, c => {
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
  });
  const hat = stamp(ctx, -32, -35, 64, 42, c => bowler(c, 0, 0));
  return { face, hat, note, image };
}

function skyline(c, t, aspect, fade, art) {
  // A silent-film double take. A passing flock knocks off the moon's hat.
  // The hat hovers, drops, then coughs up a much smaller hat.
  const p = t % 14;
  c.save();
  c.scale(1, .74 / .85);
  // Small, independent breaths anchored where the towers meet the roofs.
  for (const [x, y, w] of [[150,151,54], [350,141,62]]) {
    c.save();
    c.translate(x, 241);
    c.scale(1, 1 + .013 * Math.sin(t * .91 + x));
    c.translate(-x, -241);
    detail(c, art.image, x, y, w, 241 - y, true);
    c.restore();
  }
  for (let i = 0; i < keys.length - 1; i++) {
    const press = beat((p + i * .14) % 3.5 - 1.2, .46);
    if (press <= 0) continue;
    const [x, y, u, v] = keys[i], [x2, y2, u2, v2] = keys[i + 1];
    const lift = press * 6;
    polygon(c, [[u,v],[u2,v2],[u2,v2 - lift],[u,v - lift]], "#7d441c", gold, .6);
    polygon(c, [[x,y],[x2,y2],[u2,v2 - lift],[u,v - lift]], pale, "#d28840", .9);
    if (i % 4 !== 2) polygon(c, [[x,y],[x+4,y-1],[u*.58+x*.42+5,y+12-lift*.5],[u*.58+x*.42,y+13-lift*.5]], night);
  }
  c.restore();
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
  art.face(c);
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
  c.save();
  c.translate(0, -43 - hop * 43);
  c.rotate(-0.23 + hop * 0.75);
  art.hat(c);
  c.restore();
  if (puff > 0) {
    c.save();
    c.translate(8 + puff * 64, -60 - puff * 23);
    c.scale(puff * 0.53, puff * 0.53);
    c.rotate(puff);
    art.hat(c);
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
    art.note(c);
    c.restore();
  }
  for (let i = 0; i < 11; i++) {
    const x = (i * 107 + 28) % 580,
      y = 30 + ((i * 59) % 154);
    spark(c, x, y, 3 + 3 * Math.sin(t * 2 + i * 1.8), pale);
  }
}

export class Theatre {
  constructor(dream, panorama) {
    this.panorama = panorama;
    this.paint = dream ? skyline : lobby;
    this.dream = dream;
  }
  resize(c, w, h, overhead) {
    this.overhead = overhead;
    if (overhead) return;
    this.scaleX = w / 600;
    this.scaleY = h * (this.dream ? .85 : .74) / 600;
    this.aspect = Math.min(1.1, this.scaleY / this.scaleX);
    this.height = Math.ceil(h * .4) / this.scaleY;
    c.save();
    c.scale(this.scaleX, this.scaleY);
    this.art = (this.dream ? skylineArt : lobbyArt)(c, this.panorama);
    c.restore();
  }
  draw(c, t, age) {
    if (this.overhead) return;
    const fade = this.ended ? clamp(age / 1300) : 0;
    if (fade === 1) return;
    c.save();
    c.scale(this.scaleX, this.scaleY);
    c.beginPath();
    c.rect(this.dream ? 0 : 72, 0, this.dream ? 600 : 456, this.height);
    c.clip();
    c.globalAlpha = 1 - fade;
    this.paint(c, t, this.aspect, fade, this.art);
    c.restore();
  }
}
