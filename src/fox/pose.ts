/**
 * A facial expression as plain numbers. The scene eases its current pose
 * toward a target pose every frame, so any expression blends into any other.
 */
export interface Pose {
  /** 0 = shut, 1 = normal, above 1 = wide. */
  eyeOpen: number;
  /** 0..1: swaps the round eyes for happy "^ ^" arcs. */
  eyeSmile: number;
  /** Brows up (+) or down (-), in head units. */
  browRaise: number;
  /** Inner brow ends up (+, worried) or down (-, stern), radians. */
  browTilt: number;
  /** Ears splay outwards (+) or pull together (-), radians. */
  earSpread: number;
  /** Ears fold back (+) or prick forward (-), radians. */
  earBack: number;
  /** Extra lift on the left ear alone, for a quizzical look. */
  earCock: number;
  /** -1 frown .. 1 smile. */
  mouthCurve: number;
  /** 0..1 open mouth. */
  mouthOpen: number;
  /** 0..1 cheek blush opacity. */
  blush: number;
  /** Head roll, radians. */
  headTilt: number;
}

export const NEUTRAL: Pose = {
  eyeOpen: 1,
  eyeSmile: 0,
  browRaise: 0,
  browTilt: 0,
  earSpread: 0,
  earBack: 0,
  earCock: 0,
  mouthCurve: 0.45,
  mouthOpen: 0,
  blush: 0,
  headTilt: 0,
};

export type Expression = "neutral" | "curious" | "surprised" | "happy" | "sleepy";

export const EXPRESSIONS: Record<Expression, Pose> = {
  neutral: NEUTRAL,
  // Head cocked, one ear up: "what are you doing?"
  curious: {
    ...NEUTRAL,
    eyeOpen: 1.12,
    browRaise: 0.05,
    browTilt: 0.12,
    earBack: -0.12,
    earCock: 0.28,
    mouthCurve: 0.2,
    headTilt: 0.2,
  },
  // Wide eyes, ears bolt upright, mouth open.
  surprised: {
    ...NEUTRAL,
    eyeOpen: 1.5,
    browRaise: 0.11,
    earSpread: -0.14,
    earBack: -0.22,
    mouthCurve: 0.1,
    mouthOpen: 0.75,
  },
  // Being petted: eyes squeezed into arcs, ears flat, big grin, blush.
  happy: {
    ...NEUTRAL,
    eyeSmile: 1,
    browRaise: 0.04,
    earSpread: 0.28,
    earBack: 0.5,
    mouthCurve: 1.15,
    mouthOpen: 0.6,
    blush: 1,
  },
  // Nodding off.
  sleepy: {
    ...NEUTRAL,
    eyeOpen: 0.26,
    browRaise: -0.04,
    browTilt: -0.1,
    earSpread: 0.3,
    earBack: 0.2,
    mouthCurve: 0.25,
    headTilt: -0.08,
  },
};

const KEYS = Object.keys(NEUTRAL) as (keyof Pose)[];

/**
 * Ease `current` toward `target` in place. Frame-rate independent: most of
 * the distance is covered in about 1/lambda seconds.
 */
export function dampPose(
  current: Pose,
  target: Pose,
  lambda: number,
  dt: number,
): void {
  const t = 1 - Math.exp(-lambda * dt);
  for (const key of KEYS) {
    current[key] += (target[key] - current[key]) * t;
  }
}
