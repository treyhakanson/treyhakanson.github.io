import type { Expression } from "./pose";

/**
 * What the fox has recently been through. Which expression that adds up to is
 * a pure function of this and the clock, so it can be tested without a scene.
 * All times are milliseconds.
 */
export interface Mood {
  /** Last time anything happened on the page. */
  lastInput: number;
  surprisedUntil: number;
  happyUntil: number;
}

/** Pointer speed, px/ms, that counts as a sudden movement. */
export const SURPRISE_SPEED = 2.4;
export const SURPRISE_MS = 900;
export const HAPPY_MS = 1600;
/** Quiet time before the fox starts wondering what you're up to. */
export const CURIOUS_AFTER = 3000;
/** Curiosity comes and goes: this long on, out of every cycle. */
export const CURIOUS_MS = 3500;
export const CURIOUS_CYCLE = 8000;
/** Quiet time before it dozes off. */
export const SLEEPY_AFTER = 20000;

export function createMood(now: number): Mood {
  return { lastInput: now, surprisedUntil: 0, happyUntil: 0 };
}

export function expressionAt(mood: Mood, now: number): Expression {
  if (now < mood.happyUntil) return "happy";
  if (now < mood.surprisedUntil) return "surprised";

  const quiet = now - mood.lastInput;
  if (quiet >= SLEEPY_AFTER) return "sleepy";
  if (quiet >= CURIOUS_AFTER) {
    return (quiet - CURIOUS_AFTER) % CURIOUS_CYCLE < CURIOUS_MS
      ? "curious"
      : "neutral";
  }
  return "neutral";
}

/** The pointer moved at `speed` px/ms. Fast moves, and being woken, startle. */
export function pointerMoved(mood: Mood, speed: number, now: number): Mood {
  const asleep = expressionAt(mood, now) === "sleepy";
  const startled = asleep || speed >= SURPRISE_SPEED;
  return {
    ...mood,
    lastInput: now,
    surprisedUntil: startled ? now + SURPRISE_MS : mood.surprisedUntil,
  };
}

/** Something else happened (a scroll, a key press): stay awake, no startle. */
export function nudged(mood: Mood, now: number): Mood {
  return { ...mood, lastInput: now };
}

/** Petting trumps everything, and cancels any startle in progress. */
export function petted(_mood: Mood, now: number): Mood {
  return { lastInput: now, surprisedUntil: 0, happyUntil: now + HAPPY_MS };
}
