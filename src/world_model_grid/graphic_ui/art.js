const SIZE = 560, PAD = 24, TILE = 64;
const TAU = 2 * Math.PI;
const center = ([r, c]) => [PAD + (c + .5) * TILE, PAD + (r + .5) * TILE];
const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
const cellKey = ([r, c]) => r * 8 + c;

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

function badge(ctx, x, y, size, face, alpha = 1) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ellipse(ctx, x, y + 2, size + 5, size + 4, "#243e3540");
  shape(ctx, [[x - 6, y + size], [x + 5, y + size], [x - 2, y + size + 8]], "#fff9e8");
  ellipse(ctx, x, y, size + 4, size + 4, "#fff9e8", "#735d45", 1);
  ctx.translate(x, y);
  ctx.scale(size / 12, size / 12);
  if (face === "skull") {
    ellipse(ctx, 0, -1, 9, 8, "#e0e5ed", "#404653", 1);
    ctx.fillStyle = "#e0e5ed";
    ctx.fillRect(-5, 3, 10, 5);
    ellipse(ctx, -3.5, -1, 2.5, 3, "#343b47");
    ellipse(ctx, 3.5, -1, 2.5, 3, "#343b47");
    stroke(ctx, [[-3, 5], [-3, 8]], "#4e5962", 1);
    stroke(ctx, [[2, 5], [2, 8]], "#4e5962", 1);
  } else {
    ellipse(ctx, 0, 0, 10.5, 10.5, face === "warn" ? "#bedffc" : "#ffd45f");
    if (face === "cool") {
      shape(ctx, [[-9,-4],[9,-4],[8,1],[2,2],[0,-1],[-2,2],[-8,1]], "#253140");
      stroke(ctx, [[-3,5],[0,7],[4,5]], "#463543", 1.4);
    } else {
      ellipse(ctx, -3.5, -1, 1.25, 1.7, "#392b36");
      ellipse(ctx, 3.5, -1, 1.25, 1.7, "#392b36");
      if (face === "warn") ellipse(ctx, 0, 5, 2.4, 2.8, "#392b36");
      else {
        stroke(ctx, [[-7,-5],[-2,-3]], "#703a24", 1.7);
        stroke(ctx, [[7,-5],[2,-3]], "#703a24", 1.7);
        stroke(ctx, [[-3,5],[0,4],[3,5]], "#703a24", 1.4);
      }
    }
  }
  ctx.restore();
}

function drawSprite(ctx, image, heightLimit, widthLimit = heightLimit) {
  if (!image) return false;
  const width = image.naturalWidth ?? image.width;
  const height = image.naturalHeight ?? image.height;
  if (!width || !height) return false;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  const scale = Math.min(heightLimit / height, widthLimit / width);
  const w = width * scale, h = height * scale;
  ctx.drawImage(image, -w / 2, 19 - h, w, h);
  return true;
}

function bird(ctx, x, y, t, direction, image, rise, squash) {
  const bounce = Math.sin(t * 4.4) * 1.3;
  ellipse(ctx, x, y + 19, 20 - rise * .13, 5, "#1c3b3448");
  ctx.save();
  ctx.translate(x, y + bounce - rise);
  ctx.scale(direction * (1 + squash), 1 - squash);
  drawSprite(ctx, image, 52, 58);
  ctx.restore();
}

function pig(ctx, x, y, t, image, talking) {
  const bob = Math.sin(t * 3.3) * 1.25;
  ellipse(ctx, x, y + 19, 20, 4, "#163a3545");
  ctx.save();
  ctx.translate(x, y + bob);
  ctx.rotate(Math.sin(t * 2.2) * .035 + (talking ? .08 * Math.sin(t * 10) : 0));
  drawSprite(ctx, image, 52, 58);
  ctx.restore();
}

const REALITY = {
  light: "#456459", middle: "#273d37", dark: "#151f23",
  metal: "#9d8c62", seam: "#518b79", glow: "#88caba",
  strata: "#93aaa533", deep: "#0c1419", dust: "#c6b07d",
};
const DREAM = {
  light: "#504667", middle: "#322d47", dark: "#1b2134",
  metal: "#9a96b6", seam: "#745e9f", glow: "#bcade9",
  strata: "#b4acc638", deep: "#111122", dust: "#a591df",
};
const palette = dream => dream ? DREAM : REALITY;
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");

function terrain(seed) {
  const rng = random(seed);
  return Array.from({length: 64}, () => ({
    tone: rng(), textureSeed: Math.floor(rng() * 2 ** 31), vein: rng(), reveal: rng(),
    marks: Array.from({length: Math.floor(rng() * 3)}, () => ({
      x: 10 + rng() * 43, y: 10 + rng() * 43,
      kind: Math.floor(rng() * 5), phase: rng() * TAU,
    })),
  }));
}

function material(ctx, x, y, tile, colors) {
  const grain = random(tile.textureSeed);
  const face = ctx.createLinearGradient(x, y, x + TILE, y + TILE);
  face.addColorStop(0, colors.light);
  face.addColorStop(.52, colors.middle);
  face.addColorStop(1, colors.dark);
  ctx.beginPath();
  ctx.roundRect(x + 1.2, y + 1.2, TILE - 3.5, TILE - 4.5, 4);
  ctx.fillStyle = face;
  ctx.fill();
  ctx.save();
  ctx.clip();
  ctx.fillStyle = `rgba(3,5,13,${tile.tone * .30})`;
  ctx.fillRect(x, y, TILE, TILE);
  for (let i = 0; i < 32; i++) {
    const px = x + grain() * TILE, py = y + grain() * TILE;
    const size = .4 + grain() * 2.7;
    ctx.fillStyle = i % 2 ? colors.strata : "#060a1555";
    ctx.fillRect(px, py, size * 1.7, size * .45);
  }
  for (let i = 0; i < 5; i++) {
    const px = x + grain() * TILE, py = y + grain() * TILE;
    const length = 5 + grain() * 17;
    stroke(ctx, [[px, py], [px + length * .55, py + 3], [px + length, py + 2]],
      i % 2 ? colors.strata : "#080b1880", .65);
  }
  if (tile.vein > .65) {
    const dy = (tile.vein - .65) * 94;
    const points = [[x + 2, y + 20 + dy], [x + 12, y + 18 + dy],
      [x + 19, y + 23 + dy], [x + 25, y + 19 + dy], [x + 34, y + 23 + dy]];
    stroke(ctx, points, "#030610b0", 2.2);
    stroke(ctx, points.slice(1, 4), colors.seam + "a0", .8);
    stroke(ctx, [[x + 19,y + 23 + dy],[x + 20,y + 29 + dy],[x + 24,y + 32 + dy]], "#060914b0", .8);
  }
  ctx.restore();
  stroke(ctx, [[x + 6, y + 2.4], [x + TILE - 8, y + 2.4]], colors.strata, 1);
  stroke(ctx, [[x + 3, y + 6], [x + 3, y + TILE - 11]], colors.strata, .9);
  stroke(ctx, [[x + 7, y + TILE - 3], [x + TILE - 7, y + TILE - 3]], "#030712", 1.2);
}

function boardSurface(tiles, dream, scale) {
  const layer = document.createElement("canvas");
  layer.width = layer.height = Math.round(SIZE * scale);
  const ctx = layer.getContext("2d");
  ctx.scale(scale, scale);
  const colors = palette(dream);
  const voidFill = ctx.createRadialGradient(SIZE / 2, SIZE / 2, 120, SIZE / 2, SIZE / 2, 390);
  voidFill.addColorStop(0, colors.deep);
  voidFill.addColorStop(1, "#070915");
  ctx.fillStyle = voidFill;
  ctx.fillRect(0, 0, SIZE, SIZE);
  const edge = SIZE - PAD;

  // The dark faces below the surface follow the same light direction as the tiles.
  shape(ctx, [[PAD - 6,edge],[edge + 6,edge],[edge - 4,edge + 13],
    [PAD + 20,edge + 17],[PAD + 1,edge + 10]], "#080b15", colors.deep);
  shape(ctx, [[PAD + 3,edge],[PAD + 97,edge],[PAD + 78,edge + 12],
    [PAD + 20,edge + 16]], colors.middle);
  shape(ctx, [[edge - 207,edge],[edge - 57,edge],[edge - 85,edge + 13],
    [edge - 185,edge + 15]], colors.dark);
  stroke(ctx, [[PAD + 8,edge + 9],[PAD + 69,edge + 12],[PAD + 88,edge + 7]], colors.metal + "74", .8);

  ctx.shadowColor = colors.seam;
  ctx.shadowBlur = 13;
  ctx.fillStyle = colors.deep;
  ctx.beginPath();
  ctx.roundRect(PAD - 7, PAD - 7, 8 * TILE + 14, 8 * TILE + 14, 10);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = colors.seam + "b0";
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.beginPath();
  ctx.roundRect(PAD - 4, PAD - 4, 8 * TILE + 8, 8 * TILE + 8, 8);
  ctx.strokeStyle = colors.metal + "78";
  ctx.stroke();
  tiles.forEach((tile, i) => material(ctx, PAD + i % 8 * TILE, PAD + Math.floor(i / 8) * TILE, tile, colors));

  for (const [x, y, sx, sy] of [[PAD, PAD, 1, 1], [edge, PAD, -1, 1],
    [PAD,edge,1,-1],[edge,edge,-1,-1]]) {
    stroke(ctx, [[x - 9*sx, y + 26*sy],[x - 9*sx, y - 2*sy],
      [x - 2*sx,y - 9*sy],[x + 26*sx,y - 9*sy]], colors.metal + "a8", 1.2);
    shape(ctx, [[x-11*sx,y-6*sy],[x-6*sx,y-11*sy],[x-3*sx,y-6*sy],[x-6*sx,y-3*sy]],
      colors.metal + "da");
  }
  return layer;
}

function decorations(ctx, tiles, time, colors) {
  tiles.forEach((tile, i) => {
    const x = PAD + (i % 8) * TILE, y = PAD + Math.floor(i / 8) * TILE;
    for (const m of tile.marks) {
      const px = x + m.x, py = y + m.y;
      const glint = Math.sin(time * 1.1 + m.phase);
      ctx.save();
      ctx.globalAlpha = .63 + glint * .13;
      if (m.kind < 2) {
        ellipse(ctx, px, py + 4, 5, 1.5, "#050810");
        stroke(ctx, [[px,py+5],[px-1,py],[px-4+glint,py-5]], colors.seam, 1.2);
        shape(ctx, [[px,py+2],[px+6,py-4],[px+3,py+3]], colors.glow + "a5");
        ellipse(ctx, px - 4 + glint, py - 5, 1.6, 1.2, colors.glow);
      } else if (m.kind === 2) {
        shape(ctx, [[px,py-6],[px+4,py-2],[px+1,py+4],[px-3,py+1]], colors.seam);
        shape(ctx, [[px,py-6],[px+1,py+4],[px-3,py+1]], colors.glow + "bc");
        ellipse(ctx, px, py - 5, .9, .9, "#e8e4f5");
      } else {
        ellipse(ctx, px, py, 1.25, .8, colors.dust);
        ellipse(ctx, px + 4, py - 3, .55, .55, colors.glow);
      }
      ctx.restore();
    }
  });
}

function noiseField(randomValue, cells) {
  const stride = cells + 1;
  const field = Float32Array.from({length: stride ** 2}, randomValue);
  return (u, v) => {
    const x = u * cells, y = v * cells;
    const i = Math.floor(x), j = Math.floor(y);
    const fx = (x-i) ** 2 * (3-2*(x-i)), fy = (y-j) ** 2 * (3-2*(y-j));
    const k = j * stride + i;
    const a = field[k] * (1-fx) + field[k+1] * fx;
    const b = field[k+stride] * (1-fx) + field[k+stride+1] * fx;
    return a * (1-fy) + b * fy;
  };
}

function cosmosTexture() {
  const canvas = document.createElement("canvas");
  const width = 580, height = 410;
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  const map = ctx.createImageData(width,height);
  const rng = random(702071);
  const fields = [5, 12, 23, 54, 105].map(size => noiseField(rng, size));
  for (let y=0; y<height; y++) {
    for (let x=0; x<width; x++) {
      const u=x/width,v=y/height;
      const n=fields[0](u,v)*.47+fields[1](u,v)*.25+fields[2](u,v)*.14+fields[3](u,v)*.09+fields[4](u,v)*.05;
      const curl = (fields[1](u,v) - .5) * .22;
      const violetBand = v - (.72 - u*.53 + .11*Math.cos(u*5)) + curl;
      const tealBand = v - (.26 + u*.49) + curl;
      const violet = Math.exp(-8 * violetBand ** 2) * Math.max(0, n-.27) ** 1.34 * (1.4+u);
      const teal = Math.exp(-14 * tealBand ** 2) * Math.max(0,n-.30) ** 1.5 * (1.4-u);
      const dust = Math.exp(-55 * (violetBand-.11) ** 2) * Math.max(0,n-.41) ** 1.8;
      const shadow = Math.min(1, Math.hypot((u-.50)*1.2, (v-.48)*.94) * .62);
      const j=(y*width+x)*4;
      const texture=rng()*1.9;
      map.data[j] = (5 + 115*violet + 38*teal + 107*dust)*(1-shadow)+texture;
      map.data[j+1] = (6 + 64*violet + 101*teal + 66*dust)*(1-shadow)+texture;
      map.data[j+2] = (16 + 151*violet + 137*teal + 76*dust)*(1-shadow)+texture;
      map.data[j+3] = 255;
    }
  }
  ctx.putImageData(map,0,0);
  return canvas;
}

export function paintCosmos(canvas) {
  const texture = cosmosTexture();
  const sky = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  const rng = random(9472);
  const stars = Array.from({length: 475}, () => ({
    x:rng(), y:rng(), radius:.24 + rng() ** 3 * 1.6, phase:rng()*TAU, color:rng() < .25,
  }));
  let width, height, ratio, last = -Infinity;

  function resize() {
    width = innerWidth;
    height = innerHeight;
    ratio = Math.min(devicePixelRatio, 2);
    sky.width = canvas.width = Math.round(width * ratio);
    sky.height = canvas.height = Math.round(height * ratio);
    const paint = sky.getContext("2d");
    paint.scale(ratio, ratio);
    paint.drawImage(texture, 0, 0, width, height);
    for (const star of stars) {
      const x = star.x*width, y=star.y*height;
      const alpha = .18 + star.radius * .21;
      ellipse(paint, x, y, star.radius, star.radius, star.color
        ? `rgba(246,217,175,${alpha})` : `rgba(193,212,248,${alpha})`);
      if (star.radius > 1.55) {
        stroke(paint, [[x - 3.4,y],[x + 3.4,y]], "#dfcff58c", .55);
        stroke(paint, [[x,y - 4.0],[x,y + 4.0]], "#dfcff58c", .55);
      }
    }
    if (width > 760) {
      const x = width * .903, y = height * .137, radius = Math.min(width * .040, 61);
      const penumbra = paint.createRadialGradient(x-radius*.47,y-radius*.39, radius*.08, x, y, radius);
      penumbra.addColorStop(0,"#7f7491");
      penumbra.addColorStop(.53,"#453453");
      penumbra.addColorStop(1,"#111023");
      ellipse(paint, x, y, radius, radius, penumbra, "#aa90bc3b", 1);
      paint.save();
      paint.translate(x,y);
      paint.rotate(-.28);
      paint.beginPath();
      paint.ellipse(0,0, radius*1.75,radius*.39,0, .06, Math.PI-.06);
      paint.strokeStyle="#ac94bb69";
      paint.lineWidth=1.3;
      paint.stroke();
      paint.restore();
      const moon = paint.createRadialGradient(width*.092, height*.23, 1, width*.095, height*.236, 30);
      moon.addColorStop(0,"#b29965");
      moon.addColorStop(.62,"#5b584e");
      moon.addColorStop(1,"#232e35");
      ellipse(paint, width*.096, height*.234, 24, 24, moon, "#c8bc8750", .8);
    }
    frame(performance.now(), true);
  }

  function frame(now, force = false) {
    if (!force && now - last < 42) {
      requestAnimationFrame(frame);
      return;
    }
    last = now;
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.drawImage(sky, 0, 0, width, height);
    const t = reducedMotion.matches ? 0 : now / 1000;
    for (let i=0; i<6; i++) {
      const swell = Math.sin(t*.16 + i*.62);
      ctx.beginPath();
      ctx.moveTo(-40, height*(.72+i*.029));
      ctx.bezierCurveTo(width*.26, height*(.59+i*.022+swell*.016),
        width*.62, height*(.85+i*.021+swell*.012), width+40, height*(.29+i*.039));
      ctx.strokeStyle = i<3 ? "#827aab25" : "#af9a6d2a";
      ctx.lineWidth = i%2 ? .7 : 1.1;
      ctx.stroke();
    }
    for (let i=0; i<30; i++) {
      const x=width*((i*.173+t*.0017)%1),y=height*((i*.122+t*.0023)%1);
      const alpha=.17+.13*Math.sin(t*.8+i);
      ellipse(ctx,x,y,i%5 ? .8 : 1.4,.9, `rgba(223,199,238,${alpha})`);
    }
    if (!force && !reducedMotion.matches) requestAnimationFrame(frame);
  }

  resize();
  addEventListener("resize", resize);
  reducedMotion.addEventListener("change", () => {
    if (reducedMotion.matches) frame(performance.now(), true);
    else requestAnimationFrame(frame);
  });
  if (!reducedMotion.matches) requestAnimationFrame(frame);
}

function overlay(ctx, label, subtitle, color, progress) {
  ctx.save();
  ctx.globalAlpha = clamp(progress, 0, 1);
  ctx.fillStyle = "#10121de8";
  ctx.beginPath();
  ctx.roundRect(86, 235, 388, 85, 8);
  ctx.fill();
  ctx.strokeStyle = color + "65";
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.textAlign = "center";
  ctx.fillStyle = color;
  ctx.font = "bold 25px GridSans, sans-serif";
  ctx.fillText(label, SIZE / 2, 269);
  ctx.fillStyle = "#fff8e8";
  ctx.font = "14px GridSans, sans-serif";
  ctx.fillText(subtitle, SIZE / 2, 294);
  ctx.restore();
}

const CHAT = ["!#$@#@", "?!@%#", "#@!?!", "@#…?!", "&$#?!"];

export class Scene {
  constructor(canvas, dream, images) {
    this.canvas = canvas;
    this.scale = Math.min(devicePixelRatio, 2);
    canvas.width = canvas.height = Math.round(SIZE * this.scale);
    this.ctx = canvas.getContext("2d");
    this.ctx.scale(this.scale, this.scale);
    this.dream = dream;
    this.images = images;
  }

  update(world, seed, now, reset) {
    if (reset || !this.world) {
      this.tiles = terrain(seed);
      this.formed = now;
      const choosePig = random(seed ^ 0x53a904cf);
      this.pigVariants = this.tiles.map(() => Math.floor(choosePig() * 3));
      this.surface = boardSurface(this.tiles, this.dream, this.scale);
      this.rng = random(seed ^ (this.dream ? 0x1bb : 0x6af));
      this.chats = [];
      this.cooldown = new Map();
      this.nextChat = now + 1.1;
      this.ended = null;
      this.oldBird = [];
      this.moved = now;
    } else if (world.step > this.world.step) {
      this.oldBird = this.birds;
      this.moved = now;
    }
    this.pigs = cells(world.grid, 1);
    this.birds = cells(world.grid, 2);
    if (this.ended === null && world.status !== "running") this.ended = now;
    this.world = world;
  }

  updateChats(now) {
    if (this.world.status !== "running") {
      this.chats = [];
      return;
    }
    const present = new Set(this.pigs.map(cellKey));
    this.chats = this.chats.filter(chat =>
      now - chat.start < 3.2 && chat.cells.every(p => present.has(cellKey(p))),
    );
    if (now < this.nextChat || this.chats.length >= 2) return;
    this.nextChat = now + .8 + this.rng() * 2;
    const taken = new Set(this.chats.flatMap(chat => chat.cells.map(cellKey)));
    const free = this.pigs.filter(p => !taken.has(cellKey(p)) && (this.cooldown.get(cellKey(p)) ?? 0) < now);
    const pairs = free.flatMap(([r, c], i) => free.slice(i + 1)
      .filter(([rr, cc]) => Math.abs(r - rr) <= 1 && Math.abs(c - cc) <= 1)
      .map(p => [[r, c], p]));
    if (!pairs.length) return;
    const pair = pairs[Math.floor(this.rng() * pairs.length)];
    pair.forEach(p => this.cooldown.set(cellKey(p), now + 5 + this.rng() * 3));
    this.chats.push({cells: pair, start: now, line: Math.floor(this.rng() * CHAT.length)});
  }

  draw(now, moveDuration) {
    if (!this.world) return;
    const ctx = this.ctx;
    const died = this.world.status === "terminated";
    const survived = this.world.status === "survived";
    const age = this.ended === null ? 0 : now - this.ended;
    const poseTime = died ? now - Math.min(age, .5) * .72 : now;
    const shake = died ? Math.max(0, .54 - age) * 14 : 0;
    const gray = died ? clamp((age - .16) / .55, 0, 1) : 0;
    this.canvas.style.filter = gray ? `grayscale(${gray})` : "";
    ctx.clearRect(0, 0, SIZE, SIZE);
    ctx.save();
    ctx.translate(shake * Math.sin(now * 85), shake * Math.cos(now * 97) * .65);
    ctx.fillStyle = palette(this.dream).deep;
    ctx.fillRect(-14, -14, SIZE + 28, SIZE + 28);
    ctx.drawImage(this.surface, 0, 0, SIZE, SIZE);
    const colors = palette(this.dream);
    decorations(ctx, this.tiles, poseTime, colors);
    this.formation(now, colors);
    this.boundary(poseTime, colors);
    if (!["bird", "obstacle", "obstacle-crown", "obstacle-helmet"].every(key => this.images[key])) {
      ctx.restore();
      return;
    }
    if (this.dream) {
      for (let i = 0; i < 9; i++) {
        const x = PAD + ((i * 73 + now * (4 + i % 4)) % (8 * TILE));
        const y = PAD + ((i * 111) % (8 * TILE)) + 4 * Math.sin(now + i);
        ellipse(ctx, x, y, 1.6, 1.6, `rgba(245,236,255,${.29 + .15 * Math.sin(now * 2 + i)})`);
      }
    }
    this.updateChats(now);
    const speakers = this.chats.map(chat => ({
      p: chat.cells[Math.floor((now - chat.start) / 1.05) % 2],
      word: CHAT[(chat.line + Math.floor((now - chat.start) / 1.05)) % CHAT.length],
      age: (now - chat.start) % 1.05,
    }));
    for (const p of this.pigs) {
      const [x, y] = center(p);
      const variant = this.pigVariants[cellKey(p)];
      const sprite = this.images[["obstacle", "obstacle-crown", "obstacle-helmet"][variant]];
      pig(ctx, x, y, poseTime + cellKey(p) * .31, sprite, speakers.some(s => cellKey(s.p) === cellKey(p)));
    }

    const birdPositions = this.birds.map(p => {
      const [x, y] = center(p);
      const old = this.oldBird[0];
      if (this.birds.length !== 1 || this.oldBird.length !== 1 ||
          Math.abs(p[0] - old[0]) + Math.abs(p[1] - old[1]) !== 1) return [x, y];
      const [ox, oy] = center(old);
      const progress = clamp((now - this.moved) / moveDuration, 0, 1);
      const ease = 1 - (1 - progress) ** 3;
      return [ox + (x - ox) * ease, oy + (y - oy) * ease];
    });

    if (survived && birdPositions.length) this.aura(birdPositions, now, age);
    for (const [x, y] of birdPositions) {
      const rise = survived ? clamp(age, 0, 1) * (11 + 2 * Math.sin(now * 4)) : 0;
      bird(ctx, x, y, poseTime, this.world.action === 2 ? -1 : 1, this.images.bird, rise, shake * .017);
      const face = survived ? "cool" : died ? "skull" : this.world.risk ? "warn" : "angry";
      const lift = died ? 9 * clamp(age * 1.6, 0, 1) : 0;
      badge(ctx, clamp(x + 18, 20, SIZE - 20), clamp(y - 34 - rise - lift, 21, SIZE - 21), 12, face, died || survived ? clamp(age * 2, .2, 1) : 1);
    }

    const boxes = [];
    for (const {p, word, age: bubbleAge} of speakers) {
      const [x, y] = center(p);
      const pos = [clamp(x, 34, SIZE - 34), clamp(y - 26, 15, SIZE - 17)];
      if (birdPositions.some(([bx, by]) => Math.abs(bx - pos[0]) < 55 && Math.abs(by - pos[1]) < 56) ||
          boxes.some(([bx, by]) => Math.abs(bx - pos[0]) < 68 && Math.abs(by - pos[1]) < 24)) continue;
      boxes.push(pos);
      this.chatBubble(pos, word, bubbleAge);
    }
    if (died && this.world.impact && age < .9) this.bonk(age);
    if (died && age > .44) {
      overlay(ctx, "THÂN TỬ ĐẠO TIÊU", this.dream ? "Termination dự đoán" : "Episode đã kết thúc", "#fff3db", (age - .44) * 3);
    }
    if (survived && age > .42) {
      overlay(ctx, "ĐỘ KIẾP THÀNH CÔNG", this.dream ? "Sống sót dự đoán · 100 bước" : "Sống sót · 100 bước", "#ffe68e", (age - .42) * 3);
    }
    ctx.restore();
  }

  formation(now, colors) {
    const elapsed = now - this.formed;
    if (elapsed > .9 || reducedMotion.matches) return;
    const ctx = this.ctx;
    for (let i = 0; i < this.tiles.length; i++) {
      const r = Math.floor(i / 8), c = i % 8;
      const delay = Math.hypot(r - 3.5, c - 3.5) * .075 + this.tiles[i].reveal * .13;
      const formed = clamp((elapsed - delay) / .28, 0, 1);
      const x = PAD + c*TILE, y = PAD + r*TILE;
      ctx.fillStyle = `rgba(7,9,19,${.96 * (1 - formed)})`;
      ctx.fillRect(x, y, TILE, TILE);
      if (formed > 0 && formed < 1) {
        ctx.globalAlpha = Math.sin(formed * Math.PI) * .7;
        ctx.strokeStyle = colors.glow;
        ctx.strokeRect(x+2,y+2,TILE-5,TILE-6);
        ctx.globalAlpha = 1;
      }
    }
  }

  boundary(time, colors) {
    const ctx = this.ctx;
    for (let i = 0; i < 14; i++) {
      const edge = i % 4;
      const along = PAD + ((i * 161 + time * (6 + i % 3)) % (SIZE - PAD * 2));
      const drift = 3 * Math.sin(time * 1.15 + i);
      const x = edge % 2 ? (edge === 1 ? 10 : SIZE - 10) + drift : along;
      const y = edge % 2 ? along : (edge === 0 ? 10 : SIZE - 10) + drift;
      ctx.globalAlpha = .25 + .22 * Math.sin(time * 1.7 + i);
      ellipse(ctx, x, y, i % 3 ? 1 : 1.7, 1, colors.glow);
    }
    ctx.globalAlpha = 1;
  }

  chatBubble([x, y], word, age) {
    const ctx = this.ctx;
    ctx.save();
    ctx.translate(x, y);
    const scale = 1 - .25 * Math.exp(-age * 13) * Math.cos(age * 27);
    ctx.scale(scale, scale);
    ctx.globalAlpha = clamp((1.05 - age) * 8, 0, 1);
    shape(ctx, [[-5,8],[6,8],[0,15]], "#fffaf0");
    ctx.fillStyle = "#fffaf0";
    ctx.beginPath();
    ctx.roundRect(-27, -9, 54, 19, 7);
    ctx.fill();
    ctx.fillStyle = "#435545";
    ctx.font = "bold 10px GridSans, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(word, 0, 4);
    ctx.restore();
  }

  bonk(age) {
    const ctx = this.ctx;
    const [x, y] = center(this.world.impact).map(p => clamp(p, 25, SIZE - 25));
    ctx.save();
    ctx.globalAlpha = 1 - age / .9;
    for (let i = 0; i < 10; i++) {
      const angle = i * TAU / 10;
      stroke(ctx, [[x + 16 * Math.cos(angle), y + 16 * Math.sin(angle)],
        [x + (28 + 38 * age) * Math.cos(angle), y + (28 + 38 * age) * Math.sin(angle)]], "#ffe080", 3);
    }
    ctx.font = "bold 25px GridSans, sans-serif";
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
