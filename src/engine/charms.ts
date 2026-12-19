import { COLOR_MAP, THEME_MAP } from '../shared/constants';
import type { BouquetCharm, BouquetLabel, ColorKey, DrawingStroke, ThemeId } from '../shared/types';
import { clamp, getBouquetVerticalAnchor, smoothstep } from './math3d';

function resolveColor(colorKey: ColorKey, themeId: ThemeId): { primary: string; highlight: string } {
  const entry = COLOR_MAP[colorKey];
  const theme = THEME_MAP[themeId];
  return theme.isLight
    ? { primary: entry.lightPrimary, highlight: entry.lightHighlight }
    : { primary: entry.darkPrimary, highlight: entry.darkHighlight };
}

/**
 * Renders user freehand strokes as luminous point-line calligraphy that sways
 * gently in sync with the bouquet and animates progressively after blooming.
 */
export function drawPointLineStrokes(
  ctx: CanvasRenderingContext2D,
  strokes: readonly DrawingStroke[],
  themeId: ThemeId,
  width: number,
  height: number,
  time: number,
  revealProgress: number,
  windX: number,
  activeStroke: DrawingStroke | null,
  zoom = 1,
): void {
  const minDim = Math.min(width, height);
  const cx = width * 0.5;
  const cy = height * getBouquetVerticalAnchor(width, height);
  const theme = THEME_MAP[themeId];
  const scaleHalf = minDim * 0.5 * zoom;

  const allStrokes: Array<{ stroke: DrawingStroke; progress: number }> = [];
  const totalCount = strokes.length;

  strokes.forEach((stroke, idx) => {
    const sliceStart = totalCount > 0 ? (idx / totalCount) * 0.72 : 0;
    const sliceEnd = sliceStart + 0.28;
    const p = smoothstep(sliceStart, sliceEnd, revealProgress);
    if (p > 0.005) {
      allStrokes.push({ stroke, progress: p });
    }
  });

  if (activeStroke && activeStroke.points.length >= 2) {
    allStrokes.push({ stroke: activeStroke, progress: 1 });
  }

  if (allStrokes.length === 0) return;

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  if (!theme.isLight) {
    ctx.globalCompositeOperation = 'lighter';
  }

  for (let sIdx = 0; sIdx < allStrokes.length; sIdx++) {
    const { stroke, progress } = allStrokes[sIdx]!;
    const pts = stroke.points;
    if (pts.length < 2) continue;

    const palette = resolveColor(stroke.color, themeId);
    const visibleCount = Math.max(2, Math.floor(pts.length * progress));
    const swayOffset = Math.sin(time * 1.4 + sIdx) * 2.4 + windX * 9;

    const toScreen = (pt: [number, number]): [number, number] => [
      cx + pt[0] * scaleHalf + swayOffset,
      cy + pt[1] * scaleHalf + Math.cos(time * 1.1 + sIdx) * 1.6,
    ];

    // Soft outer glow pass
    if (!theme.isLight) {
      ctx.beginPath();
      const first = toScreen(pts[0]!);
      ctx.moveTo(first[0], first[1]);
      for (let i = 1; i < visibleCount; i++) {
        const cur = toScreen(pts[i]!);
        ctx.lineTo(cur[0], cur[1]);
      }
      ctx.strokeStyle = palette.primary;
      ctx.globalAlpha = 0.24;
      ctx.lineWidth = stroke.size * 5.2;
      ctx.stroke();
    }

    // Crisp filament stroke
    ctx.beginPath();
    const first = toScreen(pts[0]!);
    ctx.moveTo(first[0], first[1]);
    for (let i = 1; i < visibleCount; i++) {
      const prev = toScreen(pts[i - 1]!);
      const cur = toScreen(pts[i]!);
      const midX = (prev[0] + cur[0]) * 0.5;
      const midY = (prev[1] + cur[1]) * 0.5;
      ctx.quadraticCurveTo(prev[0], prev[1], midX, midY);
    }
    const last = toScreen(pts[visibleCount - 1]!);
    ctx.lineTo(last[0], last[1]);
    ctx.strokeStyle = palette.highlight;
    ctx.globalAlpha = theme.isLight ? 0.82 : 0.88;
    ctx.lineWidth = stroke.size * 1.7;
    ctx.stroke();

    // Signature luminous point-line stipple beads along the user's stroke
    for (let i = 0; i < visibleCount; i++) {
      const [sx, sy] = toScreen(pts[i]!);
      const shimmer = 0.65 + 0.35 * Math.sin(time * 3.1 + i * 0.7 + sIdx);
      const isEnd = i === 0 || i === visibleCount - 1;
      const radius = (isEnd ? 2.4 : 1.45) * stroke.size;
      ctx.fillStyle = i % 2 === 0 ? palette.highlight : palette.primary;
      ctx.globalAlpha = (isEnd ? 0.95 : 0.72) * shimmer;
      ctx.beginPath();
      ctx.arc(sx, sy, radius, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  ctx.restore();
}

/**
 * Renders procedural glowing point-line decorative charms (heart, butterfly, star, moon, infinity, note).
 */
export function drawPointLineCharms(
  ctx: CanvasRenderingContext2D,
  charms: readonly BouquetCharm[],
  themeId: ThemeId,
  width: number,
  height: number,
  time: number,
  revealProgress: number,
  windX: number,
  zoom = 1,
): void {
  if (charms.length === 0 || revealProgress <= 0.01) return;

  const minDim = Math.min(width, height);
  const cx = width * 0.5;
  const cy = height * getBouquetVerticalAnchor(width, height);
  const theme = THEME_MAP[themeId];
  const scaleHalf = minDim * 0.5 * zoom;

  ctx.save();
  if (!theme.isLight) {
    ctx.globalCompositeOperation = 'lighter';
  }

  charms.forEach((charm, idx) => {
    const p = smoothstep(0.1 + idx * 0.05, 0.45 + idx * 0.05, revealProgress);
    if (p <= 0.01) return;

    const palette = resolveColor(charm.color, themeId);
    const bobY = Math.sin(time * 1.8 + idx * 1.4) * 5;
    const bobX = Math.cos(time * 1.2 + idx * 1.9) * 3 + windX * 12;
    const px = cx + charm.x * scaleHalf + bobX;
    const py = cy + charm.y * scaleHalf + bobY;
    const radius = minDim * 0.048 * charm.scale * p * clamp(zoom, 0.72, 1.65);

    const pts = buildCharmPoints(charm.kind, radius, time + idx * 1.7);
    if (pts.length < 2) return;

    ctx.save();
    ctx.translate(px, py);

    // Subtle luminous halo behind charm
    if (!theme.isLight) {
      const grad = ctx.createRadialGradient(0, 0, 1, 0, 0, radius * 1.6);
      grad.addColorStop(0, palette.primary);
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.globalAlpha = 0.2 * p;
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, radius * 1.6, 0, Math.PI * 2);
      ctx.fill();
    }

    // Wireframe polyline
    ctx.beginPath();
    pts.forEach(([x, y], i) => {
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.strokeStyle = palette.primary;
    ctx.globalAlpha = 0.85 * p;
    ctx.lineWidth = 1.4;
    ctx.stroke();

    // Glowing point nodes along silhouette
    for (let i = 0; i < pts.length; i += 2) {
      const [x, y] = pts[i]!;
      const twinkle = 0.72 + 0.28 * Math.sin(time * 3.4 + i + idx);
      ctx.fillStyle = i % 4 === 0 ? palette.highlight : palette.primary;
      ctx.globalAlpha = 0.92 * p * twinkle;
      ctx.beginPath();
      ctx.arc(x, y, i % 4 === 0 ? 2.1 : 1.35, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  });

  ctx.restore();
}

function buildCharmPoints(kind: BouquetCharm['kind'], r: number, time: number): Array<[number, number]> {
  const pts: Array<[number, number]> = [];

  if (kind === 'heart') {
    const steps = 32;
    for (let i = 0; i <= steps; i++) {
      const t = (i / steps) * Math.PI * 2;
      const x = 16 * Math.pow(Math.sin(t), 3);
      const y = -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t));
      pts.push([(x / 17) * r, (y / 17) * r]);
    }
    return pts;
  }

  if (kind === 'butterfly') {
    const flap = 0.62 + 0.38 * Math.abs(Math.sin(time * 4.2));
    const steps = 40;
    for (let i = 0; i <= steps; i++) {
      const t = (i / steps) * Math.PI * 2;
      const e = Math.exp(Math.cos(t)) - 2 * Math.cos(4 * t) - Math.pow(Math.sin(t / 12), 5);
      const x = Math.sin(t) * e * 0.32 * r * flap;
      const y = -Math.cos(t) * e * 0.32 * r;
      pts.push([x, y]);
    }
    return pts;
  }

  if (kind === 'star') {
    const points = 8;
    for (let i = 0; i <= points; i++) {
      const a = (i / points) * Math.PI * 2 - Math.PI / 2;
      const rad = i % 2 === 0 ? r * 1.05 : r * 0.34;
      pts.push([Math.cos(a) * rad, Math.sin(a) * rad]);
    }
    return pts;
  }

  if (kind === 'moon') {
    const outerSteps = 14;
    for (let i = 0; i <= outerSteps; i++) {
      const a = -Math.PI * 0.68 + (i / outerSteps) * Math.PI * 1.36;
      pts.push([Math.cos(a) * r * 0.9, Math.sin(a) * r * 0.9]);
    }
    for (let i = outerSteps; i >= 0; i--) {
      const a = -Math.PI * 0.56 + (i / outerSteps) * Math.PI * 1.12;
      pts.push([Math.cos(a) * r * 0.62 + r * 0.36, Math.sin(a) * r * 0.68]);
    }
    return pts;
  }

  if (kind === 'infinity') {
    const steps = 36;
    for (let i = 0; i <= steps; i++) {
      const t = (i / steps) * Math.PI * 2;
      const denom = 1 + Math.sin(t) * Math.sin(t);
      const x = (Math.cos(t) / denom) * r * 1.25;
      const y = ((Math.sin(t) * Math.cos(t)) / denom) * r * 1.25;
      pts.push([x, y]);
    }
    return pts;
  }

  // Musical eighth note
  for (let i = 0; i <= 14; i++) {
    const a = (i / 14) * Math.PI * 2;
    pts.push([-r * 0.25 + Math.cos(a) * r * 0.32, r * 0.45 + Math.sin(a) * r * 0.24]);
  }
  pts.push([r * 0.05, r * 0.42]);
  pts.push([r * 0.05, -r * 0.78]);
  pts.push([r * 0.56, -r * 0.42]);
  pts.push([r * 0.44, -r * 0.06]);
  return pts;
}

/**
 * Renders floating calligraphic text labels positioned over the bouquet canvas.
 */
export function drawFloatingLabels(
  ctx: CanvasRenderingContext2D,
  labels: readonly BouquetLabel[],
  themeId: ThemeId,
  width: number,
  height: number,
  time: number,
  revealProgress: number,
  windX: number,
  zoom = 1,
): void {
  if (labels.length === 0 || revealProgress <= 0.01) return;

  const minDim = Math.min(width, height);
  const cx = width * 0.5;
  const cy = height * getBouquetVerticalAnchor(width, height);
  const theme = THEME_MAP[themeId];
  const scaleHalf = minDim * 0.5 * zoom;

  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  labels.forEach((label, idx) => {
    const p = smoothstep(0.18 + idx * 0.08, 0.58 + idx * 0.08, revealProgress);
    if (p <= 0.01) return;

    const palette = resolveColor(label.color, themeId);
    const px = cx + label.x * scaleHalf + windX * 8;
    const py = cy + label.y * scaleHalf + Math.sin(time * 1.3 + idx * 2) * 3;
    const fontSize = clamp(minDim * 0.05 * clamp(zoom, 0.75, 1.55), 16, 44);

    if (label.font === 'handwriting') {
      ctx.font = `600 ${Math.round(fontSize * 1.24)}px "Caveat", cursive`;
    } else if (label.font === 'serif') {
      ctx.font = `italic 600 ${Math.round(fontSize)}px "Cormorant Garamond", Georgia, serif`;
    } else {
      ctx.font = `600 ${Math.round(fontSize * 0.78)}px "Plus Jakarta Sans", sans-serif`;
    }

    ctx.globalAlpha = 0.94 * p;
    if (!theme.isLight) {
      ctx.shadowColor = palette.primary;
      ctx.shadowBlur = 14;
      ctx.fillStyle = palette.highlight;
    } else {
      ctx.shadowColor = 'rgba(255,255,255,0.6)';
      ctx.shadowBlur = 4;
      ctx.fillStyle = palette.primary;
    }
    ctx.fillText(label.text, px, py);
  });

  ctx.restore();
}
