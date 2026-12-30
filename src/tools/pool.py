"""밤의 수영장: 모양을 만들고 빛을 구워 GLB 와 빛 지도로 내보낸다. 좌표는 게임과 같다(x 앞, y 위, z 화면 쪽). 실행: bash src/tools/pool.sh {빛 개수} {지도 크기}"""
import bpy, sys, os, math, bmesh
from mathutils import Vector
SPP, SIZE = map(int, sys.argv[sys.argv.index('--') + 1:][:2])
bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.preferences.addon_enable(module='io_scene_gltf2')
S = bpy.context.scene; S.render.engine = 'CYCLES'; S.cycles.samples = SPP; S.cycles.max_bounces = 8
try:
    pr = bpy.context.preferences.addons['cycles'].preferences; pr.compute_device_type = 'OPTIX'; pr.get_devices(); [setattr(d, 'use', d.type == 'OPTIX') for d in pr.devices]; S.cycles.device = 'GPU'
except Exception as e: print('GPU 없음', e)
def mat(n, col, em=0):
    m = bpy.data.materials.new(n); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = (*col, 1); b.inputs['Roughness'].default_value = .9; b.inputs['Specular IOR Level'].default_value = 0
    if em: b.inputs['Emission Color'].default_value = (*col, 1); b.inputs['Emission Strength'].default_value = em
    return m
M = dict(tile=mat('tile', (.55, .74, .78)), concrete=mat('concrete', (.42, .41, .39)), deck=mat('deck', (.5, .5, .49)), metal=mat('metal', (.5, .5, .5)), dark=mat('dark', (.05, .055, .06)), white=mat('white', (.75, .75, .75)),
         lamp=mat('lamp', (1, .93, .82), 60), strip=mat('strip', (1, .78, .5), 14), sub=mat('sub', (.45, .95, 1), 45), rubber=mat('rubber', (.03, .16, .2)))
P = lambda x, y, z: Vector((x, -z, y)); parts = {k: [] for k in M}
def box(m, x0, y0, z0, x1, y1, z1, bevel=0.0):
    me = bpy.data.meshes.new(m); bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1)
    for v in bm.verts: v.co = P((x0 + x1) / 2 + v.co.x * (x1 - x0), (y0 + y1) / 2 + v.co.y * (y1 - y0), (z0 + z1) / 2 + v.co.z * (z1 - z0))
    if bevel: bmesh.ops.bevel(bm, geom=bm.edges[:], offset=bevel, segments=2, affect='EDGES', profile=.7)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(me); bm.free(); return put(m, me)
def put(m, me):
    o = bpy.data.objects.new(m, me); me.materials.append(M[m]); S.collection.objects.link(o); parts[m].append(o); return o
def tube(m, pts, r=.022, seg=10):
    cu = bpy.data.curves.new(m, 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = r; cu.bevel_resolution = 3; sp = cu.splines.new('POLY'); sp.points.add(len(pts) - 1)
    for p, q in zip(sp.points, pts): p.co = (*P(*q), 1)
    o = bpy.data.objects.new(m, cu); S.collection.objects.link(o); d = bpy.context.evaluated_depsgraph_get(); me = bpy.data.meshes.new_from_object(o.evaluated_get(d)); bpy.data.objects.remove(o); me.materials.clear(); put(m, me)
def quad(m, a, b, c, d):
    me = bpy.data.meshes.new(m); me.from_pydata([P(*p) for p in (a, b, c, d)], [], [(0, 1, 2, 3)]); return put(m, me)
X0, X1, Z, D = -1.2, 25.0, 11.0, 5.0
# 수조
quad('tile', (X0, -D, Z), (X1, -D, Z), (X1, -D, -Z), (X0, -D, -Z)); quad('tile', (X0, -D, -Z), (X1, -D, -Z), (X1, .12, -Z), (X0, .12, -Z)); quad('tile', (X1, -D, Z), (X0, -D, Z), (X0, .12, Z), (X1, .12, Z))
quad('tile', (X0, -D, Z), (X0, -D, -Z), (X0, .12, -Z), (X0, .12, Z)); quad('tile', (X1, -D, -Z), (X1, -D, Z), (X1, .12, Z), (X1, .12, -Z))
# 물속 등
for z in (-Z + .03, Z - .03):
    for i in range(6):
        x = 2.2 + i * 4.1; s = 1 if z < 0 else -1
        me = bpy.data.meshes.new('sub'); bm = bmesh.new(); bmesh.ops.create_circle(bm, cap_ends=True, radius=.17, segments=24); bm.to_mesh(me); bm.free(); o = put('sub', me); o.location = P(x, -1.3, z); o.rotation_euler = (math.radians(-90 * s), 0, 0)
# 바닥 가장자리와 넓은 바닥
for a in ((X0 - .45, X0, -Z - .45, Z + .45), (X1, X1 + .45, -Z - .45, Z + .45), (X0, X1, -Z - .45, -Z), (X0, X1, Z, Z + .45)): box('white', a[0], .1, a[2], a[1], .22, a[3], .02)
for a in ((-16, X0 - .45, -17, 22), (X1 + .45, 40, -17, 22), (X0 - .45, X1 + .45, -17, -Z - .45), (X0 - .45, X1 + .45, Z + .45, 22)): box('deck', a[0], -.2, a[2], a[1], .12, a[3])
# 다이빙대: 기둥, 층마다 판, 난간, 사다리
box('concrete', -5.6, .1, -1.5, -4.2, 11.6, -.9, .04); box('concrete', -5.6, .1, .9, -4.2, 11.6, 1.5, .04); box('concrete', -5.6, .1, -1.5, -5.2, 11.6, 1.5, .04)
def deck(y, w, x1, zc=0):
    box('concrete', -5.3, y - .34, zc - w, x1, y - .012, zc + w, .03); box('rubber', -4.1, y - .02, zc - w + .06, x1 - .0, y, zc + w - .06, .004)
    for s in (-1, 1):
        z = zc + s * (w - .04); end = x1 - .75
        for h in (.5, 1.05): tube('metal', [(-4.2, y + h, z), (end - .12, y + h, z), (end, y + h - .12, z), (end, y, z)] if h > 1 else [(-4.2, y + h, z), (end, y + h, z)])
        for i in range(4): x = -4.1 + i * (end + 4.0) / 4; tube('metal', [(x, y, z), (x, y + 1.05, z)], .018)
deck(10, 1.35, 0); deck(7.5, 1.0, -.7, 3.0); deck(5, 1.0, -.9, -3.0); box('concrete', -5.4, .1, 2.2, -4.6, 7.2, 3.8, .04); box('concrete', -5.4, .1, -3.8, -4.6, 4.7, -2.2, .04)
for z in (-.35, .35): tube('metal', [(-5.9, .1, z), (-5.9, 11.1, z), (-5.5, 11.3, z), (-5.1, 11.1, z), (-5.1, 10, z)], .03)
for i in range(33): tube('metal', [(-5.9, .4 + i * .3, -.35), (-5.9, .4 + i * .3, .35)], .016)
box('strip', -5.0, 9.6, -.9, -.6, 9.63, -.86); box('strip', -5.0, 9.6, .86, -.6, 9.63, .9)
# 관중석, 지붕, 지붕 등
for i in range(10): box('concrete', -12, .1, -18 - i * .95, 34, .5 + i * .46, -17.05 - i * .95)
box('concrete', -12, .1, -28, 34, 7.4, -27.4)
for i in range(8): x = -10 + i * 6.2; box('white', x - .14, 5, -27.4, x + .14, 9.4, -27.0); tube('white', [(x, 9.2, -27.2), (x, 9.75, -21), (x, 9.45, -16.6)], .11)
box('white', -13, 9.8, -28, 35, 9.92, -16.2, .02)
for z in (-18, -22.5): box('strip', -12, 9.74, z - .06, 34, 9.78, z + .06)
# 오른쪽 전광판, 뒤쪽 담, 조명탑
box('dark', 33, 3.2, -9, 33.5, 9.2, 5, .05); box('concrete', 33.1, 0, -7, 33.5, 3.2, -6); box('concrete', 33.1, 0, 2, 33.5, 3.2, 3)
box('concrete', -16, .1, -17, -15.6, 3.4, 22); box('concrete', 39.6, .1, -17, 40, 3.4, 22); box('concrete', -16, .1, 21.6, 40, 3.4, 22)
LAMPS = [(-9, 17, -15.5), (31, 17, -15.5), (-12, 17, 19), (34, 17, 19)]
for x, y, z in LAMPS:
    tube('dark', [(x, 0, z), (x, y, z)], .16); t = P(9, 3, 0) - P(x, y, z); q = t.to_track_quat('-Z', 'Y')
    for r in range(2):
        for c in range(4):
            me = bpy.data.meshes.new('lamp'); bm = bmesh.new(); bmesh.ops.create_circle(bm, cap_ends=True, radius=.24, segments=20); bm.to_mesh(me); bm.free(); o = put('lamp', me); o.rotation_mode = 'QUATERNION'; o.rotation_quaternion = q; o.location = P(x, y, z) + q @ Vector(((c - 1.5) * .56, (r - .5) * .56, -.12))
    L = bpy.data.lights.new('flood', 'SPOT'); L.energy = 26000; L.color = (1, .92, .8); L.spot_size = 1.5; L.spot_blend = .7; L.shadow_soft_size = .8; o = bpy.data.objects.new('flood', L); S.collection.objects.link(o); o.location = P(x, y, z) + q @ Vector((0, 0, -.4)); o.rotation_mode = 'QUATERNION'; o.rotation_quaternion = q
M['lamp'].node_tree.nodes['Principled BSDF'].inputs['Emission Strength'].default_value = 0  # 빛은 스폿으로 낸다
# 하늘빛
W = bpy.data.worlds.new('w'); S.world = W; W.use_nodes = True; e = W.node_tree.nodes.new('ShaderNodeTexEnvironment'); e.image = bpy.data.images.load(os.path.abspath('data/raw/hdri/golden_bay_1k.hdr')); W.node_tree.links.new(e.outputs[0], W.node_tree.nodes['Background'].inputs[0]); W.node_tree.nodes['Background'].inputs[1].default_value = .5
# 재질마다 하나로 묶고, 첫 좌표는 미터 단위, 둘째 좌표는 빛 지도
objs = []
for k, os_ in parts.items():
    bpy.ops.object.select_all(action='DESELECT'); [o.select_set(True) for o in os_]; bpy.context.view_layer.objects.active = os_[0]; bpy.ops.object.join(); o = bpy.context.object; o.name = k; bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    me = o.data; [me.uv_layers.remove(u) for u in me.uv_layers[:]]; uv = me.uv_layers.new(name='m')
    for p in me.polygons:
        n = p.normal; a = max(range(3), key=lambda i: abs(n[i]))
        for li in p.loop_indices: v = me.vertices[me.loops[li].vertex_index].co; uv.data[li].uv = (v.y, v.z) if a == 0 else (v.x, v.z) if a == 1 else (v.x, v.y)
    if k not in ('lamp', 'strip', 'sub', 'metal'): objs.append(o)
    print('PART', k, len(me.polygons))
for o in objs: o.data.uv_layers.new(name='lm'); o.data.uv_layers.active_index = 1
bpy.ops.object.select_all(action='DESELECT'); [o.select_set(True) for o in objs]; bpy.context.view_layer.objects.active = objs[0]
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=1.15, island_margin=.0015, scale_to_bounds=False); bpy.ops.uv.average_islands_scale(); bpy.ops.uv.pack_islands(margin=.0015); bpy.ops.object.mode_set(mode='OBJECT')
im = bpy.data.images.new('lm', SIZE, SIZE, float_buffer=True, alpha=False)
for o in objs:
    nt = o.data.materials[0].node_tree; t = nt.nodes.new('ShaderNodeTexImage'); t.image = im; u = nt.nodes.new('ShaderNodeUVMap'); u.uv_map = 'lm'; nt.links.new(u.outputs[0], t.inputs[0]); nt.nodes.active = t
S.render.bake.margin = 6
import time; t0 = time.time(); bpy.ops.object.bake(type='DIFFUSE', pass_filter={'DIRECT', 'INDIRECT'}, use_clear=True); print('굽기', round(time.time() - t0), '초')
im.filepath_raw = os.path.abspath('data/gen/lm.exr'); im.file_format = 'OPEN_EXR'; im.save()
import numpy as np
a = np.empty(SIZE * SIZE * 4, np.float32); im.pixels.foreach_get(a); a = a.reshape(SIZE, SIZE, 4)[::-1, :, :3]; print('밝기', np.percentile(a, [50, 90, 99, 99.9]), a.max())
a.astype(np.float32).tofile('data/gen/lm.f32')
bpy.ops.object.select_all(action='DESELECT'); [bpy.data.objects[k].select_set(True) for k in M]
bpy.ops.export_scene.gltf(filepath=os.path.abspath('data/gen/pool.glb'), export_format='GLB', use_selection=True, export_animations=False, export_image_format='NONE', export_lights=False, export_yup=True); print('OUT', os.path.getsize('data/gen/pool.glb'))
