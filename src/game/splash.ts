import * as THREE from 'three/webgpu';
import { Fn, cameraProjectionMatrix, cameraViewMatrix, exp, float, hash, instanceIndex, max, mix, mx_noise_float, positionGeometry, sin, cos, smoothstep, step, uniform, uv, varying, vec2, vec3, vec4 } from 'three/tsl';

const r = (k: number) => hash(instanceIndex.add(k * 7919 + 13));
const quads = (n: number) => { const g = new THREE.InstancedBufferGeometry(), b = new THREE.PlaneGeometry(1, 1); g.index = b.index; g.attributes = b.attributes; g.instanceCount = n; return g; };
const noCull = (g: THREE.BufferGeometry, m: THREE.Material, order: number) => { const x = new THREE.Mesh(g, m); x.frustumCulled = false; x.renderOrder = order; x.visible = false; return x; };

/** 물보라. 처음 속도만 정하고 자리는 셰이더가 식으로 구해서, 물방울이 많아도 CPU 를 안 쓴다. */
export class Splash {
  group = new THREE.Group(); private t = uniform(99); private pow = uniform(1); private at = uniform(new THREE.Vector3()); private flat = uniform(0); private drops: THREE.Mesh; private mist: THREE.Mesh; private bub: THREE.Mesh; private crown: THREE.Mesh; private max: number; private path = uniform(new THREE.Vector3());
  constructor(n: number) {
    this.max = n; const t = this.t, P = this.pow, at = this.at;
    // 물방울: 빠른 방향으로 길쭉한 조각
    const drop = (kind: 'drop' | 'mist') => {
      const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide }), mist = kind === 'mist', age = varying(float(0)), dead = varying(float(0));
      m.vertexNode = Fn(() => {
        const a = r(1).mul(6.2832), jet = step(.72, r(2)), late = jet.mul(.16).add(r(3).pow(2).mul(.13)).mul(P.sqrt()), tt = max(0, t.sub(late)).toVar(), big = r(4).pow(mist ? 1 : 3.2);
        const up = mix(r(5).pow(1.6).mul(4.6).add(.7), r(5).mul(6.4).add(.8), jet).mul(P.pow(.55)), out = mix(r(6).pow(1.5).mul(2.1).add(.1), r(6).pow(2).mul(.5), jet).mul(P.pow(.6)).mul(this.flat.mul(1.6).add(1));
        const v = vec3(cos(a).mul(out), up.mul(this.flat.mul(-.35).add(1)), sin(a).mul(out)).mul(mist ? .5 : 1).toVar(), k = mist ? float(2.6) : mix(float(2.2), float(.35), big), e = exp(k.mul(tt).negate()), g = 9.8 * (mist ? .16 : 1);
        const q = v.add(vec3(0, g, 0).div(k)).mul(e.oneMinus()).div(k).sub(vec3(0, g, 0).mul(tt).div(k)), vel = v.add(vec3(0, g, 0).div(k)).mul(e).sub(vec3(0, g, 0).div(k));
        const base = at.add(vec3(cos(a), 0, sin(a)).mul(mix(float(.13), float(.04), jet).add(P.mul(.09)))).add(q), pv = cameraViewMatrix.mul(vec4(base, 1)).toVar(), vv = cameraViewMatrix.mul(vec4(vel, 0)).xy, sp = vv.length().add(.001), d = vv.div(sp);
        const alive = step(r(7), P.mul(mist ? .8 : 1).clamp(.03, 1)).mul(step(.0001, tt)).mul(step(-.02, base.y)), s = mist ? float(.22).add(tt.mul(.7)).mul(P.sqrt()) : mix(float(.0035), float(.017), big), len = mist ? s : s.mul(sp.mul(.42).add(1));
        const c = positionGeometry.xy; pv.xy.addAssign(vec2(d.y, d.x.negate()).mul(c.x).mul(s).add(d.mul(c.y).mul(len)).mul(alive)); age.assign(tt); dead.assign(alive);
        return cameraProjectionMatrix.mul(pv);
      })();
      const c = uv().sub(.5).length().mul(2);
      if (mist) { m.colorNode = vec3(.5, .68, .72); m.opacityNode = smoothstep(1, 0, c).pow(1.6).mul(.13).mul(exp(age.mul(-1.7))).mul(dead); }
      else { m.colorNode = mix(vec3(.3, .5, .55), vec3(1.5, 1.55, 1.5), smoothstep(.75, .1, uv().sub(vec2(.42, .6)).length().mul(2.1))); m.opacityNode = smoothstep(1, .3, c).mul(.62).mul(dead); }
      return m;
    };
    this.drops = noCull(quads(n), drop('drop'), 8); this.mist = noCull(quads(Math.min(420, n >> 5)), drop('mist'), 9);
    // 왕관처럼 솟는 물막
    { const g = new THREE.CylinderGeometry(1, 1, 1, 96, 14, true).translate(0, .5, 0), m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide }), y = positionGeometry.y, tt = t.mul(1.55).div(P.pow(.4)), H = max(0, tt.mul(3.3).sub(tt.mul(tt).mul(3.9))).mul(P.pow(.8)).mul(this.flat.mul(-.4).add(1));
      const ang = vec3(positionGeometry.x, positionGeometry.z, 0), lump = mx_noise_float(vec3(ang.x.mul(3), ang.y.mul(3), P)).mul(.5).add(1), rad = float(.1).add(P.mul(.12)).add(t.mul(.75).mul(P.sqrt())).mul(y.mul(y).mul(.75).add(.85));
      m.positionNode = at.add(vec3(ang.x.mul(rad), y.mul(H).mul(lump), ang.y.mul(rad)));
      const hole = mx_noise_float(vec3(ang.x.mul(6), y.mul(2.2).sub(t.mul(1.8)), ang.y.mul(6))).add(mx_noise_float(vec3(ang.x.mul(15), y.mul(6).sub(t.mul(3)), ang.y.mul(15))).mul(.5)), cut = y.mul(.9).add(t.mul(.9)).sub(.62);
      m.opacityNode = smoothstep(cut, cut.add(.16), hole.mul(.6).add(.28)).mul(.5).mul(smoothstep(1, .55, y)).mul(smoothstep(.85, .45, t)); m.colorNode = mix(vec3(.2, .46, .5), vec3(1.05, 1.15, 1.12), smoothstep(.1, .6, hole.abs())); this.crown = noCull(g, m, 7); }
    // 물속 거품: main.ts 가 물속 몸을 옮기는 식과 같은 길에서 생겨 떠오른다. path = (몸과 물보라의 가로 차이, 물의 저항, 들어간 빠르기)
    { const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false }), al = varying(float(0)), path = this.path;
      m.vertexNode = Fn(() => { const born = r(1).pow(1.5).mul(1.1), tt = max(0, t.sub(born)).toVar(), s = mix(float(.004), float(.028), r(4).pow(4)), a = r(2).mul(6.2832), sp = r(3).pow(1.3).mul(P.sqrt().mul(.42).add(.16)).mul(r(5).mul(.8).add(.6)).mul(tt.mul(.9).add(1)), from = float(1.15).sub(path.z.div(path.y).mul(exp(path.y.mul(born).negate()).oneMinus())).add(r(8).sub(.5).mul(1.6));
        const rise = tt.mul(s.mul(22).add(.32)), p = at.add(vec3(cos(a).mul(sp), from.add(rise), sin(a).mul(sp))).add(vec3(path.x.add(exp(born.mul(-1.4)).oneMinus().mul(.55)), 0, 0)).add(vec3(sin(tt.mul(7).add(a)), 0, cos(tt.mul(6).add(a))).mul(.018)), pv = cameraViewMatrix.mul(vec4(p, 1)).toVar();
        const alive = step(.0001, tt).mul(step(p.y, -.03)).mul(step(from, 0)).mul(step(r(7), P.mul(.6).add(.35))); al.assign(alive.mul(exp(tt.mul(-.35)))); pv.xy.addAssign(positionGeometry.xy.mul(s).mul(alive)); return cameraProjectionMatrix.mul(pv); })();
      const c = uv().sub(.5).length().mul(2); m.colorNode = mix(vec3(.12, .42, .46), vec3(1.1, 1.3, 1.3), smoothstep(.45, .95, c).add(smoothstep(.35, .05, uv().sub(vec2(.34, .68)).length().mul(2)))); m.opacityNode = smoothstep(1, .7, c).mul(smoothstep(0, .9, c).mul(.55).add(.12)).mul(al); this.bub = noCull(quads(Math.round(n * .16) + 1500), m, 4); }
    this.group.add(this.drops, this.mist, this.crown, this.bub);
  }
  fire(x: number, z: number, power: number, flat: boolean, dx = 0, drag = 2, speed = 11) { this.at.value.set(x, 0, z); this.pow.value = power; this.flat.value = flat ? 1 : 0; this.path.value.set(dx, drag, speed); this.t.value = 0; for (const m of this.group.children) m.visible = true; }
  step(dt: number) { if (this.t.value > 9) return; this.t.value += dt; const t = this.t.value; this.drops.visible = this.mist.visible = t < 4; this.crown.visible = t < .9; if (t > 9) this.off(); }
  detail(k: number) { (this.drops.geometry as THREE.InstancedBufferGeometry).instanceCount = Math.round(this.max * k); }
  off() { this.t.value = 99; for (const m of this.group.children) m.visible = false; }
}
