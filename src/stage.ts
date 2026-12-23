import { animate, type JSAnimation } from 'animejs';
import {
  Color, DirectionalLight, Group, HemisphereLight, InstancedBufferAttribute, InstancedMesh, Matrix4, Mesh,
  MeshStandardMaterial, PCFShadowMap, PerspectiveCamera, Plane, PlaneGeometry, PMREMGenerator, Raycaster,
  Scene, ShadowMaterial, Vector2, Vector3, WebGLRenderer,
} from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { formations, TILE_COUNT, type Formation, type FormationName } from './formations';
import { inkIndex, inks, palette } from './pixels';

export interface Region {
  x: number;
  y: number;
  w: number;
  h: number;
}

const DISTANCE = 100;
const MORPH_MS = 1500;
const TRAVEL = 0.52;
const STILL_AT = 6.2;
const SETTLE = 1.5;

const inkRgb = new Float32Array(inks.length * 3);
inks.forEach((name, i) => new Color(palette[name]).toArray(inkRgb, i * 3));

const hash = (i: number) => {
  const v = Math.sin(i * 127.1) * 43758.5453;
  return v - Math.floor(v);
};
const easeInOut = (p: number) => (p < 0.5 ? 4 * p * p * p : 1 - (-2 * p + 2) ** 3 / 2);

export class Stage {
  private readonly renderer: WebGLRenderer;
  private readonly scene = new Scene();
  private readonly camera = new PerspectiveCamera(26, 1, 1, 400);
  private readonly rig = new Group();
  private readonly wall: Mesh<PlaneGeometry, ShadowMaterial>;
  private readonly sun = new DirectionalLight('#fff4e0', 3.1);
  private readonly tiles: InstancedMesh<RoundedBoxGeometry, MeshStandardMaterial>;
  private readonly matrices: Float32Array;
  private readonly colors: Float32Array;
  private readonly from = new Float32Array(TILE_COUNT * 6);
  private readonly to = new Float32Array(TILE_COUNT * 6);
  private readonly now = new Float32Array(TILE_COUNT * 6);
  private readonly delay = new Float32Array(TILE_COUNT);
  private readonly lift = new Float32Array(TILE_COUNT);
  private readonly liftGoal = new Float32Array(TILE_COUNT);
  private readonly press = new Float32Array(TILE_COUNT);
  private readonly ink = new Int8Array(TILE_COUNT);
  private readonly tag = new Int16Array(TILE_COUNT).fill(-1);
  private readonly morph = { t: 1 };
  private readonly frame = { x: 0, y: 0, scale: 1, rx: 0, ry: 0 };
  private readonly pointer = new Vector2(9, 9);
  private readonly sway = new Vector2();
  private readonly swayGoal = new Vector2();
  private readonly raycaster = new Raycaster();
  private readonly local = new Vector3(999, 999, 0);
  private origin: [number, number] = [0, -46];
  private morphing?: JSAnimation;
  private framing?: JSAnimation;
  private region: Region = { x: 0.7, y: 0.5, w: 0.4, h: 0.7 };
  private width = 1;
  private height = 1;
  private clock = 0;
  private shownAt = 0;
  private restAt = 0;
  private last = 0;
  private running = false;
  name?: FormationName;

  constructor(private readonly host: HTMLElement, private readonly still: boolean) {
    this.renderer = new WebGLRenderer({ antialias: true, alpha: true });
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = PCFShadowMap;
    host.append(this.renderer.domElement);

    const room = new PMREMGenerator(this.renderer);
    const studio = new RoomEnvironment();
    this.scene.environment = room.fromScene(studio, 0.04).texture;
    studio.dispose();
    this.scene.environmentIntensity = 0.42;
    room.dispose();

    const material = new MeshStandardMaterial({ roughness: 0.48, metalness: 0 });
    this.tiles = new InstancedMesh(new RoundedBoxGeometry(0.965, 0.965, 1, 1, 0.12), material, TILE_COUNT);
    this.tiles.instanceColor = new InstancedBufferAttribute(new Float32Array(TILE_COUNT * 3), 3);
    this.tiles.castShadow = true;
    this.tiles.receiveShadow = true;
    this.tiles.frustumCulled = false;
    this.matrices = this.tiles.instanceMatrix.array as Float32Array;
    this.colors = this.tiles.instanceColor.array as Float32Array;

    this.wall = new Mesh(new PlaneGeometry(400, 400), new ShadowMaterial({ color: '#0e1f47', opacity: 0.2 }));
    this.wall.receiveShadow = true;
    this.wall.position.z = -13;

    this.sun.castShadow = true;
    this.sun.shadow.mapSize.setScalar(host.clientWidth < 820 ? 1024 : 2048);
    this.sun.shadow.bias = -0.0006;
    this.sun.shadow.normalBias = 0.03;
    this.sun.shadow.radius = 5;
    this.scene.add(new HemisphereLight('#ffffff', '#b7c4dc', 0.9), this.sun, this.sun.target, this.wall, this.rig);
    this.rig.add(this.tiles);
    this.camera.position.z = DISTANCE;

    for (let i = 0; i < TILE_COUNT; i++) {
      const o = i * 6;
      this.now[o] = (hash(i) - 0.5) * 90;
      this.now[o + 1] = -46 - hash(i + 9000) * 14;
      this.now[o + 2] = (hash(i + 5000) - 0.5) * 30;
      this.now[o + 3] = this.now[o + 4] = this.now[o + 5] = 0.001;
      this.ink[i] = inkIndex.ink;
    }
    this.resize();
  }

  resize() {
    this.width = this.host.clientWidth || 1;
    this.height = this.host.clientHeight || 1;
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, this.width < 820 ? 1.75 : 2));
    this.renderer.setSize(this.width, this.height);
    this.camera.aspect = this.width / this.height;
    this.camera.updateProjectionMatrix();
    if (!this.name) return;
    this.place(0);
    if (!this.running) this.render(this.clock);
  }

  start() {
    if (this.still || this.running) return;
    this.running = true;
    this.last = performance.now();
    this.renderer.setAnimationLoop((now) => {
      const step = Math.min(0.05, (now - this.last) / 1000);
      this.last = now;
      if (this.name && !this.resting) this.render(this.clock + step, step);
    });
  }

  stop() {
    this.running = false;
    this.renderer.setAnimationLoop(null);
  }

  get seconds() {
    return this.clock - this.shownAt;
  }

  private get resting() {
    const { live, onTouch } = formations[this.name!] as Formation;
    return (!live || onTouch) && this.clock > this.restAt;
  }

  private wake(ms = 0) {
    this.restAt = Math.max(this.restAt, this.clock + ms / 1000 + SETTLE);
  }

  show(name: FormationName, region: Region) {
    const changed = name !== this.name;
    const moved = JSON.stringify(region) !== JSON.stringify(this.region);
    this.region = region;
    if (!changed) {
      if (moved) this.place(900);
      return;
    }
    this.name = name;
    this.shownAt = this.clock;
    const formation: Formation = formations[name];
    formation.reset?.();
    this.aim(formation);
    this.morphing?.cancel();
    if (this.still) {
      this.morph.t = 1;
      this.clock = this.shownAt + (formation.stillAt ?? STILL_AT);
      this.place(0);
      this.render(this.clock, 10);
      return;
    }
    this.morph.t = 0;
    this.wake(MORPH_MS);
    this.morphing = animate(this.morph, { t: 1, duration: MORPH_MS, ease: 'linear' });
    this.place(MORPH_MS * 0.85);
  }

  reshape() {
    if (!this.name) return;
    this.aim(formations[this.name], false);
    this.repaint();
  }

  repaint() {
    if (!this.name) return;
    this.wake();
    if (this.still) this.render(this.clock, 10);
  }

  point(clientX: number, clientY: number) {
    const box = this.host.getBoundingClientRect();
    this.pointer.set(((clientX - box.left) / box.width) * 2 - 1, 1 - ((clientY - box.top) / box.height) * 2);
    if (!this.still) this.swayGoal.copy(this.pointer).clampScalar(-1, 1);
    this.wake();
  }

  leave() {
    this.pointer.set(9, 9);
    this.swayGoal.set(0, 0);
    this.wake();
  }

  pick() {
    if (Math.abs(this.pointer.x) > 1 || Math.abs(this.pointer.y) > 1) return -1;
    this.raycaster.setFromCamera(this.pointer, this.camera);
    this.tiles.computeBoundingSphere();
    const hit = this.raycaster.intersectObject(this.tiles)[0];
    return hit?.instanceId === undefined ? -1 : this.tag[hit.instanceId];
  }

  private aim(formation: Formation, restart = true) {
    const { cells } = formation;
    if (restart) this.from.set(this.now);
    const over = Math.abs(this.local.x) < 40 && Math.abs(this.local.y) < 40;
    const [ox, oy] = over ? [this.local.x, this.local.y] : this.origin;
    this.origin = formation.button ?? [0, 0];
    for (let i = 0; i < TILE_COUNT; i++) {
      const spare = i >= cells.length;
      const c = cells[i % cells.length];
      const o = i * 6;
      this.to[o] = c.x;
      this.to[o + 1] = c.y;
      this.to[o + 2] = c.z + c.d / 2;
      this.to[o + 3] = spare ? 0.001 : c.w;
      this.to[o + 4] = spare ? 0.001 : c.h;
      this.to[o + 5] = spare ? 0.001 : c.d;
      this.ink[i] = inkIndex[c.ink];
      this.tag[i] = spare ? -1 : c.tag ?? -1;
      this.liftGoal[i] = 0;
      if (restart) {
        const away = Math.min(1, Math.hypot(this.now[o] - ox, this.now[o + 1] - oy) / 58);
        this.delay[i] = (away * 0.85 + hash(i) * 0.15) * (1 - TRAVEL);
      }
    }
  }

  private place(duration: number) {
    const { size, tilt } = formations[this.name!];
    const viewH = 2 * DISTANCE * Math.tan((this.camera.fov * Math.PI) / 360);
    const viewW = viewH * this.camera.aspect;
    const { x, y, w, h } = this.region;
    const goal = {
      x: (x - 0.5) * viewW,
      y: (0.5 - y) * viewH,
      scale: Math.min((w * viewW) / size[0], (h * viewH) / size[1]),
      rx: tilt[0],
      ry: x < 0.45 ? Math.abs(tilt[1]) : x > 0.55 ? -Math.abs(tilt[1]) : tilt[1],
    };
    this.framing?.cancel();
    this.wake(duration);
    if (duration === 0) Object.assign(this.frame, goal);
    else this.framing = animate(this.frame, { ...goal, duration, ease: 'inOut(3)' });
  }

  private render(seconds: number, step = 0) {
    this.clock = seconds;
    const settle = 1 - Math.exp(-step * 14);
    const drift = 1 - Math.exp(-step * 5);
    this.sway.lerp(this.swayGoal, drift);

    const { frame, rig, sun } = this;
    rig.position.set(frame.x, frame.y, 0);
    rig.scale.setScalar(frame.scale);
    rig.rotation.set(frame.rx - this.sway.y * 0.09, frame.ry + this.sway.x * 0.14, 0);
    rig.updateMatrixWorld();

    const reach = 46 * frame.scale;
    sun.position.set(frame.x - 26, frame.y + 44, 70);
    sun.target.position.set(frame.x, frame.y, 0);
    const lens = sun.shadow.camera;
    if (Math.abs(lens.right - reach) > 0.5) {
      lens.left = lens.bottom = -reach;
      lens.right = lens.top = reach;
      lens.near = 10;
      lens.far = 180;
      lens.updateProjectionMatrix();
    }

    const formation: Formation = formations[this.name!];
    this.tiles.count = this.morph.t < 1 ? TILE_COUNT : formation.cells.length;
    formation.live?.(this.seconds, (i, ink, lift) => {
      this.ink[i] = ink;
      this.liftGoal[i] = lift;
    });

    this.findPointer();
    this.write(settle);
    this.renderer.render(this.scene, this.camera);
  }

  private readonly plane = new Plane();
  private readonly normal = new Vector3();
  private readonly inverse = new Matrix4();

  private findPointer() {
    if (this.still || Math.abs(this.pointer.x) > 1 || Math.abs(this.pointer.y) > 1) {
      this.local.set(999, 999, 0);
      return;
    }
    this.raycaster.setFromCamera(this.pointer, this.camera);
    this.normal.set(0, 0, 1).applyQuaternion(this.rig.quaternion);
    this.plane.setFromNormalAndCoplanarPoint(this.normal, this.rig.position);
    if (!this.raycaster.ray.intersectPlane(this.plane, this.local)) return;
    this.local.applyMatrix4(this.inverse.copy(this.rig.matrixWorld).invert());
  }

  private write(settle: number) {
    const { from, to, now, matrices: m, colors, lift, liftGoal, press, delay, local } = this;
    const t = this.morph.t;
    for (let i = 0; i < TILE_COUNT; i++) {
      const o = i * 6;
      const raw = (t - delay[i]) / TRAVEL;
      const p = raw <= 0 ? 0 : raw >= 1 ? 1 : easeInOut(raw);
      const flying = p > 0 && p < 1;
      for (let k = 0; k < 6; k++) now[o + k] = from[o + k] + (to[o + k] - from[o + k]) * p;

      const arrived = p > 0.5;
      lift[i] += ((arrived ? liftGoal[i] : 0) - lift[i]) * settle;
      const dx = now[o] - local.x;
      const dy = now[o + 1] - local.y;
      const near = Math.max(0, 1 - (dx * dx + dy * dy) / 14);
      press[i] += (near * -0.9 - press[i]) * settle;

      const arc = flying ? Math.sin(p * Math.PI) : 0;
      const turn = flying ? p * Math.PI : 0;
      const cos = Math.cos(turn);
      const sin = Math.sin(turn);
      const e = i * 16;
      const sy = now[o + 4];
      const sz = now[o + 5];
      m[e] = now[o + 3];
      m[e + 1] = m[e + 2] = m[e + 3] = 0;
      m[e + 4] = 0;
      m[e + 5] = cos * sy;
      m[e + 6] = sin * sy;
      m[e + 7] = 0;
      m[e + 8] = 0;
      m[e + 9] = -sin * sz;
      m[e + 10] = cos * sz;
      m[e + 11] = 0;
      m[e + 12] = now[o];
      m[e + 13] = now[o + 1];
      m[e + 14] = now[o + 2] + lift[i] + press[i] + arc * (4 + hash(i) * 11);
      m[e + 15] = 1;

      if (arrived) {
        const c = i * 3;
        const source = this.ink[i] * 3;
        colors[c] += (inkRgb[source] - colors[c]) * settle;
        colors[c + 1] += (inkRgb[source + 1] - colors[c + 1]) * settle;
        colors[c + 2] += (inkRgb[source + 2] - colors[c + 2]) * settle;
      }
    }
    this.tiles.instanceMatrix.needsUpdate = true;
    this.tiles.instanceColor!.needsUpdate = true;
  }
}
