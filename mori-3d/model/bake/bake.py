# mori 가게(shop.glb)에 간접광(벽·바닥에서 튕겨 퍼지는 빛)과 구석 그늘을 구워 넣음.
# 결과: shop_lm.glb(두 번째 UV 'LM' 추가), lm.png(간접광, 정규화한 sRGB), ao.png(구석 그늘), lm.json(정규화 배율)
# 실행: blender -b --python bake.py -- <src.glb> <out_dir> [size] [samples]
import bpy, sys, math, json, os
import numpy as np

argv = sys.argv[sys.argv.index('--') + 1:]
SRC, OUT = argv[0], argv[1]
SIZE = int(argv[2]) if len(argv) > 2 else 4096
SAMPLES = int(argv[3]) if len(argv) > 3 else 512
os.makedirs(OUT, exist_ok=True)

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=SRC)
scn = bpy.context.scene
scn.render.engine = 'CYCLES'
prefs = bpy.context.preferences.addons['cycles'].preferences
prefs.compute_device_type = 'OPTIX'
prefs.get_devices()
for d in prefs.devices: d.use = d.type == 'OPTIX'
scn.cycles.device = 'GPU'
scn.cycles.samples = SAMPLES

# 밤: 하늘은 아주 어둡게(웹의 HemisphereLight 0x4a3a2c / 0x120c08 정도)
w = bpy.data.worlds.new('night'); scn.world = w; w.use_nodes = True
bg = w.node_tree.nodes['Background']; bg.inputs[0].default_value = (0.012, 0.009, 0.007, 1); bg.inputs[1].default_value = 1.0

# 웹(store.js) 조명을 그대로 옮김. three.js 좌표 (x, y, z) → 블렌더 (x, -z, y). 세기는 칸델라 × 4π를 와트로(상대 비율만 맞춤)
def col(h): return tuple(((h >> s) & 255) / 255 for s in (16, 8, 0))
def b(x, y, z): return (x, -z, y)
def point(name, h, cd, p, radius=0.05):
    L = bpy.data.lights.new(name, 'POINT'); L.color = col(h); L.energy = cd * 4 * math.pi; L.shadow_soft_size = radius
    o = bpy.data.objects.new(name, L); o.location = b(*p); scn.collection.objects.link(o)
def spot(name, h, cd, p, t, angle, blend):
    from mathutils import Vector
    L = bpy.data.lights.new(name, 'SPOT'); L.color = col(h); L.energy = cd * 4 * math.pi; L.spot_size = angle * 2; L.spot_blend = blend; L.shadow_soft_size = 0.08
    o = bpy.data.objects.new(name, L); o.location = b(*p); scn.collection.objects.link(o)
    d = Vector(b(*t)) - Vector(b(*p)); o.rotation_mode = 'QUATERNION'; o.rotation_quaternion = d.to_track_quat('-Z', 'Y')
point('spillWin', 0xffb072, 2.2, (-2.4, 1.1, 4.7))
point('spillDoor', 0xffb072, 0.9, (0.95, 1.3, 4.45))
point('sconce', 0xffb070, 6, (0.95, 3.35, 4.6))
point('street', 0xffa860, 4, (-9, 3.2, 9))
point('counter', 0xffb070, 3, (0, 0.25, -1.2))
point('pend', 0xffb070, 5, (-2.1, 2.3, -0.8))
point('shelfL', 0xffb070, 3, (-2, 1.9, -4.9)); point('shelfR', 0xffb070, 3, (2, 1.9, -4.9))
spot('spot', 0xffc48a, 20, (0, 3.25, -0.9), (0, 0, -1.2), 0.8, 0.85)
spot('disp', 0xfff3e4, 7, (-0.05, 2.9, -3.4), (0.2, 0.96, -4.3), 0.26, 1.0)

point('sconceL', 0xffc488, 1.4, (-0.03, 1.95, 4.32)); point('sconceR', 0xffc488, 1.4, (1.93, 1.95, 4.32))   # 문 양옆 황동 벽등(2026-11-27)

# 웹에서 입히는 재질 사진의 평균 색 × 웹의 tint(store.js SKIN)를 굽기 재질의 바탕색으로 씀: 튕긴 빛의 색과 세기가 웹 화면과 맞도록.
# 굽는 동안만 복사본을 쓰고, 내보내기 전에 원래 재질로 되돌림(웹이 재질 이름으로 사진을 찾음)
WAL, HER, LEA, PLA, NER = (0.3407, 0.2006, 0.1197), (0.2938, 0.1628, 0.0749), (0.082, 0.027, 0.0054), (0.2724, 0.2224, 0.1536), (0.0504, 0.0538, 0.0521)
def k(c, t): return tuple(v * t for v in c)
ALB = {'Lime and chalk': k(WAL, 0.2), 'Smoked oak': k(WAL, 0.2), 'Quarter sawn oak': k(WAL, 0.42), 'Basalt and shell terrazzo': NER, 'Umbrian earth render': k(PLA, 0.2)}
PART = {('room_floor', 'Smoked oak'): k(HER, 0.32), ('door', 'Smoked oak'): k(WAL, 0.26), ('shelf', 'Quarter sawn oak'): k(WAL, 0.24),
        ('stool_', 'Quarter sawn oak'): k(LEA, 0.75), ('counter_center', 'Quarter sawn oak'): NER}   # (맨 위 부모 이름 앞부분, 재질) → 색
BRASS = (0.78, 0.55, 0.28)
def top(o):
    while o.parent: o = o.parent
    return o.name
orig, made = [], {}
for o in [o for o in scn.objects if o.type == 'MESH']:
    root = top(o)
    for slot in o.material_slots:
        m = slot.material
        if not m: continue
        n = m.name.split('.')[0]
        rgb = next((c for (p, mn), c in PART.items() if root.startswith(p) and n == mn), None); metal = 0.0
        if rgb is None and root.startswith('stool_') and n == 'Blackened steel': rgb, metal = BRASS, 1.0
        if rgb is None and n in ALB: rgb = ALB[n]
        if rgb is None and n == 'Aged brass': rgb, metal = BRASS, 1.0
        if rgb is None: continue
        key = (n, rgb, metal)
        if key not in made:
            c = m.copy(); bs = c.node_tree.nodes.get('Principled BSDF')
            for l in list(bs.inputs['Base Color'].links): c.node_tree.links.remove(l)
            bs.inputs['Base Color'].default_value = (*rgb, 1); bs.inputs['Metallic'].default_value = metal
            made[key] = c
        orig.append((slot, m)); slot.material = made[key]
print('repainted', len(orig), 'slots', len(made), 'materials')

meshes = [o for o in scn.objects if o.type == 'MESH']
# 두 번째 UV 'LM': 모든 메시를 한 장(아틀라스)에 겹치지 않게 펼침
for o in meshes:
    lm = o.data.uv_layers.new(name='LM'); o.data.uv_layers.active = lm
bpy.ops.object.select_all(action='DESELECT')
for o in meshes: o.select_set(True)
bpy.context.view_layer.objects.active = meshes[0]
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=0.002, area_weight=0.0, scale_to_bounds=False)
bpy.ops.uv.pack_islands(margin=0.002, rotate=True)
bpy.ops.object.mode_set(mode='OBJECT')
print('UV done', len(meshes))

def target(img):   # 모든 재질에 굽기 대상 이미지 노드를 활성으로
    for o in meshes:
        for slot in o.material_slots:
            m = slot.material
            if not m: continue
            m.use_nodes = True
            n = m.node_tree.nodes.get('BAKE') or m.node_tree.nodes.new('ShaderNodeTexImage'); n.name = 'BAKE'
            n.image = img; m.node_tree.nodes.active = n

def grab(img):
    return np.array(img.pixels[:], dtype=np.float32).reshape(SIZE, SIZE, 4)[..., :3]

def write(name, rgb):   # sRGB로 인코딩한 8비트 PNG(어두운 쪽 계조 보존). 블렌더 이미지 좌표 그대로(아래가 v=0)
    img = bpy.data.images.new(name, SIZE, SIZE, alpha=False, float_buffer=False)
    img.colorspace_settings.name = 'Non-Color'
    rgb = np.clip(rgb, 0, None)
    enc = np.where(rgb <= 0.0031308, rgb * 12.92, 1.055 * np.power(rgb, 1 / 2.4) - 0.055)
    px = np.ones((SIZE, SIZE, 4), np.float32); px[..., :3] = np.clip(enc, 0, 1)
    img.pixels[:] = px.ravel(); img.filepath_raw = os.path.join(OUT, name + '.png'); img.file_format = 'PNG'; img.save()

# 1) 간접광(색 없이 빛만)
lmImg = bpy.data.images.new('LMf', SIZE, SIZE, alpha=False, float_buffer=True)
target(lmImg)
bpy.ops.object.bake(type='DIFFUSE', pass_filter={'INDIRECT'}, margin=8, use_clear=True)
lm = grab(lmImg)
scale = float(np.percentile(lm[lm > 0], 99.5)) if (lm > 0).any() else 1.0
write('lm', lm / scale)
print('LM done scale', scale)

# 2) 구석 그늘
scn.cycles.samples = max(64, SAMPLES // 4)
w.light_settings.distance = 0.6   # 구석 그늘은 0.6m 안의 가림만 셈(기본 10m면 방 안 전체가 가려진 것으로 나옴)
aoImg = bpy.data.images.new('AOf', SIZE, SIZE, alpha=False, float_buffer=True)
target(aoImg)
bpy.ops.object.bake(type='AO', margin=8, use_clear=True)
ao = grab(aoImg)
write('ao', np.power(np.clip(ao, 0, 1), 2.2))   # write()가 sRGB로 감싸므로 미리 풀어 둠(결과 PNG 값 = AO 그대로)
print('AO done')

# 굽기 노드는 지우고 내보냄(재질은 원래대로)
for o in meshes:
    for slot in o.material_slots:
        m = slot.material
        if m and m.node_tree.nodes.get('BAKE'): m.node_tree.nodes.remove(m.node_tree.nodes['BAKE'])
for slot, m in orig: slot.material = m   # 굽기용 색 복사본을 원래 재질로 되돌림
for c in made.values(): bpy.data.materials.remove(c)
for o in meshes: o.data.uv_layers.active = o.data.uv_layers['UVMap']
for o in list(scn.objects):
    if o.type == 'LIGHT': bpy.data.objects.remove(o)
bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, 'shop_lm.glb'), export_format='GLB', use_selection=False, export_texcoords=True, export_normals=True, export_apply=False)
json.dump({'scale': scale, 'size': SIZE, 'samples': SAMPLES}, open(os.path.join(OUT, 'lm.json'), 'w'))
print('ALL DONE')
