import * as THREE from 'three/webgpu';
import { bumpMap, float, mix, smoothstep, texture, uv, vec2, vec3 } from 'three/tsl';
import type { GLTF } from 'three/addons/loaders/GLTFLoader.js';

type V = [number, number, number];
/** 왼쪽 팔다리의 방향(x 바깥, y 위, z 앞). R 이 있으면 오른쪽만 다르게. 오른쪽은 x 를 뒤집어 쓴다. */
interface Half { u: V; f: V; h: V; t: V; c: V; o: V }
interface Pose extends Half { bend: number; neck: number; R?: Partial<Half> }
const straight = { t: [-.03, -1, 0] as V, c: [-.085, -1, -.02] as V, o: [.05, -.95, .3] as V };
const P = {
  stand: { bend: 0, neck: 0, u: [.16, -1, 0], f: [.06, -1, .16], h: [0, -1, .12], ...straight, t: [.02, -1, 0], c: [-.02, -1, -.02], o: [.12, -.32, .95] },
  crouch: { bend: 24, neck: -14, u: [.3, -.62, -.72], f: [.14, -.8, -.55], h: [0, -.8, -.6], t: [.1, -.84, .56], c: [.02, -.86, -.5], o: [.1, -.3, .95] },
  leap: { bend: -6, neck: -12, u: [.2, 1, .12], f: [-.05, 1, .12], h: [0, 1, .1], ...straight },
  float: { bend: 6, neck: -4, u: [.8, .45, .42], f: [.5, .6, .6], h: [.3, .6, .7], ...straight, t: [.04, -1, .1] },
  tuck: { bend: 50, neck: 26, u: [.14, -.5, .82], f: [-.12, -.72, .62], h: [-.4, -.75, .4], t: [.1, .66, .74], c: [0, -.86, -.5], o: [0, -.88, .45] },
  pike: { bend: 58, neck: 16, u: [.08, -.05, 1], f: [-.06, .02, 1], h: [-.05, .1, 1], t: [.02, -.05, 1], c: [0, -.02, 1], o: [0, .25, .97] },
  layout: { bend: -10, neck: -14, u: [.62, -.72, .1], f: [.5, -.82, .2], h: [.4, -.8, .3], ...straight, t: [.02, -1, -.14] },
  twist: { bend: 0, neck: 4, u: [.1, .72, .62], f: [-.72, .62, .15], h: [-.8, .4, 0], ...straight, R: { u: [.12, -.62, .72], f: [-.86, -.1, .42], h: [-.95, 0, .2] } },
  twistL: { bend: 0, neck: 4, u: [.12, -.62, .72], f: [-.86, -.1, .42], h: [-.95, 0, .2], ...straight, R: { u: [.1, .72, .62], f: [-.72, .62, .15], h: [-.8, .4, 0] } },
  stop: { bend: -4, neck: -8, u: [1, .12, .05], f: [1, .16, .1], h: [1, .1, .1], ...straight },
  head: { bend: 0, neck: 4, u: [.1, 1, .02], f: [-.62, 1, .04], h: [-.25, 1, 0], ...straight, o: [.02, -1, .1] },
  feet: { bend: 0, neck: -2, u: [.13, -1, .04], f: [.0, -1, .1], h: [-.05, -1, .06], ...straight, o: [.02, -1, .16] },
  flop: { bend: 14, neck: -20, u: [.9, .3, .5], f: [.7, .5, .6], h: [.5, .6, .6], t: [.25, -.9, .35], c: [.1, -.8, -.5], o: [0, -.8, .4] },
} satisfies Record<string, Pose>;
export type PoseId = keyof typeof P;
const flat = (p: Pose): number[] => { const s = (h: Half, k: number) => [h.u, h.f, h.h, h.t, h.c, h.o].flatMap(v => [v[0] * k, v[1], v[2]]); return [p.bend, p.neck, ...s(p, 1), ...s({ ...p, ...p.R }, -1)]; };
const FLAT = Object.fromEntries(Object.entries(P).map(([k, v]) => [k, flat(v)])) as Record<PoseId, number[]>;
const Q = () => new THREE.Quaternion(), X = new THREE.Vector3(1, 0, 0), ZA = new THREE.Vector3(0, 0, 1);

export class Diver {
  root = new THREE.Group(); private flip = new THREE.Group(); private spin = new THREE.Group(); private model: THREE.Object3D;
  private bones: Record<string, THREE.Bone> = {}; private rest: Record<string, THREE.Quaternion> = {}; private restDir: Record<string, THREE.Vector3> = {}; private R: Record<string, THREE.Quaternion> = {};
  private x = [...FLAT.stand]; private v = this.x.map(() => 0); com = new THREE.Vector3(0, .95, 0);
  constructor(g: GLTF, suit: THREE.Texture) {
    this.model = g.scene; this.root.add(this.flip); this.flip.add(this.spin); this.spin.add(this.model); this.model.updateMatrixWorld(true);
    this.model.traverse(o => {
      if ((o as THREE.Bone).isBone) { this.bones[o.name] = o as THREE.Bone; this.rest[o.name] = o.getWorldQuaternion(Q()); }
      const m = o as THREE.SkinnedMesh; if (!m.isMesh) return; m.frustumCulled = false; m.castShadow = m.receiveShadow = true; const old = m.material as THREE.MeshStandardMaterial;
      m.material = /body/.test(old.name) ? skin(old.map!, suit) : detail(old);
      if (/lash|brow/.test(old.name)) m.castShadow = false;
    });
    const at = (n: string) => this.bones[n].getWorldPosition(new THREE.Vector3());
    for (const s of ['l', 'r']) for (const [a, b] of [['upperarm', 'lowerarm'], ['lowerarm', 'hand'], ['hand', 'middle_01'], ['thigh', 'calf'], ['calf', 'foot'], ['foot', 'ball']]) this.restDir[`${a}_${s}`] = at(`${b}_${s}`).sub(at(`${a}_${s}`)).normalize();
  }
  private set(n: string, r: THREE.Quaternion) { // r 은 처음 자세에서 몸 기준으로 돈 양
    const b = this.bones[n]; this.R[n] = r; let p = b.parent!; while (!(p.name in this.R) && (p as THREE.Bone).isBone) p = p.parent!;
    const pr = this.R[p.name] ?? Q(), pw = pr.clone().multiply(b.parent!.name in this.rest ? this.rest[b.parent!.name] : this.rest0);
    b.quaternion.copy(pw.invert().multiply(r).multiply(this.rest[n]));
  }
  private rest0 = Q();
  /** 관절이 용수철처럼 따라가 조금 늦고 조금 넘친다 */
  pose(id: PoseId, dt: number, speed = 20, to: PoseId = id, k01 = 0) {
    const g = k01 ? FLAT[id].map((a, i) => a + (FLAT[to][i] - a) * k01) : FLAT[id], n = Math.max(1, Math.ceil(dt / .008)), h = dt / n;
    for (let k = 0; k < n; k++) for (let i = 0; i < g.length; i++) { this.v[i] += (speed * speed * (g[i] - this.x[i]) - 1.5 * speed * this.v[i]) * h; this.x[i] += this.v[i] * h; }
    this.apply();
  }
  snap(id: PoseId) { this.x = [...FLAT[id]]; this.v.fill(0); this.apply(); }
  private apply() {
    const x = this.x, rad = Math.PI / 180, d = (i: number) => new THREE.Vector3(x[i], x[i + 1], x[i + 2]).normalize(); this.R = {};
    const lean = (a: number) => Q().setFromAxisAngle(X, a * rad); this.set('pelvis', lean(-x[0] * .1));
    this.set('spine_01', lean(x[0] * .3)); this.set('spine_02', lean(x[0] * .62)); this.set('spine_03', lean(x[0])); this.set('neck_01', lean(x[0] + x[1] * .5)); this.set('head', lean(x[0] + x[1]));
    const chest = this.R.spine_03, chain = (names: string[], base: THREE.Quaternion, at: number) => { let r = Q(); names.forEach((n, i) => { r = Q().setFromUnitVectors(this.restDir[n].clone().applyQuaternion(r), d(at + i * 3)).multiply(r); this.set(n, base.clone().multiply(r)); }); };
    (['l', 'r'] as const).forEach((s, k) => { const o = 2 + k * 18, up = Math.max(0, d(o).y + .2) * 24 * rad * (k ? -1 : 1); this.set(`clavicle_${s}`, chest.clone().multiply(Q().setFromAxisAngle(ZA, up))); chain([`upperarm_${s}`, `lowerarm_${s}`, `hand_${s}`], chest, o); chain([`thigh_${s}`, `calf_${s}`, `foot_${s}`], this.R.pelvis, o + 9); });
  }
  /** 몸 가운데를 pos 에 두고 flips 바퀴, twists 바퀴, tilt 라디안만큼 돌린다 */
  place(pos: THREE.Vector3, flips: number, twists: number, tilt: number, wobble = 0, feet = false) {
    this.root.position.set(0, 0, 0); this.flip.rotation.set(0, 0, 0); this.spin.rotation.set(0, 0, 0); this.model.position.set(0, 0, 0); this.root.updateMatrixWorld(true);
    const c = new THREE.Vector3(), t = new THREE.Vector3(); let low = 9; const M: [string, number][] = [['head', .09], ['spine_03', .3], ['pelvis', .22], ['thigh_l', .06], ['thigh_r', .06], ['calf_l', .085], ['calf_r', .085], ['foot_l', .03], ['foot_r', .03], ['lowerarm_l', .02], ['lowerarm_r', .02]];
    for (const [n, w] of M) c.addScaledVector(this.bones[n].getWorldPosition(t), w); if (feet) for (const n of ['ball_l', 'ball_r', 'foot_l', 'foot_r']) low = Math.min(low, this.bones[n].getWorldPosition(t).y - (n[0] === 'b' ? .012 : .07));
    this.com.copy(c); this.model.position.copy(c).negate(); this.root.position.copy(pos); if (feet) this.root.position.y = pos.y + c.y - low;
    this.flip.rotation.z = -(flips * 2 * Math.PI + tilt); this.spin.rotation.set(Math.sin(twists * Math.PI * 2) * wobble, Math.PI / 2 - twists * 2 * Math.PI, 0, 'XYZ'); this.root.updateMatrixWorld(true);
  }
  bone(n: string, out = new THREE.Vector3()) { return this.bones[n].getWorldPosition(out); }
}

/** r: 살갗에 맺힌 물방울의 높이, g: 고운 결 */
const wetTex = (() => { const n = 256, d = new Uint8Array(n * n * 4); let s = 3; const r = () => (s = s * 16807 % 2147483647) / 2147483647; for (let i = 0; i < n * n; i++) { d[i * 4 + 1] = 70 + r() * 115; d[i * 4 + 3] = 255; }
  for (let k = 0; k < 230; k++) { const x = r() * n, y = r() * n, R = 1.6 + 5 * r() ** 3, q = Math.ceil(R); for (let j = -q; j <= q; j++) for (let i = -q; i <= q; i++) { const h = 1 - (i * i + j * j * .8) / (R * R); if (h > 0) { const o = (((y + j | 0) + n) % n * n + ((x + i | 0) + n) % n) * 4; d[o] = Math.max(d[o], 255 * Math.sqrt(h) * Math.min(1, R / 4)); } } }
  const t = new THREE.DataTexture(d, n, n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t; })();
function skin(map: THREE.Texture, suit: THREE.Texture) {
  const m = new THREE.MeshSSSNodeMaterial(); map.anisotropy = 8; const s = smoothstep(.35, .65, texture(suit, uv()).r), g = texture(wetTex, uv().mul(11)), pore = texture(wetTex, uv().mul(37)).g.sub(.5), drops = g.r, weave = texture(wetTex, uv().mul(vec2(70, 40))).g.sub(.5);
  const c = texture(map, uv()).rgb; m.colorNode = mix(c.mul(vec3(.9, .87, .86)).mul(.86), c, s); m.metalnessNode = float(0);
  m.roughnessNode = mix(float(.54).sub(drops.mul(.36)).add(pore.mul(.1)), float(.62), s);
  m.normalNode = bumpMap(mix(pore.mul(.0006).add(drops.mul(.0022)), weave.mul(.0002), s), float(1)); m.specularIntensity = .9;
  m.clearcoatNode = mix(drops.mul(.75).add(.12), float(.04), s); m.clearcoatRoughnessNode = float(.2);
  m.thicknessColorNode = vec3(.55, .13, .07).mul(s.oneMinus()); m.thicknessDistortionNode = float(.45); m.thicknessAmbientNode = float(.015); m.thicknessAttenuationNode = float(.7); m.thicknessPowerNode = float(5); m.thicknessScaleNode = float(.6);
  return m;
}
function detail(old: THREE.MeshStandardMaterial) {
  const m = new THREE.MeshPhysicalNodeMaterial(), eye = /poly/.test(old.name), hair = !eye && !/lash|brow/.test(old.name); m.map = old.map;
  if (eye) m.alphaTest = .5; else { m.alphaTest = hair ? .35 : .3; m.side = THREE.DoubleSide; if (old.map) old.map.anisotropy = 8; }
  if (hair) { m.color.set(.35, .32, .32); m.roughness = .34; m.clearcoat = .5; m.clearcoatRoughness = .25; } else if (eye) { m.roughness = .08; m.clearcoat = 1; } else m.roughness = .6;
  return m;
}
