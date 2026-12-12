const TAU = 2 * Math.PI;
const numerals = ["XII", "I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI"];
const spine = y => {
  const bend = 110 + 35 * Math.sin(y * .012) + 15 * Math.sin(y * .024);
  const center = Math.exp(-((y - 445) ** 2) / 5500);
  return bend + (135 - bend) * center;
};
const clamp = value => Math.max(0, Math.min(1, value));

function dial(ctx, y, rx, ry, angle, major) {
  ctx.save();
  ctx.translate(spine(y), y);
  ctx.rotate(angle);
  ctx.beginPath();
  ctx.ellipse(0, 0, rx, ry, 0, 0, TAU);
  ctx.fillStyle = "#13121be8";
  ctx.fill();
  for (const [scale, color, width] of [[1, "#855a37", 7], [1, "#efc88e", 2],
    [.89, "#a38155", 1], [.76, "#b88f655c", 1]]) {
    ctx.beginPath();
    ctx.ellipse(0, 0, rx * scale, ry * scale, 0, 0, TAU);
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.stroke();
  }
  ctx.font = "10px Georgia";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  for (let i = 0; i < 60; i++) {
    const a = i * TAU / 60 - Math.PI / 2;
    const x = Math.cos(a), y = Math.sin(a);
    const depth = i % 5 === 0 ? .67 : .71;
    ctx.beginPath();
    ctx.moveTo(x * rx * depth, y * ry * depth);
    ctx.lineTo(x * rx * .75, y * ry * .75);
    ctx.strokeStyle = i < 20 ? "#dcb4d2" : "#d6b981";
    ctx.stroke();
    if (major && i % 5 === 0) {
      ctx.fillStyle = "#ffe0a7";
      ctx.fillText(numerals[i / 5], x * rx * .56, y * ry * .56);
    }
  }
  for (let i = 0; i < 6; i++) {
    ctx.beginPath();
    ctx.ellipse(4 + i * 1.8, 1 + i * 2, rx * 1.11, ry * 1.06, 0, -.98 + i * .3, -.87 + i * .33);
    ctx.strokeStyle = i % 2 ? "#dcb4e6a0" : "#b9dfe68c";
    ctx.lineWidth = 1.6;
    ctx.stroke();
  }
  ctx.restore();
}

function mechanism(ctx) {
  const current = ctx.createLinearGradient(0, 0, 270, 0);
  current.addColorStop(0, "#ffce7900");
  current.addColorStop(.46, "#ffd998ae");
  current.addColorStop(.67, "#cda9df62");
  current.addColorStop(1, "#bbddec00");
  for (let i = 0; i < 11; i++) {
    ctx.beginPath();
    for (let x = 0; x <= 270; x += 3) {
      const fold = Math.abs(x - 124) / 124;
      const y = 442 + Math.sin(x * .013 + i * .22) * 160 + (i - 5) * (12 + fold * 27);
      ctx.lineTo(x, y);
    }
    ctx.strokeStyle = current;
    ctx.lineWidth = i % 3 ? .65 : 1.6;
    ctx.stroke();
  }
  for (let lane = -3; lane <= 3; lane++) {
    ctx.beginPath();
    for (let y = 0; y <= 900; y += 3) ctx.lineTo(spine(y) + lane * 8, y);
    ctx.strokeStyle = lane % 2 ? "#e4b67890" : "#543527";
    ctx.lineWidth = lane % 2 ? 2 : 5;
    ctx.stroke();
  }
  for (const plate of [[110, 49, 32, -.32], [270, 57, 40, .27], [445, 88, 83, -.12, true],
    [628, 56, 44, -.34], [792, 59, 30, .24]]) dial(ctx, ...plate);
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
    const w = Math.min(240, Math.round(this.area.width));
    const h = Math.min(850, Math.round(this.area.height));
    const verticalScale = h < 250 ? w / 270 : h / 900;
    const top = (h - 900 * verticalScale) / 2;
    const frame = reduced ? 205 : Math.floor(time * 30);
    if (w === this.canvas.width && h === this.canvas.height && frame === this.frame) return;
    if (!this.ready || w !== this.canvas.width || h !== this.canvas.height) {
      this.canvas.width = this.back.width = w;
      this.canvas.height = this.back.height = h;
      const cached = this.back.getContext("2d");
      cached.setTransform(w / 270, 0, 0, verticalScale, 0, top);
      mechanism(cached);
      this.ready = true;
    }
    this.frame = frame;
    const ctx = this.ctx;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, w, h);
    ctx.drawImage(this.back, 0, 0);
    ctx.setTransform(w / 270, 0, 0, verticalScale, 0, top);

    ctx.save();
    ctx.translate(spine(445), 445);
    ctx.rotate(frame / 460);
    ctx.fillStyle = "#f0ce92";
    ctx.beginPath();
    ctx.moveTo(-3, 13);
    ctx.lineTo(0, -58);
    ctx.lineTo(4, 13);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(0, 0, 6, 0, TAU);
    ctx.fill();
    ctx.restore();

    for (let i = 0; i < 85; i++) {
      const phase = (i * .618 + frame * .0012 * (1 + i % 4 * .13)) % 1;
      const branch = i % 7 - 3;
      const y = (phase * 540 + i * 137.5) % 900;
      const x = spine(y) + (phase - .5) * 192 + branch * (4 + 7 * Math.abs(phase - .5));
      ctx.globalAlpha = clamp(Math.min(phase, 1 - phase) * 7) * .72;
      ctx.fillStyle = phase < .48 ? "#ffdb94" : i % 2 ? "#dfaeff" : "#b6e6f2";
      const length = 2 + 7 * (1 - Math.abs(phase * 2 - 1));
      ctx.fillRect(x, y, phase < .52 ? 1.8 : 2.3, length);
    }
    ctx.globalAlpha = 1;
    this.canvas.dataset.ready = "true";
  }
}
