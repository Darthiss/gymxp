// The 3D room: renderer, camera, lights, touch controls and drag-to-place. Loaded with import() only when
// the room opens, so three.js never weighs on the rest of the app. It only draws when something moves
// (a turn, a drag, a hop, a rep, a blink), so an open room sitting still costs no battery. Music is the exception:
// everybody dances until you turn it off.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { disposeTree, solidBox, type Move } from './kit';
import { heartSprite, HOOP_RIM } from './extras';
import { buildBro, buildItem, buildShell, buildSwatch, posterPicture, WALL_H, type BroLook, type ItemCtx } from './models';
import { picture, trophyPicture } from './thumbs';
import { def, fits, footprint, SWITCHABLE, type DayTime, type Placed, type TrophyShape } from './room';
import type { Rarity } from '../lib/trophies';

export interface RoomView {
  size: number;
  wallpaper: string;
  flooring: string;
  placed: Placed[];
  colorOf: (p: Placed) => string;
  ctx: ItemCtx;
  bro: BroLook;
  editing: boolean;
  selected: string | null;
}

export type RoomEvent =
  | { type: 'tap'; uid: string | null; floor?: [number, number] } // looking around: something was tapped, or the floor, there
  | { type: 'select'; uid: string | null } // decorating: picked something up, or tapped the floor
  | { type: 'move'; placed: Placed } // decorating: dragged to a new free spot
  | { type: 'drop'; placed: Placed }; // decorating: let go, here. The room is saved now, not at every tile

export interface RoomController {
  update(v: RoomView): void;
  hop(): void;
  /** Looks at something: Bro for his wardrobe, or anything else from its front. Null looks at the whole room,
   *  and with `raised` it sits higher on the screen, clear of a panel below. */
  focus(uid: string | null, raised?: boolean): void;
  /** Moves in on something without turning, clear of the card below: what a tap on it does. */
  look(uid: string): void;
  /** Bro hops over to a spot on the floor. */
  wander(x: number, z: number): void;
  /** Bro goes over to it, and it works for a moment, as when you tap it. */
  use(uid: string): void;
  /** A throw at the hoop: in, short off the rim or long off the board. `landed` runs as it gets there. */
  shoot(uid: string, how: Shot, landed: () => void): void;
  /** Dancing: the speaker thumps, Bro bops and the disco ball turns, at this many beats a minute. 0 stops it. */
  dance(bpm: number): void;
  /** The room as a picture: as you're looking at it, or all of it from the usual angle. */
  snapshot(w: number, h: number, asSeen: boolean): HTMLCanvasElement;
  thumbnail(key: string, build: () => THREE.Object3D): string;
  itemThumb(id: string, color: string, ctx: ItemCtx): string;
  broThumb(look: BroLook): string;
  /** A poster drawn large, as a picture to look at up close. */
  posterPicture(id: string): string;
  /** One trophy from the cabinet, as a picture; no rarity draws the faint one still to come. */
  trophyThumb(shape: TrophyShape, rarity: Rarity | null): string;
  dispose(): void;
}

export type Shot = 'in' | 'short' | 'long';

/** Things Bro gets on or under instead of standing beside, where, and what he does there. */
type Act = 'squat' | 'lift' | 'run' | 'sit' | 'cheer';
const ON: Record<string, { at: [number, number, number]; act: Act }> = {
  'station-rack': { at: [0, 0.066, 0.3], act: 'squat' },
  'station-platform': { at: [0, 0.062, 0], act: 'lift' },
  'station-mat': { at: [0, 0.026, 0], act: 'squat' },
  yoga: { at: [0, 0.012, 0], act: 'squat' },
  treadmill: { at: [0, 0.18, -0.36], act: 'run' },
  beanbag: { at: [0, 0.4, 0.05], act: 'sit' },
  bench: { at: [0, 0.475, 0], act: 'sit' },
  plyo: { at: [0, 0.8, 0], act: 'cheer' },
};
/** How many times a thing's moving parts go there and back; three when it isn't here. */
const REPS: Record<string, number> = { fridge: 1, rower: 4, sled: 2 };
const REP = 1.35; // seconds a rep takes
/** Swings a second, for things that hang or wag. */
const SWINGS: Record<string, number> = { 'pet-dog': 4.2, 'pet-cat': 0.8, 'pr-bell': 1.7, bag: 0.85 };

// The camera's angle above the floor: high, like a cosy room game, so a phone held upright shows more floor.
const EL0 = 0.92, ELEV_MIN = 0.42, ELEV_MAX = 1.2;
// How far a pinch zooms in: far enough to read a poster across the biggest room.
const ZOOM_MIN = 0.8, ZOOM_MAX = 4;

// The room's two real lights, by the time of day. The sun is low and warm at dawn and dusk, and at night it
// stands in for moonlight, dim and blue, so lamps and signs carry the room. `pos` is per tile of room size.
const LIGHT: Record<DayTime, { sky: string; ground: string; hemi: number; sun: string; sunI: number; env: number; pos: [number, number, number] }> = {
  day: { sky: '#fff4e2', ground: '#9a8a78', hemi: 1.3, sun: '#fff1dc', sunI: 2.4, env: 0.55, pos: [0.35, 1.3, 0.9] },
  dusk: { sky: '#ffd0a4', ground: '#6b5866', hemi: 1.0, sun: '#ffa463', sunI: 1.8, env: 0.4, pos: [0.9, 0.8, 0.75] },
  night: { sky: '#8a9bd0', ground: '#2c2a40', hemi: 0.7, sun: '#a7b8ff', sunI: 0.75, env: 0.24, pos: [-0.45, 1.3, 0.85] },
};

export function createRoom(host: HTMLElement, emit: (e: RoomEvent) => void): RoomController {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1.05;
  const canvas = renderer.domElement;
  // No scrolling, and no text selection, magnifier or callout on a long press (iOS shows them otherwise).
  canvas.style.cssText = 'display:block;width:100%;height:100%;touch-action:none;-webkit-user-select:none;user-select:none;-webkit-touch-callout:none';
  host.appendChild(canvas);

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  const env = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = env;
  scene.environmentIntensity = 0.55;
  const hemi = new THREE.HemisphereLight('#fff4e2', '#9a8a78', 1.3);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight('#fff1dc', 2.4);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.03;
  scene.add(sun, sun.target);

  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 200);
  const cam = { az: Math.PI / 4, el: EL0, zoom: 1, tAz: Math.PI / 4, tEl: EL0, tZoom: 1, target: new THREE.Vector3(0, 0.7, 0), tTarget: new THREE.Vector3(0, 0.7, 0) };

  let view: RoomView | null = null;
  let shell: THREE.Group | null = null;
  let shellKey = '';
  let lightKey = '';
  const items = new Map<string, { obj: THREE.Group; key: string }>();
  const outline = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ color: '#c3f73a', transparent: true, opacity: 0.9, depthWrite: false }));
  outline.renderOrder = 2;
  outline.visible = false;
  scene.add(outline);
  let outlineKey = '';

  // ---------- Drawing on demand ----------
  let raf = 0;
  let until = 0;
  const anims: { start: number; dur: number; step: (t: number) => void }[] = [];
  const kick = (ms = 0) => {
    until = Math.max(until, performance.now() + ms);
    if (!raf) raf = requestAnimationFrame(tick);
  };
  function tick(now: number) {
    raf = 0;
    let busy = stepCamera();
    for (let i = anims.length - 1; i >= 0; i--) {
      const a = anims[i];
      const t = Math.min(1, (now - a.start) / a.dur);
      a.step(t);
      if (t >= 1) anims.splice(i, 1);
      else busy = true;
    }
    if (view?.editing && view.selected) {
      const it = items.get(view.selected);
      if (it) it.obj.children[0].position.y = 0.05 + Math.sin(now / 220) * 0.03;
      busy = true;
    }
    if (bpm) {
      stepDance(now);
      busy = true;
    }
    renderer.render(scene, camera);
    if (busy || now < until) raf = requestAnimationFrame(tick);
  }
  const animate = (dur: number, step: (t: number) => void) => {
    anims.push({ start: performance.now(), dur, step });
    kick();
  };

  // ---------- Camera ----------
  function frame() {
    const w = host.clientWidth || 1, h = host.clientHeight || 1;
    renderer.setSize(w, h, false);
    const size = view?.size ?? 8;
    const aspect = w / h;
    // Fit the whole room, walls included: its width on a phone held upright, its height on a wide screen.
    const half = Math.max(size * 0.72 + 0.9, ((size + 0.5) * Math.SQRT2) / aspect / 2);
    camera.left = -half * aspect;
    camera.right = half * aspect;
    camera.top = half;
    camera.bottom = -half;
    camera.updateProjectionMatrix();
    kick();
  }

  function stepCamera(): boolean {
    const k = 0.18;
    cam.az += (cam.tAz - cam.az) * k;
    cam.el += (cam.tEl - cam.el) * k;
    cam.zoom += (cam.tZoom - cam.zoom) * k;
    cam.target.lerp(cam.tTarget, k);
    aim();
    return Math.abs(cam.tAz - cam.az) > 1e-4 || Math.abs(cam.tEl - cam.el) > 1e-4 || Math.abs(cam.tZoom - cam.zoom) > 1e-4 || cam.target.distanceTo(cam.tTarget) > 1e-4;
  }

  /** Points the camera where `cam` says it is now. */
  function aim() {
    const d = 60;
    camera.position.set(
      cam.target.x + Math.sin(cam.az) * Math.cos(cam.el) * d,
      cam.target.y + Math.sin(cam.el) * d,
      cam.target.z + Math.cos(cam.az) * Math.cos(cam.el) * d,
    );
    camera.zoom = cam.zoom;
    camera.updateProjectionMatrix();
    camera.lookAt(cam.target);
    updateWalls();
    faceBro();
  }

  // A wall between the camera and the room drops to a low stub, and takes its pictures with it.
  const NORMALS = [new THREE.Vector2(0, 1), new THREE.Vector2(-1, 0), new THREE.Vector2(0, -1), new THREE.Vector2(1, 0)];
  const wallShown = [true, true, true, true];
  function updateWalls() {
    if (!shell) return;
    const dir = new THREE.Vector2(Math.sin(cam.az), Math.cos(cam.az));
    const walls = shell.userData.walls as THREE.Group[];
    walls.forEach((w, i) => {
      const show = NORMALS[i].dot(dir) > -0.02;
      wallShown[i] = show;
      w.userData.full.visible = show;
      w.userData.stub.visible = !show;
    });
    for (const [uid, { obj }] of items) {
      const p = view?.placed.find((x) => x.uid === uid);
      if (p?.wall !== undefined) obj.visible = wallShown[p.wall];
    }
  }

  /** Bro always turns to look at you, wherever you've turned the room. */
  function faceBro() {
    const e = items.get('bro');
    if (e) e.obj.children[0].rotation.y = cam.az - e.obj.rotation.y;
  }

  // ---------- Keeping the scene in step with the room ----------
  function keyOf(p: Placed, v: RoomView): string {
    const c = v.colorOf(p);
    if (p.item === 'bro') return `bro|${JSON.stringify(v.bro)}`;
    if (p.item === 'trophy-shelf') return `${c}|${JSON.stringify(v.ctx.cabinet)}`;
    if (p.item === 'banner') return `${v.ctx.level}|${v.ctx.rankColor}`;
    if (p.item === 'torch') return `${v.ctx.flameTier}|${v.ctx.bestStreak}`;
    if (p.item.startsWith('station-')) return `${c}|${JSON.stringify(v.ctx.stations[p.item.slice(8) as keyof ItemCtx['stations']] ?? '')}`;
    if (SWITCHABLE.has(p.item)) return `${c}|${p.off ? 'off' : 'on'}|${v.ctx.time}`;
    if (p.item === 'window' || p.item === 'vending') return `${c}|${v.ctx.time}`;
    if (p.item === 'board') return `${c}|${JSON.stringify(v.ctx.board)}`;
    if (p.item === 'calendar') return `${c}|${JSON.stringify(v.ctx.month)}`;
    return c;
  }

  function place(obj: THREE.Group, p: Placed, size: number) {
    const it = def(p.item);
    const h = size / 2;
    if (it.mount === 'wall') {
      const u = p.x + it.w / 2 - h;
      const y = it.y ?? 1.4;
      if (p.wall === 0) at(obj, u, y, -h + 0.005, 0);
      if (p.wall === 1) at(obj, h - 0.005, y, u, -Math.PI / 2);
      if (p.wall === 2) at(obj, u, y, h - 0.005, Math.PI);
      if (p.wall === 3) at(obj, -h + 0.005, y, u, Math.PI / 2);
      obj.visible = wallShown[p.wall ?? 0];
    } else {
      const [w, d] = footprint(it, p.rot);
      at(obj, p.x + w / 2 - h, 0, p.z + d / 2 - h, (p.rot * Math.PI) / 2);
      // Bro or the dog, off somewhere: back to their own tile as soon as you decorate.
      const gone = away.get(p.uid);
      if (gone) {
        obj.position.copy(gone.to);
        if (gone.ry !== undefined) obj.rotation.y = gone.ry;
      }
    }
  }

  function update(v: RoomView) {
    const prev = view;
    view = v;
    if (v.editing) away.clear();
    const sk = `${v.size}|${v.wallpaper}|${v.flooring}`;
    if (sk !== shellKey) {
      if (shell) {
        scene.remove(shell);
        disposeTree(shell);
      }
      shell = buildShell(v.size, v.wallpaper, v.flooring);
      scene.add(shell);
      shellKey = sk;
      const s = v.size;
      const sc = sun.shadow.camera;
      sc.left = sc.bottom = -s * 0.95;
      sc.right = sc.top = s * 0.95;
      sc.near = 0.5;
      sc.far = s * 4;
      sc.updateProjectionMatrix();
      if (!prev || prev.size !== v.size) frame();
    }
    const lk = `${v.size}|${v.ctx.time}`;
    if (lk !== lightKey) {
      const l = LIGHT[v.ctx.time];
      hemi.color.set(l.sky);
      hemi.groundColor.set(l.ground);
      hemi.intensity = l.hemi;
      sun.color.set(l.sun);
      sun.intensity = l.sunI;
      sun.position.set(v.size * l.pos[0], v.size * l.pos[1], v.size * l.pos[2]);
      scene.environmentIntensity = l.env;
      lightKey = lk;
    }
    const live = new Set<string>();
    for (const p of v.placed) {
      live.add(p.uid);
      const key = keyOf(p, v);
      let entry = items.get(p.uid);
      if (!entry || entry.key !== key) {
        if (entry) {
          scene.remove(entry.obj);
          disposeTree(entry.obj);
        }
        const model = p.item === 'bro' ? buildBro(v.bro) : buildItem(p.item, v.colorOf(p), v.ctx, !p.off);
        // Each item sits in a holder: the holder takes the placement, the model inside can bob.
        const holder = new THREE.Group();
        holder.add(model);
        holder.userData.uid = p.uid;
        entry = { obj: holder, key };
        // A disco ball switched on sets off turning by itself.
        if (p.item === 'disco' && !p.off && items.has(p.uid)) setTimeout(() => play(p.uid), 0);
        items.set(p.uid, entry);
        scene.add(holder);
      }
      place(entry.obj, p, v.size);
      if (!(v.editing && v.selected === p.uid)) entry.obj.children[0].position.y = 0;
    }
    for (const [uid, e] of items) {
      if (live.has(uid)) continue;
      scene.remove(e.obj);
      disposeTree(e.obj);
      items.delete(uid);
      away.delete(uid);
    }
    updateOutline();
    updateWalls();
    faceBro();
    setClocks();
    clipDots();
    kick(60);
  }

  /** Rugs, floor pieces and paint: things that lie on the floor rather than stand on it. */
  function isFlat(uid: string) {
    const p = view?.placed.find((x) => x.uid === uid);
    const m = p && def(p.item).mount;
    return m === 'rug' || m === 'paint';
  }

  // The lime outline under whatever you've picked up, on the floor or on its wall. Something flat covers its
  // own outline, so its outline floats just over it.
  function updateOutline() {
    const v = view;
    const p = v?.editing && v.selected ? v.placed.find((x) => x.uid === v.selected) : undefined;
    if (!v || !p) {
      outline.visible = false;
      outlineKey = '';
      return;
    }
    const it = def(p.item);
    const wall = it.mount === 'wall';
    const [w, d] = wall ? [it.w, it.high ? 0.36 : 1.0] : footprint(it, p.rot);
    const key = `${w}|${d}|${wall}`;
    if (key !== outlineKey) {
      const shape = new THREE.Shape();
      const hole = new THREE.Path();
      roundRect(shape, -w / 2 + 0.04, -d / 2 + 0.04, w - 0.08, d - 0.08, 0.12);
      roundRect(hole, -w / 2 + 0.1, -d / 2 + 0.1, w - 0.2, d - 0.2, 0.08);
      shape.holes.push(hole);
      outline.geometry.dispose();
      outline.geometry = new THREE.ShapeGeometry(shape, 8);
      outlineKey = key;
    }
    const h = v.size / 2;
    if (wall) {
      const u = p.x + it.w / 2 - h;
      const y = it.y ?? 1.4;
      const pos: [number, number, number, number][] = [[u, y, -h + 0.01, 0], [h - 0.01, y, u, -Math.PI / 2], [u, y, h - 0.01, Math.PI], [-h + 0.01, y, u, Math.PI / 2]];
      const [x, yy, z, ry] = pos[p.wall ?? 0];
      outline.position.set(x, yy, z);
      outline.rotation.set(0, ry, 0);
      outline.visible = wallShown[p.wall ?? 0];
    } else {
      outline.position.set(p.x + w / 2 - h, isFlat(p.uid) ? 0.13 : 0.02, p.z + d / 2 - h);
      outline.rotation.set(-Math.PI / 2, 0, 0);
      outline.visible = true;
    }
  }

  // ---------- Touch ----------
  const ray = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const pointers = new Map<number, { x: number; y: number }>();
  let gesture: { kind: 'orbit' | 'drag' | 'pinch' | 'pan'; x0: number; y0: number; t0: number; moved: boolean; uid?: string; grab?: THREE.Vector2; dist?: number; mid?: { x: number; y: number } } | null = null;

  function setRay(cx: number, cy: number) {
    const r = canvas.getBoundingClientRect();
    ndc.set(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
  }

  function shown(o: THREE.Object3D | null): boolean {
    for (let x = o; x; x = x.parent) if (!x.visible) return false;
    return true;
  }

  /** What's under a finger: first whatever it actually touches, then whatever's outline it's inside (so a
   *  tap between a machine's posts still finds the machine), and something flat (paint over a rug) only when
   *  nothing stands over it. */
  function pick(cx: number, cy: number): string | null {
    setRay(cx, cy);
    const roots = [...items.values()].map((e) => e.obj).filter(shown);
    let low: string | null = null;
    for (const h of ray.intersectObjects(roots, true)) {
      if (!shown(h.object)) continue;
      let uid: string | null = null;
      for (let o: THREE.Object3D | null = h.object; o && !uid; o = o.parent) uid = (o.userData.uid as string) ?? null;
      if (!uid) continue;
      if (!isFlat(uid)) return uid;
      low ??= uid;
    }
    let best: { uid: string; d: number } | null = null;
    const box = new THREE.Box3();
    const hit = new THREE.Vector3();
    for (const [uid, { obj }] of items) {
      if (!shown(obj) || isFlat(uid)) continue;
      if (!ray.ray.intersectBox(solidBox(obj, box), hit)) continue;
      const d = hit.distanceTo(ray.ray.origin);
      if (!best || d < best.d) best = { uid, d };
    }
    return best?.uid ?? low;
  }

  const floorPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  function floorPoint(cx: number, cy: number): THREE.Vector2 | null {
    setRay(cx, cy);
    const p = new THREE.Vector3();
    return ray.ray.intersectPlane(floorPlane, p) ? new THREE.Vector2(p.x, p.z) : null;
  }

  /** Where on a visible wall the pointer is: which wall, and how far along it. */
  function wallPoint(cx: number, cy: number): { wall: number; along: number } | null {
    if (!view) return null;
    setRay(cx, cy);
    const h = view.size / 2;
    const planes = [
      new THREE.Plane(new THREE.Vector3(0, 0, 1), h),
      new THREE.Plane(new THREE.Vector3(-1, 0, 0), h),
      new THREE.Plane(new THREE.Vector3(0, 0, -1), h),
      new THREE.Plane(new THREE.Vector3(1, 0, 0), h),
    ];
    let best: { wall: number; along: number; d: number } | null = null;
    planes.forEach((pl, i) => {
      if (!wallShown[i]) return;
      const p = new THREE.Vector3();
      if (!ray.ray.intersectPlane(pl, p)) return;
      const along = i % 2 ? p.z : p.x;
      if (Math.abs(along) > h + 0.5 || p.y < -0.2 || p.y > WALL_H + 0.4) return;
      const d = p.distanceTo(ray.ray.origin);
      if (!best || d < best.d) best = { wall: i, along, d };
    });
    return best;
  }

  function dragTo(cx: number, cy: number) {
    if (!view || !gesture?.uid) return;
    const p = view.placed.find((x) => x.uid === gesture!.uid);
    if (!p) return;
    const it = def(p.item);
    let next: Placed;
    if (it.mount === 'wall') {
      const wp = wallPoint(cx, cy);
      if (!wp) return;
      next = { ...p, wall: wp.wall, x: Math.round(wp.along + view.size / 2 - it.w / 2) };
    } else {
      const fp = floorPoint(cx, cy);
      if (!fp) return;
      const [w, d] = footprint(it, p.rot);
      const g = gesture.grab ?? new THREE.Vector2();
      next = { ...p, x: Math.round(fp.x - g.x + view.size / 2 - w / 2), z: Math.round(fp.y - g.y + view.size / 2 - d / 2) };
    }
    if (next.x === p.x && next.z === p.z && next.wall === p.wall) return;
    if (!fits(next, view.placed, view.size)) return;
    // Move it here at once, so the drag feels direct; the app's state catches up through the event.
    view = { ...view, placed: view.placed.map((x) => (x.uid === p.uid ? next : x)) };
    const e = items.get(p.uid);
    if (e) place(e.obj, next, view.size);
    updateOutline();
    emit({ type: 'move', placed: next });
    kick(30);
  }

  /** Lets go of whatever was being dragged, wherever it got to. */
  function endDrag(g: typeof gesture) {
    if (g?.kind !== 'drag' || !g.moved || !view) return;
    const p = view.placed.find((x) => x.uid === g.uid);
    if (p) emit({ type: 'drop', placed: p });
  }

  function onDown(e: PointerEvent) {
    canvas.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.size === 2) {
      endDrag(gesture); // a second finger turns a drag into a pinch
      const [a, b] = [...pointers.values()];
      gesture = { kind: 'pinch', x0: 0, y0: 0, t0: 0, moved: true, dist: Math.hypot(a.x - b.x, a.y - b.y), mid: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } };
      return;
    }
    const base = { x0: e.clientX, y0: e.clientY, t0: performance.now(), moved: false };
    if (e.button === 2) {
      gesture = { kind: 'pan', ...base };
      return;
    }
    const uid = view?.editing ? pick(e.clientX, e.clientY) : null;
    if (uid && view) {
      const p = view.placed.find((x) => x.uid === uid)!;
      const it = def(p.item);
      let grab: THREE.Vector2 | undefined;
      if (it.mount !== 'wall') {
        const fp = floorPoint(e.clientX, e.clientY);
        const [w, d] = footprint(it, p.rot);
        const h = view.size / 2;
        if (fp) grab = new THREE.Vector2(fp.x - (p.x + w / 2 - h), fp.y - (p.z + d / 2 - h));
      }
      if (view.selected !== uid) emit({ type: 'select', uid });
      gesture = { kind: 'drag', ...base, uid, grab };
      return;
    }
    gesture = { kind: 'orbit', ...base };
  }

  function onMove(e: PointerEvent) {
    const prev = pointers.get(e.pointerId);
    if (!prev || !gesture) return;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (gesture.kind === 'pinch' && pointers.size >= 2) {
      const [a, b] = [...pointers.values()];
      const dist = Math.hypot(a.x - b.x, a.y - b.y);
      const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      cam.tZoom = clamp(cam.tZoom * (dist / (gesture.dist || dist)), ZOOM_MIN, ZOOM_MAX);
      panBy(mid.x - gesture.mid!.x, mid.y - gesture.mid!.y);
      gesture.dist = dist;
      gesture.mid = mid;
      kick();
      return;
    }
    if (Math.hypot(e.clientX - gesture.x0, e.clientY - gesture.y0) > 6) gesture.moved = true;
    if (!gesture.moved) return;
    const dx = e.clientX - prev.x, dy = e.clientY - prev.y;
    if (gesture.kind === 'drag') dragTo(e.clientX, e.clientY);
    else if (gesture.kind === 'pan') panBy(dx, dy);
    else if (gesture.kind === 'orbit') {
      cam.tAz -= dx * 0.0085;
      cam.tEl = clamp(cam.tEl + dy * 0.005, ELEV_MIN, ELEV_MAX);
      kick();
    }
  }

  function onUp(e: PointerEvent) {
    pointers.delete(e.pointerId);
    const g = gesture;
    if (pointers.size > 0) {
      // One finger lifted from a pinch: carry on turning with the other.
      const [rest] = [...pointers.values()];
      gesture = rest ? { kind: 'orbit', x0: rest.x, y0: rest.y, t0: performance.now(), moved: true } : null;
      return;
    }
    gesture = null;
    endDrag(g);
    if (!g || g.moved || g.kind === 'pinch') return;
    if (view?.editing) {
      if (g.kind !== 'drag') emit({ type: 'select', uid: null });
      return;
    }
    const uid = pick(e.clientX, e.clientY);
    if (!uid || isFlat(uid)) {
      // The floor, or something lying on it.
      const f = floorPoint(e.clientX, e.clientY);
      const inside = f && view && Math.max(Math.abs(f.x), Math.abs(f.y)) < view.size / 2;
      emit({ type: 'tap', uid: null, ...(inside ? { floor: [f.x, f.y] } : {}) });
      return;
    }
    if (uid !== 'bro') {
      poke(uid);
      use(uid);
    }
    emit({ type: 'tap', uid });
  }

  function panBy(dx: number, dy: number) {
    if (!view) return;
    const r = canvas.getBoundingClientRect();
    const perPx = (camera.top - camera.bottom) / camera.zoom / r.height;
    const right = new THREE.Vector3(Math.cos(cam.az), 0, -Math.sin(cam.az));
    const fwd = new THREE.Vector3(-Math.sin(cam.az), 0, -Math.cos(cam.az));
    cam.tTarget.addScaledVector(right, -dx * perPx).addScaledVector(fwd, (dy * perPx) / Math.max(0.4, Math.sin(cam.el)));
    const lim = view.size / 2;
    cam.tTarget.x = clamp(cam.tTarget.x, -lim, lim);
    cam.tTarget.z = clamp(cam.tTarget.z, -lim, lim);
    kick();
  }

  function onWheel(e: WheelEvent) {
    e.preventDefault();
    cam.tZoom = clamp(cam.tZoom * Math.exp(-e.deltaY * 0.0015), ZOOM_MIN, ZOOM_MAX);
    kick();
  }

  const noMenu = (e: Event) => e.preventDefault();
  // A long press on iOS selects text and shows a magnifier, even over a canvas; turning down the touch
  // stops that, and pointer events carry on as normal.
  canvas.addEventListener('touchstart', noMenu, { passive: false });
  canvas.addEventListener('pointerdown', onDown);
  canvas.addEventListener('pointermove', onMove);
  canvas.addEventListener('pointerup', onUp);
  canvas.addEventListener('pointercancel', onUp);
  canvas.addEventListener('wheel', onWheel, { passive: false });
  canvas.addEventListener('contextmenu', noMenu);
  const ro = new ResizeObserver(frame);
  ro.observe(host);

  // ---------- Bro's little life: a blink now and then, a hop and a wave when tapped ----------
  function broParts() {
    const e = items.get('bro');
    return e?.obj.children[0]?.userData.parts as { bob: THREE.Group; eyes: THREE.Group; armL: THREE.Group; armR: THREE.Group } | undefined;
  }
  let blinkTimer = 0;
  const blink = () => {
    blinkTimer = window.setTimeout(() => {
      const b = broParts();
      if (b && view?.bro.mood === 'happy') animate(160, (t) => (b.eyes.scale.y = t < 1 ? Math.max(0.08, Math.abs(1 - 2 * t)) : 1));
      // Now and then a pet looks around too.
      const pets = view?.placed.filter((p) => p.item.startsWith('pet-')) ?? [];
      if (pets.length && Math.random() < 0.4 && !view?.editing && !bpm && !calm()) nod(pets[Math.floor(Math.random() * pets.length)].uid, 1100);
      blink();
    }, 2600 + Math.random() * 3200);
  };
  blink();

  function hop() {
    // His parts are looked up every frame: he's rebuilt as his mood changes, and the hop goes on.
    animate(1100, (t) => {
      const b = broParts();
      if (!b) return;
      const j = t < 0.45 ? Math.sin((t / 0.45) * Math.PI) : 0;
      const land = t >= 0.45 && t < 0.65 ? Math.sin(((t - 0.45) / 0.2) * Math.PI) : 0;
      const k = b.bob.userData.base ?? (b.bob.userData.base = b.bob.scale.x);
      b.bob.position.y = j * 0.32;
      b.bob.scale.set(k * (1 + land * 0.1), k * (1 - land * 0.14 + j * 0.05), k * (1 + land * 0.1));
      b.armR.rotation.z = t < 1 ? 2.5 + Math.sin(t * Math.PI * 6) * 0.35 : b.armR.userData.rest ?? 0.62;
    });
  }

  // ---------- Bro and the dog get around ----------
  // Where they've wandered off to. Only on screen, never saved: decorating puts them back on their tiles.
  const away = new Map<string, { to: THREE.Vector3; ry?: number }>();
  const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

  /** One leap through the air, higher the further it goes, so it clears whatever's in between. */
  function leap(uid: string, to: THREE.Vector3, then?: () => void) {
    const e = items.get(uid);
    if (!e || view?.editing) return;
    const from = e.obj.position.clone();
    const far = Math.hypot(to.x - from.x, to.z - from.z);
    // The dog looks where it's going; Bro always looks at you.
    const trip = { to, ...(uid === 'bro' ? {} : { ry: far > 0.05 ? Math.atan2(to.x - from.x, to.z - from.z) : e.obj.rotation.y }) };
    away.set(uid, trip);
    if (trip.ry !== undefined) e.obj.rotation.y = trip.ry;
    const land = () => {
      items.get(uid)?.obj.position.copy(to);
      then?.();
      kick(60);
    };
    if (calm() || (far < 0.05 && Math.abs(to.y - from.y) < 0.05)) return land();
    const high = 0.35 + Math.min(1.3, far * 0.3);
    animate(380 + Math.min(480, far * 100), (t) => {
      const o = items.get(uid)?.obj;
      if (!o || away.get(uid) !== trip) return; // off somewhere else already
      o.position.lerpVectors(from, to, t);
      o.position.y += 4 * high * t * (1 - t);
      if (t < 1) return;
      land();
      squash(uid);
    });
  }

  function squash(uid: string) {
    animate(260, (t) => {
      const m = items.get(uid)?.obj.children[0];
      const k = Math.sin(t * Math.PI) * 0.14;
      m?.scale.set(1 + k * 0.6, 1 - k, 1 + k * 0.6);
      if (t >= 1) m?.scale.setScalar(1);
    });
  }

  /** Whether somebody `r` wide can stand here: inside the room and clear of everything that stands. */
  function clear(x: number, z: number, r: number, who: string): boolean {
    if (!view) return false;
    const h = view.size / 2;
    if (Math.max(Math.abs(x), Math.abs(z)) > h - r) return false;
    return view.placed.every((p) => {
      const it = def(p.item);
      if (p.uid === who || it.mount !== 'floor') return true;
      const gone = away.get(p.uid);
      if (gone) return Math.hypot(gone.to.x - x, gone.to.z - z) > r + 0.25;
      if (p.item === 'bro') return true; // he makes way
      const [w, d] = footprint(it, p.rot);
      return Math.abs(x - (p.x + w / 2 - h)) > w / 2 + r - 0.12 || Math.abs(z - (p.z + d / 2 - h)) > d / 2 + r - 0.12;
    });
  }

  /** The best free spot to stand by something: to one side as you're looking at it, so he never hides it, and
   *  nearer its front than its back. */
  function beside(p: Placed, r = 0.46, who = 'bro'): THREE.Vector3 | null {
    if (!view) return null;
    const it = def(p.item);
    const h = view.size / 2;
    const you = new THREE.Vector2(Math.sin(cam.tAz), Math.cos(cam.tAz));
    const spots: { x: number; z: number; score: number }[] = [];
    const add = (x: number, z: number, score: number) => clear(x, z, r, who) && spots.push({ x, z, score });
    if (it.mount === 'wall') {
      const u = p.x + it.w / 2 - h;
      for (const out of [r + 0.15, r + 0.7]) for (const s of [-1, 1]) for (const along of [it.w / 2 + r, it.w / 2 + r + 0.5]) {
        const a = u + s * along, b = h - out;
        const [x, z] = p.wall === 0 ? [a, -b] : p.wall === 1 ? [b, a] : p.wall === 2 ? [a, b] : [-b, a];
        add(x, z, along + out);
      }
    } else {
      const o = items.get(p.uid)?.obj;
      const [w, d] = footprint(it, p.rot);
      const cx = away.get(p.uid)?.to.x ?? p.x + w / 2 - h, cz = away.get(p.uid)?.to.z ?? p.z + d / 2 - h;
      const front = new THREE.Vector2(Math.sin(o?.rotation.y ?? 0), Math.cos(o?.rotation.y ?? 0));
      for (let i = 0; i < 24; i++) {
        const a = (i / 24) * Math.PI * 2, dir = new THREE.Vector2(Math.sin(a), Math.cos(a));
        // Out from the middle until clear of its own footprint.
        const reach = Math.min((w / 2 + r) / Math.max(1e-3, Math.abs(dir.x)), (d / 2 + r) / Math.max(1e-3, Math.abs(dir.y)));
        add(cx + dir.x * reach, cz + dir.y * reach, reach * 0.4 - front.dot(dir) * 0.6 + Math.abs(you.dot(dir)) - you.dot(dir) * 0.15);
      }
    }
    const best = spots.sort((a, b) => a.score - b.score)[0];
    return best ? new THREE.Vector3(best.x, 0, best.z) : null;
  }

  /** The dog trots after Bro. */
  function follow() {
    const bro = away.get('bro')?.to;
    if (!view || !bro) return;
    for (const p of view.placed) {
      if (p.item !== 'pet-dog') continue;
      const o = items.get(p.uid)?.obj;
      if (!o || Math.hypot(o.position.x - bro.x, o.position.z - bro.z) < 1.15) continue;
      let best: THREE.Vector3 | null = null, near = Infinity;
      for (let i = 0; i < 16; i++) for (const r of [0.85, 1.1]) {
        const a = (i / 16) * Math.PI * 2, x = bro.x + Math.sin(a) * r, z = bro.z + Math.cos(a) * r;
        const far = Math.hypot(o.position.x - x, o.position.z - z);
        if (far < near && clear(x, z, 0.28, p.uid)) [best, near] = [new THREE.Vector3(x, 0, z), far];
      }
      if (best) leap(p.uid, best, () => play(p.uid));
    }
  }

  /** Bro hops to a spot on the floor, if there's room for him there. */
  function wander(x: number, z: number) {
    if (!items.has('bro') || !clear(x, z, 0.4, 'bro')) return;
    leap('bro', new THREE.Vector3(x, 0, z), follow);
  }

  /** Bro goes to something and joins in, and it works for a moment. */
  function use(uid: string) {
    const p = view?.placed.find((x) => x.uid === uid);
    const o = items.get(uid)?.obj;
    if (!p || !o || view?.editing) return;
    const it = def(p.item);
    if (p.item.startsWith('pet-')) return greet(uid);
    const on = ON[p.item];
    if (on) {
      const to = new THREE.Vector3(...on.at).applyEuler(o.rotation).add(o.position);
      leap('bro', to, () => { play(uid, on.act); follow(); });
      return;
    }
    // He comes over for the machines and the toys. A lamp or a plant he leaves to you.
    const joins = it.section === 'Machines' || it.section === 'Extras' || ['hoop', 'ball', 'ropes', 'vending', 'fridge', 'board', 'pr-bell', 'speaker', 'reformer'].includes(p.item);
    const spot = joins ? beside(p) : null;
    if (spot) leap('bro', spot, follow);
    play(uid, spot && it.section === 'Machines' ? 'cheer' : undefined);
  }

  // ---------- Things that work ----------
  const playing = new Set<string>();

  /** Runs whatever moves on a thing for a few seconds: reps on a machine, a wheel, a belt, a bag swinging. With
   *  `act`, Bro does his part in time with it. */
  function play(uid: string, act?: Act) {
    const e = items.get(uid);
    const p = view?.placed.find((x) => x.uid === uid);
    if (!e || !p || playing.has(uid) || calm()) return;
    type Part = { o: THREE.Object3D; at: THREE.Vector3; turn: number };
    const parts: Part[] = [];
    let has = { move: false, spin: false, swing: false, drop: false };
    e.obj.traverse((o) => {
      const u = o.userData;
      if (!u.move && !u.spin && !u.run && !u.swing && !u.drop) return;
      parts.push({ o, at: o.position.clone(), turn: u.axis === 'y' ? o.rotation.y : o.rotation.x });
      has = { move: has.move || !!u.move, spin: has.spin || !!(u.spin || u.run), swing: has.swing || !!u.swing, drop: has.drop || !!u.drop };
    });
    const bounce = p.item === 'ball';
    if (!parts.length && !act && !bounce) return;
    const reps = REPS[p.item] ?? 3;
    const secs = has.move ? reps * REP + (parts.some((x) => x.o.userData.out) ? 0.8 : 0) : has.spin ? (p.item === 'disco' ? 9 : 4.5) : has.swing ? 2.8 : has.drop ? 2.4 : act === 'sit' ? 0.6 : bounce ? 1.6 : reps * REP;
    playing.add(uid);
    animate(secs * 1000, (t) => {
      const s = t * secs;
      const ease = t >= 1 ? 0 : Math.min(1, s / 0.5, (secs - s) / 0.7);
      // The bar rolls out to Bro and back, with the reps in between.
      const edge = parts.some((x) => x.o.userData.out) ? 0.4 : 0;
      const phase = Math.max(0, Math.min(1, (s - edge) / (secs - 2 * edge))) * reps * Math.PI * 2;
      const pull = (1 - Math.cos(phase)) / 2;
      for (const { o, at: base, turn } of parts) {
        const u = o.userData;
        if (u.move) {
          const [a, b] = u.move as [Move, Move?];
          const w = b ? Math.sin(phase) : pull;
          const m = b && w < 0 ? b : a, k = Math.abs(w);
          o.position.set(base.x + (m.x ?? 0) * k, base.y + (m.y ?? 0) * k, base.z + (m.z ?? 0) * k + (u.out ? u.out * Math.min(1, s / edge, Math.max(0, (secs - s) / edge)) : 0));
          o.rotation.set((m.rx ?? 0) * k, (m.ry ?? 0) * k, (m.rz ?? 0) * k);
          o.scale.set(1, 1 + (m.sy ?? 0) * k, 1 + (m.sz ?? 0) * k);
        } else if (u.spin) o.rotation[(u.axis ?? 'x') as 'x' | 'y'] = turn + s * u.spin * Math.PI * 2;
        else if (u.run) o.position.copy(base).addScaledVector(new THREE.Vector3(...(u.run as [number, number, number])), t >= 1 ? 0 : (s * 1.6) % 1);
        else if (u.swing) {
          const k = Math.sin(s * (SWINGS[p.item] ?? 1) * Math.PI * 2) * Math.exp(-s * 0.9) * (t >= 1 ? 0 : 1);
          o.rotation.set((u.swing.rx ?? 0) * k, 0, (u.swing.rz ?? 0) * k);
        } else if (u.drop) {
          // Nudged off the shelf, down behind the glass, and a new one slides up at the end.
          const f = Math.max(0, s - 0.35);
          o.visible = t >= 1 || s < 0.75 || s > 2;
          o.position.set(base.x, t >= 1 || s > 2 ? base.y : Math.max(0.2, base.y - 4.9 * f * f), base.z + (t >= 1 || s > 2 ? 0 : Math.min(1, s / 0.3) * 0.12));
        }
      }
      if (bounce) e.obj.children[0].position.y = t >= 1 ? 0 : Math.abs(Math.sin(t * Math.PI * 3)) * 0.55 * (1 - t);
      if (p.item === 'disco') clipDots();
      if (act) join(act, s, pull, ease, away.get('bro')?.to);
      if (t >= 1) playing.delete(uid);
    });
  }

  let spotOf: THREE.Vector3 | undefined;
  /** Bro's part in it, `k` of the way through a rep. */
  function join(act: Act, s: number, k: number, ease: number, here?: THREE.Vector3) {
    const m = items.get('bro')?.obj.children[0];
    if (!m) return;
    if (s < 0.05) spotOf = here;
    if (spotOf !== here) k = ease = 0; // he's left
    if (act === 'run') {
      m.position.y = Math.abs(Math.sin(s * 9)) * 0.1 * ease;
      m.rotation.z = Math.sin(s * 9) * 0.07 * ease;
      return;
    }
    if (act === 'cheer') {
      m.position.y = k * 0.13;
      return;
    }
    const down = act === 'squat' ? k * 0.29 : act === 'lift' ? (1 - k) * 0.08 * ease : ease * 0.12;
    m.scale.set(1 + down * 0.35, 1 - down, 1 + down * 0.35);
  }

  /** Saying hello to a pet: it perks up, and a heart floats off. */
  function greet(uid: string) {
    play(uid);
    const e = items.get(uid);
    if (!e) return;
    if (!calm()) nod(uid, 1500);
    const heart = heartSprite();
    const top = solidBox(e.obj).max.y;
    scene.add(heart);
    animate(1500, (t) => {
      heart.position.set(e.obj.position.x + Math.sin(t * 5) * 0.05, top + 0.12 + t * 0.55, e.obj.position.z);
      heart.material.opacity = Math.min(1, (1 - t) * 2.2);
      if (t >= 1) {
        scene.remove(heart);
        heart.material.map?.dispose();
        heart.material.dispose();
      }
    });
  }

  function nod(uid: string, ms: number) {
    animate(ms, (t) => {
      items.get(uid)?.obj.traverse((o) => {
        if (o.userData.head) o.rotation.set(Math.sin(t * Math.PI) * -0.12, Math.sin(t * Math.PI * 2) * 0.22, Math.sin(t * Math.PI) * 0.24);
      });
    });
  }

  // ---------- The hoop ----------
  function shoot(uid: string, how: Shot, landed: () => void) {
    const e = items.get(uid);
    let ball: THREE.Object3D | undefined;
    e?.obj.traverse((o) => { if (o.userData.ball) ball = o; });
    if (!e || !ball || playing.has(uid)) return;
    const b = ball;
    playing.add(uid);
    const rest = new THREE.Vector3(0.3, 0.13, 0.3);
    const bro = items.get('bro')?.obj.position;
    e.obj.updateWorldMatrix(true, false);
    const from = bro ? e.obj.worldToLocal(new THREE.Vector3(bro.x, 1.2, bro.z)) : new THREE.Vector3(0, 1.1, 1.6);
    const [rx, ry, rz] = HOOP_RIM;
    // Short clips the front of the rim, long comes back off the board.
    const to = how === 'in' ? new THREE.Vector3(rx, ry + 0.02, rz) : how === 'short' ? new THREE.Vector3(rx + 0.04, ry + 0.1, rz + 0.27) : new THREE.Vector3(rx + 0.05, ry + 0.42, 0.1);
    const out = how === 'in' ? new THREE.Vector3(0.05, 0.13, rz + 0.1) : how === 'short' ? new THREE.Vector3(-0.25, 0.13, rz + 0.75) : new THREE.Vector3(0.2, 0.13, rz + 0.95);
    squash('bro');
    const quick = calm();
    let told = false;
    animate(quick ? 300 : 2100, (t) => {
      const s = quick ? (t >= 1 ? 2.1 : 0.7) : t * 2.1;
      if (s >= 0.72 && !told) {
        told = true;
        landed();
      }
      if (s < 0.72) {
        const k = s / 0.72;
        b.position.lerpVectors(from, to, k);
        b.position.y += 4 * 0.75 * k * (1 - k);
      } else if (s < 1.25) {
        const k = (s - 0.72) / 0.53;
        b.position.lerpVectors(to, out, how === 'in' ? Math.max(0, k - 0.45) / 0.55 : k);
        b.position.y = to.y + (out.y - to.y) * k * k + (how === 'in' ? 0 : 4 * 0.12 * k * (1 - k));
      } else {
        const k = Math.min(1, (s - 1.25) / 0.85);
        b.position.lerpVectors(out, rest, k);
        b.position.y = rest.y + Math.abs(Math.sin(k * Math.PI * 2)) * 0.4 * (1 - k);
      }
      b.rotation.x = s * 7 * (t < 1 ? 1 : 0);
      if (t >= 1) {
        b.position.copy(rest);
        playing.delete(uid);
      }
    });
  }

  // ---------- Music ----------
  let bpm = 0, beat0 = 0, last = 0;
  const each = (item: string, f: (o: THREE.Group, uid: string) => void) => view?.placed.forEach((p) => {
    const o = p.item === item || (item === 'pet-' && p.item.startsWith(item)) ? items.get(p.uid)?.obj : undefined;
    if (o) f(o, p.uid);
  });
  function dance(n: number) {
    if (n === bpm) return;
    bpm = n;
    beat0 = last = performance.now();
    if (!n) {
      const m = items.get('bro')?.obj.children[0];
      m?.position.setY(0);
      if (m) m.rotation.z = 0;
      each('speaker', (o) => o.traverse((x) => { if (x.userData.thump) x.scale.setScalar(1); }));
      each('pet-', (o) => o.traverse((x) => { if (x.userData.head) x.rotation.set(0, 0, 0); }));
    }
    kick(60);
  }
  function stepDance(now: number) {
    const beat = ((now - beat0) / 60_000) * bpm;
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    const hit = Math.max(0, 1 - (beat % 1) * 3);
    each('speaker', (o) => o.traverse((x) => { if (x.userData.thump) x.scale.set(1 + hit * 0.14, 1 + hit * 0.14, 1 + hit * 1.2); }));
    if (calm()) return;
    if (!view?.editing && !playing.size) {
      const m = items.get('bro')?.obj.children[0];
      if (m) {
        m.position.y = Math.abs(Math.sin(beat * Math.PI)) * 0.11;
        m.rotation.z = Math.sin(beat * Math.PI) * 0.09;
      }
    }
    each('pet-', (o) => o.traverse((x) => { if (x.userData.head) x.rotation.set(Math.sin(beat * Math.PI * 2) * 0.1, 0, Math.sin(beat * Math.PI) * 0.1); }));
    each('disco', (o, uid) => {
      if (playing.has(uid)) return;
      o.traverse((x) => { if (x.userData.spin) x.rotation.y += dt * x.userData.spin * Math.PI * 2; });
    });
    clipDots();
  }

  /** Hides the disco ball's dots that would land past the edge of the room. */
  const world = new THREE.Vector3();
  function clipDots() {
    const lim = (view?.size ?? 8) / 2 - 0.12;
    each('disco', (o) => {
      o.updateWorldMatrix(true, true);
      o.traverse((x) => {
        if (!x.userData.inside) return;
        x.getWorldPosition(world);
        x.visible = Math.max(Math.abs(world.x), Math.abs(world.z)) < lim;
      });
    });
  }

  // ---------- The clock on the wall tells the time ----------
  let clockTimer = 0;
  function setClocks() {
    const now = new Date();
    const m = now.getMinutes(), h = (now.getHours() % 12) + m / 60;
    each('clock', (o) => o.traverse((x) => {
      if (x.userData.hand) x.rotation.z = -(x.userData.hand === 'h' ? h / 12 : m / 60) * Math.PI * 2;
    }));
  }
  const everyMinute = () => {
    clockTimer = window.setTimeout(() => {
      setClocks();
      if (view?.placed.some((p) => p.item === 'clock')) kick();
      everyMinute();
    }, 60_000 - (Date.now() % 60_000) + 50);
  };
  everyMinute();

  /** A little squash and bounce on whatever you tap, and the torch flares up. */
  function poke(uid: string) {
    const model = items.get(uid)?.obj.children[0];
    if (!model) return;
    let flame: THREE.Object3D | undefined;
    model.traverse((o) => {
      if (o.userData.flame) flame = o;
    });
    animate(flame ? 1200 : 420, (t) => {
      if (flame) {
        const k = 1 + Math.sin(Math.min(1, t * 1.4) * Math.PI) * 0.35 * (1 - t * 0.5);
        flame.scale.set(1 + (k - 1) * 0.6, k, 1 + (k - 1) * 0.6);
        flame.rotation.y = t * Math.PI * 0.6;
        if (t >= 1) flame.scale.setScalar(1);
        return;
      }
      const b = Math.sin(t * Math.PI) * (1 - t);
      model.scale.set(1 + b * 0.06, 1 - b * 0.08, 1 + b * 0.06);
      if (t >= 1) model.scale.setScalar(1);
    });
  }

  /** Which way is up on the screen, from where the camera's going. */
  const screenUp = () => new THREE.Vector3(-Math.sin(cam.tEl) * Math.sin(cam.tAz), Math.cos(cam.tEl), -Math.sin(cam.tEl) * Math.cos(cam.tAz));

  function focus(uid: string | null, raised = false) {
    const p = uid ? view?.placed.find((x) => x.uid === uid) : null;
    if (!p || !view) {
      cam.tZoom = 1;
      cam.tEl = EL0;
      cam.tTarget.set(0, 0.7, 0).addScaledVector(screenUp(), raised ? -(camera.top - camera.bottom) * 0.17 : 0);
      return kick();
    }
    const it = def(p.item);
    const h = view.size / 2;
    const mid = new THREE.Vector3();
    if (uid === 'bro') {
      // For his wardrobe he goes back to his own tile, where nothing's in the way.
      away.delete('bro');
      const o = items.get('bro')?.obj;
      if (o) place(o, p, view.size);
      const [w, d] = footprint(it, p.rot);
      mid.set(p.x + w / 2 - h, 0.6, p.z + d / 2 - h);
      cam.tZoom = 2.3;
      cam.tEl = 0.5;
    } else {
      // From its front, a little to one side: whichever side is nearer to where you're looking from.
      let front: number;
      if (it.mount === 'wall') {
        const u = p.x + it.w / 2 - h, y = it.y ?? 1.4;
        front = [0, -Math.PI / 2, Math.PI, Math.PI / 2][p.wall ?? 0];
        mid.set(p.wall === 1 ? h : p.wall === 3 ? -h : u, y, p.wall === 0 ? -h : p.wall === 2 ? h : u);
      } else {
        const [w, d] = footprint(it, p.rot);
        front = (p.rot * Math.PI) / 2;
        mid.set(p.x + w / 2 - h, 0.7, p.z + d / 2 - h);
      }
      const side = it.mount === 'wall' ? 0.2 : 0.62;
      const turns = (a: number) => a + Math.round((cam.tAz - a) / (Math.PI * 2)) * Math.PI * 2;
      const [a, b] = [turns(front - side), turns(front + side)];
      cam.tAz = Math.abs(a - cam.tAz) < Math.abs(b - cam.tAz) ? a : b;
      // Close enough to fill the width with it, whatever the shape of the screen.
      const wide = (camera.right - camera.left) / (it.mount === 'wall' ? Math.max(1.9, it.w * 1.25) : 3.6);
      cam.tZoom = clamp(wide, 1.7, it.mount === 'wall' ? ZOOM_MAX : 3);
      cam.tEl = it.mount === 'wall' ? 0.45 : 0.62;
    }
    // Aim below it, so it sits in the top half of the screen, clear of the card or the wardrobe.
    cam.tTarget.copy(mid).addScaledVector(screenUp(), -((camera.top - camera.bottom) / cam.tZoom) * 0.2);
    kick();
  }

  function look(uid: string) {
    const o = items.get(uid)?.obj;
    if (!o || !view) return;
    const h = camera.top - camera.bottom;
    cam.tZoom = Math.max(cam.tZoom, clamp(Math.min((camera.right - camera.left) / 6, h / 9), 1.4, 2.4));
    cam.tTarget.set(o.position.x, 0.8, o.position.z).addScaledVector(screenUp(), -(h / cam.tZoom) * 0.17);
    kick();
  }

  // ---------- Pictures of the room ----------
  function snapshot(w: number, h: number, asSeen: boolean): HTMLCanvasElement {
    const was = { az: cam.az, el: cam.el, zoom: cam.zoom, target: cam.target.clone() };
    const lens = [camera.left, camera.right, camera.top, camera.bottom] as const;
    const size = view?.size ?? 8;
    const ratio = renderer.getPixelRatio();
    // As seen: what's on the screen, trimmed to the picture's shape. Otherwise close on the back of the room,
    // where everything stands, with the empty front corner out of the frame.
    const half = asSeen ? Math.min(camera.top, (camera.right * h) / w) : size * 0.55;
    if (!asSeen) {
      cam.el = EL0;
      cam.zoom = 1;
      cam.target.set(-Math.sin(cam.az) * size * 0.07, 0.8, -Math.cos(cam.az) * size * 0.07);
    }
    outline.visible = false;
    renderer.setPixelRatio(1);
    renderer.setSize(w, h, false);
    Object.assign(camera, { left: (-half * w) / h, right: (half * w) / h, top: half, bottom: -half });
    aim();
    renderer.render(scene, camera);
    const out = document.createElement('canvas');
    out.width = w;
    out.height = h;
    const x = out.getContext('2d')!;
    const bg = x.createRadialGradient(w / 2, h * 0.48, 0, w / 2, h * 0.48, Math.max(w, h) * 0.75);
    bg.addColorStop(0, '#2a2d34');
    bg.addColorStop(0.75, '#101115');
    bg.addColorStop(1, '#050506');
    x.fillStyle = bg;
    x.fillRect(0, 0, w, h);
    x.drawImage(renderer.domElement, 0, 0, w, h);
    // Put everything back, and draw it before the browser shows anything else.
    Object.assign(cam, was);
    [camera.left, camera.right, camera.top, camera.bottom] = lens;
    renderer.setPixelRatio(ratio);
    frame();
    aim();
    updateOutline();
    renderer.render(scene, camera);
    return out;
  }

  // ---------- Thumbnails for the shop, drawn by the renderer in thumbs.ts and kept while the room is open ----------
  const thumbs = new Map<string, string>();
  function thumbnail(key: string, build: () => THREE.Object3D): string {
    let url = thumbs.get(key);
    if (!url) thumbs.set(key, (url = picture(build)));
    return url;
  }

  const itemThumb = (id: string, color: string, ctx: ItemCtx) => {
    const it = def(id);
    if (it.mount === 'wallpaper' || it.mount === 'flooring') return thumbnail(id, () => buildSwatch(id));
    const extra = id === 'trophy-shelf' ? JSON.stringify(ctx.cabinet) : id === 'banner' ? ctx.level : id === 'torch' ? `${ctx.flameTier}|${ctx.bestStreak}` : id === 'board' ? JSON.stringify(ctx.board) : id === 'calendar' ? JSON.stringify(ctx.month) : id.startsWith('station-') ? JSON.stringify(ctx.stations[id.slice(8) as keyof ItemCtx['stations']] ?? '') : '';
    return thumbnail(`${id}|${color}|${extra}`, () => {
      const g = buildItem(id, color, { ...ctx, time: 'day' }); // the shop shows everything by daylight
      if (it.mount === 'wall') g.rotation.y = id.startsWith('poster-') ? -0.1 : -0.35; // posters face you, to be read
      return g;
    });
  };
  const broThumb = (look: BroLook) => thumbnail(`bro|${JSON.stringify(look)}`, () => buildBro(look));
  const trophyThumb = (shape: TrophyShape, rarity: Rarity | null) => {
    const key = `trophy|${shape}|${rarity}`;
    let url = thumbs.get(key);
    if (!url) thumbs.set(key, (url = trophyPicture(shape, rarity)));
    return url;
  };

  frame();

  return {
    update,
    hop,
    focus,
    look,
    wander,
    use,
    shoot,
    dance,
    snapshot,
    thumbnail,
    itemThumb,
    broThumb,
    trophyThumb,
    posterPicture: (id) => posterPicture(id),
    dispose() {
      cancelAnimationFrame(raf);
      clearTimeout(blinkTimer);
      clearTimeout(clockTimer);
      ro.disconnect();
      canvas.removeEventListener('pointerdown', onDown);
      canvas.removeEventListener('pointermove', onMove);
      canvas.removeEventListener('pointerup', onUp);
      canvas.removeEventListener('pointercancel', onUp);
      canvas.removeEventListener('wheel', onWheel);
      canvas.removeEventListener('contextmenu', noMenu);
      canvas.removeEventListener('touchstart', noMenu);
      for (const { obj } of items.values()) disposeTree(obj);
      if (shell) disposeTree(shell);
      outline.geometry.dispose();
      env.dispose();
      pmrem.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
    },
  };
}

function at(o: THREE.Object3D, x: number, y: number, z: number, ry: number) {
  o.position.set(x, y, z);
  o.rotation.set(0, ry, 0);
  return o;
}

function roundRect(p: THREE.Shape | THREE.Path, x: number, y: number, w: number, h: number, r: number) {
  r = Math.min(r, w / 2, h / 2);
  p.moveTo(x + r, y);
  p.lineTo(x + w - r, y);
  p.quadraticCurveTo(x + w, y, x + w, y + r);
  p.lineTo(x + w, y + h - r);
  p.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  p.lineTo(x + r, y + h);
  p.quadraticCurveTo(x, y + h, x, y + h - r);
  p.lineTo(x, y + r);
  p.quadraticCurveTo(x, y, x + r, y);
}

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
