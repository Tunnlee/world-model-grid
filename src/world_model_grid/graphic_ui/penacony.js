// Presentation only. The simulation supplies lifecycle events, never animation time.
const TAU = 2 * Math.PI;
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
const threads = [
  {root: -.445, row: -.419, start: .045, end: .945, lift: -.7, curl: .78, weight: 1.16, period: 9.1},
  {root: -.409, row: -.346, start: .086, end: .881, lift: -.3, curl: 1.06, weight: .72, period: 8.4},
  {root: -.255, row: -.252, start: .029, end: .984, lift: -.3, curl: .82, weight: 1.03, period: 10.8},
  {root: -.211, row: -.168, start: .098, end: .907, lift: -.5, curl: .93, weight: .75, period: 11.5},
  {root:  .151, row:  .143, start: .086, end: .953, lift: .46, curl: 1.1, weight: .77, period: 10.4},
  {root:  .196, row:  .233, start: .048, end: .988, lift: .61, curl: .9, weight: 1.07, period: 8.7},
  {root:  .358, row:  .337, start: .032, end: .862, lift: .24, curl: .92, weight: .96, period: 11.2},
  {root:  .402, row:  .427, start: .105, end: .971, lift: .68, curl: 1.1, weight: .74, period: 9.6},
];

function clamp(value) {
  return Math.min(1, Math.max(0, value));
}

function ease(start, end, value) {
  const t = clamp((value - start) / (end - start));
  return t * t * (3 - 2 * t);
}

function gradient(ctx, x0, y0, x1, y1, stops) {
  const fill = ctx.createLinearGradient(x0, y0, x1, y1);
  for (const [at, color] of stops) fill.addColorStop(at, color);
  return fill;
}

function segment(ctx, x0, y0, x1, y1, ink, width = 1) {
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.lineTo(x1, y1);
  ctx.strokeStyle = ink;
  ctx.lineWidth = width;
  ctx.stroke();
}

function arc(ctx, radius, start, end, ink, width = 1) {
  ctx.beginPath();
  ctx.arc(0, 0, radius, start, end);
  ctx.strokeStyle = ink;
  ctx.lineWidth = width;
  ctx.stroke();
}

export function alignScenery(backdrop, threshold) {
  const observer = new ResizeObserver(() => {
    const seam = threshold.getBoundingClientRect();
    const top = seam.top + seam.height / 2 - backdrop.getBoundingClientRect().top;
    backdrop.style.setProperty("--dream-start", `${top}px`);
  });
  observer.observe(backdrop);
  observer.observe(threshold.closest(".worlds"));
}

// A continuous material coordinate. The release bends while still attached
// to the frame. Only the Memoria side undulates with the ambient clock.
function threadPoint(scene, thread, u, time, spread) {
  const release = ease(.15, .55, u);
  const freed = ease(.49, .87, u);
  const widthScale = Math.min(1, scene.width / 115);
  const pulse = time * TAU / thread.period + thread.row * 9.4;
  const bend = 13 * thread.curl * Math.sin((u - .48) * 8.4 - pulse);
  const height = (thread.root + (thread.row - thread.root) * release) * scene.height;
  const y = height + widthScale *
    (release * thread.lift * 4 + freed * spread * (thread.lift * 17 + bend));
  return [scene.width * (u - .5), y];
}

function trace(ctx, scene, thread, start, end, time, spread, offset = 0) {
  const [x, y] = threadPoint(scene, thread, start, time, spread);
  ctx.beginPath();
  ctx.moveTo(x, y + offset);
  const count = Math.max(1, Math.ceil((end - start) * 31));
  for (let i = 1; i <= count; i++) {
    const [px, py] = threadPoint(scene, thread, start + (end - start) * i / count, time, spread);
    ctx.lineTo(px, py + offset);
  }
}

function landmarkClock(ctx, scene, dream, life) {
  const r = scene.radius;
  const up = dream ? -Math.PI / 2 : Math.PI / 2;
  const down = up + Math.PI;
  const metal = gradient(ctx, -r, -r, 0, r, [
    [0, "#bda376"], [.2, "#574735"], [.45, "#162725"], [.82, "#11201e"], [1, "#47352a"],
  ]);
  const memory = ctx.createRadialGradient(0, 0, 1, 0, 0, r * 1.4);
  memory.addColorStop(0, "#233641f2");
  memory.addColorStop(.52, "#263643da");
  memory.addColorStop(1, "#111a2b00");
  ctx.beginPath();
  ctx.arc(0, 0, r * 1.025, up, down);
  ctx.closePath();
  ctx.fillStyle = dream ? memory : metal;
  ctx.fill();

  const engraving = dream
    ? gradient(ctx, 0, -r, r, r * .72, [
        [0, "#e9dec4df"], [.33, "#c6e3f0e6"], [.61, "#86b9d9a8"],
        [.81, "#c0bbdd73"], [1, "#9ca9d900"],
      ])
    : gradient(ctx, -r, -r, 0, r, [
        [0, "#f4dbaa"], [.29, "#e5c28a"], [.53, "#9b7e52"], [.71, "#dec18c"], [1, "#ae8c57"],
      ]);
  if (dream) {
    ctx.globalAlpha = .62 + .38 * life;
    arc(ctx, r, up, -.28, engraving, 1.65);
    arc(ctx, r, -.08, .38, "#aed3ec62", 1);
    arc(ctx, r, .72, down, engraving, 1.25);
  } else {
    arc(ctx, r, up, down, "#211e17", 4);
    arc(ctx, r, up, down, engraving, 1.7);
    arc(ctx, r * .946, up, down, "#ddc28b63", .82);
  }
  arc(ctx, r * .852, up, down, engraving, .77);
  arc(ctx, r * .74, up, down, dream ? "#b6cfea4e" : "#c4a57571", .65);
  for (let tick = 0; tick <= 12; tick++) {
    const angle = up + tick * Math.PI / 12;
    const x = Math.cos(angle), y = Math.sin(angle);
    const inside = r * (tick % 3 ? .65 : .59);
    segment(ctx, x * inside, y * inside, x * r * .74, y * r * .74,
      dream && tick > 3 ? "#c5deef89" : "#e9d2a8be", tick % 3 ? .65 : 1);
    if (dream && tick > 3 && tick < 10) {
      ctx.fillStyle = "#d1e6f0bd";
      ctx.fillRect(x * r * 1.05, y * r * 1.05, .9, .9);
    }
  }

  ctx.save();
  if (scene.stacked) ctx.rotate(-Math.PI / 2);
  const ink = dream ? "#d0e6ec" : "#f1dbaf";
  segment(ctx, 0, r * .105, 0, -r * .56, ink, Math.max(1.2, r * .043));
  arc(ctx, r * .076, 0, TAU, ink, 1.2);
  ctx.fillStyle = ink;
  ctx.font = `600 ${Math.max(6, Math.floor(r * .22))}px GridSans, sans-serif`;
  ctx.textAlign = "center";
  ctx.fillText("00:00", 0, r * .45);
  ctx.restore();
  ctx.globalAlpha = 1;
}

function matter(ctx, scene) {
  const w = scene.width;
  const edge = -w / 2;
  // Pair each set of engraved strands with a recessed stepped fitting.
  const bronze = gradient(ctx, edge, 0, -w * .23, 0, [
    [0, "#221e15"], [.23, "#685234"], [.42, "#9a7950"], [.54, "#5f4c35"],
    [.76, "#403526d3"], [1, "#25201800"],
  ]);
  const bevel = gradient(ctx, edge, 0, 0, 0, [
    [0, "#a37a403f"], [.2, "#efd5a5e2"], [.46, "#af885c86"],
    [.65, "#edcb92b5"], [1, "#ebd8b2bd"],
  ]);
  const engraving = gradient(ctx, edge, 0, 0, 0, [
    [0, "#221e1496"], [.22, "#997c526b"], [.51, "#443725b8"], [1, "#7d674500"],
  ]);
  for (let i = 0; i < threads.length; i += 2) {
    const [upper, lower] = threads.slice(i, i + 2);
    const top = upper.root * scene.height - 9;
    const bottom = lower.root * scene.height + 9;
    const inset = -w * (i % 4 === 0 ? .276 : .334);
    ctx.beginPath();
    ctx.moveTo(edge, top - 7);
    ctx.lineTo(edge + w * .067, top - 7);
    ctx.lineTo(edge + w * .067, top);
    ctx.lineTo(inset - w * .093, top);
    ctx.lineTo(inset, top + 7);
    ctx.lineTo(inset, bottom - 7);
    ctx.lineTo(inset - w * .093, bottom);
    ctx.lineTo(edge, bottom);
    ctx.closePath();
    ctx.fillStyle = bronze;
    ctx.fill();
    ctx.strokeStyle = bevel;
    ctx.lineWidth = .6;
    ctx.stroke();
    for (const y of [top + 4, bottom - 3]) {
      segment(ctx, edge + 2, y, inset - 5, y, "#e7cc9755", .65);
    }
  }

  for (const [i, thread] of threads.entries()) {
    trace(ctx, scene, thread, thread.start, .455, 0, 0, 1.85);
    ctx.strokeStyle = engraving;
    ctx.lineWidth = thread.weight + 2.1;
    ctx.stroke();
    trace(ctx, scene, thread, thread.start, .501, 0, 0);
    ctx.strokeStyle = bevel;
    ctx.lineWidth = thread.weight + .27;
    ctx.stroke();
    if (i % 3 === 2) continue;
    const [ax, ay] = threadPoint(scene, thread, .22, 0, 0);
    const [bx, by] = threadPoint(scene, thread, .495, 0, 0);
    const peel = (i % 2 === 0 ? -1 : 1) * Math.min(9, w * .072);
    ctx.beginPath();
    ctx.moveTo(ax, ay);
    ctx.bezierCurveTo(-w * .19, ay, -w * .056, by + peel, bx, by + peel);
    ctx.strokeStyle = gradient(ctx, ax, 0, bx, 0, [
      [0, "#edc5912a"], [.45, "#dec298a8"], [.72, "#dfd1b5a1"], [1, "#eadfcc1f"],
    ]);
    ctx.lineWidth = .76;
    ctx.stroke();
  }
  landmarkClock(ctx, scene, false, 1);
}

function membrane(ctx, scene, time, life, release) {
  const w = scene.width, h = scene.height;
  const breath = Math.sin(time * TAU / 9.6);
  const tide = Math.cos(time * TAU / 13.7 + .9);
  const top = -h * .476;
  const edge = gradient(ctx, 0, top, w * .21, -top, [
    [0, "#c5b4da00"], [.18, "#b6cdea67"], [.38, "#e2d4be8d"],
    [.56, "#c2e2edaa"], [.75, "#b8abd271"], [1, "#9cb5dc00"],
  ]);
  const veil = gradient(ctx, 0, 0, w * .31, 0, [
    [0, "#ded8cd0a"], [.24, "#e6dcc85f"], [.46, "#a5cadc3d"],
    [.68, "#c7aed65e"], [.83, "#a2c8e51a"], [1, "#95a4c700"],
  ]);
  const folds = [
    {root: .003, crown: .102, middle: .021, sweep: .107, breadth: .054},
    {root: .034, crown: .158, middle: .052, sweep: .126, breadth: .041},
    {root: .071, crown: .213, middle: .08, sweep: .171, breadth: .054},
  ];
  for (const [i, fold] of folds.entries()) {
    const x = w * fold.root;
    const crest = w * (fold.crown + breath * .023);
    const throat = w * (fold.middle + tide * .012);
    const fall = w * (fold.sweep + tide * .024);
    const thickness = w * (fold.breadth + breath * .009);
    const begin = top + h * .025 * i;
    ctx.beginPath();
    ctx.moveTo(x, begin);
    ctx.bezierCurveTo(x - 6, -h * .324, crest, -h * .173, throat, -h * .072);
    ctx.bezierCurveTo(-w * .013, h * .08, fall, h * .195, x + thickness * .12, h * .456);
    ctx.bezierCurveTo(fall + thickness, h * .223, throat + thickness, h * .14, throat + thickness * .66, -h * .072);
    ctx.bezierCurveTo(crest + thickness * 1.13, -h * .21, x + thickness, -h * .35, x, begin);
    ctx.globalAlpha = life * (.52 + release * .32 - i * .082);
    ctx.fillStyle = veil;
    ctx.fill();
    ctx.strokeStyle = edge;
    ctx.lineWidth = i === 0 ? .94 : .66;
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

function filamentGlow(ctx, scene, time, spread, strength) {
  const w = scene.width;
  const ink = gradient(ctx, 0, 0, w / 2, 0, [
    [0, "#efd4a5c9"], [.16, "#d4d9daae"], [.37, "#a6d3f0ca"],
    [.61, "#9bbcdf8c"], [.8, "#b8bbdf35"], [1, "#aab1cf00"],
  ]);

  for (const [i, thread] of threads.entries()) {
    ctx.globalAlpha = strength * (.65 + .24 * Math.sin(i * 2.3 + 1));
    trace(ctx, scene, thread, .5, thread.end, time, spread);
    ctx.strokeStyle = ink;
    ctx.lineWidth = thread.weight;
    ctx.stroke();
    if (i % 2 === 0) {
      trace(ctx, scene, thread, .56 + i * .009, thread.end - .085, time, spread, 2.3 + i % 3);
      ctx.globalAlpha *= .37;
      ctx.lineWidth = .62;
      ctx.stroke();
    }
  }
  ctx.globalAlpha = 1;
}

function echoes(ctx, scene, time, spread, strength) {
  for (const [index, period, offset] of [[1, 6.7, .11], [5, 7.7, .39], [7, 5.9, .76]]) {
    const phase = (time / period + offset) % 1;
    const thread = threads[index];
    const u = .515 + (thread.end - .54) * ease(0, 1, phase);
    const fade = Math.sin(Math.PI * phase) ** 1.55;
    ctx.globalAlpha = strength * fade * .56;
    trace(ctx, scene, thread, u - .025, u, time, spread);
    ctx.strokeStyle = gradient(ctx, 0, 0, scene.width / 2, 0, [
      [0, "#ffdeb3"], [.39, "#e3ded3"], [1, "#cfe9fa"],
    ]);
    ctx.lineWidth = 1.55;
    ctx.stroke();
    for (let mote = 0; mote < 3; mote++) {
      const off = mote * .021;
      const [x, y] = threadPoint(scene, threads[index], u + off, time, spread);
      const detached = ease(.3 + off, .72, phase);
      ctx.globalAlpha = strength * fade * detached * (.72 - mote * .17);
      ctx.fillStyle = mote === 0 ? "#ffdda9" : "#c9dfff";
      ctx.beginPath();
      ctx.arc(x, y + (mote - 1) * detached * 9, 1.05 - mote * .17, 0, TAU);
      ctx.fill();
    }
  }

  for (const [index, period, offset] of [[2, 16.8, .31], [6, 19.4, .67]]) {
    const phase = (time / period + offset) % 1;
    const u = .514 + ease(0, 1, phase) * (threads[index].end - .527);
    const [x, y] = threadPoint(scene, threads[index], u, time, spread);
    const dissolve = ease(.29, .86, phase);
    const opacity = ease(0, .09, phase) * (1 - ease(.59, 1, phase));
    const radius = 2.8 * (1 - dissolve * .67);
    ctx.globalAlpha = strength * opacity * .92;
    ctx.beginPath();
    ctx.moveTo(x - radius * (1 + dissolve * 2), y);
    ctx.quadraticCurveTo(x, y - radius, x + radius, y);
    ctx.quadraticCurveTo(x, y + radius, x - radius * (1 + dissolve * 2), y);
    ctx.fillStyle = gradient(ctx, x - 4, y, x + 4, y, [
      [0, "#c08d58"], [.47, "#efce9c"], [1, "#c7ddf5"],
    ]);
    ctx.fill();
    ctx.globalAlpha *= dissolve * .75;
    trace(ctx, scene, threads[index], Math.max(.517, u - dissolve * .22), u, time, spread);
    ctx.strokeStyle = "#c7ddf5";
    ctx.lineWidth = .75;
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

function clockRipple(ctx, scene, time, release, life, entry) {
  const cycle = (time / 11.3 + .44) % 1;
  const wave = Math.min(1, entry / 1.1);
  const t = entry < 1.1 ? wave : cycle;
  const glow = Math.sin(Math.PI * t) ** 2 * (entry < 1.1 ? .43 : .19 * ease(1.1, 1.78, entry));
  if (glow <= .005 || life <= .24) return;
  const r = scene.radius;
  ctx.beginPath();
  ctx.ellipse(0, 0, r * (1 + t * .42), r * (1.01 + t * .72), 0, -1.43, 1.43);
  ctx.strokeStyle = "#c5dff2";
  ctx.lineWidth = .8;
  ctx.globalAlpha = glow * life * release;
  ctx.stroke();
  ctx.globalAlpha = 1;
}

export function makeThreshold(canvas) {
  const ctx = canvas.getContext("2d");
  const physical = document.createElement("canvas");
  let scene;
  let raf = 0;
  let last = -Infinity;
  let entered = performance.now();
  let outcome = "running";
  let changed = entered;

  function transform(target) {
    target.setTransform(scene.scale, 0, 0, scene.scale, canvas.width / 2, canvas.height / 2);
    if (scene.stacked) target.rotate(Math.PI / 2);
  }

  function clip(target, side) {
    const half = scene.width / 2;
    target.beginPath();
    target.rect(side === "matter" ? -half : 0, -scene.height / 2, half, scene.height);
    target.clip();
  }

  function draw(now) {
    if (!scene) return;
    const terminal = outcome === "terminated";
    const still = reducedMotion.matches;
    const age = (now - changed) / 1000;
    const entry = still || terminal ? 1.55 : (now - entered) / 1000;
    const settle = terminal ? (still ? 1 : ease(0, 2, age)) : 0;
    const slowed = changed + 355 * (1 - Math.exp(-Math.max(0, age) * 2.8));
    const time = still ? 0 : (terminal ? slowed : now) / 1000;
    const release = ease(.24, .92, entry);
    const spread = .18 + .82 * ease(.49, 1.42, entry) * (1 - settle * .42);
    const strength = terminal ? 1 - settle * .78 : .14 + .86 * release;

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(physical, 0, 0);
    ctx.save();
    transform(ctx);
    clip(ctx, "dream");
    membrane(ctx, scene, time, strength, release);
    filamentGlow(ctx, scene, time, spread, strength);
    if (!still && settle < 1) {
      echoes(ctx, scene, time, spread, strength * ease(.46, .96, entry) * (1 - settle));
      clockRipple(ctx, scene, time, release, strength * (1 - settle), entry);
    }
    landmarkClock(ctx, scene, true, strength);
    ctx.restore();
  }

  function animate(now) {
    raf = 0;
    if (now - last >= 32) {
      draw(now);
      last = now;
    }
    if (outcome !== "terminated" || last < changed + 2050) schedule();
  }

  function schedule() {
    if (!raf && !reducedMotion.matches) raf = requestAnimationFrame(animate);
  }

  new ResizeObserver(() => {
    const {width, height} = canvas.getBoundingClientRect();
    if (width < 1 || height < 1) return;
    const stacked = width > height;
    const scale = Math.min(devicePixelRatio, 2);
    const cross = stacked ? height : width;
    scene = {width: cross, height: stacked ? width : height, scale, stacked, radius: Math.min(cross * .315, 43)};
    canvas.width = physical.width = Math.round(width * scale);
    canvas.height = physical.height = Math.round(height * scale);
    const target = physical.getContext("2d");
    transform(target);
    clip(target, "matter");
    matter(target, scene);
    draw(performance.now());
  }).observe(canvas);
  reducedMotion.addEventListener("change", () => {
    cancelAnimationFrame(raf);
    raf = 0;
    draw(performance.now());
    schedule();
  });
  schedule();
  return {
    update(status, reset) {
      const now = performance.now();
      const statusChanged = outcome !== status;
      if (reset) entered = now;
      if (statusChanged) changed = now;
      outcome = status;
      if (reset || statusChanged) {
        draw(now);
        schedule();
      }
    },
  };
}
