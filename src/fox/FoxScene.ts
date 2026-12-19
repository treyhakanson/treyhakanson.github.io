import {
  DirectionalLight,
  HemisphereLight,
  PerspectiveCamera,
  Scene,
  WebGLRenderer,
} from "three";
import { applyPose, buildFox } from "./buildFox";
import type { Fox } from "./buildFox";
import { createMood, expressionAt, nudged, pointerMoved } from "./mood";
import type { Mood } from "./mood";
import { EXPRESSIONS, NEUTRAL, dampPose } from "./pose";
import type { Expression, Pose } from "./pose";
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
const BLINK_MS = 150;
const FLICK_MS = 280;

/** How quickly the face settles into each expression. */
const POSE_SPEED: Record<Expression, number> = {
  neutral: 7,
  curious: 6,
  surprised: 22,
  happy: 14,
  sleepy: 2.5,
};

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
  /** The eased expression, before blinks and flicks are layered on. */
  private readonly pose: Pose = { ...NEUTRAL };
  /** What is actually drawn this frame. */
  private readonly shown: Pose = { ...NEUTRAL };
  private mood: Mood = createMood(performance.now());
  private nextBlink = performance.now() + 2000;
  private nextFlick = performance.now() + 5000;
  private lastMove = 0;
  /** Debugging aid: hold one expression regardless of mood. */
  private forced: Expression | null = null;

  private readonly look: Look = { yaw: 0, pitch: 0 };
  private readonly gaze: Look = { yaw: 0, pitch: 0 };
  private pointer: Point | null = null;
  /** When a lifted touch stops counting as "pointing", ms; 0 for never. */
  private pointerExpires = 0;
  /** 0 awake .. 1 nodding off; eased separately so the head sinks slowly. */
  private droop = 0;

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
    const nudge = () => (this.mood = nudged(this.mood, performance.now()));
    window.addEventListener("scroll", nudge, options);
    window.addEventListener("keydown", nudge, options);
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

  /** Pin an expression (or pass null to release it). For debugging. */
  force(expression: Expression | null): void {
    this.forced = expression;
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
    const now = performance.now();
    const next = { x: event.clientX, y: event.clientY };
    const elapsed = now - this.lastMove;
    // Too-short gaps make speed meaningless; long ones aren't one movement.
    const speed =
      this.pointer && elapsed > 4 && elapsed < 200
        ? Math.hypot(next.x - this.pointer.x, next.y - this.pointer.y) / elapsed
        : 0;
    this.mood = pointerMoved(this.mood, speed, now);
    this.lastMove = now;
    this.pointer = next;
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

    const expression = this.forced ?? expressionAt(this.mood, now);
    const sleepy = expression === "sleepy";
    dampPose(this.pose, EXPRESSIONS[expression], POSE_SPEED[expression], dt);
    this.droop = damp(this.droop, sleepy ? 1 : 0, 2.5, dt);

    fox.root.rotation.y = this.look.yaw * (1 - this.droop * 0.6);
    // A dozing head hangs.
    fox.root.rotation.x = this.look.pitch * (1 - this.droop) + this.droop * 0.2;
    // Breathing: slower and deeper when asleep.
    const breath = Math.sin(seconds * (1.7 - this.droop * 0.7));
    fox.root.position.y = REST_Y + breath * (0.022 + this.droop * 0.02);

    // Layer the involuntary stuff on top of the expression.
    Object.assign(this.shown, this.pose);
    this.shown.eyeOpen *= 1 - this.blink(now);
    this.shown.earCock += this.flick(now) * 0.22;
    applyPose(fox, this.shown);

    const shiftX = (this.gaze.yaw / MAX_YAW) * 0.035;
    const shiftY = (-this.gaze.pitch / MAX_PITCH) * 0.03;
    fox.eyes.left.position.x = fox.eyeRest.left.x + shiftX;
    fox.eyes.right.position.x = fox.eyeRest.right.x + shiftX;
    fox.eyes.left.position.y = fox.eyeRest.left.y + shiftY;
    fox.eyes.right.position.y = fox.eyeRest.right.y + shiftY;
  }

  /** 0 = eyes as posed, 1 = fully shut; a quick dip every few seconds. */
  private blink(now: number): number {
    if (now < this.nextBlink) return 0;
    const t = (now - this.nextBlink) / BLINK_MS;
    if (t >= 1) {
      this.nextBlink = now + 1800 + Math.random() * 4200;
      return 0;
    }
    return Math.sin(t * Math.PI);
  }

  /** An occasional ear twitch, 0..1. */
  private flick(now: number): number {
    if (now < this.nextFlick) return 0;
    const t = (now - this.nextFlick) / FLICK_MS;
    if (t >= 1) {
      this.nextFlick = now + 3500 + Math.random() * 6000;
      return 0;
    }
    return Math.sin(t * Math.PI);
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
