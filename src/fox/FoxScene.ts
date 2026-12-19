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

const FOV = 28;
/** Half-extents the camera must keep in view, in head units. */
const FIT_HALF_HEIGHT = 1.6;
const FIT_HALF_WIDTH = 1.65;
const MAX_PIXEL_RATIO = 2;

/**
 * Owns the renderer, the fox and the frame loop. Constructing it throws when
 * WebGL is unavailable, which callers treat as "show the fallback".
 */
export class FoxScene {
  protected readonly canvas: HTMLCanvasElement;
  protected readonly renderer: WebGLRenderer;
  protected readonly scene = new Scene();
  protected readonly camera = new PerspectiveCamera(FOV, 1, 0.1, 50);
  protected readonly fox: Fox;
  protected pose: Pose = { ...NEUTRAL };

  private readonly resizeObserver: ResizeObserver;
  private frame = 0;
  private lastTime = 0;
  private running = false;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, MAX_PIXEL_RATIO));

    this.fox = buildFox();
    // The ears make the head top-heavy; nudge it down to sit centred.
    this.fox.root.position.y = -0.3;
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
  }

  start(): void {
    if (this.running) return;
    this.running = true;
    this.lastTime = performance.now();
    this.frame = requestAnimationFrame(this.tick);
  }

  stop(): void {
    this.running = false;
    cancelAnimationFrame(this.frame);
  }

  dispose(): void {
    this.stop();
    this.resizeObserver.disconnect();
    this.fox.dispose();
    this.renderer.dispose();
  }

  /** Advance the fox by `dt` seconds. `now` is in milliseconds. */
  protected update(_dt: number, _now: number): void {
    applyPose(this.fox, this.pose);
  }

  private readonly tick = (now: number) => {
    if (!this.running) return;
    // Clamp so a backgrounded tab doesn't come back with one huge step.
    const dt = Math.min(0.05, (now - this.lastTime) / 1000);
    this.lastTime = now;
    this.update(dt, now);
    this.renderer.render(this.scene, this.camera);
    this.frame = requestAnimationFrame(this.tick);
  };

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
