import { describe, expect, it } from "vitest";
import {
  BLUSH,
  EYE,
  earWeight,
  headField,
  headPaint,
  jawField,
} from "../fox/foxShape";

describe("fox shape", () => {
  it("is solid in the middle and empty far away", () => {
    expect(headField(0, 0, 0)).toBeLessThan(0);
    expect(headField(0, 0, 3)).toBeGreaterThan(0);
    expect(jawField(0, -0.45, 0.7)).toBeLessThan(0);
  });

  it("is symmetric left to right", () => {
    for (const [x, y, z] of [
      [0.4, 0.2, 0.7],
      [0.7, 1.2, -0.1],
      [1.1, -0.4, 0],
    ] as const) {
      expect(headField(-x, y, z)).toBeCloseTo(headField(x, y, z), 10);
    }
  });

  it("has ears above the skull and a snout in front of it", () => {
    expect(headField(0.7, 1.3, -0.17)).toBeLessThan(0);
    expect(headField(0, -0.28, 1.2)).toBeLessThan(0);
    // The gap between the ears is open air.
    expect(headField(0, 1.3, -0.15)).toBeGreaterThan(0);
  });

  it("anchors the eyes and blush on the front of the face", () => {
    for (const anchor of [EYE, BLUSH]) {
      expect(anchor.position[2]).toBeGreaterThan(0.3);
      expect(anchor.normal[2]).toBeGreaterThan(0.3);
      expect(Math.hypot(...anchor.normal)).toBeCloseTo(1);
    }
  });

  it("paints the forehead orange, the cheeks cream and the ear tips dark", () => {
    expect(headPaint(0, 0.6, 0.7, 0).cream).toBe(0);
    expect(headPaint(0.9, -0.5, 0.2, 0).cream).toBe(1);
    expect(headPaint(0.78, 1.55, -0.2, 0).dark).toBe(1);
    expect(headPaint(0, 0.6, 0.7, 0).dark).toBe(0);
  });

  it("lets the ears bend but holds the skull still", () => {
    expect(earWeight(0.74, 1.3, -0.18)).toBe(1);
    expect(earWeight(0, 0.9, 0)).toBe(0);
    expect(earWeight(0, -0.3, 1.1)).toBe(0);
  });
});
