# 병(파도) 하나를 Cycles 경로 추적으로 렌더해 실사 사진(jar_wave.webp)과 비교하는 시험. 배경은 실사 선반 사진을 멀리 세운 빛나는 판(유리에 비치고 휘어 보이게)
import bpy, sys, math, mathutils
out = sys.argv[sys.argv.index('--') + 1]
bpy.ops.wm.read_factory_settings(use_empty=True)
for f in ['jar.glb', 'contents.glb']:
    bpy.ops.import_scene.gltf(filepath='D:/handover-work/eeh/mori-3d/assets/models/' + f)
keep = {'jar_glass', 'jar_cork', 'jar_twine', 'sand_col', 'sand_top', 'water_side', 'water_top', 'foam'}
for o in list(bpy.data.objects):
    if o.type == 'MESH' and o.name not in keep: bpy.data.objects.remove(o)
sc = bpy.context.scene
# 유리: 진짜 투과·굴절(두께는 모델에 있음)
g = bpy.data.objects['jar_glass']; gm = bpy.data.materials.new('glass'); gm.use_nodes = True
b = gm.node_tree.nodes['Principled BSDF']
b.inputs['Base Color'].default_value = (0.97, 0.99, 0.98, 1); b.inputs['Roughness'].default_value = 0.0
b.inputs['IOR'].default_value = 1.5; b.inputs['Transmission Weight'].default_value = 1.0
g.data.materials.clear(); g.data.materials.append(gm)
# 받침: 검은 원기둥(반무광)
bpy.ops.mesh.primitive_cylinder_add(radius=0.24, depth=0.8, location=(0, 0, -0.4), vertices=128)
ped = bpy.context.object; pm = bpy.data.materials.new('ped'); pm.use_nodes = True
pb = pm.node_tree.nodes['Principled BSDF']; pb.inputs['Base Color'].default_value = (0.012, 0.012, 0.014, 1); pb.inputs['Roughness'].default_value = 0.45
ped.data.materials.append(pm)
# 배경: 실사 선반 사진을 빛나는 판으로(뒤 0.9m)
img = bpy.data.images.load(r'C:/Users/jsm03/AppData/Local/Temp/claude/3648cfa4d6966144/ae7a61f5-51bf-43a0-9296-2dfce0d2ac77/scratchpad/hf/kr/s/shelf0a.png')
bpy.ops.mesh.primitive_plane_add(size=1, location=(0, 2.2, 0.35), rotation=(math.radians(90), 0, 0))
bg = bpy.context.object; bg.scale = (4.6, 2.6, 1)
bm = bpy.data.materials.new('bg'); bm.use_nodes = True; nt = bm.node_tree; nt.nodes.clear()
tex = nt.nodes.new('ShaderNodeTexImage'); tex.image = img
em = nt.nodes.new('ShaderNodeEmission'); em.inputs['Strength'].default_value = 1.0
o2 = nt.nodes.new('ShaderNodeOutputMaterial'); nt.links.new(tex.outputs['Color'], em.inputs['Color']); nt.links.new(em.outputs[0], o2.inputs['Surface'])
bg.data.materials.append(bm)
# 빛: 왼쪽 앞 위 부드러운 판 + 오른쪽 뒤 가는 테두리 빛 + 위 따뜻한 등
def area(name, loc, rot, size, power, col):
    bpy.ops.object.light_add(type='AREA', location=loc); L = bpy.context.object; L.data.shape = 'RECTANGLE'
    L.data.size, L.data.size_y = size; L.data.energy = power; L.data.color = col
    d = mathutils.Vector((0, 0, 0.1)) - mathutils.Vector(loc); L.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler(); return L
area('key', (-0.6, -0.55, 0.55), None, (0.25, 0.7), 40, (1, 0.82, 0.62))
area('rim', (0.45, 0.35, 0.4), None, (0.06, 0.6), 18, (1, 0.8, 0.55))
area('top', (0, 0, 0.9), None, (0.3, 0.3), 12, (1, 0.78, 0.55))
# 카메라: 실사처럼 정면, 살짝 위
cam = bpy.data.cameras.new('cam'); cam.lens = 55; cam.dof.use_dof = True; cam.dof.aperture_fstop = 2.8; cam.dof.focus_distance = 1.25
co = bpy.data.objects.new('cam', cam); sc.collection.objects.link(co); sc.camera = co
co.location = (0, -1.25, 0.22); co.rotation_euler = (math.radians(85), 0, 0)
w = sc.world or bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs['Color'].default_value = (0.02, 0.015, 0.01, 1)
sc.render.engine = 'CYCLES'; sc.cycles.samples = 192; sc.cycles.use_denoising = True
sc.cycles.max_bounces = 16; sc.cycles.transmission_bounces = 16; sc.cycles.glossy_bounces = 8
try:
    pr = bpy.context.preferences.addons['cycles'].preferences; pr.compute_device_type = 'OPTIX'; pr.get_devices()
    for d in pr.devices: d.use = True
    sc.cycles.device = 'GPU'
except Exception as e: print('cpu', e)
sc.view_settings.view_transform = 'AgX'; sc.render.resolution_x, sc.render.resolution_y = 1280, 720
sc.render.filepath = out; bpy.ops.render.render(write_still=True); print('done')
