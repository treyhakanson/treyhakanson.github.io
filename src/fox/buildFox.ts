import {
  CircleGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Quaternion,
  Raycaster,
  TorusGeometry,
  Vector3,
} from "three";
import type { BufferGeometry, Material, Object3D } from "three";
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

  // A "^" arc over each eye, shown in place of the eye when smiling.
  const arcGeometry = new TorusGeometry(0.14, 0.038, 10, 24, Math.PI);
  const black = new MeshStandardMaterial({ color: BLACK, roughness: 0.25 });
  extras.push(arcGeometry, black);
  const makeArc = (eye: Object3D) => {
    const arc = new Mesh(arcGeometry, black);
    arc.quaternion.copy(eye.quaternion);
    arc.position
      .copy(eye.position)
      .add(new Vector3(0, -0.03, 0.05).applyQuaternion(eye.quaternion));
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

const JAW_OPEN = 0.5;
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
  const open = Math.max(0.06, pose.eyeOpen) * (1 - smile);
  // Blinking squashes vertically; wide eyes grow a little all round.
  const wide = 1 + Math.max(0, pose.eyeOpen - 1) * 0.5;
  const shown = smile > 0.98 ? 0 : 1;

  for (const side of ["left", "right"] as const) {
    fox.eyes[side].scale.set(wide * shown, Math.max(0.001, open) * shown, 1);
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
