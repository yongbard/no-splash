/** 소리는 모두 코드로 만든다 */
export class Sound {
  private c: AudioContext | null = null; private out!: GainNode; private bed!: GainNode; private low!: BiquadFilterNode; private wind!: GainNode; private windF!: BiquadFilterNode; private noise!: AudioBuffer; vol = .7;
  start() {
    if (this.c) { void this.c.resume(); return; } try { this.c = new AudioContext(); } catch { return; } const c = this.c; this.out = c.createGain(); this.out.gain.value = this.vol; this.out.connect(c.destination); this.low = c.createBiquadFilter(); this.low.type = 'lowpass'; this.low.frequency.value = 18000; this.bed = c.createGain(); this.low.connect(this.bed).connect(this.out);
    this.noise = c.createBuffer(1, c.sampleRate * 3, c.sampleRate); const d = this.noise.getChannelData(0); let p = 0; for (let i = 0; i < d.length; i++) { const w = Math.random() * 2 - 1; p = p * .6 + w * .4; d[i] = p; }
    const loop = (f: number, q: number, g: number, type: BiquadFilterType = 'bandpass') => { const s = c.createBufferSource(); s.buffer = this.noise; s.loop = true; s.loopStart = Math.random(); const b = c.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; const a = c.createGain(); a.gain.value = g; s.connect(b).connect(a).connect(this.low); s.start(); return [a, b] as const; };
    loop(180, .5, .05, 'lowpass'); const [lap] = loop(620, 1.4, .012), l = c.createOscillator(), lg = c.createGain(); l.frequency.value = .23; lg.gain.value = .01; l.connect(lg).connect(lap.gain); l.start(); const h = c.createOscillator(), hg = c.createGain(); h.frequency.value = 100; hg.gain.value = .004; h.connect(hg).connect(this.low); h.start(); [this.wind, this.windF] = loop(500, .7, 0);
  }
  volume(v: number) { this.vol = v; if (this.c) this.out.gain.setTargetAtTime(v, this.c.currentTime, .03); }
  /** speed: 떨어지는 빠르기(m/s), hush: 물에 닿기 직전의 고요, under: 물속, still: 멈춤 */
  air(speed: number, hush: boolean, under: boolean, still: boolean) { if (!this.c) return; const t = this.c.currentTime; this.wind.gain.setTargetAtTime(Math.min(.5, speed * speed * .006), t, .06); this.windF.frequency.setTargetAtTime(320 + speed * 95, t, .08); this.low.frequency.setTargetAtTime(under ? 340 : 18000, t, under ? .02 : .2); this.bed.gain.setTargetAtTime(still ? .15 : hush ? 0 : 1, t, hush ? .025 : .12); }
  private burst(f0: number, f1: number, dur: number, g: number, type: BiquadFilterType = 'bandpass', q = 1, at = 0) { const c = this.c; if (!c) return; const t = c.currentTime + at, s = c.createBufferSource(), b = c.createBiquadFilter(), a = c.createGain(); s.buffer = this.noise; b.type = type; b.Q.value = q; b.frequency.setValueAtTime(f0, t); b.frequency.exponentialRampToValueAtTime(f1, t + dur); a.gain.setValueAtTime(.0001, t); a.gain.exponentialRampToValueAtTime(g, t + Math.min(.03, dur * .2)); a.gain.exponentialRampToValueAtTime(.0001, t + dur); s.connect(b).connect(a).connect(this.out); s.start(t, Math.random() * 1.5, dur + .05); }
  private tone(f0: number, f1: number, dur: number, g: number, at = 0, type: OscillatorType = 'sine') { const c = this.c; if (!c) return; const t = c.currentTime + at, o = c.createOscillator(), a = c.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur); a.gain.setValueAtTime(.0001, t); a.gain.exponentialRampToValueAtTime(g, t + .006); a.gain.exponentialRampToValueAtTime(.0001, t + dur); o.connect(a).connect(this.out); o.start(t); o.stop(t + dur + .02); }
  jump() { this.tone(120, 48, .16, .5); this.burst(900, 260, .14, .25, 'lowpass'); }
  move(turns: number, twist: number, dur: number) { const n = Math.max(1, Math.round(Math.abs(turns) + Math.abs(twist))); for (let i = 0; i < n; i++) this.burst(twist ? 900 : 420, twist ? 2300 : 1300, Math.max(.16, dur / n * .8), .28, 'bandpass', 1.3, i * dur / n); }
  link(n: number) { const f = 660 * 2 ** (Math.min(9, n) * 2 / 12); this.tone(f, f, .5, .12); this.tone(f * 2.01, f * 2, .3, .05); }
  open() { this.burst(1600, 500, .2, .16); }
  enter(p: number, slap: boolean) {
    if (slap) { this.burst(2600, 500, .13, 1.4, 'lowpass', .4); this.tone(150, 45, .22, .9); }
    this.tone(330 - p * 90, 95, .09 + p * .07, .5); this.burst(3600, 700, .12 + p * .85, .1 + p * .75, 'lowpass', .5, .01); if (p > .25) this.burst(1800, 5200, .5 + p * .7, p * .16, 'highpass', .4, .28);
    for (let i = 0; i < 9 + p * 14; i++) { const f = 240 + Math.random() * 620; this.tone(f, f * 1.9, .05 + Math.random() * .06, .05 + p * .03, .18 + Math.random() ** 1.5 * 1.7); }
  }
}
