export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface Camera3D {
  yaw: number;
  pitch: number;
  targetYaw: number;
  targetPitch: number;
  zoom: number;
  targetZoom: number;
  distance: number;
  targetDistance: number;
  fov: number;
  centerY: number;
}

export interface ProjectedPoint {
  sx: number;
  sy: number;
  scale: number;
  depth: number;
  visible: boolean;
}

export function vec3(x: number, y: number, z: number): Vec3 {
  return { x, y, z };
}

export function add3(a: Vec3, b: Vec3): Vec3 {
  return { x: a.x + b.x, y: a.y + b.y, z: a.z + b.z };
}

export function sub3(a: Vec3, b: Vec3): Vec3 {
  return { x: a.x - b.x, y: a.y - b.y, z: a.z - b.z };
}

export function scale3(v: Vec3, s: number): Vec3 {
  return { x: v.x * s, y: v.y * s, z: v.z * s };
}

export function dot3(a: Vec3, b: Vec3): number {
  return a.x * b.x + a.y * b.y + a.z * b.z;
}

export function cross3(a: Vec3, b: Vec3): Vec3 {
  return {
    x: a.y * b.z - a.z * b.y,
    y: a.z * b.x - a.x * b.z,
    z: a.x * b.y - a.y * b.x,
  };
}

export function length3(v: Vec3): number {
  return Math.hypot(v.x, v.y, v.z);
}

export function normalize3(v: Vec3): Vec3 {
  const len = length3(v);
  if (len < 1e-6) return { x: 0, y: 1, z: 0 };
  return { x: v.x / len, y: v.y / len, z: v.z / len };
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export function smoothstep(edge0: number, edge1: number, x: number): number {
  if (edge1 <= edge0) return x >= edge1 ? 1 : 0;
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

export function easeOutCubic(t: number): number {
  const c = clamp(t, 0, 1);
  return 1 - Math.pow(1 - c, 3);
}

export function easeOutBack(t: number): number {
  const c = clamp(t, 0, 1);
  const c1 = 1.45;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(c - 1, 3) + c1 * Math.pow(c - 1, 2);
}

export interface Basis3 {
  right: Vec3;
  up: Vec3;
  forward: Vec3;
}

/**
 * Builds an orthonormal right-handed frame whose local +Y aligns with `upDir`.
 */
export function buildBasisFromUp(upDir: Vec3, roll = 0): Basis3 {
  const up = normalize3(upDir);
  const ref = Math.abs(up.y) > 0.96 ? vec3(0, 0, 1) : vec3(0, 1, 0);
  let right = normalize3(cross3(ref, up));
  let forward = normalize3(cross3(up, right));

  if (roll !== 0) {
    const cr = Math.cos(roll);
    const sr = Math.sin(roll);
    const r2 = add3(scale3(right, cr), scale3(forward, sr));
    const f2 = add3(scale3(forward, cr), scale3(right, -sr));
    right = r2;
    forward = f2;
  }

  return { right, up, forward };
}

export function toWorld(local: Vec3, origin: Vec3, basis: Basis3, uniformScale = 1): Vec3 {
  return {
    x:
      origin.x +
      (basis.right.x * local.x + basis.up.x * local.y + basis.forward.x * local.z) * uniformScale,
    y:
      origin.y +
      (basis.right.y * local.x + basis.up.y * local.y + basis.forward.y * local.z) * uniformScale,
    z:
      origin.z +
      (basis.right.z * local.x + basis.up.z * local.y + basis.forward.z * local.z) * uniformScale,
  };
}

export const MIN_CAMERA_ZOOM = 0.6;
export const MAX_CAMERA_ZOOM = 2.2;
export const DEFAULT_CAMERA_ZOOM = 1.0;

export function createCamera(): Camera3D {
  return {
    yaw: 0.14,
    pitch: -0.09,
    targetYaw: 0.14,
    targetPitch: -0.09,
    zoom: DEFAULT_CAMERA_ZOOM,
    targetZoom: DEFAULT_CAMERA_ZOOM,
    distance: 3.55,
    targetDistance: 3.55,
    fov: 1.08,
    centerY: -0.05,
  };
}

export function updateCamera(cam: Camera3D, dt: number): void {
  const factor = 1 - Math.exp(-dt * 9.0);
  cam.yaw += (cam.targetYaw - cam.yaw) * factor;
  cam.pitch += (cam.targetPitch - cam.pitch) * factor;
  cam.zoom += (cam.targetZoom - cam.zoom) * factor;
  cam.distance += (cam.targetDistance - cam.distance) * factor;
}

export function getBouquetVerticalAnchor(width: number, height: number): number {
  return height > width ? 0.45 : 0.48;
}

export function projectVec3(
  p: Vec3,
  cam: Camera3D,
  width: number,
  height: number,
  sinY: number,
  cosY: number,
  sinP: number,
  cosP: number,
): ProjectedPoint {
  const py = p.y - cam.centerY;

  // Yaw around Y axis
  const rx = p.x * cosY - p.z * sinY;
  const rz1 = p.x * sinY + p.z * cosY;

  // Pitch around X axis
  const ry = py * cosP - rz1 * sinP;
  const rz = py * sinP + rz1 * cosP;

  const camZ = cam.distance / cam.zoom + rz;
  if (camZ <= 0.25) {
    return { sx: 0, sy: 0, scale: 0, depth: camZ, visible: false };
  }

  const minDim = Math.min(width, height);
  const focal = minDim * cam.fov;
  const invZ = focal / camZ;

  const verticalAnchor = getBouquetVerticalAnchor(width, height);

  return {
    sx: width * 0.5 + rx * invZ,
    sy: height * verticalAnchor - ry * invZ,
    scale: invZ / (minDim * 0.27),
    depth: camZ,
    visible: true,
  };
}

function pointSegmentDistanceSq(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number,
): number {
  const dx = bx - ax;
  const dy = by - ay;
  const lenSq = dx * dx + dy * dy;
  if (lenSq < 1e-8) return (px - ax) * (px - ax) + (py - ay) * (py - ay);
  const t = clamp(((px - ax) * dx + (py - ay) * dy) / lenSq, 0, 1);
  const projX = ax + t * dx;
  const projY = ay + t * dy;
  return (px - projX) * (px - projX) + (py - projY) * (py - projY);
}

/**
 * Ramer-Douglas-Peucker simplification for compact, silky user freehand strokes.
 */
export function simplifyPolyline(
  points: ReadonlyArray<[number, number]>,
  epsilon = 0.008,
  maxPoints = 64,
): Array<[number, number]> {
  if (points.length <= 2) return points.map((p) => [p[0], p[1]]);

  const epsSq = epsilon * epsilon;
  const keep = new Uint8Array(points.length);
  keep[0] = 1;
  keep[points.length - 1] = 1;

  const stack: Array<[number, number]> = [[0, points.length - 1]];
  while (stack.length > 0) {
    const [start, end] = stack.pop()!;
    if (end <= start + 1) continue;
    const [ax, ay] = points[start]!;
    const [bx, by] = points[end]!;
    let maxDistSq = -1;
    let maxIdx = -1;
    for (let i = start + 1; i < end; i++) {
      const [px, py] = points[i]!;
      const dSq = pointSegmentDistanceSq(px, py, ax, ay, bx, by);
      if (dSq > maxDistSq) {
        maxDistSq = dSq;
        maxIdx = i;
      }
    }
    if (maxDistSq > epsSq && maxIdx > 0) {
      keep[maxIdx] = 1;
      stack.push([start, maxIdx], [maxIdx, end]);
    }
  }

  let result: Array<[number, number]> = [];
  for (let i = 0; i < points.length; i++) {
    if (keep[i]) {
      const pt = points[i]!;
      result.push([Math.round(pt[0] * 1000) / 1000, Math.round(pt[1] * 1000) / 1000]);
    }
  }

  if (result.length > maxPoints) {
    const sampled: Array<[number, number]> = [];
    for (let i = 0; i < maxPoints; i++) {
      const idx = Math.round((i / (maxPoints - 1)) * (result.length - 1));
      sampled.push(result[idx]!);
    }
    result = sampled;
  }

  return result;
}
