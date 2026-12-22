const byId = id => document.getElementById(id);
const percentage = (n, total) => (100 * n / total).toFixed(1) + "%";
const label = (n, unit) => n + " " + unit + (n === 1 ? "" : "s");

export class Comparison {
  constructor(dream, fold) {
    this.dream = dream;
    this.fold = fold;
    this.enabled = true;
    this.readout = document.querySelector("#reality .comparison-line");
    this.legend = document.querySelector("#dream .comparison-line");
    this.legend.innerHTML = `
      <span class="extra"></span><span class="missing"></span><span class="agent"></span>`;
    this.legend.title = "Pig and agent swaps count as pig differences. Agent-only cells compare Red with empty space.";
    byId("overlay").onclick = () => {
      this.enabled = !this.enabled;
      byId("overlay").setAttribute("aria-pressed", this.enabled);
      dream.mark(this.enabled ? this.current : null, false);
    };
    const inspect = byId("inspect");
    inspect.oninput = () => this.inspectStep(Number(inspect.value));
    inspect.onpointermove = event => {
      const {left, width} = inspect.getBoundingClientRect();
      const ratio = Math.max(0, Math.min(1, (event.clientX - left) / width));
      this.inspectStep(Math.round(ratio * (this.samples.length - 1)));
    };
  }

  accept(state, reset, quiet) {
    const sync = state.mode === "synchronized";
    const diff = state.discrepancy;
    this.fold.compare(sync, diff, reset);
    if (!reset && !this.current && !diff) return;
    this.current = diff;
    this.samples = state.discrepancy_history;
    this.cells = state.reality.grid.length * state.reality.grid[0].length;
    if (reset) byId("comparison").hidden = !sync;
    if (byId("overlay").disabled === !!diff) byId("overlay").disabled = !diff;
    this.dream.mark(this.enabled ? diff : null, !reset && !quiet);
    if (reset) this.readout.hidden = !sync;
    if (this.legend.hidden === !!diff) this.legend.hidden = !diff;
    if (!sync) return;
    const text = diff
      ? `${state.reality.step ? "State discrepancy" : "Reconstruction"} · ${diff.different} / ${diff.cells} cells · ${percentage(diff.different, diff.cells)}`
      : `Comparison ended at step ${this.samples.length - 1}`;
    if (this.readout.textContent !== text) this.readout.textContent = text;
    if (diff) {
      const [extra, missing, agent] = this.legend.children;
      for (const [el, cells, name] of [[extra, diff.extra, "extra pig"],
        [missing, diff.missing, "missing pig"], [agent, diff.agent_only, "agent-only cell"]]) {
        const value = label(cells.length, name);
        if (el.textContent !== value) el.textContent = value;
      }
    }
    // A request already in flight can finish after opening Research View.
    if (byId("history").open) this.plot();
  }

  inspectStep(step) {
    const count = this.samples[step];
    const cursor = byId("cursor");
    cursor.style.left = 100 * step / Math.max(1, this.samples.length - 1) + "%";
    cursor.style.bottom = 100 * count / this.ceiling + "%";
    const inspect = byId("inspect");
    inspect.value = step;
    const text = `Step ${step} · ${count} / ${this.cells} cells · ${percentage(count, this.cells)}`;
    byId("sample").textContent = text;
    inspect.setAttribute("aria-valuetext", text);
  }

  inspect() {
    this.plot();
    byId("history").showModal();
  }

  plot() {
    const last = this.samples.length - 1;
    this.ceiling = Math.max(4, Math.ceil(Math.max(...this.samples) / 4) * 4);
    const points = this.samples.map((n, step) =>
      `${step * 1000 / Math.max(1, last)},${100 - n * 100 / this.ceiling}`);
    byId("trace").setAttribute("points", points.join(" "));
    byId("area").setAttribute("d", last ? `M0,100 L${points.join(" ")} L1000,100 Z` : "");
    byId("ceiling").textContent = this.ceiling + " cells";
    byId("latest").textContent = last || "";
    byId("alignment").textContent = this.current ? "" : `Last shared step · ${last}. The worlds are now on different steps.`;
    byId("inspect").max = last;
    this.inspectStep(last);
  }
}
