import {
  BufferGeometry,
  CircleGeometry,
  Color,
  Euler,
  Float32BufferAttribute,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Quaternion,
  SphereGeometry,
  TorusGeometry,
  Vector3,
} from "three";
import type { BufferAttribute, Material } from "three";
import {
  BLUSH,
  CELL,
  EAR_BASE,
  EYE,
  HEAD_BOUNDS,
  JAW_BOUNDS,
  JAW_PIVOT,
  NOSE,
  earWeight,
  headField,
  headPaint,
  jawField,
  jawPaint,
} from "./foxShape";
import type { Anchor, Paint } from "./foxShape";
import type { Pose } from "./pose";
import { gradient } from "./sdf";
import type { Field } from "./sdf";
import { surfaceNets } from "./surfaceNets";
import type { Bounds } from "./surfaceNets";

type Side = "left" | "right";

/** The vertices one ear moves, and how much each follows it. */
interface EarRig {
  pivot: Vector3;
  indices: Uint32Array;
  weights: Float32Array;
}

/** The fox, plus handles on every part an expression moves. */
export interface Fox {
  /** Add this to the scene. Look direction is applied to it. */
  root: Group;
  /** Everything that tilts and squashes together. */
  head: Group;
  /** The one-piece head skin; its ear vertices are bent by poses. */
  skin: Mesh;
  restPositions: Float32Array;
  restNormals: Float32Array;
  ears: Record<Side, EarRig>;
  /** Hinged at the back of the mouth; rotates down to open. */
  jaw: Group;
  eyes: Record<Side, Group>;
  /** Where each eye sits when looking straight ahead. */
  eyeRest: Record<Side, Vector3>;
  eyeBalls: Record<Side, Group>;
  eyeArcs: Record<Side, Mesh>;
  blush: MeshBasicMaterial;
  /** Free every geometry and material. */
  dispose(): void;
}

const ORANGE = new Color(0xf2751a);
const CREAM = new Color(0xfff0d9);
const BROWN = new Color(0x3b1d0f);
const MOUTH = new Color(0x6b1f24);
const BLACK = 0x1c1412;
const PINK = 0xff7a8a;

const FORWARD = new Vector3(0, 0, 1);

/** Mesh a field into one skin, with normals and painted vertex colours. */
function sculpt(
  field: Field,
  bounds: Bounds,
  paint: (x: number, y: number, z: number, ny: number) => Paint,
): BufferGeometry {
  const { positions, indices } = surfaceNets(field, bounds, CELL);
  const normals = new Float32Array(positions.length);
  const colors = new Float32Array(positions.length);
  const color = new Color();

  for (let i = 0; i < positions.length; i += 3) {
    const x = positions[i]!;
    const y = positions[i + 1]!;
    const z = positions[i + 2]!;
    const [nx, ny, nz] = gradient(field, x, y, z);
    normals.set([nx, ny, nz], i);

    const { cream, dark, mouth } = paint(x, y, z, ny);
    color.copy(ORANGE).lerp(CREAM, cream).lerp(BROWN, dark).lerp(MOUTH, mouth);
    colors.set([color.r, color.g, color.b], i);
  }

  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.setAttribute("normal", new Float32BufferAttribute(normals, 3));
  geometry.setAttribute("color", new Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  return geometry;
}

/** Which head vertices each ear owns. */
function rigEars(positions: ArrayLike<number>): Record<Side, EarRig> {
  const found: Record<Side, { indices: number[]; weights: number[] }> = {
    left: { indices: [], weights: [] },
    right: { indices: [], weights: [] },
  };
  for (let i = 0; i < positions.length; i += 3) {
    const x = positions[i]!;
    const weight = earWeight(x, positions[i + 1]!, positions[i + 2]!);
    if (weight <= 0) continue;
    const side = found[x < 0 ? "left" : "right"];
    side.indices.push(i / 3);
    side.weights.push(weight);
  }
  const rig = (side: Side): EarRig => ({
    pivot: new Vector3(
      EAR_BASE[0] * (side === "left" ? -1 : 1),
      EAR_BASE[1],
      EAR_BASE[2],
    ),
    indices: Uint32Array.from(found[side].indices),
    weights: Float32Array.from(found[side].weights),
  });
  return { left: rig("left"), right: rig("right") };
}

/**
 * Build the fox head: one continuous, low-poly skin sculpted from a blended
 * volume and painted per vertex, with a hinged jaw, and eyes and a nose set
 * into it.
 */
export function buildFox(): Fox {
  const geometries: BufferGeometry[] = [];
  const materials: Material[] = [];
  const keep = <T extends BufferGeometry | Material>(thing: T): T => {
    if (thing instanceof BufferGeometry) geometries.push(thing);
    else materials.push(thing);
    return thing;
  };

  const fur = keep(
    new MeshStandardMaterial({ vertexColors: true, roughness: 0.62, metalness: 0 }),
  );
  const black = keep(new MeshStandardMaterial({ color: BLACK, roughness: 0.22 }));
  const pink = keep(new MeshStandardMaterial({ color: 0xf2667a, roughness: 0.5 }));
  const white = keep(new MeshBasicMaterial({ color: 0xffffff }));
  const sphere = keep(new SphereGeometry(1, 32, 20));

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

  // The head itself.
  const skinGeometry = keep(sculpt(headField, HEAD_BOUNDS, headPaint));
  const skin = new Mesh(skinGeometry, fur);
  // Poses bend the ears, so the bounds computed now would go stale.
  skin.frustumCulled = false;
  head.add(skin);
  const restPositions = Float32Array.from(
    skinGeometry.getAttribute("position").array,
  );
  const restNormals = Float32Array.from(skinGeometry.getAttribute("normal").array);
  const ears = rigEars(restPositions);

  // Lower jaw, modelled in head space and hung from its hinge.
  const jaw = new Group();
  jaw.position.set(...JAW_PIVOT);
  const jawMesh = new Mesh(keep(sculpt(jawField, JAW_BOUNDS, jawPaint)), fur);
  jawMesh.position.set(-JAW_PIVOT[0], -JAW_PIVOT[1], -JAW_PIVOT[2]);
  jaw.add(jawMesh);
  const tongue = ball(pink, [0, -0.3, 0.76], [0.09, 0.045, 0.19]);
  tongue.position.sub(jaw.position);
  jaw.add(tongue);
  head.add(jaw);

  head.add(ball(black, NOSE, [0.16, 0.115, 0.11]));

  // Eyes sit in sockets pressed into the skin: a glossy ball that squashes
  // to blink, and a "^" arc for smiling.
  const arcGeometry = keep(new TorusGeometry(0.13, 0.036, 10, 24, Math.PI));
  const place = (group: Group, anchor: Anchor, sign: number, lift: number) => {
    const normal = new Vector3(...anchor.normal);
    normal.x *= sign;
    group.position.set(...anchor.position);
    group.position.x *= sign;
    group.position.addScaledVector(normal, lift);
    group.quaternion.setFromUnitVectors(FORWARD, normal);
  };
  const makeEye = (sign: number) => {
    const group = new Group();
    place(group, EYE, sign, -0.035);

    const eyeBall = new Group();
    eyeBall.add(
      ball(black, [0, 0, 0], [0.13, 0.19, 0.075]),
      ball(white, [-0.035, 0.085, 0.066], [0.034, 0.042, 0.02]),
      ball(white, [0.04, -0.06, 0.068], [0.016, 0.018, 0.01]),
    );
    group.add(eyeBall);

    const arc = new Mesh(arcGeometry, black);
    arc.position.z = 0.03;
    arc.scale.setScalar(0);
    group.add(arc);

    head.add(group);
    return { group, eyeBall, arc };
  };
  const leftEye = makeEye(-1);
  const rightEye = makeEye(1);

  // Blush discs on the cheeks, invisible until a pose asks for them.
  const blush = keep(
    new MeshBasicMaterial({
      color: PINK,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    }),
  );
  const blushGeometry = keep(new CircleGeometry(0.15, 24));
  for (const sign of [-1, 1]) {
    const disc = new Group();
    place(disc, BLUSH, sign, 0.012);
    const mesh = new Mesh(blushGeometry, blush);
    mesh.scale.set(1.25, 0.75, 1);
    disc.add(mesh);
    head.add(disc);
  }

  return {
    root,
    head,
    skin,
    restPositions,
    restNormals,
    ears,
    jaw,
    eyes: { left: leftEye.group, right: rightEye.group },
    eyeRest: {
      left: leftEye.group.position.clone(),
      right: rightEye.group.position.clone(),
    },
    eyeBalls: { left: leftEye.eyeBall, right: rightEye.eyeBall },
    eyeArcs: { left: leftEye.arc, right: rightEye.arc },
    blush,
    dispose() {
      for (const g of geometries) g.dispose();
      for (const m of materials) m.dispose();
    },
  };
}

const JAW_OPEN = 0.5;
const euler = new Euler();
const turn = new Quaternion();
const point = new Vector3();

/** Rotate one ear's vertices about its base, blended by their weights. */
function bendEar(fox: Fox, side: Side, back: number, splay: number): void {
  const { pivot, indices, weights } = fox.ears[side];
  const positions = fox.skin.geometry.getAttribute("position") as BufferAttribute;
  const normals = fox.skin.geometry.getAttribute("normal") as BufferAttribute;
  turn.setFromEuler(euler.set(-back, 0, splay));

  for (let n = 0; n < indices.length; n++) {
    const i = indices[n]!;
    const w = weights[n]!;

    point.fromArray(fox.restPositions, i * 3);
    const [rx, ry, rz] = [point.x, point.y, point.z];
    point.sub(pivot).applyQuaternion(turn).add(pivot);
    positions.setXYZ(
      i,
      rx + (point.x - rx) * w,
      ry + (point.y - ry) * w,
      rz + (point.z - rz) * w,
    );

    point.fromArray(fox.restNormals, i * 3);
    const [nx, ny, nz] = [point.x, point.y, point.z];
    point.applyQuaternion(turn);
    point.set(
      nx + (point.x - nx) * w,
      ny + (point.y - ny) * w,
      nz + (point.z - nz) * w,
    );
    point.normalize();
    normals.setXYZ(i, point.x, point.y, point.z);
  }
  positions.needsUpdate = true;
  normals.needsUpdate = true;
}

/** Move every expressive part to match `pose`. */
export function applyPose(fox: Fox, pose: Pose): void {
  const smile = clamp01(pose.eyeSmile);
  const open = Math.max(0.06, pose.eyeOpen) * (1 - smile);
  // Blinking squashes vertically; wide eyes grow a little all round.
  const wide = 1 + Math.max(0, pose.eyeOpen - 1) * 0.5;
  const shown = smile > 0.98 ? 0 : 1;

  for (const side of ["left", "right"] as const) {
    const sign = side === "left" ? -1 : 1;
    fox.eyeBalls[side].scale.set(wide * shown, Math.max(0.001, open) * shown, 1);
    fox.eyeArcs[side].scale.setScalar(smile);

    const cock = side === "left" ? pose.earCock : 0;
    bendEar(fox, side, pose.earBack, sign * -(pose.earSpread - cock));
  }

  fox.jaw.rotation.x = clamp01(pose.mouthOpen) * JAW_OPEN;
  fox.blush.opacity = clamp01(pose.blush) * 0.55;
  fox.head.rotation.z = pose.headTilt;
}

function clamp01(v: number): number {
  return Math.min(1, Math.max(0, v));
}
