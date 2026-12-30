import * as THREE from 'three/webgpu';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'; import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'; import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import { bloom } from 'three/addons/tsl/display/BloomNode.js'; import { fxaa } from 'three/addons/tsl/display/FXAANode.js';
import { Fn, cameraPosition, exp, float, fog, fract, lights, mix, mx_noise_float, normalMap, pass, perspectiveDepthToViewZ, positionLocal, positionWorld, renderOutput, screenUV, smoothstep, texture, time, uniform, uv, vec2, vec3, vec4, vertexColor } from 'three/tsl';
import { Diver } from './diver.ts'; import { caustic, skyColor, SUN, TINT, uT, Water } from './water.ts'; import { Splash } from './splash.ts';

export interface Quality { drops: number; mirror: number; dpr: number; shadow: number; fancy: boolean }
export const QUALITY: Record<'high' | 'mid' | 'low', Quality> = { high: { drops: 100000, mirror: .5, dpr: 2, shadow: 4096, fancy: true }, mid: { drops: 30000, mirror: .33, dpr: 1.25, shadow: 2048, fancy: true }, low: { drops: 5000, mirror: .2, dpr: 1.5, shadow: 2048, fancy: false } };

export class Stage {
  scene = new THREE.Scene(); cam = new THREE.PerspectiveCamera(34, 1, .08, 6000); water!: Water; splash!: Splash; divers: Record<string, Diver> = {}; diver!: Diver; private pipe!: THREE.RenderPipeline;
  private sun = new THREE.DirectionalLight(0xffd0a2, 4.3); private key = new THREE.DirectionalLight(0xffd6ae, 4.4); private back = new THREE.DirectionalLight(0x9cc8ff, 1.3); private glow = new THREE.HemisphereLight(0x6f93c0, 0x3fb0b8, 1); private uFall = uniform(0); private uFocus = uniform(7); private uWet = uniform(0); private scale = 1;
  constructor(public r: THREE.WebGPURenderer, public q: Quality) {}
  async load(progress: (f: number) => void) {
    const mgr = new THREE.LoadingManager(); mgr.onProgress = (_u, a, b) => progress(a / Math.max(b, 13));
    const T = new THREE.TextureLoader(mgr), G = new GLTFLoader(mgr).setMeshoptDecoder(MeshoptDecoder), tx = async (f: string, srgb = false) => { const t = await T.loadAsync('tex/' + f + '.webp'); t.flipY = false; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t; };
    const names = ['coast', 'mount', 'ledge', 'shore'], [cliff, dm, df, env, sky, ...maps] = await Promise.all([G.loadAsync('cliff.glb'), G.loadAsync('swim_m.glb'), G.loadAsync('swim_f.glb'), new HDRLoader(mgr).loadAsync('tex/sky.hdr'), tx('sky'), ...names.flatMap(n => [tx(n + '_dif', true), tx(n + '_nor')])] as const);
    const { scene, sun, key, back, glow } = this; env.mapping = THREE.EquirectangularReflectionMapping; scene.environment = env; scene.environmentIntensity = .85; sky.wrapT = THREE.ClampToEdgeWrapping; sky.generateMipmaps = false; sky.minFilter = THREE.LinearFilter;
    { const m = new THREE.MeshBasicNodeMaterial({ side: THREE.BackSide, depthWrite: false }); m.colorNode = skyColor(sky, positionLocal.normalize()); const s = new THREE.Mesh(new THREE.SphereGeometry(5000, 48, 32), m); s.frustumCulled = false; s.renderOrder = -1; scene.add(s); }
    // 해: 절벽 그림자는 한 번만 그리고, 선수가 바위 위에 있는 동안만 다시 그린다
    sun.position.copy(SUN).multiplyScalar(70).add(new THREE.Vector3(0, 12, -2)); sun.target.position.set(0, 12, -2); sun.castShadow = true; sun.shadow.mapSize.setScalar(this.q.shadow); Object.assign(sun.shadow.camera, { left: -26, right: 26, top: 24, bottom: -24, near: 10, far: 130 }); sun.shadow.normalBias = .05; sun.shadow.bias = -.0006; sun.shadow.autoUpdate = false; sun.shadow.needsUpdate = true; scene.add(sun, sun.target);
    // 사진 측량 바위
    const only = lights([sun]), grade: Record<string, any> = { coast: vec3(1.05, .97, .88), mount: vec3(.95, .97, .98), ledge: vec3(.92, .96, .98), shore: vec3(.8, .84, .86) }, mats: Record<string, THREE.Material> = {};
    names.forEach((n, i) => {
      const m = new THREE.MeshStandardNodeMaterial({ metalness: 0 }), dif = maps[i * 2], nor = maps[i * 2 + 1], ao = vertexColor().r, p = positionWorld, line = p.y.sub(mx_noise_float(p.mul(.9)).mul(.5)), wet = smoothstep(1.5, .3, line), algae = smoothstep(.9, -.2, line);
      let c: any = texture(dif, uv()).rgb.mul(grade[n]); if (n === 'coast') c = c.mul(texture(maps[2], uv().mul(9)).g.mul(1.7).add(.42)); // 큰 바위는 가까이서 흐려서 작은 바위 결을 겹친다
      c = c.mul(mix(vec3(1), vec3(.42, .43, .4), wet)).mul(mix(vec3(1), vec3(.62, .8, .55), algae)); m.colorNode = c; m.normalNode = normalMap(texture(nor, uv()), vec2(n === 'coast' ? 1.5 : 1.15)); m.roughnessNode = mix(float(.93), float(.28), wet); m.aoNode = ao.mul(ao).mul(.9).add(.08);
      const under = smoothstep(.05, -.1, p.y); m.emissiveNode = c.mul(caustic(p.xz.add(p.y.mul(.6)))).mul(vec3(.25, .8, .8)).mul(under).mul(exp(p.y.mul(.22))).mul(1.1); m.lightsNode = only; mats[n] = m;
    });
    const which: Record<string, string> = { coastal_cliff_02: 'coast', mountainside: 'mount', namaqualand_cliff_02: 'ledge', namaqualand_cliff_01: 'shore' };
    cliff.scene.traverse(o => { const m = o as THREE.Mesh; if (!m.isMesh) return; const k = which[(m.material as THREE.Material).name]; m.material = mats[k]; m.castShadow = m.receiveShadow = true; }); scene.add(cliff.scene);
    // 선수를 비추는 빛
    key.castShadow = true; key.shadow.mapSize.setScalar(2048); Object.assign(key.shadow.camera, { left: -1.5, right: 1.5, top: 1.5, bottom: -1.5, near: 1, far: 14 }); key.shadow.normalBias = .008; key.shadow.bias = -.0004; key.shadow.radius = 2; scene.add(key, key.target, back, back.target, glow); const mine = lights([key, back, glow]);
    for (const [k, g] of [['m', dm], ['f', df]] as const) { const d = this.divers[k] = new Diver(g); d.root.visible = false; d.root.traverse(o => { const m = (o as THREE.Mesh).material as THREE.NodeMaterial | undefined; if (m) m.lightsNode = mine; }); scene.add(d.root); }
    this.diver = this.divers.m; this.diver.root.visible = true;
    this.water = new Water(this.q.mirror, sky); scene.add(this.water.mesh); this.splash = new Splash(this.q.drops); scene.add(this.splash.group);
    // 물속 안개: 카메라가 물속일 때, 물속을 지나온 길이만큼만
    { const p = positionWorld, c = cameraPosition, len = p.distance(c), wet = p.y.greaterThan(0).select(len.mul(c.y.negate().max(0).div(p.y.sub(c.y).max(.01))), len); scene.fogNode = fog(TINT.mul(smoothstep(-9, 3, p.y).mul(.75).add(.3)), exp(wet.mul(-.1)).oneMinus().mul(this.uWet)) as any; }
    this.post();
  }
  who(k: 'm' | 'f') { for (const [n, d] of Object.entries(this.divers)) d.root.visible = n === k; this.diver = this.divers[k]; }
  private post() {
    const p = pass(this.scene, this.cam, { samples: this.q.fancy ? 4 : 0 } as any), col = p.getTextureNode(), dep = p.getTextureNode('depth'), near = uniform(this.cam.near), far = uniform(this.cam.far), zAt = (u: any) => perspectiveDepthToViewZ(dep.sample(u).r, near, far).negate();
    const shot = Fn(() => { // 선수보다 뒤에 있는 것만 떨어지는 빠르기와 초점에 맞춰 흐린다
      const u = screenUV, z = zAt(u), base = col.sample(u).rgb; if (!this.q.fancy) return vec4(base, 1);
      const far_ = smoothstep(this.uFocus.add(2), this.uFocus.add(16), z), jit = fract(u.x.mul(1531.7).add(u.y.mul(977.3)).sin().mul(43758.5)), sum = base.toVar(), w = float(1).toVar(), rad = far_.mul(.0016);
      for (let i = 0; i < 12; i++) { const a = i * 2.4, k = Math.sqrt((i + .5) / 12), o = vec2(Math.cos(a) * k * .62, Math.sin(a) * k).mul(rad).add(vec2(0, float(i / 11 - .5).add(jit.sub(.5).mul(.09)).mul(this.uFall).mul(far_))), s = u.add(o), ok = smoothstep(this.uFocus.add(1), this.uFocus.add(2.2), zAt(s)); sum.addAssign(col.sample(s).rgb.min(vec3(5)).mul(ok)); w.addAssign(ok); }
      return vec4(sum.div(w), 1);
    })(), b = bloom(this.q.fancy ? shot : col, .22, .75, 1.3), v = screenUV.sub(.5);
    // 물속 빛줄기: 수면 쪽 한 점에서 퍼진다
    const s = screenUV.sub(vec2(.72, -.55)), ang = s.x.div(s.y), shafts = mx_noise_float(vec2(ang.mul(13), uT.mul(.22))).add(mx_noise_float(vec2(ang.mul(31), uT.mul(-.3))).mul(.5)).mul(.5).add(.28).max(0).mul(smoothstep(1, -.1, screenUV.y)).mul(this.uWet);
    const hdr = shot.rgb.add(b.rgb).add(vec3(.1, .42, .46).mul(shafts).mul(.55)).mul(smoothstep(1.05, .3, v.length()).mul(.3).add(.7)), ldr = renderOutput(vec4(hdr, 1)), grain = fract(screenUV.x.mul(12.9898).add(screenUV.y.mul(78.233)).add(time.mul(.37)).sin().mul(43758.5453)).sub(.5).mul(.02);
    const g = ldr.rgb, graded = mix(vec3(g.dot(vec3(.3, .59, .11))), mix(g, g.mul(g).mul(g.mul(-2).add(3)), .6), 1.1).add(grain);
    this.pipe = new THREE.RenderPipeline(this.r, vec4(graded, 1)); this.pipe.outputColorTransform = false; if (!this.q.fancy) { this.pipe.outputNode = fxaa(vec4(graded, 1)); }
  }
  size(w: number, h: number) { this.r.setPixelRatio(Math.min(devicePixelRatio, this.q.dpr) * this.scale); this.r.setSize(w, h); this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); }
  shrink(k: number, w: number, h: number) { this.scale = k; this.splash.detail(k); this.size(w, h); }
  frame(dt: number, at: THREE.Vector3, fall: number, onBoard: boolean) {
    uT.value += dt; this.water.step(dt); this.splash.step(dt); const low = Math.max(0, 1 - Math.max(0, at.y) / 9), under = at.y < -.2; if (onBoard) this.sun.shadow.needsUpdate = true;
    this.key.position.copy(SUN).multiplyScalar(7).add(at); this.key.target.position.copy(at); this.back.position.copy(at).add(new THREE.Vector3(-3.5, 3, -5)); this.back.target.position.copy(at); this.key.intensity = under ? 1.3 : 4.4; this.back.intensity = under ? 1.8 : 1.3;
    this.key.color.set(under ? 0x8fe8ee : 0xffd6ae); this.back.color.set(under ? 0x9ff4ff : 0x9cc8ff); this.glow.intensity = .25 + low * .9; this.uFocus.value = this.cam.position.distanceTo(at); this.uFall.value += (Math.min(.06, fall * .0052) - this.uFall.value) * Math.min(1, dt * 10);
    this.uWet.value = this.cam.position.y < 0 ? 1 : 0; this.pipe.render();
  }
}
