import { SPECIES_MAP } from '../shared/constants';
import type { BouquetConfig, ColorKey, WrapStyle } from '../shared/types';
import { FLOWER_GENERATORS } from './flowers';
import {
  computeSwayWeight,
  createGeometryBuilder,
  type GeometryBuilder,
} from './flowers/helpers';
import { buildBasisFromUp, lerp, normalize3, sub3, vec3, type Vec3 } from './math3d';
import { createRng, type SeededRng } from './prng';
import type { BouquetSceneGeometry, FlowerHeadAura, StemPlacement } from './types';

const GOLDEN_ANGLE = 2.399963229728653;
const TIE_POINT = vec3(0, -0.36, 0);

const PERSONAL_BLOOM_RADIUS: Record<StemPlacement['species'], number> = {
  peony: 0.255,
  sunflower: 0.255,
  lily: 0.248,
  rose: 0.235,
  orchid: 0.228,
  tulip: 0.215,
  daisy: 0.21,
  lavender: 0.185,
  babysbreath: 0.175,
  eucalyptus: 0.17,
};

interface WorkingHead {
  origIndex: number;
  species: StemPlacement['species'];
  color: ColorKey;
  x: number;
  y: number;
  z: number;
  idealY: number;
  radius: number;
  scale: number;
  stagger: number;
  phase: number;
  roll: number;
}

/**
 * Arranges 1..14 stems into an airy, fluffy, hand-tied 3D bouquet dome where stems
 * converge through a ribbon tie point and progressively fan outward with soft
 * pillow-like breathing room between flower heads as more stems are added.
 */
export function buildBouquetGeometry(config: BouquetConfig): BouquetSceneGeometry {
  const rng = createRng(config.seed);
  const builder = createGeometryBuilder();
  const flowers = config.flowers;
  const total = flowers.length;

  // Separate hero blooms (inner billowy dome) and fillers (outer airy halo)
  const heroIndices: number[] = [];
  const fillerIndices: number[] = [];
  flowers.forEach((f, idx) => {
    if (SPECIES_MAP[f.species].role === 'filler') {
      fillerIndices.push(idx);
    } else {
      heroIndices.push(idx);
    }
  });

  const heroCount = heroIndices.length;
  // Progressively expand the bouquet dome as more stems are added so heads stay airy & fluffy
  const heroMaxSpread =
    heroCount <= 1 ? 0 : Math.min(1.26, 0.42 + Math.sqrt(heroCount - 1) * 0.27);
  const heroScaleBase =
    total <= 3 ? 1.15 : total <= 6 ? 1.03 : total <= 10 ? 0.95 : 0.89;
  const fluffSpacingFactor = lerp(1.06, 1.19, Math.min(1, Math.max(0, total - 2) / 10));

  // 1. Seed hero heads on a golden-angle multi-tiered fluffy dome
  const heroHeads: WorkingHead[] = heroIndices.map((origIndex, rank) => {
    const stem = flowers[origIndex]!;
    const frac = heroCount <= 1 ? 0 : rank / (heroCount - 1);
    const spread =
      heroCount <= 1 ? 0 : Math.sqrt((rank + 0.42) / heroCount) * heroMaxSpread;
    const angle = rank * GOLDEN_ANGLE + rng.range(-0.16, 0.16);

    const x = Math.cos(angle) * spread;
    const z = Math.sin(angle) * spread * 0.86;
    // Gentle billowy dome with alternating vertical tiers so blooms float like a soft cloud
    const crownDrop = spread * spread * 0.34;
    const tierLift =
      heroCount <= 2 ? 0.04 : rank % 3 === 0 ? 0.08 : rank % 3 === 1 ? -0.01 : -0.08;
    const idealY = 0.68 - crownDrop + tierLift + rng.range(-0.05, 0.06);
    const scale = heroScaleBase * rng.range(0.94, 1.07);

    return {
      origIndex,
      species: stem.species,
      color: stem.color,
      x,
      y: idealY,
      z,
      idealY,
      radius: PERSONAL_BLOOM_RADIUS[stem.species] * scale,
      scale,
      stagger: frac * 0.22,
      phase: origIndex * 1.37 + rng.range(0, 1.5),
      roll: rng.range(0, Math.PI * 2),
    };
  });

  // 2. Deterministic 3D soft repulsion pass: gives every added flower generous fluffy air gaps
  const relaxCap = Math.max(0.42, heroMaxSpread * 1.1);
  if (heroHeads.length >= 2) {
    for (let iter = 0; iter < 18; iter++) {
      for (let i = 0; i < heroHeads.length; i++) {
        const a = heroHeads[i]!;
        for (let j = i + 1; j < heroHeads.length; j++) {
          const b = heroHeads[j]!;
          let dx = b.x - a.x;
          let dy = b.y - a.y;
          let dz = b.z - a.z;
          let dist = Math.hypot(dx, dy * 1.15, dz);
          const minSep = (a.radius + b.radius) * fluffSpacingFactor;

          if (dist < minSep) {
            if (dist < 1e-4) {
              const fallbackAngle = (i * 2.1 + j * 1.3) % (Math.PI * 2);
              dx = Math.cos(fallbackAngle);
              dz = Math.sin(fallbackAngle);
              dy = 0.12;
              dist = 1;
            }
            const push = (minSep - dist) * 0.34;
            const nx = dx / dist;
            const ny = dy / dist;
            const nz = dz / dist;

            a.x -= nx * push;
            a.z -= nz * push * 0.92;
            a.y -= ny * push * 0.42;

            b.x += nx * push;
            b.z += nz * push * 0.92;
            b.y += ny * push * 0.42;
          }
        }
      }

      // Softly cradle relaxed heads back into the airy dome envelope
      for (let i = 0; i < heroHeads.length; i++) {
        const h = heroHeads[i]!;
        const r = Math.hypot(h.x, h.z / 0.88);
        if (r > relaxCap) {
          const pull = relaxCap / r;
          h.x *= lerp(1, pull, 0.55);
          h.z *= lerp(1, pull, 0.55);
        }
        const domeY = 0.72 - Math.min(1.4, h.x * h.x + h.z * h.z) * 0.3;
        h.y = lerp(h.y, lerp(h.idealY, domeY, 0.35), 0.14);
        h.y = Math.max(0.24, Math.min(0.94, h.y));
      }
    }
  }

  // Measure actual outer dome radius after relaxation so fillers & wrap frame it naturally
  let actualMaxSpread = heroCount <= 1 ? 0.36 : heroMaxSpread;
  for (const h of heroHeads) {
    actualMaxSpread = Math.max(actualMaxSpread, Math.hypot(h.x, h.z));
  }

  // 3. Place filler stems (Baby's Breath, Eucalyptus) weaving airily in gaps & outer cloud halo
  const fillerCount = fillerIndices.length;
  const fillerHeads: WorkingHead[] = fillerIndices.map((origIndex, rank) => {
    const stem = flowers[origIndex]!;
    const angle =
      (rank / Math.max(1, fillerCount)) * Math.PI * 2 + 0.62 + rng.range(-0.2, 0.2);
    const radius =
      heroCount === 0
        ? 0.24
        : Math.min(1.36, Math.max(0.56, actualMaxSpread * (0.88 + (rank % 2) * 0.2)));
    const x = Math.cos(angle) * radius;
    const z = Math.sin(angle) * radius * 0.86 - 0.05;
    const idealY = 0.54 + (rank % 2) * 0.22 + rng.range(-0.05, 0.07);
    const scale = total <= 5 ? 1.02 : total <= 9 ? 0.94 : 0.88;

    return {
      origIndex,
      species: stem.species,
      color: stem.color,
      x,
      y: idealY,
      z,
      idealY,
      radius: PERSONAL_BLOOM_RADIUS[stem.species] * scale,
      scale,
      stagger: 0.14 + (rank / Math.max(1, fillerCount)) * 0.16,
      phase: origIndex * 1.9 + rng.range(0, 1.2),
      roll: rng.range(0, Math.PI * 2),
    };
  });

  // Gently nudge fillers away from hero blossom centers so they nestle fluffily between petals
  if (fillerHeads.length > 0 && heroHeads.length > 0) {
    for (let iter = 0; iter < 8; iter++) {
      for (const fl of fillerHeads) {
        for (const h of heroHeads) {
          const dx = fl.x - h.x;
          const dy = fl.y - h.y;
          const dz = fl.z - h.z;
          const dist = Math.hypot(dx, dy * 1.1, dz);
          const minSep = (h.radius + fl.radius) * 0.98;
          if (dist > 1e-4 && dist < minSep) {
            const push = (minSep - dist) * 0.45;
            fl.x += (dx / dist) * push;
            fl.z += (dz / dist) * push * 0.9;
            fl.y += (dy / dist) * push * 0.35;
          }
        }
        fl.y = Math.max(0.24, Math.min(0.96, fl.y));
      }
    }
  }

  for (const fl of fillerHeads) {
    actualMaxSpread = Math.max(actualMaxSpread, Math.hypot(fl.x, fl.z));
  }

  // 4. Convert relaxed hero & filler heads into final spiral hand-tied StemPlacements
  const placements: StemPlacement[] = [];

  for (const h of heroHeads) {
    const head = vec3(h.x, h.y, h.z);
    // Stems cross gently at the tie point (florist spiral hand-tie technique)
    const tie = vec3(TIE_POINT.x + h.x * 0.13, TIE_POINT.y, TIE_POINT.z + h.z * 0.13);
    const base = vec3(
      -h.x * 0.22 + rng.signed() * 0.025,
      -1.04 + rng.range(-0.04, 0.03),
      -h.z * 0.22,
    );
    const stemDir = normalize3(sub3(head, tie));
    // Tilt bloom gracefully outward & toward viewer (+Z) so outer fluffy blooms show their faces
    const bloomUp = normalize3(
      vec3(stemDir.x * 1.24, Math.max(0.4, stemDir.y * 0.86), stemDir.z * 1.16 + 0.34),
    );

    placements.push({
      index: h.origIndex,
      total,
      species: h.species,
      color: h.color,
      base,
      tie,
      head,
      headBasis: buildBasisFromUp(bloomUp, h.roll),
      scale: h.scale,
      stagger: h.stagger,
      phase: h.phase,
    });
  }

  for (const fl of fillerHeads) {
    const head = vec3(fl.x, fl.y, fl.z);
    const tie = vec3(TIE_POINT.x + fl.x * 0.14, TIE_POINT.y, TIE_POINT.z + fl.z * 0.14);
    const base = vec3(-fl.x * 0.18, -1.02, -fl.z * 0.18);
    const stemDir = normalize3(sub3(head, tie));

    placements.push({
      index: fl.origIndex,
      total,
      species: fl.species,
      color: fl.color,
      base,
      tie,
      head,
      headBasis: buildBasisFromUp(stemDir, fl.roll),
      scale: fl.scale,
      stagger: fl.stagger,
      phase: fl.phase,
    });
  }

  // Build wrapping paper cone gracefully cradling the expanded fluffy dome
  if (config.wrap !== 'none') {
    buildWrapCone(builder, config.wrap, config.ribbonColor, actualMaxSpread, rng);
  }

  // Generate each botanical stem & blossom + soft bloom halo anchors
  const flowerHeads: FlowerHeadAura[] = [];
  const auraBaseRadius: Record<StemPlacement['species'], number> = {
    peony: 0.36,
    sunflower: 0.36,
    lily: 0.34,
    rose: 0.33,
    orchid: 0.31,
    tulip: 0.29,
    daisy: 0.28,
    lavender: 0.26,
    babysbreath: 0.22,
    eucalyptus: 0.2,
  };

  for (const placement of placements) {
    const gen = FLOWER_GENERATORS[placement.species];
    gen(builder, placement, rng);

    flowerHeads.push({
      x: placement.head.x,
      y: placement.head.y + 0.05 * placement.scale,
      z: placement.head.z,
      anchorX: placement.tie.x,
      anchorY: placement.tie.y,
      anchorZ: placement.tie.z,
      color: placement.color,
      radius: auraBaseRadius[placement.species] * placement.scale,
      growthStart: 0.22 + placement.stagger * 0.65,
      growthEnd: Math.min(0.98, 0.72 + placement.stagger * 0.65),
      sway: computeSwayWeight(placement.head.y, TIE_POINT.y),
      phase: placement.phase,
    });
  }

  // Build silk point-line ribbon & bow at pinch tie
  const bandR = buildRibbonBow(builder, config.ribbonColor, total);

  return {
    points: builder.points,
    segments: builder.segments,
    quads: builder.quads,
    flowerHeads,
    tiePoint: TIE_POINT,
    ribbonTagAnchor: vec3(0.06, TIE_POINT.y - 0.03, bandR + 0.03),
    stemCount: total,
  };
}

function buildWrapCone(
  builder: GeometryBuilder,
  style: WrapStyle,
  accentColor: ColorKey,
  domeSpread: number,
  rng: SeededRng,
): void {
  const yBottom = -0.96;
  const yTop = 0.58;
  const rBottom = 0.14;
  const rTop = Math.min(1.24, Math.max(0.6, domeSpread * 0.88 + 0.16));

  if (style === 'mesh') {
    // Translucent luminous point-line tulle lattice
    const ribs = 16;
    const rings = 6;
    const grid: Vec3[][] = [];

    for (let r = 0; r <= rings; r++) {
      const v = r / rings;
      const y = lerp(yBottom, yTop, v);
      const rad = lerp(rBottom, rTop, Math.pow(v, 0.92));
      const row: Vec3[] = [];
      for (let c = 0; c < ribs; c++) {
        const a = (c / ribs) * Math.PI * 2;
        // Back collar rises slightly higher like florist parchment wrap
        const backLift = Math.max(0, -Math.sin(a)) * 0.24 * v;
        const ripple = Math.sin(a * 4 + v * 3) * 0.025 * v;
        const x = Math.cos(a) * (rad + ripple);
        const z = Math.sin(a) * (rad * 0.85 + ripple) - 0.04;
        row.push(vec3(x, y + backLift, z));
      }
      grid.push(row);
    }

    for (let r = 0; r < rings; r++) {
      const v = r / rings;
      const rowA = grid[r]!;
      const rowB = grid[r + 1]!;
      for (let c = 0; c < ribs; c++) {
        const nextC = (c + 1) % ribs;
        const pA = rowA[c]!;
        const pB = rowB[c]!;
        const pDiag = rowB[nextC]!;

        builder.addSegment(pA, pB, TIE_POINT, {
          width: 0.56,
          alpha: lerp(0.09, 0.2, v),
          role: 'wrap',
          color: accentColor,
          growthStart: 0.06,
          growthEnd: 0.42,
          swayA: computeSwayWeight(pA.y, TIE_POINT.y) * 0.45,
          swayB: computeSwayWeight(pB.y, TIE_POINT.y) * 0.45,
          phase: c * 0.4,
        });

        // Diagonal tulle cross-hatching on upper half
        if (r >= 2) {
          builder.addSegment(pA, pDiag, TIE_POINT, {
            width: 0.46,
            alpha: 0.11,
            role: 'wrap',
            color: accentColor,
            growthStart: 0.1,
            growthEnd: 0.46,
            swayA: computeSwayWeight(pA.y, TIE_POINT.y) * 0.45,
            swayB: computeSwayWeight(pDiag.y, TIE_POINT.y) * 0.45,
            phase: c * 0.4,
          });
        }

        if (r === rings - 1) {
          builder.addSegment(pB, pDiag, TIE_POINT, {
            width: 0.72,
            alpha: 0.28,
            role: 'wrap',
            color: accentColor,
            growthStart: 0.16,
            growthEnd: 0.52,
            swayA: computeSwayWeight(pB.y, TIE_POINT.y) * 0.5,
            swayB: computeSwayWeight(pDiag.y, TIE_POINT.y) * 0.5,
            phase: c * 0.4,
          });
          builder.addPoint(pB, TIE_POINT, {
            size: 1.5,
            alpha: 0.56,
            role: 'wrap',
            color: accentColor,
            growthStart: 0.2,
            growthEnd: 0.54,
            sway: computeSwayWeight(pB.y, TIE_POINT.y) * 0.5,
            phase: c,
          });
        }
      }
    }
    return;
  }

  if (style === 'origami') {
    // Crisp architectural folded florist kraft sheets (5 overlapping angular folds)
    const folds = 6;
    for (let f = 0; f < folds; f++) {
      const a0 = -Math.PI * 0.95 + (f / folds) * Math.PI * 1.9;
      const aMid = a0 + 0.34;
      const a1 = a0 + 0.68;
      const isBack = Math.sin(aMid) < 0;
      const peakY = (isBack ? 0.82 : 0.42) + rng.range(-0.05, 0.07);
      const rPeak = rTop * (isBack ? 1.06 : 0.88);

      const bot = vec3(Math.cos(aMid) * rBottom, yBottom, Math.sin(aMid) * rBottom);
      const leftCorner = vec3(Math.cos(a0) * rPeak * 0.86, peakY - 0.18, Math.sin(a0) * rPeak * 0.82);
      const apex = vec3(Math.cos(aMid) * rPeak, peakY, Math.sin(aMid) * rPeak * 0.86);
      const rightCorner = vec3(Math.cos(a1) * rPeak * 0.86, peakY - 0.18, Math.sin(a1) * rPeak * 0.82);

      const edges: Array<[Vec3, Vec3]> = [
        [bot, leftCorner],
        [bot, apex],
        [bot, rightCorner],
        [leftCorner, apex],
        [apex, rightCorner],
      ];

      for (const [pA, pB] of edges) {
        builder.addSegment(pA, pB, TIE_POINT, {
          width: 0.95,
          alpha: 0.42,
          role: 'wrap',
          color: accentColor,
          growthStart: 0.08,
          growthEnd: 0.46,
          swayA: computeSwayWeight(pA.y, TIE_POINT.y) * 0.42,
          swayB: computeSwayWeight(pB.y, TIE_POINT.y) * 0.42,
          phase: f * 0.8,
        });
      }

      builder.addPoint(apex, TIE_POINT, {
        size: 1.9,
        alpha: 0.72,
        role: 'wrap',
        color: accentColor,
        growthStart: 0.16,
        growthEnd: 0.5,
        sway: computeSwayWeight(apex.y, TIE_POINT.y) * 0.45,
        phase: f,
      });
    }
    return;
  }

  // Constellation veil: starry geodesic nodes wrapping the bouquet halo
  const starNodes: Vec3[] = [];
  const count = 34;
  for (let i = 0; i < count; i++) {
    const v = (i + 0.5) / count;
    const y = lerp(yBottom + 0.15, yTop + 0.24, v);
    const rad = lerp(rBottom + 0.05, rTop * 1.12, Math.pow(v, 0.85));
    const a = i * GOLDEN_ANGLE;
    const p = vec3(Math.cos(a) * rad, y, Math.sin(a) * rad * 0.88);
    starNodes.push(p);
    builder.addPoint(p, TIE_POINT, {
      size: 1.85,
      alpha: 0.78,
      role: 'wrap',
      color: accentColor,
      growthStart: 0.12 + v * 0.2,
      growthEnd: 0.56,
      sway: computeSwayWeight(p.y, TIE_POINT.y) * 0.48,
      phase: i * 0.7,
    });
  }

  for (let i = 0; i < starNodes.length; i++) {
    const pA = starNodes[i]!;
    for (let j = i + 1; j < starNodes.length; j++) {
      const pB = starNodes[j]!;
      const d = Math.hypot(pA.x - pB.x, pA.y - pB.y, pA.z - pB.z);
      if (d < 0.46) {
        builder.addSegment(pA, pB, TIE_POINT, {
          width: 0.55,
          alpha: lerp(0.32, 0.08, d / 0.46),
          role: 'wrap',
          color: accentColor,
          growthStart: 0.15,
          growthEnd: 0.58,
          swayA: computeSwayWeight(pA.y, TIE_POINT.y) * 0.48,
          swayB: computeSwayWeight(pB.y, TIE_POINT.y) * 0.48,
          phase: i * 0.3,
        });
      }
    }
  }
}

function buildRibbonBow(builder: GeometryBuilder, color: ColorKey, stemCount: number): number {
  const bandR = lerp(0.11, 0.17, Math.min(1, stemCount / 12));
  const bandSteps = 20;

  // Triple wrapped silk ribbon collar around pinch tie
  for (let wrapRow = -1; wrapRow <= 1; wrapRow++) {
    const y = TIE_POINT.y + wrapRow * 0.028;
    let prev: Vec3 | null = null;
    for (let i = 0; i <= bandSteps; i++) {
      const a = (i / bandSteps) * Math.PI * 2;
      const cur = vec3(Math.cos(a) * bandR, y, Math.sin(a) * bandR);
      if (prev) {
        builder.addSegment(prev, cur, TIE_POINT, {
          width: 1.35,
          alpha: 0.86,
          role: 'ribbon',
          color,
          growthStart: 0.22,
          growthEnd: 0.48,
          swayA: 0.015,
          swayB: 0.015,
          phase: 0.4,
        });
      }
      prev = cur;
    }
  }

  // Front bow knot + two sculptural figure-8 loops
  const knot = vec3(0, TIE_POINT.y, bandR + 0.02);
  builder.addPoint(knot, TIE_POINT, {
    size: 3.1,
    alpha: 0.96,
    role: 'ribbon',
    color,
    growthStart: 0.28,
    growthEnd: 0.52,
    sway: 0.02,
    phase: 0,
  });

  for (const side of [-1, 1]) {
    const loopSteps = 14;
    let prev = knot;
    for (let i = 1; i <= loopSteps; i++) {
      const t = (i / loopSteps) * Math.PI * 2;
      const lx = side * (Math.sin(t * 0.5) * 0.22);
      const ly = TIE_POINT.y + Math.sin(t) * 0.095 + 0.02;
      const lz = bandR + 0.02 + Math.sin(t * 0.5) * 0.055;
      const cur = vec3(lx, ly, lz);
      builder.addSegment(prev, cur, knot, {
        width: 1.35,
        alpha: 0.88,
        role: 'ribbon',
        color,
        growthStart: 0.3,
        growthEnd: 0.56,
        swayA: 0.03,
        swayB: 0.03,
        phase: side,
      });
      if (i % 3 === 0) {
        builder.addPoint(cur, knot, {
          size: 1.5,
          alpha: 0.9,
          role: 'ribbon',
          color,
          growthStart: 0.32,
          growthEnd: 0.58,
          sway: 0.03,
          phase: side + i,
        });
      }
      prev = cur;
    }

    // Two graceful flowing ribbon tails
    let prevTail = knot;
    for (let k = 1; k <= 8; k++) {
      const v = k / 8;
      const cur = vec3(
        side * (0.04 + v * 0.16 + Math.sin(v * Math.PI * 1.4) * 0.03),
        TIE_POINT.y - v * 0.38,
        bandR + 0.03 + Math.sin(v * Math.PI) * 0.04,
      );
      builder.addSegment(prevTail, cur, knot, {
        width: lerp(1.3, 0.85, v),
        alpha: lerp(0.86, 0.52, v),
        role: 'ribbon',
        color,
        growthStart: 0.34,
        growthEnd: 0.62,
        swayA: v * 0.09,
        swayB: v * 0.12,
        phase: side * 1.7 + v,
      });
      prevTail = cur;
    }
  }

  return bandR;
}
