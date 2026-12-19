import type { ColorKey } from '../../shared/types';
import {
  add3,
  buildBasisFromUp,
  clamp,
  cross3,
  dot3,
  lerp,
  normalize3,
  scale3,
  smoothstep,
  sub3,
  toWorld,
  vec3,
  type Basis3,
  type Vec3,
} from '../math3d';
import type { SeededRng } from '../prng';
import type {
  BotanicalPoint,
  BotanicalQuad,
  BotanicalSegment,
  GeometryRole,
  PointTone,
} from '../types';

const STUDIO_LIGHT = normalize3(vec3(0.32, 0.78, 0.54));

export interface GeometryBuilder {
  points: BotanicalPoint[];
  segments: BotanicalSegment[];
  quads: BotanicalQuad[];
  addPoint(
    pos: Vec3,
    anchor: Vec3,
    opts: {
      size: number;
      alpha: number;
      role: GeometryRole;
      color: ColorKey;
      tone?: PointTone;
      shade?: number;
      silkAnchor?: boolean;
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
  addQuad(
    a: Vec3,
    b: Vec3,
    c: Vec3,
    d: Vec3,
    anchor: Vec3,
    opts: {
      alpha: number;
      role: GeometryRole;
      color: ColorKey;
      tone: PointTone;
      shade: number;
      growthStart: number;
      growthEnd: number;
      sway: number;
      phase: number;
    },
  ): void;
}

export function createGeometryBuilder(): GeometryBuilder {
  const points: BotanicalPoint[] = [];
  const segments: BotanicalSegment[] = [];
  const quads: BotanicalQuad[] = [];

  return {
    points,
    segments,
    quads,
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
    addQuad(a, b, c, d, anchor, opts) {
      quads.push({
        ax: a.x,
        ay: a.y,
        az: a.z,
        bx: b.x,
        by: b.y,
        bz: b.z,
        cx: c.x,
        cy: c.y,
        cz: c.z,
        dx: d.x,
        dy: d.y,
        dz: d.z,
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

/**
 * Scales stipple grain density gracefully with total bouquet stem count
 * so 1-6 stems achieve gallery macro detail while 12-14 stems stay 60 FPS.
 */
export function densityForBouquet(totalStems: number): number {
  if (totalStems <= 4) return 1.12;
  if (totalStems <= 7) return 1.0;
  if (totalStems <= 10) return 0.82;
  return 0.68;
}

export interface StemCurveInfo {
  sample(t: number): Vec3;
  tangent(t: number): Vec3;
}

/**
 * Generates a continuous shaded botanical stalk wrapped in fine stochastic green stipple
 * texture (zero ladder rings at macro zoom!), plus silk-line anchors and velvety leaves.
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
  totalStems = 6,
): StemCurveInfo {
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

  const dens = densityForBouquet(totalStems);

  // Continuous solid shaded green stalk body + sunlit spine highlight
  const segSteps = 18;
  let prev = sample(0);
  for (let i = 1; i <= segSteps; i++) {
    const t0 = (i - 1) / segSteps;
    const t1 = i / segSteps;
    const cur = sample(t1);
    const gStart = stagger + t0 * 0.34;
    const gEnd = gStart + 0.12;
    builder.addSegment(prev, cur, prev, {
      width: lerp(3.4, 2.2, t1),
      alpha: 0.78,
      role: 'stem',
      color,
      growthStart: gStart,
      growthEnd: gEnd,
      swayA: computeSwayWeight(prev.y, tie.y),
      swayB: computeSwayWeight(cur.y, tie.y),
      phase,
    });
    builder.addSegment(prev, cur, prev, {
      width: lerp(1.2, 0.85, t1),
      alpha: 0.42,
      role: 'leaf',
      color,
      growthStart: gStart,
      growthEnd: gEnd,
      swayA: computeSwayWeight(prev.y, tie.y),
      swayB: computeSwayWeight(cur.y, tie.y),
      phase,
    });
    prev = cur;
  }

  // Fine continuous stochastic stipple texture along cylindrical stem (never banded rings!)
  const stippleCount = Math.round(115 * dens);
  for (let i = 0; i < stippleCount; i++) {
    const t = clamp((i + rng.next()) / stippleCount, 0.01, 0.99);
    const center = sample(t);
    const tan = tangent(t);
    const basis = buildBasisFromUp(tan, phase + i * 1.13);
    const stemRad = lerp(0.016, 0.011, t);
    const a = rng.range(0, Math.PI * 2);
    const r = stemRad * rng.range(0.45, 1.08);
    const localN = vec3(Math.cos(a), 0, Math.sin(a));
    const worldOffset = vec3(
      (basis.right.x * localN.x + basis.forward.x * localN.z) * r,
      (basis.right.y * localN.x + basis.forward.y * localN.z) * r,
      (basis.right.z * localN.x + basis.forward.z * localN.z) * r,
    );
    const pos = add3(center, worldOffset);
    const worldN = normalize3(worldOffset);
    const ndotl = dot3(worldN, STUDIO_LIGHT);
    const shade = clamp(0.48 + 0.74 * (ndotl * 0.5 + 0.5) + rng.signed() * 0.1, 0.4, 1.26);

    builder.addPoint(pos, center, {
      size: lerp(1.35, 1.05, t) * rng.range(0.78, 1.18),
      alpha: 0.84,
      role: 'stem',
      color,
      tone: 'base',
      shade,
      silkAnchor: i % 8 === 0 && t > 0.25,
      growthStart: stagger + t * 0.34,
      growthEnd: stagger + t * 0.34 + 0.14,
      sway: computeSwayWeight(center.y, tie.y),
      phase: phase + t * 2 + i * 0.17,
    });
  }

  // Velvety shaded lanceolate leaves branching above the tie point
  for (let l = 0; l < leafCount; l++) {
    const tAttach = lerp(0.46, 0.74, leafCount === 1 ? 0.5 : l / (leafCount - 1));
    const attach = sample(tAttach);
    const dir = tangent(tAttach);
    const angle = phase * 2.1 + l * Math.PI + rng.signed() * 0.45;
    const leafBasis = buildBasisFromUp(dir, angle);
    buildLanceolateLeaf(
      builder,
      attach,
      leafBasis,
      0.27 * leafScale * rng.range(0.88, 1.14),
      0.068 * leafScale,
      tie.y,
      color,
      stagger + 0.24 + l * 0.08,
      phase + l * 1.1,
      rng,
      dens,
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
  rng: SeededRng,
  density = 1,
): void {
  const evalLeaf = (u: number, v: number): Vec3 => {
    const archY = Math.sin(v * Math.PI * 0.72) * length * 0.76;
    const reach = v * length * 0.88;
    const halfW = Math.sin(Math.pow(v, 0.78) * Math.PI) * width;
    const droop = -v * v * length * 0.24;
    const cup = -Math.abs(u) * halfW * 0.22;
    return vec3(reach, archY + droop + cup, u * halfW);
  };

  const ge = gStart + 0.24;

  // Solid shaded velvet leaf blade facets (2 strips left/right of midrib)
  const qSteps = 6;
  const grid: Vec3[][] = [];
  for (let iv = 0; iv <= qSteps; iv++) {
    const v = iv / qSteps;
    grid.push([
      toWorld(evalLeaf(-1, v), origin, basis),
      toWorld(evalLeaf(0, v), origin, basis),
      toWorld(evalLeaf(1, v), origin, basis),
    ]);
  }
  for (let iv = 0; iv < qSteps; iv++) {
    const vMid = (iv + 0.5) / qSteps;
    const rowA = grid[iv]!;
    const rowB = grid[iv + 1]!;
    for (let side = 0; side < 2; side++) {
      const a = rowA[side]!;
      const b = rowA[side + 1]!;
      const c = rowB[side + 1]!;
      const d = rowB[side]!;
      const normal = normalize3(cross3(sub3(b, a), sub3(d, a)));
      const shade = clamp(0.56 + 0.55 * Math.abs(dot3(normal, STUDIO_LIGHT)) + vMid * 0.16, 0.45, 1.22);
      builder.addQuad(a, b, c, d, origin, {
        alpha: 0.78,
        role: 'leaf',
        color,
        tone: 'base',
        shade,
        growthStart: gStart + vMid * 0.08,
        growthEnd: ge,
        sway: computeSwayWeight((a.y + c.y) * 0.5, tieY),
        phase,
      });
    }
  }

  // Fine organic botanical stipple grain over the leaf surface
  const dots = Math.max(24, Math.round(42 * density));
  for (let i = 0; i < dots; i++) {
    const v = clamp((i + rng.next()) / dots, 0.03, 0.99);
    const u = rng.signed();
    const pos = toWorld(evalLeaf(u, v), origin, basis);
    const isEdge = Math.abs(u) > 0.82 || v > 0.9;
    builder.addPoint(pos, origin, {
      size: isEdge ? 1.05 : 1.18 * rng.range(0.8, 1.15),
      alpha: isEdge ? 0.7 : 0.82,
      role: 'leaf',
      color,
      tone: isEdge ? 'bud' : 'base',
      shade: clamp(0.62 + (1 - Math.abs(u)) * 0.32 + v * 0.24 + rng.signed() * 0.1, 0.46, 1.25),
      silkAnchor: isEdge && i % 5 === 0,
      growthStart: gStart + v * 0.08,
      growthEnd: ge,
      sway: computeSwayWeight(pos.y, tieY),
      phase: phase + v * 1.4,
    });
  }
}

/**
 * Builds an unopened, sculpted velvety flower bud (olive-lime green base gently blushing
 * toward its pointed tip — signature botanical detail alongside open lilies and roses).
 */
export function buildFlowerBud(
  builder: GeometryBuilder,
  origin: Vec3,
  basis: Basis3,
  scale: number,
  tieY: number,
  color: ColorKey,
  gStart: number,
  gEnd: number,
  phase: number,
  rng: SeededRng,
  density = 1,
  blushTip = true,
): void {
  const len = 0.24 * scale;
  const maxR = 0.05 * scale;
  const qRows = 6;
  const qCols = 7;

  // Solid velvety bud shell facets
  const ringGrid: Vec3[][] = [];
  for (let r = 0; r <= qRows; r++) {
    const v = r / qRows;
    const rad = Math.sin(Math.pow(v, 0.74) * Math.PI) * maxR;
    const y = v * len;
    const row: Vec3[] = [];
    for (let c = 0; c <= qCols; c++) {
      const a = (c / qCols) * Math.PI * 2;
      const rib = 1 + 0.08 * Math.cos(a * 3);
      row.push(toWorld(vec3(Math.cos(a) * rad * rib, y, Math.sin(a) * rad * rib), origin, basis));
    }
    ringGrid.push(row);
  }

  for (let r = 0; r < qRows; r++) {
    const vMid = (r + 0.5) / qRows;
    const rowA = ringGrid[r]!;
    const rowB = ringGrid[r + 1]!;
    for (let c = 0; c < qCols; c++) {
      const a = rowA[c]!;
      const b = rowA[c + 1]!;
      const cc = rowB[c + 1]!;
      const d = rowB[c]!;
      const normal = normalize3(cross3(sub3(b, a), sub3(d, a)));
      const ndotl = dot3(normal, STUDIO_LIGHT);
      const shade = clamp(0.48 + 0.75 * (ndotl * 0.5 + 0.5), 0.42, 1.28);
      const isBlush = blushTip && vMid > 0.78;
      builder.addQuad(a, b, cc, d, origin, {
        alpha: 0.86,
        role: isBlush ? 'petal' : 'leaf',
        color,
        tone: isBlush ? 'base' : 'bud',
        shade,
        growthStart: gStart + vMid * 0.08,
        growthEnd: gEnd,
        sway: computeSwayWeight((a.y + cc.y) * 0.5, tieY),
        phase,
      });
    }
  }

  // Fine velvety stipple coat over bud
  const stippleCount = Math.round(70 * density);
  for (let i = 0; i < stippleCount; i++) {
    const v = clamp((i + rng.next()) / stippleCount, 0.04, 0.98);
    const a = rng.range(0, Math.PI * 2);
    const rad = Math.sin(Math.pow(v, 0.74) * Math.PI) * maxR * 1.03;
    const rib = 1 + 0.08 * Math.cos(a * 3);
    const y = v * len;
    const pos = toWorld(vec3(Math.cos(a) * rad * rib, y, Math.sin(a) * rad * rib), origin, basis);
    const worldN = normalize3(sub3(pos, toWorld(vec3(0, y, 0), origin, basis)));
    const shade = clamp(0.48 + 0.78 * (dot3(worldN, STUDIO_LIGHT) * 0.5 + 0.5), 0.42, 1.3);
    const isBlush = blushTip && v > 0.68 && rng.next() < (v - 0.6) * 2.1;

    builder.addPoint(pos, origin, {
      size: lerp(1.25, 0.95, v) * rng.range(0.82, 1.15),
      alpha: 0.88,
      role: isBlush ? 'petal' : 'leaf',
      color,
      tone: isBlush ? 'base' : 'bud',
      shade,
      silkAnchor: i % 10 === 0,
      growthStart: gStart + v * 0.08,
      growthEnd: gEnd,
      sway: computeSwayWeight(pos.y, tieY),
      phase: phase + v * 1.5,
    });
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
  density?: number;
  throatStrength?: number;
  edgeFrost?: number;
  freckles?: number;
  fuzz?: number;
  veinDepth?: number;
  highlightTip?: boolean;
  evalLocal(u: number, v: number): Vec3;
}

/**
 * Generates a museum-grade hybrid Velvet + Pointillist 3D botanical petal:
 * 1. Depth-sorted smooth 3D-lit velvety petal surface quads (zero confetti holes!)
 * 2. Fine organic pointillist texture, glowing chartreuse-gold throat, dark burgundy speckles,
 *    frosted ruffled margins, tight photographic edge cilia fuzz, and silk-line anchors.
 */
export function buildPetalSurface(builder: GeometryBuilder, opts: PetalSurfaceOptions): void {
  const {
    origin,
    basis,
    scale,
    tieY,
    color,
    gStart,
    gEnd,
    phase,
    uSteps,
    vSteps,
    evalLocal,
  } = opts;

  const density = opts.density ?? 1.0;
  const throatStrength = opts.throatStrength ?? 0.38;
  const edgeFrost = opts.edgeFrost ?? 0.72;
  const freckles = opts.freckles ?? 0;
  const fuzz = opts.fuzz ?? 0.58;
  const veinDepth = opts.veinDepth ?? 0.55;

  const hash = (a: number, b: number): number => {
    const s = Math.sin(a * 127.1 + b * 311.7 + phase * 74.7) * 43758.5453123;
    return s - Math.floor(s);
  };

  // 1. Solid velvety 3D-lit petal surface mesh (participates in painter's depth sort!)
  const qU = clamp(uSteps + 1, 3, 6);
  const qV = clamp(vSteps + 1, 4, 8);
  const quadGrid: Vec3[][] = [];

  for (let iv = 0; iv <= qV; iv++) {
    const v = iv / qV;
    const row: Vec3[] = [];
    for (let iu = 0; iu <= qU; iu++) {
      const u = (iu / qU) * 2 - 1;
      row.push(toWorld(evalLocal(u, v), origin, basis, scale));
    }
    quadGrid.push(row);
  }

  for (let iv = 0; iv < qV; iv++) {
    const vMid = (iv + 0.5) / qV;
    const rowA = quadGrid[iv]!;
    const rowB = quadGrid[iv + 1]!;
    for (let iu = 0; iu < qU; iu++) {
      const uMid = ((iu + 0.5) / qU) * 2 - 1;
      const absU = Math.abs(uMid);
      const a = rowA[iu]!;
      const b = rowA[iu + 1]!;
      const c = rowB[iu + 1]!;
      const d = rowB[iu]!;

      const normal = normalize3(cross3(sub3(b, a), sub3(d, a)));
      const ndotl = Math.abs(dot3(normal, STUDIO_LIGHT));
      const facingUp = clamp(normal.y * 0.5 + 0.5, 0, 1);
      const throatAO = 0.64 + 0.36 * smoothstep(0.02, 0.32, vMid);
      const veinGroove = 1 - veinDepth * 0.12 * Math.pow(Math.sin(uMid * Math.PI * 4.5), 2);
      const shade = clamp((0.46 + 0.56 * ndotl + 0.2 * facingUp) * throatAO * veinGroove, 0.4, 1.3);

      const isThroatQuad =
        throatStrength > 0.25 &&
        vMid < 0.24 * throatStrength + 0.04 &&
        absU < lerp(0.76, 0.2, vMid / Math.max(0.14, 0.28 * throatStrength));

      // Keep velvet surface quads seamless continuous pigment/throat; let the delicate
      // frosted white rim come purely from fine stipple points & tight cilia!
      const tone: PointTone = isThroatQuad ? 'throat' : 'base';
      const role: GeometryRole = isThroatQuad ? 'core' : 'petal';
      const rimLift = (absU > 0.82 || vMid > 0.88) && edgeFrost > 0.4 ? 0.1 : 0;

      const centerY = (a.y + b.y + c.y + d.y) * 0.25;
      builder.addQuad(a, b, c, d, origin, {
        alpha: 0.88,
        role,
        color,
        tone,
        shade: clamp(shade + rimLift, 0.4, 1.32),
        growthStart: gStart + vMid * 0.12,
        growthEnd: gEnd,
        sway: computeSwayWeight(centerY, tieY),
        phase,
      });
    }
  }

  // 2. Fine photographic stipple grain, dark freckles, frosted rim & tight edge cilia
  const rows = Math.max(7, Math.round(vSteps * 2.2 * density));
  const cols = Math.max(5, Math.round(uSteps * 2.2 * density));
  const eps = 0.04;

  for (let ir = 0; ir <= rows; ir++) {
    const vBase = ir / rows;
    for (let ic = 0; ic <= cols; ic++) {
      const uBase = (ic / cols) * 2 - 1;

      // Subtle organic jitter keeps dots tight onto the velvet surface (zero exploding confetti!)
      const jU = (hash(ir, ic) - 0.5) * (0.58 / cols);
      const jV = (hash(ic + 19, ir + 7) - 0.5) * (0.58 / rows);
      const u = clamp(uBase + jU, -1, 1);
      const v = clamp(vBase + jV, 0.01, 1);

      const localP = evalLocal(u, v);
      const pos = toWorld(localP, origin, basis, scale);

      const localPu = evalLocal(clamp(u + eps, -1, 1), v);
      const localPv = evalLocal(u, clamp(v + eps, 0.01, 1));
      const worldPu = toWorld(localPu, origin, basis, scale);
      const worldPv = toWorld(localPv, origin, basis, scale);
      const normal = normalize3(cross3(sub3(worldPu, pos), sub3(worldPv, pos)));

      const ndotl = Math.abs(dot3(normal, STUDIO_LIGHT));
      const facingUp = clamp(normal.y * 0.5 + 0.5, 0, 1);
      const throatAO = 0.64 + 0.36 * smoothstep(0.02, 0.34, v);
      const veinGroove = 1 - veinDepth * 0.16 * Math.pow(Math.sin(u * Math.PI * 5.5), 2) * (1 - v * 0.35);
      const microVar = (hash(ir * 3 + 5, ic * 5 + 11) - 0.5) * 0.16;
      let shade = clamp(
        (0.46 + 0.58 * ndotl + 0.22 * facingUp) * throatAO * veinGroove + microVar,
        0.38,
        1.34,
      );

      const absU = Math.abs(u);
      const isRim = absU > 0.85 || v > 0.92;
      const isThroat =
        throatStrength > 0.08 &&
        v < 0.28 * throatStrength + 0.05 &&
        absU < lerp(0.84, 0.22, v / Math.max(0.12, 0.34 * throatStrength));

      let tone: PointTone = 'base';
      let role: GeometryRole = 'petal';
      let ptSize = lerp(1.32, 1.05, v) * (0.82 + hash(ir + 31, ic + 13) * 0.38);
      let ptAlpha = lerp(0.84, 0.72, v);

      if (isThroat) {
        tone = 'throat';
        role = 'core';
        shade = clamp(shade * 1.1 + 0.1, 0.7, 1.34);
        ptSize *= 1.08;
        ptAlpha = 0.92;
      } else if (
        freckles > 0 &&
        v > 0.14 &&
        v < 0.78 &&
        absU < 0.74 &&
        hash(ir * 11 + 3, ic * 17 + 9) < freckles * 0.16 * (1 - absU * 0.5)
      ) {
        tone = 'freckle';
        shade = clamp(0.62 + hash(ir, ic + 41) * 0.35, 0.45, 0.96);
        ptSize = 1.48 + hash(ir + 7, ic) * 0.75;
        ptAlpha = 0.96;
      } else if (isRim && edgeFrost > 0.1 && opts.highlightTip !== false) {
        const edgeMix = hash(ir + 53, ic + 29);
        if (edgeMix < edgeFrost) {
          tone = 'edge';
          role = 'petalHighlight';
          shade = clamp(shade * 1.14 + 0.08, 0.78, 1.35);
          ptSize *= 1.02;
          ptAlpha = 0.9;
        }
      }

      const isSilkAnchor =
        (ic === 0 || ic === cols || ir === rows) &&
        (ir % 3 === 0 || ic % 4 === 0) &&
        v > 0.18;

      builder.addPoint(pos, origin, {
        size: ptSize,
        alpha: ptAlpha,
        role,
        color,
        tone,
        shade,
        silkAnchor: isSilkAnchor,
        growthStart: gStart + v * 0.14,
        growthEnd: gEnd,
        sway: computeSwayWeight(pos.y, tieY),
        phase: phase + v * 2.2 + absU * 0.5,
      });

      // 3. Tight velvety edge cilia halo hugging the silhouette closely (like macro flower photography!)
      if (isRim && fuzz > 0.1 && (ir + ic) % 2 === 0 && hash(ir + 71, ic + 37) < fuzz) {
        const fuzzDir = normalize3(
          add3(
            scale3(normal, 0.45),
            vec3(
              (hash(ir + 9, ic + 2) - 0.5) * 0.9,
              (hash(ir + 4, ic + 18) - 0.5) * 0.9,
              (hash(ir + 22, ic + 6) - 0.5) * 0.9,
            ),
          ),
        );
        const fuzzDist = (0.004 + hash(ir + 13, ic + 43) * 0.01) * scale;
        const fuzzPos = add3(pos, scale3(fuzzDir, fuzzDist));

        builder.addPoint(fuzzPos, origin, {
          size: 0.88 + hash(ir, ic + 61) * 0.42,
          alpha: 0.42 + hash(ir + 3, ic) * 0.26,
          role: 'petalHighlight',
          color,
          tone: 'fuzz',
          shade: 1.22,
          growthStart: gStart + v * 0.16,
          growthEnd: gEnd,
          sway: computeSwayWeight(fuzzPos.y, tieY),
          phase: phase + v * 3.1 + ic * 0.2,
        });
      }
    }
  }
}
