import { expect, test } from 'vitest';
import { match, MOVES, type Dir, type Tap } from './moves.ts';
import { AIR, button, dirDown, dirUp, headFirst, newDive, result, spaceDown, spaceUp, step, STEP, type Dive } from './dive.ts';

const taps = (s: string, gap = .1): Tap[] => [...s].map((c, i) => ({ dir: c as Dir, t: i * gap }));
const run = (d: Dive, s: number) => { for (let i = 0; i < Math.round(s / STEP); i++) step(d); };
const jump = (charge = .45) => { const d = newDive(); spaceDown(d); run(d, charge); spaceUp(d); return d; };
const cmd = (d: Dive, s: string, b: 'J' | 'K' | 'L') => { for (const c of s) { dirDown(d, c as Dir); dirUp(d, c as Dir); } return button(d, b); };
const land = (d: Dive) => { while (d.phase !== 'under') step(d); return result(d); };

test('커맨드와 쉬운 입력이 서로 겹치지 않는다', () => {
  expect(new Set(MOVES.map(m => m.cmd.join('') + m.btn)).size).toBe(10);
  expect(new Set(MOVES.map(m => m.easy.join(''))).size).toBe(10);
  for (const m of MOVES) expect(match([{ dir: m.easy[0], t: 0 }], m.easy[1], .1, null, true)).toBe(m);
});
test('가장 긴 커맨드가 이기고 뒤쪽이 맞으면 짧은 기술이 나간다', () => {
  expect(match(taps('dr'), 'J', .2)?.id).toBe('front2');
  expect(match(taps('rr'), 'J', .2)?.id).toBe('front');
  expect(match(taps('ud'), 'J', .2)?.id).toBe('half');
  expect(match(taps('u'), 'J', .2)).toBeNull();
});
test('0.6초가 지난 방향은 안 쓰지만 누르고 있으면 쓴다', () => {
  expect(match(taps('r'), 'J', .61)).toBeNull();
  expect(match(taps('r'), 'J', 2, 'r')?.id).toBe('front');
  expect(match(taps('dr', .5), 'J', .7)?.id).toBe('front');
});
test('도약을 딱 맞추면 공중 시간이 10% 길다', () => {
  expect(jump(.45).air).toBeCloseTo(AIR * 1.1, 2);
  expect(jump(.9).air).toBeCloseTo(AIR, 2);
});
test('되풀이하면 점수가 절반, 4분의 1', () => {
  const d = jump(); for (let i = 0; i < 4; i++) { cmd(d, 'r', 'J'); run(d, .65); }
  expect(d.done.map(x => x.pts)).toEqual([100, 50, 25, 25]); expect(d.mult).toBeCloseTo(1.3);
});
test('끝나기 0.15초 안에 넣어야 딱 맞춰 잇기', () => {
  const a = jump(); cmd(a, 'r', 'J'); run(a, .75); cmd(a, 'l', 'J'); run(a, .2); expect(a.mult).toBeCloseTo(1.15);
  const b = jump(); cmd(b, 'r', 'J'); run(b, .4); cmd(b, 'l', 'J'); run(b, .6); expect(b.mult).toBeCloseTo(1.1); expect(b.done.length).toBe(2);
});
test('무릎 안기 뒤의 회전만 25% 짧다', () => {
  const d = jump(); cmd(d, 'd', 'L'); run(d, .31); cmd(d, 'dr', 'J'); expect(d.cur!.dur).toBeCloseTo(1.05); run(d, 1.1); cmd(d, 'l', 'J'); expect(d.cur!.dur).toBeCloseTo(.85);
});
test('입수 등급 경계', () => {
  for (const [deg, g] of [[3.9, 'perfect'], [9.9, 'clean'], [19.9, 'fair'], [34.9, 'splash'], [36, 'flop']] as const) {
    const d = jump(); spaceDown(d); while (d.airT < d.air - STEP * 1.5) step(d); d.tilt = deg * Math.PI / 180; d.tiltV = 0; expect(land(d).grade).toBe(g);
  }
});
test('안 펴거나 덜 펴면 배치기', () => {
  expect(land(jump()).grade).toBe('flop');
  const d = jump(); run(d, d.air - .3); spaceDown(d); expect(land(d).grade).toBe('flop');
});
test('기술 도중에 펴면 그 기술이 끝난 뒤에 펴지고 새 기술은 안 받는다', () => {
  const d = jump(); cmd(d, 'dr', 'J'); run(d, .3); spaceDown(d); expect(d.phase).toBe('air'); expect(cmd(d, 'r', 'J')).toBeNull(); run(d, 1.15); expect(d.phase).toBe('open'); expect(d.flips).toBeCloseTo(2);
});
test('반 바퀴를 넣으면 머리부터, 배수 +0.2', () => {
  const d = jump(); cmd(d, 'd', 'J'); run(d, 5.6); spaceDown(d); const r = land(d); expect(headFirst(d)).toBe(true); expect(r.head).toBe(true); expect(r.mult).toBeCloseTo(1.2);
});
test('몸은 그냥 두면 기울고, 짧게 눌러 바로 세울 수 있다', () => {
  const play = (fix: boolean, open: number) => { const d = jump(); for (const [c, b] of [['dr', 'J'], ['r', 'K'], ['d', 'J']] as const) { cmd(d, c, b); run(d, 1.42); } while (d.air - d.airT > open) step(d); spaceDown(d);
    while (d.phase !== 'under') { step(d); if (fix && Math.round(d.t / STEP) % 24 === 0 && Math.abs(d.tilt + d.tiltV * .3) > .03) { const k = d.tilt + d.tiltV * .3 > 0 ? 'l' : 'r'; dirDown(d, k); dirUp(d, k); } } return result(d).angle; };
  expect(play(false, .8)).toBeGreaterThan(10); expect(play(true, .8)).toBeLessThan(6);
});
