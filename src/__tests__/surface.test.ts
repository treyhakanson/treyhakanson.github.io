import { describe, expect, it } from "vitest";
import { ellipsoid, gradient, roundCone, smax, smin } from "../fox/sdf";
import { surfaceNets } from "../fox/surfaceNets";

const sphere = (x: number, y: number, z: number) => Math.hypot(x, y, z) - 1;

describe("sdf", () => {
  it("measures an ellipsoid: negative inside, zero on it, positive outside", () => {
    expect(ellipsoid(0, 0, 0, 2, 1, 1)).toBeLessThan(0);
    expect(ellipsoid(2, 0, 0, 2, 1, 1)).toBeCloseTo(0);
    expect(ellipsoid(0, 1, 0, 2, 1, 1)).toBeCloseTo(0);
    expect(ellipsoid(3, 0, 0, 2, 1, 1)).toBeGreaterThan(0);
  });

  it("measures a round cone at both ends and along its side", () => {
    const d = (x: number, y: number, z: number) =>
      roundCone(x, y, z, 0, 0, 0, 0.5, 0, 2, 0, 0.1);
    expect(d(0, -0.5, 0)).toBeCloseTo(0);
    expect(d(0, 2.1, 0)).toBeCloseTo(0);
    expect(d(0, 1, 0)).toBeLessThan(0);
    expect(d(1, 1, 0)).toBeGreaterThan(0);
    // Fatter at the wide end than the narrow one.
    expect(d(0.4, 0, 0)).toBeLessThan(0);
    expect(d(0.4, 2, 0)).toBeGreaterThan(0);
  });

  it("smooth union never lies outside either shape, and fills the join", () => {
    expect(smin(0.3, 1, 0.1)).toBeCloseTo(0.3);
    expect(smin(0.2, 0.2, 0.2)).toBeLessThan(0.2);
    expect(smax(0.3, -1, 0.1)).toBeCloseTo(0.3);
  });

  it("finds outward unit normals", () => {
    const [nx, ny, nz] = gradient(sphere, 0, 1, 0);
    expect(nx).toBeCloseTo(0);
    expect(ny).toBeCloseTo(1);
    expect(nz).toBeCloseTo(0);
  });
});

describe("surfaceNets", () => {
  const bounds = {
    min: [-1.3, -1.3, -1.3] as [number, number, number],
    max: [1.3, 1.3, 1.3] as [number, number, number],
  };
  const { positions, indices } = surfaceNets(sphere, bounds, 0.2);

  it("puts every vertex close to the surface", () => {
    expect(positions.length).toBeGreaterThan(0);
    for (let i = 0; i < positions.length; i += 3) {
      const r = Math.hypot(positions[i]!, positions[i + 1]!, positions[i + 2]!);
      expect(Math.abs(r - 1)).toBeLessThan(0.1);
    }
  });

  it("makes a closed skin: every edge is shared by exactly two triangles", () => {
    const edges = new Map<string, number>();
    for (let i = 0; i < indices.length; i += 3) {
      for (let e = 0; e < 3; e++) {
        const a = indices[i + e]!;
        const b = indices[i + ((e + 1) % 3)]!;
        const key = a < b ? `${a}:${b}` : `${b}:${a}`;
        edges.set(key, (edges.get(key) ?? 0) + 1);
      }
    }
    expect([...edges.values()].every((n) => n === 2)).toBe(true);
  });

  it("winds triangles so they face outwards", () => {
    for (let i = 0; i < indices.length; i += 3) {
      const [a, b, c] = [indices[i]! * 3, indices[i + 1]! * 3, indices[i + 2]! * 3];
      const ux = positions[b]! - positions[a]!;
      const uy = positions[b + 1]! - positions[a + 1]!;
      const uz = positions[b + 2]! - positions[a + 2]!;
      const vx = positions[c]! - positions[a]!;
      const vy = positions[c + 1]! - positions[a + 1]!;
      const vz = positions[c + 2]! - positions[a + 2]!;
      const nx = uy * vz - uz * vy;
      const ny = uz * vx - ux * vz;
      const nz = ux * vy - uy * vx;
      const out =
        nx * positions[a]! + ny * positions[a + 1]! + nz * positions[a + 2]!;
      expect(out).toBeGreaterThanOrEqual(0);
    }
  });
});
