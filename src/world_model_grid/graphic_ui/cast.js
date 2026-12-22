import { easeInOut, easeOut, fit, hash, glow, gradient, oval, polygon, project, spark, table } from "./geometry.js";
import { Marks } from "./discrepancy.js";
import { Theatre } from "./theatre.js";
import { chime } from "./audio.js";

const clamp = (x) => Math.max(0, Math.min(1, x));
const impactStar = Array.from({ length: 24 }, (_, i) => {
  const a = (i * Math.PI) / 12,
    r = i % 2 ? 1 : 1.46;
  return [Math.cos(a) * r * 45, Math.sin(a) * r * 22];
});
const actions = ["↑ Up", "↓ Down", "← Left", "→ Right"];
const whispers = [
  [
    ["Room for two?", "Billed for three."],
    ["Check out?", "Still a square."],
    ["Late again?", "By one tile."],
  ],
  [
    ["Who hired gravity?", "The understudy."],
    ["Is that my echo?", "I was here first."],
    ["Where is tomorrow?", "On the ceiling."],
  ],
];

export function signed(value) {
  const n = Number(value.toFixed(2));
  return (n > 0 ? "+" : "") + n;
}

export function variant(seed, key) {
  return 1 + (hash(seed ^ Math.imul(key + 1, 0x9e3779b1)) % 3);
}

export function pairs(keys) {
  const found = [],
    used = new Set();
  for (const a of keys) {
    if (used.has(a)) continue;
    const b = keys.find(
      (k) =>
        k !== a &&
        !used.has(k) &&
        Math.abs((k % 8) - (a % 8)) <= 1 &&
        Math.abs((k >> 3) - (a >> 3)) <= 1,
    );
    if (b === undefined) continue;
    found.push([a, b]);
    used.add(a);
    used.add(b);
    if (found.length === 2) break;
  }
  return found;
}

function puppet(sprite, size, dream, red) {
  // Each projected puppet is immutable. All moving pieces and all six
  // fragments can sample the same bitmap without rechecking a live canvas.
  const node = typeof OffscreenCanvas !== "undefined" && OffscreenCanvas.prototype.transferToImageBitmap
    ? new OffscreenCanvas(1, 1) : document.createElement("canvas");
  const side = size * 1.16;
  const c = fit(node, side, side),
    mid = side / 2;
  const scale = ((red ? 0.99 : 0.88) * size) / Math.max(sprite.width, sprite.height);
  const w = sprite.width * scale,
    h = sprite.height * scale;
  c.imageSmoothingQuality = "high";
  if (dream) {
    c.shadowColor = "#bbf5ff";
    c.shadowBlur = size * 0.1;
  } else {
    c.shadowColor = "#000b";
    c.shadowOffsetY = 2;
    c.shadowBlur = 3;
  }
  c.drawImage(sprite, mid - w / 2, side - h, w, h);
  return node.transferToImageBitmap?.() ?? node;
}

function paintContact(c, at, sprite, dream, red) {
  const { x, foot: y, size } = at;
  c.save();
  c.translate(x, y);
  c.scale(size, size);
  oval(c, 0, 0, 0.44, 0.115, dream ? "#110d4380" : "#0509099c");
  oval(c, 0, 0, 0.32, 0.077, "#09041f96");
  if (red) oval(c, 0, 0, 0.48, 0.14, null, "#ffe99c", 0.028);
  if (dream) {
    c.globalAlpha = 0.21;
    c.scale(1, -1);
    c.drawImage(sprite, -0.31, -0.17, 0.62, 0.16);
  }
  c.restore();
}

function drawContact(c, { at: { x, foot, size }, contact }) {
  c.drawImage(contact, x - size * .5, foot - size * .2, size, size * .4);
}

const breaths = [[0, -.027, 0], [.25, .03, 0], [.5, -.027, 0], [.75, .03, 0], [.82, .012, 1], [1, -.027, 0]];

function breathe(piece, now) {
  const { key, slot, born } = piece;
  const cycle = 4500 - slot * 440 + (key % 5) * 100;
  const phase = ((Math.max(0, now - born) + (key % 13) * 410) % cycle) / cycle;
  let i = 1;
  while (phase > breaths[i][0]) i++;
  const a = breaths[i - 1], b = breaths[i];
  const mix = easeInOut((phase - a[0]) / (b[0] - a[0]));
  piece.tilt = (a[2] + (b[2] - a[2]) * mix) * (slot === 2 ? -1 : 1) * Math.PI / 60;
  return a[1] + (b[1] - a[1]) * mix;
}

const glitch = [[.25, .15, -.19, -14, 1], [.9, -.09, .03, 0, .86], [.56, .06, 0, 7, 1], [1, 0, 0, 0, 1]];
function destabilize(c, side, age) {
  const phase = easeOut(age / 270) * 3;
  const i = Math.min(2, Math.floor(phase)), a = glitch[i], b = glitch[i + 1];
  const mix = k => a[k] + (b[k] - a[k]) * (phase - i);
  c.globalAlpha = mix(0);
  c.transform(1, 0, Math.tan(mix(3) * Math.PI / 180), mix(4), side * mix(1), side * mix(2));
}

function ending(dream, s) {
  if (s.status === "cutoff") return "Cutoff · No more Reality actions";
  if (s.status === "survived") return dream ? "Predicted survival" : "Actual survival";
  if (s.status === "terminated")
    return dream ? "Predicted termination" : s.pig_hit ? "Collision · Pig" : "Collision · Boundary";
  return "";
}

export class Realm {
  constructor(id, sprites, panorama) {
    this.root = document.getElementById(id);
    this.dream = id === "dream";
    this.root.append(document.querySelector("#realm").content.cloneNode(true));
    const find = (q) => this.root.querySelector(q);
    this.stage = find(".stage");
    this.pieces = find(".pieces");
    if (this.dream) this.marks = new Marks(this.pieces);
    this.shimmer = document.createElement("div");
    this.shimmer.className = "shimmer";
    this.stage.prepend(this.shimmer);
    this.caption = find(".caption");
    this.status = find(".status");
    this.track = find(".track div");
    this.metrics = this.root.querySelectorAll("dd");
    this.back = find(".table");
    this.front = find(".flourish");
    this.front.hidden = true;
    this.show = new Theatre(this.dream, panorama);
    this.panorama = panorama;
    this.sprites = sprites;
    this.entities = new Map();
    find("small").textContent = this.dream ? "Dream" : "Reality";
    find("h2").textContent = this.dream ? "Golden Hour" : "The Reverie";
  }

  resize(overhead) {
    const { clientWidth: w, clientHeight: h } = this.stage;
    this.w = w;
    this.h = h;
    this.projection = project(w, h, this.dream, overhead);
    this.cells = Array.from({length: 64}, (_, key) => this.projection.cell(key));
    this.marks?.resize(this.projection);
    // Request the browser's low-latency presentation path. Engines that
    // ignore the hint still receive all three surfaces on every live frame.
    this.actors = fit(this.back, w, h, { desynchronized: true });
    this.frontContext = null;
    if (this.dream) {
      // Only opacity varies across the 1.3 s finale. Bake the gradient in
      // backing pixels once, including the fractional edges.
      this.shade ??= document.createElement("canvas");
      const scale = this.actors.getTransform().a;
      const height = h * .72 * scale;
      this.shade.width = this.back.width;
      this.shade.height = Math.ceil(height);
      const shade = this.shade.getContext("2d");
      shade.fillStyle = gradient(shade, 0, 0, 0, height, "#17152fd9", "#1c134300");
      shade.fillRect(0, 0, w * scale, height);
    }
    this.show.resize(this.actors, w, h, overhead);
    this.settled = false;
    this.floor = document.createElement("canvas");
    this.floorContext = fit(this.floor, w, h);
    // The area above the back rail is transparent. Include the reflected
    // glints, gems and overhead coordinates, rounding out to device pixels.
    const { bottom, depth, width } = this.projection;
    const margin = Math.max(22, width * .12);
    this.floorTop = Math.max(0, Math.floor((bottom - depth - margin) *
      this.floorContext.getTransform().a));
    this.board = document.createElement("canvas");
    table(fit(this.board, w, h), this.projection, this.dream, this.panorama);
    this.pieces.replaceChildren();
    this.talk = [];
    this.entities.clear();
    // Resizing discards every old piece and cancels all active dissolves.
    if (this.art) for (const { node } of this.art.values()) node.close?.();
    this.art = new Map();
    this.rebuild();
    if (this.dream) this.mark(this.diff, false);
  }

  mark(diff, animate) {
    const prev = this.diff;
    this.diff = diff;
    if (!animate || !diff) {
      for (const piece of this.entities.values()) piece.glitch = null;
      this.marks.cancel();
    }
    if (this.marks.changed(diff, this.seed)) this.floorDirty = true;
    if (animate && diff && prev) {
      for (const [key, node] of this.departed) this.marks.dissolve(node, key, this.since);
      for (const [row, col] of diff.extra) {
        if (prev.extra.some(([r, c]) => r === row && c === col)) continue;
        const piece = this.entities.get(row * 8 + col);
        if (piece) piece.glitch = this.since;
      }
    }
    this.departed = [];
    if (this.actors && (this.settled || (!animate && this.quiet)))
      this.paint(this.lastTime, this.quiet);
    if (diff) {
      this.talk?.forEach(node => node.remove());
      this.talk = [];
      this.utterance = "";
    }
  }

  rebuild(cells = this.state?.grid.flat(), refreshFloor = true) {
    if (!this.state || !this.projection) return;
    // Cache once per sprite and projected row. All eight columns in a row
    // have the same scale, including reflections and the baked shadow.
    const slots = cells.map((kind, key) =>
      kind === 2 ? 0 : kind === 1 ? variant(this.seed, key) : null,
    );
    for (const [key, entity] of this.entities) {
      if (slots[key] !== entity.slot) {
        if (this.diff && this.departed && (!entity.red || this.from === null))
          this.departed.push([key, entity.node]);
        this.entities.delete(key);
      }
    }
    slots.forEach((slot, key) => {
      if (slot === null || this.entities.has(key)) return;
      const red = slot === 0;
      const at = this.cells[key];
      const id = (key >> 3) * 4 + slot;
      if (!this.art.has(id)) {
        const sprite = this.sprites[slot];
        const contact = document.createElement("canvas");
        paintContact(
          fit(contact, at.size, at.size * .4),
          { x: at.size * .5, foot: at.size * .2, size: at.size },
          sprite, this.dream, red,
        );
        this.art.set(id, { node: puppet(sprite, at.size, this.dream, red), contact });
      }
      this.entities.set(key, { ...this.art.get(id), red, at, slot, key, tilt: 0, glitch: null, born: this.since });
    });
    // Mirror the original stacking order: contacts, then sprites back to front.
    if (refreshFloor) this.floorDirty = true;
    this.order = [...this.entities.values()].sort((a, b) => (a.key >> 3) - (b.key >> 3));
    // In Reality only Red moves. Its contact can move independently of
    // the fixed obstacle shadows, even during a jump or an impact.
    this.movingContact = this.dream ? null : this.order.find(piece => piece.red);
    this.talk ??= [];
    const labels = Array.from(
      this.entities,
      ([k, e]) => (e.red ? "Red" : "Pig") + " at " + (k >> 3) + ", " + (k % 8),
    );
    this.back.setAttribute("aria-label", labels.join(". ") || "Empty board");
    this.utterance = null;
  }

  accept(snapshot, reset, interval, now) {
    const s = snapshot[this.root.id],
      old = this.state;
    if (!reset && old && old.step === s.step && old.status === s.status) return;
    this.state = s;
    this.seed = snapshot.seed;
    this.since = now;
    this.duration = this.dream ? Math.min(410, interval * 0.86) : Math.min(225, interval * .77);
    const cells = s.grid.flat();
    let count = 0, key = null, changed = reset, refreshFloor = reset;
    for (let i = 0; i < cells.length; i++) {
      if (cells[i] === 2) {
        count++;
        key = i;
      }
      if (!reset && cells[i] !== this.grid[i]) {
        changed = true;
        if (this.dream || cells[i] === 1 || this.grid[i] === 1) refreshFloor = true;
      }
    }
    this.grid = cells;
    this.from = !reset && count === 1 ? this.single : null;
    this.single = count === 1 ? key : null;
    if (this.dream) this.departed = [];
    this.arrival = reset;
    this.settled = false;
    this.show.ended = this.dream && s.status === "terminated";
    this.shimmer.hidden = this.show.ended;
    if (changed) this.rebuild(cells, refreshFloor);
    const [step, action, reward, total, probability] = this.metrics;
    step.querySelector("b").textContent = s.step;
    if (reset) step.querySelector("span").textContent = " / " + snapshot.limit;
    if (reset || old.action !== s.action) action.textContent = actions[s.action] || "—";
    const p = s.termination_probability;
    if (reset || p !== old.termination_probability) {
      probability.textContent = p == null ? "—" : (100 * p).toFixed(1) + "%";
      probability.title = p == null ? "No action yet" : String(p);
    }
    if (reset || s.step === 1 || s.reward !== old.reward) {
      reward.textContent = s.step ? signed(s.reward) : "—";
      reward.title = String(s.reward);
    }
    for (const [el, n] of [[reward, s.reward], [total, s.total]]) {
      const sign = n < 0 ? "negative" : n > 0 ? "positive" : "zero";
      if (el.dataset.sign !== sign) el.dataset.sign = sign;
    }
    total.textContent = signed(s.total);
    total.title = String(s.total);
    this.track.style.transform = "scaleX(" + s.step / snapshot.limit + ")";
    let line = "";
    if (s.status === "running" && s.risk) line = "Model M · Termination risk on next step";
    if (s.status === "terminated") {
      line = this.dream
        ? "The band has forgotten the ending."
        : "BONK!  ·  The deposit is non-refundable.";
      chime(this.dream ? "fade" : "bonk", s.pig_hit);
    }
    if (s.status === "survived") {
      line = this.dream ? "Encore! Even gravity applauds." : "Suite 100 · Complimentary ascension.";
      chime("survived");
    }
    if (this.dream && count !== 1)
      line = "Decoded Red × " + count + (line ? "  ·  " + line : "");
    if (this.caption.textContent !== line) this.caption.textContent = line;
    const mood = s.status === "running" && s.risk ? "risk" : s.status;
    if (this.caption.dataset.mood !== mood) this.caption.dataset.mood = mood;
    if (reset) this.start = now;
  }

  report(playing, finished) {
    const s = this.state;
    const status = s.status === "running" && playing ? "playing" : s.status;
    if (this.status.dataset.state === status && this.finished === finished) return;
    this.finished = finished;
    this.status.dataset.state = status;
    this.status.title = "Termination status · " + s.status;
    const message =
      ending(this.dream, s) +
      (s.status === "running"
        ? (playing ? "Playing" : "Paused") + (this.dream ? " · Predicted" : " · Actual")
        : finished
          ? ""
          : " · Waiting");
    if (this.status.textContent !== message) this.status.textContent = message;
  }

  whisper(now, quiet) {
    const age = (now - this.start) / 1000 + (this.dream ? 1.8 : 0);
    const cycle = Math.floor(age / 9);
    const phase = age % 9;
    const cue =
      quiet || this.state.status !== "running" || phase < 3 || phase > 6.2
        ? ""
        : cycle + "-" + Number(phase > 4.55);
    if (this.utterance === cue) return;
    this.utterance = cue;
    const keys = cue ? Array.from(this.entities.keys()).filter(k => !this.entities.get(k).red) : [];
    const speakers = pairs(keys);
    while (this.talk.length > speakers.length) this.talk.pop().remove();
    const lines = whispers[Number(this.dream)];
    for (const [i, pair] of speakers.entries()) {
      const turn = Number(phase > 4.55);
      const { at } = this.entities.get(pair[turn]);
      // Recheck occlusion when Red moves, but retain unchanged bubbles.
      const bx = Math.max(76, Math.min(this.w - 76, at.x));
      const by = Math.max(32, at.foot - at.size - 5);
      const aside = i > 0 || this.order.some(({ at: a }) =>
        Math.abs(a.x - bx) < 75 + a.size * .5 && a.foot > by - 27 && a.foot - a.size < by);
      const top = aside ? Math.max(30, this.projection.bottom - this.projection.depth - 25 - i * 30) : by;
      const text = lines[(cycle + i) % lines.length][turn];
      let bubble = this.talk[i];
      if (!bubble) {
        bubble = document.createElement("div");
        this.talk.push(bubble);
        this.pieces.append(bubble);
      }
      const name = aside ? "whisper aside" : "whisper";
      if (bubble.className !== name) bubble.className = name;
      if (bubble.textContent !== text) bubble.textContent = text;
      bubble.style.left = bx + "px";
      bubble.style.top = top + "px";
    }
  }

  draw(now, quiet) {
    if (!this.state || this.settled) return;
    this.lastTime = now;
    this.quiet = quiet;
    this.paint(now, quiet);
    if (!this.diff) this.whisper(now, quiet);
  }

  // Perspective, markings and reflected light change at rollout cadence.
  // Keep a single native-resolution underlay beneath the moving pieces.
  prepareFloor() {
    const c = this.floorContext;
    c.save();
    c.resetTransform();
    c.globalCompositeOperation = "copy";
    c.drawImage(this.board, 0, 0);
    c.restore();
    this.marks?.paint(c, this.diff, key => this.sprites[variant(this.seed, key)]);
    for (const piece of this.order)
      if (piece !== this.movingContact) drawContact(c, piece);
    this.floorDirty = false;
  }

  paint(now, quiet) {
    const age = quiet ? 5000 : now - this.since;
    const t = quiet ? 0 : now / 1000, s = this.state;
    const progress = clamp(age / this.duration);
    const bonk = !this.dream && s.status === "terminated";
    const win = s.status === "survived";
    if (this.floorDirty) this.prepareFloor();
    const c = this.actors;
    c.clearRect(0, 0, this.w, this.h);
    this.show.draw(c, t, age);
    c.save();
    c.resetTransform();
    const { floor, floorTop: top } = this;
    const height = floor.height - top;
    c.drawImage(floor, 0, top, floor.width, height, 0, top, floor.width, height);
    c.restore();
    if (this.movingContact) drawContact(c, this.movingContact);
    const old = this.from !== null && progress < 1 && !bonk ? this.cells[this.from] : null;
    const impact = bonk && age < 540 && s.impact;
    const hitKey = impact && s.pig_hit ? impact[0] * 8 + impact[1] : -1;
    const arrival = this.arrival && age < 540 ? .38 * Math.sin(Math.PI * clamp(age / 540)) : 0;
    for (const piece of this.order) {
      const { at, node, red, key } = piece;
      let x = 0,
        y = 0,
        bend = 0,
        angle = 0;
      if (!quiet) {
        if (red) bend = 0.021 * Math.sin(t * 2.1 + key * 3.7);
        y -= at.size * arrival;
        if (red && old) {
          const u = clamp((progress - 0.16) / 0.63),
            arc = Math.sin(Math.PI * u);
          const glide = u * u * (3 - 2 * u);
          x = (old.x - at.x) * (1 - glide);
          y = (old.foot - at.foot) * (1 - glide) - arc * at.size * (this.dream ? .43 : .24);
          bend +=
            0.16 * Math.sin(Math.PI * clamp(progress / 0.16)) -
            0.09 * arc +
            0.15 * Math.sin(Math.PI * clamp((progress - 0.79) / 0.21));
        }
        if (impact) {
          const [r, col] = s.impact;
          if (red) {
            const [tx, ty] = this.projection.point(col + 0.5, r + 0.5);
            const kick =
              0.42 * Math.sin(Math.PI * clamp(age / 160)) -
              0.22 * Math.sin(Math.PI * clamp((age - 160) / 350));
            x = (tx - at.x) * kick;
            y = (ty - at.y) * kick;
            bend += Math.abs(kick) * 0.5;
          } else if (key === hitKey) {
            angle += 0.29 * Math.sin(age / 24) * (1 - age / 540);
          }
        }
        if (red && win) y -= at.size * 0.43 * Math.sin(Math.PI * clamp(age / 2100));
      }
      const idle = !quiet && !red && !this.show.ended &&
        !(age < 540 && (this.arrival || key === hitKey));
      if (idle) bend = breathe(piece, now);
      const tilt = idle ? piece.tilt : 0;
      const side = at.size * 1.16;
      const glitch = !quiet && piece.glitch !== null && now - piece.glitch < 270;
      x += at.x;
      y += at.foot;
      if (!angle && !tilt && !glitch) {
        // Scale about the foot directly. Most pieces only breathe or jump,
        // so they need no canvas state stack or transform matrix changes.
        const w = side * (1 + bend), h = side * (1 - bend);
        c.drawImage(node, x - w / 2, y - h, w, h);
        continue;
      }
      c.save();
      c.translate(x, y);
      if (angle) c.rotate(angle);
      c.scale(1 + bend, 1 - bend);
      if (tilt) c.rotate(tilt);
      if (glitch) destabilize(c, side, now - piece.glitch);
      c.drawImage(node, -side / 2, -side, side, side);
      c.restore();
    }
    if (!quiet) this.marks?.draw(c, now);
    // Keep drawing in the scene unless live discrepancy badges must sit
    // between the sprites and the finale. Allocate that surface on demand.
    const inFront = (this.show.ended || win) && this.marks?.labels.size > 0;
    if (this.front.hidden !== !inFront) this.front.hidden = !inFront;
    if (this.show.ended || win || bonk) {
      if (inFront) {
        this.frontContext ??= fit(this.front, this.w, this.h, { desynchronized: true });
        this.frontContext.clearRect(0, 0, this.w, this.h);
      }
      this.finale(inFront ? this.frontContext : c, age, win, bonk);
    }
  }

  coronation(c, f) {
    const scale = Math.min(this.w / 520, this.h / 500);
    c.save();
    c.translate(this.projection.center, this.h * 0.168);
    c.scale(scale, scale);
    glow(c, 0, 0, 142, "#fff48baf", 0.66);
    for (const sign of [-1, 1]) {
      c.save();
      c.scale(sign, 1);
      for (let i = 0; i < 7; i++) {
        const x = 32 + i * 15;
        const lift = (88 - i * 6) * Math.sin(Math.PI * f);
        polygon(
          c,
          [
            [11, 24],
            [x, 15 - i * 3],
            [x + 46 - i * 2, 18 - lift],
            [x + 10, 20 - i * 2],
          ],
          i % 2 ? "#ffce74" : "#fff3c3",
          "#ab5e31",
          1,
        );
      }
      c.restore();
    }
    oval(c, 0, 0, 43, 43, "#1e1c39", "#ffdf93", 3);
    oval(c, 0, 0, 38, 38, null, "#d79b49");
    for (let i = 0; i < 12; i++) {
      const a = (i * Math.PI) / 6 + f;
      spark(c, Math.cos(a) * 49, Math.sin(a) * 49, 5, "#fff7c6");
    }
    c.font = "italic 32px Book";
    c.textAlign = "center";
    c.fillStyle = "#fff3bf";
    c.fillText("100", 0, 10);
    c.restore();
  }

  finale(c, age, win, bonk) {
    if (this.show.ended) {
      this.settled = age >= 1300;
      const fade = clamp(age / 1300);
      c.save();
      c.resetTransform();
      c.globalAlpha = fade;
      c.drawImage(this.shade, 0, 0);
      c.restore();
      if (age < 1300)
        for (let i = 0; i < 28; i++) {
          spark(
            c,
            (this.w * i) / 28,
            this.h * (0.11 + 0.16 * Math.sin(i) + fade * 0.5),
            7 * (1 - fade),
            "#fbeab8",
          );
        }
    }
    if (bonk && age < 1050 && this.state.impact) {
      const [row, col] = this.state.impact;
      const [px, py] = this.projection.point(col + 0.5, row + 0.5);
      const x = Math.max(54, Math.min(this.w - 54, px)),
        y = Math.min(this.h - 55, py - 24);
      c.save();
      c.translate(x, y);
      c.rotate(-0.15);
      c.globalAlpha = clamp((1050 - age) / 350);
      polygon(c, impactStar, "#ffce4c", "#8f302a", 3);
      c.font = "bold 21px Grid";
      c.fillStyle = "#531930";
      c.textAlign = "center";
      c.fillText("BONK!", 0, 8);
      c.restore();
    }
    if (win && age < 2900) {
      const f = age / 2900;
      c.save();
      c.globalAlpha = Math.sin(Math.PI * f) ** 0.6;
      if (!this.projection.overhead) this.coronation(c, f);
      for (const { red, at } of this.entities.values()) {
        if (!red) continue;
        const { x, foot, size } = at,
          y = foot - size * (1 + 0.45 * Math.sin(Math.PI * clamp(age / 2100)));
        for (let i = 0; i < 3; i++)
          oval(c, x, y - size * i * 0.16, size * (0.48 + 0.2 * i), size * 0.14, null, "#ffe587", 2);
        for (let i = 0; i < 20; i++) {
          const a = i * Math.PI * 0.1 + f * 2;
          spark(
            c,
            x + Math.cos(a) * size * (1 + f),
            y + Math.sin(a) * size * (0.7 + f),
            size * 0.13,
            "#fff5c7",
          );
        }
      }
      for (let i = 0; i < 37; i++)
        spark(c, (this.w * i) / 37, this.h * (1.1 - 1.3 * f + 0.21 * Math.sin(i * 54)), 8, "#ffdf84");
      c.restore();
    }
  }
}
