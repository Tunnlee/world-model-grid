function wash(ctx, bounds, axis, stops) {
  const light = ctx.createLinearGradient(...axis);
  for (const [offset, color] of stops) light.addColorStop(offset, color);
  ctx.fillStyle = light;
  ctx.fillRect(...bounds);
}

function stoneRecess(ctx, pad, edge) {
  const span = edge - pad;

  // The lip casts a denser shadow at the upper ledge, away from its brass reflection.
  wash(ctx, [pad, pad, span, 33], [0, pad, 0, pad + 33], [
    [0, "#090c10b0"], [.25, "#0a141851"], [1, "#12191f00"],
  ]);
  wash(ctx, [pad, pad, 15, span], [pad, 0, pad + 15, 0], [
    [0, "#12130bbc"], [.38, "#0d171541"], [1, "#0d171500"],
  ]);
  wash(ctx, [edge - 25, pad, 25, span], [edge, 0, edge - 25, 0], [
    [0, "#070a0c9d"], [.27, "#07101050"], [1, "#07101000"],
  ]);

  // Shallow amber return from the bottom sill and its reflected hotel lighting.
  wash(ctx, [pad, edge - 38, span, 38], [pad, edge, pad + 32, edge - 38], [
    [0, "#cd9c524b"], [.21, "#8b6e4232"], [1, "#6a583c00"],
  ]);
  wash(ctx, [pad - 7, edge + 1, span + 14, 6], [pad, edge + 1, edge, edge + 5], [
    [0, "#c2a4779e"], [.27, "#79603cbb"], [.55, "#68553cb3"], [1, "#29241b94"],
  ]);
}

function dreamGlass(ctx, pad, edge) {
  const span = edge - pad;
  const reflection = ctx.createRadialGradient(edge - 20, edge * .74, 2, edge - 20, edge * .74, span * .76);
  reflection.addColorStop(0, "#c58ac437");
  reflection.addColorStop(.31, "#9989d020");
  reflection.addColorStop(.76, "#8e91bc09");
  reflection.addColorStop(1, "#ba8ebe00");
  ctx.fillStyle = reflection;
  ctx.fillRect(pad, pad, span, span);

  // The front glass focuses a band of light just inside its refraction boundary.
  wash(ctx, [pad, pad, span, 20], [0, pad, 0, pad + 20], [
    [0, "#d6bdda48"], [.21, "#a8c4ee1e"], [1, "#b5c9f000"],
  ]);
  wash(ctx, [edge - 24, pad, 24, span], [edge, 0, edge - 24, 0], [
    [0, "#e8c1e950"], [.24, "#bab0e526"], [1, "#a68bd200"],
  ]);
  wash(ctx, [pad, edge - 28, span, 28], [pad, edge, pad + 33, edge - 28], [
    [0, "#cdbbe44c"], [.19, "#9a98d932"], [.66, "#627eba0b"], [1, "#94a0b700"],
  ]);

  const rim = ctx.createLinearGradient(pad, pad, edge, edge);
  rim.addColorStop(0, "#fff1d68f");
  rim.addColorStop(.22, "#a7b3e237");
  rim.addColorStop(.42, "#a7b3e20b");
  rim.addColorStop(.74, "#dab7e67b");
  rim.addColorStop(1, "#cdd2ffa9");
  ctx.strokeStyle = rim;
  ctx.lineWidth = 1.35;
  ctx.strokeRect(pad - 8, pad - 7, span + 17, span + 15);
  ctx.lineWidth = .7;
  ctx.strokeRect(pad - 13, pad - 12, span + 27, span + 25);
}

export function paintInstallationDepth(ctx, {dream, pad, edge}) {
  ctx.save();
  if (dream) {
    dreamGlass(ctx, pad, edge);
  } else {
    stoneRecess(ctx, pad, edge);
  }
  ctx.restore();
}
