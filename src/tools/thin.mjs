// 사진 측량 바위의 면 수를 줄인다. 그림 이음매를 지키므로 무늬가 늘어나지 않는다. 실행: node src/tools/thin.mjs → data/raw/cliff/{이름}/thin.glb
import { NodeIO } from '@gltf-transform/core'; import { ALL_EXTENSIONS } from '@gltf-transform/extensions'; import { weld, simplify, prune } from '@gltf-transform/functions'; import { MeshoptSimplifier } from 'meshoptimizer';
await MeshoptSimplifier.ready; const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
for (const [a, ratio] of [['coastal_cliff_02', .055], ['mountainside', .16], ['namaqualand_cliff_02', .8], ['namaqualand_cliff_01', .2]]) {
  const d = await io.read(`data/raw/cliff/${a}/${a}.gltf`); for (const t of d.getRoot().listTextures()) t.dispose(); await d.transform(weld(), simplify({ simplifier: MeshoptSimplifier, ratio, error: .004 }), prune({ keepAttributes: true }));
  await io.write(`data/raw/cliff/${a}/thin.glb`, d); console.log(a, d.getRoot().listMeshes().flatMap(m => m.listPrimitives()).reduce((s, p) => s + p.getIndices().getCount() / 3, 0));
}
