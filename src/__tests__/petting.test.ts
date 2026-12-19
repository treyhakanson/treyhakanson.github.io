import { describe, expect, it } from "vitest";
import { Mesh, PerspectiveCamera, SphereGeometry } from "three";
import { hitsFox, pressSpring, spawnHeart, stepSpring } from "../fox/petting";

describe("hitsFox", () => {
  const canvas = { left: 100, top: 50, width: 400, height: 400 };
  const camera = new PerspectiveCamera(28, 1, 0.1, 50);
  camera.position.z = 7;
  camera.updateMatrixWorld();
  const ball = new Mesh(new SphereGeometry(1));
  ball.updateMatrixWorld();

  it("hits in the middle of the canvas, where the fox is", () => {
    expect(hitsFox({ x: 300, y: 250 }, canvas, camera, ball)).toBe(true);
  });

  it("misses in the empty corners of the canvas", () => {
    expect(hitsFox({ x: 110, y: 60 }, canvas, camera, ball)).toBe(false);
    expect(hitsFox({ x: 490, y: 440 }, canvas, camera, ball)).toBe(false);
  });

  it("misses when the canvas has no size yet", () => {
    const empty = { left: 0, top: 0, width: 0, height: 0 };
    expect(hitsFox({ x: 0, y: 0 }, empty, camera, ball)).toBe(false);
  });
});

describe("squash spring", () => {
  it("dips when pressed and settles back to rest", () => {
    const spring = { value: 0, velocity: 0 };
    pressSpring(spring);
    let lowest = 0;
    for (let i = 0; i < 240; i++) {
      stepSpring(spring, 1 / 60);
      lowest = Math.min(lowest, spring.value);
    }
    expect(lowest).toBeLessThan(-0.02);
    expect(spring.value).toBeCloseTo(0, 3);
    expect(spring.velocity).toBeCloseTo(0, 2);
  });

  it("never flattens the fox, however hard it is petted", () => {
    const spring = { value: 0, velocity: 0 };
    for (let i = 0; i < 600; i++) {
      pressSpring(spring);
      stepSpring(spring, 1 / 60);
      expect(spring.value).toBeGreaterThanOrEqual(-0.16);
    }
  });
});

describe("spawnHeart", () => {
  it("adds a heart where the fox was petted and removes it afterwards", () => {
    const stage = document.createElement("div");
    document.body.append(stage);
    spawnHeart(stage, { x: 120, y: 80 });

    const heart = stage.querySelector<HTMLElement>(".FoxHeart");
    expect(heart).not.toBeNull();
    expect(heart?.style.left).toBe("120px");
    expect(heart?.style.top).toBe("80px");
    expect(heart?.getAttribute("aria-hidden")).toBe("true");

    heart?.dispatchEvent(new Event("animationend"));
    expect(stage.querySelector(".FoxHeart")).toBeNull();
    stage.remove();
  });
});
