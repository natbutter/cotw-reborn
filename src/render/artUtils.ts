export type SpriteCanvas = HTMLCanvasElement;

export function hash2d(x: number, y: number, seed = 0): number {
  let h = (x * 374761393 + y * 668265263 + seed * 1442695041) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h = h ^ (h >>> 16);
  return (h >>> 0) / 4294967296;
}

export function createCanvas64(painter: (ctx: CanvasRenderingContext2D) => void): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  painter(ctx);
  return c;
}

export function drawOutlinePass(
  src: HTMLCanvasElement,
  outlineColor = '#070a10',
  thickness = 2,
): HTMLCanvasElement {
  const out = document.createElement('canvas');
  out.width = src.width;
  out.height = src.height;
  const ctx = out.getContext('2d')!;

  const sctx = src.getContext('2d')!;
  const w = src.width;
  const h = src.height;
  const img = sctx.getImageData(0, 0, w, h);
  const data = img.data;

  // Create solid silhouette mask in offscreen canvas
  const sil = document.createElement('canvas');
  sil.width = w;
  sil.height = h;
  const silCtx = sil.getContext('2d')!;
  const silImg = silCtx.createImageData(w, h);
  const r = parseInt(outlineColor.slice(1, 3), 16) || 7;
  const g = parseInt(outlineColor.slice(3, 5), 16) || 10;
  const b = parseInt(outlineColor.slice(5, 7), 16) || 16;

  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] > 28) {
      silImg.data[i] = r;
      silImg.data[i + 1] = g;
      silImg.data[i + 2] = b;
      silImg.data[i + 3] = 240;
    }
  }
  silCtx.putImageData(silImg, 0, 0);

  for (let dy = -thickness; dy <= thickness; dy++) {
    for (let dx = -thickness; dx <= thickness; dx++) {
      if (dx === 0 && dy === 0) continue;
      if (dx * dx + dy * dy > thickness * thickness + 1) continue;
      ctx.drawImage(sil, dx, dy);
    }
  }
  ctx.drawImage(src, 0, 0);
  return out;
}

export function createOutlined64(
  painter: (ctx: CanvasRenderingContext2D) => void,
  outlineColor = '#070a10',
  thickness = 2,
): HTMLCanvasElement {
  const raw = createCanvas64(painter);
  return drawOutlinePass(raw, outlineColor, thickness);
}

export function drawContactShadow(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  alpha = 0.45,
) {
  ctx.save();
  ctx.fillStyle = `rgba(4, 6, 12, ${alpha})`;
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

export function drawGlowOrb(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  innerColor: string,
  outerColor: string,
) {
  ctx.save();
  const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, radius);
  g.addColorStop(0, innerColor);
  g.addColorStop(1, outerColor);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

export function drawStoneBlock(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  base: string,
  highlight: string,
  shadow: string,
  radius = 3,
) {
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, radius);
  ctx.fillStyle = base;
  ctx.fill();
  ctx.strokeStyle = shadow;
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.strokeStyle = highlight;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(x + radius, y + 1.5);
  ctx.lineTo(x + w - radius, y + 1.5);
  ctx.stroke();
  ctx.restore();
}

export function drawMetallicBlade(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  width: number,
  lightCol: string,
  darkCol: string,
) {
  ctx.save();
  const ang = Math.atan2(y2 - y1, x2 - x1);
  const nx = -Math.sin(ang);
  const ny = Math.cos(ang);
  const len = Math.hypot(x2 - x1, y2 - y1);
  const tipX = x2 + Math.cos(ang) * (width * 1.1);
  const tipY = y2 + Math.sin(ang) * (width * 1.1);

  // Light edge
  ctx.fillStyle = lightCol;
  ctx.beginPath();
  ctx.moveTo(x1 + nx * width * 0.5, y1 + ny * width * 0.5);
  ctx.lineTo(x2 + nx * width * 0.42, y2 + ny * width * 0.42);
  ctx.lineTo(tipX, tipY);
  ctx.lineTo(x1, y1);
  ctx.closePath();
  ctx.fill();

  // Dark bevel edge
  ctx.fillStyle = darkCol;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(tipX, tipY);
  ctx.lineTo(x2 - nx * width * 0.42, y2 - ny * width * 0.42);
  ctx.lineTo(x1 - nx * width * 0.5, y1 - ny * width * 0.5);
  ctx.closePath();
  ctx.fill();

  // Central fuller glint
  if (len > 14) {
    ctx.strokeStyle = 'rgba(255,255,255,0.45)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(x1 + Math.cos(ang) * 4, y1 + Math.sin(ang) * 4);
    ctx.lineTo(x2 - Math.cos(ang) * 3, y2 - Math.sin(ang) * 3);
    ctx.stroke();
  }
  ctx.restore();
}

export function drawPoly(
  ctx: CanvasRenderingContext2D,
  pts: Array<[number, number]>,
  fill: string,
  stroke?: string,
  lineWidth = 1.5,
) {
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lineWidth;
    ctx.stroke();
  }
  ctx.restore();
}
