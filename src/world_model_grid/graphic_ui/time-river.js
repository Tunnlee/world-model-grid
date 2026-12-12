const WIDTH = 360, HEIGHT = 950;
const numerals = ["XII", "I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI"];
const clamp = value => Math.max(0, Math.min(1, value));

const channel = y => 171 + 32 * Math.sin(y * .008 - 1.1) + 16 * Math.sin(y * .015 + .5);
const bank = y => 50 + 23 * Math.sin(y * .012 + .5) ** 2;
const current = (y, lane) => channel(y) + bank(y) * lane + 9 * lane ** 3 * Math.sin(y * .02);

function gradient(ctx, stops, vertical = false) {
  const ink = ctx.createLinearGradient(0, 0, vertical ? 0 : WIDTH, vertical ? HEIGHT : 0);
  for (const [offset, color] of stops) ink.addColorStop(offset, color);
  return ink;
}

function runnel(ctx, lane, ink, width) {
  ctx.beginPath();
  for (let y = -10; y <= HEIGHT + 10; y += 8) ctx.lineTo(current(y, lane), y);
  ctx.lineWidth = width;
  ctx.strokeStyle = ink;
  ctx.stroke();
}

function basin(ctx) {
  ctx.fillStyle = gradient(ctx, [
    [0, "#15101900"], [.20, "#1b121b51"], [.44, "#160f1ddf"],
    [.61, "#181121e8"], [.83, "#21162959"], [1, "#20162200"],
  ]);
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
  for (let band = 0; band < 6; band++) {
    const offset = band * .29 - .85;
    ctx.beginPath();
    for (let y = -10; y <= HEIGHT + 10; y += 9) ctx.lineTo(current(y, offset - .64), y);
    for (let y = HEIGHT + 10; y >= -10; y -= 9) ctx.lineTo(current(y, offset + .64), y);
    ctx.closePath();
    ctx.fillStyle = gradient(ctx, [
      [0, "#98704100"], [.24, band < 3 ? "#d0965320" : "#0b061a17"],
      [.47, band < 3 ? "#e5a86439" : "#944bc020"], [.64, band < 3 ? "#e8b37a1a" : "#b886d143"],
      [.84, band < 3 ? "#dab08700" : "#a5bfe621"], [1, "#8dd8ea00"],
    ]);
    ctx.fill();
  }
}

const hub = {x: -212, y: 362, rx: 391, ry: 332};

function orbit(ctx, scale, start, end, color, width) {
  ctx.beginPath();
  ctx.ellipse(hub.x, hub.y, hub.rx * scale, hub.ry * scale, -.37, start, end);
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.stroke();
}

function wheelPoint(scale, angle) {
  const x = Math.cos(angle) * hub.rx * scale;
  const y = Math.sin(angle) * hub.ry * scale;
  return [hub.x + x * Math.cos(.37) + y * Math.sin(.37), hub.y - x * Math.sin(.37) + y * Math.cos(.37)];
}

function escapement(ctx) {
  const rim = gradient(ctx, [
    [0, "#573c2b08"], [.17, "#ae7e4f8f"], [.38, "#f4ca89d9"],
    [.53, "#b59169a4"], [.65, "#af83bd2c"], [.79, "#8971ba00"], [1, "#2e1e4000"],
  ]);
  orbit(ctx, 1, -.97, 1.22, "#19121fdb", 26);
  orbit(ctx, .993, -.97, 1.22, rim, 2.8);
  orbit(ctx, .955, -1.01, 1.25, rim, 3.2);
  orbit(ctx, .906, -1.08, 1.30, rim, 1.5);
  orbit(ctx, 1.091, -.78, .80, "#c4895368", 1.35);
  orbit(ctx, 1.137, -.74, -.10, "#d3996639", 1);
  orbit(ctx, 1.137, .12, .65, "#b894ab68", 1.65);
  for (let i = -30; i <= 35; i++) {
    const a = i * .034;
    const major = i % 6 === 0;
    const [x1, y1] = wheelPoint(major ? .916 : .930, a);
    const [x2, y2] = wheelPoint(.952, a);
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.lineWidth = major ? 2 : 1;
    ctx.strokeStyle = rim;
    ctx.stroke();
    if (!major) continue;
    const [x, y] = wheelPoint(.867, a);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(a - .30);
    ctx.font = "20px Georgia";
    ctx.fillStyle = "#f4cca1a9";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(numerals[(i / 6 + 12) % 12], 0, 0);
    ctx.restore();
  }
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(40, 382 + side * 119);
    ctx.bezierCurveTo(117, 326 + side * 70, 197, 338 + side * 31, 258, 522 + side * 90);
    ctx.strokeStyle = rim;
    ctx.lineWidth = 1.1;
    ctx.stroke();
  }
}

function surface(ctx) {
  basin(ctx);
  escapement(ctx);
  const silver = gradient(ctx, [[0, "#e6b26200"], [.29, "#dda866a2"], [.48, "#f8dbb3df"],
    [.62, "#eed7f390"], [.79, "#a9c9f549"], [1, "#a9d0ee00"]]);
  for (let i = 0; i < 25; i++) {
    const lane = (i - 12) * .124;
    runnel(ctx, lane, silver, i % 6 === 0 ? 1.4 : .55);
  }
  for (let i = 0; i < 13; i++) {
    const y = 142 + i * 58;
    ctx.beginPath();
    ctx.moveTo(19, y - 112 + i * 3);
    ctx.bezierCurveTo(72, y - 113, current(y, -1.1), y - 76, current(y + 2, -.43), y + 2);
    ctx.bezierCurveTo(current(y + 57, .31), y + 57, current(y + 65, 1.37), y + 126, 342, y + 103);
    ctx.lineWidth = i % 5 === 0 ? 1.4 : .65;
    ctx.strokeStyle = silver;
    ctx.stroke();
  }
}

function traveler(ctx, i, time) {
  const phase = (i * .618034 + time * (.059 + i % 5 * .002)) % 1;
  const lane = i % 11 / 10 - .5;
  const y = (i * 81.37 + phase * 208) % (HEIGHT + 30) - 15;
  const crossing = (phase - .42) * 3.75;
  const x = current(y, crossing + lane * (.67 + Math.abs(crossing) * .38));
  const alpha = clamp(Math.min(phase, 1 - phase) * 7)
    * clamp(Math.min(y + 9, HEIGHT + 9 - y) / 25);
  const light = phase < .45 ? "#ffdfaad4" : i % 2 ? "#dfb7ffb0" : "#b3e5f1aa";
  if (i % 7 === 0) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(phase * .78 - .16);
    ctx.font = `${phase < .52 ? 14 : 11}px Georgia`;
    ctx.globalAlpha = alpha * .79;
    ctx.fillStyle = light;
    ctx.textAlign = "center";
    ctx.fillText(numerals[i % 12].slice(phase > .66 ? 1 : 0), 0, 0);
    ctx.restore();
    return;
  }
  const length = phase < .51 ? 3 + 14 * alpha : 3 + 6 * alpha;
  ctx.lineWidth = i % 5 === 0 ? 1.9 : 1;
  ctx.globalAlpha = alpha;
  ctx.strokeStyle = light;
  ctx.beginPath();
  ctx.moveTo(x - length * .36, y - length);
  ctx.quadraticCurveTo(x, y - 1, x + length * .30, y + length * .29);
  ctx.stroke();
}

export class TimeRiver {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.back = document.createElement("canvas");
    new ResizeObserver(([entry]) => { this.area = entry.contentRect; }).observe(canvas);
  }

  draw(time, reduced) {
    if (!this.area?.width || !this.area.height) return;
    const w = Math.min(340, Math.round(this.area.width));
    const h = Math.min(920, Math.round(this.area.height));
    const frame = reduced ? 160 : Math.floor(time * 26);
    const resized = w !== this.canvas.width || h !== this.canvas.height;
    if (!resized && this.frame === frame) return;

    if (resized || !this.ready) {
      this.canvas.width = this.back.width = w;
      this.canvas.height = this.back.height = h;
      const cached = this.back.getContext("2d");
      cached.setTransform(w / WIDTH, 0, 0, h / HEIGHT, 0, 0);
      surface(cached);
      this.ready = true;
      this.canvas.dataset.ready = "true";
    }
    this.frame = frame;
    const ctx = this.ctx;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.clearRect(0, 0, w, h);
    ctx.drawImage(this.back, 0, 0);
    ctx.setTransform(w / WIDTH, 0, 0, h / HEIGHT, 0, 0);
    for (let i = 0; i < 63; i++) traveler(ctx, i, frame / 26);
  }
}
