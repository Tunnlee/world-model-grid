const EDGE_SAMPLES = 192;
const ART_WIDTH = .96;
const ART_LEFT = .012;
const ANCHOR_X = .18;
const STILL_TIME = 13.4;
const TAU = Math.PI * 2;
const PHI = .61803398875;

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const fract = value => value - Math.floor(value);

function smoothstep(start, end, value) {
  const phase = clamp((value - start) / (end - start), 0, 1);
  return phase * phase * (3 - 2 * phase);
}

function measureSilhouette(texture) {
  const sample = document.createElement("canvas");
  sample.width = 192;
  sample.height = EDGE_SAMPLES + 1;
  const ctx = sample.getContext("2d", { willReadFrequently: true });
  ctx.drawImage(texture, 0, 0, sample.width, sample.height);
  const { data } = ctx.getImageData(0, 0, sample.width, sample.height);
  const edges = [];
  for (let y = 0; y < sample.height; y++) {
    let left = sample.width;
    let right = 0;
    for (let x = 0; x < sample.width; x++) {
      if (data[(y * sample.width + x) * 4 + 3] <= 23) continue;
      left = Math.min(left, x);
      right = x + 1;
    }
    edges.push({ left: Math.min(left, right) / sample.width, right: right / sample.width });
  }
  return edges;
}

function poseAt(y, time, energy) {
  const hang = smoothstep(.012, .40, y);
  const mainWave = Math.sin(y * 17.4 - time * .77);
  const returnWave = Math.sin(y * 9.2 - time * .52 + .9);
  const shift = hang * energy * (.014 * mainWave + .010 * returnWave);
  const stretch = 1 + hang * energy * (.026 * returnWave + .016 * mainWave);
  return { offset: ART_LEFT + shift + ART_WIDTH * ANCHOR_X * (1 - stretch), span: ART_WIDTH * stretch };
}

function fringeAt(silhouette, y, time, energy) {
  const index = clamp(y, 0, 1) * EDGE_SAMPLES;
  const low = Math.floor(index);
  const first = silhouette[low];
  const second = silhouette[Math.min(low + 1, EDGE_SAMPLES)];
  const left = first.left + (second.left - first.left) * (index - low);
  const edge = first.right + (second.right - first.right) * (index - low);
  const exposed = smoothstep(.04, .16, y) * smoothstep(.33, .73, edge);
  const feed = .24 * Math.sin(y * 34 - time * .59 + Math.sin(y * 15));
  const fray = .14 * Math.sin(y * 154 + time * .91) + .07 * Math.sin(y * 301 - time * .52);
  const depth = Math.min(.24, (edge - left) * .48) * exposed
    * (.61 + (feed + fray) * (.46 + .54 * energy));
  const { offset, span } = poseAt(y, time, energy);
  const x = offset + span * (edge - depth);
  return { x, wear: exposed, depth };
}

function eraseFringe(ctx, rows, width, height, amount, opacity) {
  ctx.beginPath();
  ctx.moveTo(width + 1, 0);
  for (let i = 0; i < rows.length; i++) {
    const { x, wear } = rows[i];
    ctx.lineTo((x - wear * amount) * width, i / EDGE_SAMPLES * height);
  }
  ctx.lineTo(width + 1, height);
  ctx.closePath();
  ctx.globalAlpha = opacity;
  ctx.fill();
}

function unweave(ctx, rows, width, height, time) {
  ctx.globalCompositeOperation = "destination-out";
  eraseFringe(ctx, rows, width, height, 0, 1);
  eraseFringe(ctx, rows, width, height, .044, .20);
  eraseFringe(ctx, rows, width, height, .018, .41);

  ctx.beginPath();
  for (let i = 20; i < 151; i += 2) {
    const { x, wear, depth } = rows[i];
    if (wear < .16) continue;
    const y = i / EDGE_SAMPLES;
    const opening = smoothstep(-.34, .88, Math.sin(i * 2.47 + time * .75 + Math.sin(y * 22 - time)));
    const rx = width * (.008 + depth * .20) * opening * wear;
    const ry = height * (.0018 + depth * .014) * opening;
    if (rx <= .15 || ry <= .10) continue;
    const centerX = (x - (.012 + depth * .24) * wear) * width;
    ctx.moveTo(centerX + rx, y * height);
    ctx.ellipse(centerX, y * height, rx, ry, -.24, 0, TAU);
  }
  ctx.globalAlpha = .92;
  ctx.fill();
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = "source-over";
}

function makeFibers() {
  const banks = [[.142, .348, 22], [.506, .719, 20], [.746, .792, 3]];
  const fibers = [];
  for (const [start, end, count] of banks) {
    for (let i = 0; i < count; i++) {
      const salt = fibers.length + 1;
      fibers.push({
        y: start + (end - start) * (i + .13 + .72 * fract(salt * PHI)) / count,
        phase: fract(salt * .4142135624),
        span: .025 + .128 * fract(salt * .7320508076),
        raise: -.030 + .052 * fract(salt * .1732050808),
        period: 3.5 + 5.2 * fract(salt * .2135623731),
        tint: salt % 4,
      });
    }
  }
  return fibers;
}

function drawFibers(ctx, silhouette, fibers, width, height, scale, time, energy) {
  for (const fiber of fibers) {
    const { y, phase, span, raise, tint } = fiber;
    const fringe = fringeAt(silhouette, y, time, energy);
    if (fringe.wear < .09) continue;

    const swing = Math.sin(time * (.83 + phase * .57) + phase * TAU);
    const reach = span * (.71 + .21 * swing) * Math.sqrt(fringe.wear);
    const x0 = (fringe.x - .017) * width;
    const x1 = Math.min(.988, fringe.x + reach) * width;
    const y0 = y * height;
    const y1 = (y + (raise + .012 * swing) * (.56 + phase)) * height;
    const spectrum = ctx.createLinearGradient(x0, y0, x1, y1);
    spectrum.addColorStop(0, "#e9b98a13");
    spectrum.addColorStop(.23, tint === 0 ? "#f3c998be" : "#ffe5cad4");
    spectrum.addColorStop(.65, tint > 1 ? "#d7bbff89" : "#ffe4bec1");
    spectrum.addColorStop(1, "#ded3ff00");
    ctx.globalAlpha = (.55 + .40 * energy) * (.74 + .26 * swing) * Math.sqrt(fringe.wear);
    ctx.lineWidth = scale * (.36 + .50 * phase);
    ctx.strokeStyle = spectrum;
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.bezierCurveTo(x0 + (x1 - x0) * .35, y0, x0 + (x1 - x0) * .56, y1, x1, y1);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

function drawFragments(ctx, silhouette, fibers, width, height, scale, time, energy) {
  for (const fiber of fibers) {
    const { phase, period, y, span, raise, tint } = fiber;
    const age = fract(time / period + phase);
    const detached = smoothstep(.12, .95, age);
    const emissionTime = time - Math.max(0, age - .12) * period;
    const emission = fringeAt(silhouette, y, emissionTime, energy);
    const fade = smoothstep(0, .165, age) * (1 - smoothstep(.56, 1, age));
    const opacity = fade * Math.sqrt(emission.wear) * (.39 + energy * .54);
    if (opacity < .012) continue;

    const travel = Math.min(.983 - emission.x, .176 + span * 1.11);
    const jitter = Math.sin(phase * TAU + detached * 4.3) * .012 * detached;
    const x = (emission.x + detached * travel) * width;
    const driftY = raise - (.025 + .038 * phase);
    const py = (y + detached * driftY + jitter) * height;
    const remnant = (1 - smoothstep(.19, .74, age)) * (1.8 + phase * 5.2) * scale;
    const grain = (.55 + phase * .83) * scale * (1 - .34 * detached);
    ctx.globalAlpha = opacity;
    ctx.lineWidth = grain;
    ctx.strokeStyle = tint < 2 && age < .43 ? "#f7c897" : "#ddc9ef";
    ctx.fillStyle = age < .52 ? "#fff3d6" : "#d6c8f2";
    ctx.beginPath();
    if (remnant > scale * .75) {
      ctx.moveTo(x - remnant, py - driftY * remnant * 2);
      ctx.quadraticCurveTo(x - remnant * .43, py + remnant * .29, x, py);
      ctx.stroke();
    }
    ctx.beginPath();
    const curl = smoothstep(.21, .43, age) * (1 - smoothstep(.48, .72, age));
    if (tint === 0 && curl > 0) {
      // As the fragment loses weight, it curls into a small drawn flourish.
      const loop = scale * (2 + 3 * phase) * curl;
      ctx.moveTo(x - loop * .95, py + loop * .68);
      ctx.bezierCurveTo(x - loop * .13, py - loop * 1.55, x + loop * 1.52, py - loop, x + loop * .72, py - loop * .12);
      ctx.quadraticCurveTo(x + loop * .32, py + loop * .39, x + loop * .04, py - loop * .17);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.arc(x, py, grain * .7, 0, TAU);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

export class LivingVeil {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.fibers = makeFibers();
    this.rows = new Array(EDGE_SAMPLES + 1);
    this.lastKey = "";
    this.rect = { width: 0, height: 0 };
    const observer = new ResizeObserver(([entry]) => {
      this.rect = entry.contentRect;
    });
    observer.observe(canvas);

    const texture = new Image();
    texture.onload = () => {
      this.silhouette = measureSilhouette(texture);
      this.texture = texture;
    };
    texture.src = "/living-veil.webp";
  }

  draw(nowSeconds, { reduced = false, energy = 1 } = {}) {
    if (!this.texture || !this.ctx || this.rect.width < 1 || this.rect.height < 1) return;
    const time = reduced ? STILL_TIME : nowSeconds;
    const mood = reduced ? 1 : clamp(energy, 0, 1);
    const scale = Math.min(window.devicePixelRatio || 1, 1.65);
    const width = Math.ceil(this.rect.width * scale);
    const height = Math.ceil(this.rect.height * scale);
    const key = `${time}:${width}:${height}:${mood}`;
    if (key === this.lastKey) return;
    this.lastKey = key;
    if (this.canvas.width !== width || this.canvas.height !== height) {
      this.canvas.width = width;
      this.canvas.height = height;
    }
    const ctx = this.ctx;
    ctx.clearRect(0, 0, width, height);
    ctx.lineCap = "round";

    // The upper selvedge stays pinned. Traveling waves shift and stretch
    // adjacent fabric bands, with larger movement in the free folds.
    const strips = clamp(Math.ceil(height / 4), 56, 176);
    const sourceHeight = this.texture.naturalHeight;
    const sourceWidth = this.texture.naturalWidth;
    for (let i = 0; i < strips; i++) {
      const top = Math.round(height * i / strips);
      const bottom = Math.round(height * (i + 1) / strips);
      const { offset, span } = poseAt((top + bottom) / (2 * height), time, mood);
      ctx.drawImage(this.texture, 0, sourceHeight * top / height, sourceWidth,
        sourceHeight * (bottom - top) / height, offset * width, top, span * width, bottom - top);
    }

    // The erosion edge is also the launch contour for the filaments and fragments.
    for (let i = 0; i <= EDGE_SAMPLES; i++) {
      this.rows[i] = fringeAt(this.silhouette, i / EDGE_SAMPLES, time, mood);
    }
    unweave(ctx, this.rows, width, height, time);
    drawFibers(ctx, this.silhouette, this.fibers, width, height, scale, time, mood);
    drawFragments(ctx, this.silhouette, this.fibers, width, height, scale, time, mood);
    if (this.canvas.dataset.ready !== "true") this.canvas.dataset.ready = "true";
  }
}
