// 만든 몸과 절벽, 하늘을 줄여 src/public 에 둔다. 실행: node src/tools/pack.mjs {body|cliff|sky, 없으면 전부}
import { NodeIO } from '@gltf-transform/core'; import { ALL_EXTENSIONS } from '@gltf-transform/extensions'; import { dedup, prune, weld, meshopt, textureCompress, quantize } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer'; import sharp from 'sharp'; import fs from 'node:fs';
await MeshoptEncoder.ready; await MeshoptDecoder.ready; const OUT = 'src/public/', what = process.argv[2]; fs.mkdirSync(OUT + 'tex', { recursive: true });
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder }), jobs = [], size = f => console.log(f, Math.round(fs.statSync(OUT + f).size / 1024), 'KB');
if (!what || what === 'body') for (const k of ['m', 'f']) jobs.push((async () => {
  const d = await io.read(`data/gen/swim_${k}.glb`); await d.transform(dedup(), prune(), weld(), textureCompress({ encoder: sharp, targetFormat: 'webp', quality: 86, resize: [2048, 2048] }), meshopt({ encoder: MeshoptEncoder, level: 'medium', quantizePosition: 16, quantizeTexcoord: 14 }));
  await io.write(`${OUT}swim_${k}.glb`, d); size(`swim_${k}.glb`);
})());
if (!what || what === 'cliff') {
  // dedup 을 쓰면 그림 없는 재질 넷이 하나로 합쳐져 모든 바위에 같은 그림이 입혀진다
  jobs.push((async () => { const d = await io.read('data/gen/cliff.glb'); await d.transform(weld(), meshopt({ encoder: MeshoptEncoder, level: 'medium', quantizePosition: 16, quantizeTexcoord: 14 })); await io.write(OUT + 'cliff.glb', d); size('cliff.glb'); })());
  for (const [a, n] of [['coastal_cliff_02', 'coast'], ['mountainside', 'mount'], ['namaqualand_cliff_02', 'ledge'], ['namaqualand_cliff_01', 'shore']]) for (const [m, w, q] of [['diff', 2048, 80], ['nor_gl', n === 'shore' ? 1024 : 2048, 78]]) jobs.push(sharp(`data/raw/cliff/${a}/textures/${a}_${m}_2k.jpg`).resize(w).webp({ quality: q }).toFile(`${OUT}tex/${n}_${m.slice(0, 3)}.webp`).then(() => size(`tex/${n}_${m.slice(0, 3)}.webp`)));
}
if (!what || what === 'sky') { // 하늘은 수평선 위만. 밝기는 제곱근으로 눌러 담는다(풀 때 v*v*6)
  jobs.push(fs.promises.copyFile('data/raw/hdri/umhlanga_sunrise_1k.hdr', OUT + 'tex/sky.hdr').then(() => size('tex/sky.hdr')));
  jobs.push((async () => { const { d, w, h } = hdr(fs.readFileSync('data/raw/hdri/umhlanga_sunrise_4k.hdr')), H = Math.round(h * .53), o = Buffer.alloc(w * H * 3); let best = 0, at = 0; for (let i = 0; i < w * H; i++) { const l = d[i * 3] + d[i * 3 + 1] + d[i * 3 + 2]; if (l > best) { best = l; at = i; } for (let c = 0; c < 3; c++) o[i * 3 + c] = Math.min(255, Math.round(Math.sqrt(d[i * 3 + c] / 6) * 255)); }
    console.log('해 자리 u', (at % w / w).toFixed(4), '높이', (90 - Math.floor(at / w) / h * 180).toFixed(1) + '도', '밝기', best | 0); await sharp(o, { raw: { width: w, height: H, channels: 3 } }).webp({ quality: 84 }).toFile(OUT + 'tex/sky.webp'); size('tex/sky.webp'); })());
}
await Promise.all(jobs);
function hdr(b) { // Radiance RGBE
  let p = b.indexOf('\n\n') + 2, e = b.indexOf('\n', p); const [, h, , w] = b.toString('latin1', p, e).split(' ').map(Number), d = new Float32Array(w * h * 3), row = new Uint8Array(w * 4); p = e + 1;
  for (let y = 0; y < h; y++) { p += 4; for (let c = 0; c < 4; c++) for (let x = 0; x < w;) { let n = b[p++]; if (n > 128) { const v = b[p++]; n -= 128; while (n--) row[x++ * 4 + c] = v; } else while (n--) row[x++ * 4 + c] = b[p++]; } for (let x = 0; x < w; x++) { const f = row[x * 4 + 3] ? 2 ** (row[x * 4 + 3] - 136) : 0; for (let c = 0; c < 3; c++) d[(y * w + x) * 3 + c] = row[x * 4 + c] * f; } }
  return { d, w, h };
}
