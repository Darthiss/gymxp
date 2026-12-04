// The 3D room: renderer, camera, lights, touch controls and drag-to-place. Loaded with import() only when
// the room opens, so three.js never weighs on the rest of the app. It only draws when something moves
// (a turn, a drag, a hop, a blink), so an open room sitting still costs no battery.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { buildBro, buildItem, buildShell, buildSwatch, disposeTree, posterPicture, WALL_H, type BroLook, type ItemCtx } from './models';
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
  | { type: 'tap'; uid: string | null } // looking around: something (or nothing) was tapped
  | { type: 'select'; uid: string | null } // decorating: picked something up, or tapped the floor
  | { type: 'move'; placed: Placed } // decorating: dragged to a new free spot
  | { type: 'drop'; placed: Placed }; // decorating: let go, here. The room is saved now, not at every tile

export interface RoomController {
  update(v: RoomView): void;
  hop(): void;
  focus(uid: string | null): void;
  thumbnail(key: string, build: () => THREE.Object3D): string;
  itemThumb(id: string, color: string, ctx: ItemCtx): string;
  broThumb(look: BroLook): string;
  /** A poster drawn large, as a picture to look at up close. */
  posterPicture(id: string): string;
  /** One trophy from the cabinet, as a picture; no rarity draws the faint one still to come. */
  trophyThumb(shape: TrophyShape, rarity: Rarity | null): string;
  dispose(): void;
}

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
    return Math.abs(cam.tAz - cam.az) > 1e-4 || Math.abs(cam.tEl - cam.el) > 1e-4 || Math.abs(cam.tZoom - cam.zoom) > 1e-4 || cam.target.distanceTo(cam.tTarget) > 1e-4;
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
    if (p.item === 'window') return `${c}|${v.ctx.time}`;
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
    }
  }

  function update(v: RoomView) {
    const prev = view;
    view = v;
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
    }
    updateOutline();
    updateWalls();
    faceBro();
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
    const [w, d] = wall ? [it.w, 1.0] : footprint(it, p.rot);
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
      if (!ray.ray.intersectBox(box.setFromObject(obj), hit)) continue;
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
    if (uid && uid !== 'bro') poke(uid);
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
      blink();
    }, 2600 + Math.random() * 3200);
  };
  blink();

  function hop() {
    const b = broParts();
    if (!b) return;
    animate(1100, (t) => {
      const j = t < 0.45 ? Math.sin((t / 0.45) * Math.PI) : 0;
      const land = t >= 0.45 && t < 0.65 ? Math.sin(((t - 0.45) / 0.2) * Math.PI) : 0;
      const k = b.bob.userData.base ?? (b.bob.userData.base = b.bob.scale.x);
      b.bob.position.y = j * 0.32;
      b.bob.scale.set(k * (1 + land * 0.1), k * (1 - land * 0.14 + j * 0.05), k * (1 + land * 0.1));
      b.armR.rotation.z = t < 1 ? 2.5 + Math.sin(t * Math.PI * 6) * 0.35 : b.armR.userData.rest ?? 0.62;
    });
  }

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

  function focus(uid: string | null) {
    const p = uid ? view?.placed.find((x) => x.uid === uid) : null;
    if (p && view) {
      const it = def(p.item);
      const [w, d] = footprint(it, p.rot);
      const h = view.size / 2;
      cam.tZoom = 2.3;
      cam.tEl = 0.5;
      // Aim below Bro, so he sits in the top half of the screen, clear of the wardrobe panel.
      const up = new THREE.Vector3(-Math.sin(cam.tEl) * Math.sin(cam.tAz), Math.cos(cam.tEl), -Math.sin(cam.tEl) * Math.cos(cam.tAz));
      const drop = ((camera.top - camera.bottom) / cam.tZoom) * 0.2;
      cam.tTarget.set(p.x + w / 2 - h, 0.6, p.z + d / 2 - h).addScaledVector(up, -drop);
    } else {
      cam.tTarget.set(0, 0.7, 0);
      cam.tZoom = 1;
      cam.tEl = EL0;
    }
    kick();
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
    const extra = id === 'trophy-shelf' ? JSON.stringify(ctx.cabinet) : id === 'banner' ? ctx.level : id === 'torch' ? `${ctx.flameTier}|${ctx.bestStreak}` : id.startsWith('station-') ? JSON.stringify(ctx.stations[id.slice(8) as keyof ItemCtx['stations']] ?? '') : '';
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
    thumbnail,
    itemThumb,
    broThumb,
    trophyThumb,
    posterPicture: (id) => posterPicture(id),
    dispose() {
      cancelAnimationFrame(raf);
      clearTimeout(blinkTimer);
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
