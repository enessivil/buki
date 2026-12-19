import { add3, buildBasisFromUp, toWorld, vec3 } from '../math3d';
import type { SeededRng } from '../prng';
import type { StemPlacement } from '../types';
import {
  buildStem,
  computeSwayWeight,
  densityForBouquet,
  type GeometryBuilder,
} from './helpers';

/**
 * Cipso / Gelin Çiçeği (Starlight Baby's Breath): Branching gossamer olive twigs
 * carrying fluffy, multi-grain frosted micro-rosettes that weave airiness through the bouquet.
 */
export function buildBabysBreath(
  builder: GeometryBuilder,
  placement: StemPlacement,
  rng: SeededRng,
): void {
  const { base, tie, head, color, scale, stagger, phase, total } = placement;
  const dens = densityForBouquet(total);

  const curve = buildStem(builder, base, tie, head, color, stagger, phase, rng, 0, 0.7, total);
  const gStart = stagger + 0.28;
  const gEnd = Math.min(0.98, gStart + 0.44);

  const branchCount = 8;
  for (let b = 0; b < branchCount; b++) {
    const tStem = 0.54 + (b / (branchCount - 1)) * 0.46;
    const origin = curve.sample(tStem);
    const tangent = curve.tangent(tStem);
    const basis = buildBasisFromUp(tangent, phase + b * 2.1);

    const twigLen = (0.15 + rng.range(0, 0.12)) * scale;
    const twigAngle = rng.range(0, Math.PI * 2);
    const mid = toWorld(
      vec3(Math.cos(twigAngle) * twigLen * 0.55, twigLen * 0.5, Math.sin(twigAngle) * twigLen * 0.55),
      origin,
      basis,
    );

    builder.addSegment(origin, mid, origin, {
      width: 0.65,
      alpha: 0.48,
      role: 'stem',
      color,
      growthStart: gStart,
      growthEnd: gStart + 0.24,
      swayA: computeSwayWeight(origin.y, tie.y),
      swayB: computeSwayWeight(mid.y, tie.y),
      phase,
    });

    // 3 fine sub-twigs ending in velvety 10-grain starlight micro-blossoms
    for (let sub = 0; sub < 3; sub++) {
      const subAngle = twigAngle + (sub - 1) * 0.95 + rng.signed() * 0.25;
      const subLen = (0.08 + rng.range(0, 0.07)) * scale;
      const tip = add3(
        mid,
        vec3(Math.cos(subAngle) * subLen, subLen * rng.range(0.45, 0.95), Math.sin(subAngle) * subLen),
      );

      builder.addSegment(mid, tip, mid, {
        width: 0.5,
        alpha: 0.42,
        role: 'stem',
        color,
        growthStart: gStart + 0.08,
        growthEnd: gEnd,
        swayA: computeSwayWeight(mid.y, tie.y),
        swayB: computeSwayWeight(tip.y, tie.y),
        phase: phase + b + sub,
      });

      // Tiny warm golden center dot
      builder.addPoint(tip, mid, {
        size: 1.85,
        alpha: 0.96,
        role: 'core',
        color: 'gold',
        tone: 'throat',
        shade: 1.18,
        silkAnchor: sub === 1 && b % 2 === 0,
        growthStart: gStart + 0.14,
        growthEnd: gEnd,
        sway: computeSwayWeight(tip.y, tie.y),
        phase: phase + b * 0.7 + sub,
      });

      // Fluffy ring of frosted micro-petals
      const petals = Math.max(5, Math.round(8 * dens));
      for (let p = 0; p < petals; p++) {
        const pa = (p / petals) * Math.PI * 2 + sub;
        const rad = (0.015 + rng.range(0, 0.014)) * scale;
        const micro = add3(
          tip,
          vec3(Math.cos(pa) * rad, rng.range(-0.004, 0.012) * scale, Math.sin(pa) * rad),
        );
        builder.addPoint(micro, tip, {
          size: 1.45 * rng.range(0.8, 1.2),
          alpha: 0.9,
          role: 'petalHighlight',
          color,
          tone: p % 2 === 0 ? 'edge' : 'base',
          shade: 0.95 + rng.range(0, 0.32),
          growthStart: gStart + 0.16,
          growthEnd: gEnd,
          sway: computeSwayWeight(micro.y, tie.y),
          phase: phase + p + b,
        });
      }
    }
  }
}
