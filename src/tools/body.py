"""선수 몸: MPFB(MakeHuman) 로 체형을 만들고 뼈대를 심어 GLB 로 내보낸다. 실행: bash src/tools/body.sh {m|f}"""
import bpy, sys, os, glob, importlib
kind = sys.argv[sys.argv.index('--') + 1]
MH = os.path.abspath('data/raw/mh/x')
bpy.ops.preferences.addon_enable(module='bl_ext.user_default.mpfb')
P = 'bl_ext.user_default.mpfb.services.'
Human = importlib.import_module(P + 'humanservice').HumanService
Target = importlib.import_module(P + 'targetservice').TargetService
Loc = importlib.import_module(P + 'locationservice').LocationService
bpy.ops.object.select_all(action='SELECT'); bpy.ops.object.delete()
man = kind == 'm'
info = dict(gender=1.0 if man else 0.0, age=.5, muscle=1.0 if man else .8, weight=.42 if man else .4, proportions=.95 if man else .9, height=.6 if man else .62, cupsize=.2, firmness=.6, race=dict(asian=.7, caucasian=.3, african=0.0))
body = Human.create_human(macro_detail_dict=info, scale=.1, detailed_helpers=True)
T = Loc.get_mpfb_data('targets')
extra = {'torso/torso-muscle-dorsi-incr': .5, 'torso/torso-muscle-pectoral-incr': .35, 'torso/torso-vshape-incr': .35, 'stomach/stomach-tone-incr': .7, 'pelvis/pelvis-tone-incr': .5} if man else {'stomach/stomach-tone-incr': .6, 'torso/torso-muscle-dorsi-incr': .3}
for k, v in extra.items():
    f = f'{T}/{k}.target.gz'
    if os.path.exists(f): Target.load_target(body, f, weight=v, name=os.path.basename(k))
    else: print('없음', k)
Target.bake_targets(body)
rig = Human.add_builtin_rig(body, 'game_engine')
skin = 'young_asian_male' if man else 'young_asian_female'
Human.set_character_skin(f'{MH}/skins/{skin}/{skin}.mhmat', body, skin_type='GAMEENGINE')
def add(kind_, path, sub=0):
    f = glob.glob(f'{MH}/{path}')
    Human.add_mhclo_asset(f[0], body, asset_type=kind_, subdiv_levels=sub, material_type='GAMEENGINE')
add('Eyes', 'eyes/high-poly/high-poly.mhclo'); add('Eyebrows', 'eyebrows/eyebrow001/*.mhclo'); add('Eyelashes', 'eyelashes/eyelashes01/*.mhclo')
add('Hair', 'hair/short02/*.mhclo' if man else 'hair/ponytail01/*.mhclo')
bpy.context.view_layer.update()
for o in [o for o in bpy.data.objects if o.type == 'MESH']:
    bpy.context.view_layer.objects.active = o
    if o == body:  # 보이지 않는 도움 면을 지우고 한 번 더 잘게
        import bmesh
        g = o.vertex_groups['body'].index; bm = bmesh.new(); bm.from_mesh(o.data); d = bm.verts.layers.deform.active
        bmesh.ops.delete(bm, geom=[v for v in bm.verts if g not in v[d]], context='VERTS'); bm.to_mesh(o.data); bm.free()
        for m in [m for m in o.modifiers if m.type != 'ARMATURE']: o.modifiers.remove(m)
        for vg in [v for v in o.vertex_groups if v.name not in rig.data.bones]: o.vertex_groups.remove(vg)
        s = o.modifiers.new('sub', 'SUBSURF'); s.levels = 1; bpy.ops.object.modifier_move_to_index(modifier='sub', index=0); bpy.ops.object.modifier_apply(modifier='sub')
    else:
        for m in [m for m in o.modifiers if m.type != 'ARMATURE']: bpy.ops.object.modifier_apply(modifier=m.name)
    for p in o.data.polygons: p.use_smooth = True
    print('MESH', o.name, len(o.data.vertices), tuple(round(x, 2) for x in o.dimensions), [m.name for m in o.data.materials])
# 수영복: 몸에 딱 붙는 옷이라 가려진 자리를 매끈하게 하고 3mm 띄운 뒤, 살갗 그림 위에 천 색을 칠한다. 맨몸 그림은 내보내지 않는다.
import numpy as np
B = {b.name: b.head_local for b in rig.data.bones}
hip, neck, sh = B['thigh_l'].z, B['neck_01'].z, B['upperarm_l'].x
def sdf(p):  # 0 보다 크면 천 (m)
    x, y, z = np.abs(p[..., 0]), p[..., 1], p[..., 2]
    low = z - (hip - (.19 if man else .17)) - .25 * np.maximum(0, x - .1)
    if man: return np.minimum(low, hip + .085 + .12 * (y - .03) - z)
    chest = neck - .165 - .25 * y  # 앞가슴 선, 등은 조금 낮게
    body_ = np.minimum(chest - z, .19 - x)
    strap = np.minimum(np.minimum(.022 - np.abs(x - (.075 + .1 * np.maximum(0, neck - .1 - z))), z - chest + .05), neck + .06 - z)
    return np.minimum(low, np.maximum(body_, strap))
me = body.data; n = len(me.vertices); co = np.empty(n * 3); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3)
rest = co.copy(); arm = np.zeros(n, bool)
ids = {v.index for v in body.vertex_groups if any(k in v.name for k in ('arm', 'hand', 'thumb', 'index', 'middle', 'ring', 'pinky'))}
for v in me.vertices: arm[v.index] = sum(g.weight for g in v.groups if g.group in ids) > .5
cover = np.where(arm, -1, sdf(co))
ed = np.empty(len(me.edges) * 2, int); me.edges.foreach_get('vertices', ed); ed = ed.reshape(-1, 2)
w = np.clip((cover - .004) / .015, 0, 1)[:, None]
for _ in range(24 if man else 60):
    s_ = np.zeros_like(co); c_ = np.zeros((n, 1)); np.add.at(s_, ed[:, 0], co[ed[:, 1]]); np.add.at(s_, ed[:, 1], co[ed[:, 0]]); np.add.at(c_, ed.ravel(), 1)
    co += (s_ / c_ - co) * .5 * w
if not man:  # 경기용 수영복은 앞가슴을 눌러 편다: 앞면을 완만한 곡면 하나로 바꾼다
    me.vertices.foreach_set('co', co.ravel()); me.update(); q = np.empty(n * 3); me.vertices.foreach_get('normal', q); face = np.clip((-q.reshape(-1, 3)[:, 1] - .15) / .4, 0, 1)
    k = face * np.clip((co[:, 2] - hip - .12) / .1, 0, 1) * w[:, 0]; X_, Z_ = co[:, 0] / .15, (co[:, 2] - hip - .3) / .2
    A = np.stack([np.ones(n), X_**2, X_**4, Z_, Z_**2, Z_**3, X_**2 * Z_], 1); u = k > .5; c_ = np.linalg.lstsq(A[u], co[u, 1], rcond=None)[0]; co[:, 1] += (A @ c_ - co[:, 1]) * k * .96
nor = np.empty(n * 3); me.vertices.foreach_set('co', co.ravel()); me.update(); me.vertices.foreach_get('normal', nor); co += nor.reshape(-1, 3) * .003 * np.clip(cover / .003 + .5, 0, 1)[:, None]
me.vertices.foreach_set('co', co.ravel()); me.update()
img = next(i for i in bpy.data.images if 'skinned' in i.name); W = img.size[0]
px = np.empty(W * W * 4, np.float32); img.pixels.foreach_get(px); px = px.reshape(W, W, 4)
me.calc_loop_triangles(); uv = np.empty(len(me.loops) * 2, np.float32); me.uv_layers.active.data.foreach_get('uv', uv); uv = uv.reshape(-1, 2) * W
F = np.full((W, W), -1., np.float32); P_ = np.zeros((W, W, 3), np.float32); near = cover > -.05
for t in me.loop_triangles:
    v = t.vertices
    if not (near[v[0]] or near[v[1]] or near[v[2]]): continue
    a, b, c = uv[t.loops[0]], uv[t.loops[1]], uv[t.loops[2]]; lo = np.floor(np.minimum(np.minimum(a, b), c) - 2).astype(int).clip(0, W - 1); hi = np.ceil(np.maximum(np.maximum(a, b), c) + 2).astype(int).clip(0, W - 1)
    X, Y = np.meshgrid(np.arange(lo[0], hi[0] + 1) + .5, np.arange(lo[1], hi[1] + 1) + .5); D = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])
    if abs(D) < 1e-9: continue
    u = ((X - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (Y - a[1])) / D; q = ((b[0] - a[0]) * (Y - a[1]) - (X - a[0]) * (b[1] - a[1])) / D; r = 1 - u - q
    e = max(1.5 / (abs(D) ** .5), .0); ok = (u >= -e) & (q >= -e) & (r >= -e)
    p = r[..., None] * rest[v[0]] + u[..., None] * rest[v[1]] + q[..., None] * rest[v[2]]
    S = slice(lo[1], hi[1] + 1), slice(lo[0], hi[0] + 1); f = sdf(p); k = ok & (f > F[S]); F[S] = np.where(k, f, F[S]); P_[S] = np.where(k[..., None], p, P_[S])
edge = lambda d, w_: np.clip(d / w_ + .5, 0, 1)
m = edge(F, .0012)[..., None]; x = np.abs(P_[..., 0]); base = np.array([.018, .03, .055], np.float32) if man else np.array([.05, .012, .03], np.float32)
line = np.array([.05, .62, .66], np.float32) if man else np.array([.95, .35, .22], np.float32)
side = (edge(.006 - np.abs(P_[..., 1] - (.02 + .12 * (P_[..., 2] - hip))), .001) * (x > .08) * (F > .012))[..., None]  # 옆구리 한 줄
hem = edge(.0012 - np.abs(F - .009), .0008)[..., None]  # 박음질
cloth = base * (1 - side) + line * side; cloth = cloth * (1 - .5 * hem)
px[..., :3] = px[..., :3] * (1 - m) * (1 - .45 * edge(.004 - np.abs(F), .006)[..., None]) + cloth * m; px[..., 3] = 1
img.pixels.foreach_set(px.ravel().astype(np.float32)); img.pack()
mask = bpy.data.images.new('suit', W, W); mm = np.ones((W, W, 4), np.float32); mm[..., :3] = m; mask.pixels.foreach_set(mm.ravel()); mask.filepath_raw = os.path.abspath(f'data/gen/suit_{kind}.png'); mask.file_format = 'PNG'; mask.save()
print('천이 덮은 넓이', float(m.mean()))
print('BONES', {b.name: tuple(round(x, 2) for x in b.head_local) for b in rig.data.bones if not any(f in b.name for f in ('index', 'middle', 'ring', 'pinky', 'thumb'))})
print('IMG', [(i.name, tuple(i.size)) for i in bpy.data.images])
out = os.path.abspath(f'data/gen/diver_{kind}.glb')
bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', export_yup=True, export_animations=False, export_image_format='AUTO')
print('OUT', out, os.path.getsize(out))
