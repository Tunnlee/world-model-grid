// All coordinates are CSS pixels. Only backing stores know about DPR.
export function fit(canvas, w, h, options) {
  const scale = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.round(w * scale);
  canvas.height = Math.round(h * scale);
  const ctx = canvas.getContext("2d", options);
  ctx.scale(scale, scale);
  return ctx;
}

// CSS cubic-bezier timing sampled once, shared by every animated piece.
// Invert the time axis, then interpolate between adjacent samples.
function easing(x1, x2) {
  const table = new Float32Array(1025);
  for (let i = 0; i <= 1024; i++) {
    let lo = 0, hi = 1;
    for (let j = 0; j < 18; j++) {
      const t = (lo + hi) / 2, u = 1 - t;
      if (3 * u * t * (u * x1 + t * x2) + t ** 3 < i / 1024) lo = t;
      else hi = t;
    }
    table[i] = hi * hi * (3 - 2 * hi);
  }
  return progress => {
    const x = Math.max(0, Math.min(1, progress)) * 1024, i = Math.min(1023, Math.floor(x));
    return table[i] + (table[i + 1] - table[i]) * (x - i);
  };
}
export const easeInOut = easing(.42, .58), easeOut = easing(0, .58);

// Bake a tightly bounded motif in design coordinates, supersampled for
// subpixel translation and rotation. Rebuild it when the projection changes.
export function stamp(c, x, y, w, h, paint) {
  const { a, b, c: skew, d } = c.getTransform();
  const scale = Math.max(2, Math.hypot(a, b), Math.hypot(skew, d));
  const canvas = document.createElement("canvas");
  canvas.width = Math.ceil(w * scale);
  canvas.height = Math.ceil(h * scale);
  const ctx = canvas.getContext("2d");
  ctx.scale(canvas.width / w, canvas.height / h);
  ctx.translate(-x, -y);
  paint(ctx);
  return (target, dx = 0, dy = 0) => target.drawImage(canvas, x + dx, y + dy, w, h);
}

export function polygon(c, points, fill, line, width = 1) {
  c.beginPath();
  points.forEach(([x, y]) => c.lineTo(x, y));
  c.closePath();
  if (fill) {
    c.fillStyle = fill;
    c.fill();
  }
  if (line) {
    c.strokeStyle = line;
    c.lineWidth = width;
    c.stroke();
  }
}

export function oval(c, x, y, rx, ry, fill, line, width = 1) {
  c.beginPath();
  c.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  if (fill) {
    c.fillStyle = fill;
    c.fill();
  }
  if (line) {
    c.strokeStyle = line;
    c.lineWidth = width;
    c.stroke();
  }
}

export function gradient(c, x, y, dx, dy, ...stops) {
  const paint = c.createLinearGradient(x, y, x + dx, y + dy);
  stops.forEach((s, i) => paint.addColorStop(i / (stops.length - 1), s));
  return paint;
}

export function glow(c, x, y, r, color, aspect = 1) {
  const light = c.createRadialGradient(x, y, 0, x, y, r);
  light.addColorStop(0, color);
  light.addColorStop(1, color.slice(0, 7) + "00");
  c.save();
  c.translate(x, y);
  c.scale(1, aspect);
  c.translate(-x, -y);
  c.fillStyle = light;
  c.fillRect(x - r, y - r, r * 2, r * 2);
  c.restore();
}

export function spark(c, x, y, r, color) {
  // These paths account for hundreds of short-lived arrays per frame.
  const a = r * .13, b = r * .18, d = r * .7;
  c.beginPath();
  c.moveTo(x, y - r);
  c.lineTo(x + a, y - b);
  c.lineTo(x + d, y);
  c.lineTo(x + a, y + b);
  c.lineTo(x, y + r);
  c.lineTo(x - a, y + b);
  c.lineTo(x - d, y);
  c.lineTo(x - a, y - b);
  c.closePath();
  c.fillStyle = color;
  c.fill();
}

export function hash(n) {
  n = Math.imul(n ^ (n >>> 16), 0x7feb352d);
  n = Math.imul(n ^ (n >>> 15), 0x846ca68b);
  return (n ^ (n >>> 16)) >>> 0;
}

export function project(w, h, dream, overhead) {
  const width = Math.min(w * (overhead ? 0.75 : 0.753), h * (overhead ? 0.75 : 0.815));
  const depth = width * (overhead ? 1 : 0.66);
  const center = w * (dream ? 0.514 : 0.486);
  const bottom = h * (overhead ? 0.905 : 0.887);
  const taper = overhead ? 0 : 0.222;
  function point(col, row) {
    const v = row / 8;
    const scale = (1 - taper) / (1 - taper * v);
    return [center + (col / 8 - 0.5) * width * scale, bottom - depth * (1 - v * scale)];
  }
  function cell(key) {
    const col = key % 8,
      row = Math.floor(key / 8);
    const [x, y] = point(col + 0.5, row + 0.5);
    const size = point(col + 1, row + 0.5)[0] - point(col, row + 0.5)[0];
    const rise = point(col, row + 1)[1] - point(col, row)[1];
    return { x, y, size: Math.min(size, rise * 1.36), foot: y + rise * 0.355 };
  }
  return { point, cell, center, bottom, width, depth, overhead };
}

// Cached once per projection. The rim, inlay and feet use the same homography.
export function table(c, projection, dream, panorama) {
  const { point, center, bottom, width, depth, overhead } = projection;
  const top = bottom - depth,
    unit = width / 500;
  const rim = dream ? "#ffde98" : "#ffd391";
  const jewel = dream ? "#9af6ff" : "#72ddcd";
  const metal = gradient(
    c,
    center - width * 0.55,
    0,
    width * 1.1,
    0,
    "#70412b",
    "#ffc170",
    "#744327",
    "#ffe9a6",
    "#9a5b35",
    "#fff6b2",
    "#965637",
    "#ffbf6b",
    "#573222",
  );
  function rect(x, y, u, v) {
    return [point(x, y), point(u, y), point(u, v), point(x, v)];
  }
  function frame(p) {
    return rect(-p, -p, 8 + p, 8 + p);
  }

  if (!overhead) {
    // A broad cast shadow, with a tighter contact band for the heavy stone.
    glow(c, center + (dream ? 9 : -9) * unit, bottom + 41 * unit,
      width * .70, dream ? "#100820c4" : "#03080df2", .155);
    oval(c, center, bottom + (dream ? 45 : 33) * unit,
      width * .51, (dream ? 16 : 10) * unit, dream ? "#25163877" : "#040914b8");
  }
  glow(c, center, bottom + 24 * unit, width * 0.68, dream ? "#8b70ffaf" : "#000000fe", 0.132);
  if (dream) {
    // A cut crystal suspended above the canal, with a second image underneath.
    for (let i = 0; i < 25; i++) {
      const x = center + ((i - 12) * width) / 24;
      glow(c, x, bottom + 28 * unit, 13 * unit, i % 3 ? "#9d7bff88" : "#ffcafa99", 2.6);
    }
    oval(c, center, bottom + 39 * unit, width * 0.38, 13 * unit, null, "#e3baff77");
  }
  const face = frame(0.212);
  const lip = (overhead ? 7 : 21) * unit;
  const edge = (n, i) => [face[i][0], face[i][1] + n * lip];
  for (let i = 1; i <= 3; i++) {
    const j = (i + 1) % 4;
    polygon(
      c,
      [edge(0, i), edge(0, j), edge(1, j), edge(1, i)],
      dream
        ? gradient(c, 0, bottom, 0, lip, "#edb4ff", "#554286", "#1a1e55", "#94e6ff")
        : gradient(c, 0, bottom, 0, lip, "#70422b", "#1c2b2c", "#071b23", "#482822"),
      metal,
      2 * unit,
    );
  }
  for (let i = 0; i < 32; i++) {
    const x = edge(0, 3)[0] + ((edge(0, 2)[0] - edge(0, 3)[0]) * i) / 32;
    const dx = (edge(0, 2)[0] - edge(0, 3)[0]) / 32,
      y = edge(0, 3)[1];
    if (dream) {
      polygon(
        c,
        [
          [x, y],
          [x + dx, y],
          [x + dx / 2, y + lip * (i % 4 ? 1 : 1.44)],
        ],
        i % 2 ? "#94dcff40" : "#fad1ff4a",
        "#e7caff77",
        0.75,
      );
    } else {
      c.fillStyle = metal;
      c.fillRect(x, y, 1.6 * unit, lip);
      if (!(i % 4)) c.fillRect(x - 4 * unit, y, 9 * unit, lip);
    }
  }
  polygon(c, face, metal, rim, 1.5 * unit);
  // Reflected light from the chandeliers and the moving sky above Golden Hour.
  for (const sign of [-1, 1]) {
    const x = center + sign * width * .32;
    glow(c, x, face[2][1] + lip * .45, width * .17, dream ? "#c3ffffad" : "#ffdc9caa", .22);
    glow(c, x, face[1][1], width * .15, dream ? "#ffe3f992" : "#ffebae90", .22);
  }
  polygon(c, frame(0.173), dream ? "#332656" : "#142529", "#331e1b", 2 * unit);
  polygon(c, frame(0.1), metal, rim, unit);
  polygon(c, frame(0.065), dream ? "#73699d" : "#051b22", "#151429", 1.4 * unit);
  const stone = dream
    ? ["#705891", "#424778", "#566b98", "#423867"]
    : ["#15414a", "#0a2430", "#123942", "#091e2a"];
  for (let row = 0; row < 8; row++) {
    for (let col = 0; col < 8; col++) {
      const odd = (row + col) % 2,
        cell = rect(col, row, col + 1, row + 1);
      const facet = gradient(c, ...cell[0], 0, cell[3][1] - cell[0][1], stone[odd], stone[odd + 2]);
      polygon(c, cell, facet, dream ? "#ffdcfb92" : "#d8b37696", 1.1 * unit);
      polygon(
        c,
        [cell[0], cell[1], point(col + 1, row + 0.045), point(col, row + 0.045)],
        dream ? "#efffff28" : "#090e18a6",
      );
      const [x, y] = point(col + 0.5, row + 0.5);
      if (!dream) {
        // Branching mineral veins with no runtime randomness.
        for (let i = 0; i < 15; i++) {
          let u = hash(551 * row + col * 33 + i) / 2 ** 32,
            v = hash(i + col * 35) / 2 ** 32;
          c.beginPath();
          c.moveTo(...point(col + u, row + v));
          for (let n = 0; n < 6; n++) {
            u += 0.036;
            v += ((hash(n + i * 54 + row * 954) % 11) - 3) * 0.016;
            if (u > 1 || v < 0 || v > 1) break;
            c.lineTo(...point(col + u, row + v));
          }
          c.strokeStyle = "#a4efff15";
          c.lineWidth = unit * 0.7;
          c.stroke();
        }
      } else {
        glow(c, x, y, 26 * unit, "#d6faff1c", 0.75);
      }
    }
  }
  c.save();
  polygon(c, frame(0));
  c.clip();
  c.globalCompositeOperation = "screen";
  c.globalAlpha = dream ? 0.31 : 0.12;
  const half = panorama.width / 2;
  c.translate(center, top + depth);
  c.scale(1, -1);
  c.drawImage(panorama, dream ? half : 0, 0, half, panorama.height * 0.7, -width / 2, 0, width, depth);
  c.restore();
  for (let i = 0; i <= 8; i++) {
    for (let j = 0; j <= 8; j++) {
      const [x, y] = point(i, j);
      spark(c, x, y, (dream ? 3.6 : 2.1) * unit, dream ? "#fff8f9" : "#ffe5ae");
    }
    if (overhead && i < 8) {
      c.fillStyle = "#fff5d9";
      c.font = "bold " + Math.max(10, 13 * unit) + "px Grid";
      c.textAlign = "center";
      c.textBaseline = "middle";
      for (const [x, y] of [point(i + 0.5, -0.45), point(-0.45, i + 0.5)]) {
        oval(c, x, y, Math.max(8, 10 * unit), Math.max(8, 10 * unit), "#091427e8");
        c.fillStyle = "#fff5d9";
        c.fillText(i, x, y);
      }
    }
  }
  for (const [x, y] of frame(0.148)) {
    oval(c, x, y, 8 * unit, 6 * unit, metal, rim);
    oval(c, x, y, 5 * unit, 3.5 * unit, dream ? "#c052bf" : "#166558", jewel);
    spark(c, x - 2 * unit, y - unit, 3 * unit, "#ffffff");
  }
  if (!overhead) {
    const y = edge(0.54, 3)[1];
    c.save();
    c.translate(center, y);
    c.scale(unit, unit);
    for (let i = -2; i <= 2; i++) {
      const x = i * 25,
        r = i === 0 ? 17 : 7;
      polygon(
        c,
        [
          [x - r * 1.5, 0],
          [x, -r],
          [x + r * 1.5, 0],
          [x, r],
        ],
        "#17202e",
        rim,
        1.5,
      );
      spark(c, x, 0, r * 0.76, jewel);
    }
    c.restore();
  }
}
