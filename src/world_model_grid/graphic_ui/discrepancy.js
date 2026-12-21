import { fit, polygon } from "./geometry.js";

const coral = "#ff9b93", ice = "#b6f6ff", amber = "#ffe19b";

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
    this.canvas = document.createElement("canvas");
    this.canvas.className = "marks";
    this.canvas.setAttribute("aria-hidden", "true");

    this.badges = document.createElement("div");
    this.badges.className = "badges";
    this.badges.setAttribute("aria-hidden", "true");
    pieces.after(this.badges);
    this.shards = [];
  }

  resize(w, h, projection) {
    this.ctx = fit(this.canvas, w, h);
    this.width = w;
    this.height = h;
    this.projection = projection;
    this.signature = null;
    this.badges.replaceChildren();
    this.labels = new Map();
    this.cancel();
  }

  cancel() {
    this.shards.length = 0;
  }

  dissolve(node, key, since) {
    this.shards.push({ node, at: this.projection.cell(key), since });
  }

  draw(c, now) {
    for (let j = this.shards.length - 1; j >= 0; j--) {
      const { node, at, since } = this.shards[j];
      const t = Math.max(0, (now - since) / 310);
      if (t >= 1) {
        this.shards.splice(j, 1);
        continue;
      }
      const f = 1 - (1 - t) ** 1.6;
      const side = at.size * 1.16;
      const w = node.width / 3, h = node.height / 2;
      for (let i = 0; i < 6; i++) {
        const col = i % 3, row = Math.floor(i / 3);
        const dx = side * ((col - 1) * .26 + .16 * row);
        const dy = -side * (.38 + (i * 7 % 5) * .1);
        c.save();
        c.globalAlpha = .82 * (1 - f);
        c.translate(at.x + side * (col - 1) / 3 + dx * f, at.foot + side * (row - 1) / 2 + dy * f);
        c.rotate((i * 26 - 57) * Math.PI / 180 * f);
        c.scale(1 - f * .9, 1 - f * .9);
        c.drawImage(node, w * col, h * row, w, h, -side / 6, -side / 2, side / 3, side / 2);
        c.restore();
      }
    }
  }

  paint(diff, spriteAt) {
    if (!this.ctx) return;
    const signature = JSON.stringify(diff);
    if (this.signature === signature) return;
    this.signature = signature;
    const c = this.ctx;
    c.clearRect(0, 0, this.width, this.height);
    if (!diff) {
      this.badges.replaceChildren();
      this.labels.clear();
      return;
    }
    const next = new Map();
    const { point, cell } = this.projection;
    c.save();
    c.lineJoin = "round";
    c.lineCap = "round";
    for (const [kind, color] of [["extra", coral], ["missing", ice], ["agent_only", amber]]) {
      for (const pos of diff[kind]) {
        const [r, col] = pos;
        const key = r * 8 + col;
        const { x, foot, size } = cell(key);
        const width = Math.max(1.9, size * .058);
        if (kind === "agent_only") {
          const [cx, cy] = point(col + .5, r + .5);
          polygon(c, [[cx, cy - 8], [cx + 8, cy], [cx, cy + 8], [cx - 8, cy]], "#29254ca8", color, 2);
        }
        const corners = [[.1,.04],[.9,.04],[.96,.13],[.96,.87],[.9,.96],[.1,.96],[.04,.87],[.04,.13]]
          .map(([u, v]) => point(col + u, r + v));
        polygon(c, corners, color + "38", "#21182e98", width + 2);
        if (kind === "missing") c.setLineDash([size * .1, size * .09]);
        polygon(c, corners, null, color, width);
        c.setLineDash([]);
        if (kind === "missing") {
          const sprite = ghost(spriteAt(key));
          const k = size * .8 / Math.max(sprite.width, sprite.height);
          c.globalAlpha = .53;
          c.drawImage(sprite, x - sprite.width * k / 2, foot - sprite.height * k, sprite.width * k, sprite.height * k);
          c.globalAlpha = 1;
        }
        if (kind === "agent_only") continue;
        const id = kind + key;
        if (this.labels.has(id)) {
          next.set(id, this.labels.get(id));
          continue;
        }
        const [bx, by] = point(col + .1, r + .81);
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
