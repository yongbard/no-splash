// 만든 몸과 수영장, 빛 지도, 하늘을 줄여 src/public 에 둔다. 실행: node src/tools/pack.mjs {body|pool|sky, 없으면 전부}
import { NodeIO } from '@gltf-transform/core'; import { ALL_EXTENSIONS } from '@gltf-transform/extensions'; import { dedup, prune, weld, meshopt, textureCompress, quantize } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer'; import sharp from 'sharp'; import fs from 'node:fs';
await MeshoptEncoder.ready; await MeshoptDecoder.ready; const OUT = 'src/public/', what = process.argv[2]; fs.mkdirSync(OUT + 'tex', { recursive: true });
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder }), jobs = [], size = f => console.log(f, Math.round(fs.statSync(OUT + f).size / 1024), 'KB');
if (!what || what === 'body') for (const k of ['m', 'f']) jobs.push((async () => {
  const d = await io.read(`data/gen/diver_${k}.glb`); await d.transform(dedup(), prune(), weld(), textureCompress({ encoder: sharp, targetFormat: 'webp', quality: 88, resize: [2048, 2048] }), meshopt({ encoder: MeshoptEncoder, level: 'medium', quantizePosition: 16, quantizeTexcoord: 14 }));
  await io.write(`${OUT}diver_${k}.glb`, d); size(`diver_${k}.glb`); await sharp(`data/gen/suit_${k}.png`).removeAlpha().greyscale().flip(false).resize(1024).webp({ quality: 80 }).toFile(`${OUT}tex/suit_${k}.webp`); size(`tex/suit_${k}.webp`);
})());
if (!what || what === 'pool') {
  jobs.push((async () => { const d = await io.read('data/gen/pool.glb'); await d.transform(dedup(), weld(), meshopt({ encoder: MeshoptEncoder, level: 'medium', quantizePosition: 16, quantizeTexcoord: 16 })); await io.write(OUT + 'pool.glb', d); size('pool.glb'); })());
  jobs.push((async () => { const b = fs.readFileSync('data/gen/lm.f32'), a = new Float32Array(b.buffer, b.byteOffset, b.length / 4), n = Math.sqrt(a.length / 3), o = Buffer.alloc(a.length); for (let i = 0; i < a.length; i++) o[i] = Math.min(255, Math.round(Math.sqrt(Math.max(0, a[i]) / 8) * 255)); // 제곱근으로 눌러 담는다. 풀 때 v*v*8
    await sharp(o, { raw: { width: n, height: n, channels: 3 } }).webp({ quality: 90 }).toFile(OUT + 'tex/lm.webp'); size('tex/lm.webp'); })());
}
if (!what || what === 'sky') {
  jobs.push(fs.promises.copyFile('data/raw/hdri/golden_bay_1k.hdr', OUT + 'tex/sky.hdr').then(() => size('tex/sky.hdr')));
  for (const t of ['concrete_wall_008', 'anti_skid_tiles', 'long_white_tiles']) for (const m of ['diff', 'nor_gl', 'rough']) if (t !== 'long_white_tiles' || m === 'x') jobs.push(sharp(`data/raw/tex/${t}_${m}.jpg`).resize(1024).webp({ quality: 82 }).toFile(`${OUT}tex/${t.slice(0, 4)}_${m.slice(0, 3)}.webp`).then(() => size(`tex/${t.slice(0, 4)}_${m.slice(0, 3)}.webp`)));
}
await Promise.all(jobs);
