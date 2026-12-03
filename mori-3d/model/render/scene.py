# mori 가게를 Blender Cycles로 '사진처럼' 렌더하는 장면(2026-12-03).
# 웹 실시간 3D로는 유리·나무·빛이 실사 사진 수준에 못 가서, 같은 3D(shop/jar/contents.glb)를 경로 추적으로 렌더한 사진·영상으로 사이트를 채움.
# 좌표: 웹(three, Y 위) (x, y, z) → Blender(Z 위) (x, -z, y)
#   "C:/Program Files (x86)/Steam/steamapps/common/Blender/blender.exe" -b --python model/render/scene.py -- <샷 이름> <출력.png> [샘플]
import bpy, sys, math, os
from mathutils import Vector

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))   # mori-3d
A = lambda *p: os.path.join(ROOT, *p)
args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
SHOT, OUT = (args + ['seat', A('model', 'render', 'out.png')])[:2]
SPP = int(args[2]) if len(args) > 2 else 256
W3 = lambda x, y, z: Vector((x, -z, y))                                               # 웹 좌표 → Blender

bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
for f in ['shop.glb', 'jar.glb', 'contents.glb']:
    bpy.ops.import_scene.gltf(filepath=A('assets', 'models', f))
O = bpy.data.objects

# ── 재질 ──────────────────────────────────────────────────────────────
def img(path, color=True):
    i = bpy.data.images.load(path, check_existing=True)
    if not color: i.colorspace_settings.name = 'Non-Color'
    return i

def principled(name, base=(0.8, 0.8, 0.8), rough=0.5, metal=0.0, **kw):
    m = bpy.data.materials.new(name); m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*base, 1); b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal
    for k, v in kw.items(): b.inputs[k].default_value = v
    return m

def textured(name, key, size, tint=1.0, nstr=0.6):
    """사진 재질(assets/fab/surf/<key>_b/_n/_r.jpg)을 실제 크기(size m)로 상자 투영"""
    m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; N = nt.nodes; L = nt.links
    b = N['Principled BSDF']
    tc = N.new('ShaderNodeTexCoord'); mp = N.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = (1 / size,) * 3
    L.new(tc.outputs['Object'], mp.inputs['Vector'])
    def tex(sfx, color):
        p = A('assets', 'fab', 'surf', f'{key}_{sfx}.jpg')
        if not os.path.exists(p): return None
        t = N.new('ShaderNodeTexImage'); t.image = img(p, color); t.projection = 'BOX'; t.projection_blend = 0.25
        L.new(mp.outputs['Vector'], t.inputs['Vector']); return t
    c = tex('b', True)
    if c:
        mix = N.new('ShaderNodeMixRGB'); mix.blend_type = 'MULTIPLY'; mix.inputs['Fac'].default_value = 1
        mix.inputs['Color2'].default_value = (tint, tint, tint, 1); L.new(c.outputs['Color'], mix.inputs['Color1']); L.new(mix.outputs['Color'], b.inputs['Base Color'])
    r = tex('r', False)
    if r:                                                                              # 기름 먹인 나무처럼 살짝 윤이 나게(거칠기 0.7배)
        rm = N.new('ShaderNodeMath'); rm.operation = 'MULTIPLY'; rm.inputs[1].default_value = 0.7
        L.new(r.outputs['Color'], rm.inputs[0]); L.new(rm.outputs[0], b.inputs['Roughness'])
    n = tex('n', False)
    if n:
        nm = N.new('ShaderNodeNormalMap'); nm.inputs['Strength'].default_value = nstr; L.new(n.outputs['Color'], nm.inputs['Color']); L.new(nm.outputs['Normal'], b.inputs['Normal'])
    return m

OAK = textured('Oak top', 'oak', 1.1, 0.62, 0.35)                                     # 실사 기계 자리 사진과 같은 밝은 오크(Higgsfield 사진을 이음매 없게)

def varnish(m):
    """카운터 윗면 마감: 나무 위에 얇은 오일·바니시 층(코트). 손때 얼룩마다 윤이 다르고, 오래 쓴 잔흠집이 빛을 받아 반짝임(실사 사진처럼)"""
    nt = m.node_tree; N = nt.nodes; L = nt.links; b = N['Principled BSDF']
    tc = N.new('ShaderNodeTexCoord')
    smud = N.new('ShaderNodeTexNoise'); smud.inputs['Scale'].default_value = 3.0; smud.inputs['Detail'].default_value = 6; smud.inputs['Roughness'].default_value = 0.65
    L.new(tc.outputs['Object'], smud.inputs['Vector'])
    rr = N.new('ShaderNodeMapRange'); rr.inputs['From Min'].default_value = 0.35; rr.inputs['From Max'].default_value = 0.7
    rr.inputs['To Min'].default_value = 0.035; rr.inputs['To Max'].default_value = 0.22               # 손 닿는 곳은 반들, 나머지는 살짝 뿌옇게
    L.new(smud.outputs['Fac'], rr.inputs['Value'])
    # 잔흠집: 한 방향으로 길게 늘인 가는 무늬 두 겹(서로 다른 각도)
    def scratches(rot, sc, thr):
        mp = N.new('ShaderNodeMapping'); mp.inputs['Rotation'].default_value = (0, 0, rot); mp.inputs['Scale'].default_value = (sc, sc * 60, sc)
        L.new(tc.outputs['Object'], mp.inputs['Vector'])
        nz = N.new('ShaderNodeTexNoise'); nz.inputs['Scale'].default_value = 1.0; nz.inputs['Detail'].default_value = 2
        L.new(mp.outputs['Vector'], nz.inputs['Vector'])
        r = N.new('ShaderNodeMapRange'); r.inputs['From Min'].default_value = thr; r.inputs['From Max'].default_value = thr + 0.03
        L.new(nz.outputs['Fac'], r.inputs['Value']); return r
    s1, s2 = scratches(0.4, 14, 0.66), scratches(-0.9, 9, 0.68)
    mx = N.new('ShaderNodeMath'); mx.operation = 'MAXIMUM'; L.new(s1.outputs[0], mx.inputs[0]); L.new(s2.outputs[0], mx.inputs[1])
    bump = N.new('ShaderNodeBump'); bump.inputs['Strength'].default_value = 0.25; bump.inputs['Distance'].default_value = 0.0004
    L.new(mx.outputs[0], bump.inputs['Height'])
    b.inputs['Coat Weight'].default_value = 1.0; b.inputs['Coat IOR'].default_value = 1.5
    L.new(rr.outputs['Result'], b.inputs['Coat Roughness']); L.new(bump.outputs['Normal'], b.inputs['Coat Normal'])
    # 흠집 자리는 코트가 깨져 살짝 더 밝은 나무 속살
    br = N.new('ShaderNodeMixRGB'); br.blend_type = 'SCREEN'
    base_link = b.inputs['Base Color'].links[0]; src = base_link.from_socket; L.remove(base_link)
    L.new(mx.outputs[0], br.inputs['Fac']); L.new(src, br.inputs['Color1']); br.inputs['Color2'].default_value = (0.35, 0.25, 0.16, 1); L.new(br.outputs['Color'], b.inputs['Base Color'])
    return m
varnish(OAK)
BRASS = principled('Aged brass satin', (0.55, 0.4, 0.22), 0.45, 1.0)
CREAM = principled('Well floor', (0.86, 0.79, 0.68), 0.75)
GLASS = principled('Jar glass', (0.98, 1.0, 0.99), 0.0, 0.0, **{'IOR': 1.5, 'Transmission Weight': 1.0})
PED = principled('Pedestal', (0.012, 0.012, 0.014), 0.42)

def remat(obj, mapping):
    for c in [obj] + list(obj.children_recursive):
        if c.type != 'MESH': continue
        for i, s in enumerate(c.material_slots):
            if s.material and s.material.name in mapping: c.material_slots[i].material = mapping[s.material.name]

remat(O['counter'], {'Basalt and shell terrazzo': OAK, 'Aged brass': BRASS})
remat(O['counter_center'], {'Quarter sawn oak': OAK})
for i in range(6):
    remat(O[f'well_{i}'], {'Blackened steel': BRASS, 'Aged brass': BRASS})
    O[f'dock_{i}'].hide_render = True                                                   # 실사처럼 받침 없이 병을 나무 위에 바로
    c = O[f'well_{i}'].matrix_world.translation
    bpy.ops.mesh.primitive_cylinder_add(radius=0.3, depth=0.01, location=(c.x, c.y, 1.05 - 0.085), vertices=96)
    bpy.context.object.data.materials.append(CREAM)
    # 홈 안쪽 벽: 모델의 안벽이 상판 색으로 보여서, 실사처럼 놋쇠 띠를 한 겹 댐(윗면에서 바닥까지)
    bpy.ops.mesh.primitive_cylinder_add(radius=0.298, depth=0.088, location=(c.x, c.y, 1.05 - 0.044), vertices=128, end_fill_type='NOTHING')
    bpy.context.object.data.materials.append(BRASS)

# ── 병(파도) ───────────────────────────────────────────────────────────
for n in ['jar_glass_lo', 'jar_cork_lo', 'jar_twine_lo']: O.remove(O[n])
O['jar_glass'].data.materials.clear(); O['jar_glass'].data.materials.append(GLASS)
jar = bpy.data.objects.new('jar', None); sc.collection.objects.link(jar)
for n in ['jar_glass', 'jar_cork', 'jar_twine', 'k1_wave']: O[n].parent = jar
for k in ['k2_blanket', 'k3_cloud', 'k4_moss', 'k5_moon']:
    for c in [O[k]] + list(O[k].children_recursive): c.hide_render = True
TOP = 1.05
JAR_AT = {'seat': O['dock_0'].matrix_world.translation.xy.to_3d() + Vector((0, 0, TOP)), 'shelf': W3(0.2, 0.96, -4.3)}

# 받침대(병 고르기 자리)
bpy.ops.mesh.primitive_cylinder_add(radius=0.155, depth=0.96, location=(*W3(0.2, 0, -4.3).xy, 0.48), vertices=96)
bpy.context.object.data.materials.append(PED)

# ── 빛 ────────────────────────────────────────────────────────────────
def area(loc, aim, size, power, col=(1, 0.74, 0.5)):
    bpy.ops.object.light_add(type='AREA', location=loc); L = bpy.context.object
    L.data.shape = 'DISK'; L.data.size = size; L.data.energy = power; L.data.color = col
    L.rotation_euler = (Vector(aim) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler(); return L
def point(loc, power, col=(1, 0.72, 0.46), r=0.05):
    bpy.ops.object.light_add(type='POINT', location=loc); L = bpy.context.object
    L.data.energy = power; L.data.color = col; L.data.shadow_soft_size = r; return L

# 작은 초(양철 컵·흰 초·불꽃): 실사처럼 옆 홈 곁
cpos = O['well_0'].matrix_world.translation + Vector((-0.5, 0.28, 0))
bpy.ops.mesh.primitive_cylinder_add(radius=0.028, depth=0.018, location=(cpos.x, cpos.y, TOP + 0.008), vertices=48); bpy.context.object.data.materials.append(principled('Tin', (0.7, 0.7, 0.68), 0.3, 1.0))
bpy.ops.mesh.primitive_cylinder_add(radius=0.026, depth=0.004, location=(cpos.x, cpos.y, TOP + 0.016), vertices=48); bpy.context.object.data.materials.append(principled('Wax', (0.95, 0.92, 0.86), 0.6, 0.0, **{'Subsurface Weight': 0.6}))
point((cpos.x, cpos.y, TOP + 0.03), 1.2, (1, 0.55, 0.25), 0.004)
bpy.ops.mesh.primitive_uv_sphere_add(radius=0.003, location=(cpos.x, cpos.y, TOP + 0.026)); fl = bpy.context.object; fl.scale = (1, 1, 2.4)
fm = bpy.data.materials.new('flame'); fm.use_nodes = True; ft = fm.node_tree; ft.nodes.clear(); fe = ft.nodes.new('ShaderNodeEmission'); fe.inputs['Color'].default_value = (1, 0.7, 0.35, 1); fe.inputs['Strength'].default_value = 40
ft.links.new(fe.outputs[0], ft.nodes.new('ShaderNodeOutputMaterial').inputs['Surface']); fl.data.materials.append(fm)

w0 = O['well_0'].matrix_world.translation
bpy.ops.object.light_add(type='SPOT', location=W3(-0.55, 2.9, -0.55)); pool = bpy.context.object   # 실사처럼 자리 위만 밝고 둘레는 어두워지는 빛 웅덩이
pool.data.energy = 150; pool.data.color = (1, 0.6, 0.33); pool.data.spot_size = math.radians(80); pool.data.spot_blend = 1.0; pool.data.shadow_soft_size = 0.18
pool.rotation_euler = (Vector((w0.x + 0.12, w0.y, TOP)) - pool.location).to_track_quat('-Z', 'Y').to_euler()                       # 기계 자리 위로 떨어지는 빛 웅덩이(뒤쪽 왼편)
area((w0.x, w0.y + 0.6, 2.6), (w0.x, w0.y, TOP), 1.4, 22, (1, 0.7, 0.45))                   # 천장에서 고르게 내리는 약한 빛(그늘이 새까맣지 않게)
# 앞쪽 상판에 넓은 윤(반사)이 맺히게: 사진기에서 앞 상판을 본 시선이 위로 튕겨 닿는 자리에 넓고 은은한 빛 판(카메라에는 안 보이게)
sheen = area((0.05, 0.55, 2.4), (0.08, -0.7, TOP), 0.55, 26, (1, 0.74, 0.5)); sheen.visible_camera = False
for i in range(4):                                                                     # 매단 등
    p = O[f'pendant_{i}'].matrix_world.translation; point((p.x, p.y, 2.35), 12)
area(W3(-0.05, 2.9, -3.4), W3(0.2, 0.96, -4.3), 0.3, 60, (1, 0.9, 0.78))                # 받침 위 병 조명
# 선반 칸 불빛: 선반 뒤에 따뜻한 빛 판
bpy.ops.mesh.primitive_plane_add(size=1, location=(0, 5.98, 0.45 + 7 * 0.38 / 2), rotation=(math.radians(90), 0, 0))
pl = bpy.context.object; pl.scale = (20 * 0.4, 7 * 0.38, 1)
em = bpy.data.materials.new('shelf glow'); em.use_nodes = True; nt = em.node_tree; nt.nodes.clear()
e = nt.nodes.new('ShaderNodeEmission'); e.inputs['Color'].default_value = (1, 0.66, 0.38, 1); e.inputs['Strength'].default_value = 1.4
o = nt.nodes.new('ShaderNodeOutputMaterial'); nt.links.new(e.outputs[0], o.inputs['Surface']); pl.data.materials.append(em)
# 스스로 빛나는 재질(등 유백 유리, 카운터 띠 등)은 조금 밝게
for m in bpy.data.materials:
    if m.name in ('Opal amber', 'Seeded amber') and m.use_nodes:
        b = m.node_tree.nodes.get('Principled BSDF')
        if b: b.inputs['Emission Strength'].default_value = 2
w = bpy.data.worlds.new('night'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs['Color'].default_value = (0.006, 0.005, 0.004, 1)

# ── 카메라(웹 store.js POSE와 같은 자리) ──────────────────────────────
POSE = {
    'seat': (W3(0.14, 1.62, 1.32), W3(0.04, TOP - 0.02, 0.1)),   # 웹 POSE보다 조금 낮게(실사 사진 높이)
    'shelf': (W3(0.2, 0.96 + 0.17, -4.3 + 0.64), W3(0.2, 0.96 + 0.1, -4.3)),
    'hall': (W3(1.1, 1.72, 2.9), W3(-0.8, 1.05, -1.6)),
    'wellclose': (W3(0.0, 1.45, 0.55), W3(0.0, 0.95, 0.04)),
}
jar.location = JAR_AT['shelf' if SHOT == 'shelf' else 'seat']
p, t = POSE[SHOT]
cam = bpy.data.cameras.new('cam'); cam.sensor_fit = 'VERTICAL'; cam.angle_y = math.radians(35 if SHOT == 'seat' else 40)   # 기계 자리는 실사처럼 좁게
cam.dof.use_dof = True; cam.dof.aperture_fstop = 4.0; cam.dof.focus_distance = (t - p).length
co = bpy.data.objects.new('cam', cam); sc.collection.objects.link(co); sc.camera = co
co.location = p; co.rotation_euler = (t - p).to_track_quat('-Z', 'Y').to_euler()

sc.render.engine = 'CYCLES'; sc.cycles.samples = SPP; sc.cycles.use_denoising = True
sc.cycles.max_bounces = 12; sc.cycles.transmission_bounces = 12
try:
    pr = bpy.context.preferences.addons['cycles'].preferences; pr.compute_device_type = 'OPTIX'; pr.get_devices()
    for d in pr.devices: d.use = True
    sc.cycles.device = 'GPU'
except Exception as ex: print('cpu', ex)
sc.view_settings.view_transform = 'AgX'; sc.view_settings.look = 'AgX - Punchy'
sc.render.resolution_x, sc.render.resolution_y = 1280, 720
sc.view_settings.exposure = 0.0
# 가장자리 어둡게·필름 입자는 렌더 뒤 post.py에서(Blender 5 합성 노드 API가 바뀌어 여기서 안 함)
sc.render.filepath = OUT; bpy.ops.render.render(write_still=True); print('done', SHOT)
