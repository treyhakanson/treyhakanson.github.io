/** Where the fox is looking. Pure maths, no three.js. */

export interface Look {
  /** Turn right (+) / left (-), radians. */
  yaw: number;
  /** Nod down (+) / up (-), radians. */
  pitch: number;
}

export interface Point {
  x: number;
  y: number;
}

export interface Box {
  left: number;
  top: number;
  width: number;
  height: number;
}

export const MAX_YAW = 0.62;
export const MAX_PITCH = 0.42;

/**
 * Head rotation that faces a pointer. The fox turns fully once the pointer is
 * half a viewport away from the centre of its canvas, so it still reacts when
 * the cursor is over the text on the other side of the page.
 */
export function lookAt(
  pointer: Point,
  canvas: Box,
  viewport: { width: number; height: number },
): Look {
  const cx = canvas.left + canvas.width / 2;
  const cy = canvas.top + canvas.height / 2;
  const dx = clamp((pointer.x - cx) / (viewport.width / 2), -1, 1);
  const dy = clamp((pointer.y - cy) / (viewport.height / 2), -1, 1);
  return { yaw: dx * MAX_YAW, pitch: dy * MAX_PITCH };
}

/** A slow wander for when nothing is pointing at the page. */
export function idleLook(seconds: number): Look {
  return {
    yaw: Math.sin(seconds * 0.45) * 0.28 + Math.sin(seconds * 0.17) * 0.12,
    pitch: Math.sin(seconds * 0.31 + 1.3) * 0.1,
  };
}

/**
 * Frame-rate independent easing: move `current` toward `target`, covering
 * most of the distance in about 1/lambda seconds.
 */
export function damp(
  current: number,
  target: number,
  lambda: number,
  dt: number,
): number {
  return current + (target - current) * (1 - Math.exp(-lambda * dt));
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}
