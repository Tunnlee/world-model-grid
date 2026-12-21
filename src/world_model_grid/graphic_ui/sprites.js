const pixelIndex = (x, y, width) => y * width + x;

function flood(width, height, seeds, accepts) {
  const seen = new Uint8Array(width * height);
  const queue = new Int32Array(seen.length);
  let end = 0;
  function add(i) {
    if (seen[i] || !accepts(i)) return;
    seen[i] = 1;
    queue[end++] = i;
  }
  seeds.forEach(add);
  for (let head = 0; head < end; head++) {
    const i = queue[head], x = i % width;
    if (x > 0) add(i - 1);
    if (x + 1 < width) add(i + 1);
    if (i >= width) add(i - width);
    if (i + width < seen.length) add(i + width);
  }
  return seen;
}

function perimeter(width, height) {
  const seeds = [];
  for (let x = 0; x < width; x++) seeds.push(x, pixelIndex(x, height - 1, width));
  for (let y = 1; y + 1 < height; y++) seeds.push(y * width, pixelIndex(width - 1, y, width));
  return seeds;
}

function crop(canvas, pixels) {
  const {width, height, data} = pixels;
  let x0 = width, y0 = height, x1 = -1, y1 = -1;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (!data[pixelIndex(x, y, width) * 4 + 3]) continue;
      x0 = Math.min(x0, x);
      x1 = Math.max(x1, x);
      y0 = Math.min(y0, y);
      y1 = Math.max(y1, y);
    }
  }
  if (x1 < x0) throw new Error("No character found in the image.");
  canvas.getContext("2d").putImageData(pixels, 0, 0);
  const out = document.createElement("canvas");
  out.width = x1 - x0 + 1;
  out.height = y1 - y0 + 1;
  out.getContext("2d").drawImage(canvas, x0, y0, out.width, out.height, 0, 0, out.width, out.height);
  return out;
}

export function cutout(source, kind) {
  const width = source.naturalWidth, height = source.naturalHeight;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d", {willReadFrequently: true});
  ctx.drawImage(source, 0, 0);
  const pixels = ctx.getImageData(0, 0, width, height);
  const {data} = pixels;
  const alpha = i => data[i * 4 + 3];
  const rgb = i => data.subarray(i * 4, i * 4 + 3);

  const border = perimeter(width, height);
  const transparent = border.filter(i => alpha(i) <= 12).length;
  if (transparent > border.length * .3) return crop(canvas, pixels);

  const isWhite = i => {
    const [r, g, b] = rgb(i);
    return Math.min(r, g, b) >= 232 && Math.max(r, g, b) - Math.min(r, g, b) <= 24;
  };
  const isDark = i => {
    const [r, g, b] = rgb(i);
    return Math.max(r, g, b) < 20;
  };
  const isLightBackground = border.filter(isWhite).length > border.length * .3;
  const isDarkBackground = border.filter(isDark).length > border.length * .6;
  if (kind === "bird" || isLightBackground || isDarkBackground) {
    const outside = flood(width, height, border, i =>
      alpha(i) <= 12 || (isDarkBackground ? isDark(i) : isWhite(i)),
    );
    outside.forEach((outsidePixel, i) => {
      if (outsidePixel) data[i * 4 + 3] = 0;
    });
  } else {
    // Keep the connected pig silhouette. Orange rays, the flag, and the icon
    // border sit outside it. Eyes, teeth, and the dark outline stay connected.
    const center = pixelIndex(Math.floor(width * .51), Math.floor(height * .58), width);
    const body = flood(width, height, [center], i => {
      const [r, g, b] = rgb(i);
      return alpha(i) > 12 && !(r > g + 10 && g > b + 10);
    });
    if (!body[center] || body.reduce((total, value) => total + value, 0) < width * height * .12) {
      throw new Error("Use a transparent, yellow, or orange background for pig sprites.");
    }
    body.forEach((inside, i) => {
      if (!inside) data[i * 4 + 3] = 0;
    });
  }
  return crop(canvas, pixels);
}

function upscaleSprite(source) {
  const width = source.naturalWidth ?? source.width;
  const height = source.naturalHeight ?? source.height;
  const scale = Math.max(1, 256 / Math.max(width, height));
  if (scale <= 1 && source instanceof HTMLCanvasElement) return source;
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  const ctx = canvas.getContext("2d");
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
  return canvas;
}

export async function loadSprite(url, kind, removeBackground) {
  const image = new Image();
  image.src = url;
  await image.decode();
  return upscaleSprite(removeBackground ? cutout(image, kind) : image);
}
