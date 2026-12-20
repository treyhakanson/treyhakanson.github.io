import {
  ExtrudeGeometry,
  Group,
  Mesh,
  MeshStandardMaterial,
  Shape,
  Vector3,
} from "three";

const RED = 0xf0283c;
/** Seconds a heart lasts. */
const LIFE = 1.3;
/** Width of a full-grown heart, in head units. */
const SIZE = 0.3;
const MAX_HEARTS = 24;

interface Heart {
  mesh: Mesh;
  age: number;
  velocity: Vector3;
  /** Radians per second around the vertical axis. */
  spin: number;
  tilt: number;
}

function heartGeometry(): ExtrudeGeometry {
  const shape = new Shape();
  shape.moveTo(0, 0.25);
  shape.bezierCurveTo(0, 0.55, -0.5, 0.6, -0.5, 0.2);
  shape.bezierCurveTo(-0.5, -0.1, -0.15, -0.3, 0, -0.5);
  shape.bezierCurveTo(0.15, -0.3, 0.5, -0.1, 0.5, 0.2);
  shape.bezierCurveTo(0.5, 0.6, 0, 0.55, 0, 0.25);
  // A thin slab with a deep, round bevel makes a puffy heart.
  const geometry = new ExtrudeGeometry(shape, {
    depth: 0.1,
    bevelEnabled: true,
    bevelThickness: 0.14,
    bevelSize: 0.12,
    bevelSegments: 5,
    curveSegments: 14,
  });
  geometry.center();
  return geometry;
}

/** Grows quickly with a little overshoot, then shrinks away at the end. */
export function heartScale(t: number): number {
  if (t <= 0 || t >= 1) return 0;
  if (t < 0.2) {
    const p = t / 0.2 - 1;
    return 1 + 2.4 * p * p * p + 1.4 * p * p;
  }
  if (t > 0.7) return 1 - ((t - 0.7) / 0.3) ** 2;
  return 1;
}

/** Little 3D hearts that float up from wherever the fox is petted. */
export class Hearts {
  /** Add this to the scene. */
  readonly group = new Group();
  private readonly geometry = heartGeometry();
  private readonly material = new MeshStandardMaterial({
    color: RED,
    roughness: 0.3,
    metalness: 0.05,
  });
  private readonly hearts: Heart[] = [];

  get count(): number {
    return this.hearts.length;
  }

  /** Start a heart at `position`, in the scene's coordinates. */
  spawn(position: Vector3): void {
    if (this.hearts.length >= MAX_HEARTS) this.remove(0);
    const mesh = new Mesh(this.geometry, this.material);
    mesh.position.copy(position);
    mesh.scale.setScalar(0);
    this.group.add(mesh);
    this.hearts.push({
      mesh,
      age: 0,
      velocity: new Vector3((Math.random() - 0.5) * 0.9, 1.5, 0.25),
      spin: (Math.random() < 0.5 ? -1 : 1) * (2 + Math.random() * 2),
      tilt: (Math.random() - 0.5) * 0.5,
    });
  }

  /** Advance every heart by `dt` seconds, dropping the ones that are done. */
  update(dt: number): void {
    for (let i = this.hearts.length - 1; i >= 0; i--) {
      const heart = this.hearts[i]!;
      heart.age += dt;
      if (heart.age >= LIFE) {
        this.remove(i);
        continue;
      }
      // Rise fast, then ease off as if drifting.
      heart.velocity.multiplyScalar(Math.exp(-1.6 * dt));
      heart.mesh.position.addScaledVector(heart.velocity, dt);
      heart.mesh.rotation.set(0, heart.spin * heart.age, heart.tilt);
      heart.mesh.scale.setScalar(heartScale(heart.age / LIFE) * SIZE);
    }
  }

  dispose(): void {
    while (this.hearts.length > 0) this.remove(0);
    this.geometry.dispose();
    this.material.dispose();
  }

  private remove(index: number): void {
    const [heart] = this.hearts.splice(index, 1);
    if (heart) this.group.remove(heart.mesh);
  }
}
