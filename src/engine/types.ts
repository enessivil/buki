import type { ColorKey, FlowerSpecies } from '../shared/types';
import type { Basis3, Vec3 } from './math3d';

export type GeometryRole =
  | 'stem'
  | 'leaf'
  | 'petal'
  | 'petalHighlight'
  | 'core'
  | 'wrap'
  | 'ribbon';

/**
 * Semantic pigment tone inside a botanical surface so each point receives
 * authentic multi-tone botanical gradients (throat glow, velvet body,
 * frosted edge, organic speckles, terracotta anthers, buds, and edge fuzz).
 */
export type PointTone =
  | 'base'
  | 'throat'
  | 'edge'
  | 'freckle'
  | 'anther'
  | 'bud'
  | 'fuzz';

export interface BotanicalPoint {
  x: number;
  y: number;
  z: number;
  /** Bloom origin used to unfurl petals outward during growth animation. */
  anchorX: number;
  anchorY: number;
  anchorZ: number;
  size: number;
  alpha: number;
  role: GeometryRole;
  color: ColorKey;
  /** Optional fine-grained botanical pigment tone (defaults to 'base'). */
  tone?: PointTone;
  /** Precomputed 3D directional lighting & AO shade multiplier (0.35 .. 1.35). */
  shade?: number;
  /** Marks silhouette / stem edge points eligible for wispy horizontal silk point-lines. */
  silkAnchor?: boolean;
  growthStart: number;
  growthEnd: number;
  /** Quadratic sway weight (0 at tie point, 1 at top tips). */
  sway: number;
  /** Phase offset for organic shimmer & micro-sway. */
  phase: number;
}

export interface BotanicalSegment {
  ax: number;
  ay: number;
  az: number;
  bx: number;
  by: number;
  bz: number;
  anchorX: number;
  anchorY: number;
  anchorZ: number;
  width: number;
  alpha: number;
  role: GeometryRole;
  color: ColorKey;
  growthStart: number;
  growthEnd: number;
  swayA: number;
  swayB: number;
  phase: number;
}

export interface StemPlacement {
  index: number;
  total: number;
  species: FlowerSpecies;
  color: ColorKey;
  base: Vec3;
  tie: Vec3;
  head: Vec3;
  headBasis: Basis3;
  scale: number;
  stagger: number;
  phase: number;
}

export interface FlowerHeadAura {
  x: number;
  y: number;
  z: number;
  anchorX: number;
  anchorY: number;
  anchorZ: number;
  color: ColorKey;
  radius: number;
  growthStart: number;
  growthEnd: number;
  sway: number;
  phase: number;
}

export interface BotanicalQuad {
  ax: number;
  ay: number;
  az: number;
  bx: number;
  by: number;
  bz: number;
  cx: number;
  cy: number;
  cz: number;
  dx: number;
  dy: number;
  dz: number;
  anchorX: number;
  anchorY: number;
  anchorZ: number;
  alpha: number;
  role: GeometryRole;
  color: ColorKey;
  tone: PointTone;
  shade: number;
  growthStart: number;
  growthEnd: number;
  sway: number;
  phase: number;
}

export interface BouquetSceneGeometry {
  points: BotanicalPoint[];
  segments: BotanicalSegment[];
  quads: BotanicalQuad[];
  flowerHeads: FlowerHeadAura[];
  tiePoint: Vec3;
  ribbonTagAnchor: Vec3;
  stemCount: number;
}
