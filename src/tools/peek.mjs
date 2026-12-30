// 자세 사진: node src/tools/peek.mjs {이름=주소 뒤 물음표부터} ... → data/shots/peek-{이름}.jpg. 창을 따로 띄워 같이 찍는다.
import puppeteer from 'puppeteer-core';
await Promise.all(process.argv.slice(2).map(async a => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: 'new', args: ['--enable-unsafe-webgpu', '--enable-gpu', '--ignore-gpu-blocklist'] });
  try { const i = a.indexOf('='), n = a.slice(0, i), p = await b.newPage(), e = []; p.on('pageerror', x => e.push(x.message)); p.on('console', m => /error|warn/.test(m.type()) && e.push(m.text())); await p.setViewport({ width: 1500, height: 700 });
    await p.goto('http://localhost:5178/peek.html' + a.slice(i + 1)); await p.waitForFunction('window.ready', { timeout: 30000, polling: 200 }).catch(() => e.push('시간 넘김')); console.log(n, await p.evaluate('window.ready'), [...new Set(e)].slice(0, 5)); await p.screenshot({ path: `data/shots/peek-${n}.jpg`, type: 'jpeg', quality: 85 }); } finally { await b.close(); }
}));
