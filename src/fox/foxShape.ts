/**
 * The fox's form, as signed distance fields: one blended volume for the head
 * (skull, cheeks, fur flares, snout and ears flowing into each other) and one
 * for the lower jaw. Also where the paint goes. No three.js here.
 *
 * Head units: the skull is about one unit in radius, +y is up and +z faces
 * the viewer. The head is symmetric, so shapes are described for x >= 0 and
 * evaluated at |x|.
 */
import { ellipsoid, gradient, roundCone, smax, smin, smoothstep } from "./sdf";
import type { Bounds } from "./surfaceNets";

type Vec3 = [number, number, number];

/** Grid size the fields are meshed at. Bigger is chunkier and lower-poly. */
export const CELL = 0.04;

export const HEAD_BOUNDS: Bounds = { min: [-1.7, -1.25, -1.2], max: [1.7, 1.85, 1.6] };
export const JAW_BOUNDS: Bounds = { min: [-0.5, -1, 0], max: [0.5, -0.1, 1.35] };

// Ears: a tapering cone from base to tip, flattened front-to-back, with a
// scoop carved out of the front.
export const EAR_BASE: Vec3 = [0.5, 0.52, -0.12];
const EAR_TIP: Vec3 = [0.78, 1.5, -0.2];
const EAR_FLATTEN = 1.8;

/** Hinge of the lower jaw. */
export const JAW_PIVOT: Vec3 = [0, -0.4, 0.25];

function skull(ax: number, y: number, z: number): number {
  return ellipsoid(ax, y - 0.08, z + 0.05, 0.98, 0.9, 0.9);
}

function earOuter(ax: number, y: number, z: number): number {
  const zz = EAR_BASE[2] + (z - EAR_BASE[2]) * EAR_FLATTEN;
  return (
    roundCone(
      ax, y, zz,
      EAR_BASE[0], EAR_BASE[1], EAR_BASE[2], 0.38,
      EAR_TIP[0], EAR_TIP[1], EAR_BASE[2] + (EAR_TIP[2] - EAR_BASE[2]) * EAR_FLATTEN, 0.09,
    ) / EAR_FLATTEN
  );
}

function earScoop(ax: number, y: number, z: number): number {
  return roundCone(ax, y, z, 0.55, 0.8, 0.14, 0.2, 0.77, 1.36, -0.02, 0.05);
}

function ear(ax: number, y: number, z: number): number {
  return smax(earOuter(ax, y, z), -earScoop(ax, y, z), 0.05);
}

/** Three flares of cheek fur, sweeping out and back to soft points. */
function tufts(ax: number, y: number, z: number): number {
  const upper = roundCone(ax, y, z, 0.78, -0.24, 0.08, 0.27, 1.3, -0.02, -0.16, 0.06);
  const middle = roundCone(ax, y, z, 0.8, -0.42, 0.1, 0.31, 1.46, -0.42, -0.16, 0.06);
  const lower = roundCone(ax, y, z, 0.7, -0.56, 0.1, 0.28, 1.2, -0.86, -0.1, 0.06);
  return smin(smin(upper, middle, 0.14), lower, 0.14);
}

function snout(ax: number, y: number, z: number): number {
  return roundCone(ax, y, z, 0, -0.1, 0.5, 0.4, 0, -0.3, 1.2, 0.17);
}

/** The head before the eye sockets are pressed in. */
function headBase(x: number, y: number, z: number): number {
  const ax = Math.abs(x);
  let d = skull(ax, y, z);
  // Brow: a soft ridge over the eyes, so the face isn't a plain ball.
  d = smin(d, ellipsoid(ax - 0.36, y - 0.36, z - 0.62, 0.3, 0.16, 0.2), 0.18);
  d = smin(d, ellipsoid(ax - 0.5, y + 0.32, z - 0.2, 0.62, 0.45, 0.56), 0.2);
  d = smin(d, tufts(ax, y, z), 0.12);
  d = smin(d, snout(ax, y, z), 0.16);
  d = smin(d, ear(ax, y, z), 0.12);
  return d;
}

/** Walk in from the front until the surface is hit. */
function surfaceAt(x: number, y: number): Vec3 {
  let z = 2;
  for (let i = 0; i < 80; i++) {
    const d = headBase(x, y, z);
    if (d < 0.0005) break;
    z -= d * 0.8;
  }
  return [x, y, z];
}

export interface Anchor {
  position: Vec3;
  normal: Vec3;
}

function anchor(x: number, y: number): Anchor {
  const position = surfaceAt(x, y);
  return { position, normal: gradient(headBase, ...position) };
}

/** Where the right eye and right blush sit; mirror x for the left. */
export const EYE: Anchor = anchor(0.37, 0.12);
export const BLUSH: Anchor = anchor(0.74, -0.2);
export const NOSE: Vec3 = [0, -0.2, 1.33];

export function headField(x: number, y: number, z: number): number {
  const [ex, ey, ez] = EYE.position;
  const socket = ellipsoid(Math.abs(x) - ex, y - ey, z - ez, 0.17, 0.23, 0.07);
  return smax(headBase(x, y, z), -socket, 0.07);
}

function jawRadius(z: number): number {
  return 0.26 + (0.115 - 0.26) * Math.min(1, Math.max(0, (z - 0.4) / 0.6));
}

export function jawField(x: number, y: number, z: number): number {
  return roundCone(Math.abs(x), y, z, 0, -0.44, 0.4, 0.26, 0, -0.47, 1.0, 0.115);
}

/** How much of each paint a point on the head gets, each 0..1. */
export interface Paint {
  cream: number;
  dark: number;
  /** Inside-of-the-mouth colour. */
  mouth: number;
}

export function headPaint(x: number, y: number, z: number, ny: number): Paint {
  const ax = Math.abs(x);

  // Cream: the cheeks and their fur, and the sides and underside of the
  // snout. Orange runs down the top of the snout to the nose.
  const cheek = ellipsoid(ax - 0.72, y + 0.56, z - 0.2, 0.78, 0.42, 0.75);
  const fur = Math.max(tufts(ax, y, z) - 0.03, y + 0.02);
  const muzzle = Math.max(0.52 - z, y + 0.2 - ax * 1.3, y + 0.04);
  const cream = smoothstep(0.03, -0.03, Math.min(cheek, fur, muzzle));

  // Dark brown: inside the ears, and the ear tips.
  const scoop = smoothstep(0.07, 0.02, earScoop(ax, y, z));
  const tip = smoothstep(1.36, 1.5, y);
  const dark = Math.max(scoop, tip);

  // The roof of the mouth, hidden behind the jaw until it opens.
  const roof = z > 0.6 && ny < -0.6 && ax < jawRadius(z) * 0.7 ? 1 : 0;

  return { cream, dark, mouth: roof };
}

export function jawPaint(x: number, _y: number, z: number, ny: number): Paint {
  // The floor of the mouth, inside the lip.
  const floor = ny > 0.55 && Math.abs(x) < jawRadius(z) * 0.75 && z < 1.08 ? 1 : 0;
  return { cream: 1, dark: 0, mouth: floor };
}

/**
 * How firmly a head vertex belongs to an ear, 0..1. Ears bend from where
 * they leave the skull, so the join stretches instead of tearing.
 */
export function earWeight(x: number, y: number, z: number): number {
  const ax = Math.abs(x);
  if (earOuter(ax, y, z) > 0.12) return 0;
  return smoothstep(0.02, 0.24, skull(ax, y, z));
}
