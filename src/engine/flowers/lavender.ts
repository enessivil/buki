import { buildBasisFromUp, toWorld, vec3 } from '../math3d';
import type { SeededRng } from '../prng';
import type { StemPlacement } from '../types';
import { buildStem, computeSwayWeight, type GeometryBuilder } from './helpers';

/**
 * Lavanta (Lavender): Tall graceful spike with tiered verticillaster blossom whorls
 * rendered as luminous stippled micro-clusters.
 */
export function buildLavender(
  builder: GeometryBuilder,
  placement: StemPlacement,
  rng: SeededRng,
): void {
  const { base, tie, head, color, scale, stagger, phase } = placement;

  const curve = buildStem(builder, base, tie, head, color, stagger, phase, rng, 2, 0.72);
  const gStart = stagger + 0.28;
  const gEnd = Math.min(0.98, gStart + 0.44);

  const tiers = 9;
  for (let tier = 0; tier < tiers; tier++) {
    const f = tier / (tiers - 1); // 0 lower spike -> 1 slender apex
    const tStem = 0.62 + f * 0.38;
    const center = curve.sample(tStem);
    const tangent = curve.tangent(tStem);
    const basis = buildBasisFromUp(tangent, phase + tier * 0.9);
    const florets = tier === tiers - 1 ? 4 : 7;
    const ringR = (0.068 - f * 0.036) * scale;
    const tierG = gStart + f * 0.16;

    for (let j = 0; j < florets; j++) {
      const a = (j / florets) * Math.PI * 2 + tier * 0.55;
      const reach = ringR * rng.range(0.8, 1.25);
      const lift = (0.032 + rng.range(-0.008, 0.015)) * scale;
      const mid = toWorld(vec3(Math.cos(a) * reach * 0.55, lift * 0.5, Math.sin(a) * reach * 0.55), center, basis);
      const tip = toWorld(vec3(Math.cos(a) * reach, lift, Math.sin(a) * reach), center, basis);

      builder.addSegment(center, tip, center, {
        width: 0.72,
        alpha: 0.58,
        role: 'petal',
        color,
        growthStart: tierG,
        growthEnd: gEnd,
        swayA: computeSwayWeight(center.y, tie.y),
        swayB: computeSwayWeight(tip.y, tie.y),
        phase: phase + tier * 0.4,
      });

      builder.addPoint(mid, center, {
        size: 1.35,
        alpha: 0.66,
        role: 'petal',
        color,
        growthStart: tierG,
        growthEnd: gEnd,
        sway: computeSwayWeight(mid.y, tie.y),
        phase: phase + tier + j * 0.2,
      });

      builder.addPoint(tip, center, {
        size: 2.15 - f * 0.45,
        alpha: 0.95,
        role: j % 2 === 0 ? 'petalHighlight' : 'petal',
        color,
        growthStart: tierG + 0.03,
        growthEnd: gEnd,
        sway: computeSwayWeight(tip.y, tie.y),
        phase: phase + tier * 0.6 + j,
      });
    }
  }
}
