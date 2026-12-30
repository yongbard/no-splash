import * as THREE from 'three/webgpu';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'; import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'; import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import { bloom } from 'three/addons/tsl/display/BloomNode.js'; import { fxaa } from 'three/addons/tsl/display/FXAANode.js';
import { Fn, cameraPosition, clamp, exp, float, floor, fog, fract, hash, lights, mix, mx_noise_float, normalLocal, normalMap, normalWorld, pass, perspectiveDepthToViewZ, positionLocal, positionWorld, renderOutput, screenUV, smoothstep, step, texture, time, uniform, uv, vec2, vec3, vec4 } from 'three/tsl';
import { Diver } from './diver.ts'; import { caustic, EXT, TINT, uT, Water } from './water.ts'; import { Splash } from './splash.ts';

export interface Quality { drops: number; mirror: number; dpr: number; shadow: number; fancy: boolean }
export const QUALITY: Record<'high' | 'mid' | 'low', Quality> = { high: { drops: 100000, mirror: .5, dpr: 2, shadow: 2048, fancy: true }, mid: { drops: 30000, mirror: .33, dpr: 1.25, shadow: 1024, fancy: true }, low: { drops: 5000, mirror: .2, dpr: 1.5, shadow: 1024, fancy: false } };

export class Stage {
  scene = new THREE.Scene(); cam = new THREE.PerspectiveCamera(34, 1, .08, 700); water!: Water; splash!: Splash; divers: Record<string, Diver> = {}; diver!: Diver; board = document.createElement('canvas'); private boardTex!: THREE.CanvasTexture; private pipe!: THREE.RenderPipeline;
  private key = new THREE.DirectionalLight(0xffe2ba, 3.1); private back = new THREE.DirectionalLight(0xfff0dc, 3.4); private glow = new THREE.HemisphereLight(0x33506a, 0x2fd6dd, 1); private uFall = uniform(0); private uFocus = uniform(7); private uWet = uniform(0); private blob!: THREE.Mesh; private uBlob = uniform(0); private scale = 1;
  constructor(public r: THREE.WebGPURenderer, public q: Quality) {}
  async load(progress: (f: number) => void) {
    const mgr = new THREE.LoadingManager(); mgr.onProgress = (_u, a, b) => progress(a / Math.max(b, 16));
    const T = new THREE.TextureLoader(mgr), G = new GLTFLoader(mgr).setMeshoptDecoder(MeshoptDecoder), tx = async (f: string, srgb = false, rep = true) => { const t = await T.loadAsync('tex/' + f); t.flipY = false; if (srgb) t.colorSpace = THREE.SRGBColorSpace; if (rep) t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t; };
    const [pool, dm, df, sm, sf, lm, cd, cn, cr, ad, an, ar, sky] = await Promise.all([G.loadAsync('pool.glb'), G.loadAsync('diver_m.glb'), G.loadAsync('diver_f.glb'), tx('suit_m.webp', false, false), tx('suit_f.webp', false, false), tx('lm.webp', false, false), tx('conc_dif.webp', true), tx('conc_nor.webp'), tx('conc_rou.webp'), tx('anti_dif.webp', true), tx('anti_nor.webp'), tx('anti_rou.webp'), new HDRLoader(mgr).loadAsync('tex/sky.hdr')]);
    const { scene } = this; sky.mapping = THREE.EquirectangularReflectionMapping; scene.environment = sky; scene.environmentIntensity = .3; lm.channel = 1; lm.generateMipmaps = false; lm.minFilter = THREE.LinearFilter;
    // 하늘과 도시
    { const m = new THREE.MeshBasicNodeMaterial({ side: THREE.BackSide, depthWrite: false }), v = positionLocal.normalize(), h = v.y.max(0), cell = v.mul(210), star = hash(floor(cell.x).add(floor(cell.y).mul(211)).add(floor(cell.z).mul(4177)).add(400000)), haze = mx_noise_float(v.mul(vec3(2.2, 9, 2.2))).mul(.5).add(.5);
      m.colorNode = mix(vec3(.062, .07, .11), vec3(.006, .016, .042), smoothstep(-.02, .5, h)).add(vec3(.13, .062, .03).mul(exp(h.mul(-13)))).add(vec3(.03, .035, .05).mul(haze.mul(smoothstep(.6, .05, h)))).add(step(.9985, star).mul(smoothstep(.42, .1, fract(cell).sub(.5).length())).mul(smoothstep(.12, .4, h)).mul(.9)).mul(smoothstep(-.03, .0, v.y).mul(.9).add(.1));
      const s = new THREE.Mesh(new THREE.SphereGeometry(600, 48, 32), m); s.frustumCulled = false; s.renderOrder = -1; scene.add(s); this.city(); }
    // 구운 빛을 입힌 수영장
    const baked = texture(lm, uv(1)).rgb, light = baked.mul(baked).mul(vec3(4.7, 6.2, 7.9)), M = uv(), none = lights([]);
    const mats: Record<string, () => THREE.Material> = {
      tile: () => { const m = std(), g = M.mul(4), id = floor(g), f = fract(g).sub(.5).abs(), grout = smoothstep(.44, .475, f.x.max(f.y)), v = hash(id.x.mul(57).add(id.y.mul(131)).add(9000)), col = mix(vec3(.4, .66, .72).mul(v.mul(.3).add(.84)), vec3(.3, .42, .45), grout), under = smoothstep(.02, -.02, positionWorld.y); m.emissiveNode = col.mul(light.mul(mix(vec3(1), vec3(.4, .92, 1).mul(.55), under)).add(vec3(.02, .24, .3).mul(under)).mul(mix(float(1), smoothstep(-6.5, .5, positionWorld.y).mul(.75).add(.3), under))).mul(mix(float(1), caustic(positionWorld.xz.add(positionWorld.y.mul(.6))).mul(.55).add(.5), under)); m.roughness = 1; m.envMapIntensity = 0; return m; },
      concrete: () => { const m = std(), u = M.mul(.35); m.emissiveNode = texture(cd, u).rgb.mul(vec3(.6, .63, .68)).mul(light); m.normalNode = normalMap(texture(cn, u), vec2(.7)); m.roughnessNode = texture(cr, u).r; return m; },
      deck: () => { const m = std(), u = M.mul(.8), wet = smoothstep(-.55, .5, mx_noise_float(positionWorld.xz.mul(.33)).add(mx_noise_float(positionWorld.xz.mul(1.3)).mul(.3))).mul(smoothstep(20, 9, positionWorld.z.abs())); m.emissiveNode = texture(ad, u).g.mul(vec3(.6, .7, .78)).mul(light).mul(wet.mul(-.12).add(.75)); m.normalNode = normalMap(texture(an, u), vec2(wet.mul(-.85).add(1))); m.roughnessNode = mix(texture(ar, u).r, float(.16), wet); return m; },
      rubber: () => { const m = std(), g = fract(M.mul(26)).sub(.5).length(); m.emissiveNode = mix(vec3(.018, .13, .16), vec3(.03, .19, .22), smoothstep(.36, .3, g)).mul(light).mul(1.6); m.roughnessNode = mix(float(.6), float(.3), smoothstep(-.1, .3, mx_noise_float(positionWorld.xz.mul(1.7)))); return m; },
      white: () => { const m = std(); m.emissiveNode = vec3(.26, .4, .52).mul(light); m.roughness = .4; return m; }, dark: () => { const m = std(); m.emissiveNode = vec3(.05).mul(light); m.roughness = .5; return m; },
      metal: () => { const m = new THREE.MeshStandardNodeMaterial({ color: 0xb9c2c6, metalness: 1, roughness: .22 }); m.envMapIntensity = 1.4; return m; },
      lamp: () => glow(vec3(30, 26, 20)), strip: () => glow(vec3(5, 3.5, 1.9)), sub: () => glow(vec3(3.5, 9, 10)),
    };
    function std() { const m = new THREE.MeshStandardNodeMaterial({ color: 0 }); m.lightsNode = none; return m; }
    function glow(c: any) { const m = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide }); m.colorNode = c; return m; }
    pool.scene.traverse(o => { const m = o as THREE.Mesh; if (m.isMesh) m.material = mats[(m.material as THREE.Material).name](); }); scene.add(pool.scene);
    this.seats(none); this.sign();
    // 선수를 비추는 빛
    const { key, back, glow: hemi } = this; key.castShadow = true; key.shadow.mapSize.setScalar(this.q.shadow); Object.assign(key.shadow.camera, { left: -1.5, right: 1.5, top: 1.5, bottom: -1.5, near: 1, far: 14 }); key.shadow.normalBias = .008; key.shadow.bias = -.0004; key.shadow.radius = 3; scene.add(key, key.target, back, back.target, hemi);
    for (const [k, g, s] of [['m', dm, sm], ['f', df, sf]] as const) { const d = this.divers[k] = new Diver(g, s); d.root.visible = false; scene.add(d.root); }
    this.diver = this.divers.m; this.diver.root.visible = true;
    { const m = new THREE.MeshBasicNodeMaterial({ color: 0, transparent: true, depthWrite: false }); m.opacityNode = smoothstep(.5, .05, uv().sub(.5).length()).mul(.62).mul(this.uBlob); this.blob = new THREE.Mesh(new THREE.PlaneGeometry(.95, .6).rotateX(-Math.PI / 2), m); this.blob.renderOrder = 1; scene.add(this.blob); }
    this.water = new Water(this.q.mirror); scene.add(this.water.mesh); this.splash = new Splash(this.q.drops); scene.add(this.splash.group);
    // 물속 안개: 카메라가 물속일 때, 물속을 지나온 길이만큼만
    { const p = positionWorld, c = cameraPosition, len = p.distance(c), wet = p.y.greaterThan(0).select(len.mul(c.y.negate().max(0).div(p.y.sub(c.y).max(.01))), len); scene.fogNode = fog(TINT.mul(.62), exp(wet.mul(-.11)).oneMinus().mul(this.uWet)) as any; }
    this.post(); this.score('', '');
  }
  who(k: 'm' | 'f') { for (const [n, d] of Object.entries(this.divers)) d.root.visible = n === k; this.diver = this.divers[k]; }
  /** 멀리 보이는 도시: 창에 불이 켜진 건물들 */
  private city() {
    let s = 11; const r = () => (s = s * 16807 % 2147483647) / 2147483647, N = 420, m = new THREE.MeshBasicNodeMaterial(), g = new THREE.BoxGeometry(1, 1, 1).translate(0, .5, 0), I = new THREE.InstancedMesh(g, m, N), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0);
    for (let i = 0; i < N; i++) { const a = i * 2.399963 + r() * .05, d = 190 + (i % 3) * 75 + r() * 60, w = 12 + r() * 20, tall = r() ** 4; I.setMatrixAt(i, M.compose(new THREE.Vector3(10 + Math.cos(a) * d, -9, Math.sin(a) * d), Q.setFromAxisAngle(Y, -a), new THREE.Vector3(12 + r() * 16, 13 + r() * 13 + tall * 40 + (i % 3) * 6, w))); }
    const p = positionWorld, u = normalLocal.x.abs().greaterThan(.5).select(p.x.mul(p.z.abs().add(40)).mul(.012).add(p.z), p.x.add(p.z)).mul(.62), f = vec2(u, p.y.mul(.42)), id = floor(f), q = fract(f), on = hash(id.x.add(3000).mul(37).add(id.y.mul(1013))), win = smoothstep(.12, .2, q.x).mul(smoothstep(.88, .8, q.x)).mul(smoothstep(.25, .33, q.y)).mul(smoothstep(.85, .77, q.y)), tone = hash(id.x.add(9000).mul(11).add(id.y.mul(7)));
    const far_ = smoothstep(150, 460, p.xz.length()); m.colorNode = mix(mix(vec3(.006, .008, .014).add(vec3(.018, .014, .014).mul(smoothstep(45, 0, p.y))), mix(vec3(1.25, .74, .34), vec3(.6, .85, 1.1), step(.72, tone)).mul(tone.mul(tone).mul(.85).add(.12)), win.mul(step(.78, on)).mul(normalLocal.y.abs().oneMinus())), vec3(.034, .036, .056), far_.mul(.62));
    I.frustumCulled = false; this.scene.add(I);
  }
  private seats(none: any) {
    const g = new THREE.BoxGeometry(.44, .05, .42), b = new THREE.BoxGeometry(.44, .42, .05).translate(0, .22, -.2), pos = [...g.attributes.position.array, ...b.attributes.position.array], nor = [...g.attributes.normal.array, ...b.attributes.normal.array], ix = [...g.index!.array, ...[...b.index!.array].map(i => i + 24)];
    const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); q.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); q.setIndex(ix); const N = 10 * 76, m = new THREE.MeshStandardNodeMaterial({ color: 0, roughness: .45 }); m.lightsNode = none;
    const c = hash(floor(positionWorld.x.mul(1.74)).add(floor(positionWorld.z.mul(1.05)).mul(91)).add(5000)); m.emissiveNode = mix(vec3(.02, .16, .2), vec3(.03, .24, .28), c).mul(normalWorld.y.mul(.5).add(normalWorld.z.mul(.35)).add(.35).max(.1)).mul(vec3(.62, .58, .5));
    const I = new THREE.InstancedMesh(q, m, N), M = new THREE.Matrix4(); let k = 0; for (let i = 0; i < 10; i++) for (let j = 0; j < 76; j++) if (j % 19 !== 18) I.setMatrixAt(k++, M.makeTranslation(-11 + j * .585, .5 + i * .46 + .36, -17.5 - i * .95)); I.count = k; I.frustumCulled = false; this.scene.add(I);
  }
  private sign() {
    this.board.width = 1024; this.board.height = 440; const t = this.boardTex = new THREE.CanvasTexture(this.board); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; const m = new THREE.MeshBasicNodeMaterial(), dot = smoothstep(.62, .3, fract(uv().mul(vec2(256, 110))).sub(.5).length()); m.colorNode = texture(t, uv()).rgb.mul(mix(float(.75), dot.mul(1.7), .6)).mul(3.2);
    const s = new THREE.Mesh(new THREE.PlaneGeometry(13.6, 5.8), m); s.position.set(32.97, 6.2, -2); s.rotation.y = -Math.PI / 2; this.scene.add(s);
  }
  score(a: string, b: string) { const c = this.board.getContext('2d')!; c.fillStyle = '#02090c'; c.fillRect(0, 0, 1024, 440); c.textAlign = 'center'; c.fillStyle = '#ffd9a0'; c.font = '600 230px "IBM Plex Sans KR", sans-serif'; c.fillText(a, 512, 250); c.fillStyle = '#5fe3e0'; c.font = '500 84px "IBM Plex Sans KR", sans-serif'; c.fillText(b, 512, 376); this.boardTex.needsUpdate = true; }
  private post() {
    const p = pass(this.scene, this.cam, { samples: this.q.fancy ? 4 : 0 } as any), col = p.getTextureNode(), dep = p.getTextureNode('depth'), near = uniform(this.cam.near), far = uniform(this.cam.far), zAt = (u: any) => perspectiveDepthToViewZ(dep.sample(u).r, near, far).negate();
    const shot = Fn(() => { // 선수보다 뒤에 있는 것만 떨어지는 빠르기와 초점에 맞춰 흐린다
      const u = screenUV, z = zAt(u), base = col.sample(u).rgb; if (!this.q.fancy) return vec4(base, 1);
      const far_ = smoothstep(this.uFocus.add(1.5), this.uFocus.add(12), z), jit = fract(u.x.mul(1531.7).add(u.y.mul(977.3)).sin().mul(43758.5)), sum = base.toVar(), w = float(1).toVar(), rad = far_.mul(.0028);
      for (let i = 0; i < 12; i++) { const a = i * 2.4, k = Math.sqrt((i + .5) / 12), o = vec2(Math.cos(a) * k * .62, Math.sin(a) * k).mul(rad).add(vec2(0, float(i / 11 - .5).add(jit.sub(.5).mul(.09)).mul(this.uFall).mul(far_))), s = u.add(o), ok = smoothstep(this.uFocus.add(1), this.uFocus.add(2.2), zAt(s)); sum.addAssign(col.sample(s).rgb.min(vec3(5)).mul(ok)); w.addAssign(ok); }
      return vec4(sum.div(w), 1);
    })(), b = bloom(this.q.fancy ? shot : col, .32, .72, 1.15), v = screenUV.sub(.5);
    const hdr = shot.rgb.add(b.rgb).mul(smoothstep(.95, .3, v.length()).mul(.42).add(.58)), ldr = renderOutput(vec4(hdr, 1)), grain = fract(screenUV.x.mul(12.9898).add(screenUV.y.mul(78.233)).add(time.mul(.37)).sin().mul(43758.5453)).sub(.5).mul(.022);
    const g = ldr.rgb, graded = mix(vec3(g.dot(vec3(.3, .59, .11))), mix(g, g.mul(g).mul(g.mul(-2).add(3)), .72), 1.07).add(vec3(-.004, .004, .01)).add(grain);
    this.pipe = new THREE.RenderPipeline(this.r, vec4(graded, 1)); this.pipe.outputColorTransform = false; if (!this.q.fancy) { this.pipe.outputNode = fxaa(vec4(graded, 1)); }
  }
  size(w: number, h: number) { this.r.setPixelRatio(Math.min(devicePixelRatio, this.q.dpr) * this.scale); this.r.setSize(w, h); this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); }
  shrink(k: number, w: number, h: number) { this.scale = k; this.splash.detail(k); this.size(w, h); }
  frame(dt: number, at: THREE.Vector3, fall: number, onBoard: boolean) {
    uT.value += dt; this.water.step(dt); this.splash.step(dt); const low = Math.max(0, 1 - Math.max(0, at.y) / 7), under = at.y < -.2;
    this.key.position.copy(at).add(new THREE.Vector3(5, 3.6, 2.6)); this.key.target.position.copy(at); this.back.position.copy(at).add(new THREE.Vector3(-3.5, 4, -5)); this.back.target.position.copy(at); this.key.intensity = under ? .8 : 1.75; this.back.intensity = under ? 1.6 : 3.1;
    this.key.color.set(under ? 0x7fe6ee : 0xfff0dc); this.back.color.set(under ? 0x9ff4ff : 0xffeeda); this.glow.intensity = .3 + low * 1.9; this.uFocus.value = this.cam.position.distanceTo(at); this.uFall.value += (Math.min(.055, fall * .005) - this.uFall.value) * Math.min(1, dt * 10);
    this.uBlob.value = onBoard ? 1 : Math.max(0, 1 - (at.y - 10.9) * 2) * (at.x < .3 ? 1 : 0); this.blob.position.set(Math.min(at.x, -.35), 10.006, at.z);
    this.uWet.value = this.cam.position.y < 0 ? 1 : 0; this.pipe.render();
  }
}
