const byId = id => document.getElementById(id);
const panel = byId("comparison");
const overlay = byId("overlay");
const research = byId("research");
const historyPanel = byId("history");
const inspect = byId("inspect");
const percentage = (n, total) => (100 * n / total).toFixed(1) + "%";

let samples, cellCount, ceiling;
let open = false;
let enabled = true;

function inspectStep(step) {
  const count = samples[step];
  const x = 100 * step / Math.max(1, samples.length - 1);
  const cursor = byId("cursor");
  cursor.style.left = x + "%";
  cursor.style.bottom = 100 * count / ceiling + "%";
  inspect.value = step;
  const label = `Step ${step} · ${count} / ${cellCount} cells · ${percentage(count, cellCount)}`;
  byId("sample").textContent = label;
  inspect.setAttribute("aria-valuetext", label);
}

inspect.oninput = () => inspectStep(Number(inspect.value));
inspect.onpointermove = event => {
  const {left, width} = inspect.getBoundingClientRect();
  const ratio = Math.max(0, Math.min(1, (event.clientX - left) / width));
  inspectStep(Math.round(ratio * (samples.length - 1)));
};
inspect.onpointerleave = () => inspectStep(samples.length - 1);

function plot() {
  research.setAttribute("aria-expanded", open);
  historyPanel.hidden = !open;
  if (!open) return;
  const last = samples.length - 1;
  ceiling = Math.min(cellCount, Math.max(4, Math.ceil(Math.max(...samples) / 4) * 4));
  const points = samples.map((n, step) =>
    `${step * 1000 / Math.max(1, last)},${100 - n * 100 / ceiling}`);
  byId("trace").setAttribute("points", points.join(" "));
  byId("area").setAttribute("d", last ? `M0,100 L${points.join(" ")} L1000,100 Z` : "");
  byId("ceiling").textContent = ceiling + " cells";
  byId("latest").textContent = last || "";
  inspect.max = last;
  inspectStep(last);
}

research.onclick = () => {
  open = !open;
  plot();
  if (open) historyPanel.scrollIntoView({block: "nearest"});
};

export function setupComparison(scene) {
  let current;
  function applyOverlay() {
    overlay.setAttribute("aria-pressed", enabled);
    scene.setDiscrepancy(enabled ? current : null);
  }
  overlay.onclick = () => {
    enabled = !enabled;
    applyOverlay();
  };

  return (state, reset) => {
    // Once the two steps diverge the comparison and its history are frozen.
    if (!reset && !state.discrepancy && !current) return;
    current = state.discrepancy;
    applyOverlay();
    panel.hidden = state.mode !== "synchronized";
    if (panel.hidden) {
      open = false;
      plot();
      return;
    }
    samples = state.discrepancy_history;
    cellCount = state.reality.grid.length * state.reality.grid[0].length;
    overlay.disabled = !current;
    byId("legend").hidden = !current;
    byId("percentage").textContent = current ? percentage(current.different, current.cells) : "—";
    byId("count").textContent = current
      ? `${current.different} / ${current.cells} cells${state.reality.step ? "" : " · reconstruction"}`
      : `Last shared step · ${samples.length - 1}`;
    if (current) {
      const label = (n, unit) => n + " " + unit + (n === 1 ? "" : "s");
      panel.querySelector(".extra").textContent = label(current.extra.length, "extra pig");
      panel.querySelector(".missing").textContent = label(current.missing.length, "missing pig");
      panel.querySelector(".agent").textContent = label(current.agent_only.length, "agent-only cell");
    }
    plot();
  };
}
