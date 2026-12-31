// Pictures of the room's 3D models for flat screens: the shop's tiles, Bro's wardrobe, the cabinet's
// close-up and the trophy figures on Career. One small renderer draws them all, made on first use and
// kept for the session, so the room and Career never hold two WebGL contexts for it. Loaded with
// import() only, like the rest of src/room/ that touches three.js.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { disposeTree, solidBox } from './kit';
import { buildTrophy } from './models';
import { TROPHY_SHAPES, type TrophyShape } from './room';
import type { AchievementCategory, Rarity } from '../lib/trophies';

const SIZE = 176; // pixels, square: a 88-point tile on a 2× screen

let R: { r: THREE.WebGLRenderer; scene: THREE.Scene; cam: THREE.PerspectiveCamera } | null = null;

function renderer() {
  // A phone can drop a WebGL context it isn't drawing with (iOS does, in the background): start again.
  if (R && !R.r.getContext().isContextLost()) return R;
  R?.r.dispose();
  const r = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  r.setSize(SIZE, SIZE, false);
  r.toneMapping = THREE.NeutralToneMapping;
  r.toneMappingExposure = 1.05;
  const s = new THREE.Scene();
  s.environment = new THREE.PMREMGenerator(r).fromScene(new RoomEnvironment(), 0.04).texture;
  s.environmentIntensity = 0.55;
  s.add(new THREE.HemisphereLight('#fff4e2', '#9a8a78', 1.4));
  const l = new THREE.DirectionalLight('#fff1dc', 2.0);
  l.position.set(2, 5, 4);
  s.add(l);
  R = { r, scene: s, cam: new THREE.PerspectiveCamera(24, 1, 0.05, 100) };
  return R;
}

/** Draws a model, framed to fill the picture, and returns it as a PNG data URL. Uncached: callers keep their own. */
export function picture(build: () => THREE.Object3D): string {
  const { r, scene, cam } = renderer();
  const obj = build();
  scene.add(obj);
  const sphere = solidBox(obj).getBoundingSphere(new THREE.Sphere());
  // Bro is seen nearly face on, flat things from well above, everything else from a little to the right and above.
  const dir = (obj.userData.parts ? new THREE.Vector3(0.3, 0.32, 1) : obj.userData.flat ? new THREE.Vector3(0.35, 1.5, 1) : new THREE.Vector3(0.75, 0.55, 1)).normalize();
  const dist = (sphere.radius / Math.sin(THREE.MathUtils.degToRad(12))) * 1.02;
  cam.position.copy(sphere.center).addScaledVector(dir, dist);
  cam.lookAt(sphere.center);
  r.render(scene, cam);
  const url = r.domElement.toDataURL('image/png');
  scene.remove(obj);
  disposeTree(obj);
  return url;
}

/** A trophy figure on its base, turned so its front faces the camera. A null rarity is the ghost of one still to win. */
export const trophyPicture = (shape: TrophyShape, rarity: Rarity | null) =>
  picture(() => {
    const g = buildTrophy(shape, rarity);
    g.rotation.y = 0.45;
    return g;
  });

/** The figure a trophy of this category gets in the cabinet: cast in its rarity's colour once won, a ghost before. */
export const trophyFigure = (category: AchievementCategory, rarity: Rarity | null) => trophyPicture(TROPHY_SHAPES[category], rarity);
