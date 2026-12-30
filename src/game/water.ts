import * as THREE from 'three/webgpu';
import { Fn, cameraFar, cameraPosition, clamp, dot, exp, float, linearDepth, max, mix, normalize, positionLocal, positionWorld, pow, reflector, screenUV, smoothstep, step, texture, uniform, vec2, vec3, vec4, viewportDepthTexture, viewportSharedTexture } from 'three/tsl';

export const POOL = { x0: -8, x1: 18.2, z: 11 };
const W = 192, H = 160, LX = POOL.x1 - POOL.x0, LZ = POOL.z * 2, DX = LX / W;

/** 이음매 없이 이어지는 잔물결의 기울기 그림. 정수 번 되풀이되는 파동을 더한다. */
function ripples(n = 256) {
  const d = new Uint8Array(n * n * 4), w: number[][] = []; let s = 7; const r = () => (s = s * 16807 % 2147483647) / 2147483647;
  for (let i = 0; i < 46; i++) { const k = 2 + 22 * r() ** 1.7, a = r() * Math.PI * 2; w.push([Math.round(Math.cos(a) * k), Math.round(Math.sin(a) * k), r() * 6.283, 1 / (1 + k * .16)]); }
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { let sx = 0, sy = 0; for (const [a, b, p, m] of w) { const c = Math.cos(6.28318 * (a * x + b * y) / n + p) * m / Math.hypot(a, b || .01) * 3; sx += a * c * .06; sy += b * c * .06; } const i = (y * n + x) * 4; d[i] = 127.5 + 127 * Math.max(-1, Math.min(1, sx)); d[i + 1] = 127.5 + 127 * Math.max(-1, Math.min(1, sy)); d[i + 3] = 255; }
  const t = new THREE.DataTexture(d, n, n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return { tex: t, waves: w };
}
/** 빛무늬: 같은 잔물결을 지난 빛이 바닥에 모이는 자리를 실제로 세어 만든다 */
function caustics(w: number[][], n = 256) {
  const f = new Float32Array(n * n), m = 3, N = n * m;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { let sx = 0, sy = 0; for (const [a, b, p, q] of w) { if (a * a + b * b > 180) continue; const c = Math.cos(6.28318 * (a * x + b * y) / N + p) * q / Math.hypot(a, b || .01) * 3; sx += a * c * .06; sy += b * c * .06; }
    const fx = x / m + sx * 9 + n, fy = y / m + sy * 9 + n, ix = fx | 0, iy = fy | 0, u = fx - ix, v = fy - iy; for (const [i, j, k] of [[0, 0, (1 - u) * (1 - v)], [1, 0, u * (1 - v)], [0, 1, (1 - u) * v], [1, 1, u * v]]) f[(iy + j) % n * n + (ix + i) % n] += k / (m * m); }
  const d = new Uint8Array(n * n * 4); for (let i = 0; i < n * n; i++) { d[i * 4] = Math.min(255, f[i] * 60); d[i * 4 + 3] = 255; }
  const t = new THREE.DataTexture(d, n, n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
}
const rip = ripples(); export const causticTex = caustics(rip.waves);
export const uT = uniform(0);
/** 물속 빛무늬 밝기(평균 1 안팎) */
export const caustic = Fn(([p]: [any]) => { const a = texture(causticTex, p.mul(.23).add(vec2(uT.mul(.021), uT.mul(.013)))).r, b = texture(causticTex, p.mul(.19).add(vec2(uT.mul(-.017), uT.mul(.02))).yx).r; return a.min(b).mul(4.25).pow(1.35); });
/** 해가 비추는 쪽. 하늘 사진 속 해와 방향을 맞추고, 얼굴이 보이게 조금 높였다 */
export const SUN = new THREE.Vector3(.72, .4, .57).normalize();
/** 하늘 사진(수평선 위만, 제곱근으로 눌러 담음)에서 방향 d 의 색 */
export const skyColor = (sky: THREE.Texture, d: any) => { const v = texture(sky, vec2(d.z.atan(d.x).div(6.28319).add(.5), d.y.max(.004).asin().div(-3.14159).add(.5).div(.53))).rgb; return v.mul(v).mul(6); };
export const TINT = vec3(.014, .19, .235); export const EXT = vec3(.34, .062, .045);

/** 가운데는 물결이 이는 촘촘한 판, 바깥은 수평선까지 가는 성긴 판 */
function sea() {
  const g = new THREE.PlaneGeometry(LX, LZ, W - 1, H - 1).rotateX(-Math.PI / 2).translate((POOL.x0 + POOL.x1) / 2, 0, 0), P = [...g.attributes.position.array], I = [...g.index!.array], F = 5200, xs = [-F, -400, -60, POOL.x0, POOL.x1, 60, 400, F], zs = [-F, -400, -60, -POOL.z, POOL.z, 60, 400, F];
  const o = P.length / 3; for (const z of zs) for (const x of xs) P.push(x, 0, z); for (let j = 0; j < 7; j++) for (let i = 0; i < 7; i++) if (i !== 3 || j !== 3) { const a = o + j * 8 + i; I.push(a, a + 8, a + 1, a + 1, a + 8, a + 9); }
  const r = new THREE.BufferGeometry(); r.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); r.setAttribute('normal', new THREE.Float32BufferAttribute(P.map((_, i) => i % 3 === 1 ? 1 : 0), 3)); r.setIndex(I); return r;
}

export class Water {
  h = new Float32Array(W * H); v = new Float32Array(W * H); foam = new Float32Array(W * H); private px = new Uint8Array(W * H * 4); tex = new THREE.DataTexture(this.px, W, H); mesh: THREE.Mesh; private acc = 0; mirror: any; private active = 0;
  constructor(scale: number, sky: THREE.Texture) {
    this.tex.magFilter = this.tex.minFilter = THREE.LinearFilter; const g = sea();
    const m = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide }); m.transparent = true; m.depthWrite = true; const U = positionLocal.xz.sub(vec2(POOL.x0, -POOL.z)).div(vec2(LX, LZ)), q = U.sub(.5).abs(), S = mix(vec4(.5, .5, 0, .5), texture(this.tex, U), step(q.x.max(q.y), .4985));
    m.positionNode = positionLocal.add(vec3(0, S.a.sub(.5).mul(1.2), 0));
    const p = positionWorld.xz, away = positionWorld.distance(cameraPosition), calm = clamp(float(26).div(away), .1, 1), n0 = texture(rip.tex, p.mul(.037).add(vec2(uT.mul(.011), uT.mul(-.007)))).rg, n1 = texture(rip.tex, p.mul(.16).add(vec2(uT.mul(.018), uT.mul(.03)))).rg, n2 = texture(rip.tex, p.yx.mul(.43).add(vec2(uT.mul(-.05), uT.mul(.028)))).rg;
    const slope = n1.add(n2).sub(1).mul(.17).mul(calm).add(n0.sub(.5).mul(.34).mul(calm.sqrt())).add(S.rg.sub(.5).mul(1.6)), refl: any = this.mirror = reflector({ resolutionScale: scale, bounces: false }); refl.target.rotateX(-Math.PI / 2); refl.uvNode = refl.uvNode.add(slope.mul(vec2(.12, .3)));
    m.colorNode = Fn(() => {
      const sl = slope.toVar(), foam = S.b, n = normalize(vec3(sl.x.negate(), 1, sl.y.negate())).toVar(), toCam = cameraPosition.sub(positionWorld), dist = toCam.length(), V = toCam.div(dist).toVar(), up = V.y.greaterThan(0);
      const cosv = clamp(dot(n, V).abs(), .02, 1), fr = float(.02).add(pow(cosv.oneMinus(), 5).mul(.8)), deep = mix(TINT.mul(.8), vec3(.006, .05, .095), smoothstep(12, 160, dist));
      // 위에서 볼 때: 비치는 바닥 + 비친 하늘
      const off = n.xz.mul(vec2(.09, .16)).mul(clamp(float(9).div(dist), .15, 1)), here = linearDepth(), d0 = linearDepth(viewportDepthTexture(screenUV.add(off))), suv = screenUV.add(off.mul(d0.greaterThan(here).select(1, 0)));
      const thick = max(0, linearDepth(viewportDepthTexture(suv)).sub(here)).mul(cameraFar), body = viewportSharedTexture(suv).rgb.mul(exp(EXT.mul(thick).negate())).add(deep.mul(exp(thick.mul(-.2)).oneMinus())), hv = normalize(V.add(vec3(SUN.x, SUN.y * .55, SUN.z).normalize())), glint = pow(max(0, dot(n, hv)), 260).mul(3.2).mul(vec3(1, .78, .5)), dir = V.negate(), wide = mix(body, refl.rgb, fr).add(glint), above = mix(wide, skyColor(sky, normalize(vec3(dir.x, .012, dir.z))), smoothstep(300, 3500, dist).mul(.85));
      const shore = smoothstep(1.1, .05, thick.mul(V.y.abs()).add(n1.x.sub(.5).mul(1.6)).add(uT.mul(.9).add(p.x.add(p.y).mul(.35)).sin().mul(.3))).mul(up.select(1, 0)).mul(smoothstep(45, 10, dist)).mul(smoothstep(2.6, 1, p.x).max(smoothstep(-11, -13, p.y))); // 바위 곁에서만
      // 물속에서 올려다볼 때: 가운데는 하늘, 비스듬하면 거울처럼 물빛
      const below = mix(TINT.mul(1.15).add(n.x.add(n.z).mul(.12).abs()), viewportSharedTexture(screenUV.add(n.xz.mul(.22))).rgb.mul(vec3(.75, .95, 1)).add(TINT.mul(.25)), smoothstep(.62, .72, cosv));
      const ft = smoothstep(.2, 1.05, foam.max(shore.mul(.66)).mul(n2.x.mul(1.5).add(n1.y.mul(1.1)).sub(.35)));
      return vec4(mix(up.select(above, below), vec3(.74, .78, .8), ft.mul(.85)), 1);
    })();
    this.mesh = new THREE.Mesh(g, m); this.mesh.add(refl.target); this.mesh.renderOrder = 5; this.mesh.frustumCulled = false; this.upload();
  }
  /** x, z 자리를 반지름 r 로 누른다(물이 아래로 amt 미터) */
  poke(x: number, z: number, r: number, amt: number, foam = 0) {
    this.active = 9; const cx = (x - POOL.x0) / DX, cz = (z + POOL.z) / LZ * H, k = Math.ceil(r / DX * 2.2);
    for (let j = Math.max(1, Math.floor(cz - k)); j <= Math.min(H - 2, cz + k); j++) for (let i = Math.max(1, Math.floor(cx - k)); i <= Math.min(W - 2, cx + k); i++) { const q = ((i - cx) ** 2 + (j - cz) ** 2) * DX * DX / (r * r), g = Math.exp(-q * 1.6), a = j * W + i; this.v[a] -= amt * g * (1 - q * .8) * 9; this.foam[a] = Math.min(1.3, this.foam[a] + foam * g); }
  }
  step(dt: number) {
    if (this.active <= 0) return; this.active -= dt; this.acc = Math.min(this.acc + dt, .05); const h = 1 / 90, c = (2.3 / DX) ** 2; let did = false;
    while (this.acc >= h) { this.acc -= h; did = true; const { h: a, v } = this;
      for (let j = 1; j < H - 1; j++) for (let i = 1, k = j * W + 1; i < W - 1; i++, k++) v[k] = (v[k] + (a[k - 1] + a[k + 1] + a[k - W] + a[k + W] - 4 * a[k]) * c * h) * .9935;
      for (let k = 0; k < a.length; k++) { a[k] = (a[k] + v[k] * h) * .9995; this.foam[k] *= .9935; }
      for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const e = Math.min(i, j, W - 1 - i, H - 1 - j); if (e < 14) { const f = e ? 1 - .06 * (1 - e / 14) : 0; a[j * W + i] *= f; v[j * W + i] *= f; } else if (j >= 14 && j < H - 14) i = Math.max(i, W - 15); } }
    if (did) this.upload();
  }
  private upload() {
    const { h, foam, px } = this, q = (x: number) => Math.max(0, Math.min(255, Math.round(127.5 + x * 127.5 / .8)));
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const k = j * W + i, l = i ? k - 1 : k, r = i < W - 1 ? k + 1 : k, u = j ? k - W : k, d = j < H - 1 ? k + W : k, o = k * 4; px[o] = q((h[r] - h[l]) / (2 * DX)); px[o + 1] = q((h[d] - h[u]) / (2 * DX)); px[o + 2] = Math.min(255, foam[k] * 255); px[o + 3] = Math.max(0, Math.min(255, 127.5 + h[k] / 1.2 * 255)); }
    this.tex.needsUpdate = true;
  }
  clear() { this.h.fill(0); this.v.fill(0); this.foam.fill(0); this.active = 0; this.upload(); }
}
