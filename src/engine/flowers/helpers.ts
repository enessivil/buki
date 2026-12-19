import type { ColorKey } from '../../shared/types';
import {
  add3,
  buildBasisFromUp,
  lerp,
  scale3,
  sub3,
  toWorld,
  vec3,
  type Basis3,
  type Vec3,
} from '../math3d';
import type { SeededRng } from '../prng';
import type { BotanicalPoint, BotanicalSegment, GeometryRole } from '../types';

export interface GeometryBuilder {
  points: BotanicalPoint[];
  segments: BotanicalSegment[];
  addPoint(
    pos: Vec3,
    anchor: Vec3,
    opts: {
      size: number;
      alpha: number;
      role: GeometryRole;
      color: ColorKey;
      growthStart: number;
      growthEnd: number;
      sway: number;
      phase: number;
    },
  ): void;
  addSegment(
    a: Vec3,
    b: Vec3,
    anchor: Vec3,
    opts: {
      width: number;
      alpha: number;
      role: GeometryRole;
      color: ColorKey;
      growthStart: number;
      growthEnd: number;
      swayA: number;
      swayB: number;
      phase: number;
    },
  ): void;
}

export function createGeometryBuilder(): GeometryBuilder {
  const points: BotanicalPoint[] = [];
  const segments: BotanicalSegment[] = [];

  return {
    points,
    segments,
    addPoint(pos, anchor, opts) {
      points.push({
        x: pos.x,
        y: pos.y,
        z: pos.z,
        anchorX: anchor.x,
        anchorY: anchor.y,
        anchorZ: anchor.z,
        ...opts,
      });
    },
    addSegment(a, b, anchor, opts) {
      segments.push({
        ax: a.x,
        ay: a.y,
        az: a.z,
        bx: b.x,
        by: b.y,
        bz: b.z,
        anchorX: anchor.x,
        anchorY: anchor.y,
        anchorZ: anchor.z,
        ...opts,
      });
    },
  };
}

/**
 * Evaluates a cubic Bézier curve at parameter t in [0, 1].
 */
export function evalCubic(p0: Vec3, p1: Vec3, p2: Vec3, p3: Vec3, t: number): Vec3 {
  const u = 1 - t;
  const uu = u * u;
  const tt = t * t;
  const uuu = uu * u;
  const ttt = tt * t;
  return {
    x: uuu * p0.x + 3 * uu * t * p1.x + 3 * u * tt * p2.x + ttt * p3.x,
    y: uuu * p0.y + 3 * uu * t * p1.y + 3 * u * tt * p2.y + ttt * p3.y,
    z: uuu * p0.z + 3 * uu * t * p1.z + 3 * u * tt * p2.z + ttt * p3.z,
  };
}

export function computeSwayWeight(y: number, tieY: number): number {
  const d = Math.max(0, y - tieY);
  return d * d * 0.62;
}

export interface StemCurveInfo {
  sample(t: number): Vec3;
  tangent(t: number): Vec3;
}

/**
 * Generates an organic curved stem passing from base through the bouquet tie
 * pinch-point up to the flower head, plus optional point-line foliage leaves.
 */
export function buildStem(
  builder: GeometryBuilder,
  base: Vec3,
  tie: Vec3,
  head: Vec3,
  color: ColorKey,
  stagger: number,
  phase: number,
  rng: SeededRng,
  leafCount = 2,
  leafScale = 1,
): StemCurveInfo {
  // Control points ensure the stem passes gracefully near the bouquet pinch tie
  const midCurve = add3(
    scale3(add3(tie, head), 0.5),
    vec3(rng.signed() * 0.055, 0.04, rng.signed() * 0.055),
  );
  const p0 = base;
  const p1 = lerpVec(base, tie, 0.72);
  const p2 = midCurve;
  const p3 = head;

  const sample = (t: number): Vec3 => evalCubic(p0, p1, p2, p3, t);
  const tangent = (t: number): Vec3 => {
    const eps = 0.015;
    const a = sample(Math.max(0, t - eps));
    const b = sample(Math.min(1, t + eps));
    return sub3(b, a);
  };

  const steps = 16;
  let prev = sample(0);
  for (let i = 1; i <= steps; i++) {
    const t0 = (i - 1) / steps;
    const t1 = i / steps;
    const cur = sample(t1);
    const gStart = stagger + t0 * 0.34;
    const gEnd = gStart + 0.12;
    builder.addSegment(prev, cur, prev, {
      width: lerp(1.5, 0.95, t1),
      alpha: lerp(0.55, 0.85, t1),
      role: 'stem',
      color,
      growthStart: gStart,
      growthEnd: gEnd,
      swayA: computeSwayWeight(prev.y, tie.y),
      swayB: computeSwayWeight(cur.y, tie.y),
      phase,
    });

    if (i % 2 === 0) {
      builder.addPoint(cur, cur, {
        size: lerp(1.3, 1.0, t1),
        alpha: 0.55,
        role: 'stem',
        color,
        growthStart: gStart,
        growthEnd: gEnd,
        sway: computeSwayWeight(cur.y, tie.y),
        phase: phase + i * 0.13,
      });
    }
    prev = cur;
  }

  // Build graceful lanceolate leaves branching above the tie point
  for (let l = 0; l < leafCount; l++) {
    const tAttach = lerp(0.46, 0.72, leafCount === 1 ? 0.5 : l / (leafCount - 1));
    const attach = sample(tAttach);
    const dir = tangent(tAttach);
    const angle = phase * 2.1 + l * Math.PI + rng.signed() * 0.45;
    const leafBasis = buildBasisFromUp(dir, angle);
    buildLanceolateLeaf(
      builder,
      attach,
      leafBasis,
      0.24 * leafScale * rng.range(0.85, 1.15),
      0.065 * leafScale,
      tie.y,
      color,
      stagger + 0.24 + l * 0.08,
      phase + l * 1.1,
    );
  }

  return { sample, tangent };
}

function lerpVec(a: Vec3, b: Vec3, t: number): Vec3 {
  return { x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t), z: lerp(a.z, b.z, t) };
}

export function buildLanceolateLeaf(
  builder: GeometryBuilder,
  origin: Vec3,
  basis: Basis3,
  length: number,
  width: number,
  tieY: number,
  color: ColorKey,
  gStart: number,
  phase: number,
): void {
  const segs = 7;
  let prevMid = origin;
  let prevL = origin;
  let prevR = origin;

  for (let i = 1; i <= segs; i++) {
    const v = i / segs;
    const archY = Math.sin(v * Math.PI * 0.72) * length * 0.78;
    const reach = v * length * 0.84;
    const halfW = Math.sin(v * Math.PI) * width;
    const droop = -v * v * length * 0.22;

    const mid = toWorld(vec3(reach, archY + droop, 0), origin, basis);
    const left = toWorld(vec3(reach, archY + droop - halfW * 0.15, halfW), origin, basis);
    const right = toWorld(vec3(reach, archY + droop - halfW * 0.15, -halfW), origin, basis);

    const s0 = computeSwayWeight(prevMid.y, tieY);
    const s1 = computeSwayWeight(mid.y, tieY);
    const ge = gStart + 0.22;

    builder.addSegment(prevMid, mid, origin, {
      width: 0.9,
      alpha: 0.65,
      role: 'leaf',
      color,
      growthStart: gStart,
      growthEnd: ge,
      swayA: s0,
      swayB: s1,
      phase,
    });
    builder.addSegment(prevL, left, origin, {
      width: 0.7,
      alpha: 0.48,
      role: 'leaf',
      color,
      growthStart: gStart,
      growthEnd: ge,
      swayA: s0,
      swayB: s1,
      phase,
    });
    builder.addSegment(prevR, right, origin, {
      width: 0.7,
      alpha: 0.48,
      role: 'leaf',
      color,
      growthStart: gStart,
      growthEnd: ge,
      swayA: s0,
      swayB: s1,
      phase,
    });

    if (i === segs || i % 2 === 0) {
      builder.addPoint(left, origin, {
        size: 1.15,
        alpha: 0.68,
        role: 'leaf',
        color,
        growthStart: gStart + 0.05,
        growthEnd: ge,
        sway: s1,
        phase: phase + v,
      });
      builder.addPoint(right, origin, {
        size: 1.15,
        alpha: 0.68,
        role: 'leaf',
        color,
        growthStart: gStart + 0.05,
        growthEnd: ge,
        sway: s1,
        phase: phase + v + 0.5,
      });
    }

    prevMid = mid;
    prevL = left;
    prevR = right;
  }
}

export interface PetalSurfaceOptions {
  origin: Vec3;
  basis: Basis3;
  scale: number;
  tieY: number;
  color: ColorKey;
  gStart: number;
  gEnd: number;
  phase: number;
  uSteps: number;
  vSteps: number;
  highlightTip?: boolean;
  evalLocal(u: number, v: number): Vec3;
}

/**
 * Generates signature point-line botanical petal mesh: delicate vein lines,
 * crisp silhouette edges, and luminous stippled points denser toward petal rims.
 */
export function buildPetalSurface(builder: GeometryBuilder, opts: PetalSurfaceOptions): void {
  const { origin, basis, scale, tieY, color, gStart, gEnd, phase, uSteps, vSteps, evalLocal } =
    opts;
  const grid: Vec3[][] = [];

  for (let iv = 0; iv <= vSteps; iv++) {
    const v = iv / vSteps;
    const row: Vec3[] = [];
    for (let iu = 0; iu <= uSteps; iu++) {
      const u = (iu / uSteps) * 2 - 1; // [-1, 1] across petal width
      row.push(toWorld(evalLocal(u, v), origin, basis, scale));
    }
    grid.push(row);
  }

  for (let iv = 0; iv < vSteps; iv++) {
    const v0 = iv / vSteps;
    const v1 = (iv + 1) / vSteps;
    const rowA = grid[iv]!;
    const rowB = grid[iv + 1]!;

    // Longitudinal veins & edges
    for (let iu = 0; iu <= uSteps; iu++) {
      const isEdge = iu === 0 || iu === uSteps;
      const isCenter = iu === Math.floor(uSteps / 2);
      if (!isEdge && !isCenter && uSteps > 4 && iu % 2 !== 0) continue;

      const a = rowA[iu]!;
      const b = rowB[iu]!;
      builder.addSegment(a, b, origin, {
        width: isEdge ? 0.95 : 0.62,
        alpha: isEdge ? lerp(0.55, 0.88, v1) : lerp(0.26, 0.48, v1),
        role: isEdge && v1 > 0.72 && opts.highlightTip !== false ? 'petalHighlight' : 'petal',
        color,
        growthStart: gStart + v0 * 0.14,
        growthEnd: gEnd,
        swayA: computeSwayWeight(a.y, tieY),
        swayB: computeSwayWeight(b.y, tieY),
        phase,
      });
    }

    // Subtle cross-latitude curve along outer petal rim
    if (iv === vSteps - 1 || iv === Math.floor(vSteps * 0.65)) {
      for (let iu = 0; iu < uSteps; iu++) {
        const a = rowB[iu]!;
        const b = rowB[iu + 1]!;
        const isTip = iv === vSteps - 1;
        builder.addSegment(a, b, origin, {
          width: isTip ? 0.95 : 0.52,
          alpha: isTip ? 0.86 : 0.34,
          role: isTip && opts.highlightTip !== false ? 'petalHighlight' : 'petal',
          color,
          growthStart: gStart + 0.12,
          growthEnd: gEnd,
          swayA: computeSwayWeight(a.y, tieY),
          swayB: computeSwayWeight(b.y, tieY),
          phase,
        });
      }
    }
  }

  // Luminous stipple points along surface & rim
  for (let iv = 1; iv <= vSteps; iv++) {
    const v = iv / vSteps;
    const row = grid[iv]!;
    for (let iu = 0; iu <= uSteps; iu++) {
      const isRim = iu === 0 || iu === uSteps || iv === vSteps;
      if (!isRim && (iv + iu) % 2 !== 0) continue;
      const p = row[iu]!;
      builder.addPoint(p, origin, {
        size: isRim ? lerp(1.35, 2.05, v) : lerp(0.95, 1.35, v),
        alpha: isRim ? lerp(0.65, 0.96, v) : lerp(0.32, 0.62, v),
        role: isRim && v > 0.66 && opts.highlightTip !== false ? 'petalHighlight' : 'petal',
        color,
        growthStart: gStart + v * 0.14,
        growthEnd: gEnd,
        sway: computeSwayWeight(p.y, tieY),
        phase: phase + v * 2.4 + iu * 0.4,
      });
    }
  }
}
