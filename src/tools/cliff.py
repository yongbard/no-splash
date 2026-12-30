"""절벽: Poly Haven 의 사진 측량 바위(CC0)를 모아 만 하나를 짓고, 틈새 그늘을 구워 GLB 로 내보낸다. 먼저 node src/tools/thin.mjs, 그다음 bash src/tools/cliff.sh
블렌더 자리는 X=오른쪽, Y=화면 안쪽, Z=위. 선수는 (-0.3, 0, 27) 에 서서 +X 로 뛴다."""
import bpy, os, math, sys
from mathutils import Vector, Matrix, Euler
from mathutils.bvhtree import BVHTree
R = 'data/raw/cliff'; TOP = 27; bpy.ops.wm.read_factory_settings(use_empty=True)
def load(a):
    old = set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=f'{R}/{a}/thin.glb'); o = next(o for o in set(bpy.data.objects) - old if o.type == 'MESH')
    for x in set(bpy.data.objects) - old - {o}: bpy.data.objects.remove(x)
    o.parent = None; bpy.context.view_layer.objects.active = o; bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    o.data.materials[0].name = a; print('LOAD', a, len(o.data.polygons)); return o
src = {'coastal_cliff_02': load('coastal_cliff_02'), 'mountainside': load('mountainside'), 'namaqualand_cliff_02': load('namaqualand_cliff_02'), 'namaqualand_cliff_01': load('namaqualand_cliff_01')}
parts = []
def put(a, loc, rz=0, s=1, flip=False, tilt=0):
    o = src[a].copy(); o.data = src[a].data.copy(); bpy.context.collection.objects.link(o)
    M = Matrix.Translation(loc) @ Euler((0, tilt, math.radians(rz)), 'ZXY').to_matrix().to_4x4() @ Matrix.Diagonal((-s if flip else s, s, s, 1)); o.data.transform(M)
    if flip: o.data.flip_normals()
    parts.append(o); return o
# 뒤쪽 만: 앞면이 카메라(-Y)를 본다
put('coastal_cliff_02', (-16, 17, -7), 4, 3.0); put('coastal_cliff_02', (-44, -48, -7), 80, 3.0, True)
bpy.ops.mesh.primitive_plane_add(size=1, location=(-8, 31, -4), rotation=(math.pi / 2, 0, 0)); o = bpy.context.object; o.scale = (86, 26, 1); bpy.ops.object.transform_apply(location=True, rotation=True, scale=True); o.data.uv_layers[0].name = src['coastal_cliff_02'].data.uv_layers[0].name; o.data.materials.append(src['coastal_cliff_02'].data.materials[0]); parts.append(o)  # 바위 틈으로 하늘이 새지 않게 막는다
# 선수 발밑 벽: 앞면이 +X 를 본다
for y, z, f, s, x in ((1, 8.5, False, 1.75, -3.4), (15, 7.5, True, 1.8, -4.2), (-14, 8, True, 1.8, -4.4), (0, -9, True, 1.9, -2.8), (17, -9, False, 1.9, -3.2), (-16, -9, False, 1.9, -3.6)): put('mountainside', (x, y, z), 90, s, f)
# 물가 바위
for x, y, z, r, s in ((-2, 11, -3.2, 60, 1.5), (3, 14.5, -4.4, 10, 1.3), (-2.5, -9.5, -3.4, 120, 1.3)): put('namaqualand_cliff_01', (x, y, z), r, s)
def surf(o):
    b = BVHTree.FromPolygons([v.co for v in o.data.vertices], [p.vertices[:] for p in o.data.polygons])
    return lambda x, y: (lambda h: h[0].z if h[0] else -99)(b.ray_cast(Vector((x, y, 200)), Vector((0, 0, -1))))
# 서는 바위: 앞이 뚝 떨어지고 발밑이 평평한 자리를 찾아 선수 발밑에 맞춘다
led = put('namaqualand_cliff_02', (0, 0, 0), 90, .62); h = surf(led); best = None
xs = [v.co.x for v in led.data.vertices]; ys = [v.co.y for v in led.data.vertices]
for i in range(60):
    for j in range(140):
        x = min(xs) + (max(xs) - min(xs)) * i / 59; y = min(ys) + (max(ys) - min(ys)) * j / 139; c = h(x, y)
        if c < 1.8: continue
        q = [h(x + .3 * math.cos(a), y + .3 * math.sin(a)) for a in (0, .8, 1.6, 2.4, 3.1, 3.9, 4.7, 5.5)] + [h(x - .7, y), h(x - 1.1, y)]; rough = max(q[:8]) - min(q[:8]) + .3 * abs(q[8] - c); drop = c - max(h(x + d, y + e) for d in (.8, 1.2, 1.8) for e in (-.5, 0, .5)); over = max(0, max(h(x - 2, y), h(x - 3, y)) - c)
        score = rough * 3 - min(drop, 2.5) + over * .6
        if best is None or score < best[0]: best = (score, x, y, c, rough, drop, over)
print('STAND', [round(v, 2) for v in best]); led.data.transform(Matrix.Translation((-.32 - best[1], -best[2], TOP - best[3])))
for o in src.values(): bpy.data.objects.remove(o)
fs = [surf(o) for o in parts]; print('PATH', [(round(x, 1), round(max(f(x, y) for f in fs for y in (-.6, 0, .6)), 1)) for x in (-1.5, -1, -.6, -.3, 0, .3, .6, .9, 1.2, 1.6, 2, 2.6, 3.2, 4, 5, 6)])
# 재질별로 합치고 그늘 굽기
sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.samples = 24; w = bpy.data.worlds.new('w'); sc.world = w; w.light_settings.distance = 7
try:
    p = bpy.context.preferences.addons['cycles'].preferences; p.compute_device_type = 'OPTIX'; p.get_devices()
    for d in p.devices: d.use = d.type == 'OPTIX'
    sc.cycles.device = 'GPU'
except Exception as e: print('CPU', e)
G = {}
for o in parts: G.setdefault(o.data.materials[0].name, []).append(o)
for k, L in G.items():
    bpy.ops.object.select_all(action='DESELECT'); [o.select_set(True) for o in L]; bpy.context.view_layer.objects.active = L[0]
    if len(L) > 1: bpy.ops.object.join()
    o = L[0]; o.name = k; [setattr(p, 'use_smooth', True) for p in o.data.polygons]; c = o.data.color_attributes.new('ao', 'BYTE_COLOR', 'POINT'); o.data.color_attributes.active_color = c; o.data.color_attributes.render_color_index = 0
for k, L in G.items():
    o = L[0]; bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o; bpy.ops.object.bake(type='AO', target='VERTEX_COLORS'); m = o.data.materials[0]; m.node_tree.nodes.clear(); print('PART', k, len(o.data.vertices), len(o.data.polygons), [round(x, 1) for x in o.bound_box[0]], [round(x, 1) for x in o.bound_box[6]])
bpy.ops.export_scene.gltf(filepath=os.path.abspath('data/gen/cliff.glb'), export_format='GLB', export_yup=True, export_vertex_color='ACTIVE', export_all_vertex_colors=False, export_active_vertex_color_when_no_material=True); print('OUT', os.path.getsize('data/gen/cliff.glb'))
