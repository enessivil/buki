import { buildBasisFromUp, toWorld, vec3 } from '../math3d';
import type { SeededRng } from '../prng';
import type { StemPlacement } from '../types';
import {
  buildFlowerBud,
  buildPetalSurface,
  buildStem,
  computeSwayWeight,
  densityForBouquet,
  type GeometryBuilder,
} from './helpers';

/**
 * Zambak (Stargazer Oriental Lily) — sculpted 3D velvet pointillist tribute to Lily Point-Lines:
 * 6 broad ruffled recurved tepals with luminous chartreuse-gold throat, dark burgundy organic
 * speckles, frosted fuzzy margins, 6 arched lime stamens with terracotta pollen anthers,
 * and an unopened olive-green side bud.
 */
export function buildLily(
  builder: GeometryBuilder,
  placement: StemPlacement,
  rng: SeededRng,
): void {
  const { base, tie, head, headBasis, color, scale, stagger, phase, total } = placement;
  const dens = densityForBouquet(total);

  const curve = buildStem(builder, base, tie, head, color, stagger, phase, rng, 2, 1.08, total);

  const gStart = stagger + 0.28;
  const gEnd = Math.min(0.98, gStart + 0.45);
  const baseAngle = rng.range(0, Math.PI * 2);

  // 2 alternating star whorls (3 inner + 3 outer broad undulating tepals)
  for (let whorl = 0; whorl < 2; whorl++) {
    const count = 3;
    const offset = whorl * (Math.PI / 3);
    const lenMul = whorl === 0 ? 1.06 : 0.98;
    const widthMul = whorl === 0 ? 1.08 : 0.96;

    for (let i = 0; i < count; i++) {
      const theta = baseAngle + offset + (i * Math.PI * 2) / count;
      const cosT = Math.cos(theta);
      const sinT = Math.sin(theta);
      const perpX = -sinT;
      const perpZ = cosT;

      buildPetalSurface(builder, {
        origin: head,
        basis: headBasis,
        scale,
        tieY: tie.y,
        color,
        gStart: gStart + whorl * 0.05,
        gEnd,
        phase: phase + i * 0.8 + whorl,
        uSteps: 5,
        vSteps: 7,
        density: dens * 1.08,
        throatStrength: 0.95,
        edgeFrost: 0.88,
        freckles: 0.95,
        fuzz: 0.82,
        veinDepth: 0.72,
        evalLocal(u, v) {
          // Trumpet flare + sculpted mid-arch + graceful outward recurve at the pointed tip
          const r = (0.025 + Math.pow(v, 0.85) * 0.37) * lenMul;
          const archY = Math.sin(v * Math.PI * 0.76) * 0.23 - Math.pow(v, 2.9) * 0.145;
          // Broad pointed Oriental lily blade with subtle organic margin ruffle
          const width = Math.sin(Math.pow(v, 0.62) * Math.PI) * 0.128 * widthMul;
          const edgeRuffle = Math.sin(v * Math.PI * 4.5 + i * 1.4) * 0.014 * u * u * Math.sin(v * Math.PI);
          // Characteristic recessed central midrib groove & cupped lateral wings
          const midrib = -Math.exp(-u * u * 7) * 0.018 * Math.sin(v * Math.PI);
          const cup = (1 - u * u) * 0.024 * Math.sin(v * Math.PI);
          return vec3(
            cosT * r + perpX * u * width,
            archY + cup + midrib + edgeRuffle,
            sinT * r + perpZ * u * width,
          );
        },
      });
    }
  }

  // 6 dramatic arching pale-lime stamens tipped with thick velvety terracotta pollen anthers
  for (let s = 0; s < 6; s++) {
    const a = baseAngle + (s / 6) * Math.PI * 2 + 0.28;
    const cosA = Math.cos(a);
    const sinA = Math.sin(a);
    let prev = toWorld(vec3(0, 0.02, 0), head, headBasis, scale);

    const filSteps = 9;
    for (let k = 1; k <= filSteps; k++) {
      const v = k / filSteps;
      const r = v * 0.165;
      const y = 0.025 + Math.sin(v * Math.PI * 0.68) * 0.23 + v * 0.04;
      const cur = toWorld(vec3(cosA * r, y, sinA * r), head, headBasis, scale);

      if (k % 2 === 1) {
        builder.addSegment(prev, cur, head, {
          width: 0.75,
          alpha: 0.55,
          role: 'core',
          color: 'gold',
          growthStart: gStart + 0.12,
          growthEnd: gEnd,
          swayA: computeSwayWeight(prev.y, tie.y),
          swayB: computeSwayWeight(cur.y, tie.y),
          phase: phase + s * 0.3,
        });
      }

      builder.addPoint(cur, head, {
        size: 1.25,
        alpha: 0.88,
        role: 'core',
        color: 'gold',
        tone: 'throat',
        shade: 1.08,
        growthStart: gStart + 0.12 + v * 0.05,
        growthEnd: gEnd,
        sway: computeSwayWeight(cur.y, tie.y),
        phase: phase + s * 0.3 + v,
      });
      prev = cur;
    }

    // Thick velvety oblong terracotta-saffron pollen anther at filament tip
    const perpX = -sinA;
    const perpZ = cosA;
    for (let p = -3; p <= 3; p++) {
      const f = p / 3;
      const antherPos = toWorld(
        vec3(
          cosA * 0.165 + perpX * f * 0.026,
          0.255 + (1 - f * f) * 0.008,
          sinA * 0.165 + perpZ * f * 0.026,
        ),
        head,
        headBasis,
        scale,
      );
      builder.addPoint(antherPos, head, {
        size: 2.15 - Math.abs(f) * 0.55,
        alpha: 0.96,
        role: 'core',
        color: 'sunset',
        tone: 'anther',
        shade: 0.92 + (1 - Math.abs(f)) * 0.28,
        growthStart: gStart + 0.18,
        growthEnd: gEnd,
        sway: computeSwayWeight(antherPos.y, tie.y),
        phase: phase + s * 0.9 + f,
      });
    }
  }

  // Central green pistil rising through the stamen ring
  for (let k = 1; k <= 7; k++) {
    const v = k / 7;
    const pt = toWorld(vec3(0.012 * v, 0.03 + v * 0.26, 0.01 * v), head, headBasis, scale);
    builder.addPoint(pt, head, {
      size: k === 7 ? 2.3 : 1.3,
      alpha: 0.92,
      role: 'leaf',
      color,
      tone: 'throat',
      shade: 1.12,
      growthStart: gStart + 0.14,
      growthEnd: gEnd,
      sway: computeSwayWeight(pt.y, tie.y),
      phase,
    });
  }

  // Sculpted unopened olive-lime side bud rising just off the upper stem
  const budAnchor = curve.sample(0.84);
  const budDir = vec3(
    headBasis.right.x * 0.42 + headBasis.up.x * 0.9,
    headBasis.right.y * 0.42 + headBasis.up.y * 0.9,
    headBasis.right.z * 0.42 + headBasis.up.z * 0.9,
  );
  const budBasis = buildBasisFromUp(budDir, phase + 0.9);
  const budOrigin = toWorld(vec3(0, 0.08 * scale, 0), budAnchor, budBasis);
  builder.addSegment(budAnchor, budOrigin, budAnchor, {
    width: 1.0,
    alpha: 0.55,
    role: 'stem',
    color,
    growthStart: gStart - 0.05,
    growthEnd: gEnd - 0.08,
    swayA: computeSwayWeight(budAnchor.y, tie.y),
    swayB: computeSwayWeight(budOrigin.y, tie.y),
    phase,
  });
  buildFlowerBud(
    builder,
    budOrigin,
    budBasis,
    scale * 0.92,
    tie.y,
    color,
    gStart + 0.04,
    gEnd,
    phase + 1.7,
    rng,
    dens,
    true,
  );
}
