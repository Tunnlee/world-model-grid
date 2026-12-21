// One clock drives both banks. Only Dream's excursion responds to the
// fraction of mismatched cells. No rollout state is interpolated here.
const TAU = Math.PI * 2;
const STILL_TIME = 5.2;
const paper = new Path2D("M-18 -5 L-4 6 8 2 13 -7 19 -5 12 -10 5 -2Z");
const wing = new Path2D("M-6 3 -14 -17 5 0Z");
const fold = new Path2D("M-6 3 -14 -17 -2 0Z");

function crane(ctx, x, y, time, size) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size, size);
  ctx.rotate(-.15 + .11 * Math.sin(time * 3));
  const flap = Math.sin(time * 6);
  ctx.save();
  ctx.scale(-.74, .34 + flap * .58);
  ctx.fillStyle = "#c7a6d4";
  ctx.fill(wing);
  ctx.restore();
  ctx.fillStyle = "#fff1ce";
  ctx.fill(paper);
  ctx.scale(1, .28 + flap * .83);
  ctx.fillStyle = "#ffce95";
  ctx.fill(wing);
  ctx.fillStyle = "#fffbeb";
  ctx.fill(fold);
  ctx.restore();
}

function spark(ctx, x, y, radius, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x, y - radius * 2.6);
  ctx.lineTo(x + radius, y);
  ctx.lineTo(x, y + radius * 2.6);
  ctx.lineTo(x - radius, y);
  ctx.fill();
}

function stream(ctx, w, h, time, energy) {
  const mid = w / 2;
  const unit = Math.min(1, w / 205);
  // Smooth, parallel tracks on the Reality bank.
  const bank = y => mid - unit * (10 + 8 * Math.sin(y * 13 - .48 * time));
  const reach = w * (.07 + .35 * energy);
  const phase = time * .94;
  const branch = (y, i) => {
    const ripple = Math.sin(y * 20 - phase + .35 * i);
    const fork = Math.sin(y * 11 + phase * .53 + i * .78);
    return bank(y) + 12 * unit + reach * (.42 + .31 * ripple + .23 * fork + .06 * i);
  };
  ctx.lineCap = "round";
  for (let i = -3; i < 5; i++) {
    const gold = i < 0;
    const x = y => gold ? bank(y) + (i + 2) * unit * 4 : branch(y, i);
    ctx.beginPath();
    for (let n = 0; n <= 90; n++) ctx.lineTo(x(n / 90), n / 90 * h);
    if (i === -2 || i === 2) {
      ctx.lineWidth = 10 * unit;
      ctx.strokeStyle = gold ? "#ffa33842" : "#a986ff55";
      ctx.stroke();
    }
    ctx.strokeStyle = gold ? i === -2 ? "#fff1b7" : "#ffd58290"
      : ["#dab3ff9c", "#96dbffe0", "#fff6ef", "#ffb9dbbc", "#f9d99989"][i];
    ctx.lineWidth = i === -2 || i === 2 ? 1.7 : .8;
    ctx.stroke();
    if (gold && i !== -2) continue;
    for (let k = 0; k < 9; k++) {
      const y = (k / 9 + time * (gold ? .063 : .04 + i * .016) + .17 * (i + 2)) % 1;
      const age = (k * .37 + time * .34 + i * .29) % 1;
      const drift = gold ? 0 : reach * .48 * age ** 2;
      ctx.globalAlpha = gold ? 1 : Math.sin(age * Math.PI);
      spark(ctx, x(y) + drift, y * h, gold ? 2.4 : (1 + k % 3) * .83, gold ? "#fff6cb" : "#fdf0ff");
    }
    ctx.globalAlpha = 1;
  }
  for (let i = 0; i < 2; i++) {
    const t = (time + 9 - i * .62) % 15 / 5;
    if (t > 1) continue;
    ctx.globalAlpha = Math.min(1, Math.min(t, 1 - t) * 6);
    crane(ctx, w * t, h * (.53 + i * .05 - t * .23 + .03 * Math.sin(TAU * t)),
      time - i, unit * (1.06 - i * .32));
  }
  ctx.globalAlpha = 1;
}

export class LivingVeil {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    new ResizeObserver(([{contentRect}]) => {
      const scale = Math.min(devicePixelRatio, 1.25);
      this.width = contentRect.width;
      this.height = contentRect.height;
      canvas.width = Math.round(this.width * scale);
      canvas.height = Math.round(this.height * scale);
      this.ctx.scale(scale, scale);
      this.time = null;
    }).observe(canvas);
  }

  draw(now, {reduced, energy}) {
    const time = reduced ? STILL_TIME : now;
    if (!this.width || (this.time === time && this.energy === energy)) return;
    this.time = time;
    this.energy = energy;
    this.ctx.clearRect(0, 0, this.width, this.height);
    stream(this.ctx, this.width, this.height, time, energy);
  }
}
