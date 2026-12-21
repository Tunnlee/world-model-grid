import {paintInstallationDepth} from "./installation-materials.js";

const SIZE = 560, PAD = 24, TILE = 64;
const TAU = 2 * Math.PI;
const center = ([r, c]) => [PAD + (c + .5) * TILE, PAD + (r + .5) * TILE];
const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
const cellKey = ([r, c]) => r * 8 + c;
const actionAxis = [[-1, 0], [1, 0], [0, -1], [0, 1]];
const smooth = x => {
  const t = clamp(x, 0, 1);
  return t * t * (3 - 2 * t);
};

function random(seed) {
  return () => {
    seed = (seed + 0x6D2B79F5) | 0;
    let num = Math.imul(seed ^ seed >>> 15, 1 | seed);
    num ^= num + Math.imul(num ^ num >>> 7, 61 | num);
    return ((num ^ num >>> 14) >>> 0) / 4294967296;
  };
}

function cells(grid, value) {
  return grid.flatMap((row, r) => row.flatMap((item, c) => item === value ? [[r, c]] : []));
}

function ellipse(ctx, x, y, rx, ry, fill, stroke, width = 2) {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, TAU);
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) {
    ctx.lineWidth = width;
    ctx.strokeStyle = stroke;
    ctx.stroke();
  }
}

function stroke(ctx, points, color, width = 2) {
  ctx.beginPath();
  ctx.moveTo(...points[0]);
  points.slice(1).forEach(p => ctx.lineTo(...p));
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.stroke();
}

function shape(ctx, points, color, outline) {
  ctx.beginPath();
  ctx.moveTo(...points[0]);
  points.slice(1).forEach(p => ctx.lineTo(...p));
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
  if (outline) {
    ctx.lineJoin = "round";
    ctx.lineWidth = 2;
    ctx.strokeStyle = outline;
    ctx.stroke();
  }
}

const REVERIE_BUBBLE = {paper: "#fff0d8", edge: "#997548", ink: "#423022", glint: "#c98e52"};
const MEMORIA_BUBBLE = {paper: "#e2ecf5ed", edge: "#a1b6d0", ink: "#27344a", glint: "#7785b1"};

function badge(ctx, x, y, face, dream, alpha) {
  const {paper, edge, ink, glint} = dream ? MEMORIA_BUBBLE : REVERIE_BUBBLE;
  ctx.save();
  ctx.translate(x, y);
  ctx.globalAlpha = alpha;
  if (dream) {
    shape(ctx, [[-7, 8], [4, 10], [-7, 17]], paper);
    ellipse(ctx, 0, 0, 13, 13, paper, edge, 1.25);
    ellipse(ctx, 7.5, -7.5, 1.6, 1.2, "#fff8f2");
  } else {
    shape(ctx, [[-12,-8],[-8,-12],[8,-12],[12,-8],[12,8],[8,12],[-2,12],[-8,17],[-7,12],[-12,8]], paper, edge);
    stroke(ctx, [[-8,-8],[-5,-9],[5,-9],[8,-8]], glint, .65);
  }

  if (face === "ending") {
    ctx.strokeStyle = ink;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(0, 0, 6, 0.7, 5.4);
    ctx.stroke();
    stroke(ctx, [[0,-4],[0,0],[3,2]], ink, 1.6);
    ellipse(ctx, 7.5, -2, 1.05, 1.05, glint);
  } else if (face === "success") {
    shape(ctx, [[0,-8],[2,-2],[8,0],[2,2],[0,8],[-2,2],[-8,0],[-2,-2]], glint, ink);
  } else if (face === "warn") {
    stroke(ctx, [[0,-7],[0,1]], ink, 2.4);
    ellipse(ctx, 0, 5, 1.55, 1.55, ink);
    stroke(ctx, [[-5,-3],[-7,-1]], glint, 1.2);
    stroke(ctx, [[5,-3],[7,-1]], glint, 1.2);
  } else {
    stroke(ctx, [[-7,-4],[-2,-1]], ink, 1.85);
    stroke(ctx, [[7,-4],[2,-1]], ink, 1.85);
    ellipse(ctx, -3.5, 1, 1.15, 1.65, ink);
    ellipse(ctx, 3.5, 1, 1.15, 1.65, ink);
    stroke(ctx, [[-3,6],[0,4],[3,6]], ink, 1.5);
  }
  ctx.restore();
}

function drawSprite(ctx, image, heightLimit, widthLimit = heightLimit) {
  if (!image) return false;
  const width = image.naturalWidth ?? image.width;
  const height = image.naturalHeight ?? image.height;
  if (!width || !height) return false;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "low";
  const scale = Math.min(heightLimit / height, widthLimit / width);
  const w = width * scale, h = height * scale;
  ctx.drawImage(image, -w / 2, 19 - h, w, h);
  return true;
}

const dreamCels = new WeakMap();
const pigSlots = ["obstacle", "obstacle-crown", "obstacle-helmet"];
const ghostCels = new WeakMap();

function ghostCel(sprite) {
  if (!ghostCels.has(sprite)) {
    const image = dreamCel(sprite);
    const ghost = document.createElement("canvas");
    ghost.width = image.width;
    ghost.height = image.height;
    const ctx = ghost.getContext("2d");
    ctx.drawImage(image, 0, 0);
    ctx.globalCompositeOperation = "source-atop";
    ctx.fillStyle = "#b2eeffb8";
    ctx.fillRect(0, 0, ghost.width, ghost.height);
    ghostCels.set(sprite, ghost);
  }
  return ghostCels.get(sprite);
}

// Matching colors and shapes are repeated in the console legend.
function markCell(ctx, p, kind) {
  const [x, y] = center(p);
  const extra = kind === "extra";
  ctx.save();
  ctx.translate(x, y);
  if (kind === "agent") {
    for (let i = 0; i < 2; i++) {
      ctx.scale(-1, -1);
      stroke(ctx, [[-29, -14], [-29, -29], [-14, -29]], "#ffdf89", 3);
    }
  } else {
    ctx.beginPath();
    ctx.roundRect(-30, -30, 60, 60, 9);
    ctx.fillStyle = extra ? "#ff536421" : "#69daff15";
    ctx.fill();
    ctx.strokeStyle = extra ? "#ff9d9b" : "#acf2ff";
    ctx.lineWidth = 3;
    if (!extra) ctx.setLineDash([7, 5]);
    ctx.stroke();
    ctx.setLineDash([]);
    ellipse(ctx, -22, 22, 9, 9, extra ? "#ffacaa" : "#bdf4ff", "#212239", 1.3);
    stroke(ctx, [[-26,22], [-18,22]], "#231c32", 2.4);
    if (extra) stroke(ctx, [[-22,18], [-22,26]], "#231c32", 2.4);
  }
  ctx.restore();
}

function scatter(ctx, p, age) {
  const [x, y] = center(p);
  const phase = age / .36;
  ctx.save();
  ctx.globalAlpha = 1 - smooth(phase);
  for (let i = 0; i < 12; i++) {
    const angle = i * 2.4 + cellKey(p);
    const radius = 6 + (16 + i) * phase;
    const px = x + radius * Math.cos(angle);
    const py = y + radius * Math.sin(angle) - 28 * phase;
    ctx.fillStyle = i % 2 ? "#ffccaa" : "#bce6ff";
    ctx.fillRect(px, py, 5 - phase * 4, 3);
  }
  ctx.restore();
}

function dreamCel(image) {
  if (!image) return image;
  if (dreamCels.has(image)) return dreamCels.get(image);
  const naturalWidth = image.naturalWidth ?? image.width;
  const naturalHeight = image.naturalHeight ?? image.height;
  const ratio = 192 / Math.max(naturalWidth, naturalHeight);
  const width = Math.round(naturalWidth * ratio);
  const height = Math.round(naturalHeight * ratio);
  const margin = 5;
  const cel = document.createElement("canvas");
  cel.width = width + margin * 2;
  cel.height = height + margin * 2;
  const ctx = cel.getContext("2d");
  for (let i = 0; i < 8; i++) {
    const angle = i * TAU / 8;
    ctx.drawImage(image, margin + Math.cos(angle) * 4.2, margin + Math.sin(angle) * 4.2, width, height);
  }
  ctx.globalCompositeOperation = "source-in";
  ctx.fillStyle = "#fce0adaf";
  ctx.fillRect(0, 0, cel.width, cel.height);
  ctx.globalCompositeOperation = "source-over";
  ctx.drawImage(image, margin, margin, width, height);
  dreamCels.set(image, cel);
  return cel;
}

function contact(ctx, x, y, lift, dream) {
  const grounded = 1 - Math.min(lift / 18, 1);
  if (dream) {
    ellipse(ctx, x + 2, y + 18, 17, 3.5, "#3122406e");
    ctx.beginPath();
    ctx.ellipse(x, y + 22, 16.5 + 3 * grounded, 4, -.045, .07, 2.76);
    ctx.strokeStyle = "#f2c4abd0";
    ctx.lineWidth = 1.1;
    ctx.stroke();
    return;
  }
  ellipse(ctx, x + 5, y + 18, 23 - 4 * grounded, 5.3, `rgba(5, 11, 9, ${.26 + .13 * grounded})`);
  ellipse(ctx, x + 1, y + 18, 14, 2.8, `rgba(5, 11, 9, ${.30 * grounded})`);
}

function bird(ctx, pose, direction, image, dream, alpha) {
  const {x, y, lift, squash, tilt} = pose;
  contact(ctx, x, y, lift, dream);
  ctx.save();
  // Scale and pivot around the sprite's baseline, not the tile center.
  ctx.translate(x, y + 19 - lift);
  ctx.rotate(tilt);
  ctx.scale(direction * (1 + squash * .65), 1 - squash);
  ctx.translate(0, -19);
  ctx.globalAlpha = alpha;
  drawSprite(ctx, dream ? dreamCel(image) : image, 52, 58);
  ctx.restore();
}

function pig(ctx, x, y, time, image, breath, speechAge, dream, alpha) {
  const {period, phase} = breath;
  const breathing = time === null ? 0 : Math.sin(time * TAU / period + phase);
  const whisper = speechAge === undefined || time === null ? 0
    : smooth((speechAge + .16) / .23) * (1 - smooth((speechAge - 1.14) / .3));
  contact(ctx, x, y, 0, dream);
  ctx.save();
  ctx.translate(x, y + 19);
  ctx.rotate(breathing * .018 + whisper * .045 * (1 + Math.sin(time * 16 + phase)));
  ctx.scale(1 + breathing * .011 + whisper * .023, 1 - breathing * .017 - whisper * .039);
  ctx.translate(0, -19);
  ctx.globalAlpha = alpha;
  drawSprite(ctx, dream ? dreamCel(image) : image, 52, 58);
  ctx.restore();
}

function stepPose(hop, [x, y], elapsed, dream) {
  const p = elapsed / hop.duration;
  const anticipation = Math.sin(Math.PI * clamp(p / .19, 0, 1));
  const flight = smooth((p - .19) / .65);
  const settling = clamp((p - .84) / .16, 0, 1);
  const arc = Math.sin(flight * Math.PI);
  return {
    x: hop.x + (x - hop.x) * flight,
    y: hop.y + (y - hop.y) * flight,
    lift: arc * (dream ? 13 : 10),
    squash: (dream ? 1.24 : 1) * (.16 * anticipation - .08 * arc + .15 * Math.sin(Math.PI * settling)),
    tilt: hop.side * (dream ? 1.22 : 1) * (-.075 * anticipation + .085 * arc - .050 * Math.sin(Math.PI * settling)),
  };
}

function targetAccent(ctx, x, y, ink) {
  for (const side of [-1, 1]) {
    const c = 26 * side;
    stroke(ctx, [[x + c, y + c - 9 * side], [x + c, y + c], [x + c - 9 * side, y + c]], ink, 1.7);
  }
}

function memoryAccent(ctx, x, y, age, appearing) {
  const phase = clamp(age / .19, 0, 1);
  const span = (appearing ? 22 - 9 * phase : 12 + 10 * phase);
  ctx.save();
  ctx.globalAlpha = .48 * (1 - smooth(phase));
  for (const side of [-1, 1]) {
    const py = y + side * span * .7 - phase * 7;
    stroke(ctx, [[x + side * (span - 5), py + 3], [x + side * span, py], [x + side * (span + 4), py - 3]],
      appearing ? "#d9dcee" : "#9bb9e5", 1.1);
    ellipse(ctx, x + side * (span + 6), py - 7 * phase, 1.4, 1.0, "#e1cfb2");
  }
  ctx.restore();
}

const REALITY = {
  light: "#2a4239", middle: "#20352f", dark: "#1a2827",
  metal: "#b69863", seam: "#9f865b", glow: "#d1b574", deep: "#111c1c",
};
const DREAM = {
  light: "#2a4a78", middle: "#202f50", dark: "#161f3b",
  metal: "#dac08d", seam: "#759cba", glow: "#a4d8ed", deep: "#101c34",
};
const palette = dream => dream ? DREAM : REALITY;
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");

function terrain(seed) {
  const rng = random(seed);
  return Array.from({length: 64}, rng);
}

function stoneField(rng, size) {
  const stride = size + 1;
  const values = Float32Array.from({length: stride ** 2}, rng);
  const ease = t => t * t * (3 - 2 * t);
  return (x, y) => {
    const col = Math.floor(x * size), row = Math.floor(y * size);
    const dx = ease(x * size - col), dy = ease(y * size - row);
    const i = row * stride + col;
    const near = values[i] * (1 - dx) + values[i + 1] * dx;
    const far = values[i + stride] * (1 - dx) + values[i + stride + 1] * dx;
    return near * (1 - dy) + far * dy;
  };
}

function marble(ctx, seed, edge) {
  const rng = random(seed);
  const scale = 256;
  const stone = document.createElement("canvas");
  stone.width = stone.height = scale;
  const brush = stone.getContext("2d");
  const texture = brush.createImageData(scale, scale);
  const cloud = stoneField(rng, 4);
  const ripple = stoneField(rng, 12);
  const mineral = stoneField(rng, 29);

  for (let row = 0; row < scale; row++) {
    for (let col = 0; col < scale; col++) {
      const x = col / scale, y = row / scale;
      const clouds = cloud(x, y), detail = ripple(x, y);
      const flow = y * 3.4 - x * 2.7 + clouds * 1.34 + detail * .28;
      const layers = Math.sin(Math.PI * flow);
      const grain = mineral(x, y);
      const tributary = Math.sin(Math.PI * (flow + .16 * (detail - .5)));
      const branching = Math.exp(-290 * tributary ** 2) * Math.max(0, clouds - .36) * grain;
      const edgeLight = Math.exp(-154 * layers ** 2) * (.08 + .84 * grain ** 2) + .24 * branching;
      const flake = (rng() - .5) * 3;
      const tone = 16 * clouds + 9 * detail + 4 * Math.sin(flow * 8 + detail * 2) + flake;
      const i = (row * scale + col) * 4;
      texture.data[i] = 11 + tone + edgeLight * 61;
      texture.data[i + 1] = 24 + tone + edgeLight * 52;
      texture.data[i + 2] = 22 + tone + edgeLight * 36;
      texture.data[i + 3] = 255;
    }
  }

  brush.putImageData(texture, 0, 0);
  ctx.drawImage(stone, PAD, PAD, edge - PAD, edge - PAD);

  // Reflected sconce light anchored to the hotel, across grout and stone.
  ctx.save();
  ctx.translate(126, -93);
  ctx.rotate(-.24);
  ctx.scale(.66, 1.35);
  const lamp = ctx.createRadialGradient(0, 0, 28, 0, 0, 354);
  lamp.addColorStop(0, "#f6d59873");
  lamp.addColorStop(.49, "#e1ad622a");
  lamp.addColorStop(.7, "#d4a37414");
  lamp.addColorStop(1, "#bc8b4d00");
  ctx.fillStyle = lamp;
  ctx.fillRect(-354, -354, 708, 708);
  ctx.restore();
  const shade = ctx.createLinearGradient(PAD, PAD, edge, edge);
  shade.addColorStop(0, "#d9c2a008");
  shade.addColorStop(.72, "#0c131500");
  shade.addColorStop(1, "#07101064");
  ctx.fillStyle = shade;
  ctx.fillRect(PAD, PAD, edge - PAD, edge - PAD);
}

// Architectural shapes from the Golden Hour illustration, simplified and reflected
// into a single continuous layer. They do not correspond to individual cells.
const submergedCity = new Path2D(
  "M90 340H473V317H444L439 265L425 245V220L422 195L415 222V246L403 265V309H386" +
  "V274Q386 254 365 232V215H347V200L341 169L334 200V216H320V231Q294 254 294 274" +
  "V308H277V244L264 219V202L255 178L246 201V220L231 246V309H204V275Q188 249 166 240" +
  "Q144 249 129 275V319H90Z",
);
const reflectionWindows = new Path2D(
  "M144 310V287Q144 272 157 263Q170 272 170 287V310 M180 310V289Q180 278 189 273Q198 278 198 289V310" +
  " M310 310V278Q310 263 321 253Q332 263 332 278V310 M346 309V279Q346 259 359 251Q372 259 372 279V309" +
  " M236 266H273 M236 279H273 M401 283H439",
);

function memoryDepth(ctx, edge) {
  const light = ctx.createRadialGradient(368, 354, 2, 368, 354, 276);
  light.addColorStop(0, "#506a9a60");
  light.addColorStop(.5, "#3949762f");
  light.addColorStop(1, "#100e2500");
  ctx.fillStyle = light;
  ctx.fillRect(PAD, PAD, edge - PAD, edge - PAD);
  ctx.save();
  ctx.translate(-22, 775);
  ctx.transform(1.19, -.22, .1, -.92, 0, 0);
  const mist = ctx.createLinearGradient(154, 157, 395, 343);
  mist.addColorStop(0, "#5d94b800");
  mist.addColorStop(.59, "#9ca5cd27");
  mist.addColorStop(.83, "#c6a18c1d");
  mist.addColorStop(1, "#7d8bb800");
  ctx.fillStyle = mist;
  ctx.fill(submergedCity);
  ctx.strokeStyle = "#e6bd921e";
  ctx.lineWidth = 2.7;
  ctx.stroke(reflectionWindows);
  ctx.restore();
  for (let band = 0; band < 3; band++) {
    const y = 374 + band * 13;
    ctx.beginPath();
    ctx.moveTo(57, y + 18);
    ctx.bezierCurveTo(184, y - 58, 290, y + 38, 508, y - 50);
    ctx.strokeStyle = band === 1 ? "#e9b78f2d" : "#a9ccf02b";
    ctx.lineWidth = band === 1 ? 1.4 : .8;
    ctx.stroke();
  }
}

function floorEmblem(ctx, dream) {
  const mid = SIZE / 2;
  const ink = ctx.createLinearGradient(132, 140, 444, 443);
  ink.addColorStop(0, dream ? "#b3d7ef1c" : "#aa936019");
  ink.addColorStop(.34, dream ? "#f1ca9b49" : "#dcc28c54");
  ink.addColorStop(.62, dream ? "#bdb9ed37" : "#b69b6445");
  ink.addColorStop(1, dream ? "#b3d7ef17" : "#55492e21");
  ctx.save();
  ctx.translate(mid, mid);
  ctx.strokeStyle = ink;
  ctx.lineWidth = 1;
  if (dream) ctx.setLineDash([51, 13, 17, 9]);
  for (const r of [117, 107]) {
    ctx.beginPath();
    ctx.moveTo(0, -r);
    ctx.lineTo(r, 0);
    ctx.lineTo(0, r);
    ctx.lineTo(-r, 0);
    ctx.closePath();
    ctx.stroke();
  }
  ctx.setLineDash([]);
  for (const angle of [0, Math.PI / 2, Math.PI, Math.PI * 1.5]) {
    ctx.save();
    ctx.rotate(angle);
    ctx.beginPath();
    ctx.arc(0, 0, 84, -Math.PI / 5 - Math.PI / 2, Math.PI / 5 - Math.PI / 2);
    ctx.stroke();
    for (const [x, y] of [[-43, -66], [-23, -78], [0, -84], [23, -78], [43, -66]]) {
      stroke(ctx, [[x * .55, y * .55], [x, y]], ink, .9);
    }
    ctx.restore();
  }
  ctx.restore();
}

const tileFaces = new Path2D();
for (let row = 0; row < 8; row++) {
  for (let col = 0; col < 8; col++) {
    tileFaces.rect(PAD + col * TILE + 2, PAD + row * TILE + 2, TILE - 4, TILE - 4);
  }
}

function reflections(ctx, edge) {
  ctx.save();
  ctx.translate(SIZE / 2, SIZE / 2);
  ctx.rotate(-.21);
  for (const [width, offset, warm] of [[73, -158, true], [68, 111, true], [132, -36, false], [42, 240, false]]) {
    const light = ctx.createLinearGradient(offset - width / 2, 0, offset + width / 2, 0);
    light.addColorStop(0, "#7fabc400");
    light.addColorStop(.3, warm ? "#c09a6426" : "#74aad02f");
    light.addColorStop(.51, warm ? "#eac98b54" : "#9bcfe450");
    light.addColorStop(.69, warm ? "#d7ab6d24" : "#8ebfe633");
    light.addColorStop(1, "#7fabc400");
    ctx.fillStyle = light;
    ctx.fillRect(offset - width / 2 - 12, -edge, width + 24, edge * 2);
  }
  ctx.restore();
  const light = ctx.createLinearGradient(PAD, PAD, edge, edge);
  light.addColorStop(0, "#adcbe700");
  light.addColorStop(.26, "#aac7e537");
  light.addColorStop(.47, "#91b3e008");
  light.addColorStop(.76, "#bf985444");
  light.addColorStop(1, "#ecba7521");
  ctx.fillStyle = light;
  ctx.fillRect(PAD, PAD, edge - PAD, edge - PAD);
}

function boardSurface(tiles, dream, scale, seed) {
  const layer = document.createElement("canvas");
  layer.width = layer.height = Math.round(SIZE * scale);
  const ctx = layer.getContext("2d");
  ctx.scale(scale, scale);
  const colors = palette(dream);
  const edge = SIZE - PAD;
  const floor = ctx.createLinearGradient(0, 0, SIZE, SIZE);
  floor.addColorStop(0, colors.light);
  floor.addColorStop(.5, colors.middle);
  floor.addColorStop(1, colors.dark);
  ctx.fillStyle = colors.deep;
  ctx.fillRect(0, 0, SIZE, SIZE);
  if (!dream) {
    const frame = ctx.createLinearGradient(PAD, 0, edge, SIZE);
    frame.addColorStop(0, "#7c6745");
    frame.addColorStop(.22, "#58472e");
    frame.addColorStop(.5, "#3c3325");
    frame.addColorStop(.67, "#7c684b");
    frame.addColorStop(1, "#2a2520");
    ctx.fillStyle = frame;
    ctx.fillRect(8, 8, SIZE - 16, SIZE - 16);
    ctx.fillStyle = "#111b1b";
    ctx.fillRect(12, 12, SIZE - 24, SIZE - 26);
    ctx.fillStyle = "#080f11";
    ctx.fillRect(18, 18, SIZE - 36, SIZE - 39);
  }
  for (const inset of [6, 12, 17]) {
    ctx.strokeStyle = inset === 12 ? colors.metal + "ad" : colors.seam + "73";
    ctx.lineWidth = dream && inset === 6 ? .65 : 1;
    ctx.strokeRect(inset, inset, SIZE - inset * 2, SIZE - inset * 2);
  }
  ctx.fillStyle = floor;
  ctx.fillRect(PAD, PAD, edge - PAD, edge - PAD);
  ctx.save();
  ctx.beginPath();
  ctx.rect(PAD, PAD, edge - PAD, edge - PAD);
  ctx.clip();
  if (dream) {
    memoryDepth(ctx, edge);
    reflections(ctx, edge);
  } else {
    marble(ctx, seed, edge);
  }
  floorEmblem(ctx, dream);

  tiles.forEach((tone, i) => {
    const x = PAD + i % 8 * TILE;
    const y = PAD + Math.floor(i / 8) * TILE;
    ctx.fillStyle = `rgba(2,8,16,${tone * (dream ? .14 : .22)})`;
    ctx.fillRect(x, y, TILE, TILE);
    if (dream) {
      const shine = ctx.createLinearGradient(x, y, x, y + TILE * .43);
      const shineAlpha = .06 + .12 * (.5 + .5 * Math.cos((x + .38 * y) * .015));
      shine.addColorStop(0, `rgba(197,217,248,${shineAlpha})`);
      shine.addColorStop(1, "#c5d9f800");
      ctx.fillStyle = shine;
      ctx.fillRect(x + 1, y + 1, TILE - 2, TILE * .43);
    } else {
      stroke(ctx, [[x + 1.5, y + TILE - 1], [x + 1.5, y + 1.5],
        [x + TILE - 1, y + 1.5]], "#dbca9f32", .8);
      stroke(ctx, [[x + TILE - 1, y + 2], [x + TILE - 1, y + TILE - 1],
        [x + 2, y + TILE - 1]], "#050d11b4", 1.2);
    }
    ctx.strokeStyle = dream ? "#080f23b9" : "#0a1113d0";
    ctx.lineWidth = 1;
    ctx.strokeRect(x + .5, y + .5, TILE, TILE);
    stroke(ctx, [[x + 1, y + 1.5], [x + TILE - 1, y + 1.5]], colors.seam + "66", .65);
  });
  ctx.restore();
  paintInstallationDepth(ctx, {dream, pad: PAD, edge});
  ctx.strokeStyle = colors.metal + "93";
  ctx.strokeRect(PAD - .5, PAD - .5, edge - PAD + 1, edge - PAD + 1);
  for (const [x, y, sx, sy] of [[PAD,PAD,1,1], [edge,PAD,-1,1], [PAD,edge,1,-1], [edge,edge,-1,-1]]) {
    const points = [[x - 13*sx,y + 21*sy], [x - 13*sx,y - 6*sy], [x - 6*sx,y - 6*sy],
      [x - 6*sx,y - 13*sy], [x + 21*sx,y - 13*sy]];
    stroke(ctx, points, colors.deep, 3);
    stroke(ctx, points, colors.metal + "df", 1);
  }
  return layer;
}

// The three rows follow the plain, crown and helmet sprite variants.
const CHAT_TURN = 1.68;
const CHAT_LEAN = .16;
const CHAT = {
  reality: [
    ["Free buffet?", "Nice carpet.", "Warm towels!", "My feet are on holiday.", "Do eggs count as tips?"],
    ["Suite, please.", "I booked a floor.", "Check under King.", "My usual bellhop.", "Keep the crown warm."],
    ["Mind the rug.", "Keep left.", "Wet floor.", "Clear the aisle.", "Watch that beak."],
  ],
  dream: [
    ["Pop that one!", "The stairs winked.", "One more encore?", "Still midnight?", "Got any SoulGlad?"],
    ["My box, please.", "My theme, Maestro!", "Encore for me!", "I booked midnight.", "That seat is royal."],
    ["Mind the confetti.", "Hold that glass.", "Is this dream insured?", "Watch for bubbles!", "Gravity seems suspicious."],
  ],
};

function bubbleLines(ctx, word) {
  const lines = [""];
  for (const part of word.split(" ")) {
    const last = lines.length - 1;
    const combined = lines[last] ? lines[last] + " " + part : part;
    if (lines[last] && ctx.measureText(combined).width > 84) lines.push(part);
    else lines[last] = combined;
  }
  return lines;
}

export class Scene {
  constructor(canvas, dream, images) {
    this.canvas = canvas;
    // Size for the projected footprint, with a small allowance for the nearer edge.
    const wide = canvas.clientWidth * 1.15;
    this.scale = Math.round(clamp(wide * devicePixelRatio, 384, 784)) / SIZE;
    canvas.width = canvas.height = Math.round(SIZE * this.scale);
    this.ctx = canvas.getContext("2d", {alpha: false});
    this.ctx.scale(this.scale, this.scale);
    this.dream = dream;
    this.images = images;
    this.dialogue = dream ? CHAT.dream : CHAT.reality;
    this.chatFontSize = 13;
    new ResizeObserver(([entry]) => {
      this.chatFontSize = clamp(Math.round(SIZE * 10 / entry.contentRect.width), 13, 17);
    }).observe(canvas);
    if (dream) {
      this.sheen = this.ctx.createLinearGradient(-74, 0, 74, 0);
      this.sheen.addColorStop(0, "#a6cbe500");
      this.sheen.addColorStop(.48, "#f4d39d21");
      this.sheen.addColorStop(.58, "#addef423");
      this.sheen.addColorStop(1, "#a6cbe500");
    }
  }

  update(world, seed, now, reset) {
    this.updated = true;
    const birds = cells(world.grid, 2);
    const pigs = cells(world.grid, 1);
    if (reset || !this.world) {
      const tiles = terrain(seed);
      const choosePig = random(seed ^ 0x53a904cf);
      const chooseBreath = random(seed ^ (this.dream ? 0x6225a3f : 0x175b61));
      this.pigVariants = tiles.map(() => Math.floor(choosePig() * 3));
      this.breathing = tiles.map(() => ({period: 2.7 + 3.1 * chooseBreath(), phase: TAU * chooseBreath()}));
      if (seed !== this.seed) {
        this.seed = seed;
        this.surface = boardSurface(tiles, this.dream, this.scale, seed);
      }
      this.rng = random(seed ^ (this.dream ? 0x1bb : 0x6af));
      this.conversation = null;
      this.cooldown = new Map();
      this.nextChat = now + (this.dream ? 1.95 : 1.1);
      this.ended = null;
      this.hop = null;
      this.appearances = new Set();
      this.remainders = [];
      this.changedAt = now;
      this.facing = 1;
    } else if (world.step !== this.world.step) {
      this.planHop(world, birds, now);
      if (this.dream && (world.status === "running" || this.discrepancy)) {
        this.detectChanges(world.grid, birds, pigs);
        this.changedAt = now;
      }
      if (world.action === 2 || world.action === 3) this.facing = world.action === 2 ? -1 : 1;
    }
    this.pigs = pigs;
    this.birds = birds;
    if (this.ended === null && world.status !== "running") {
      this.ended = now;
      this.conversation = null;
      if (!this.discrepancy) {
        this.appearances.clear();
        this.remainders.length = 0;
      }
    }
    this.world = world;
  }

  setDiscrepancy(diff) {
    this.updated = true;
    this.discrepancy = diff;
    this.extra = diff ? new Set(diff.extra.map(cellKey)) : null;
  }

  drawDiscrepancy(age, reduced) {
    const ctx = this.ctx;
    const {extra, missing, agent_only} = this.discrepancy;
    for (const p of extra) markCell(ctx, p, "extra");
    for (const p of agent_only) markCell(ctx, p, "agent");
    for (const p of missing) {
      markCell(ctx, p, "missing");
      const image = this.images[pigSlots[this.pigVariants[cellKey(p)]]];
      ctx.save();
      ctx.translate(...center(p));
      ctx.globalAlpha = .49;
      drawSprite(ctx, ghostCel(image), 48, 51);
      ctx.restore();
    }
    if (!reduced && age < .36) {
      for (const p of this.remainders) scatter(ctx, p, age);
    }
  }

  planHop(world, birds, now) {
    const inFlight = this.hop && now - this.hop.start < (this.hop.duration ?? .27);
    this.hop = null;
    const axis = actionAxis[world.action];
    if (!axis || inFlight || reducedMotion.matches || this.birds.length !== 1 || birds.length !== 1 ||
        world.step !== this.world.step + 1 || world.status === "terminated" || world.status === "cutoff") return;
    const [r, c] = this.birds[0];
    const [dr, dc] = axis;
    if (birds[0][0] !== r + dr || birds[0][1] !== c + dc) return;
    const [x, y] = center(this.birds[0]);
    this.hop = {x, y, side: dc || this.facing, start: now};
  }

  detectChanges(grid, birds, pigs) {
    this.appearances.clear();
    this.remainders.length = 0;
    const oldGrid = this.world.grid;
    const before = this.hop ? this.pigs : [...this.pigs, ...this.birds];
    const current = this.hop ? pigs : [...pigs, ...birds];
    for (const p of current) {
      const [r, c] = p;
      if (oldGrid[r][c] !== grid[r][c]) this.appearances.add(cellKey(p));
    }
    const occupied = new Set([...birds, ...pigs].map(cellKey));
    for (const p of before) {
      if (!occupied.has(cellKey(p))) this.remainders.push(p);
    }
  }

  updateChat(now) {
    if (this.world.status !== "running") return null;
    if (this.conversation) {
      const {pair, start, line} = this.conversation;
      const elapsed = now - start;
      if (elapsed < CHAT_TURN * 2 && pair.every(([r, c]) => this.world.grid[r][c] === 1)) {
        const turn = Math.floor(elapsed / CHAT_TURN);
        const p = pair[turn];
        const lines = this.dialogue[this.pigVariants[cellKey(p)]];
        return {p, word: lines[(line + turn) % lines.length], age: elapsed - turn * CHAT_TURN - CHAT_LEAN};
      }
      this.conversation = null;
      this.nextChat = now + 1.8 + this.rng() * 2.4;
    }
    if (now < this.nextChat) return null;
    this.nextChat = now + 1.3 + this.rng() * 1.5;
    const free = this.pigs.filter(p => (this.cooldown.get(cellKey(p)) ?? 0) < now);
    const pairs = free.flatMap(([r, c], i) => free.slice(i + 1)
      .filter(([rr, cc]) => Math.abs(r - rr) <= 1 && Math.abs(c - cc) <= 1)
      .map(p => [[r, c], p]));
    if (!pairs.length) return null;
    const pair = pairs[Math.floor(this.rng() * pairs.length)];
    pair.forEach(p => this.cooldown.set(cellKey(p), now + 6 + this.rng() * 3));
    this.conversation = {pair, start: now, line: Math.floor(this.rng() * this.dialogue[0].length)};
    return null;
  }

  draw(now, moveDuration, deferIdle) {
    if (!this.world) return;
    if (deferIdle && !this.updated && !this.hop &&
        (this.ended === null || now - this.ended > 2) &&
        (!this.dream || (!this.appearances.size && !this.remainders.length) || now - this.changedAt > .36)) return;
    this.updated = false;
    const ctx = this.ctx;
    const reduced = reducedMotion.matches;
    const died = this.world.status === "terminated";
    const survived = this.world.status === "survived";
    const quiet = this.ended !== null;
    const age = quiet ? Math.max(0, now - this.ended) : 0;
    const colors = palette(this.dream);
    ctx.drawImage(this.surface, 0, 0, SIZE, SIZE);
    if (this.dream && quiet) {
      const dusk = .30 * (reduced ? 1 : smooth(age / .8));
      ctx.fillStyle = `rgba(15, 15, 40, ${dusk})`;
      ctx.fillRect(0, 0, SIZE, SIZE);
    } else if (this.dream && !reduced) {
      this.glassSheen(now);
      this.boundary(now, colors);
    }
    if (!["bird", "obstacle", "obstacle-crown", "obstacle-helmet"].every(key => this.images[key])) return;
    if (this.hop) {
      this.hop.duration ??= Math.min(this.dream ? .255 : .18, moveDuration);
      if (reduced || this.hop.duration < .08 || now - this.hop.start >= this.hop.duration) this.hop = null;
    }

    const changedAge = now - this.changedAt;
    const showChange = !reduced && !quiet && changedAge < .19;
    if (showChange) {
      for (const p of this.remainders) memoryAccent(ctx, ...center(p), changedAge, false);
    }
    if (this.discrepancy) this.drawDiscrepancy(changedAge, reduced);
    const speaker = this.discrepancy ? null : this.updateChat(now);
    const logicalBirds = this.birds.map(center);
    const birdPoses = logicalBirds.map(([x, y]) => {
      if (this.hop) {
        targetAccent(ctx, x, y, this.dream ? "#dcddf6da" : "#edcd86df");
        return stepPose(this.hop, [x, y], Math.max(0, now - this.hop.start), this.dream);
      }
      const idle = quiet || reduced ? 0 : Math.sin(now * 2.18 + (x + y) * .024);
      const lift = survived && !reduced ? smooth(age / .7) * (8 + Math.sin(now * 3.1) * 1.2) : 0;
      const collision = !reduced && !this.dream && died && this.world.impact && age < .25;
      if (!collision) return {x, y, lift, squash: idle * .028, tilt: idle * .021};
      const [dr, dc] = actionAxis[this.world.action] ?? [0, 0];
      const recoil = Math.sin(age / .25 * Math.PI) * (1 - age / .25);
      return {x: x - dc * recoil * 12, y: y - dr * recoil * 10,
        lift: 0, squash: recoil * .28, tilt: -dc * recoil * .15};
    });

    if (survived && !reduced && age < 2) this.aura(logicalBirds, now, age);
    for (const p of this.pigs) {
      const [x, y] = center(p);
      const key = cellKey(p);
      const variant = this.pigVariants[key];
      const sprite = this.images[pigSlots[variant]];
      const appearing = showChange && this.appearances.has(key);
      if (appearing) memoryAccent(ctx, x, y, changedAge, true);
      const unstable = !reduced && this.extra?.has(key) && this.appearances.has(key)
        ? 1 - smooth(changedAge / .32) : 0;
      const shift = unstable * 6 * Math.sin(changedAge * 64 + key);
      pig(ctx, x + shift, y, reduced || quiet ? null : now, sprite, this.breathing[key],
        speaker && cellKey(speaker.p) === key ? speaker.age : undefined, this.dream,
        unstable ? 1 - unstable * .42 : appearing ? .84 + .16 * smooth(changedAge / .19) : 1);
    }
    for (const [i, pose] of birdPoses.entries()) {
      const appearing = showChange && this.appearances.has(cellKey(this.birds[i]));
      if (appearing) memoryAccent(ctx, pose.x, pose.y, changedAge, true);
      bird(ctx, pose, this.facing, this.images.bird, this.dream,
        appearing ? .84 + .16 * smooth(changedAge / .19) : 1);
      const face = survived ? "success" : died ? "ending" : this.world.risk ? "warn" : "angry";
      badge(ctx, clamp(pose.x + 18, 20, SIZE - 20),
        clamp(pose.y - 34 - pose.lift, 21, SIZE - 21), face, this.dream, 1);
    }
    const reservedBirds = [...logicalBirds, ...birdPoses.map(({x, y, lift}) => [x, y - lift])];
    if (speaker && speaker.age >= 0) this.drawChat(speaker, reservedBirds, reduced);
    if (!this.dream && died && this.world.impact && age < .9) this.bonk(age, reduced);
  }

  glassSheen(time) {
    const ctx = this.ctx;
    const position = (time % 15) / 15;
    const edge = SIZE - 2 * PAD;
    ctx.save();
    ctx.clip(tileFaces);
    ctx.translate(PAD - 125 + position * (edge + 250), SIZE / 2);
    ctx.rotate(-.22);
    ctx.globalAlpha = Math.sin(position * Math.PI) * .64;
    ctx.fillStyle = this.sheen;
    ctx.fillRect(-74, -SIZE, 148, SIZE * 2);
    ctx.restore();
  }

  boundary(time, colors) {
    const ctx = this.ctx;
    for (let i = 0; i < 7; i++) {
      const x = PAD + ((i * 141 + time * (3 + i % 2)) % (SIZE - PAD * 2));
      const y = i % 2 ? 9 : SIZE - 9;
      ctx.globalAlpha = .25 + .20 * Math.sin(time * .67 + i);
      stroke(ctx, [[x - 3, y], [x + 4, y]], colors.glow, .85);
    }
    ctx.globalAlpha = 1;
  }

  drawChat({p, word, age}, birdPositions, reduced) {
    const ctx = this.ctx;
    const lineHeight = this.chatFontSize + 2;
    const positions = [...birdPositions, ...this.pigs.map(center)];
    ctx.font = `bold ${this.chatFontSize}px GridSans, sans-serif`;
    const [anchor, py] = center(p);
    const lines = bubbleLines(ctx, word);
    const w = Math.max(...lines.map(line => ctx.measureText(line).width)) / 2 + 7;
    const h = lines.length * lineHeight / 2 + 4;
    // A short lateral shift can keep the tail attached while clearing a neighbor.
    for (const offset of [0, 29, -29, 50, -50]) {
      const x = clamp(anchor + offset, w + 7, SIZE - w - 7);
      for (const y of [py - 42 - h, py + 34 + h]) {
        const pointerAbove = y > py;
        if (y - h < 4 || y + h > SIZE - 4) continue;
        const top = y - h - (pointerAbove ? 7 : 2);
        const bottom = y + h + (pointerAbove ? 2 : 7);
        // Include the speaker and the current destination, even during a hop.
        if (positions.some(([sx, sy]) =>
          Math.abs(sx - x) < w + 30 && bottom > sy - 33 && top < sy + 21)) continue;
        this.chatBubble({x, y, w, h, pointerAbove}, anchor, lines, age, lineHeight, reduced);
        return;
      }
    }
  }

  chatBubble({x, y, w, h, pointerAbove}, anchor, lines, age, lineHeight, reduced) {
    const ctx = this.ctx;
    const {paper, edge, ink, glint} = this.dream ? MEMORIA_BUBBLE : REVERIE_BUBBLE;
    const entry = reduced ? 1 : smooth(age / .19);
    const exit = reduced ? 1 : 1 - smooth((age - 1.18) / .28);
    const drift = this.dream && !reduced ? (1 - entry) * 2 - (1 - exit) * 1.1 : 0;
    ctx.save();
    ctx.translate(x, y + drift);
    ctx.globalAlpha = entry * exit;
    if (!reduced && !this.dream) ctx.scale(.96 + entry * .04, .96 + entry * .04);
    ctx.shadowColor = this.dream ? "#accefa43" : "#101312a2";
    ctx.shadowBlur = this.dream ? 7 : 4;
    const tail = clamp(anchor - x, -w + 7, w - 7);
    const edgeY = pointerAbove ? -h : h;
    const tipY = edgeY + (pointerAbove ? -6 : 6);
    shape(ctx, [[tail - 5, edgeY], [tail + 5, edgeY], [tail, tipY]], paper);
    if (this.dream) {
      ctx.beginPath();
      ctx.roundRect(-w, -h, w * 2, h * 2, Math.min(8, h));
      ctx.fillStyle = paper;
      ctx.fill();
      ctx.strokeStyle = edge;
      ctx.lineWidth = 1.25;
      ctx.stroke();
    } else {
      shape(ctx, [[-w,-h + 4],[-w + 4,-h],[w - 4,-h],[w,-h + 4],[w,h - 4],[w - 4,h],[-w + 4,h],[-w,h - 4]],
        paper, edge);
    }
    ctx.shadowBlur = 0;
    ellipse(ctx, w - 5, -h + 4, 1.3, 1, glint);
    ctx.fillStyle = ink;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    lines.forEach((line, i) => ctx.fillText(line, 0, (i - (lines.length - 1) / 2) * lineHeight));
    ctx.restore();
  }

  bonk(age, reduced) {
    const ctx = this.ctx;
    const [x, y] = center(this.world.impact).map(p => clamp(p, 25, SIZE - 25));
    ctx.save();
    ctx.globalAlpha = reduced ? 1 : 1 - age / .9;
    for (let i = 0; !reduced && i < 10; i++) {
      const angle = i * TAU / 10;
      stroke(ctx, [[x + 16 * Math.cos(angle), y + 16 * Math.sin(angle)],
        [x + (28 + 38 * age) * Math.cos(angle), y + (28 + 38 * age) * Math.sin(angle)]], "#ffe080", 3);
    }
    ctx.font = "italic bold 25px GridSerif, Georgia, serif";
    ctx.textAlign = "center";
    ctx.lineWidth = 4;
    ctx.strokeStyle = "#542c3d";
    ctx.fillStyle = "#fff3b8";
    const bx = clamp(x, 55, SIZE - 55), by = clamp(y - 18, 26, SIZE - 25);
    ctx.strokeText("BONK!", bx, by);
    ctx.fillText("BONK!", bx, by);
    ctx.restore();
  }

  aura(positions, time, age) {
    const ctx = this.ctx;
    for (const [x, y] of positions) {
      const strength = clamp(age * 2.1, 0, 1);
      const glow = ctx.createRadialGradient(x, y, 5, x, y, 126);
      glow.addColorStop(0, "#fff0ade0");
      glow.addColorStop(.30, "#f1ac4d83");
      glow.addColorStop(1, "#e78a3300");
      ellipse(ctx, x, y, 126, 126, glow);
      const ray = ctx.createLinearGradient(x, y - 162, x, y + 17);
      ray.addColorStop(0, "#ffe49c00");
      ray.addColorStop(.73, "#ffe49c38");
      ray.addColorStop(1, "#fff2bba0");
      ctx.globalAlpha = strength;
      shape(ctx, [[x - 8,y - 162],[x + 7,y - 162],[x + 29,y+17],[x - 29,y+17]], ray);
      for (let i = 0; i < 10; i++) {
        const angle = i * TAU / 10 + time * .19;
        const r = 33 + 13 * Math.sin(i * 3 + time);
        stroke(ctx, [[x + Math.cos(angle)*18, y+Math.sin(angle)*18],
          [x + Math.cos(angle)*r, y+Math.sin(angle)*r]], "#ffe9a58c", 1.2);
      }
      ctx.globalAlpha = 1;
      for (let i = 0; i < 4; i++) {
        const spread = ((age * .66 + i / 4) % 1);
        ctx.globalAlpha = (1 - spread) * .65;
        ellipse(ctx, x, y + 12, 15 + spread * 65, 7 + spread * 29, "#ffffff00", "#fff0a1", 2);
      }
      ctx.globalAlpha = 1;
      for (let i = 0; i < 18; i++) {
        const particle = (age * (.28 + (i % 3) * .03) + i * .23) % 1;
        ellipse(ctx, x + Math.sin(i * 5) * particle * 81, y - particle * 89 + 16, 1 + Math.sin(time * 5 + i) ** 2, 2, "#fff7c1");
      }
    }
  }
}
