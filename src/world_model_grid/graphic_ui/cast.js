import { fit, hash, glow, oval, polygon, project, spark, table } from "./geometry.js";
import { Marks } from "./discrepancy.js";
import { Theatre } from "./theatre.js";
import { chime } from "./audio.js";

const clamp = (x) => Math.max(0, Math.min(1, x));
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
  const node = document.createElement("canvas");
  const side = size * 1.16;
  node.style.width = node.style.height = side + "px";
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
  return node;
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
    this.fx = find(".flourish");
    this.shade = document.createElement("div");
    this.shade.className = "shade";
    this.fx.before(this.shade);
    this.show = new Theatre(this.root, this.dream, panorama);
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
    this.marks?.resize(w, h, this.projection);
    this.show.resize(w, h);
    this.show.overhead = overhead;
    this.c = fit(this.fx, w, h);
    this.painted = null;
    this.settled = false;
    table(fit(this.back, w, h), this.projection, this.dream, this.panorama);
    this.pieces.replaceChildren();
    this.entities.clear();
    this.cache = new Map();
    this.rebuild();
    if (this.dream) this.mark(this.diff, false);
  }

  mark(diff, animate) {
    const prev = this.diff;
    this.diff = diff;
    if (!animate || !diff) this.marks.cancel();
    this.marks.paint(diff, key => this.sprites[variant(this.seed, key)]);
    if (animate && diff && prev) {
      for (const [key, node] of this.departed) this.marks.dissolve(node, key);
      for (const [row, col] of diff.extra) {
        if (prev.extra.some(([r, c]) => r === row && c === col)) continue;
        const piece = this.entities.get(row * 8 + col);
        if (piece) this.marks.animate(piece.node, [
          { opacity: .25, transform: "translate(15%, -19%) skewX(-14deg)" },
          { opacity: .9, transform: "translate(-9%, 3%) scaleY(.86)" },
          { opacity: .56, transform: "translateX(6%) skewX(7deg)" },
          { opacity: 1, transform: "none" },
        ], 270);
      }
    }
    this.departed = [];
    if (diff) {
      this.talk?.forEach(node => node.remove());
      this.utterance = "";
    }
  }

  rebuild() {
    if (!this.state || !this.projection) return;
    // Keep the compositor's small, stationary textures alive across revisits.
    // The cache is projection-local and bounded to one occupant per square.
    const cells = this.state.grid.flat();
    const slots = cells.map((kind, key) =>
      kind === 2 ? 0 : kind === 1 ? variant(this.seed, key) : null,
    );
    for (const [key, entity] of this.entities) {
      if (slots[key] !== entity.slot) {
        if (this.diff && this.departed && (!entity.red || this.from === null))
          this.departed.push([key, entity.node]);
        entity.node.remove();
        entity.contact.remove();
        this.entities.delete(key);
      }
    }
    slots.forEach((slot, key) => {
      if (slot === null || this.entities.has(key)) return;
      const red = slot === 0;
      const at = this.projection.cell(key);
      if (this.cache.get(key)?.slot === slot) {
        const entity = this.cache.get(key);
        this.pieces.append(entity.contact, entity.node);
        this.entities.set(key, entity);
        return;
      }
      const sprite = this.sprites[slot];
      const node = puppet(sprite, at.size, this.dream, red);
      node.dataset.key = key;
      node.dataset.slot = slot;
      if (!red) {
        node.style.setProperty("--cycle", 4.5 - slot * 0.44 + (key % 5) * 0.1 + "s");
        node.style.setProperty("--delay", -(key % 13) * 0.41 + "s");
        node.style.setProperty("--tilt", slot === 2 ? "-3deg" : "3deg");
      }
      node.style.left = at.x - at.size * 0.58 + "px";
      node.style.top = at.foot - at.size * 1.16 + "px";
      node.style.zIndex = String(1 + (key >> 3));
      const contact = document.createElement("canvas");
      contact.className = "contact";
      contact.style.cssText =
        "left:" +
        (at.x - at.size * 0.5) +
        "px;top:" +
        (at.foot - 0.2 * at.size) +
        "px;width:" +
        at.size +
        "px;height:" +
        at.size * 0.4 +
        "px";
      paintContact(
        fit(contact, at.size, at.size * 0.4),
        { x: at.size * 0.5, foot: at.size * 0.2, size: at.size },
        sprite,
        this.dream,
        red,
      );
      this.pieces.append(contact, node);
      const entity = { node, contact, red, at, slot };
      this.entities.set(key, entity);
      this.cache.set(key, entity);
    });
    this.birds = [...this.entities].filter(([, e]) => e.red);
    this.talk?.forEach((n) => n.remove());
    this.talk = [];
    const labels = Array.from(
      this.entities,
      ([k, e]) => (e.red ? "Red" : "Pig") + " at " + (k >> 3) + ", " + (k % 8),
    );
    this.pieces.setAttribute("aria-label", labels.join(". ") || "Empty board");
    this.utterance = "";
  }

  accept(snapshot, reset, interval, now) {
    const s = snapshot[this.root.id],
      old = this.state;
    if (!reset && old && old.step === s.step && old.status === s.status) return;
    this.state = s;
    this.seed = snapshot.seed;
    this.since = now;
    this.duration = this.dream ? Math.min(410, interval * 0.86) : Math.min(225, interval * .77);
    const redKeys = (grid) => grid.flat().flatMap((v, i) => (v === 2 ? [i] : []));
    const birds = redKeys(s.grid);
    const last = reset ? [] : redKeys(old.grid);
    this.from = last.length === 1 && birds.length === 1 ? last[0] : null;
    if (this.dream) this.departed = [];
    this.arrival = reset;
    this.settled = false;
    this.show.ended = this.dream && s.status === "terminated";
    this.shade.hidden = !this.show.ended;
    this.pieces.classList.toggle("still", this.show.ended);
    this.shimmer.hidden = this.show.ended;
    if (reset || s.grid.flat().some((v, i) => v !== old.grid[i >> 3][i % 8])) this.rebuild();
    const [step, action, reward, total, probability] = this.metrics;
    step.querySelector("b").textContent = s.step;
    if (reset) step.querySelector("span").textContent = " / " + snapshot.limit;
    if (reset || old.action !== s.action) action.textContent = actions[s.action] || "—";
    const p = s.termination_probability;
    probability.textContent = p == null ? "—" : (100 * p).toFixed(1) + "%";
    probability.title = p == null ? "No action yet" : String(p);
    reward.textContent = s.step ? signed(s.reward) : "—";
    for (const [el, n] of [[reward, s.reward], [total, s.total]])
      el.dataset.sign = n < 0 ? "negative" : n > 0 ? "positive" : "zero";
    total.textContent = signed(s.total);
    reward.title = String(s.reward);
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
    if (this.dream && birds.length !== 1)
      line = "Decoded Red × " + birds.length + (line ? "  ·  " + line : "");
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
    this.talk.forEach((n) => n.remove());
    this.talk = [];
    if (!cue) return;
    const keys = Array.from(this.entities.keys()).filter((k) => !this.entities.get(k).red);
    const lines = whispers[Number(this.dream)];
    for (const [i, pair] of pairs(keys).entries()) {
      const turn = Number(phase > 4.55);
      const { at } = this.entities.get(pair[turn]);
      const bubble = document.createElement("div");
      bubble.className = "whisper";
      bubble.textContent = lines[(cycle + i) % lines.length][turn];
      bubble.style.left = Math.max(76, Math.min(this.w - 76, at.x)) + "px";
      bubble.style.top = Math.max(32, at.foot - at.size - 5) + "px";
      // Keep speech off occupied squares. Use the sky when adjacent rows are full.
      const bx = parseFloat(bubble.style.left),
        by = parseFloat(bubble.style.top);
      if (
        [...this.entities.values()].some(
          ({ at: a }) =>
            Math.abs(a.x - bx) < 75 + a.size * 0.5 && a.foot > by - 27 && a.foot - a.size < by,
        ) ||
        i
      ) {
        bubble.style.top =
          Math.max(30, this.projection.bottom - this.projection.depth - 25 - i * 30) + "px";
        bubble.classList.add("aside");
      }
      this.pieces.append(bubble);
      this.talk.push(bubble);
    }
  }

  draw(now, quiet) {
    if (!this.state || this.settled) return;
    const age = quiet ? 5000 : now - this.since;
    const t = quiet ? 0 : now / 1000,
      s = this.state;
    const progress = clamp(age / this.duration);
    const bonk = !this.dream && s.status === "terminated";
    const win = s.status === "survived";
    this.show.draw(t, age);
    if (!this.diff) this.whisper(now, quiet);
    // Once the short entrance/impact finishes CSS owns the idle pieces.
    // Revisit each pig only on a state change or the end of that gesture.
    const gesture = !quiet && age < 540 && (this.arrival || bonk);
    const updateAll = gesture || this.gesture || this.painted !== s || this.quiet !== quiet;
    this.painted = s;
    this.quiet = quiet;
    this.gesture = gesture;
    for (const [key, { at, node, red }] of updateAll ? this.entities : this.birds) {
      if (!red) {
        const hit = bonk && s.pig_hit && s.impact && key === s.impact[0] * 8 + s.impact[1];
        const idle = !quiet && !(age < 540 && (this.arrival || hit));
        if (node.classList.contains("idle") !== idle) node.classList.toggle("idle", idle);
        if (idle) {
          if (node.style.transform) node.style.transform = "";
          continue;
        }
      }
      let x = 0,
        y = 0,
        bend = 0,
        angle = 0;
      if (!quiet) {
        if (red) bend = 0.021 * Math.sin(t * 2.1 + key * 3.7);
        if (this.arrival) y -= at.size * 0.38 * Math.sin(Math.PI * clamp(age / 540));
        if (red && this.from !== null && progress < 1 && !bonk) {
          const old = this.projection.cell(this.from);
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
        if (bonk && age < 540 && s.impact) {
          const [r, col] = s.impact;
          if (red) {
            const [tx, ty] = this.projection.point(col + 0.5, r + 0.5);
            const kick =
              0.42 * Math.sin(Math.PI * clamp(age / 160)) -
              0.22 * Math.sin(Math.PI * clamp((age - 160) / 350));
            x = (tx - at.x) * kick;
            y = (ty - at.y) * kick;
            bend += Math.abs(kick) * 0.5;
          } else if (s.pig_hit && key === r * 8 + col) {
            angle += 0.29 * Math.sin(age / 24) * (1 - age / 540);
          }
        }
        if (red && win) y -= at.size * 0.43 * Math.sin(Math.PI * clamp(age / 2100));
      }
      node.style.transform =
        "translate(" +
        x +
        "px," +
        y +
        "px) rotate(" +
        angle +
        "rad) scale(" +
        (1 + bend) +
        "," +
        (1 - bend) +
        ")";
    }
    this.finale(age, win, bonk);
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

  finale(age, win, bonk) {
    if (this.settled) return;
    const c = this.c;
    if (this.dirty) c.clearRect(...this.dirty);
    this.dirty = false;
    if (this.show.ended) {
      this.settled = age >= 1300;
      const fade = clamp(age / 1300);
      this.shade.style.opacity = fade;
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
      if (age < 1300) this.dirty = [0, 0, this.w, this.h * .82];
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
      const star = Array.from({ length: 24 }, (_, i) => {
        const a = (i * Math.PI) / 12,
          r = i % 2 ? 1 : 1.46;
        return [Math.cos(a) * r * 45, Math.sin(a) * r * 22];
      });
      polygon(c, star, "#ffce4c", "#8f302a", 3);
      c.font = "bold 21px Grid";
      c.fillStyle = "#531930";
      c.textAlign = "center";
      c.fillText("BONK!", 0, 8);
      c.restore();
      this.dirty = [x - 72, y - 48, 144, 96];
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
      this.dirty = [0, 0, this.w, this.h];
    }
  }
}
