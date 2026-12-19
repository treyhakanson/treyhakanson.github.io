import { Raycaster, Vector2 } from "three";
import type { Camera, Object3D } from "three";
import type { Box, Point } from "./tracking";

const raycaster = new Raycaster();
const ndc = new Vector2();

/** Is this viewport point over the fox itself, not just its canvas? */
export function hitsFox(
  point: Point,
  canvas: Box,
  camera: Camera,
  fox: Object3D,
): boolean {
  if (canvas.width === 0 || canvas.height === 0) return false;
  ndc.set(
    ((point.x - canvas.left) / canvas.width) * 2 - 1,
    -(((point.y - canvas.top) / canvas.height) * 2 - 1),
  );
  raycaster.setFromCamera(ndc, camera);
  return raycaster.intersectObject(fox, true).length > 0;
}

/**
 * A damped spring for the squash when a hand lands on the head. `value` is 0
 * at rest and dips negative when pressed.
 */
export interface Spring {
  value: number;
  velocity: number;
}

const STIFFNESS = 220;
const DAMPING = 13;
/** Stops rapid petting from flattening the fox entirely. */
const MAX_SQUASH = 0.16;

export function pressSpring(spring: Spring): void {
  spring.velocity = Math.max(spring.velocity - 1.6, -2.4);
}

export function stepSpring(spring: Spring, dt: number): void {
  const accel = -STIFFNESS * spring.value - DAMPING * spring.velocity;
  spring.velocity += accel * dt;
  spring.value += spring.velocity * dt;
  if (spring.value < -MAX_SQUASH) {
    spring.value = -MAX_SQUASH;
    spring.velocity = Math.max(0, spring.velocity);
  }
}

/** Float a heart up from a viewport point inside `container`. */
export function spawnHeart(container: HTMLElement, point: Point): void {
  const box = container.getBoundingClientRect();
  const heart = document.createElement("span");
  heart.className = "FoxHeart";
  heart.textContent = "❤️";
  heart.setAttribute("aria-hidden", "true");
  heart.style.left = `${point.x - box.left}px`;
  heart.style.top = `${point.y - box.top}px`;
  heart.style.setProperty("--drift", `${Math.round(Math.random() * 80 - 40)}px`);
  heart.style.setProperty("--spin", `${Math.round(Math.random() * 40 - 20)}deg`);
  heart.addEventListener("animationend", () => heart.remove(), { once: true });
  container.append(heart);
}
