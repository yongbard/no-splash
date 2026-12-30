import * as THREE from 'three/webgpu';
import { MOVES, type Btn, type Dir } from './core/moves.ts';
import { button, CONTACT, dirDown, dirUp, GRADES, headFirst, newDive, PLATFORM, press01, result, spaceDown, spaceUp, step, STEP, type Dive } from './core/dive.ts';
import { QUALITY, Stage } from './game/stage.ts'; import type { PoseId } from './game/diver.ts'; import { Sound } from './sound.ts';

const $ = <T extends HTMLElement>(q: string) => document.querySelector<T>(q)!, show = (q: string, on: boolean) => { $(q).hidden = !on; }, qs = new URLSearchParams(location.search);
// 기록 -----------------------------------------------------------
interface Save { best: number; dives: number; who: 'm' | 'f'; easy: boolean; vol: number; calm: boolean; quality: 'auto' | 'high' | 'mid' | 'low'; keys: Record<Btn | 'S', string> }
const KEY = 'no-splash', save: Save = { best: 0, dives: 0, who: 'm', easy: false, vol: .7, calm: matchMedia('(prefers-reduced-motion: reduce)').matches, quality: 'auto', keys: { J: 'KeyJ', K: 'KeyK', L: 'KeyL', S: 'Space' } };
try { const s = JSON.parse(localStorage.getItem(KEY) ?? '{}'); for (const k of Object.keys(save) as (keyof Save)[]) if (typeof s[k] === typeof save[k]) (save as any)[k] = k === 'keys' ? { ...save.keys, ...s.keys } : s[k]; } catch { /* 저장을 못 읽으면 처음부터 */ }
if (!(save.quality === 'auto' || save.quality in QUALITY)) save.quality = 'auto'; if (save.who !== 'f') save.who = 'm';
const keep = () => { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch { /* 저장이 막힌 브라우저 */ } };
const ARROW: Record<Dir, string> = { u: '↑', d: '↓', l: '←', r: '→' }, WORD: Record<Btn, string> = { J: '회전', K: '비틀기', L: '자세' }, touch = matchMedia('(pointer: coarse)').matches;
const keyName = (c: string) => c.replace(/^Key|^Digit/, ''), cmdText = (m: typeof MOVES[number]) => (save.easy ? [m.easy[0]] : m.cmd).map(d => ARROW[d]).join('') + ' ' + (touch ? WORD[save.easy ? m.easy[1] : m.btn] : keyName(save.keys[save.easy ? m.easy[1] : m.btn]));

const snd = new Sound(); snd.vol = save.vol; let stage: Stage, d: Dive = newDive(), mode: 'title' | 'play' = 'title', paused = false, uT = 0, slow = 0, shownResult = false, tAll = 0, shake = 0, cut = true, lastPose: PoseId = 'stand', landed = 0;
const FOOT = -.3, REACH = 6, pos = new THREE.Vector3(FOOT, PLATFORM + 1, 0), eye = new THREE.Vector3(), look = new THREE.Vector3(), wantE = new THREE.Vector3(), wantL = new THREE.Vector3(), enterAt = new THREE.Vector3();

// 진행 -----------------------------------------------------------
function ready() { d = newDive(); uT = 0; slow = 0; shownResult = false; landed = 0; cut = true; stage.water.clear(); stage.splash.off(); stage.diver.snap('stand'); lastPose = 'stand'; show('#result', false); show('#title', false); show('#hud', true); show('#touch', touch); mode = 'play'; $('#hud').className = ''; $('#keys').textContent = $('#name').textContent = $('#sum').textContent = ''; tip(); fadeIn(); }
const fadeIn = () => { const f = $('#fade'); f.style.transition = 'none'; f.classList.remove('off'); void f.offsetWidth; f.style.transition = ''; f.classList.add('off'); };
function title() { ready(); mode = 'title'; show('#hud', false); show('#touch', false); show('#title', true); $('#title .best').textContent = save.best ? `최고 ${save.best.toLocaleString()}점 · 다이빙 ${save.dives}번` : ''; }
function tip() { const s = touch ? '도약 단추' : keyName(save.keys.S); $('#tip').textContent = d.phase === 'ready' ? `${s}${touch ? '를' : ' 키를'} 누르고 있다가, 무릎이 가장 굽혀진 순간에 떼세요` : save.dives < 4 && d.phase === 'air' && d.air - d.airT < 2.2 && !d.wantOpen ? `${s}${touch ? '로' : ' 키로'} 몸을 펴세요` : save.dives < 4 && d.phase === 'air' && !d.done.length ? `${touch ? '밀고' : '방향을 누르고'} 있으면 그 자세를 합니다` : save.dives < 4 && d.phase === 'open' ? '← → 로 몸을 똑바로 세우세요' : ''; }
function events() {
  for (const e of d.ev) {
    if (e.k === 'jump') { snd.jump(); $('#hud').classList.add('air'); }
    else if (e.k === 'move') { snd.move(e.m.turns, e.m.twist, d.cur!.dur); if (e.linked) snd.link(d.done.length); $('#name').innerHTML = `${e.m.name}${e.linked ? '<em>딱 맞춤</em>' : ''}`; sum(); }
    else if (e.k === 'open') { snd.open(); $('#name').textContent = '펴기'; }
    else if (e.k === 'enter') {
      const p = { perfect: .07, clean: .24, fair: .5, splash: .85, flop: 1.25 }[e.grade], flop = e.grade === 'flop', x = pos.x - (d.openT ? Math.sin(d.tilt) * .55 : 0); enterAt.set(pos.x, 0, 0); snd.enter(p, flop); stage.splash.fire(x, 0, p, flop, enterAt.x - x, flop ? 5.5 : 2.05, -d.vy); stage.water.poke(x, 0, .45 + p * .5, .1 + p * .32, .35 + p * .9); landed = .24; shake = save.calm ? 0 : p * .1; slow = save.calm ? 0 : e.grade === 'perfect' ? 1.5 : e.grade === 'clean' ? .7 : 0;
      try { navigator.vibrate?.(flop ? 90 : 14); } catch { /* 진동 없음 */ }
    }
  }
  d.ev.length = 0;
}
const sum = () => { const b = d.done.reduce((s, x) => s + x.pts, 0); $('#sum').innerHTML = b ? `${b.toLocaleString()} × <b>${d.mult.toFixed(2)}</b>` : ''; };
function finish() {
  shownResult = true; const r = result(d), rec = r.score > save.best; save.dives++; if (rec) save.best = r.score; keep(); show('#hud', false); show('#touch', false); show('#result', true);
  $('.grade').textContent = GRADES[r.grade].name; $('.angle').textContent = d.openT < .35 ? '몸을 다 펴지 못했습니다' : `수직에서 ${r.angle.toFixed(1)}도 · ${headFirst(d) ? '머리부터' : '발부터'}`;
  $('#result ol').innerHTML = d.done.map(x => `<li><span>${x.name}${x.linked ? '<small>딱 맞춤</small>' : ''}</span><span>${x.pts}</span></li>`).join('') || '<li><span>쓴 기술 없음</span><span>0</span></li>';
  $('.calc').textContent = `${r.base.toLocaleString()} × 이어하기 ${r.mult.toFixed(2)}${r.head ? ' (머리부터 +0.2)' : ''} × 입수 ${r.entry}`; $('.score').textContent = r.score.toLocaleString() + '점'; $('.rec').textContent = rec && r.score ? '새 기록' : save.best ? `최고 ${save.best.toLocaleString()}점` : ''; $('#again').focus({ preventScroll: true });
}

// 기술 사이에 방향을 누르고 있으면 선수가 바로 그 자세를 잡는다
const BODY: Record<Dir, PoseId> = { u: 'layout', d: 'tuck', r: 'pike', l: 'arch' };

// 몸과 카메라 -------------------------------------------------------
function body(dt: number) {
  const D = stage.diver; let p: PoseId = 'swan', sp = 14;
  if (d.phase === 'ready') p = 'stand'; else if (d.phase === 'charge') { D.pose('stand', dt, 26, 'crouch', press01(d.charge)); }
  else if (d.phase === 'air') { const c = d.cur; if (!c) { const h = d.held.at(-1); p = d.airT < .4 ? 'leap' : d.air - d.airT < .35 ? 'flop' : h ? BODY[h] : 'swan'; } else if (c.m.turns) { p = c.m.id === 'half' || c.m.id === 'back2' ? 'pike' : c.m.id === 'back' ? 'layout' : 'tuck'; sp = 20; if (c.t < c.dur * .14) p = 'leap'; else if (c.t > c.dur * .76 && !d.next) p = d.wantOpen ? (headFirst(d) ? 'head' : 'feet') : 'swan'; } else p = c.m.twist ? (c.m.twist > 0 ? 'twist' : 'twistL') : c.m.id === 'tuck' ? 'tuck' : 'stop'; if (c && !c.m.turns) sp = 24; }
  else if (d.phase === 'open') { p = headFirst(d) ? 'head' : 'feet'; sp = 24; } else p = d.grade === 'flop' ? 'flop' : uT > 1.3 ? 'float' : headFirst(d) ? 'head' : 'feet', sp = d.grade === 'flop' ? 12 : uT > 1.3 ? 4 : 24;
  if (d.phase !== 'charge') D.pose(p, dt, sp); lastPose = p;
  const onBoard = d.phase === 'ready' || d.phase === 'charge';
  if (onBoard) pos.set(FOOT, PLATFORM, 0); else if (d.phase !== 'under') pos.set(FOOT + REACH * (d.airT / d.air), d.y, 0);
  else { const k = d.grade === 'flop' ? 5.5 : 2.05, v = -d.vy, up = Math.max(0, uT - 1.3); pos.set(enterAt.x + .55 * (1 - Math.exp(-uT * 1.4)) + up * .12, CONTACT - v / k * (1 - Math.exp(-k * uT)) + Math.min(1.1, up * up * .16), 0); }
  const settle = d.phase === 'under' ? Math.exp(-uT * 1.6) : 1, wob = d.cur?.m.twist ? .16 * Math.sin(Math.PI * d.cur.t / d.cur.dur) : 0, arc = d.phase === 'under' && d.grade !== 'flop' ? .5 * (1 - Math.exp(-uT * .9)) * (headFirst(d) ? -1 : 1) : 0;
  const late = Math.max(0, 1 - (d.air - d.airT) / .4), belly = d.airT && !d.openT ? late * late * (3 - 2 * late) * 1.25 * (d.phase === 'under' ? .5 + .5 * settle : 1) : 0; // 못 편 채 닿으면 엎어진다
  if (belly) pos.y -= Math.min(1, belly) * .85 * (d.phase === 'under' ? Math.max(0, 1 - uT * 3) : 1);
  D.place(pos, d.flips, d.twists, d.tilt * settle + arc + belly, wob, onBoard); if (onBoard) pos.y = D.root.position.y;
}
function camera(dt: number, real: number) {
  const a = stage.cam.aspect, far = a < 1 ? 1.62 : a > 1.9 ? .95 : 1; let rate = 5, fov = 34;
  if (mode === 'title') { const w = tAll * .05; wantE.set(7.4 + Math.sin(w) * .8, PLATFORM + .5 + Math.sin(w * .7) * .5, 6.4); wantL.set(a < 1 ? .5 : -2.2, PLATFORM + (a < 1 ? -.4 : -.1), 0); fov = a < 1 ? 46 : 34; rate = 1.5; }
  else if (d.phase === 'ready' || d.phase === 'charge') { wantE.set(-3.7 * (a < 1 ? 1.25 : 1), PLATFORM + 2.15, 2); wantL.set(2.2, PLATFORM + (a < 1 ? .95 : .45), -.6); fov = a < 1 ? 48 : 40; if (d.phase === 'charge') wantE.x += press01(d.charge) * .3; }
  else if (d.phase === 'under') { const s = Math.min(1, Math.max(0, uT - .5) / .55), e = s * s * (3 - 2 * s); wantE.set(enterAt.x - .3, .62 - e * 2.35, 6.3 * far - e * 1.1); wantL.set(enterAt.x + (a < 1 ? .1 : -.9) * e, .55 + (pos.y - .3 - .55) * e, 0); rate = 9; }
  else { const f = d.airT / d.air, near = d.phase === 'open' ? 1 : 0; const az = Math.sin(Math.min(1, f * 1.35) * Math.PI) * .75 * (1 - near), rr = (5.3 + near * .5) * far; wantE.set(pos.x + .2 + Math.sin(az) * rr, Math.max(.62, pos.y + (f < .3 ? .4 : -.3) - near * .8), Math.cos(az) * rr); wantL.set(pos.x + .1, Math.max(.55, pos.y - .12 - f * .25), 0); rate = 4.6 + f * 5; }
  if (cut) { eye.copy(wantE); look.copy(wantL); stage.cam.fov = fov; cut = false; } const k = 1 - Math.exp(-rate * dt), ky = 1 - Math.exp(-rate * 1.9 * dt); eye.x += (wantE.x - eye.x) * k; eye.z += (wantE.z - eye.z) * k; eye.y += (wantE.y - eye.y) * ky; look.x += (wantL.x - look.x) * k; look.z += (wantL.z - look.z) * k; look.y += (wantL.y - look.y) * Math.min(1, ky * 1.5);
  if (Math.abs(eye.y) < .1 && d.phase === 'under') eye.y = eye.y < 0 || wantE.y < 0 ? -.1 : .1; // 수면에 렌즈가 걸리지 않게
  stage.cam.fov += (fov - stage.cam.fov) * k; stage.cam.updateProjectionMatrix(); shake *= Math.exp(-real * 5); stage.cam.position.copy(eye).add(new THREE.Vector3(Math.sin(tAll * 71) * shake, Math.sin(tAll * 57) * shake, 0)); stage.cam.lookAt(look);
}

// 매 칸 -----------------------------------------------------------
let last = 0, acc = 0, slowN = 0, sum60 = 0, scale = 1; const times: number[] = [];
function advance(real: number) {
  real = Math.min(real, .05); tAll += real; const ts = paused ? 0 : slow > 0 && d.phase === 'under' && uT < .62 ? .32 : 1; if (d.phase === 'under') slow -= real; const dt = real * ts;
  if (mode === 'play' && !paused) { acc += dt; while (acc >= STEP) { step(d); acc -= STEP; if (d.phase === 'under') uT += STEP; } events(); if (landed > 0 && d.phase === 'under' && uT > .22) { landed = 0; const p = d.grade === 'flop' ? 1 : d.grade === 'perfect' ? .1 : .5; stage.water.poke(enterAt.x - (d.openT ? Math.sin(d.tilt) * .55 : 0), 0, .35 + p * .3, -.07 - p * .15, .2 + p * .5); } if (d.phase === 'under' && !shownResult && uT > 1.25) finish(); }
  if (!paused || cut) { body(dt); camera(dt, real); }
  const rem = d.air - d.airT, flying = d.phase === 'air' || d.phase === 'open'; snd.air(flying ? Math.abs(d.vy) : 0, flying && rem < .3, stage.cam.position.y < 0, paused); hud(); stage.frame(dt, pos, flying && !paused && !save.calm ? Math.abs(d.vy) : 0, d.phase === 'ready' || d.phase === 'charge');
}
function hud() { if (mode !== 'play' || shownResult) return; const h = Math.max(0, d.phase === 'ready' || d.phase === 'charge' ? PLATFORM : d.phase === 'under' ? 0 : d.y - 1.15), y = `${100 - Math.min(100, h / PLATFORM * 100)}%`; $('#depth i').style.top = $('#depth b').style.top = y; $('#depth b').textContent = h.toFixed(1) + 'm'; const c = $('#charge'), v = d.phase === 'charge' ? press01(d.charge) : 0; c.classList.toggle('on', d.phase === 'charge'); c.classList.toggle('peak', v > .93); (c.firstElementChild as HTMLElement).style.width = v * 100 + '%'; tip(); }
function loop(now: number) {
  const real = last ? (now - last) / 1000 : 0; last = now; if (!manual) { advance(real); if (real) { times.push(real); if (times.length > 600) times.shift(); if (save.quality === 'auto' && !paused) { sum60 += real; if (++slowN === 90) { if (sum60 / 90 > 1 / 48 && scale > .55) { scale *= .82; stage.shrink(scale, innerWidth, innerHeight); } slowN = 0; sum60 = 0; } } } }
}

// 조작 -----------------------------------------------------------
const trail: string[] = []; const say = (s: string) => { trail.push(s); if (trail.length > 8) trail.shift(); $('#keys').textContent = trail.join(' '); };
const live = () => mode === 'play' && !paused && !document.querySelector('dialog[open]');
function press(k: Btn | 'S') { if (!live()) return; if (k === 'S') { if (d.phase === 'under') { if (shownResult) ready(); return; } spaceDown(d); return; } if (d.phase !== 'air') return; button(d, k, save.easy); say(touch ? WORD[k] : keyName(save.keys[k])); trail.push('  '); }
function release(k: Btn | 'S') { if (k === 'S' && live()) spaceUp(d); }
function dir(x: Dir, on: boolean) { if (!on) return dirUp(d, x); if (!live()) return; dirDown(d, x); if (d.phase === 'air') say(ARROW[x]); }
const DIRS: Record<string, Dir> = { ArrowUp: 'u', ArrowDown: 'd', ArrowLeft: 'l', ArrowRight: 'r', KeyW: 'u', KeyS: 'd', KeyA: 'l', KeyD: 'r' }; let binding: Btn | 'S' | null = null;
addEventListener('keydown', e => {
  if (binding) { e.preventDefault(); const taken = e.code in DIRS || e.code === 'Escape' || e.code === 'Tab' || (Object.keys(save.keys) as (Btn | 'S')[]).some(k => k !== binding && save.keys[k] === e.code); if (!taken) { save.keys[binding] = e.code; keep(); } binding = null; paint(); return; }
  if (document.querySelector('dialog[open]') || mode !== 'play' || e.ctrlKey || e.metaKey || e.altKey) return; if (e.code === 'Escape') { pause(true); return; } const k = (Object.keys(save.keys) as (Btn | 'S')[]).find(k => save.keys[k] === e.code), x = DIRS[e.code]; if (!k && !x) return; if (shownResult && k !== 'S') return; e.preventDefault(); if (e.repeat) return; if (k) press(k); else dir(x, true);
});
addEventListener('keyup', e => { const k = (Object.keys(save.keys) as (Btn | 'S')[]).find(k => save.keys[k] === e.code); if (k) release(k); else if (DIRS[e.code]) dir(DIRS[e.code], false); });
function pause(on: boolean) { if (mode !== 'play' || shownResult || paused === on) return; if (on) { d.held = []; if (d.phase === 'charge') d.phase = 'ready'; paused = true; if (!$<HTMLDialogElement>('#stop').open) $<HTMLDialogElement>('#stop').showModal(); } else { paused = false; last = 0; } }
addEventListener('blur', () => { d.held = []; pause(true); }); document.addEventListener('visibilitychange', () => { if (document.hidden) pause(true); else last = 0; });
$<HTMLDialogElement>('#stop').addEventListener('close', () => { const home = $<HTMLDialogElement>('#stop').returnValue === 'home'; $<HTMLDialogElement>('#stop').returnValue = ''; pause(false); if (home) title(); }); $('#pause').onclick = () => pause(true);
// 폰: 왼쪽은 이어서 밀기, 오른쪽은 단추
{ const pad = $('#pad'), ring = pad.firstElementChild as HTMLElement; let id = -1, ax = 0, ay = 0, now: Dir | null = null; const end = (e: PointerEvent) => { if (e.pointerId !== id) return; id = -1; if (now) dir(now, false); now = null; pad.classList.remove('on'); };
  pad.addEventListener('pointerdown', e => { if (id >= 0) return; id = e.pointerId; pad.setPointerCapture(id); ax = e.clientX; ay = e.clientY; ring.style.left = ax + 'px'; ring.style.top = ay + 'px'; pad.classList.add('on'); });
  pad.addEventListener('pointermove', e => { if (e.pointerId !== id) return; const x = e.clientX - ax, y = e.clientY - ay; if (Math.hypot(x, y) < 22) return; const n: Dir = Math.abs(x) > Math.abs(y) ? (x > 0 ? 'r' : 'l') : y > 0 ? 'd' : 'u'; ax = e.clientX; ay = e.clientY; if (n === now) return; if (now) dir(now, false); now = n; dir(n, true); }); pad.addEventListener('pointerup', end); pad.addEventListener('pointercancel', end);
  for (const b of document.querySelectorAll<HTMLElement>('#touch button')) { const k = b.dataset.k as Btn | 'S'; b.addEventListener('pointerdown', e => { e.preventDefault(); b.classList.add('on'); press(k); }); for (const n of ['pointerup', 'pointercancel', 'pointerleave']) b.addEventListener(n, () => { if (b.classList.contains('on')) { b.classList.remove('on'); release(k); } }); } }
// 메뉴
function paint() {
  $('#who span').textContent = save.who === 'm' ? '남' : '여'; $('#book tbody').innerHTML = MOVES.map(m => `<tr><td><kbd>${cmdText(m)}</kbd></td><td>${m.name}${m.note ? `<small>${m.note}</small>` : ''}</td><td>${m.pts || ''}</td></tr>`).join(''); $('#moves').innerHTML = MOVES.map(m => `<li><kbd>${cmdText(m)}</kbd>${m.name}</li>`).join('');
  $<HTMLInputElement>('#easy').checked = save.easy; $<HTMLInputElement>('#calm').checked = save.calm; $<HTMLInputElement>('#vol').value = String(save.vol); $<HTMLSelectElement>('#quality').value = save.quality; for (const b of document.querySelectorAll<HTMLElement>('[data-bind]')) { b.classList.toggle('wait', binding === b.dataset.bind); b.querySelector('kbd')!.textContent = binding === b.dataset.bind ? '누르세요' : keyName(save.keys[b.dataset.bind as 'J']); }
}
$('#start').onclick = () => { snd.start(); ready(); ($('#start') as HTMLElement).blur(); }; $('#again').onclick = () => ready(); $('#home').onclick = () => title(); $('#who').onclick = () => { save.who = save.who === 'm' ? 'f' : 'm'; keep(); stage.who(save.who); stage.diver.snap('stand'); paint(); };
for (const b of document.querySelectorAll<HTMLElement>('[data-open]')) b.onclick = () => { paint(); $<HTMLDialogElement>('#' + b.dataset.open).showModal(); }; for (const b of document.querySelectorAll<HTMLElement>('[data-bind]')) b.onclick = () => { binding = b.dataset.bind as Btn | 'S'; paint(); }; $('#set').addEventListener('close', () => { binding = null; });
$('#easy').onchange = e => { save.easy = (e.target as HTMLInputElement).checked; keep(); paint(); }; $('#calm').onchange = e => { save.calm = (e.target as HTMLInputElement).checked; keep(); }; $('#vol').oninput = e => { save.vol = +(e.target as HTMLInputElement).value; snd.volume(save.vol); keep(); }; $('#quality').onchange = e => { save.quality = (e.target as HTMLSelectElement).value as Save['quality']; keep(); location.reload(); };

// 시작 -----------------------------------------------------------
let manual = false; const WARM: [[number, number, number], [number, number, number]][] = [[[-3.7, 29.1, 2], [2.2, 27.4, -.6]], [[2, 17, 7], [2, 16, 0]], [[1.5, .7, 6], [1.5, .5, 0]], [[1.5, -1.7, 5], [1.5, -1.5, 0]], [[7.4, 27.5, 6.4], [-2.2, 26.9, 0]]];
async function boot() {
  const r = new THREE.WebGPURenderer({ canvas: $<HTMLCanvasElement>('#view'), antialias: false, forceWebGL: qs.has('gl') }); await r.init(); r.toneMapping = THREE.AgXToneMapping; r.toneMappingExposure = 1.3; r.shadowMap.enabled = true;
  const gpu = (r.backend as any).isWebGPUBackend === true, want = (qs.get('q') as 'high' | null) ?? save.quality, q = want in QUALITY ? want as 'high' : touch ? 'low' : gpu ? 'high' : 'mid'; stage = new Stage(r, QUALITY[q]); await stage.load(f => { ($('#load b') as HTMLElement).style.width = f * 100 + '%'; }); await document.fonts.load('600 40px "IBM Plex Sans KR"', '최고 기록밤의수영장').catch(() => {});
  stage.who(save.who); const size = () => stage.size(innerWidth, innerHeight); size(); addEventListener('resize', size); paint(); title();
  // 첫 다이빙에서 멈칫하지 않게 물보라까지 한 번 그려 둔다
  stage.splash.fire(0, 0, .001, false); $('#fade').classList.remove('off'); $('#hud').style.opacity = '.01'; show('#hud', true); $('#hud').className = 'air'; $('#name').innerHTML = MOVES.map(m => m.name).join('') + '펴기<em>딱 맞춤</em>'; $('#keys').textContent = '↑↓←→JKL회전비틀기자세'; $('#sum').innerHTML = '0123456789,<b>×.</b>'; const hid: THREE.Object3D[] = []; stage.scene.traverse(o => { if (o.frustumCulled) { o.frustumCulled = false; hid.push(o); } }); for (const [a, b] of WARM) { stage.cam.position.set(...a); stage.cam.lookAt(...b); for (let i = 0; i < 2; i++) { stage.frame(.016, pos.set(0, a[1] < 0 ? -1 : 5, 0), 0, false); await (r.backend as any).device?.queue.onSubmittedWorkDone(); await new Promise(f => setTimeout(f, 20)); } } for (const o of hid) o.frustumCulled = true; $('#hud').style.opacity = ''; stage.splash.off(); title(); show('#load', false); fadeIn(); last = 0; r.setAnimationLoop(loop);
  (window as any).game = { gpu, q, get: () => ({ mode, phase: d.phase, airT: d.airT, air: d.air, tilt: d.tilt, tiltV: d.tiltV, done: d.done, busy: !!d.cur, held: d.held, mult: d.mult, grade: d.grade, uT, shown: shownResult, y: pos.y, best: save.best, pose: lastPose, paused, eye: eye.toArray(), scale }), times, dive: () => d, manual: (on: boolean) => { manual = on; last = 0; }, tick: (dt: number) => advance(dt), info: () => r.info.render };
}
boot().catch(e => { console.error(e); $('#load').innerHTML = '<p>화면을 열지 못했습니다. 브라우저를 최신으로 올리거나 다른 브라우저로 열어 주세요.</p>'; });
