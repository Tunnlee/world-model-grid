const visits = {
  reality: {intervals: [16, 24, 19], start: 3, captions: ["Please mind the brass.", "Quiet viewing, please.", "The salon is in order."]},
  dream: {intervals: [21, 18, 25], start: 8, captions: ["Is this seat taken?", "Encore, please!", "That floor has excellent taste."]},
};

export class SalonVisitors {
  constructor(stage) {
    this.actors = Object.fromEntries(Object.entries(visits).map(([realm, plan]) => {
      const node = stage.querySelector(`[data-visitor="${realm}"]`);
      return [realm, {node, caption: node.querySelector("span"), plan, next: plan.start, index: 0}];
    }));
  }

  draw(time, state, reduced) {
    for (const [realm, actor] of Object.entries(this.actors)) {
      if (time < actor.next || reduced) {
        actor.node.hidden = true;
        continue;
      }
      const age = time - actor.next;
      if (age >= 8) {
        actor.node.hidden = true;
        actor.next = time + actor.plan.intervals[actor.index++ % actor.plan.intervals.length];
        continue;
      }
      actor.node.hidden = false;
      const progress = Math.min(1, age < 2 ? age / 2 : (8 - age) / 2);
      const easing = progress * progress * (3 - 2 * progress);
      const swing = progress < 1 ? Math.sin(age * 14) * 2 : 0;
      actor.node.style.transform = `translate3d(${(1 - easing) * (realm === "dream" ? 76 : -76)}px,${swing}px,0) rotate(${realm === "dream" ? (1 - easing) * 24 + swing : swing * .4}deg)`;
      actor.node.style.opacity = Math.min(1, progress * 3);
      const world = state?.[realm];
      if (actor.world !== world) {
        actor.world = world;
        actor.birds = realm === "dream" ? world?.grid.flat().filter(cell => cell === 2).length : 0;
      }
      const birds = actor.birds;
      const line = world?.status === "terminated"
        ? (realm === "dream" ? "Even the clock is surprised." : "The salon is closing.")
        : birds > 1 ? "Two leads! One ticket!"
        : world?.status === "survived" ? "A splendid finish."
        : actor.plan.captions[actor.index % actor.plan.captions.length];
      if (actor.caption.textContent !== line) actor.caption.textContent = line;
      actor.caption.hidden = age < 2.2 || age > 5.7;
    }
  }
}
