import { buildBasisFromUp, toWorld, vec3 } from '../math3d';
import type { SeededRng } from '../prng';
import type { StemPlacement } from '../types';
import { buildStem, computeSwayWeight, type GeometryBuilder } from './helpers';

/**
 * Okaliptüs (Silver-Dollar Eucalyptus): Arching botanical greenery stem with
 * opposite pairs of translucent orbicular point-line leaves tapering toward apex.
 */
export function buildEucalyptus(
  builder: GeometryBuilder,
  placement: StemPlacement,
  rng: SeededRng,
): void {
  const { base, tie, head, color, scale, stagger, phase } = placement;

  const curve = buildStem(builder, base, tie, head, color, stagger, phase, rng, 0, 1);
  const gStart = stagger + 0.24;
  const gEnd = Math.min(0.98, gStart + 0.44);

  const pairs = 7;
  for (let i = 0; i < pairs; i++) {
    const f = i / (pairs - 1);
    const tStem = 0.44 + f * 0.54;
    const origin = curve.sample(tStem);
    const tangent = curve.tangent(tStem);
    const twist = phase + i * 1.15;
    const basis = buildBasisFromUp(tangent, twist);
    const leafR = (0.072 - f * 0.032) * scale;
    const pairG = gStart + f * 0.16;

    for (const side of [-1, 1]) {
      const leafCenter = toWorld(vec3(side * (leafR * 1.05), 0.02 * scale, 0), origin, basis);
      const segments = 10;
      let prevPt: ReturnType<typeof vec3> | null = null;

      for (let k = 0; k <= segments; k++) {
        const a = (k / segments) * Math.PI * 2;
        const local = vec3(
          side * (leafR * 0.18 + (Math.cos(a) * 0.5 + 0.5) * leafR * 1.6),
          Math.sin(a) * leafR * 0.92 + 0.02 * scale,
          Math.sin(a * 2) * leafR * 0.14,
        );
        const world = toWorld(local, origin, basis);
        if (prevPt) {
          builder.addSegment(prevPt, world, origin, {
            width: 0.8,
            alpha: 0.7,
            role: 'petal',
            color,
            growthStart: pairG,
            growthEnd: gEnd,
            swayA: computeSwayWeight(prevPt.y, tie.y),
            swayB: computeSwayWeight(world.y, tie.y),
            phase: phase + i,
          });
        }
        if (k % 2 === 0 && k < segments) {
          builder.addPoint(world, origin, {
            size: 1.35,
            alpha: 0.8,
            role: k === 0 ? 'petalHighlight' : 'petal',
            color,
            growthStart: pairG + 0.02,
            growthEnd: gEnd,
            sway: computeSwayWeight(world.y, tie.y),
            phase: phase + i + k * 0.3,
          });
        }
        prevPt = world;
      }

      // Midrib vein across silver-dollar leaf
      const tipPt = toWorld(vec3(side * leafR * 1.78, 0.02 * scale, 0), origin, basis);
      builder.addSegment(origin, tipPt, origin, {
        width: 0.6,
        alpha: 0.45,
        role: 'petalHighlight',
        color,
        growthStart: pairG,
        growthEnd: gEnd,
        swayA: computeSwayWeight(origin.y, tie.y),
        swayB: computeSwayWeight(tipPt.y, tie.y),
        phase,
      });

      builder.addPoint(leafCenter, origin, {
        size: 1.1,
        alpha: 0.45,
        role: 'petal',
        color,
        growthStart: pairG,
        growthEnd: gEnd,
        sway: computeSwayWeight(leafCenter.y, tie.y),
        phase,
      });
    }
  }
}
