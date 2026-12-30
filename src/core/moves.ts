export type Dir = 'u' | 'd' | 'l' | 'r';
export type Btn = 'J' | 'K' | 'L';
/** turns: 앞으로 도는 바퀴 수(뒤로는 음수), twist: 비트는 바퀴 수(오른쪽이 양수) */
export interface Move { id: string; name: string; cmd: Dir[]; btn: Btn; time: number; pts: number; turns: number; twist: number; easy: [Dir, Btn]; note?: string }

export const MOVES: Move[] = [
  { id: 'front', name: '앞돌기', cmd: ['r'], btn: 'J', time: 0.85, pts: 100, turns: 1, twist: 0, easy: ['r', 'J'] },
  { id: 'back', name: '뒤돌기', cmd: ['l'], btn: 'J', time: 0.85, pts: 100, turns: -1, twist: 0, easy: ['l', 'J'] },
  { id: 'half', name: '반 바퀴', cmd: ['d'], btn: 'J', time: 0.5, pts: 50, turns: .5, twist: 0, easy: ['d', 'J'], note: '머리와 발이 뒤집힌다' },
  { id: 'front2', name: '앞 두 바퀴', cmd: ['d', 'r'], btn: 'J', time: 1.4, pts: 220, turns: 2, twist: 0, easy: ['u', 'J'] },
  { id: 'back2', name: '뒤 두 바퀴', cmd: ['d', 'l'], btn: 'J', time: 1.4, pts: 220, turns: -2, twist: 0, easy: ['u', 'K'] },
  { id: 'thalf', name: '반 비틀기', cmd: ['d'], btn: 'K', time: 0.5, pts: 55, turns: 0, twist: .5, easy: ['d', 'K'] },
  { id: 'tright', name: '오른 비틀기', cmd: ['r'], btn: 'K', time: 0.8, pts: 100, turns: 0, twist: 1, easy: ['r', 'K'] },
  { id: 'tleft', name: '왼 비틀기', cmd: ['l'], btn: 'K', time: 0.8, pts: 100, turns: 0, twist: -1, easy: ['l', 'K'] },
  { id: 'tuck', name: '무릎 안기', cmd: ['d'], btn: 'L', time: 0.3, pts: 0, turns: 0, twist: 0, easy: ['d', 'L'], note: '다음 회전 시간 25% 짧게' },
  { id: 'stop', name: '멈춤', cmd: ['l'], btn: 'L', time: 0.55, pts: 30, turns: 0, twist: 0, easy: ['l', 'L'], note: '남은 회전을 없애 입수가 쉬워진다' },
];
export const move = (id: string) => MOVES.find(m => m.id === id)!;

export const WINDOW = .6;
export interface Tap { dir: Dir; t: number }

/** 마지막에 누른 방향들과 맞는 가장 긴 커맨드. held 는 지금 누르고 있는 방향. */
export function match(taps: Tap[], btn: Btn, now: number, held: Dir | null = null, easy = false): Move | null {
  const recent = taps.filter(p => now - p.t <= WINDOW).map(p => p.dir);
  if (!recent.length && held) recent.push(held);
  if (easy) return MOVES.find(m => m.easy[1] === btn && m.easy[0] === recent.at(-1)) ?? null;
  return MOVES.filter(m => m.btn === btn && m.cmd.length <= recent.length && m.cmd.every((c, i) => c === recent[recent.length - m.cmd.length + i]))
    .sort((a, b) => b.cmd.length - a.cmd.length)[0] ?? null;
}
