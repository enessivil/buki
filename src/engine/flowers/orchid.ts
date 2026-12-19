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
 * Orkide (Phalaenopsis Moth Orchid): Arching velvety stem bearing two sculpted
 * moth-orchid blossoms (3 rear sepals, 2 broad speckled lateral wings, spotted golden
 * labellum lip) and an unopened apical bud.
 */
export function buildOrchid(
  builder: GeometryBuilder,
  placement: StemPlacement,
  rng: SeededRng,
): void {
  const { base, tie, head, color, scale, stagger, phase, total } = placement;
  const dens = densityForBouquet(total);

  const curve = buildStem(builder, base, tie, head, color, stagger, phase, rng, 1, 0.92, total);
  const gStart = stagger + 0.28;
  const gEnd = Math.min(0.98, gStart + 0.45);

  const bloomStops = [
    { t: 0.74, bloomScale: scale * 0.84, roll: phase + 0.5 },
    { t: 0.94, bloomScale: scale * 1.0, roll: phase - 0.35 },
  ];

  for (let b = 0; b < bloomStops.length; b++) {
    const stop = bloomStops[b]!;
    const origin = curve.sample(stop.t);
    const tangent = curve.tangent(stop.t);
    const basis = buildBasisFromUp(tangent, stop.roll);
    const bs = stop.bloomScale;
    const bgStart = gStart + b * 0.07;

    // 3 sculpted velvety rear sepals
    const sepalAngles = [Math.PI * 0.5, -Math.PI * 0.32, Math.PI * 1.32];
    for (let s = 0; s < sepalAngles.length; s++) {
      const ang = sepalAngles[s]!;
      const ca = Math.cos(ang);
      const sa = Math.sin(ang);
      buildPetalSurface(builder, {
        origin,
        basis,
        scale: bs,
        tieY: tie.y,
        color,
        gStart: bgStart,
        gEnd,
        phase: phase + s,
        uSteps: 3,
        vSteps: 5,
        density: dens * 0.95,
        throatStrength: 0.48,
        edgeFrost: 0.78,
        freckles: 0.35,
        fuzz: 0.52,
        evalLocal(u, v) {
          const reach = v * 0.24;
          const w = Math.sin(v * Math.PI) * 0.068;
          return vec3(ca * reach - sa * u * w, sa * reach + ca * u * w + 0.04, -0.022 - v * 0.042);
        },
      });
    }

    // 2 broad velvety moth-wing lateral petals
    for (const side of [-1, 1]) {
      buildPetalSurface(builder, {
        origin,
        basis,
        scale: bs,
        tieY: tie.y,
        color,
        gStart: bgStart + 0.04,
        gEnd,
        phase: phase + side,
        uSteps: 4,
        vSteps: 6,
        density: dens * 1.02,
        throatStrength: 0.55,
        edgeFrost: 0.82,
        freckles: 0.55,
        fuzz: 0.65,
        evalLocal(u, v) {
          const reach = v * 0.26;
          const wingW = Math.sin(Math.pow(v, 0.68) * Math.PI) * 0.13;
          const x = side * (0.02 + reach * 0.96);
          const y = 0.05 + u * wingW + Math.sin(v * Math.PI) * 0.032;
          const z = 0.012 + Math.sin(v * Math.PI) * 0.038 - Math.abs(u) * 0.02;
          return vec3(x, y, z);
        },
      });
    }

    // Spotted golden-saffron forward labellum lip
    buildPetalSurface(builder, {
      origin,
      basis,
      scale: bs,
      tieY: tie.y,
      color: 'gold',
      gStart: bgStart + 0.09,
      gEnd,
      phase: phase + 2,
      uSteps: 3,
      vSteps: 4,
      density: dens * 0.95,
      throatStrength: 0.65,
      edgeFrost: 0.45,
      freckles: 0.95,
      fuzz: 0.4,
      evalLocal(u, v) {
        const w = Math.sin(v * Math.PI) * 0.06;
        return vec3(
          u * w,
          0.028 - v * 0.115,
          0.032 + Math.sin(v * Math.PI * 0.85) * 0.105 - u * u * 0.025,
        );
      },
    });

    const column = toWorld(vec3(0, 0.042, 0.058), origin, basis, bs);
    builder.addPoint(column, origin, {
      size: 2.6,
      alpha: 0.96,
      role: 'core',
      color: 'gold',
      tone: 'anther',
      shade: 1.15,
      growthStart: bgStart + 0.12,
      growthEnd: gEnd,
      sway: computeSwayWeight(column.y, tie.y),
      phase: phase + b,
    });
  }

  // Tiny unopened apical orchid bud at stem apex
  const tipOrigin = curve.sample(1.0);
  const tipBasis = buildBasisFromUp(curve.tangent(1.0), phase);
  buildFlowerBud(
    builder,
    tipOrigin,
    tipBasis,
    scale * 0.56,
    tie.y,
    color,
    gStart + 0.14,
    gEnd,
    phase + 2.3,
    rng,
    dens * 0.85,
    true,
  );
}
