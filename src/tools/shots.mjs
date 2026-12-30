// 장면 사진. 시간을 손으로 넘겨 늘 같은 순간을 찍는다. node src/tools/shots.mjs {묶음: a,b,...} {가로x세로} {주소 뒤에 붙일 것} → data/shots/{크기}-{이름}.jpg
import puppeteer from 'puppeteer-core'; import sharp from 'sharp';
const [sets = 'title,front,head,flop', size = '1600x900', extra = ''] = process.argv.slice(2), [W, H] = size.split('x').map(Number), phone = Math.min(W, H) < 500;
// [시각(초, 뛴 뒤부터), 할 일]. shot 은 사진 이름.
const S = {
  title: [['title', 'shot']],
  front: [[0, 'ready'], [0, 'charge'], [.2, 'shot leap'], [.3, 'd r J'], [.95, 'shot tuck'], [1.6, 'r K'], [2.05, 'shot twist'], [2.4, 'd J'], [2.65, 'shot pike'], [3.6, 'shot swan'], [4.6, 'S'], [5.4, 'shot open'], ['e', .12, 'shot hit'], ['e', .45, 'shot splash'], ['e', 1.1, 'shot under'], ['e', 1.6, 'shot result']],
  head: [[0, 'charge'], [.1, 'd J'], [4.9, 'S'], [5.7, 'shot'], ['e', .06, 'shot hit'], ['e', .3, 'shot ring'], ['e', 1.0, 'shot under']],
  perfect: [[0, 'charge'], [.1, 'r J'], [1, 'd J'], [5, 'S'], ['e', .05, 'shot hit'], ['e', .2, 'shot ring'], ['e', .45, 'shot rip'], ['e', 1.0, 'shot under']],
  flop: [[0, 'charge'], [.1, 'l J'], ['e', .1, 'shot hit'], ['e', .35, 'shot up'], ['e', .7, 'shot late']],
};
await Promise.all(sets.split(',').map(async set => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: 'new', args: ['--enable-unsafe-webgpu', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] });
  try { const p = await b.newPage(), err = []; p.on('pageerror', x => err.push(x.message)); p.on('console', m => /error|warn/.test(m.type()) && err.push(m.text().slice(0, 700))); await p.setViewport({ width: W, height: H, deviceScaleFactor: phone ? 2 : 1, isMobile: phone, hasTouch: phone });
    await p.goto('http://localhost:5178/' + extra); await p.waitForFunction('window.game', { timeout: 45000, polling: 200 }).catch(() => {}); if (!await p.evaluate('!!window.game')) { console.log(set, '안 열림', err.slice(0, 6)); await p.screenshot({ path: `data/shots/fail.jpg`, type: 'jpeg' }); return; }
    await p.evaluate('game.manual(true)'); if (process.env.WHO === 'f') await p.click('#who'); const shot = async n => { if (process.env.LOG) console.log(set, n, await p.evaluate(() => { const g = game.dive(); return [g.airT.toFixed(2), g.phase, g.cur?.m.id, g.cur?.t.toFixed(2), g.tilt.toFixed(2)].join(' '); })); return snap(n); }, snap = n => p.evaluate('new Promise(f=>setTimeout(f,200))').then(() => p.screenshot({ path: `data/shots/${size}-${set}${n ? '-' + n : ''}.jpg`, type: 'jpeg', quality: 88 }));
    const tick = s => p.evaluate(async s => { for (let i = 0; i < Math.round(s * 60); i++) { game.tick(1 / 60); if (i % 6 === 5) await new Promise(f => setTimeout(f, 0)); } }, s), K = { u: 'ArrowUp', d: 'ArrowDown', l: 'ArrowLeft', r: 'ArrowRight', J: 'KeyJ', K: 'KeyK', L: 'KeyL', S: 'Space' }; let t = 0, left = false;
    if (set === 'title') { await tick(.5); await shot(''); } else { await p.evaluate(() => document.querySelector('#start').click()); await tick(.4);
      for (const a of S[set]) { const end = a[0] === 'e', at = end ? a[1] : a[0], what = end ? a[2] : a[1];
        if (what === 'ready') { await shot('ready'); continue; } if (what === 'charge') { await p.keyboard.down('Space'); await tick(.45); await shot('charge'); await p.keyboard.up('Space'); continue; }
        if (end && !left) { await p.evaluate(async set => { for (let i = 0; i < 600 && game.get().phase !== 'under'; i++) { if (set === 'perfect') game.dive().tilt = game.dive().tiltV = 0; game.tick(1 / 60); if (i % 6 === 5) await new Promise(f => setTimeout(f, 0)); } }, set); left = true; }
        if (end) await p.evaluate(async u => { for (let i = 0; i < 400 && game.get().uT < u; i++) { game.tick(1 / 60); if (i % 6 === 5) await new Promise(f => setTimeout(f, 0)); } }, at); else if (at > t) { await tick(at - t); t = at; }
        if (what.startsWith('shot')) await shot(what.slice(5)); else for (const k of what.split(' ')) await p.keyboard.press(K[k]); } }
    console.log(set, JSON.stringify(await p.evaluate(() => { const g = game.get(); return { gpu: game.gpu, q: game.q, grade: g.grade, tilt: +g.tilt.toFixed(2), done: g.done.length, tri: game.info().triangles }; })), [...new Set(err)].slice(0, 4)); } finally { await b.close(); }
}));
