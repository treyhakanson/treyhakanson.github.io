/**
 * Signed distance helpers: negative inside a shape, positive outside. Shapes
 * are merged with smooth unions so they flow into one another instead of
 * meeting at a crease. Scalars throughout, since these run a few hundred
 * thousand times while the fox is being meshed.
 */

export type Field = (x: number, y: number, z: number) => number;

/** Approximate distance to an axis-aligned ellipsoid centred on the origin. */
export function ellipsoid(
  x: number,
  y: number,
  z: number,
  rx: number,
  ry: number,
  rz: number,
): number {
  const k0 = Math.hypot(x / rx, y / ry, z / rz);
  const k1 = Math.hypot(x / (rx * rx), y / (ry * ry), z / (rz * rz));
  if (k1 === 0) return -Math.min(rx, ry, rz);
  return (k0 * (k0 - 1)) / k1;
}

/**
 * Distance to a "round cone": a capsule from A (radius r1) to B (radius r2),
 * tapering between them.
 */
export function roundCone(
  px: number,
  py: number,
  pz: number,
  ax: number,
  ay: number,
  az: number,
  r1: number,
  bx: number,
  by: number,
  bz: number,
  r2: number,
): number {
  const bax = bx - ax;
  const bay = by - ay;
  const baz = bz - az;
  const l2 = bax * bax + bay * bay + baz * baz;
  const rr = r1 - r2;
  const a2 = l2 - rr * rr;
  const il2 = 1 / l2;

  const pax = px - ax;
  const pay = py - ay;
  const paz = pz - az;
  const y = pax * bax + pay * bay + paz * baz;
  const z = y - l2;
  const qx = pax * l2 - bax * y;
  const qy = pay * l2 - bay * y;
  const qz = paz * l2 - baz * y;
  const x2 = qx * qx + qy * qy + qz * qz;
  const y2 = y * y * l2;
  const z2 = z * z * l2;

  const k = Math.sign(rr) * rr * rr * x2;
  if (Math.sign(z) * a2 * z2 > k) return Math.sqrt(x2 + z2) * il2 - r2;
  if (Math.sign(y) * a2 * y2 < k) return Math.sqrt(x2 + y2) * il2 - r1;
  return (Math.sqrt(x2 * a2 * il2) + y * rr) * il2 - r1;
}

/** Union that rounds the join over a distance of about `k`. */
export function smin(a: number, b: number, k: number): number {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
}

/** Intersection with a rounded join; `smax(a, -b, k)` carves b out of a. */
export function smax(a: number, b: number, k: number): number {
  return -smin(-a, -b, k);
}

export function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.min(1, Math.max(0, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/** Unit surface normal of a field at a point, by central differences. */
export function gradient(
  field: Field,
  x: number,
  y: number,
  z: number,
  eps = 0.01,
): [number, number, number] {
  const dx = field(x + eps, y, z) - field(x - eps, y, z);
  const dy = field(x, y + eps, z) - field(x, y - eps, z);
  const dz = field(x, y, z + eps) - field(x, y, z - eps);
  const length = Math.hypot(dx, dy, dz) || 1;
  return [dx / length, dy / length, dz / length];
}
