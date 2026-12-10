import {Scene, paintCosmos} from "./art.js";
import {loadSprite} from "./sprites.js";
import {Sound} from "./audio.js";

const byId = id => document.getElementById(id);
const ui = Object.fromEntries(
  ["play", "step", "replay", "new", "speed", "mode", "sound", "error", "summary", "seed", "mode-note"]
    .map(id => [id, byId(id)]),
);
const images = {};
const spriteSlots = ["bird", "obstacle", "obstacle-crown", "obstacle-helmet"];
const spriteLabels = ["chim", "heo thường", "heo vương miện", "heo đội mũ"];
const missingSprites = () => spriteSlots.filter(key => !images[key]);
const scenes = {
  reality: new Scene(byId("reality"), false, images),
  dream: new Scene(byId("dream"), true, images),
};
const sound = new Sound();
const arrows = ["↑", "↓", "←", "→"];
const number = new Intl.NumberFormat("vi-VN", {maximumFractionDigits: 2});
const statusLabels = {running: "Đang chạy", terminated: "Tử trận", survived: "Sống sót", cutoff: "Hết đối chiếu"};
paintCosmos(byId("cosmos"));

let state, playing = false, busy = false, timer;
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

function refreshLabels() {
  ui.play.textContent = playing ? "Ⅱ Tạm dừng" : "▶ Chạy";
  const missing = missingSprites();
  const notice = byId("missing-sprites");
  notice.hidden = !state || !missing.length;
  notice.textContent = "Thiếu ảnh " + missing.map(key => spriteLabels[spriteSlots.indexOf(key)]).join(", ") + ". Bấm Ảnh nhân vật để nạp.";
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
    if (world.status === "running" && !playing) label = "Tạm dừng";
    if (world.status === "running" && world.risk) label += " · Có rủi ro";
    if (world.status !== "running" && other.status === "running") label += key === "reality" ? " · Chờ Dream" : " · Chờ Reality";
    badge.textContent = label;
  }
}

function renderHud(key, world) {
  const positions = world.grid.flat();
  const birds = positions.filter(cell => cell === 2).length;
  const pigs = positions.filter(cell => cell === 1).length;
  const anomalies = key === "dream" && (birds !== 1 || pigs < 5 || pigs > 10)
    ? `<small>Giải mã: ${birds} chim · ${pigs} heo</small>`
    : "";
  byId(`${key}-hud`).innerHTML = `
    <div><small>Bước</small><strong>${world.step} / ${state.limit}</strong></div>
    <div><small>Action</small><strong>${arrows[world.action] ?? "—"}</strong></div>
    <div><small>Reward</small><strong>${number.format(world.reward)}</strong></div>
    <div><small>Tổng reward</small><strong>${number.format(world.total)}</strong></div>
    <progress value="${world.step}" max="${state.limit}" aria-label="Tiến độ sinh tồn"></progress>
    ${anomalies}`;
}

function display(next, reset = false) {
  const previous = state;
  const now = performance.now() / 1000;
  state = next;
  ui.seed.textContent = `Seed ${state.seed}`;
  ui.mode.value = state.mode;
  ui["mode-note"].textContent = state.mode === "independent"
    ? "Độc lập · Controller chọn action từ state của từng thế giới."
    : "Đồng bộ · Cả hai dùng action của Reality. So sánh kết thúc khi Reality hết action.";
  for (const key of Object.keys(scenes)) {
    const world = state[key];
    scenes[key].update(world, state.seed, now, reset);
    if (!reset && previous?.[key].status === "running" && world.status !== "running") {
      sound.finish(world, key === "dream");
    }
    renderHud(key, world);
  }
  ui.summary.hidden = !finished();
  if (finished()) {
    playing = false;
    const {reality, dream} = state;
    ui.summary.textContent = `Reality: ${statusLabels[reality.status]}, ${reality.step} bước, tổng reward ${number.format(reality.total)}. Dream: ${statusLabels[dream.status]}, ${dream.step} bước, tổng reward dự đoán ${number.format(dream.total)}. Chênh lệch Dream − Reality: ${dream.step - reality.step} bước, ${number.format(dream.total - reality.total)} reward.`;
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
  ui.error.textContent = `Mô phỏng gặp lỗi. ${error.message}`;
  refreshLabels();
}

async function advance() {
  if (busy || !state || missingSprites().length || finished()) return;
  busy = true;
  refreshLabels();
  try {
    display(await request("/api/step", {}));
  } catch (error) {
    stopWithError(error);
  } finally {
    busy = false;
    schedule();
    refreshLabels();
  }
}

async function reset(seed, mode = ui.mode.value) {
  if (!state || busy) return;
  playing = false;
  clearTimeout(timer);
  busy = true;
  refreshLabels();
  try {
    ui.error.hidden = true;
    display(await request("/api/reset", {seed, mode}), true);
  } catch (error) {
    stopWithError(error);
  } finally {
    busy = false;
    refreshLabels();
  }
}

function togglePlay() {
  if (!state || missingSprites().length || finished()) return;
  playing = !playing;
  schedule(0);
  refreshLabels();
}

ui.play.onclick = togglePlay;
ui.step.onclick = advance;
ui.replay.onclick = () => reset(state.seed);
ui.new.onclick = () => {
  const seed = crypto.getRandomValues(new Uint32Array(1))[0];
  reset(seed === state.seed ? (seed + 1) >>> 0 : seed);
};
ui.mode.onchange = () => reset(state.seed, ui.mode.value);
ui.speed.onchange = () => schedule();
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
    display(initial, true);
    for (const path of initial.sprites) {
      const name = path.slice(1, -"-sprite".length);
      images[name] = await loadSprite(path, name, initial.cutout_sprites.includes(path));
      refreshLabels();
    }
  } catch (error) {
    stopWithError(error);
  }
}

function animate(now) {
  const duration = Math.min(.32, interval() * .0007);
  Object.values(scenes).forEach(scene => scene.draw(now / 1000, duration));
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
        throw new Error("Chọn tệp PNG, JPG hoặc WebP.");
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
