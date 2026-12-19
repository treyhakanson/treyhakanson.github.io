import {
  DirectionalLight,
  HemisphereLight,
  PerspectiveCamera,
  Scene,
  WebGLRenderer,
} from "three";
import { applyPose, buildFox } from "./buildFox";
import type { Fox } from "./buildFox";
import { NEUTRAL } from "./pose";
import type { Pose } from "./pose";
import { MAX_PITCH, MAX_YAW, damp, idleLook, lookAt } from "./tracking";
import type { Look, Point } from "./tracking";

const FOV = 28;
/** Half-extents the camera must keep in view, in head units. */
const FIT_HALF_HEIGHT = 1.6;
const FIT_HALF_WIDTH = 1.65;
const MAX_PIXEL_RATIO = 2;
/** The ears make the head top-heavy; it sits a little low to look centred. */
const REST_Y = -0.3;
/** How long after a touch ends the fox keeps looking at it, ms. */
const TOUCH_LINGER = 1500;

/**
 * Owns the renderer, the fox and the frame loop. Constructing it throws when
 * WebGL is unavailable, which callers treat as "show the fallback".
 */
export class FoxScene {
  private readonly canvas: HTMLCanvasElement;
  private readonly renderer: WebGLRenderer;
  private readonly scene = new Scene();
  private readonly camera = new PerspectiveCamera(FOV, 1, 0.1, 50);
  private readonly fox: Fox;
  private readonly pose: Pose = { ...NEUTRAL };

  private readonly look: Look = { yaw: 0, pitch: 0 };
  private readonly gaze: Look = { yaw: 0, pitch: 0 };
  private pointer: Point | null = null;
  /** When a lifted touch stops counting as "pointing", ms; 0 for never. */
  private pointerExpires = 0;

  private readonly resizeObserver: ResizeObserver;
  private readonly intersectionObserver: IntersectionObserver;
  private readonly abort = new AbortController();
  private frame = 0;
  private lastTime = 0;
  private started = false;
  private onScreen = true;
  private running = false;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, MAX_PIXEL_RATIO));

    this.fox = buildFox();
    this.fox.root.position.y = REST_Y;
    this.scene.add(this.fox.root);

    this.scene.add(new HemisphereLight(0xfff4e6, 0xb86a3a, 1.5));
    const key = new DirectionalLight(0xffffff, 2.1);
    key.position.set(2.5, 3.5, 5);
    this.scene.add(key);
    const rim = new DirectionalLight(0xffc38a, 0.9);
    rim.position.set(-4, 1.5, -2);
    this.scene.add(rim);

    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(canvas);
    this.resize();

    // Don't spend frames on a fox nobody can see.
    this.intersectionObserver = new IntersectionObserver(([entry]) => {
      this.onScreen = entry?.isIntersecting ?? true;
      this.sync();
    });
    this.intersectionObserver.observe(canvas);

    const options = { signal: this.abort.signal, passive: true };
    document.addEventListener("visibilitychange", () => this.sync(), options);
    window.addEventListener("pointermove", this.onPointerMove, options);
    window.addEventListener("pointerdown", this.onPointerMove, options);
    window.addEventListener("pointerup", this.onPointerEnd, options);
    window.addEventListener("pointercancel", this.onPointerEnd, options);
    // The cursor leaving the window altogether.
    document.documentElement.addEventListener(
      "pointerleave",
      () => (this.pointer = null),
      options,
    );
  }

  start(): void {
    this.started = true;
    this.sync();
  }

  dispose(): void {
    this.started = false;
    this.sync();
    this.abort.abort();
    this.resizeObserver.disconnect();
    this.intersectionObserver.disconnect();
    this.fox.dispose();
    this.renderer.dispose();
  }

  /** Run the loop only while started, on screen and in a visible tab. */
  private sync(): void {
    const should = this.started && this.onScreen && !document.hidden;
    if (should === this.running) return;
    this.running = should;
    if (should) {
      this.lastTime = performance.now();
      this.frame = requestAnimationFrame(this.tick);
    } else {
      cancelAnimationFrame(this.frame);
    }
  }

  private readonly onPointerMove = (event: PointerEvent) => {
    this.pointer = { x: event.clientX, y: event.clientY };
    this.pointerExpires = 0;
  };

  private readonly onPointerEnd = (event: PointerEvent) => {
    // A mouse stays where it is; a finger is gone once it lifts.
    if (event.pointerType !== "mouse") {
      this.pointerExpires = performance.now() + TOUCH_LINGER;
    }
  };

  private readonly tick = (now: number) => {
    if (!this.running) return;
    // Clamp so a backgrounded tab doesn't come back with one huge step.
    const dt = Math.min(0.05, (now - this.lastTime) / 1000);
    this.lastTime = now;
    this.update(dt, now);
    this.renderer.render(this.scene, this.camera);
    this.frame = requestAnimationFrame(this.tick);
  };

  /** Advance the fox by `dt` seconds. `now` is in milliseconds. */
  private update(dt: number, now: number): void {
    const seconds = now / 1000;
    const { fox } = this;

    if (this.pointerExpires && now > this.pointerExpires) {
      this.pointer = null;
      this.pointerExpires = 0;
    }

    const target = this.pointer
      ? lookAt(this.pointer, this.canvas.getBoundingClientRect(), {
          width: window.innerWidth,
          height: window.innerHeight,
        })
      : idleLook(seconds);

    // The head follows with some weight; the eyes get there first.
    this.look.yaw = damp(this.look.yaw, target.yaw, 7, dt);
    this.look.pitch = damp(this.look.pitch, target.pitch, 7, dt);
    this.gaze.yaw = damp(this.gaze.yaw, target.yaw, 18, dt);
    this.gaze.pitch = damp(this.gaze.pitch, target.pitch, 18, dt);

    fox.root.rotation.y = this.look.yaw;
    fox.root.rotation.x = this.look.pitch;
    // Breathing.
    fox.root.position.y = REST_Y + Math.sin(seconds * 1.7) * 0.022;

    applyPose(fox, this.pose);

    const shiftX = (this.gaze.yaw / MAX_YAW) * 0.035;
    const shiftY = (-this.gaze.pitch / MAX_PITCH) * 0.03;
    fox.eyes.left.position.x = fox.eyeRest.left.x + shiftX;
    fox.eyes.right.position.x = fox.eyeRest.right.x + shiftX;
    fox.eyes.left.position.y = fox.eyeRest.left.y + shiftY;
    fox.eyes.right.position.y = fox.eyeRest.right.y + shiftY;
  }

  private resize(): void {
    const width = this.canvas.clientWidth;
    const height = this.canvas.clientHeight;
    if (width === 0 || height === 0) return;

    this.renderer.setSize(width, height, false);
    const aspect = width / height;
    this.camera.aspect = aspect;
    // Back the camera off until the whole head fits both ways.
    const halfHeight = Math.max(FIT_HALF_HEIGHT, FIT_HALF_WIDTH / aspect);
    this.camera.position.z = halfHeight / Math.tan((FOV * Math.PI) / 360);
    this.camera.updateProjectionMatrix();
    if (!this.running) this.renderer.render(this.scene, this.camera);
  }
}
