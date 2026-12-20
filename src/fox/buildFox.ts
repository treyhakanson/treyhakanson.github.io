import {
  ConeGeometry,
  CircleGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  QuadraticBezierCurve3,
  SphereGeometry,
  TorusGeometry,
  TubeGeometry,
  Vector3,
} from "three";
import type { BufferGeometry, Material } from "three";
import type { Pose } from "./pose";

/** The fox, plus handles on every part an expression moves. */
export interface Fox {
  /** Add this to the scene. Look direction is applied to it. */
  root: Group;
  /** Everything that tilts and squashes together. */
  head: Group;
  ears: { left: Group; right: Group };
  eyes: { left: Group; right: Group };
  /** Where each eye sits when looking straight ahead. */
  eyeRest: { left: Vector3; right: Vector3 };
  eyeBalls: { left: Mesh; right: Mesh };
  eyeArcs: { left: Mesh; right: Mesh };
  mouthLine: Mesh;
  mouthHole: Mesh;
  blush: { left: Mesh; right: Mesh; material: MeshBasicMaterial };
  /** Free every geometry and material. */
  dispose(): void;
}

const ORANGE = 0xf47b1c;
const CREAM = 0xfff1dc;
const BROWN = 0x4a2410;
const BLACK = 0x1c1412;
const PINK = 0xff7a8a;

const EYE_X = 0.4;
const EYE_Y = 0.1;
const EYE_Z = 0.83;
/** Outward lean of each ear at rest, radians. */
const EAR_REST = 0.24;

/**
 * Build a stylised, emoji-like fox head from primitives. Roughly two units
 * wide; +z faces the camera.
 */
export function buildFox(): Fox {
  const geometries: BufferGeometry[] = [];
  const materials: Material[] = [];

  const mat = (color: number, roughness = 0.5) => {
    const m = new MeshStandardMaterial({ color, roughness, metalness: 0 });
    materials.push(m);
    return m;
  };
  const geo = <T extends BufferGeometry>(g: T) => {
    geometries.push(g);
    return g;
  };

  const orange = mat(ORANGE);
  const cream = mat(CREAM, 0.6);
  const brown = mat(BROWN, 0.6);
  const black = mat(BLACK, 0.25);
  const white = new MeshBasicMaterial({ color: 0xffffff });
  const pink = mat(0xf2667a, 0.5);
  materials.push(white);

  const sphere = geo(new SphereGeometry(1, 48, 32));
  const cone = geo(new ConeGeometry(1, 1, 32));

  const ball = (
    material: Material,
    position: [number, number, number],
    scale: [number, number, number],
  ) => {
    const m = new Mesh(sphere, material);
    m.position.set(...position);
    m.scale.set(...scale);
    return m;
  };

  const root = new Group();
  const head = new Group();
  root.add(head);

  // Skull.
  head.add(ball(orange, [0, 0, 0], [1.12, 0.94, 0.95]));

  // Cream cheeks: a big ruff each side, fringed with soft overlapping lobes
  // of fur rather than hard points.
  const lobes: [x: number, y: number, length: number, angle: number][] = [
    [0.96, -0.24, 0.36, 0.25],
    [1.0, -0.44, 0.4, -0.12],
    [0.9, -0.62, 0.36, -0.5],
  ];
  for (const side of [-1, 1]) {
    const ruff = ball(cream, [side * 0.6, -0.4, 0.24], [0.74, 0.49, 0.64]);
    ruff.rotation.z = side * 0.35;
    head.add(ruff);

    for (const [x, y, length, angle] of lobes) {
      const lobe = ball(cream, [side * x, y, 0.15], [length, 0.24, 0.34]);
      lobe.rotation.z = side * angle;
      head.add(lobe);
    }
  }

  // Snout: a narrow orange bridge tapering forward, cream muzzle beneath,
  // black nose on the tip.
  head.add(ball(orange, [0, -0.12, 0.62], [0.28, 0.27, 0.52]));
  head.add(ball(cream, [0, -0.4, 0.7], [0.36, 0.27, 0.44]));
  head.add(ball(black, [0, -0.24, 1.13], [0.15, 0.105, 0.1]));

  // Ears pivot at their base so poses can splay and fold them.
  const makeEar = (side: number) => {
    const pivot = new Group();
    pivot.position.set(side * 0.56, 0.54, -0.05);
    pivot.rotation.z = side * -EAR_REST;

    // Dark backing shows as an outline around the orange.
    const rim = new Mesh(cone, brown);
    rim.position.set(0, 0.5, -0.05);
    rim.scale.set(0.56, 1.16, 0.24);
    pivot.add(rim);

    const outer = new Mesh(cone, orange);
    outer.position.y = 0.47;
    outer.scale.set(0.5, 1.04, 0.27);
    pivot.add(outer);

    const inner = new Mesh(cone, brown);
    inner.position.set(0, 0.4, 0.1);
    inner.scale.set(0.33, 0.74, 0.2);
    pivot.add(inner);

    head.add(pivot);
    return pivot;
  };
  const ears = { left: makeEar(-1), right: makeEar(1) };

  // Eyes: a glossy ball that squashes to blink, and a "^" arc for smiling.
  const arcGeo = geo(new TorusGeometry(0.13, 0.034, 12, 32, Math.PI));
  const makeEye = (side: number) => {
    const group = new Group();
    group.position.set(side * EYE_X, EYE_Y, EYE_Z);
    group.rotation.y = side * 0.32;

    const eyeBall = new Group() as unknown as Mesh;
    const dark = ball(black, [0, 0, 0], [0.125, 0.185, 0.08]);
    const glint = ball(white, [-0.035, 0.085, 0.07], [0.032, 0.04, 0.02]);
    const glintSmall = ball(white, [0.04, -0.06, 0.072], [0.016, 0.018, 0.01]);
    eyeBall.add(dark, glint, glintSmall);
    group.add(eyeBall);

    const arc = new Mesh(arcGeo, black);
    arc.position.z = 0.05;
    arc.scale.setScalar(0);
    group.add(arc);

    head.add(group);
    return { group, eyeBall, arc };
  };
  const leftEye = makeEye(-1);
  const rightEye = makeEye(1);

  // Mouth: a curved line whose y-scale goes from frown to smile, and a hole
  // (with tongue) that opens behind it.
  const mouth = new Group();
  mouth.position.set(0, -0.5, 1.1);
  const curve = new QuadraticBezierCurve3(
    new Vector3(-0.13, 0.06, 0),
    new Vector3(0, -0.1, 0.03),
    new Vector3(0.13, 0.06, 0),
  );
  const mouthLine = new Mesh(geo(new TubeGeometry(curve, 24, 0.018, 8)), black);
  mouth.add(mouthLine);

  const mouthHole = new Group() as unknown as Mesh;
  mouthHole.add(ball(brown, [0, 0, 0], [0.13, 0.11, 0.06]));
  mouthHole.add(ball(pink, [0, -0.04, 0.03], [0.08, 0.06, 0.04]));
  mouthHole.position.set(0, -0.06, -0.03);
  mouthHole.scale.setScalar(0);
  mouth.add(mouthHole);
  head.add(mouth);

  // Blush discs, invisible until a pose asks for them.
  const blushMaterial = new MeshBasicMaterial({
    color: PINK,
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  materials.push(blushMaterial);
  const blushGeo = geo(new CircleGeometry(0.15, 32));
  const makeBlush = (side: number) => {
    const disc = new Mesh(blushGeo, blushMaterial);
    disc.position.set(side * 0.68, -0.12, 0.79);
    disc.rotation.y = side * 0.75;
    disc.scale.set(1.25, 0.75, 1);
    head.add(disc);
    return disc;
  };
  const blush = {
    left: makeBlush(-1),
    right: makeBlush(1),
    material: blushMaterial,
  };

  return {
    root,
    head,
    ears,
    eyes: { left: leftEye.group, right: rightEye.group },
    eyeRest: {
      left: leftEye.group.position.clone(),
      right: rightEye.group.position.clone(),
    },
    eyeBalls: { left: leftEye.eyeBall, right: rightEye.eyeBall },
    eyeArcs: { left: leftEye.arc, right: rightEye.arc },
    mouthLine,
    mouthHole,
    blush,
    dispose() {
      for (const g of geometries) g.dispose();
      for (const m of materials) m.dispose();
    },
  };
}

/** Move every expressive part to match `pose`. */
export function applyPose(fox: Fox, pose: Pose): void {
  const smile = clamp01(pose.eyeSmile);
  const open = Math.max(0.06, pose.eyeOpen) * (1 - smile);
  for (const side of ["left", "right"] as const) {
    const sign = side === "left" ? -1 : 1;

    // Blinking squashes vertically; wide eyes grow a little all round.
    const wide = 1 + Math.max(0, pose.eyeOpen - 1) * 0.5;
    fox.eyeBalls[side].scale.set(
      wide * (smile > 0.98 ? 0 : 1),
      Math.max(0.001, open) * (smile > 0.98 ? 0 : 1),
      1,
    );
    fox.eyeArcs[side].scale.setScalar(smile);

    const ear = fox.ears[side];
    const cock = side === "left" ? pose.earCock : 0;
    ear.rotation.z = sign * -(EAR_REST + pose.earSpread - cock);
    ear.rotation.x = -pose.earBack;
  }

  fox.mouthLine.scale.y = pose.mouthCurve;
  fox.mouthHole.scale.setScalar(clamp01(pose.mouthOpen));
  fox.blush.material.opacity = clamp01(pose.blush) * 0.55;
  fox.head.rotation.z = pose.headTilt;
}

function clamp01(v: number): number {
  return Math.min(1, Math.max(0, v));
}
