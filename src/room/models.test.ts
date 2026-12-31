// Checks on the 3D models themselves: that every part of everything in Bro's gym is held up by something.
// It started with two plates behind the squat rack that leaned on nothing. Those touched the floor, so this wouldn't
// have caught them, but looking for more like them found floating parts on 17 other things.
import { beforeAll, describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { ITEMS, STATIONS, type StationId, type StationLook } from './room';
import type { ItemCtx } from './models';

// The models draw labels and pictures on canvases, which Node doesn't have. A canvas that does nothing will do:
// only shapes are checked here.
const noop: unknown = new Proxy(function () {}, { get: (_, k) => (k === 'width' ? 10 : k === Symbol.toPrimitive ? () => 0 : noop), apply: () => noop, set: () => true });
beforeAll(() => {
  Object.assign(globalThis, {
    document: { createElement: () => ({ getContext: () => noop, width: 0, height: 0 }) },
    Path2D: class {},
  });
});

const NEAR = 0.012; // how close two parts must be to count as touching: about a finger's width at this scale
const STEP = 0.05;

interface Part { name: string; tris: THREE.Triangle[]; box: THREE.Box3; points: THREE.Vector3[] }

/** A mesh as triangles and a cloud of points over its surface, in the model's space. */
function partOf(m: THREE.Mesh): Part {
  const geo = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry;
  const p = geo.attributes.position;
  const tris: THREE.Triangle[] = [], points: THREE.Vector3[] = [];
  for (let i = 0; i < p.count; i += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => new THREE.Vector3().fromBufferAttribute(p, i + k).applyMatrix4(m.matrixWorld));
    tris.push(new THREE.Triangle(a, b, c));
    const n = Math.max(1, Math.min(40, Math.ceil(Math.max(a.distanceTo(b), b.distanceTo(c), c.distanceTo(a)) / STEP)));
    for (let u = 0; u <= n; u++) for (let v = 0; u + v <= n; v++) {
      points.push(a.clone().multiplyScalar(1 - (u + v) / n).addScaledVector(b, u / n).addScaledVector(c, v / n));
    }
  }
  const box = new THREE.Box3().setFromPoints(points);
  const at = box.getCenter(new THREE.Vector3()), size = box.getSize(new THREE.Vector3());
  const f = (v: THREE.Vector3) => v.toArray().map((x) => x.toFixed(2)).join(', ');
  const color = (m.material as THREE.MeshStandardMaterial).color?.getHexString();
  return { name: `${m.geometry.type} #${color} at (${f(at)}), size (${f(size)})`, tris, box, points };
}

const near = new THREE.Vector3();
const reaches = (a: Part, b: Part) => {
  const zone = b.box.clone().expandByScalar(NEAR);
  return a.points.some((p) => zone.containsPoint(p) && b.tris.some((t) => t.closestPointToPoint(p, near).distanceToSquared(p) < NEAR * NEAR));
};
/** Whether a part starts inside another: a plate round the bar, a hub in its wheel. Counts the walls a line
 *  leaving the point goes through; an odd number means it began inside. */
const line = new THREE.Ray(new THREE.Vector3(), new THREE.Vector3(0.531, 0.713, 0.457).normalize());
const within = (a: Part, b: Part) =>
  a.points.some((p, i) => {
    if (i % 7 || !b.box.containsPoint(p)) return false;
    line.origin.copy(p);
    return b.tris.filter((t) => line.intersectTriangle(t.a, t.b, t.c, false, near)).length % 2 === 1;
  });
const touch = (a: Part, b: Part) => a.box.clone().expandByScalar(NEAR).intersectsBox(b.box) && (reaches(a, b) || reaches(b, a) || within(a, b) || within(b, a));

/** The parts nothing holds up: not standing on the floor (or hanging on the wall), nor joined to a part that is. */
function floating(g: THREE.Object3D, wall: boolean, paint = false): string[] {
  g.updateMatrixWorld(true);
  const parts: Part[] = [];
  g.traverseVisible((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || m.renderOrder > 0) return; // glows and flames are light, not things
    for (let p: THREE.Object3D | null = m; p; p = p.parent) if (p.userData.flame || p.userData.loose) return;
    parts.push(partOf(m));
  });
  const held = parts.map((p) => (wall ? p.box.min.z : p.box.min.y) < (paint ? 0.04 : 0.02)); // paint lies just over any floor piece
  const queue = parts.filter((_, i) => held[i]);
  while (queue.length) {
    const p = queue.pop()!;
    parts.forEach((q, i) => {
      if (held[i] || !touch(p, q)) return;
      held[i] = true;
      queue.push(q);
    });
  }
  return parts.filter((_, i) => !held[i]).map((p) => p.name);
}

describe('the 3D models', () => {
  const stations = (l: Partial<StationLook>) => Object.fromEntries(STATIONS.map((s) => [s.id, { tier: 0, ...l }])) as Record<StationId, StationLook>;
  const ctx = (l: Partial<StationLook>): ItemCtx => ({ cabinet: [], rankColor: '#7cc6ff', rankTitle: 'Rookie', level: 1, flameTier: 2, bestStreak: 9, stations: stations(l), time: 'day', board: { title: 'Day B · Pull', lines: [['Lat pulldown', '4 × 10']], more: 0 }, month: { title: 'May', lead: 4, days: 31, done: [2, 4], today: 6 } });

  it('holds up every part of everything in the gym', async () => {
    const { buildItem } = await import('./models');
    const { doze } = await import('./extras');
    const bad: Record<string, string[]> = {};
    for (const it of ITEMS.filter((i) => i.id !== 'bro' && !['wear', 'wallpaper', 'flooring'].includes(i.mount))) {
      // A machine is checked empty, and loaded with a light and a heavy set.
      const looks = it.id.startsWith('station-') ? [{}, { side: [2.5], pins: 1, kg: 4 }, { side: [25, 25, 10, 5], pins: 20, kg: 40 }] : [{}];
      looks.forEach((l, i) => {
        const list = floating(buildItem(it.id, it.colors[0] ?? '#c3f73a', ctx(l)), it.mount === 'wall', it.mount === 'paint');
        if (list.length) bad[`${it.id}${i ? ` (load ${i})` : ''}`] = list;
      });
      if (!it.id.startsWith('pet-')) continue;
      const asleep = buildItem(it.id, it.colors[0], ctx({}));
      doze(asleep, true);
      const list = floating(asleep, false);
      if (list.length) bad[`${it.id} (asleep)`] = list;
    }
    expect(bad).toEqual({});
  }, 60_000);

  it('gives Bro something to do on every machine, and handles to match his hands', async () => {
    const { buildItem, gearFor } = await import('./models');
    const { spotIn } = await import('./actor');
    for (const it of ITEMS.filter((i) => i.section === 'Machines' || i.section === 'Extras')) {
      const g = buildItem(it.id, it.colors[0], ctx({ tier: 1, side: [10], pins: 5, kg: 10 }));
      const spot = spotIn(g);
      expect(spot || gearFor(it.id, it.colors[0]), it.id).toBeTruthy();
      expect(new Set(spot?.grips.map((x) => x.s)).size, it.id).toBe(spot?.grips.length ?? 0); // one to a hand
    }
  });
});
