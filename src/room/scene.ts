// The 3D room: renderer, camera, lights, touch controls and drag-to-place. Loaded with import() only when
// the room opens, so three.js never weighs on the rest of the app. It only draws when something moves
// (a turn, a drag, a hop, a rep, a blink), so an open room sitting still costs no battery. Music is the exception:
// everybody dances until you turn it off.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { armsDown, drive, hang, holdOn, movers, outTime, perform, seatAt, sip, SIP_SECS, spotIn, type BroParts, type Spot } from './actor';
import { disposeTree, solidBox, type Act } from './kit';
import { doze, HOOP_RIM } from './extras';
import { buildBro, buildItem, buildShell, buildSwatch, gearFor, WALL_H, type BroLook, type Gear, type ItemCtx } from './models';
import { puff, type Puff } from './props';
import { picture, trophyPicture } from './thumbs';
import { def, fits, footprint, SWITCHABLE, type DayTime, type Placed, type StationId, type TrophyShape } from './room';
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
  busy: boolean; // a card or a panel is open: nobody wanders off meanwhile
}

export type RoomEvent =
  | { type: 'tap'; uid: string | null; floor?: [number, number] } // looking around: something was tapped, or the floor, there
  | { type: 'select'; uid: string | null } // decorating: picked something up, or tapped the floor
  | { type: 'move'; placed: Placed } // decorating: dragged to a new free spot
  | { type: 'drop'; placed: Placed }; // decorating: let go, here. The room is saved now, not at every tile

export interface RoomController {
  update(v: RoomView): void;
  hop(): void;
  /** Looks at something: Bro for his wardrobe, something on a wall close enough to read, or anything else from its
   *  front. Null looks at the whole room, and with `raised` it sits higher on the screen, clear of a panel below. */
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
  /** One trophy from the cabinet, as a picture; no rarity draws the faint one still to come. */
  trophyThumb(shape: TrophyShape, rarity: Rarity | null): string;
  dispose(): void;
}

export type Shot = 'in' | 'short' | 'long';

const REP = 1.35; // seconds a rep takes
/** How many times a thing's moving parts go there and back, and how long each takes; three reps when it isn't here. */
const PACE: Record<string, [number, number]> = {
  fridge: [1, 2.2], rower: [4, REP], sled: [2, 1.7], ropes: [8, 0.5], ball: [5, 0.7], reformer: [3, 1.8], 'station-bench': [3, 1.5], 'station-mat': [3, 1.5],
};
/** How long Bro keeps at the things he sets the time for. */
const SECS: Partial<Record<Act, number>> = { sit: 2.4, nap: 5, jump: 4.6, stretch: 6.6, curl: 5.5, swing: 6, punch: 4.4, flex: 3.95, dbpress: REP * 3, cheer: REP * 3 };
/** Swings a second, for things that hang or wag. */
const SWINGS: Record<string, number> = { 'pet-dog': 4.2, 'pet-cat': 0.8, 'pr-bell': 1.7, bag: 1.35 };
/** Where a cat gets up on things: how high, and how far forward. */
const PERCH: Record<string, [number, number]> = {
  fridge: [0.92, 0], lockers: [1.86, -0.12], vending: [1.8, -0.02], speaker: [0.86, 0], plyo: [0.8, 0], bench: [0.475, 0], beanbag: [0.44, 0.1],
};

// The camera's angle above the floor: high, like a cosy room game, so a phone held upright shows more floor.
const EL0 = 0.92, ELEV_MIN = 0.42, ELEV_MAX = 1.2;
// How far a pinch zooms in: far enough to read the smallest line on the calendar.
const ZOOM_MIN = 0.8, ZOOM_MAX = 10;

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

  /** Bro turns to look at you, wherever you've turned the room, unless he's on something or facing it. */
  function faceBro() {
    const m = items.get('bro')?.obj.children[0];
    if (m) m.rotation.y = yaw ?? cam.az;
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
      at(obj, p.x + w / 2 - h, 0, p.z + d / 2 - h, p.item === 'bro' ? 0 : (p.rot * Math.PI) / 2);
      // Bro or a pet, off somewhere: back to their own tile as soon as you decorate.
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
    if (v.editing && !prev?.editing) {
      away.clear();
      dismount();
      for (const uid of [...sleeping]) sleep(uid, false);
      clearView();
    }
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
        if (sleeping.has(p.uid)) doze(model, true);
        if (sunk.has(p.uid)) holder.visible = false;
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
      sleeping.delete(uid);
    }
    if (!prev && !v.editing) {
      scatter();
      for (const p of pets()) {
        const o = items.get(p.uid)!.obj;
        place(o, p, v.size);
        doze(o, sleeping.has(p.uid));
      }
    }
    // Whatever Bro's on may have been rebuilt, or be gone.
    if (on && !items.has(on)) {
      dismount();
      away.delete('bro');
      const p = placedOf('bro');
      if (p) place(items.get('bro')!.obj, p, v.size);
    } else if (on && !playing.has(on)) ride();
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
    touchedAt = performance.now();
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
    if (sunk.size) clearView();
    azBefore = null; // the view's yours now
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
    broAt = performance.now();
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
  const placedOf = (uid: string | null) => view?.placed.find((x) => x.uid === uid);
  const broModel = () => items.get('bro')?.obj.children[0];
  const broParts = () => broModel()?.userData.parts as BroParts | undefined;
  const pets = () => view?.placed.filter((p) => p.item.startsWith('pet-')) ?? [];
  const oneOf = <T>(list: T[]): T | undefined => list[Math.floor(Math.random() * list.length)];
  let blinkTimer = 0;
  const blink = () => {
    blinkTimer = window.setTimeout(() => {
      const b = broParts();
      if (b && view?.bro.mood === 'happy' && !doing && !napping()) animate(160, (t) => (b.eyes.scale.y = t < 1 ? Math.max(0.08, Math.abs(1 - 2 * t)) : 1));
      if (!view?.editing && !bpm && !calm() && !left()) {
        // Now and then a pet looks around too, and whoever's asleep snores.
        const p = Math.random() < 0.4 ? oneOf(pets()) : undefined;
        if (p && !sleeping.has(p.uid)) nod(p.uid, 1100);
        const s = oneOf([...sleeping, ...(napping() ? ['bro'] : [])]);
        if (s) snore(s);
      }
      blink();
    }, 2600 + Math.random() * 3200);
  };
  blink();

  /** Tapped, Bro hops and waves; off whatever he was on first, if there's room beside it. */
  function hop() {
    if (doing) return;
    const p = on && !spotOf(on)?.opts.free ? placedOf(on) : undefined;
    const to = p && beside(p);
    if (to) leap('bro', to, wave);
    else wave();
  }
  function wave() {
    // His parts are looked up every frame: he's rebuilt as his mood changes, and the hop goes on.
    animate(1100, (t) => {
      const b = broParts();
      if (!b) return;
      const j = t < 0.45 ? Math.sin((t / 0.45) * Math.PI) : 0;
      const land = t >= 0.45 && t < 0.65 ? Math.sin(((t - 0.45) / 0.2) * Math.PI) : 0;
      const k = b.bob.userData.base ?? (b.bob.userData.base = b.bob.scale.x);
      b.bob.position.y = j * 0.32;
      b.bob.scale.set(k * (1 + land * 0.1), k * (1 - land * 0.14 + j * 0.05), k * (1 + land * 0.1));
      if (!doing && (!on || (spotOf(on)?.opts.free && !playing.has(on)))) b.armR.rotation.z = t < 1 ? 2.5 + Math.sin(t * Math.PI * 6) * 0.35 : b.armR.userData.rest ?? 0.62;
    });
  }

  // ---------- Getting around ----------
  // Where Bro and the pets have got to. Only on screen, never saved: decorating puts them back on their tiles.
  // `on` is what they're on, if it isn't the floor.
  interface Trip { to: THREE.Vector3; ry?: number; on?: string }
  const away = new Map<string, Trip>();
  const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  /** What Bro's on, once he's landed. He stays there, hands on it, until something else comes up. */
  let on: string | null = null;
  /** The way Bro's turned, or null to face you wherever you turn the room. */
  let yaw: number | null = null;
  const spots = new WeakMap<THREE.Object3D, Spot | null>();
  function spotOf(uid: string): Spot | null {
    const o = items.get(uid)?.obj;
    if (!o) return null;
    let s = spots.get(o);
    if (s === undefined) spots.set(o, (s = spotIn(o)));
    return s;
  }
  const napping = () => !!on && spotOf(on)?.opts.act === 'nap';

  /** Bro on his own two... base: arms down, eyes open, nothing in his hands. */
  function relax() {
    const m = broModel(), b = broParts();
    if (!m || !b) return;
    m.position.y = 0;
    m.rotation.x = m.rotation.z = 0;
    m.scale.setScalar(1);
    b.eyes.scale.y = 1;
    armsDown(b);
  }

  /** Bro back to standing on the floor, wherever he was. */
  function dismount() {
    doing?.stop();
    on = yaw = null;
    const o = items.get('bro')?.obj;
    o?.quaternion.identity();
    o?.scale.setScalar(1);
    relax();
  }

  /** Puts Bro where the thing he's on has him now, `s` seconds into a set and `k` of the way through a rep. */
  function ride(s = 0, k = 0, ease = 0) {
    const spot = on ? spotOf(on) : null, o = items.get('bro')?.obj, b = broParts();
    if (!spot || !o || !b) return;
    const { p, q } = seatAt(spot);
    o.position.copy(p);
    if (spot.opts.free) o.quaternion.identity();
    else o.quaternion.copy(q);
    o.scale.setScalar(spot.opts.k ?? 1);
    perform(spot.opts.act, o.children[0], b, s, k, ease);
    // Somewhere he only visits, like under the bell, he lets go once it's over.
    if (!spot.opts.free || ease) holdOn(spot, b, spot.opts.free ? ease : 1);
  }

  interface How { q?: THREE.Quaternion; k?: number; yaw?: number | null; ry?: number; on?: string }
  /** One leap through the air, higher the further it goes, so it clears whatever's in between. */
  function leap(uid: string, to: THREE.Vector3, then?: () => void, how: How = {}) {
    const e = items.get(uid);
    if (!e || view?.editing) return;
    const bro = uid === 'bro';
    if (bro) near = null;
    const from = e.obj.position.clone(), q0 = e.obj.quaternion.clone(), k0 = e.obj.scale.x;
    const y0 = yaw ?? cam.az;
    const far = Math.hypot(to.x - from.x, to.z - from.z);
    // A pet looks where it's going; Bro looks at you.
    const trip: Trip = { to, on: how.on, ...(bro ? {} : { ry: how.ry ?? (far > 0.05 ? Math.atan2(to.x - from.x, to.z - from.z) : e.obj.rotation.y) }) };
    if (bro) dismount();
    away.set(uid, trip);
    if (!bro && far > 0.05) e.obj.rotation.y = Math.atan2(to.x - from.x, to.z - from.z);
    const q1 = how.q ?? new THREE.Quaternion(), k1 = how.k ?? 1;
    const land = () => {
      const o = items.get(uid)?.obj;
      o?.position.copy(to);
      if (bro) {
        yaw = how.yaw ?? null;
        on = how.on ?? null;
        o?.quaternion.copy(q1);
        o?.scale.setScalar(k1);
        faceBro();
        ride();
      } else if (o) o.rotation.y = trip.ry!;
      then?.();
      kick(60);
    };
    if (calm() || (far < 0.05 && Math.abs(to.y - from.y) < 0.05)) return land();
    const high = 0.35 + Math.min(1.3, far * 0.3);
    const y1 = nearTurn(how.yaw ?? cam.az, y0);
    animate(380 + Math.min(480, far * 100), (t) => {
      const o = items.get(uid)?.obj;
      if (!o || away.get(uid) !== trip) return; // off somewhere else already
      o.position.lerpVectors(from, to, t);
      o.position.y += 4 * high * t * (1 - t);
      if (bro) {
        o.quaternion.slerpQuaternions(q0, q1, t);
        o.scale.setScalar(k0 + (k1 - k0) * t);
        yaw = y0 + (y1 - y0) * t;
        faceBro();
      }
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

  /** Whether somebody `r` wide can stand here: inside the room and clear of everything that stands, but for `by`. */
  function clear(x: number, z: number, r: number, who: string, by?: string): boolean {
    if (!view) return false;
    const h = view.size / 2;
    if (Math.max(Math.abs(x), Math.abs(z)) > h - r) return false;
    return view.placed.every((p) => {
      const it = def(p.item);
      if (p.uid === who || p.uid === by || it.mount !== 'floor') return true;
      const gone = away.get(p.uid)?.to ?? (p.item === 'bro' ? home('bro') : null);
      if (gone) return gone.y > 0.3 || Math.hypot(gone.x - x, gone.z - z) > r + (p.item === 'bro' ? 0.45 : 0.25);
      const [w, d] = footprint(it, p.rot);
      return Math.abs(x - (p.x + w / 2 - h)) > w / 2 + r - 0.12 || Math.abs(z - (p.z + d / 2 - h)) > d / 2 + r - 0.12;
    });
  }
  function pathClear(from: THREE.Vector3, to: THREE.Vector3, r: number, who: string): boolean {
    const n = Math.ceil(from.distanceTo(to) / 0.2);
    for (let i = 1; i <= n; i++) if (!clear(from.x + ((to.x - from.x) * i) / n, from.z + ((to.z - from.z) * i) / n, r, who)) return false;
    return true;
  }

  /** The best free spot to stand by something: to one side as you're looking at it, so he never hides it, and
   *  nearer its front than its back. To face it he stands a little beyond it, so you still see his face. */
  function beside(p: Placed, r = 0.46, who = 'bro', facing = false): THREE.Vector3 | null {
    if (!view) return null;
    const it = def(p.item);
    const h = view.size / 2;
    const you = new THREE.Vector2(Math.sin(cam.tAz), Math.cos(cam.tAz));
    const found: { x: number; z: number; score: number }[] = [];
    const add = (x: number, z: number, score: number) => clear(x, z, r, who) && found.push({ x, z, score });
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
        add(cx + dir.x * reach, cz + dir.y * reach, reach * 0.4 + (facing ? Math.abs(you.dot(dir) + 0.45) * 2 : Math.abs(you.dot(dir)) - you.dot(dir) * 0.15 - front.dot(dir) * 0.6));
      }
    }
    const best = found.sort((a, b) => a.score - b.score)[0];
    return best ? new THREE.Vector3(best.x, 0, best.z) : null;
  }

  /** Somebody's own tile, where the saved room has them. */
  function home(uid: string): THREE.Vector3 {
    const p = placedOf(uid), h = (view?.size ?? 8) / 2;
    if (!p) return new THREE.Vector3();
    const [w, d] = footprint(def(p.item), p.rot);
    return new THREE.Vector3(p.x + w / 2 - h, 0, p.z + d / 2 - h);
  }

  /** The dog trots after Bro, unless it's asleep. */
  function follow() {
    const bro = away.get('bro')?.to;
    if (!view || !bro) return;
    for (const p of view.placed) {
      if (p.item !== 'pet-dog' || sleeping.has(p.uid)) continue;
      const o = items.get(p.uid)?.obj;
      if (!o || Math.hypot(o.position.x - bro.x, o.position.z - bro.z) < 1.15) continue;
      let best: THREE.Vector3 | null = null, near = Infinity;
      for (let i = 0; i < 16; i++) for (const r of [0.85, 1.1]) {
        const a = (i / 16) * Math.PI * 2, x = bro.x + Math.sin(a) * r, z = bro.z + Math.cos(a) * r;
        const far = Math.hypot(o.position.x - x, o.position.z - z);
        if (far < near && clear(x, z, 0.28, p.uid)) [best, near] = [new THREE.Vector3(x, 0, z), far];
      }
      if (best) go(p.uid, best, () => play(p.uid));
    }
  }

  /** Bro hops to a spot on the floor, if there's room for him there. */
  function wander(x: number, z: number) {
    if (!items.has('bro') || !clear(x, z, 0.4, 'bro')) return;
    leap('bro', new THREE.Vector3(x, 0, z), follow);
  }

  /** Bro gets off what he's on, and stands by it. */
  function stepOff(then?: () => void) {
    const p = placedOf(on);
    leap('bro', (p && beside(p)) ?? home('bro'), then);
  }

  // Bits of the room Bro comes to look at with you, besides what he can use.
  const COMES = new Set(['hoop', 'board', 'calendar', 'trophy-shelf', 'banner', 'speaker', 'torch', 'xmas-tree', 'xmas-grand']);

  /** What Bro's standing at to use, so a closer look has them both in it. */
  let near: string | null = null;

  /** Bro goes to something and uses it, and it works for a moment. */
  function use(uid: string) {
    const p = placedOf(uid);
    if (!p || !items.has(uid) || view?.editing) return;
    if (p.item.startsWith('pet-')) return greet(uid);
    if (doing?.uid === uid) return;
    if (on === uid) return play(uid);
    const it = def(p.item);
    const spot = spotOf(uid);
    if (spot) {
      const { p: to, q } = seatAt(spot), o = spot.opts;
      // Some stand on the floor in front, where something else may be. In front of a wall, whatever's there makes way
      // while you look closely (inTheWay()).
      const inside = Math.max(Math.abs(to.x), Math.abs(to.z)) < view!.size / 2 - 0.42;
      if (!o.out || (it.mount === 'wall' ? inside : clear(to.x, to.z, 0.42, 'bro', uid))) {
        shoo(uid);
        return leap('bro', to, () => { play(uid); if (it.mount !== 'wall') follow(); }, { on: uid, k: o.k, ...(o.free ? {} : { q, yaw: 0 }) });
      }
    }
    const gear = gearFor(p.item, view!.colorOf(p), view!.ctx.stations[p.item.slice(8) as StationId]);
    const by = gear || spot || COMES.has(p.item) || it.id.startsWith('poster-') ? beside(p, undefined, undefined, gear?.face) : null;
    if (!gear?.face) play(uid); // a bag waits for the first punch
    if (!by && !gear) return;
    const at = by ?? home('bro');
    const o = items.get(uid)!.obj.position;
    const turned = gear?.face ? { yaw: Math.atan2(o.x - at.x, o.z - at.z) } : {};
    leap('bro', at, () => { if (it.mount !== 'wall') follow(); if (gear?.face) play(uid); if (gear || spot) start(uid, gear ?? { act: 'cheer' }); }, turned);
    if (gear) near = uid;
  }

  // ---------- Things that work ----------
  const playing = new Set<string>();

  /** Runs whatever moves on a thing for a few seconds: reps on a machine, a wheel, a belt, a bag swinging. If Bro's
   *  on it, he does his part in time with it. */
  function play(uid: string) {
    const e = items.get(uid), p = placedOf(uid);
    if (!e || !p || playing.has(uid) || calm()) return;
    const ms = movers(e.obj);
    const mine = on === uid ? spotOf(uid) : null;
    const act = mine?.opts.act;
    if (!ms.length && !act) return;
    const has = (k: string) => ms.some((x) => x.o.userData[k]);
    const [reps, rep] = PACE[p.item] ?? [3, REP];
    const secs = (act && SECS[act]) || (has('move') ? reps * rep + 2 * outTime(ms) : has('spin') || has('run') ? (p.item === 'disco' ? 9 : 4.6) : has('swing') ? (p.item === 'bag' ? 4.4 : 2.8) : has('drop') ? 2.4 : 1);
    const trip = away.get('bro');
    const held = mine && takes(uid, gearFor(p.item, view!.colorOf(p), view!.ctx.stations[p.item.slice(8) as StationId]));
    let needle: THREE.Object3D | undefined;
    if (mine) e.obj.traverse((o) => { if (o.userData.needle) needle = o; });
    playing.add(uid);
    animate(secs * 1000, (t) => {
      const s = t * secs, end = t >= 1;
      const k = drive(ms, end ? secs : s, secs, reps, SWINGS[p.item]);
      if (needle) needle.rotation.z = 2.1 - (end ? 0 : 1.7 * (1 - Math.exp(-s * 2.2) * Math.cos(s * 9)));
      if (p.item === 'disco') clipDots();
      const here = !!mine && on === uid && away.get('bro') === trip;
      if (here) {
        held?.carry(s);
        ride(s, k, end ? 0 : Math.min(1, s / 0.5, (secs - s) / 0.7));
      }
      if (end) {
        playing.delete(uid);
        held?.stop();
        if (here && mine.opts.leave) stepOff(follow);
      } else if (!here) held?.stop();
    });
  }

  // ---------- What Bro has in his hands ----------
  /** Puts something in Bro's hands, in place of the one on its rack or table. */
  function takes(uid: string, gear: Gear | null) {
    if (!gear) return null;
    const hand = () => at(new THREE.Group().add(gear.each!()), 0, -0.19, 0, 0);
    const each = gear.each ? [hand(), hand()] : [];
    const both = gear.both ? new THREE.Group().add(gear.both()) : null;
    const drink = gear.drink ?? null;
    const lend = (away: boolean) => items.get(uid)?.obj.traverse((o) => { if (o.userData.lent) o.visible = !away; });
    let over = false;
    return {
      drink, both,
      /** Kept in his hands: he's rebuilt whenever his mood changes. */
      carry(s: number) {
        const b = broParts();
        if (!b || over) return;
        lend(true);
        each.forEach((o, i) => (i ? b.armR : b.armL).add(o));
        for (const o of [both, drink?.cup, drink?.left]) if (o && o.parent !== b.bob) b.bob.add(o);
        if (both) hang(both, s);
      },
      stop() {
        if (over) return;
        over = true;
        lend(false);
        for (const o of [...each, both, drink?.cup, drink?.left]) {
          if (!o) continue;
          o.removeFromParent();
          disposeTree(o);
        }
      },
    };
  }

  /** What he's doing on his feet, beside `uid`: a drink, some curls, a flex. */
  let doing: { uid: string; stop: () => void } | null = null;
  function start(uid: string, gear: Gear) {
    doing?.stop();
    if (calm()) return;
    const held = takes(uid, gear)!;
    const trip = away.get('bro');
    const secs = gear.drink ? SIP_SECS : SECS[gear.act!] ?? 4;
    const mine = { uid, stop() {
      if (doing !== mine) return;
      doing = null;
      held.stop();
      yaw = null;
      relax();
      faceBro();
    } };
    doing = mine;
    let puffs = 0;
    animate(secs * 1000, (t) => {
      if (doing !== mine) return;
      const m = broModel(), b = broParts(), s = t * secs;
      if (t >= 1 || !m || !b || away.get('bro') !== trip) return mine.stop();
      held.carry(s);
      if (gear.drink) {
        sip(gear.drink, m, b, s);
        if (gear.drink.steam && s > 0.3 + puffs * 0.45) {
          puffs++;
          float('steam', gear.drink.cup.localToWorld(new THREE.Vector3(0, 0.26, 0.02)), 0.3);
        }
      } else perform(gear.act, m, b, s, (1 - Math.cos((s / REP) * Math.PI * 2)) / 2, Math.min(1, s / 0.45, (secs - s) / 0.45));
    });
  }

  /** Something light that floats up and fades. */
  function float(kind: Puff, from: THREE.Vector3, up: number, ms = 1500, size = 1) {
    const o = puff(kind);
    // A snore can be seen from across the room, so its size keeps to the screen.
    const k = size * (kind === 'z' ? clamp((tall() / cam.zoom / (host.clientHeight || 1)) * 17, 0.17, 0.6) : o.scale.x);
    scene.add(o);
    animate(ms, (t) => {
      const drift = kind === 'z' ? t * 0.16 : Math.sin(t * 5) * 0.05;
      o.position.set(from.x + Math.cos(cam.az) * drift, from.y + t * up, from.z - Math.sin(cam.az) * drift);
      o.scale.setScalar(k * (kind === 'heart' ? 1 : 0.7 + t * 0.6));
      o.material.opacity = Math.min(1, t * 6, (1 - t) * 2.2);
      if (t < 1) return;
      scene.remove(o);
      o.material.map?.dispose();
      o.material.dispose();
    });
  }

  // ---------- Pets ----------
  const sleeping = new Set<string>();
  function sleep(uid: string, yes: boolean) {
    if (sleeping.has(uid) === yes) return;
    if (yes) sleeping.add(uid);
    else sleeping.delete(uid);
    const m = items.get(uid)?.obj.children[0];
    if (m) doze(m, yes);
    if (!calm()) squash(uid);
    kick(60);
  }
  /** Asleep: a long breath, and a couple of z's. */
  function snore(uid: string) {
    const o = items.get(uid)?.obj;
    if (!o || !shown(o)) return;
    const box = solidBox(o), from = new THREE.Vector3((box.min.x + box.max.x) / 2, Math.min(box.max.y, o.position.y + 1) - 0.02, (box.min.z + box.max.z) / 2);
    float('z', from, 0.45, 1700, 0.8);
    setTimeout(() => (uid === 'bro' ? napping() : sleeping.has(uid)) && float('z', from, 0.55, 1900), 550);
    if (uid !== 'bro') animate(2200, (t) => o.children[0]?.scale.set(1, 1 + Math.sin(t * Math.PI) * 0.05, 1));
  }

  /** Little hops along the floor, looking where it's going. */
  function walk(uid: string, to: THREE.Vector3, then?: () => void) {
    const e = items.get(uid);
    if (!e || view?.editing) return;
    const from = e.obj.position.clone(), far = from.distanceTo(to), ry0 = e.obj.rotation.y;
    const trip: Trip = { to, ry: nearTurn(Math.atan2(to.x - from.x, to.z - from.z), ry0) };
    away.set(uid, trip);
    const steps = Math.max(2, Math.round(far / 0.32)), TURN = 260, ms = TURN + steps * 230;
    animate(ms, (t) => {
      const o = items.get(uid)?.obj;
      if (!o || away.get(uid) !== trip) return;
      const k = Math.max(0, (t * ms - TURN) / (ms - TURN));
      o.rotation.y = ry0 + (trip.ry! - ry0) * Math.min(1, (t * ms) / TURN);
      o.position.lerpVectors(from, to, k);
      o.position.y = Math.abs(Math.sin(k * steps * Math.PI)) * 0.07;
      if (t < 1) return;
      o.position.copy(to);
      then?.();
    });
  }
  /** On foot if the way's clear, or in one leap over whatever's there. */
  const go = (uid: string, to: THREE.Vector3, then?: () => void) => {
    const o = items.get(uid)?.obj;
    if (o && o.position.y < 0.05 && !calm() && pathClear(o.position, to, 0.26, uid)) walk(uid, to, then);
    else leap(uid, to, then);
  };

  /** A free tile for a pet: a short stroll away, or anywhere at all. */
  function tileFor(uid: string, near?: THREE.Vector3): THREE.Vector3 | null {
    const n = view?.size ?? 8;
    const free: THREE.Vector3[] = [];
    for (let x = 0; x < n; x++) for (let z = 0; z < n; z++) {
      const to = new THREE.Vector3(x + 0.5 - n / 2, 0, z + 0.5 - n / 2);
      if (near && (to.distanceTo(near) < 0.8 || to.distanceTo(near) > 3.3)) continue;
      if (clear(to.x, to.z, 0.32, uid) && (!near || pathClear(near, to, 0.26, uid))) free.push(to);
    }
    return oneOf(free) ?? null;
  }

  /** The top of something a cat would sit on. Which is most things. */
  function perchFor(uid: string): { to: THREE.Vector3; ry: number; on: string } | null {
    const taken = new Set([...away].filter(([who]) => who !== uid).map(([, t]) => t.on));
    const p = oneOf(view?.placed.filter((x) => PERCH[x.item] && !taken.has(x.uid) && !playing.has(x.uid) && away.get(uid)?.on !== x.uid) ?? []);
    const o = p && items.get(p.uid)?.obj;
    if (!o) return null;
    const [y, z] = PERCH[p.item];
    return { to: new THREE.Vector3(0, y, z).applyQuaternion(o.quaternion).add(o.position), ry: o.rotation.y, on: p.uid };
  }

  /** A change of scene for a pet: a few tiles over, or for a cat up on something. */
  function stroll(uid: string) {
    const p = placedOf(uid), o = items.get(uid)?.obj;
    if (!p || !o) return;
    const up = p.item === 'pet-cat' && Math.random() < 0.45 ? perchFor(uid) : null;
    if (up) return leap(uid, up.to, undefined, { ry: up.ry, on: up.on });
    const high = away.get(uid)?.on;
    const to = high ? (placedOf(high) && beside(placedOf(high)!, 0.32, uid)) ?? tileFor(uid) : tileFor(uid, o.position);
    if (to) go(uid, to, () => play(uid));
  }
  /** Off there, cat: Bro needs it. */
  function shoo(uid: string) {
    for (const [who, t] of away) {
      if (who === 'bro' || t.on !== uid) continue;
      sleep(who, false);
      leap(who, (placedOf(uid) && beside(placedOf(uid)!, 0.32, who)) ?? home(who));
    }
  }
  /** Coming in, you find the pets wherever they got to while you were out, some of them asleep. */
  function scatter() {
    for (const p of pets()) {
      const up = p.item === 'pet-cat' && Math.random() < 0.45 ? perchFor(p.uid) : null;
      const to = up ? null : Math.random() < 0.85 ? tileFor(p.uid) : null;
      if (up) away.set(p.uid, up);
      else if (to) away.set(p.uid, { to, ry: cam.az + (Math.random() - 0.5) * 2 });
      if (Math.random() < (view?.ctx.time === 'night' ? 0.65 : 0.3)) sleeping.add(p.uid);
    }
  }

  /** Saying hello to a pet: it wakes up or perks up, and a heart floats off. */
  function greet(uid: string) {
    sleep(uid, false);
    play(uid);
    const e = items.get(uid);
    if (!e) return;
    if (!calm()) nod(uid, 1500);
    const from = e.obj.position.clone();
    from.y = solidBox(e.obj).max.y + 0.12;
    float('heart', from, 0.55);
  }

  function nod(uid: string, ms: number) {
    animate(ms, (t) => {
      items.get(uid)?.obj.traverse((o) => {
        if (o.userData.head) o.rotation.set(Math.sin(t * Math.PI) * -0.12, Math.sin(t * Math.PI * 2) * 0.22, Math.sin(t * Math.PI) * 0.24);
      });
    });
  }

  // ---------- When nobody's touching anything ----------
  // The gym goes on: a pet changes its mind about where to sit, and Bro does a set or puts the kettle on. After a
  // few minutes untouched it all settles down, so a room left open costs next to nothing.
  let lifeTimer = 0, touchedAt = performance.now(), broAt = performance.now();
  const left = () => performance.now() - touchedAt > 4 * 60_000 || document.hidden;
  const life = () => {
    lifeTimer = window.setTimeout(() => {
      const now = performance.now();
      if (view && !view.editing && !view.busy && !bpm && !calm() && !left() && !doing && !playing.size && now - touchedAt > 7000) {
        if (now - broAt > 24_000 && (Math.random() < 0.6 || !pets().length)) {
          broAt = now;
          const p = oneOf(view.placed.filter((x) => x.uid !== on && x.item !== 'pr-bell' && (spotOf(x.uid) || gearFor(x.item, '#c3f73a'))));
          if (p) use(p.uid);
        } else {
          const p = oneOf(pets());
          const dozy = view.ctx.time === 'night' ? 0.55 : 0.25;
          if (p && sleeping.has(p.uid)) Math.random() < 0.3 && sleep(p.uid, false);
          else if (p && Math.random() < dozy) sleep(p.uid, true);
          else if (p) stroll(p.uid);
        }
      }
      life();
    }, 9000 + Math.random() * 7000);
  };
  life();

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
    if (n) {
      // Nobody sleeps or sits through this.
      doing?.stop();
      if (on && !spotOf(on)?.opts.free) stepOff();
      for (const uid of [...sleeping]) sleep(uid, false);
    } else {
      relax();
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
    if (!view?.editing && !playing.size && !doing) {
      const m = broModel();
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

  // ---------- Looking closely ----------
  /** What's sunk into the floor, out of the way of something on a wall behind it. */
  const sunk = new Set<string>();
  /** Which way you were looking before a close-up turned you to face a wall. */
  let azBefore: number | null = null;
  function clearView(blocking = new Set<string>()) {
    for (const uid of new Set([...sunk, ...blocking])) {
      const down = blocking.has(uid);
      if (down === sunk.has(uid)) continue;
      if (down) sunk.add(uid);
      else sunk.delete(uid);
      const o = items.get(uid)?.obj;
      if (!o) continue;
      const k = o.scale.x;
      o.visible = true;
      const step = (t: number) => {
        o.scale.y = k * (t >= 1 ? 1 : Math.max(0.001, down ? 1 - t : t));
        if (t >= 1) o.visible = !sunk.has(uid);
      };
      if (calm()) step(1);
      else animate(260, step);
    }
    kick(60);
  }

  /** Whatever would stand between you and `box`, seen from where the camera's going. */
  function inTheWay(box: THREE.Box3, uid: string): Set<string> {
    const right = new THREE.Vector3(Math.cos(cam.tAz), 0, -Math.sin(cam.tAz)), up = screenUp();
    const seen = (b: THREE.Box3) => {
      const r = [Infinity, -Infinity, Infinity, -Infinity], c = new THREE.Vector3();
      for (let i = 0; i < 8; i++) {
        c.set(i & 1 ? b.max.x : b.min.x, i & 2 ? b.max.y : b.min.y, i & 4 ? b.max.z : b.min.z);
        const x = c.dot(right), y = c.dot(up);
        r[0] = Math.min(r[0], x), r[1] = Math.max(r[1], x), r[2] = Math.min(r[2], y), r[3] = Math.max(r[3], y);
      }
      return r;
    };
    const want = seen(box), out = new Set<string>();
    for (const p of view?.placed ?? []) {
      const o = items.get(p.uid)?.obj;
      if (!o || p.uid === uid || def(p.item).mount !== 'floor') continue;
      // Bro and the pets are wherever they're off to.
      const to = away.get(p.uid)?.to;
      if (p.item === 'bro' && away.get('bro')?.on === uid) continue; // he's the one ringing it
      const b = to ? new THREE.Box3(to.clone().add(new THREE.Vector3(-0.45, 0, -0.45)), to.clone().add(new THREE.Vector3(0.45, p.item === 'bro' ? 1.2 : 0.65, 0.45))) : solidBox(o);
      const got = seen(b);
      if (got[0] < want[1] && got[1] > want[0] && got[2] < want[3] && got[3] > want[2]) out.add(p.uid);
    }
    // Whoever's on it goes with it.
    for (const [who, t] of away) if (t.on && out.has(t.on)) out.add(who);
    return out;
  }

  /** Back from a close-up: everything's where it was, and so are you. */
  function stepBack() {
    clearView();
    const bro = away.get('bro')?.to;
    if (bro && on && spotOf(on)?.opts.out && !clear(bro.x, bro.z, 0.4, 'bro', on)) stepOff();
    if (azBefore === null) return;
    cam.tAz = azBefore;
    cam.tEl = EL0;
    cam.tZoom = 1;
    azBefore = null;
  }

  const wide = () => camera.right - camera.left, tall = () => camera.top - camera.bottom;

  function focus(uid: string | null, raised = false) {
    const p = placedOf(uid);
    const o = p && items.get(p.uid)?.obj;
    if (!p || !o || !view) {
      stepBack();
      cam.tZoom = 1;
      cam.tEl = EL0;
      cam.tTarget.set(0, 0.7, 0).addScaledVector(screenUp(), raised ? -tall() * 0.17 : 0);
      return kick();
    }
    const it = def(p.item);
    const turned = (a: number) => nearTurn(a, cam.tAz);
    if (it.mount === 'wall') {
      // Square on and close enough to fill the screen, with whatever's in the way out of it. A hair to one side, so it
      // still looks like a thing on a wall.
      const front = [0, -Math.PI / 2, Math.PI, Math.PI / 2][p.wall ?? 0];
      azBefore ??= cam.tAz;
      cam.tAz = turned(front) + (cam.tAz < turned(front) ? -0.06 : 0.06);
      cam.tEl = 0.14;
      const box = solidBox(o), his = away.get('bro');
      // On the bell's rope, Bro's in the picture too, from his chin up.
      const ringing = his?.on === uid;
      if (ringing) for (const s of [-0.42, 0.42]) box.expandByPoint(new THREE.Vector3(his.to.x + s, 0.3, his.to.z + s));
      const size = box.getSize(new THREE.Vector3()), mid = box.getCenter(new THREE.Vector3());
      const w = (p.wall ?? 0) % 2 ? size.z : size.x;
      cam.tZoom = clamp(Math.min(wide() / (w * (w < 1 && !ringing ? 1.35 : 1.14)), (tall() * (ringing ? 0.66 : 0.56)) / (size.y * 1.1)), 1.7, 14);
      cam.tTarget.copy(mid).addScaledVector(screenUp(), -(tall() / cam.tZoom) * 0.08);
      clearView(inTheWay(box, p.uid));
      return kick();
    }
    stepBack();
    const mid = home(p.uid);
    if (uid === 'bro') {
      // For his wardrobe he goes back to his own tile, where nothing's in the way.
      away.delete('bro');
      dismount();
      place(o, p, view.size);
      mid.y = 0.6;
      cam.tZoom = 2.3;
      cam.tEl = 0.5;
    } else {
      // From its front, a little to one side: whichever side is nearer to where you're looking from.
      const front = (p.rot * Math.PI) / 2;
      const [a, b] = [turned(front - 0.62), turned(front + 0.62)];
      cam.tAz = Math.abs(a - cam.tAz) < Math.abs(b - cam.tAz) ? a : b;
      mid.y = 0.7;
      cam.tZoom = clamp(wide() / 3.6, 1.7, 3);
      cam.tEl = 0.62;
    }
    // Aim below it, so it sits in the top half of the screen, clear of the card or the wardrobe.
    cam.tTarget.copy(mid).addScaledVector(screenUp(), -(tall() / cam.tZoom) * 0.2);
    kick();
  }

  function look(uid: string) {
    const o = items.get(uid)?.obj;
    if (!o || !view) return;
    stepBack();
    const his = near === uid && away.get('bro')?.to;
    const to = his ? o.position.clone().lerp(his, 0.6) : away.get(uid)?.to ?? o.position;
    cam.tZoom = Math.max(cam.tZoom, clamp(Math.min(wide() / 3.9, tall() / 6), 1.5, 4.2));
    cam.tTarget.set(to.x, 0.8 + to.y, to.z).addScaledVector(screenUp(), -(tall() / cam.tZoom) * 0.1);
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
    const hidden = asSeen ? [] : [...sunk].flatMap((uid) => items.get(uid)?.obj ?? []);
    for (const o of hidden) o.visible = true;
    if (!asSeen) {
      cam.az = azBefore ?? cam.az;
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
    for (const o of hidden) o.visible = false;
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
    hop() {
      touchedAt = broAt = performance.now();
      hop();
    },
    focus,
    look,
    wander(x, z) {
      broAt = performance.now();
      wander(x, z);
    },
    use(uid) {
      touchedAt = broAt = performance.now();
      use(uid);
    },
    shoot,
    dance,
    snapshot,
    thumbnail,
    itemThumb,
    broThumb,
    trophyThumb,
    dispose() {
      cancelAnimationFrame(raf);
      clearTimeout(blinkTimer);
      clearTimeout(clockTimer);
      clearTimeout(lifeTimer);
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
/** The same angle as `a`, by whole turns, but nearest to `from`. */
const nearTurn = (a: number, from: number) => a + Math.round((from - a) / (Math.PI * 2)) * Math.PI * 2;
