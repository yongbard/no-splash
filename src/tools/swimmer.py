"""선수 몸: Microsoft Rocketbox(MIT) 의 사진 살갗 수영 선수를 게임용으로 다듬는다. 실행: bash src/tools/swimmer.sh {m|f}"""
import bpy, sys, os
import numpy as np
kind = sys.argv[sys.argv.index('--') + 1]; man = kind == 'm'
D, T = ('data/raw/rb/Sports_Male_01', 'm021') if man else ('data/raw/rb/Sports_Female_01', 'f021')
bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.fbx(filepath=D + '/a.fbx')
for o in [o for o in bpy.data.objects if o.type == 'EMPTY']: bpy.data.objects.remove(o)
rig = next(o for o in bpy.data.objects if o.type == 'ARMATURE'); body = next(o for o in bpy.data.objects if o.type == 'MESH')
for o in (rig, body): o.animation_data_clear()
for b in rig.pose.bones: b.matrix_basis.identity()
bpy.context.view_layer.update(); bpy.ops.object.select_all(action='SELECT'); bpy.context.view_layer.objects.active = rig; bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
N = {'Pelvis': 'pelvis', 'Spine': 'spine_01', 'Spine1': 'spine_02', 'Spine2': 'spine_03', 'Neck': 'neck_01', 'Head': 'head'}
for s in 'LR':
    for a, b in {'Clavicle': 'clavicle', 'UpperArm': 'upperarm', 'Forearm': 'lowerarm', 'Hand': 'hand', 'Thigh': 'thigh', 'Calf': 'calf', 'Foot': 'foot', 'Toe0': 'ball', 'Finger2': 'middle_01'}.items(): N[f'{s} {a}'] = f'{b}_{s.lower()}'
    for i, f in ((0, 'thumb'), (1, 'index'), (2, 'middle'), (3, 'ring'), (4, 'pinky')):
        for j, e in ((1, ''), (2, '1'), (3, '2')): N[f'{s} Finger{i}{e}'] = f'{f}_0{j}_{s.lower()}'
for b in rig.data.bones:
    k = b.name.replace('Bip01 ', '')
    if k in N: b.name = N[k]
bpy.context.view_layer.objects.active = body
for m in [m for m in body.modifiers if m.type != 'ARMATURE']: body.modifiers.remove(m)
s = body.modifiers.new('sub', 'SUBSURF'); s.levels = 1; bpy.ops.object.modifier_move_to_index(modifier='sub', index=0); bpy.ops.object.modifier_apply(modifier='sub')
for p in body.data.polygons: p.use_smooth = True
me = body.data; me.materials[0].name, me.materials[1].name = 'body', 'head'
col, nrm = {}, {}
for i, k in enumerate(('body', 'head')):
    m = me.materials[i]; m.use_nodes = True; nt = m.node_tree; nt.nodes.clear(); out_ = nt.nodes.new('ShaderNodeOutputMaterial'); b = nt.nodes.new('ShaderNodeBsdfPrincipled'); nt.links.new(b.outputs[0], out_.inputs[0])
    col[i] = bpy.data.images.load(os.path.abspath(f'{D}/{T}_{k}_color.tga')); nrm[i] = bpy.data.images.load(os.path.abspath(f'{D}/{T}_{k}_normal.tga')); nrm[i].colorspace_settings.name = 'Non-Color'
    a = nt.nodes.new('ShaderNodeTexImage'); a.image = col[i]; nt.links.new(a.outputs[0], b.inputs['Base Color'])
    c = nt.nodes.new('ShaderNodeTexImage'); c.image = nrm[i]; q = nt.nodes.new('ShaderNodeNormalMap'); nt.links.new(c.outputs[0], q.inputs['Color']); nt.links.new(q.outputs[0], b.inputs['Normal'])
B = {b.name: b.head_local for b in rig.data.bones}; hip, neck = B['thigh_l'].z, B['neck_01'].z
if not man:  # 여자 선수는 무릎 위까지 오는 한 벌 경기복을 칠해 입힌다
    def sdf(p):  # 0 보다 크면 천 (m)
        x, y, z = np.abs(p[..., 0]), p[..., 1], p[..., 2]
        low = z - (hip - (.19 if man else .17)) - .25 * np.maximum(0, x - .1)
        if man: return np.minimum(low, hip + .085 + .12 * (y - .03) - z)
        chest = neck - .105 - .25 * y  # 앞가슴 선, 등은 조금 낮게
        body_ = np.minimum(chest - z, .19 - x)
        strap = np.minimum(np.minimum(.022 - np.abs(x - (.075 + .1 * np.maximum(0, neck - .1 - z))), z - chest + .05), neck + .06 - z)
        return np.minimum(low, np.maximum(body_, strap))
    n = len(me.vertices); co = np.empty(n * 3); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3); rest = co.copy()
    ids = {v.index for v in body.vertex_groups if any(k in v.name for k in ('arm', 'hand', 'thumb', 'index', 'middle', 'ring', 'pinky'))}
    arm = np.array([sum(g.weight for g in v.groups if g.group in ids) > .5 for v in me.vertices]); cover = np.where(arm, -1, sdf(co)); w = np.clip((cover - .004) / .04, 0, 1)[:, None] * np.clip((neck - .14 - co[:, 2:3]) / .05, 0, 1)
    ed = np.empty(len(me.edges) * 2, int); me.edges.foreach_get('vertices', ed); ed = ed.reshape(-1, 2)
    for _ in range(14):
        s_ = np.zeros_like(co); c_ = np.zeros((n, 1)); np.add.at(s_, ed[:, 0], co[ed[:, 1]]); np.add.at(s_, ed[:, 1], co[ed[:, 0]]); np.add.at(c_, ed.ravel(), 1); co += (s_ / np.maximum(c_, 1) - co) * .5 * w
    me.vertices.foreach_set('co', co.ravel()); me.update()
    me.calc_loop_triangles(); uv = np.empty(len(me.loops) * 2, np.float32); me.uv_layers.active.data.foreach_get('uv', uv); uv = uv.reshape(-1, 2); near = cover > -.05
    for mi in (0, 1):
        img, W = col[mi], col[mi].size[0]; F = np.full((W, W), -1., np.float32); P_ = np.zeros((W, W, 3), np.float32); UV = uv % 1 * W
        for t in me.loop_triangles:
            v = t.vertices
            if t.material_index != mi or not (near[v[0]] or near[v[1]] or near[v[2]]): continue
            a, b, c = UV[t.loops[0]], UV[t.loops[1]], UV[t.loops[2]]; lo = np.floor(np.minimum(np.minimum(a, b), c) - 2).astype(int).clip(0, W - 1); hi = np.ceil(np.maximum(np.maximum(a, b), c) + 2).astype(int).clip(0, W - 1)
            X, Y = np.meshgrid(np.arange(lo[0], hi[0] + 1) + .5, np.arange(lo[1], hi[1] + 1) + .5); Dd = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])
            if abs(Dd) < 1e-9: continue
            u = ((X - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (Y - a[1])) / Dd; q = ((b[0] - a[0]) * (Y - a[1]) - (X - a[0]) * (b[1] - a[1])) / Dd; r = 1 - u - q; e = 1.5 / abs(Dd) ** .5; ok = (u >= -e) & (q >= -e) & (r >= -e)
            p = r[..., None] * rest[v[0]] + u[..., None] * rest[v[1]] + q[..., None] * rest[v[2]]; S = slice(lo[1], hi[1] + 1), slice(lo[0], hi[0] + 1); f = sdf(p) if not (arm[v[0]] and arm[v[1]] and arm[v[2]]) else np.full(X.shape, -1.); kk = ok & (f > F[S]); F[S] = np.where(kk, f, F[S]); P_[S] = np.where(kk[..., None], p, P_[S])
        edge = lambda d, w_: np.clip(d / w_ + .5, 0, 1); m = edge(F, .0014)[..., None]
        cloth = np.array([.07, .1, .17], np.float32) * np.ones(3, np.float32)
        px = np.empty(W * W * 4, np.float32); img.pixels.foreach_get(px); px = px.reshape(W, W, 4); pink = ((px[..., 0] > px[..., 1] * 1.55) & (px[..., 2] > px[..., 1] * 1.25) & (px[..., 0] > .35)) if mi == 0 else np.zeros((W, W), bool)
        if mi == 0: pink[:int(W * .24), int(W * .27):int(W * .7)] = True  # 비키니 윗옷 조각 전체
        m = np.maximum(m[..., 0], pink); blank = F < -.9
        for _ in range(8): m = np.where(blank, np.maximum.reduce([m, np.roll(m, 1, 0), np.roll(m, -1, 0), np.roll(m, 1, 1), np.roll(m, -1, 1)]), m)
        m = m[..., None]; px[..., :3] = px[..., :3] * (1 - m) * (1 - .4 * edge(.004 - np.abs(F), .006)[..., None]) + cloth * m; px[..., 3] = 1; img.pixels.foreach_set(px.ravel()); img.pack()
        img = nrm[mi]; px = np.empty(W * W * 4, np.float32); img.pixels.foreach_get(px); px = px.reshape(W, W, 4); px[..., :3] = px[..., :3] * (1 - m) + np.array([.5, .5, 1], np.float32) * m; px[..., 3] = 1; img.pixels.foreach_set(px.ravel()); img.pack()
print('MESH', len(me.vertices), 'BONES', {k: tuple(round(x, 2) for x in v) for k, v in B.items() if k in ('pelvis', 'middle_01_l', 'ball_l')})
out = os.path.abspath(f'data/gen/swim_{kind}.glb'); bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', export_yup=True, export_animations=False, export_image_format='AUTO', export_tangents=False); print('OUT', out, os.path.getsize(out))
