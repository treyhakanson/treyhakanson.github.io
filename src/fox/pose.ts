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
