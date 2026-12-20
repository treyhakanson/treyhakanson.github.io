import {
  DirectionalLight,
  HemisphereLight,
  PerspectiveCamera,
  Scene,
  Vector3,
  WebGLRenderer,
} from "three";
import { applyPose } from "./buildFox";
import type { Fox } from "./buildFox";
import { Hearts } from "./hearts";
import { createMood, expressionAt, nudged, petted, pointerMoved } from "./mood";
import type { Mood } from "./mood";
import { hitsFox, pressSpring, stepSpring } from "./petting";
import type { Spring } from "./petting";
import { EXPRESSIONS, NEUTRAL, dampPose } from "./pose";
import type { Expression, Pose } from "./pose";
import { MAX_PITCH, MAX_YAW, clamp, damp, idleLook, lookAt } from "./tracking";
import type { Look, Point } from "./tracking";

const FOV = 28;
/** Half-extents the camera must keep in view, in head units. */
const FIT_HALF_HEIGHT = 1.9;
const FIT_HALF_WIDTH = 1.95;
const MAX_PIXEL_RATIO = 2;
/** The ears make the head top-heavy; it sits a little low to look centred. */
const REST_Y = -0.35;
/** Hearts appear this far forward, clear of the snout. */
const HEART_PLANE_Z = 1.9;
/** The tallest the fitted head may be drawn, in CSS pixels. */
const MAX_HEAD_PX = 640;
/** How long after a touch ends the fox keeps looking at it, ms. */
const TOUCH_LINGER = 1500;
const REST_LOOK: Look = { yaw: 0, pitch: 0 };
const BLINK_MS = 150;
const FLICK_MS = 280;
/** Minimum gap between pets while stroking, ms. */
const STROKE_GAP = 170;

export interface FoxSceneOptions {
  /** Called each time the fox is petted, with where in the viewport. */
  onPet?(point: Point): void;
  /** Honour prefers-reduced-motion: no idle wander, bobbing or bouncing. */
  reducedMotion?: boolean;
}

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

  private readonly onPet: ((point: Point) => void) | undefined;
  private readonly calm: boolean;
  /** A pointer is down on the fox. */
  private stroking = false;
  private lastPet = 0;
  private readonly squash: Spring = { value: 0, velocity: 0 };
  private readonly hearts = new Hearts();
  /** Which way the head leans into the hand, -1..1, and its eased value. */
  private leanTarget = 0;
  private lean = 0;

  private readonly resizeObserver: ResizeObserver;
  private readonly intersectionObserver: IntersectionObserver;
  private readonly abort = new AbortController();
  private frame = 0;
  private lastTime = 0;
  private started = false;
  private onScreen = true;
  private running = false;

  constructor(canvas: HTMLCanvasElement, fox: Fox, options: FoxSceneOptions = {}) {
    this.canvas = canvas;
    this.onPet = options.onPet;
    this.calm = options.reducedMotion ?? false;
    this.renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, MAX_PIXEL_RATIO));

    this.fox = fox;
    this.fox.root.position.y = REST_Y;
    this.scene.add(this.fox.root);
    this.scene.add(this.hearts.group);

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

    const listen = { signal: this.abort.signal, passive: true };
    document.addEventListener("visibilitychange", () => this.sync(), listen);
    window.addEventListener("pointermove", this.onPointerMove, listen);
    window.addEventListener("pointerdown", this.onPointerMove, listen);
    window.addEventListener("pointerup", this.onPointerEnd, listen);
    window.addEventListener("pointercancel", this.onPointerEnd, listen);
    canvas.addEventListener("pointerdown", this.onCanvasDown, listen);
    canvas.addEventListener("pointermove", this.onCanvasMove, listen);
    canvas.addEventListener("pointerup", this.onCanvasUp, listen);
    canvas.addEventListener("pointercancel", this.onCanvasUp, listen);
    const nudge = () => (this.mood = nudged(this.mood, performance.now()));
    window.addEventListener("scroll", nudge, listen);
    window.addEventListener("keydown", nudge, listen);
    // The cursor leaving the window altogether.
    document.documentElement.addEventListener(
      "pointerleave",
      () => (this.pointer = null),
      listen,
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
    this.hearts.dispose();
    this.renderer.dispose();
  }

  /**
   * Pet the fox. Without a point (keyboard), the hand lands on its forehead.
   */
  pet(point?: Point): void {
    const now = performance.now();
    const box = this.canvas.getBoundingClientRect();
    const at = point ?? {
      x: box.left + box.width / 2,
      y: box.top + box.height * 0.4,
    };
    this.mood = petted(this.mood, now);
    this.lastPet = now;
    this.leanTarget = clamp(
      (at.x - (box.left + box.width / 2)) / (box.width / 4),
      -1,
      1,
    );
    if (!this.calm) {
      pressSpring(this.squash);
      this.hearts.spawn(this.inFront(at, box));
    }
    this.onPet?.(at);
  }

  /** The spot just in front of the fox that a viewport point lies over. */
  private inFront(point: Point, box: DOMRect): Vector3 {
    const spot = new Vector3(
      ((point.x - box.left) / box.width) * 2 - 1,
      -(((point.y - box.top) / box.height) * 2 - 1),
      0.5,
    ).unproject(this.camera);
    const eye = this.camera.position;
    const along = (HEART_PLANE_Z - eye.z) / (spot.z - eye.z);
    return spot.sub(eye).multiplyScalar(along).add(eye);
  }

  private overFox(event: PointerEvent): boolean {
    return hitsFox(
      { x: event.clientX, y: event.clientY },
      this.canvas.getBoundingClientRect(),
      this.camera,
      this.fox.root,
    );
  }

  private readonly onCanvasDown = (event: PointerEvent) => {
    if (!this.overFox(event)) return;
    this.stroking = true;
    this.canvas.setPointerCapture(event.pointerId);
    this.canvas.style.cursor = "grabbing";
    this.pet({ x: event.clientX, y: event.clientY });
  };

  private readonly onCanvasMove = (event: PointerEvent) => {
    const over = this.overFox(event);
    if (!this.stroking) {
      this.canvas.style.cursor = over ? "grab" : "";
      return;
    }
    // Stroking: keep petting as the hand moves across the fur.
    if (over && performance.now() - this.lastPet > STROKE_GAP) {
      this.pet({ x: event.clientX, y: event.clientY });
    }
  };

  private readonly onCanvasUp = (event: PointerEvent) => {
    if (!this.stroking) return;
    this.stroking = false;
    this.canvas.style.cursor = this.overFox(event) ? "grab" : "";
  };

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
      : this.calm
        ? REST_LOOK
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
    const breath = this.calm ? 0 : Math.sin(seconds * (1.7 - this.droop * 0.7));
    fox.root.position.y = REST_Y + breath * (0.022 + this.droop * 0.02);

    // Layer the involuntary stuff on top of the expression.
    Object.assign(this.shown, this.pose);
    this.shown.eyeOpen *= 1 - this.blink(now);
    if (!this.calm) this.shown.earCock += this.flick(now) * 0.22;
    applyPose(fox, this.shown);

    // Petting: squash under the hand and lean into it.
    stepSpring(this.squash, dt);
    this.hearts.update(dt);
    const happy = expression === "happy";
    this.lean = damp(this.lean, happy ? this.leanTarget : 0, happy ? 10 : 4, dt);
    fox.head.rotation.z += this.lean * -0.16;
    fox.head.scale.set(
      1 - this.squash.value * 0.5,
      1 + this.squash.value,
      1 - this.squash.value * 0.5,
    );
    fox.head.position.y = this.squash.value * 0.9;

    const shiftX = (this.gaze.yaw / MAX_YAW) * 0.016;
    const shiftY = (-this.gaze.pitch / MAX_PITCH) * 0.014;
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
    // Back the camera off until the whole head fits both ways, and further
    // on large screens so the head stops growing past MAX_HEAD_PX.
    const halfHeight = Math.max(
      FIT_HALF_HEIGHT,
      FIT_HALF_WIDTH / aspect,
      (FIT_HALF_HEIGHT * height) / MAX_HEAD_PX,
    );
    this.camera.position.z = halfHeight / Math.tan((FOV * Math.PI) / 360);
    this.camera.updateProjectionMatrix();
    if (!this.running) this.renderer.render(this.scene, this.camera);
  }
}
