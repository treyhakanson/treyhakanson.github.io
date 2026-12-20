import {
  BufferAttribute,
  BufferGeometry,
  CircleGeometry,
  DoubleSide,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Quaternion,
  Raycaster,
  TorusGeometry,
  Vector3,
} from "three";
import type { Material, Object3D } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import modelUrl from "./fox.glb?url";
import type { Pose } from "./pose";

type Side = "left" | "right";

/** The fox, plus handles on every part an expression moves. */
export interface Fox {
  /** Add this to the scene. Look direction is applied to it. */
  root: Group;
  /** Everything that tilts and squashes together. */
  head: Group;
  /** The head's meshes, which carry the ear shape keys. */
  skins: Mesh[];
  /** Hinged at the back of the mouth; rotates down to open. */
  jaw: Object3D;
  eyes: Record<Side, Object3D>;
  /** Where each eye sits when looking straight ahead. */
  eyeRest: Record<Side, Vector3>;
  /** Upper lids, drawn down over the eyes to blink or doze. */
  lids: Record<Side, Eyelid>;
  eyeArcs: Record<Side, Mesh>;
  blush: MeshBasicMaterial;
  /** Free every geometry and material. */
  dispose(): void;
}

const BLACK = 0x1c1412;
const PINK = 0xff7a8a;
/** Where on the face the blush goes, looking at it from the front. */
const BLUSH_AT = { x: 0.72, y: -0.22 };
const FORWARD = new Vector3(0, 0, 1);

const LID_COLUMNS = 14;
const LID_ROWS = 8;
/** How far the lid stands off the eye, as a fraction of the eye's size. */
const LID_INFLATE = 1.1;

/**
 * An upper eyelid: a patch of the eye's own oval, slightly inflated, hanging
 * from the top of the eye down to wherever `set` puts its edge. It is rebuilt
 * on the oval each time so it hugs the eye at every stage of a blink.
 */
export class Eyelid {
  readonly mesh: Mesh;
  private readonly radii: Vector3;
  private readonly glints: Object3D[];
  private closed = -1;

  /** `glints` are the eye's highlights, hidden as the lid passes over them. */
  constructor(radii: Vector3, material: Material, glints: Object3D[]) {
    this.radii = radii;
    this.glints = glints;
    const count = (LID_COLUMNS + 1) * (LID_ROWS + 1);
    const geometry = new BufferGeometry();
    geometry.setAttribute("position", new BufferAttribute(new Float32Array(count * 3), 3));
    geometry.setAttribute("normal", new BufferAttribute(new Float32Array(count * 3), 3));
    const index: number[] = [];
    for (let r = 0; r < LID_ROWS; r++) {
      for (let c = 0; c < LID_COLUMNS; c++) {
        const a = r * (LID_COLUMNS + 1) + c;
        const b = a + LID_COLUMNS + 1;
        index.push(a, b, a + 1, a + 1, b, b + 1);
      }
    }
    geometry.setIndex(index);
    this.mesh = new Mesh(geometry, material);
    this.set(0);
  }

  /** 0 leaves the eye uncovered; 1 covers it completely. */
  set(closed: number): void {
    if (Math.abs(closed - this.closed) < 0.002) return;
    this.closed = closed;
    this.mesh.visible = closed > 0.01;
    const { x: rx, y: ry, z: rz } = this.radii;
    for (const glint of this.glints) {
      glint.visible = glint.position.y / ry < 1 - closed * 2.1 - 0.12;
    }
    if (!this.mesh.visible) return;

    const position = this.mesh.geometry.getAttribute("position") as BufferAttribute;
    const normal = this.mesh.geometry.getAttribute("normal") as BufferAttribute;
    // The edge runs a little past the bottom so a closed lid leaves no gap.
    const edge = 1 - closed * 2.1;
    let i = 0;
    for (let r = 0; r <= LID_ROWS; r++) {
      const v = Math.max(-1, 1 + (edge - 1) * (r / LID_ROWS));
      const across = Math.sqrt(Math.max(0, 1 - v * v));
      for (let c = 0; c <= LID_COLUMNS; c++) {
        const u = ((c / LID_COLUMNS) * 2 - 1) * across;
        const w = Math.sqrt(Math.max(0, 1 - u * u - v * v));
        position.setXYZ(i, u * rx * LID_INFLATE, v * ry * LID_INFLATE, w * rz * LID_INFLATE);
        const nx = u / rx;
        const ny = v / ry;
        const nz = w / rz;
        const length = Math.hypot(nx, ny, nz) || 1;
        normal.setXYZ(i, nx / length, ny / length, nz / length);
        i++;
      }
    }
    position.needsUpdate = true;
    normal.needsUpdate = true;
  }
}

function find(scene: Object3D, name: string): Object3D {
  const found = scene.getObjectByName(name);
  if (!found) throw new Error(`fox model is missing "${name}"`);
  return found;
}

/**
 * Load the fox head. The model is authored in Blender by
 * tools/fox/build_fox.py and exported to fox.glb; this adds the parts that
 * are simpler to make here (smiling eyes, blush) and collects the handles.
 */
export async function loadFox(): Promise<Fox> {
  const gltf = await new GLTFLoader().loadAsync(modelUrl);
  const model = gltf.scene;

  const root = new Group();
  const head = new Group();
  root.add(head);
  head.add(model);
  root.updateMatrixWorld(true);

  const extras: (BufferGeometry | Material)[] = [];
  const skull = find(model, "FoxHead");
  const skins: Mesh[] = [];
  skull.traverse((child) => {
    if (child instanceof Mesh && child.morphTargetDictionary) skins.push(child);
  });

  // The eye glints should stay bright whatever the lighting.
  const glint = new MeshBasicMaterial({ color: 0xffffff });
  extras.push(glint);
  model.traverse((child) => {
    if (!(child instanceof Mesh)) return;
    const material = child.material as Material;
    if (material.name === "FoxWhite") child.material = glint;
  });

  const eyes = { left: find(model, "FoxEyeL"), right: find(model, "FoxEyeR") };

  // Eyelids, in the colour of the fur around the eyes.
  let fur: Material | undefined;
  for (const skin of skins) {
    if ((skin.material as Material).name === "FoxOrange") fur = skin.material as Material;
  }
  const lidMaterial = (fur ?? new MeshStandardMaterial({ color: 0xf2751a })).clone();
  lidMaterial.side = DoubleSide;
  extras.push(lidMaterial);
  const makeLid = (eye: Object3D) => {
    const ball = eye as Mesh;
    ball.geometry.computeBoundingBox();
    const radii = ball.geometry.boundingBox!.getSize(new Vector3()).multiplyScalar(0.5);
    const lid = new Eyelid(radii, lidMaterial, [...eye.children]);
    extras.push(lid.mesh.geometry);
    eye.add(lid.mesh);
    return lid;
  };

  // A "^" arc over each eye, shown in place of the eye when smiling.
  const arcGeometry = new TorusGeometry(0.14, 0.038, 10, 24, Math.PI);
  const black = new MeshStandardMaterial({ color: BLACK, roughness: 0.25 });
  extras.push(arcGeometry, black);
  const makeArc = (eye: Object3D) => {
    const arc = new Mesh(arcGeometry, black);
    arc.quaternion.copy(eye.quaternion);
    arc.position
      .copy(eye.position)
      .add(new Vector3(0, -0.03, 0.035).applyQuaternion(eye.quaternion));
    arc.scale.setScalar(0);
    skull.add(arc);
    return arc;
  };

  // Blush discs, dropped onto the cheeks and invisible until a pose asks.
  const blush = new MeshBasicMaterial({
    color: PINK,
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  const blushGeometry = new CircleGeometry(0.16, 24);
  extras.push(blush, blushGeometry);
  const raycaster = new Raycaster();
  for (const sign of [-1, 1]) {
    raycaster.set(new Vector3(sign * BLUSH_AT.x, BLUSH_AT.y, 5), new Vector3(0, 0, -1));
    const hit = raycaster.intersectObjects(skins, false)[0];
    if (!hit?.face) continue;
    const normal = hit.face.normal.clone().normalize();
    const disc = new Mesh(blushGeometry, blush);
    disc.position.copy(hit.point).addScaledVector(normal, 0.015);
    disc.quaternion.copy(new Quaternion().setFromUnitVectors(FORWARD, normal));
    disc.scale.set(1.25, 0.75, 1);
    head.add(disc);
  }

  return {
    root,
    head,
    skins,
    jaw: find(model, "FoxJaw"),
    eyes,
    eyeRest: { left: eyes.left.position.clone(), right: eyes.right.position.clone() },
    lids: { left: makeLid(eyes.left), right: makeLid(eyes.right) },
    eyeArcs: { left: makeArc(eyes.left), right: makeArc(eyes.right) },
    blush,
    dispose() {
      model.traverse((child) => {
        if (!(child instanceof Mesh)) return;
        child.geometry.dispose();
        const material = child.material as Material | Material[];
        for (const m of Array.isArray(material) ? material : [material]) m.dispose();
      });
      for (const extra of extras) extra.dispose();
    },
  };
}

const JAW_OPEN = 0.6;
/** How far a shut eye stands out of its socket, as a fraction of an open one. */
const SHUT_DEPTH = 0.15;
/** The ear shape keys are authored at this rotation, in radians. */
const EAR_KEY_ANGLE = 0.5;

function morph(fox: Fox, name: string, value: number): void {
  for (const skin of fox.skins) {
    const index = skin.morphTargetDictionary?.[name];
    if (index !== undefined && skin.morphTargetInfluences) {
      skin.morphTargetInfluences[index] = value;
    }
  }
}

/** Move every expressive part to match `pose`. */
export function applyPose(fox: Fox, pose: Pose): void {
  const smile = clamp01(pose.eyeSmile);
  // The lids close to blink, doze or smile; wide eyes grow a little.
  const closed = 1 - clamp01(pose.eyeOpen) * (1 - smile);
  const wide = 1 + Math.max(0, pose.eyeOpen - 1) * 0.5;
  // A closing eye sinks back until the shut lid lies flush in its socket,
  // instead of bulging out of it.
  const depth = 1 - closed * (1 - SHUT_DEPTH);

  for (const side of ["left", "right"] as const) {
    fox.eyes[side].scale.set(wide, wide, depth);
    fox.lids[side].set(closed);
    fox.eyeArcs[side].scale.setScalar(smile);
  }

  morph(fox, "EarsBack", pose.earBack / EAR_KEY_ANGLE);
  morph(fox, "EarsSpread", pose.earSpread / EAR_KEY_ANGLE);
  morph(fox, "EarCockL", pose.earCock / EAR_KEY_ANGLE);

  fox.jaw.rotation.x = clamp01(pose.mouthOpen) * JAW_OPEN;
  fox.blush.opacity = clamp01(pose.blush) * 0.55;
  fox.head.rotation.z = pose.headTilt;
}

function clamp01(v: number): number {
  return Math.min(1, Math.max(0, v));
}
