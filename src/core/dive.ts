import { match, move, type Btn, type Dir, type Move, type Tap } from './moves.ts';

export const STEP = 1 / 120;
export const AIR = 6.5, PLATFORM = 27, CONTACT = 1.15; // 몸 가운데가 이 높이일 때 손끝이나 발끝이 물에 닿는다
export const OPEN_TIME = .35, LINK = .15, CHARGE = .9;
const RISE = 3.1, START = PLATFORM + 1;
export type Grade = 'perfect' | 'clean' | 'fair' | 'splash' | 'flop';
export const GRADES: Record<Grade, { name: string; mult: number; max: number }> = {
  perfect: { name: '완벽', mult: 1.5, max: 4 }, clean: { name: '깨끗', mult: 1.2, max: 10 }, fair: { name: '보통', mult: 1, max: 20 },
  splash: { name: '튐', mult: .6, max: 35 }, flop: { name: '배치기', mult: .2, max: 180 },
};
export const HEAD_BONUS = .2; // 머리부터 들어가면 이어하기 배수에 더한다
export type Phase = 'ready' | 'charge' | 'air' | 'open' | 'under';
export interface Done { id: string; name: string; pts: number; linked: boolean }
export type Ev = { k: 'charge' } | { k: 'jump'; q: number } | { k: 'move'; m: Move; linked: boolean; pts: number } | { k: 'open' } | { k: 'enter'; grade: Grade };
export interface Dive {
  t: number; phase: Phase; charge: number; bonus: number; air: number; airT: number; y: number; vy: number; g: number;
  flips: number; twists: number; from: { flips: number; twists: number };
  cur: { m: Move; t: number; dur: number } | null; next: { m: Move; linked: boolean } | null; wantOpen: boolean; openT: number;
  tilt: number; tiltV: number; lean: -1 | 0 | 1; quick: boolean; stops: number; dirn: number;
  taps: Tap[]; held: Dir[]; done: Done[]; mult: number; grade: Grade | null; ev: Ev[];
}
export const newDive = (): Dive => ({
  t: 0, phase: 'ready', charge: 0, bonus: 0, air: AIR, airT: 0, y: START, vy: 0, g: 0, flips: 0, twists: 0, from: { flips: 0, twists: 0 },
  cur: null, next: null, wantOpen: false, openT: 0, tilt: 0, tiltV: 0, lean: 0, quick: false, stops: 0, dirn: 1,
  taps: [], held: [], done: [], mult: 1, grade: null, ev: [],
});

/** 발판이 가장 눌렸을 때 1, 가장 올라왔을 때 0 */
export const press01 = (t: number) => (1 - Math.cos(2 * Math.PI * t / CHARGE)) / 2;

export function dirDown(d: Dive, dir: Dir) {
  d.held = [...d.held.filter(x => x !== dir), dir];
  if (d.phase === 'open') { if (dir === 'l' || dir === 'r') d.tiltV += dir === 'l' ? -.16 : .16; return; }
  d.taps = [...d.taps.slice(-7), { dir, t: d.t }];
}
export function dirUp(d: Dive, dir: Dir) { d.held = d.held.filter(x => x !== dir); }

export function button(d: Dive, btn: Btn, easy = false): Move | null {
  if (d.phase !== 'air' || d.wantOpen) return null;
  const m = match(d.taps, btn, d.t, d.held.at(-1) ?? null, easy);
  if (!m) return null;
  d.taps = [];
  if (!d.cur) begin(d, m, false);
  else d.next = { m, linked: d.cur.dur - d.cur.t <= LINK };
  return m;
}
export function spaceDown(d: Dive) {
  if (d.phase === 'ready') { d.phase = 'charge'; d.charge = 0; d.ev.push({ k: 'charge' }); }
  else if (d.phase === 'air' && !d.wantOpen) { d.wantOpen = true; d.next = null; if (!d.cur) open(d); }
}
export function spaceUp(d: Dive) {
  if (d.phase !== 'charge') return;
  const off = (1 - press01(d.charge)) * .5; // 0 이 딱 맞춤
  d.bonus = .1 * Math.max(0, 1 - off / .3);
  d.air = AIR * (1 + d.bonus); d.vy = RISE; d.g = 2 * (START - CONTACT + RISE * d.air) / d.air ** 2;
  d.phase = 'air'; d.airT = 0; d.taps = []; d.ev.push({ k: 'jump', q: d.bonus * 10 });
}
function begin(d: Dive, m: Move, linked: boolean) {
  const dur = m.time * (m.turns && d.quick ? .75 : 1);
  if (m.turns) { d.quick = false; d.dirn = Math.sign(m.turns); }
  if (m.id === 'tuck') d.quick = true; else if (!m.turns) d.quick = false;
  if (m.id === 'stop') d.stops++;
  const same = d.done.filter(x => x.id === m.id).length, pts = m.pts * [1, .5, .25][Math.min(2, same)];
  if (d.done.length) d.mult += .1 + (linked ? .05 : 0);
  d.done.push({ id: m.id, name: m.name, pts, linked });
  d.from = { flips: d.flips, twists: d.twists }; d.cur = { m, t: 0, dur }; d.ev.push({ k: 'move', m, linked, pts });
}
function open(d: Dive) {
  const n = d.done.filter(x => move(x.id).turns || move(x.id).twist).length;
  d.phase = 'open'; d.openT = 0; d.tiltV = d.dirn * (d.done.at(-1)?.id === 'stop' ? .04 : .1 + .035 * n); d.ev.push({ k: 'open' });
}
export const headFirst = (d: Dive) => Math.abs(Math.round(d.flips * 2)) % 2 === 1;
export const degrees = (d: Dive) => Math.abs(d.tilt) * 180 / Math.PI;

export function step(d: Dive) {
  d.t += STEP;
  if (d.phase === 'charge') { d.charge += STEP; return; }
  if (d.phase !== 'air' && d.phase !== 'open') return;
  d.airT += STEP; d.y = START + RISE * d.airT - d.g * d.airT ** 2 / 2; d.vy = RISE - d.g * d.airT;
  if (d.cur) {
    const c = d.cur; c.t += STEP;
    const p = Math.min(1, c.t / c.dur);
    const e = p + (p * p * (3 - 2 * p) - p) * .5; // 웅크리면 빨라지고 펴면 느려진다
    d.flips = d.from.flips + c.m.turns * e; d.twists = d.from.twists + c.m.twist * e;
    if (p === 1) {
      const over = c.t - c.dur; d.cur = null;
      if (d.wantOpen) open(d);
      else if (d.next) { const n = d.next; d.next = null; begin(d, n.m, n.linked); d.cur!.t = over; }
    }
  }
  if (d.phase === 'open') {
    d.openT += STEP;
    const hold = d.held.includes('l') === d.held.includes('r') ? 0 : d.held.includes('l') ? -1 : 1;
    d.tiltV += (d.tilt * .8 + hold * 1.1) * STEP; d.tilt += d.tiltV * STEP;
    d.tilt = Math.max(-1.5, Math.min(1.5, d.tilt));
  }
  if (d.airT >= d.air) {
    const a = degrees(d);
    d.grade = d.phase !== 'open' || d.openT < OPEN_TIME ? 'flop' : (Object.keys(GRADES) as Grade[]).find(k => a <= GRADES[k].max)!;
    d.phase = 'under'; d.ev.push({ k: 'enter', grade: d.grade });
  }
}

export interface Result { base: number; mult: number; head: boolean; grade: Grade; entry: number; score: number; angle: number }
export function result(d: Dive): Result {
  const grade = d.grade ?? 'flop', base = d.done.reduce((s, x) => s + x.pts, 0), head = grade !== 'flop' && headFirst(d);
  const mult = d.mult + (head ? HEAD_BONUS : 0), entry = GRADES[grade].mult;
  return { base, mult, head, grade, entry, score: Math.round(base * mult * entry), angle: degrees(d) };
}
