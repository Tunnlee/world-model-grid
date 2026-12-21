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
    pieces.before(this.canvas);
    this.badges = document.createElement("div");
    this.badges.className = "badges";
    this.badges.setAttribute("aria-hidden", "true");
    pieces.after(this.badges);
    this.pieces = pieces;
    this.effects = new Set();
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
    for (const effect of this.effects) effect.cancel();
    this.effects.clear();
  }

  animate(node, frames, duration) {
    const effect = node.animate(frames, { duration, easing: "ease-out" });
    this.effects.add(effect);
    effect.onfinish = effect.oncancel = () => {
      this.effects.delete(effect);
      if (node.classList.contains("shard")) node.remove();
    };
  }

  dissolve(node, key) {
    // Sample the last actual sprite, so a crown and helmet break up differently.
    const { x, foot, size } = this.projection.cell(key);
    const side = size * 1.16;
    for (let i = 0; i < 6; i++) {
      const shard = document.createElement("canvas");
      shard.className = "shard";
      shard.width = Math.ceil(node.width / 3);
      shard.height = Math.ceil(node.height / 2);
      const col = i % 3, row = Math.floor(i / 3);
      shard.getContext("2d").drawImage(node, -col * shard.width, -row * shard.height);
      Object.assign(shard.style, {
        width: side / 3 + "px", height: side / 2 + "px",
        left: x + side * (col / 3 - .5) + "px", top: foot + side * (row / 2 - 1) + "px",
      });
      this.pieces.append(shard);
      const dx = side * ((col - 1) * .26 + .16 * row);
      const dy = -side * (.38 + (i * 7 % 5) * .1);
      this.animate(shard, [
        { opacity: .82, transform: "none" },
        { opacity: 0, transform: `translate(${dx}px,${dy}px) rotate(${i * 26 - 57}deg) scale(.1)` },
      ], 310);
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
