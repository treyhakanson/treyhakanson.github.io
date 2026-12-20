import { describe, expect, it } from "vitest";
import {
  CURIOUS_AFTER,
  CURIOUS_CYCLE,
  CURIOUS_MS,
  HAPPY_MS,
  SLEEPY_AFTER,
  SURPRISE_MS,
  SURPRISE_SPEED,
  createMood,
  expressionAt,
  nudged,
  petted,
  pointerMoved,
} from "../fox/mood";
import { EXPRESSIONS, NEUTRAL, dampPose } from "../fox/pose";

describe("mood", () => {
  it("starts neutral", () => {
    expect(expressionAt(createMood(0), 0)).toBe("neutral");
  });

  it("gets curious after a quiet spell, on and off", () => {
    const mood = createMood(0);
    expect(expressionAt(mood, CURIOUS_AFTER - 1)).toBe("neutral");
    expect(expressionAt(mood, CURIOUS_AFTER)).toBe("curious");
    expect(expressionAt(mood, CURIOUS_AFTER + CURIOUS_MS)).toBe("neutral");
    expect(expressionAt(mood, CURIOUS_AFTER + CURIOUS_CYCLE)).toBe("curious");
  });

  it("falls asleep when left alone", () => {
    expect(expressionAt(createMood(0), SLEEPY_AFTER)).toBe("sleepy");
  });

  it("is startled by a fast pointer, briefly", () => {
    const mood = pointerMoved(createMood(0), SURPRISE_SPEED, 100);
    expect(expressionAt(mood, 100)).toBe("surprised");
    expect(expressionAt(mood, 100 + SURPRISE_MS)).toBe("neutral");
  });

  it("stays calm for a slow pointer", () => {
    const mood = pointerMoved(createMood(0), SURPRISE_SPEED / 4, 100);
    expect(expressionAt(mood, 100)).toBe("neutral");
  });

  it("wakes with a start, however gently it is woken", () => {
    const mood = pointerMoved(createMood(0), 0.01, SLEEPY_AFTER + 5);
    expect(expressionAt(mood, SLEEPY_AFTER + 5)).toBe("surprised");
  });

  it("stays awake on a nudge without being startled", () => {
    const mood = nudged(createMood(0), SLEEPY_AFTER - 1);
    expect(expressionAt(mood, SLEEPY_AFTER + 10)).toBe("neutral");
  });

  it("is happy while petted, even mid-startle", () => {
    const startled = pointerMoved(createMood(0), SURPRISE_SPEED * 2, 100);
    const mood = petted(startled, 200);
    expect(expressionAt(mood, 200)).toBe("happy");
    expect(expressionAt(mood, 200 + HAPPY_MS - 1)).toBe("happy");
    expect(expressionAt(mood, 200 + HAPPY_MS)).toBe("neutral");
  });
});

describe("dampPose", () => {
  it("converges on the target expression", () => {
    const pose = { ...NEUTRAL };
    for (let i = 0; i < 240; i++) dampPose(pose, EXPRESSIONS.happy, 9, 1 / 60);
    for (const key of Object.keys(pose) as (keyof typeof pose)[]) {
      expect(pose[key]).toBeCloseTo(EXPRESSIONS.happy[key], 3);
    }
  });

  it("moves part of the way in one frame", () => {
    const pose = { ...NEUTRAL };
    dampPose(pose, EXPRESSIONS.happy, 9, 1 / 60);
    expect(pose.blush).toBeGreaterThan(0);
    expect(pose.blush).toBeLessThan(1);
  });

  it("leaves the presets untouched", () => {
    const pose = { ...NEUTRAL };
    dampPose(pose, EXPRESSIONS.surprised, 9, 1);
    expect(NEUTRAL.eyeOpen).toBe(1);
    expect(EXPRESSIONS.surprised.eyeOpen).toBe(1.5);
  });
});
