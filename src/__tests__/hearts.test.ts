import { Vector3 } from "three";
import { describe, expect, it } from "vitest";
import { Hearts, heartScale } from "../fox/hearts";

describe("heartScale", () => {
  it("is nothing at either end and full size in the middle", () => {
    expect(heartScale(0)).toBe(0);
    expect(heartScale(1)).toBe(0);
    expect(heartScale(0.5)).toBe(1);
  });

  it("overshoots a little as it pops in", () => {
    expect(heartScale(0.15)).toBeGreaterThan(1);
  });
});

describe("Hearts", () => {
  it("starts a heart where the fox was petted and floats it upwards", () => {
    const hearts = new Hearts();
    hearts.spawn(new Vector3(0.2, 0.1, 1.9));
    expect(hearts.count).toBe(1);

    const mesh = hearts.group.children[0]!;
    expect(mesh.position.toArray()).toEqual([0.2, 0.1, 1.9]);
    hearts.update(0.3);
    expect(mesh.position.y).toBeGreaterThan(0.1);
    expect(mesh.scale.x).toBeGreaterThan(0);
    hearts.dispose();
  });

  it("removes a heart once its time is up", () => {
    const hearts = new Hearts();
    hearts.spawn(new Vector3());
    for (let i = 0; i < 100; i++) hearts.update(0.05);
    expect(hearts.count).toBe(0);
    expect(hearts.group.children).toHaveLength(0);
    hearts.dispose();
  });

  it("keeps only the newest hearts when petted very fast", () => {
    const hearts = new Hearts();
    for (let i = 0; i < 60; i++) hearts.spawn(new Vector3());
    expect(hearts.count).toBeLessThanOrEqual(24);
    hearts.dispose();
  });
});
