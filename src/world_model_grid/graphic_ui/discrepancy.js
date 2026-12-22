import { easeOut } from "./geometry.js";

const coral = "#ff9b93", ice = "#b6f6ff", amber = "#ffe19b";

const bevel = [[.1,.04],[.9,.04],[.96,.13],[.96,.87],[.9,.96],[.1,.96],[.04,.87],[.04,.13]];

// Each projected octagon owns at most three small raster tiles. Align the
// bounds to device pixels so cached strokes never need to be resampled.
function outline({ point, cell }, key) {
  const row = key >> 3, col = key % 8;
  const at = cell(key);
  const path = new Path2D();
  const vertices = bevel.map(([u, v]) => point(col + u, row + v));
  for (const [x, y] of vertices) path.lineTo(x, y);
  path.closePath();
  const diamond = new Path2D();
  diamond.moveTo(at.x, at.y - 8);
  diamond.lineTo(at.x + 8, at.y);
  diamond.lineTo(at.x, at.y + 8);
  diamond.lineTo(at.x - 8, at.y);
  diamond.closePath();
  const width = Math.max(1.9, at.size * .058);
  const pad = width / 2 + 2;
  const xs = vertices.map(p => p[0]), ys = vertices.map(p => p[1]);
  const left = Math.min(at.x - 10, Math.min(...xs) - pad);
  const top = Math.min(at.y - 10, Math.min(...ys) - pad);
  const right = Math.max(at.x + 10, Math.max(...xs) + pad);
  const bottom = Math.max(at.y + 10, Math.max(...ys) + pad);
  return { ...at, path, diamond, width, left, top, right, bottom,
    anchor: point(col + .1, row + .81), tiles: {} };
}

function tile(at, kind, color, scale) {
  const { path, diamond, size, width } = at;
  const x = Math.floor(at.left * scale), y = Math.floor(at.top * scale);
  const image = document.createElement("canvas");
  image.width = Math.ceil(at.right * scale) - x;
  image.height = Math.ceil(at.bottom * scale) - y;
  const c = image.getContext("2d");
  c.setTransform(scale, 0, 0, scale, -x, -y);
  c.lineJoin = c.lineCap = "round";
  if (kind === "agent_only") {
    c.fillStyle = "#29254ca8";
    c.strokeStyle = color;
    c.lineWidth = 2;
    c.fill(diamond);
    c.stroke(diamond);
  }
  c.fillStyle = color + "38";
  c.strokeStyle = "#21182e98";
  c.lineWidth = width + 2;
  c.fill(path);
  c.stroke(path);
  c.strokeStyle = color;
  c.lineWidth = width;
  if (kind === "missing") c.setLineDash([size * .1, size * .09]);
  c.stroke(path);
  return { image, x, y };
}

// Keep the facial features visible but remove the saturated green of a live pig.
const ghosts = new WeakMap();
function ghost(sprite) {
  if (!ghosts.has(sprite)) {
    const canvas = document.createElement("canvas");
    const k = 144 / Math.max(sprite.width, sprite.height);
    canvas.width = Math.round(sprite.width * k);
    canvas.height = Math.round(sprite.height * k);
    const ctx = canvas.getContext("2d");
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(sprite, 0, 0, canvas.width, canvas.height);
    ctx.globalCompositeOperation = "source-atop";
    ctx.fillStyle = "#aeedffa8";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ghosts.set(sprite, canvas);
  }
  return ghosts.get(sprite);
}

// The overlay never modifies the decoded pieces or their contact shadows.
// Draw on step changes only, using the board's own perspective transform.
export class Marks {
  constructor(pieces) {
    this.badges = document.createElement("div");
    this.badges.className = "badges";
    this.badges.setAttribute("aria-hidden", "true");
    pieces.after(this.badges);
    this.shards = [];
  }

  changed(diff, seed) {
    const signature = JSON.stringify(diff);
    const changed = this.signature !== signature || seed !== this.seed;
    this.signature = signature;
    this.seed = seed;
    return changed;
  }

  resize(projection) {
    this.projection = projection;
    this.outlines = [];
    this.signature = null;
    this.badges.replaceChildren();
    this.labels = new Map();
    this.cancel();
  }

  cancel() {
    this.shards.length = 0;
  }

  dissolve(node, key, since) {
    this.parts ??= Array.from({ length: 6 }, (_, i) => {
      const col = i % 3, row = Math.floor(i / 3);
      return {
        col, row, rotation: (i * 26 - 57) * Math.PI / 180,
        dx: (col - 1) * .26 + .16 * row, dy: -(.38 + (i * 7 % 5) * .1),
      };
    });
    this.shards.push({ node, at: this.projection.cell(key), since });
  }

  draw(c, now) {
    if (!this.shards.length) return;
    // All six pieces of every sprite lost in one step share the same
    // timeline. Keep older steps independent when dissolves overlap at 4×.
    c.save();
    const ratio = c.getTransform().a;
    let previous, f;
    for (let j = this.shards.length - 1; j >= 0; j--) {
      const { node, at, since } = this.shards[j];
      const t = Math.max(0, (now - since) / 310);
      if (t >= 1) {
        this.shards.splice(j, 1);
        continue;
      }
      if (previous !== since) {
        previous = since;
        f = easeOut(t);
        c.globalAlpha = .82 * (1 - f);
        const scale = ratio * (1 - f * .9);
        for (const part of this.parts) {
          const angle = part.rotation * f;
          part.a = scale * Math.cos(angle);
          part.b = scale * Math.sin(angle);
          part.x = (part.col - 1) / 3 + part.dx * f;
          part.y = (part.row - 1) / 2 + part.dy * f;
        }
      }
      const side = at.size * 1.16;
      const w = node.width / 3, h = node.height / 2;
      for (const { col, row, a, b, x, y } of this.parts) {
        c.setTransform(a, b, -b, a, ratio * (at.x + side * x), ratio * (at.foot + side * y));
        c.drawImage(node, w * col, h * row, w, h, -side / 6, -side / 2, side / 3, side / 2);
      }
    }
    c.restore();
  }

  paint(c, diff, spriteAt) {
    if (!diff) {
      if (this.labels.size) this.badges.replaceChildren();
      this.labels.clear();
      return;
    }
    const next = new Map();
    c.save();
    const scale = c.getTransform().a;
    c.resetTransform();
    for (const [kind, color] of [["extra", coral], ["missing", ice], ["agent_only", amber]]) {
      for (const [row, col] of diff[kind]) {
        const key = row * 8 + col;
        const at = this.outlines[key] ??= outline(this.projection, key);
        const { x, foot, size, anchor } = at;
        const mark = at.tiles[kind] ??= tile(at, kind, color, scale);
        c.drawImage(mark.image, mark.x, mark.y);
        if (kind === "missing") {
          const sprite = ghost(spriteAt(key));
          const k = scale * size * .8 / Math.max(sprite.width, sprite.height);
          c.globalAlpha = .53;
          c.drawImage(sprite, scale * x - sprite.width * k / 2, scale * foot - sprite.height * k, sprite.width * k, sprite.height * k);
          c.globalAlpha = 1;
        }
        if (kind === "agent_only") continue;
        const id = kind + key;
        if (this.labels.has(id)) {
          next.set(id, this.labels.get(id));
          continue;
        }
        const [bx, by] = anchor;
        const badge = document.createElement("i");
        badge.textContent = kind === "extra" ? "+" : "−";
        badge.style.cssText = `left:${bx}px;top:${by}px;background:${color};font-size:${Math.max(9, Math.min(15, size * .32))}px`;
        this.badges.append(badge);
        next.set(id, badge);
      }
    }
    for (const [id, badge] of this.labels) if (!next.has(id)) badge.remove();
    this.labels = next;
    c.restore();
  }
}
