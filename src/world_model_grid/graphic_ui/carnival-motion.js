const WIDTH = 440;
const HEIGHT = 238;
const PERIOD = 12.6;
const RELEASE = 2.46;
const CATCH = 4.10;
const BAT = 4.66;
const SETTLE = 5.59;
const PIVOT = { x: 331, y: 122 };
const NECK = 76;

const cabinet = new Path2D("M25 51 54 37H79L94 24H349L364 37H384L411 54V174L393 197H356L343 211H90L77 197H37L15 177V68Z");
const panel = new Path2D("M38 61 61 51H89L101 39H338L354 51H378L397 62V169L386 183H347L335 196H98L86 183H43L29 171V73Z");
const round = Math.PI * 2;

function smooth(start, end, value) {
  const p = Math.max(0, Math.min(1, (value - start) / (end - start)));
  return p * p * (3 - 2 * p);
}

function envelope(time, start, peak, hold, end) {
  return smooth(start, peak, time) * (1 - smooth(hold, end, time));
}

function gradient(ctx, x0, y0, x1, y1, stops) {
  const paint = ctx.createLinearGradient(x0, y0, x1, y1);
  for (const [at, color] of stops) paint.addColorStop(at, color);
  return paint;
}

function oval(ctx, x, y, rx, ry, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, round);
  ctx.fill();
}

function line(ctx, path, color, width) {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.stroke(path);
}

function diamond(ctx, x, y, r, color) {
  ctx.fillStyle = color;
  ctx.fill(new Path2D(`M${x} ${y - r * 1.5}L${x + r} ${y} ${x} ${y + r * 1.5} ${x - r} ${y}Z`));
}

function lettering(ctx) {
  ctx.textAlign = "center";
  ctx.fillStyle = "#11132b";
  ctx.font = "bold 39px GridSerif, Georgia, serif";
  ctx.fillText("MIDNIGHT", 179, 94, 164);
  ctx.font = "italic bold 68px GridSerif, Georgia, serif";
  ctx.fillText("FIZZ", 177, 148, 148);

  ctx.fillStyle = gradient(ctx, 150, 67, 155, 148, [[0, "#fff0bd"], [.5, "#edb86c"], [1, "#f6db9a"]]);
  ctx.font = "bold 39px GridSerif, Georgia, serif";
  ctx.fillText("MIDNIGHT", 178, 91, 164);
  ctx.font = "italic bold 68px GridSerif, Georgia, serif";
  ctx.fillText("FIZZ", 176, 144, 148);
  ctx.fillStyle = "#f0c2a0";
  ctx.font = "bold 12px GridSans, Arial, sans-serif";
  ctx.fillText("S T A Y S   U P   L A T E", 177, 166, 130);
}

function clockCase(ctx) {
  const { x, y } = PIVOT;
  oval(ctx, x + 4, y + 6, 55, 57, "#14101e");
  oval(ctx, x, y, 53, 53, "#29192e");
  oval(ctx, x, y, 51, 51, gradient(ctx, x - 27, y - 42, x + 32, y + 46, [
    [0, "#fff0bc"], [.26, "#a47539"], [.48, "#e8ba79"], [1, "#704122"],
  ]));
  oval(ctx, x, y, 46, 46, "#33212a");
  oval(ctx, x, y, 43, 43, gradient(ctx, x, y - 42, x, y + 44, [
    [0, "#f1d2a2"], [.38, "#fff0c3"], [1, "#d6a16e"],
  ]));
  ctx.save();
  ctx.translate(x, y);
  for (let i = 0; i < 12; i++) {
    const marks = i % 3 === 0 ? 7 : 3;
    ctx.rotate(round / 12);
    ctx.fillStyle = i % 3 === 0 ? "#3c1932" : "#8f5948";
    ctx.fillRect(-1.25, -37, 2.5, marks);
  }
  ctx.restore();
  ctx.fillStyle = "#552c39";
  ctx.font = "bold 11px GridSans, Arial, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("12", x, y - 23);
}

function cabinetFace(ctx) {
  line(ctx, new Path2D("M72 42V8H95V41M325 42V8H348V41"), "#1d1425", 16);
  line(ctx, new Path2D("M72 39V9H95V37M325 39V9H348V37"), "#685647", 6);
  line(ctx, new Path2D("M74 34V10H93M327 34V10H346"), "#d0a569", 1.7);
  line(ctx, new Path2D("M59 8H109M311 8H361"), "#231421", 9);
  line(ctx, new Path2D("M59 6H109M311 6H361"), "#d09c54", 3);

  ctx.save();
  ctx.translate(7, 8);
  ctx.fillStyle = "#16121d";
  ctx.fill(cabinet);
  ctx.restore();
  ctx.fillStyle = gradient(ctx, 0, 24, 0, 213, [
    [0, "#e5bc77"], [.15, "#80502f"], [.46, "#ecc386"], [.64, "#75452a"], [1, "#80543c"],
  ]);
  ctx.fill(cabinet);
  line(ctx, cabinet, "#f0c897", 1.3);
  ctx.fillStyle = gradient(ctx, 50, 42, 358, 219, [
    [0, "#2a3855"], [.3, "#1b2b46"], [.72, "#2e1c3b"], [1, "#4a2242"],
  ]);
  ctx.fill(panel);
  line(ctx, panel, "#372334", 4);
  line(ctx, panel, "#c99c71", 1);
  line(ctx, new Path2D("M104 48H333M95 185H335M108 192H324"), "#a479645e", 1.3);
  line(ctx, new Path2D("M44 95v50m336-50v49M109 55h138"), "#b3d5df42", 1);
  for (const [x, y] of [[39, 61], [385, 61], [39, 171], [385, 171]]) {
    oval(ctx, x, y, 3.6, 3.6, "#392433");
    oval(ctx, x - .5, y - .7, 2.45, 2.45, "#f5d89c");
    line(ctx, new Path2D(`M${x - 1.7} ${y + 1.7}l3.4 -3.4`), "#5f3d33", 1.15);
  }
  for (const [x, y] of [[46, 78], [104, 107], [241, 120], [253, 65], [254, 169]]) {
    diamond(ctx, x, y, 4.1, "#d9ab72");
  }
  lettering(ctx);
  clockCase(ctx);
}

function bottleLean(time) {
  return -.22 * envelope(time, 1.7, 2.02, 2.08, 2.44)
    + .34 * envelope(time, 2.06, RELEASE, 2.58, 3.13)
    - .073 * envelope(time, 3.06, 3.27, 3.32, 3.65);
}

function nozzle(angle) {
  return { x: 70 + Math.sin(angle) * NECK, y: 165 - Math.cos(angle) * NECK };
}

function bottle(ctx, time) {
  const angle = bottleLean(time);
  ctx.save();
  ctx.translate(70, 165);
  ctx.rotate(angle);
  ctx.scale(1 + .09 * envelope(time, 1.72, 2.03, 2.09, 2.43),
    1 - .06 * envelope(time, 1.72, 2.03, 2.09, 2.43));
  const glass = new Path2D("M-17 -4V-47Q-18 -55 -7 -60L-7 -76H7V-60Q18 -55 17 -47V-4Q17 0 13 0H-13Q-17 0 -17 -4Z");
  ctx.fillStyle = gradient(ctx, -17, 0, 17, 0, [
    [0, "#1c3e3e"], [.18, "#52918b"], [.39, "#9fc5a4"], [.6, "#315d5c"], [.84, "#367779"], [1, "#16383f"],
  ]);
  ctx.fill(glass);
  line(ctx, glass, "#e3b975", 1.15);
  ctx.fillStyle = "#a43e43";
  ctx.fill(new Path2D("M-17 -42Q0 -36 17 -42V-21Q0 -15 -17 -21Z"));
  line(ctx, new Path2D("M-17 -41Q0 -35 17 -41M-17 -22Q0 -16 17 -22"), "#ffe1a4", 1.3);
  diamond(ctx, 0, -30, 5.0, "#fff1b6");
  ctx.fillStyle = "#dfb880";
  ctx.fillRect(-8, -76, 16, 6);
  line(ctx, new Path2D("M-10 -8v-11m0-24v-5q1-4 5-6m-1-11v-5"), "#f0dfaf9c", 1.7);
  ctx.restore();
}

function handPose(time) {
  const reaches = smooth(3.34, CATCH, time);
  const swings = smooth(CATCH, BAT, time);
  const recovers = smooth(BAT, SETTLE, time);
  const catches = -Math.PI / 2 - 1.30 * reaches;
  return {
    angle: (catches + 2.38 * swings) * (1 - recovers) - Math.PI / 2 * recovers,
    length: 31 + 25 * reaches + 5 * swings - 30 * recovers,
    bend: 8 * Math.sin(swings * Math.PI) * (1 - recovers),
  };
}

function handTip({ angle, length }) {
  return { x: PIVOT.x + Math.cos(angle) * length, y: PIVOT.y + Math.sin(angle) * length };
}

function hands(ctx, time) {
  const { x, y } = PIVOT;
  const hand = handPose(time);
  const short = Math.PI / 6 - .84 * envelope(time, 3.30, 3.91, 4.38, 5.52);
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(short);
  ctx.fillStyle = "#833b49";
  ctx.fill(new Path2D("M-5 -2 18 -5 24 0 18 5-5 2Z"));
  ctx.restore();
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(hand.angle);
  const path = new Path2D(`M-10 2Q${hand.length * .44} ${hand.bend + 4} ${hand.length} 0`);
  line(ctx, path, "#63353e", 6.6);
  line(ctx, path, "#2c1732", 3.7);
  diamond(ctx, hand.length, 0, 2.9, "#5f273e");
  ctx.restore();
  oval(ctx, x, y, 6.4, 6.4, "#44233c");
  oval(ctx, x - .6, y - .6, 3.25, 3.25, "#f9d38f");
}

function pop(ctx, x, y, radius, alpha) {
  ctx.save();
  ctx.globalAlpha *= alpha;
  const soap = ctx.createRadialGradient(x - radius * .30, y - radius * .28, 1, x, y, radius);
  soap.addColorStop(0, "#ffedccaa");
  soap.addColorStop(.53, "#d1c3f03b");
  soap.addColorStop(.85, "#afd0e299");
  soap.addColorStop(1, "#faefd1db");
  oval(ctx, x, y, radius, radius, soap);
  oval(ctx, x - radius * .30, y - radius * .32, radius * .21, radius * .15, "#fff0c6");
  ctx.restore();
}

function fizz(ctx, time) {
  if (time <= RELEASE || time >= SETTLE) return;
  const start = nozzle(bottleLean(RELEASE));
  const catchAt = handTip(handPose(CATCH));
  const launch = handTip(handPose(BAT));
  const flight = smooth(RELEASE, CATCH, time);
  const exit = smooth(BAT, SETTLE, time);
  let x = start.x + (catchAt.x - start.x) * flight;
  let y = start.y + (catchAt.y - start.y) * flight - 56 * Math.sin(Math.PI * flight);
  if (time >= CATCH) ({ x, y } = handTip(handPose(time)));
  if (time >= BAT) {
    x = launch.x + 39 * exit;
    y = launch.y - 55 * exit;
  }
  const visibility = smooth(RELEASE, RELEASE + .21, time) * (1 - smooth(BAT + .17, SETTLE, time));
  const squash = envelope(time, CATCH - .12, CATCH, CATCH + .05, CATCH + .20);
  const radius = Math.max(.5, (11.3 - 3.8 * squash) * Math.sqrt(visibility));
  pop(ctx, x, y, radius, visibility);
  if (exit > .48) {
    ctx.save();
    ctx.globalAlpha *= .65 * envelope(exit, .48, .61, .62, 1);
    diamond(ctx, x + 4, y - 4, 4.0 * exit, "#fff1a8");
    ctx.restore();
  }
}

export class CarnivalMotion {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.backing = document.createElement("canvas");
    this.size = { width: 0, height: 0 };
    this.observer = new ResizeObserver(([{ contentRect }]) => { this.size = contentRect; });
    this.observer.observe(canvas);
    this.brightness = 1;
    Promise.allSettled([
      document.fonts.load("bold 39px GridSerif"),
      document.fonts.load("italic bold 68px GridSerif"),
      document.fonts.load("bold 12px GridSans"),
    ]).then(() => { this.ready = false; });
  }

  draw(timeSeconds, { reduced = false, resting = false } = {}) {
    const scale = Math.min(devicePixelRatio || 1, 1.6);
    const width = Math.round(this.size.width * scale);
    const height = Math.round(this.size.height * scale);
    if (width < 1 || height < 1) return;
    const delta = Math.max(0, Math.min(.12, timeSeconds - (this.lastTime ?? timeSeconds)));
    this.lastTime = timeSeconds;
    const brightness = reduced ? (resting ? .5 : 1) : resting
      ? Math.max(.5, this.brightness - delta * .9)
      : Math.min(1, this.brightness + delta * 1.45);
    const elapsed = timeSeconds % PERIOD;
    const phase = reduced ? 0 : resting ? this.lastPhase ?? 0 : elapsed;
    this.lastPhase = phase;
    const frame = phase >= 1.7 && phase < SETTLE ? phase : 0;
    if (this.ready && this.frame === frame && this.brightness === brightness &&
        width === this.canvas.width && height === this.canvas.height) return;

    if (width !== this.backing.width || height !== this.backing.height || !this.ready) {
      this.backing.width = this.canvas.width = width;
      this.backing.height = this.canvas.height = height;
      const art = this.backing.getContext("2d");
      art.setTransform(width / WIDTH, 0, 0, height / HEIGHT, 0, 0);
      cabinetFace(art);
      this.canvas.dataset.ready = "true";
      this.ready = true;
    }

    this.frame = frame;
    this.brightness = brightness;
    const ctx = this.ctx;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, width, height);
    ctx.globalAlpha = brightness;
    ctx.drawImage(this.backing, 0, 0);
    ctx.setTransform(width / WIDTH, 0, 0, height / HEIGHT, 0, 0);
    bottle(ctx, frame);
    hands(ctx, frame);
    fizz(ctx, frame);
    ctx.globalAlpha = 1;
  }
}
