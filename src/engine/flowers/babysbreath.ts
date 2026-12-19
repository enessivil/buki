import { add3, buildBasisFromUp, toWorld, vec3 } from '../math3d';
import type { SeededRng } from '../prng';
import type { StemPlacement } from '../types';
import { buildStem, computeSwayWeight, type GeometryBuilder } from './helpers';

/**
 * Cipso / Gelin Çiçeği (Baby's Breath): Branching gossamer twigs tipped with
 * luminous starlight micro-blooms that add dreamy constellation fullness.
 */
export function buildBabysBreath(
  builder: GeometryBuilder,
  placement: StemPlacement,
  rng: SeededRng,
): void {
  const { base, tie, head, color, scale, stagger, phase } = placement;

  const curve = buildStem(builder, base, tie, head, color, stagger, phase, rng, 0, 0.7);
  const gStart = stagger + 0.28;
  const gEnd = Math.min(0.98, gStart + 0.44);

  const branchCount = 7;
  for (let b = 0; b < branchCount; b++) {
    const tStem = 0.56 + (b / (branchCount - 1)) * 0.44;
    const origin = curve.sample(tStem);
    const tangent = curve.tangent(tStem);
    const basis = buildBasisFromUp(tangent, phase + b * 2.1);

    const twigLen = (0.14 + rng.range(0, 0.12)) * scale;
    const twigAngle = rng.range(0, Math.PI * 2);
    const mid = toWorld(
      vec3(Math.cos(twigAngle) * twigLen * 0.55, twigLen * 0.5, Math.sin(twigAngle) * twigLen * 0.55),
      origin,
      basis,
    );

    builder.addSegment(origin, mid, origin, {
      width: 0.65,
      alpha: 0.52,
      role: 'stem',
      color,
      growthStart: gStart,
      growthEnd: gStart + 0.24,
      swayA: computeSwayWeight(origin.y, tie.y),
      swayB: computeSwayWeight(mid.y, tie.y),
      phase,
    });

    // 3 fine sub-twigs ending in sparkling 5-dot micro-blossoms
    for (let sub = 0; sub < 3; sub++) {
      const subAngle = twigAngle + (sub - 1) * 0.95 + rng.signed() * 0.25;
      const subLen = (0.075 + rng.range(0, 0.07)) * scale;
      const tip = add3(
        mid,
        vec3(Math.cos(subAngle) * subLen, subLen * rng.range(0.45, 0.95), Math.sin(subAngle) * subLen),
      );

      builder.addSegment(mid, tip, mid, {
        width: 0.52,
        alpha: 0.45,
        role: 'stem',
        color,
        growthStart: gStart + 0.08,
        growthEnd: gEnd,
        swayA: computeSwayWeight(mid.y, tie.y),
        swayB: computeSwayWeight(tip.y, tie.y),
        phase: phase + b + sub,
      });

      // Tiny starlight blossom cluster at tip
      builder.addPoint(tip, mid, {
        size: 2.35,
        alpha: 0.96,
        role: 'petalHighlight',
        color,
        growthStart: gStart + 0.14,
        growthEnd: gEnd,
        sway: computeSwayWeight(tip.y, tie.y),
        phase: phase + b * 0.7 + sub,
      });

      for (let p = 0; p < 4; p++) {
        const pa = (p / 4) * Math.PI * 2 + sub;
        const micro = add3(tip, vec3(Math.cos(pa) * 0.018 * scale, 0.008 * scale, Math.sin(pa) * 0.018 * scale));
        builder.addPoint(micro, tip, {
          size: 1.25,
          alpha: 0.78,
          role: 'petal',
          color,
          growthStart: gStart + 0.16,
          growthEnd: gEnd,
          sway: computeSwayWeight(micro.y, tie.y),
          phase: phase + p + b,
        });
      }
    }
  }
}
