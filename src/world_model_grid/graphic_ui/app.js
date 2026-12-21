import {setupComparison} from "./research.js";
import {Scene} from "./art.js";
import {LivingVeil} from "./living-veil.js";
import {CarnivalMotion} from "./carnival-motion.js";
import {ReverieMotion} from "./reverie-motion.js";
import {loadSprite} from "./sprites.js";
import {Sound} from "./audio.js";

const byId = id => document.getElementById(id);
const ui = Object.fromEntries(
  ["play", "step", "replay", "new", "speed", "mode", "projection", "sound", "error", "summary", "seed", "mode-note"]
    .map(id => [id, byId(id)]),
);
const images = {};
const spriteSlots = ["bird", "obstacle", "obstacle-crown", "obstacle-helmet"];
const spriteLabels = ["Red", "Minion Pig", "King Pig", "Helmet Pig"];
const missingSprites = () => spriteSlots.filter(key => !images[key]);
const scenes = {
  reality: new Scene(byId("reality"), false, images),
  dream: new Scene(byId("dream"), true, images),
};
const compare = setupComparison(scenes.dream);
const notes = {reality: byId("reality-note"), dream: byId("dream-note")};
const sound = new Sound();
const arrows = ["↑", "↓", "←", "→"];
const number = new Intl.NumberFormat("en-US", {maximumFractionDigits: 2});
const statusLabels = {
  running: "Running",
  terminated: "Environment terminated",
  survived: "Step limit reached",
  cutoff: "Comparison ended",
};
const predictedTermination = "Predicted termination";
const story = {
  reality: {
    welcome: "Good evening. The Reverie is expecting you.",
    new: "A fresh key awaits at the desk.",
    restart: "Your room is ready again.",
    pause: "Take a moment beneath the chandelier.",
    playing: "Mind the marble, please.",
    collision: "The last footstep echoes across the hall.",
    terminated: "The hall falls quiet. Thank you for staying.",
    survived: "The final bell rings on a completed stay.",
    cutoff: "The hall has closed for the evening.",
  },
  dream: {
    welcome: "The floor is open. The ceiling may disagree.",
    new: "A different night takes the stage.",
    restart: "Once more, from the first note.",
    pause: "The band takes five. Midnight takes forever.",
    playing: "The band is in time. The buildings are improvising.",
    terminated: "The last note lingers after the lights go down.",
    waking: "The carnival misses a beat. The lobby lights are still on.",
    survived: "The curtain falls. Midnight stays.",
    cutoff: "The orchestra leaves the last note hanging.",
  },
};
const piano = document.querySelector(".piano");
for (let i = 0; i < 17; i++) {
  const key = document.createElement("i");
  key.style.animationDelay = -i * .17 + "s";
  piano.append(key);
}
const moon = document.querySelector(".moon");
function tickMarquee(time) {
  // Update just the active key and eyelid instead of compositing 18 layers.
  const key = Math.floor(time * 6) % 24;
  if (key !== activeKey) {
    piano.children[activeKey]?.classList.remove("pressed");
    piano.children[key]?.classList.add("pressed");
    activeKey = key;
  }
  moon.classList.toggle("closed", time % 7.3 < .18);
}
let activeKey;
const dreamScenery = byId("dream-scenery");
const veil = new LivingVeil(byId("living-veil"));
const carnival = new CarnivalMotion(byId("carnival-performance"), byId("carnival-reflection"));
const reverie = new ReverieMotion(byId("reverie-chandelier"), byId("reverie-clock"), byId("reverie-reflection"));
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
let entry;
reducedMotion.addEventListener("change", () => {
  if (reducedMotion.matches) entry?.cancel();
});

let state, playing = false, busy = false, timer, arrival;
let visualTime = 0;
let lastDraw = 0;
let veilEnergy = 0;
let lastVisualTick = performance.now();

function advanceVisualClock(stamp) {
  const elapsed = Math.max(0, stamp - lastVisualTick);
  lastVisualTick = Math.max(lastVisualTick, stamp);
  // Keep deformation continuous after a suspended or stalled frame.
  visualTime += Math.min(elapsed / 1000, .05);
  return visualTime;
}
const interval = () => 650 / Number(ui.speed.value);
const finished = () => state && Object.keys(scenes).every(key => state[key].status !== "running");

async function request(path, data) {
  const response = await fetch(path, data === undefined ? undefined : {
    method: "POST",
    headers: {"Content-Type": "application/json"},
    body: JSON.stringify(data),
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error ?? response.statusText);
  return result;
}

function setText(node, value) {
  if (node.textContent !== value) node.textContent = value;
}

function refreshLabels() {
  setText(ui.play, playing ? "Ⅱ Pause" : "▶ Play");
  const missing = missingSprites();
  const notice = byId("missing-sprites");
  notice.hidden = !state || !missing.length;
  if (!notice.hidden) notice.textContent = "Missing sprites: " + missing.map(key => spriteLabels[spriteSlots.indexOf(key)]).join(", ") + ". Select Sprites to load them.";
  ui.play.disabled = !state || missing.length > 0 || finished();
  ui.step.disabled = !state || missing.length > 0 || playing || busy || finished();
  ui.replay.disabled = !state || busy;
  ui.new.disabled = !state || busy;
  ui.mode.disabled = !state || busy;
  ui.sound.setAttribute("aria-pressed", sound.enabled);
  if (!state) return;
  for (const key of Object.keys(scenes)) {
    const world = state[key];
    const other = state[key === "reality" ? "dream" : "reality"];
    const badge = byId(`${key}-status`);
    badge.dataset.state = world.status;
    let label = statusLabels[world.status];
    if (world.status === "running" && !playing) label = "Paused";
    if (world.status === "terminated" && key === "dream") label = predictedTermination;
    if (world.status === "running" && world.risk) label += " · Next step at risk";
    if (world.status !== "running" && other.status === "running") label += key === "reality" ? " · Waiting for Dream" : " · Waiting for Reality";
    setText(badge, label);
    renderNote(key, world, other);
  }
}

function renderNote(key, world, other) {
  const note = notes[key];
  if (!note) return;
  let beat = world.status;
  if (beat === "running") beat = playing ? "playing" : arrival ?? "pause";
  const cue = beat === "terminated" && key === "reality" && world.impact ? "collision"
    : beat === "terminated" && key === "dream" && other.status === "running" ? "waking" : beat;
  if (note.dataset.state !== beat) note.dataset.state = beat;
  const text = story[key][cue];
  if (note.textContent !== text) note.textContent = text;
}

const sign = value => value < 0 ? "negative" : value > 0 ? "positive" : "zero";

function renderHud(key, world) {
  const p = world.termination_probability;
  const probability = p == null ? "—" : (100 * p).toFixed(1) + "%";
  const status = world.status === "terminated" && key === "dream"
    ? predictedTermination : statusLabels[world.status];
  const hud = byId(`${key}-hud`);
  if (!hud.firstElementChild) {
    const source = key === "dream" ? "Dream latent" : "encoded environment observation";
    hud.innerHTML = `
      <div><small>Rollout<br>step</small><strong><span></span><em> / ${state.limit}</em></strong></div>
      <div><small>Action</small><strong></strong></div>
      <div><small>Immediate<br>reward</small><strong></strong></div>
      <div><small>Cumulative<br>reward</small><strong></strong></div>
      <progress max="${state.limit}" aria-label="Episode progress"></progress>
      <div class="outcome"><small>Termination status</small><b></b></div>
      <div class="forecast" title="Model M for the displayed action, from the preceding ${source}"><small>Predicted termination probability</small><b></b></div>
      <small></small>`;
  }
  const [, action, reward, total] = hud.querySelectorAll("strong");
  setText(hud.querySelector("span"), String(world.step));
  setText(action, arrows[world.action] ?? "—");
  setText(reward, world.step ? number.format(world.reward) : "—");
  setText(total, number.format(world.total));
  reward.dataset.sign = sign(world.reward);
  total.dataset.sign = sign(world.total);
  hud.querySelector("progress").value = world.step;
  setText(hud.querySelector(".outcome b"), status);
  setText(hud.querySelector(".forecast b"), probability);
  const {birds, pigs} = scenes[key];
  setText(hud.lastElementChild, `${key === "dream" ? "Decoded" : "Observed"} · ${birds.length} ${birds.length === 1 ? "bird" : "birds"} · ${pigs.length} ${pigs.length === 1 ? "pig" : "pigs"}`);
}

function display(next, opening) {
  const previous = state;
  const now = advanceVisualClock(performance.now());
  const reset = opening !== undefined;
  state = next;
  arrival = opening;
  if (reset || (state.mode === "synchronized" && !state.discrepancy)) veilEnergy = 0;
  dreamScenery.dataset.state = next.dream.status;
  if (reset) {
    entry?.cancel();
    if (!reducedMotion.matches && !economy) {
      entry = dreamScenery.animate([
        {opacity: .08},
        {opacity: .27, offset: .22},
        {opacity: 1, offset: .72},
        {opacity: 1},
      ], {duration: 1450, easing: "ease-in-out"});
    }
    ui.seed.textContent = `Seed ${state.seed}`;
    ui.mode.value = state.mode;
    ui["mode-note"].textContent = state.mode === "independent"
      ? "Independent. The Controller selects actions from each world’s state."
      : "Synchronized · Both worlds follow Reality’s actions. The river bends with the share of mismatched cells.";
  }
  for (const key of Object.keys(scenes)) {
    const world = state[key];
    scenes[key].update(world, state.seed, now, reset);
    scenes[key].canvas.closest(".world").dataset.sceneState = world.status;
    if (!reset && previous?.[key].status === "running" && world.status !== "running") {
      sound.finish(world, key === "dream");
    }
    renderHud(key, world);
  }
  compare(state, reset);
  ui.summary.hidden = !finished();
  if (finished()) {
    playing = false;
    const {reality, dream} = state;
    const dreamResult = dream.status === "terminated" ? predictedTermination : statusLabels[dream.status];
    ui.summary.textContent = `Reality: ${statusLabels[reality.status]}, ${reality.step} steps, total reward ${number.format(reality.total)}. Dream: ${dreamResult}, ${dream.step} steps, predicted total reward ${number.format(dream.total)}. Dream − Reality: ${dream.step - reality.step} steps, ${number.format(dream.total - reality.total)} reward.`;
  }
  refreshLabels();
}

function schedule(delay = interval()) {
  clearTimeout(timer);
  if (playing && !finished()) timer = setTimeout(advance, delay);
}

function stopWithError(error) {
  playing = false;
  clearTimeout(timer);
  ui.error.hidden = false;
  ui.error.textContent = `Simulation error. ${error.message}`;
  refreshLabels();
}

async function advance() {
  if (busy || !state || missingSprites().length || finished()) return;
  busy = true;
  refreshLabels();
  try {
    const next = await request("/api/step", {});
    busy = false;
    display(next);
    schedule();
  } catch (error) {
    busy = false;
    stopWithError(error);
  }
}

async function reset(seed, mode = ui.mode.value, opening = "restart") {
  if (!state || busy) return;
  playing = false;
  clearTimeout(timer);
  busy = true;
  refreshLabels();
  try {
    ui.error.hidden = true;
    display(await request("/api/reset", {seed, mode}), opening);
  } catch (error) {
    stopWithError(error);
  } finally {
    busy = false;
    refreshLabels();
  }
}

function togglePlay() {
  if (!state || missingSprites().length || finished()) return;
  arrival = undefined;
  playing = !playing;
  schedule(0);
  refreshLabels();
}

ui.play.onclick = togglePlay;
ui.step.onclick = advance;
ui.replay.onclick = () => reset(state.seed);
ui.new.onclick = () => {
  const seed = crypto.getRandomValues(new Uint32Array(1))[0];
  reset(seed === state.seed ? (seed + 1) >>> 0 : seed, ui.mode.value, "new");
};
ui.mode.onchange = () => reset(state.seed, ui.mode.value, "welcome");
ui.speed.onchange = () => schedule();
ui.projection.onchange = () => {
  document.querySelector(".stage").dataset.view = ui.projection.value;
};
ui.sound.onclick = async () => {
  await sound.toggle();
  refreshLabels();
};
document.addEventListener("keydown", event => {
  if (event.repeat || ["INPUT", "SELECT", "BUTTON"].includes(event.target.tagName)) return;
  const shortcut = {" ": ui.play, ArrowRight: ui.step, r: ui.replay, n: ui.new, m: ui.sound}[event.key];
  if (shortcut) {
    event.preventDefault();
    shortcut.click();
  }
});

async function init() {
  refreshLabels();
  try {
    const initial = await request("/api/state");
    display(initial, "welcome");
    for (const path of initial.sprites) {
      const name = path.slice(1, -"-sprite".length);
      images[name] = await loadSprite(path, name, initial.cutout_sprites.includes(path));
      refreshLabels();
    }
  } catch (error) {
    stopWithError(error);
  }
}

// Measure actual presentation intervals, including compositor cost. Prioritize
// agent movement and the river over slow background and idle sprite changes.
let lastFrame, missed = 0, frame = 0, economy = false;
function frameBudget(stamp) {
  const delta = stamp - lastFrame;
  lastFrame = stamp;
  frame++;
  if (economy || !state || document.hidden) return;
  if (delta > 22 && delta < 150) missed++;
  if (frame % 60 === 0) {
    if (missed >= 3) {
      economy = true;
      document.querySelector(".stage").classList.add("economy");
    }
    missed = 0;
  }
}

function animate(stamp) {
  frameBudget(stamp);
  const now = advanceVisualClock(stamp);
  const duration = Math.min(.32, interval() * .0007);
  scenes.reality.draw(now, duration, economy && frame % 3 !== 0);
  scenes.dream.draw(now, duration, economy && frame % 3 !== 1);
  const resting = state?.dream.status === "terminated" || state?.dream.status === "cutoff";
  const diff = state?.discrepancy;
  const energy = diff ? Math.sqrt(diff.different / diff.cells)
    : state?.mode === "independent" && !resting ? .32 : 0;
  veilEnergy += (energy - veilEnergy) * Math.min(1, (now - lastDraw) * 2.1);
  const reduced = reducedMotion.matches;
  if (economy && frame % 3 === 0) tickMarquee(reduced ? 3 : now);
  veil.draw(now, {reduced, energy: reduced ? energy : veilEnergy});
  if (!economy || frame % 2 === 0) carnival.draw(now, {reduced, resting});
  if (!economy || frame % 2 === 1) reverie.draw(stamp / 1000, reduced);
  lastDraw = now;
  requestAnimationFrame(animate);
}

const spriteDialog = byId("sprite-dialog");
const spriteError = byId("sprite-error");
byId("sprites").onclick = () => {
  if (playing) togglePlay();
  spriteError.hidden = true;
  spriteDialog.showModal();
};
byId("clear-sprites").onclick = () => {
  for (const key of spriteSlots) {
    delete images[key];
    byId(`${key}-file`).value = "";
  }
  spriteDialog.close();
  refreshLabels();
};
byId("apply-sprites").onclick = async event => {
  event.currentTarget.disabled = true;
  spriteError.hidden = true;
  try {
    const chosen = {};
    for (const key of spriteSlots) {
      const file = byId(`${key}-file`).files[0];
      if (!file) continue;
      if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) {
        throw new Error("Choose a PNG, JPEG, or WebP file.");
      }
      const url = URL.createObjectURL(file);
      try {
        chosen[key] = await loadSprite(url, key, byId("cut-background").checked);
      } finally {
        URL.revokeObjectURL(url);
      }
    }
    Object.assign(images, chosen);
    refreshLabels();
    spriteDialog.close();
  } catch (error) {
    spriteError.textContent = error.message;
    spriteError.hidden = false;
  } finally {
    byId("apply-sprites").disabled = false;
  }
};

init();
requestAnimationFrame(animate);
