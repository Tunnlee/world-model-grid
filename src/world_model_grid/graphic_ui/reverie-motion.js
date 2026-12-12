const TAU = 2 * Math.PI;
const brass = [[0, "#473124"], [.24, "#d29e58"], [.46, "#fff0b0"], [.68, "#8a572e"], [1, "#d1a060"]];
const canopy = new Path2D("M74 6H122L117 12H79Z");
const chandelier = new Path2D("M-54 88Q-49 123-28 129L-17 150H17L28 129Q49 123 54 88L45 93 40 110 25 120H-25L-40 110-45 93Z");
const casework = new Path2D("M18 131V51Q18 16 62 12Q106 16 106 51V131L98 150H26Z");
const clockGlass = new Path2D("M44 83H80V127Q62 143 44 127Z");

function paint(ctx, path, color, outline, width = 1) {
  ctx.fillStyle = color;
  ctx.fill(path);
  if (outline) {
    ctx.strokeStyle = outline;
    ctx.lineWidth = width;
    ctx.stroke(path);
  }
}

function line(ctx, path, color, width = 1) {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.stroke(path);
}

function gradient(ctx, x0, y0, x1, y1, stops) {
  const color = ctx.createLinearGradient(x0, y0, x1, y1);
  for (const [at, value] of stops) color.addColorStop(at, value);
  return color;
}

function ellipse(ctx, x, y, rx, ry, fill) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, TAU);
  ctx.fill();
}

const chandelierAngle = time => .074 * Math.sin(TAU * time / 11.8) + .009 * Math.sin(TAU * time / 5.9 - .65);

function crystalLamp(ctx, time) {
  const angle = chandelierAngle(time);
  paint(ctx, canopy, gradient(ctx, 74, 6, 122, 12, brass), "#211716");
  ctx.save();
  ctx.translate(98, 12);
  ctx.rotate(angle);
  line(ctx, new Path2D("M0 0V35M-17 56 0 29 17 56M-51 91Q-49 70-17 57M51 91Q49 70 17 57"), "#382423", 4);
  line(ctx, new Path2D("M0 0V35M-17 56 0 29 17 56M-51 91Q-49 70-17 57M51 91Q49 70 17 57"), "#e2ac67", 1.6);

  const glow = ctx.createRadialGradient(0, 99, 8, 0, 99, 72);
  glow.addColorStop(0, "#ffe3a33a");
  glow.addColorStop(.5, "#f9b96d28");
  glow.addColorStop(1, "#f1ae5f00");
  ellipse(ctx, 0, 100, 72, 65, glow);

  const gold = gradient(ctx, -54 - 100 * angle, 105, 54 - 100 * angle, 110, brass);
  const glass = gradient(ctx, -43 - angle * 105, 91, 42, 121, [
    [0, "#915d369d"], [.24, "#f6bb73d9"], [.46, "#fff3b9"],
    [.61, "#e9a65de8"], [.87, "#fff0b4bd"], [1, "#b16d41bb"],
  ]);
  paint(ctx, chandelier, gold, "#2b1816", 1.75);
  paint(ctx, new Path2D("M-45 91Q-41 98-37 111L-23 120H23L37 111Q41 98 45 91L32 101H-32Z"), glass, "#ffd292", 1);
  line(ctx, new Path2D("M-53 88Q-31 101 0 101Q31 101 53 88M-14 137H14M-11 145H11"), "#f8dba0", 1.4);
  for (let index = -3; index <= 3; index++) {
    const x = index * 12;
    const y = 124 - Math.abs(index) * 4;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(-angle * .53 + .061 * Math.sin(time * 1.14 - index * .32));
    line(ctx, new Path2D("M0 0V7"), "#e7c795", 1);
    paint(ctx, new Path2D("M0 6 4 11 2 19 0 21-2 19-4 11Z"), glass, "#fff1c2", .7);
    ctx.restore();
  }
  ellipse(ctx, 0, 150, 4.2, 4, gold);
  ctx.restore();
}

function lobbyClock(ctx, time) {
  const metal = gradient(ctx, 21, 51, 103, 136, brass);
  paint(ctx, casework, "#182623", "#241a17", 6);
  line(ctx, casework, metal, 3);
  paint(ctx, clockGlass, "#0c1a20", "#a47c4c");
  line(ctx, new Path2D("M40 84H84M31 133H93M28 136H96"), "#ddb779", 1);

  ctx.save();
  ctx.translate(62, 86);
  ctx.rotate(.225 * Math.sin(TAU * time / 2.75));
  line(ctx, new Path2D("M0 0V39"), "#e9be80", 1.5);
  ellipse(ctx, 0, 39, 9, 8, metal);
  ellipse(ctx, 0, 38.6, 5.1, 4.5, "#5d492f");
  ctx.restore();

  ellipse(ctx, 62, 55, 31, 31, metal);
  ellipse(ctx, 62, 55, 26, 26, "#e9cea0");
  ctx.save();
  ctx.translate(62, 55);
  for (let i = 0; i < 12; i++) {
    ctx.rotate(TAU / 12);
    ctx.fillStyle = "#503e2e";
    ctx.fillRect(-.8, -22, 1.6, i % 3 === 2 ? 4 : 2.6);
  }
  line(ctx, new Path2D("M0 1 4 10M0 1-11-9"), "#2d2826", 2);
  const tick = Math.floor(time) + Math.min(1, (time % 1) / .16);
  ctx.rotate(tick * TAU / 60);
  line(ctx, new Path2D("M0 4V-18"), "#963e34", .9);
  ellipse(ctx, 0, 0, 1.8, 1.8, "#564039");
  ctx.restore();
}

function fixture(canvas, width, height, painter) {
  const ctx = canvas.getContext("2d");
  let area;
  let lastFrame;
  new ResizeObserver(([entry]) => { area = entry.contentRect; }).observe(canvas);
  return time => {
    if (!area?.width || !area.height) return;
    const scale = Math.min(devicePixelRatio || 1, 1.6);
    const w = Math.ceil(area.width * scale);
    const h = Math.ceil(area.height * scale);
    if (lastFrame === time && canvas.width === w && canvas.height === h) return;
    lastFrame = time;
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    ctx.setTransform(w / width, 0, 0, h / height, 0, 0);
    ctx.clearRect(0, 0, width, height);
    painter(ctx, time);
    canvas.dataset.ready = "true";
  };
}

export class ReverieMotion {
  constructor(chandelierCanvas, clockCanvas, reflection) {
    this.chandelier = fixture(chandelierCanvas, 196, 182, crystalLamp);
    this.clock = fixture(clockCanvas, 124, 158, lobbyClock);
    this.reflection = reflection;
  }

  draw(time, reduced) {
    // The small decorative fixtures remain legible at half the board rendering rate.
    const pose = reduced ? 0 : Math.floor(time * 30) / 30;
    this.chandelier(pose);
    this.clock(pose);
    const shift = Math.round(chandelierAngle(pose) * 308);
    if (shift !== this.shift) {
      this.reflection.style.transform = `translate3d(${shift}px, 0, 0)`;
      this.shift = shift;
    }
  }
}
