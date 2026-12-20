import { describe, expect, it } from "vitest";
import { MAX_PITCH, MAX_YAW, damp, idleLook, lookAt } from "../fox/tracking";

const canvas = { left: 0, top: 0, width: 600, height: 800 };
const viewport = { width: 1200, height: 800 };

describe("lookAt", () => {
  it("looks straight ahead when the pointer is on the canvas centre", () => {
    const look = lookAt({ x: 300, y: 400 }, canvas, viewport);
    expect(look.yaw).toBeCloseTo(0);
    expect(look.pitch).toBeCloseTo(0);
  });

  it("turns right and down toward a pointer that is right of and below it", () => {
    const look = lookAt({ x: 600, y: 600 }, canvas, viewport);
    expect(look.yaw).toBeGreaterThan(0);
    expect(look.pitch).toBeGreaterThan(0);
  });

  it("turns left and up toward a pointer that is left of and above it", () => {
    const look = lookAt({ x: 100, y: 100 }, canvas, viewport);
    expect(look.yaw).toBeLessThan(0);
    expect(look.pitch).toBeLessThan(0);
  });

  it("never turns past its limits", () => {
    const look = lookAt({ x: 99999, y: -99999 }, canvas, viewport);
    expect(look.yaw).toBeCloseTo(MAX_YAW);
    expect(look.pitch).toBeCloseTo(-MAX_PITCH);
  });
});

describe("idleLook", () => {
  it("stays well inside the limits", () => {
    for (let t = 0; t < 120; t += 0.37) {
      const look = idleLook(t);
      expect(Math.abs(look.yaw)).toBeLessThan(MAX_YAW);
      expect(Math.abs(look.pitch)).toBeLessThan(MAX_PITCH);
    }
  });
});

describe("damp", () => {
  it("moves toward the target without overshooting", () => {
    const next = damp(0, 1, 8, 1 / 60);
    expect(next).toBeGreaterThan(0);
    expect(next).toBeLessThan(1);
  });

  it("does not move when no time has passed", () => {
    expect(damp(0.3, 1, 8, 0)).toBe(0.3);
  });

  it("ends up in the same place whatever the frame rate", () => {
    let coarse = 0;
    for (let i = 0; i < 30; i++) coarse = damp(coarse, 1, 8, 1 / 30);
    let fine = 0;
    for (let i = 0; i < 120; i++) fine = damp(fine, 1, 8, 1 / 120);
    expect(coarse).toBeCloseTo(fine, 6);
  });
});
