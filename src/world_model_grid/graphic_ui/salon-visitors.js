import {center} from "./art.js";

const clamp = value => Math.max(0, Math.min(1, value));
const ease = value => {
  const t = clamp(value);
  return t * t * (3 - 2 * t);
};
const mix = (from, to, t) => from + (to - from) * t;
const round = number => number.toFixed(2);

function projection(board) {
  const transform = getComputedStyle(board);
  const matrix = new DOMMatrix(transform.transform === "none" ? undefined : transform.transform);
  const [originX, originY] = transform.transformOrigin.split(" ").map(parseFloat);
  const scale = board.offsetWidth / 560;
  return {
    point(x, y) {
      const p = matrix.transformPoint({x: x * scale - originX, y: y * scale - originY, z: 0, w: 1});
      return [p.x / p.w + originX, p.y / p.w + originY];
    },
    spriteHeight(y) {
      return Math.min(1.56, (1 + matrix.m24 * (y * scale - originY)) / matrix.m22);
    },
  };
}

const namespace = "http://www.w3.org/2000/svg";

function svgPart(parent, tag, attributes) {
  const element = document.createElementNS(namespace, tag);
  for (const [key, value] of Object.entries(attributes)) element.setAttribute(key, value);
  parent.append(element);
  return element;
}

class Visitor {
  constructor(actor, dream) {
    this.actor = actor;
    this.dock = actor.parentElement;
    this.portrait = actor.querySelector("img");
    this.surface = this.dock.querySelector(".installation");
    this.reach = this.dock.querySelector(".actor-reach");
    this.shadow = svgPart(this.reach, "ellipse", {fill: "#140e1a", opacity: ".34"});
    this.edge = svgPart(this.reach, "path", {fill: "none", stroke: "#241822", "stroke-linecap": "round"});
    this.sleeve = svgPart(this.reach, "path", {
      fill: "none", stroke: dream ? "#72464c" : "#294440", "stroke-linecap": "round",
    });
    this.seam = svgPart(this.reach, "path", {
      fill: "none", stroke: dream ? "#d8996c" : "#a88652", "stroke-linecap": "round", opacity: ".66",
    });
    this.glove = svgPart(this.reach, "ellipse", {
      fill: dream ? "#ffe4bd" : "#e3b794", stroke: "#6f4939", "stroke-width": ".8",
    });
    this.contact(false);
    this.measure();
    new ResizeObserver(() => this.measure()).observe(this.surface);
  }

  measure() {
    const {point, spriteHeight} = projection(this.surface);
    this.project = point;
    this.spriteHeight = spriteHeight;
    this.width = this.actor.offsetWidth;
  }

  pose({x, y, scale, tilt, stride, opacity}) {
    const [footX, footY] = this.project(x, y);
    const height = y < 420 ? 12 : 18;
    const bodyY = footY + height;
    this.actor.style.transform = `translate3d(${round(footX)}px, ${round(bodyY)}px, 0) translateX(-50%) scale(${round(scale)})`;
    this.actor.style.opacity = round(opacity);
    this.portrait.style.transform = `translateY(${round(-Math.abs(stride))}px) rotate(${round(tilt + stride * .3)}deg)`;
    return [footX, bodyY];
  }

  contact(on, from, to, width = 1) {
    this.reach.style.visibility = on ? "" : "hidden";
    if (!on) return;
    const [x1, y1] = from;
    const [x2, y2] = to;
    const elbowX = mix(x1, x2, .52);
    const elbowY = mix(y1, y2, .52) + 6 * width;
    const d = `M${round(x1)} ${round(y1)} Q${round(elbowX)} ${round(elbowY)} ${round(x2)} ${round(y2)}`;
    for (const [element, weight] of [[this.edge, 8.4], [this.sleeve, 6.8], [this.seam, 1.2]]) {
      element.setAttribute("d", d);
      element.setAttribute("stroke-width", round(width * weight));
    }
    for (const [element, x, y, rx, ry] of [
      [this.shadow, mix(x1, x2, .79), mix(y1, y2, .79) + 14, 21, 6.6],
      [this.glove, x2, y2, 5.5, 3.9],
    ]) {
      for (const [key, value] of Object.entries({cx: x, cy: y, rx: rx * width, ry: ry * width})) {
        element.setAttribute(key, round(value));
      }
    }
  }

  hide() {
    this.actor.style.opacity = "0";
    this.contact(false);
  }
}

function selectPig(grid) {
  let cell, distance = Infinity;
  for (const [row, values] of grid.entries()) {
    for (const [col, value] of values.entries()) {
      if (value !== 1) continue;
      const score = col * 2 + Math.abs(row - 5) * .68;
      if (score < distance) {
        distance = score;
        cell = [row, col];
      }
    }
  }
  return cell;
}

export class SalonVisitors {
  constructor(stage) {
    this.stage = stage;
    this.concierge = new Visitor(stage.querySelector("[data-actor=reality]"), false);
    this.soda = new Visitor(stage.querySelector("[data-actor=dream]"), true);
    this.narrow = matchMedia("(max-width: 760px)");
    this.previous = null;
    this.idleSince = null;
    this.lastFrame = -Infinity;
    this.shakeAt = -Infinity;
  }

  measure() {
    this.concierge.measure();
    this.soda.measure();
  }

  draw(time, state, {idle, reduced}) {
    const visible = !!state && !reduced && !this.narrow.matches && this.stage.dataset.view !== "flat";
    if (!visible) {
      if (this.wasVisible) {
        this.concierge.hide();
        this.soda.hide();
        this.soda.dock.style.transform = "";
        delete this.soda.dock.dataset.contact;
        delete this.concierge.dock.dataset.lift;
      }
      this.wasVisible = false;
      this.idleSince = null;
      this.previous = null;
      return null;
    }

    const previous = this.previous;
    const changed = state !== previous;
    const canLift = idle && state.reality.status === "running";
    const idling = this.idleSince !== null;
    if (!canLift || changed) {
      this.lift = null;
      this.idleSince = null;
    }
    if (canLift && this.idleSince === null) {
      this.idleSince = time;
      this.pig = selectPig(state.reality.grid);
    }
    const restarted = !previous || state.seed !== previous.seed || (changed && state.dream.step === 0);
    if (restarted) {
      this.sodaSince = time;
      this.shakeAt = -Infinity;
    }
    this.previous = state;
    if (this.wasVisible && !changed && canLift === idling && time - this.lastFrame < .031) return this.lift;
    this.wasVisible = true;
    this.lastFrame = time;
    this.lift = canLift && this.pig ? this.liftPig(time - this.idleSince) : null;
    if (this.lift) this.concierge.dock.dataset.lift = this.lift.cell.join(",");
    else delete this.concierge.dock.dataset.lift;
    if (!canLift || !this.pig) this.concierge.hide();

    const visit = ((time - (this.sodaSince ?? time)) + 2) % 27;
    this.watchDream(time, visit, state.dream, !restarted && changed ? previous.dream : null);
    return this.lift;
  }

  liftPig(age) {
    const scene = age % 31;
    if (scene < 2.4 || scene > 12.1) {
      this.concierge.hide();
      return null;
    }
    const [x, y] = center(this.pig);
    const approach = ease((scene - 2.4) / 2.0);
    const departure = ease((scene - 9.95) / 2.15);
    const approachDistance = approach * (1 - departure);
    const reach = ease((scene - 4.65) / .7) * (1 - ease((scene - 8.85) / .6));
    const lift = ease((scene - 5.4) / .7) * (1 - ease((scene - 7.87) / .96));
    const height = lift * (57 + 2.1 * Math.sin(age * 2.7));
    const visitor = this.concierge;
    const scale = .76 + y / 2000;
    const [footX, footY] = visitor.pose({
      x: mix(-155, -42, approachDistance),
      y: mix(405, Math.max(360, y + 41), approachDistance),
      scale,
      tilt: reach * 16 - departure * 5,
      stride: (1 - approachDistance) * Math.sin(scene * 16) * 4,
      opacity: Math.min(ease((scene - 2.4) / .4), 1 - ease((scene - 11.6) / .5)),
    });
    if (reach > .03) {
      const shoulder = [footX + visitor.width * .42, footY - visitor.width * 2.14 * scale];
      const anchor = visitor.project(x - 12, y + 19 - (37 * visitor.spriteHeight(y)) - height);
      visitor.contact(true, shoulder, [
        mix(shoulder[0] + 9, anchor[0], reach),
        mix(shoulder[1] + visitor.width * .38, anchor[1], reach),
      ], visitor.width / 57);
    } else {
      visitor.contact(false);
    }

    if (height < .5) return null;
    return {cell: this.pig, height};
  }

  watchDream(time, visit, world, previous) {
    const walker = this.soda;
    const approach = ease((visit - 2.1) / 2.7);
    const departure = ease((visit - 20.3) / 3.8);
    const leaning = ease((visit - 4.8) / 1.2) * (1 - ease((visit - 18.8) / 1.3));
    const touching = leaning > .96;
    if (previous && touching && world.step !== previous.step) {
      let birds = 0;
      let pigs = 0;
      for (const row of world.grid) for (const cell of row) {
        birds += Number(cell === 2);
        pigs += Number(cell === 1);
      }
      const anomaly = birds !== 1 || pigs < 5 || pigs > 10;
      const surprised = anomaly || world.risk || world.status !== "running";
      if (time - this.shakeAt > 1.1 && (surprised || world.reward > .5)) {
        this.shakeAt = time;
        this.energy = surprised ? 1 : .56;
      }
    }

    const age = time - this.shakeAt;
    const vibration = age < 1 ? this.energy * Math.exp(-4.4 * age) * Math.sin(age * 38) : 0;
    walker.dock.style.transform = vibration
      ? `translate3d(${round(vibration * 4)}px, ${round(Math.abs(vibration) * -2)}px, 0) rotate(${round(vibration * .8)}deg)`
      : "";
    if (touching) walker.dock.dataset.contact = "hands";
    else delete walker.dock.dataset.contact;

    const near = approach * (1 - departure);
    if (visit < 2.1 || visit > 24.1) {
      walker.hide();
      return;
    }
    const [footX, footY] = walker.pose({
      x: mix(720, 609, near),
      y: mix(397, 486, near),
      scale: .81 + near * .08,
      tilt: -leaning * 15 + vibration * 8 + Math.sin(time * 1.65) * 1.8,
      stride: (1 - near) * Math.sin(time * 14.2) * 4.5,
      opacity: ease((visit - 2.1) / .45) * (1 - ease((visit - 23.4) / .66)),
    });
    if (leaning <= .04) {
      walker.contact(false);
      return;
    }
    const from = [footX - walker.width * .38, footY - walker.width * .52];
    const rail = walker.project(573, 440);
    walker.contact(true, from, [mix(from[0] - 8, rail[0], leaning), mix(from[1] + 11, rail[1], leaning)],
      walker.width / 92);
  }
}
