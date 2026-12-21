import { Realm, signed } from "./cast.js";
import { Comparison } from "./research.js";
import { Fold } from "./fold.js";
import { loadSprite } from "./sprites.js";
import { chime, toggleAudio } from "./audio.js";

const $ = (id) => document.getElementById(id);
const paths = {
  eye: "M2 12Q12 -2 22 12Q12 26 2 12Z M15 12a3 3 0 1 0-6 0a3 3 0 1 0 6 0",
  chart: "M3 3v18h18 M6 15l4-5 4 3 6-8",
  layers: "M2 8 12 3 22 8 12 13Z M2 12l10 5 10-5 M2 16l10 5 10-5",
  fork: "M5 3v6q0 3 3 3h8q3 0 3 3v6M15 5l4-3 3 3M19 2v6q0 2-2 3M5 21v-4q0-3 2-4",
  dice: "M5 3h14q2 0 2 2v14q0 2-2 2H5q-2 0-2-2V5q0-2 2-2 M7 7h1 M16 7h1 M12 12h.1 M7 17h1 M16 17h1",
  picture: "M3 4h18v16H3Z M3 17l6-6 4 4 3-3 5 5 M15 8h1",
  wind: "M3 8h10a3 3 0 1 0-3-3 M2 12h17a2.5 2.5 0 1 0-2-4 M5 16h8a2.5 2.5 0 1 1-2 4",
  mute: "M3 9h4l6-5v16l-6-5H3Z M17 10l5 5m0-5-5 5",
  audio: "M3 9h4l6-5v16l-6-5H3Z M16 8q4 4 0 8M19 5q7 7 0 14",
  play: "M6 3v18l14-9Z",
  pause: "M5 4h4v16H5ZM15 4h4v16h-4Z",
  step: "M4 5v14l11-7Z M19 5v14",
  replay: "M4 10a8.5 8.5 0 1 1 .8 6M4 4v6h6",
};
function icon(el, name) {
  const fill = ["play", "pause"].includes(name) ? "currentColor" : "none";
  el.innerHTML =
    '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="' +
    fill +
    '" d="' +
    paths[name] +
    '"/></svg>';
}
document.querySelectorAll("[data-icon]").forEach((el) => icon(el, el.dataset.icon));

const panorama = new Image();
panorama.src = "/panorama.webp";
const sprites = [],
  originals = [];
const realms = ["reality", "dream"].map((id) => new Realm(id, sprites, panorama));
const fold = new Fold();
const dialog = $("sprite-dialog");
const comparison = new Comparison(realms[1], fold);
$("research").onclick = () => {
  pause();
  comparison.inspect();
};
const route = ["bird", "obstacle", "obstacle-crown", "obstacle-helmet"];
let state,
  playing = false,
  busy = false,
  pending = null,
  timer,
  speed = 1,
  seed,
  mode;
let quiet = matchMedia("(prefers-reduced-motion: reduce)").matches;
let ready = false;
const delay = () => 640 / speed;
const ended = () => state && realms.every((r) => r.state.status !== "running");

function renderControls() {
  const final = ended();
  for (const id of ["play", "step", "replay", "new"]) $(id).disabled = !ready;
  $("play").disabled = !ready || final;
  $("step").disabled = !ready || final || busy;
  const label = playing ? "Pause" : "Play";
  if ($("play").querySelector("b").textContent !== label) {
    $("play").querySelector("b").textContent = label;
    icon($("play").firstElementChild, playing ? "pause" : "play");
  }
  $("motion").setAttribute("aria-pressed", quiet);
  $("motion").title = quiet ? "Restore motion" : "Reduce motion";
  $("mode").disabled = !ready;
  $("sprites").disabled = !ready;
  if (state) realms.forEach((r) => r.report(playing, final));
}

function apply(next, reset) {
  state = next;
  seed = next.seed;
  mode = next.mode;
  if (reset) {
    $("mode").value = mode;
    $("seed").textContent = seed;
  }
  const now = performance.now();
  for (const r of realms) r.accept(next, reset, delay(), now);
  comparison.accept(next, reset, quiet);
  if (quiet && ready) draw(now);
  const final = ended();
  $("summary").hidden = !final;
  if (final) {
    playing = false;
    const { reality: a, dream: b } = next;
    $("summary").lastElementChild.textContent =
      "Steps " + signed(b.step - a.step) + "     ·     Total reward " + signed(b.total - a.total);
  }
}

async function api(path, payload) {
  const response = await fetch(
    "/api/" + path,
    payload
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        }
      : {},
  );
  if (!response.ok) throw Error("The local server returned HTTP " + response.status + ".");
  return response.json();
}

function fail(err) {
  ready = playing = false;
  $("error").hidden = false;
  $("error").querySelector("span").textContent = err.message;
  renderControls();
}

function schedule(wait = delay()) {
  clearTimeout(timer);
  if (playing && !busy) timer = setTimeout(advance, wait);
}

// Only one request may mutate the simulation. A reset always supersedes
// an in-flight result, including a previous reset. Never retry a step.
async function advance() {
  if (!ready || busy || (!pending && ended())) return;
  const reset = pending,
    start = performance.now();
  pending = null;
  busy = true;
  $("step").disabled = true;
  try {
    const next = reset ? await api("reset", reset) : await api("step", {});
    if (!pending) apply(next, !!reset);
  } catch (err) {
    if (!pending) fail(err);
  } finally {
    busy = false;
    if (pending) advance();
    else {
      renderControls();
      schedule(Math.max(0, delay() - (performance.now() - start)));
    }
  }
}

function pause() {
  playing = false;
  clearTimeout(timer);
  renderControls();
}

function reset(nextSeed, nextMode, sound) {
  pause();
  seed = nextSeed;
  mode = nextMode;
  pending = { seed, mode };
  chime(sound);
  advance();
}

function resize() {
  if (!ready) return;
  document.body.classList.toggle("quiet", quiet);
  fold.resize();
  for (const r of realms) r.resize($("view").value === "overhead");
  draw(performance.now());
}
// Keep both agents and the river on every frame. Under load, alternate
// the two slow scenic canvases. Resizes, reduced motion and endings draw both.
let previousFrame = 0, sceneFrame = 0, staggerUntil = 0;
function draw(now, continuous = false) {
  if (continuous && now - previousFrame > 22 && now - previousFrame < 150)
    staggerUntil = now + 5000;
  previousFrame = now;
  const stagger = continuous && now < staggerUntil;
  fold.draw(quiet ? 0 : now / 1000, quiet);
  realms[0].draw(now, quiet, !stagger || sceneFrame % 2 === 0);
  realms[1].draw(now, quiet, !stagger || sceneFrame % 2 === 1);
  sceneFrame++;
}
function animate(now) {
  if (ready && !quiet && !$("history").open) {
    try {
      draw(now, true);
    } catch (err) {
      fail(err);
    }
  }
  requestAnimationFrame(animate);
}

$("play").onclick = () => {
  playing = !playing;
  chime(playing ? "play" : "pause");
  renderControls();
  schedule(0);
};
$("step").onclick = () => {
  pause();
  advance();
};
$("replay").onclick = () => reset(seed, mode, "replay");
$("new").onclick = () => {
  let next;
  do next = crypto.getRandomValues(new Uint32Array(1))[0];
  while (next === seed);
  reset(next, mode, "new");
};
$("mode").onchange = (e) => reset(seed, e.target.value, "enter");
$("view").onchange = resize;
$("motion").onclick = () => {
  quiet = !quiet;
  renderControls();
  resize();
};
$("audio").onclick = () => {
  const enabled = toggleAudio();
  icon($("audio").firstElementChild, enabled ? "audio" : "mute");
  $("audio").setAttribute("aria-pressed", enabled);
  $("audio").title = enabled ? "Mute audio (M)" : "Unmute audio (M)";
};
for (const btn of document.querySelectorAll("[data-speed]"))
  btn.onclick = () => {
    speed = Number(btn.dataset.speed);
    for (const other of btn.parentNode.children) other.setAttribute("aria-pressed", btn === other);
    schedule();
  };
document.addEventListener("keydown", (e) => {
  if (
    e.ctrlKey ||
    e.altKey ||
    e.metaKey ||
    e.repeat ||
    dialog.open || $("history").open ||
    e.target.closest("input,select,textarea,[contenteditable]") ||
    (e.key === " " && e.target.closest("button"))
  )
    return;
  const id = { " ": "play", arrowright: "step", r: "replay", n: "new", m: "audio" }[e.key.toLowerCase()];
  if (id) {
    e.preventDefault();
    $(id).click();
  }
});

function refreshSprites() {
  document.querySelectorAll("#files canvas").forEach((preview, i) => {
    const sprite = sprites[i];
    const scale = 76 / Math.max(sprite.width, sprite.height);
    preview.width = Math.round(sprite.width * scale);
    preview.height = Math.round(sprite.height * scale);
    preview.getContext("2d").drawImage(sprite, 0, 0, preview.width, preview.height);
  });
  resize();
}

const edits = [0, 0, 0, 0];
["Red", "Minion Pig", "King Pig", "Helmet Pig"].forEach((name, i) => {
  const label = document.createElement("label");
  label.innerHTML =
    '<canvas aria-hidden="true"></canvas><span>' +
    name +
    '</span><input type="file" accept="image/webp,image/png,image/jpeg">';
  $("files").append(label);
  label.querySelector("input").onchange = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const url = URL.createObjectURL(file),
      version = ++edits[i];
    try {
      const sprite = await loadSprite(url, route[i], $("cutout").checked);
      if (edits[i] !== version) return;
      sprites[i] = sprite;
      $("notice").textContent = name + " updated.";
      refreshSprites();
    } catch {
      $("notice").textContent = "Could not read this sprite. Try a transparent PNG.";
    } finally {
      URL.revokeObjectURL(url);
    }
  };
});
$("restore").onclick = () => {
  sprites.splice(0, 4, ...originals);
  document.querySelectorAll("#files input").forEach((input, i) => {
    input.value = "";
    edits[i]++;
  });
  $("notice").textContent = "Default sprites restored.";
  refreshSprites();
};
$("sprites").onclick = () => {
  pause();
  refreshSprites();
  dialog.showModal();
};

async function connect() {
  $("error").hidden = true;
  renderControls();
  try {
    const next = await api("state");
    const defaults = await Promise.all(
      route.map(async (name) => {
        const url = "/" + name + "-sprite";
        if (!next.sprites.includes(url)) throw Error("Missing " + name + " image in assets/sprites/.");
        return loadSprite(url, name, next.cutout_sprites.includes(url));
      }),
    );
    await Promise.all([panorama.decode(), document.fonts.ready]);
    originals.splice(0, 4, ...defaults);
    if (!sprites.length) sprites.push(...defaults);
    apply(next, true);
    ready = true;
    resize();
    renderControls();
  } catch (err) {
    fail(err);
  }
}
$("retry").onclick = connect;
new ResizeObserver(resize).observe(document.querySelector("main"));
window.addEventListener("resize", resize);
connect();
requestAnimationFrame(animate);
