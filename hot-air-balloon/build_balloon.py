import bpy, math, json
from pathlib import Path
from mathutils import Vector

OUT=Path(__file__).resolve().parent
bpy.ops.object.select_all(action='SELECT'); bpy.ops.object.delete(use_global=False)
scene=bpy.context.scene; scene.unit_settings.system='METRIC'
root=bpy.data.objects.new('BALLOON_ROOT',None); scene.collection.objects.link(root)
def material(name,color,metal=0,rough=.55):
 m=bpy.data.materials.new(name);m.diffuse_color=(*color,1);m.use_nodes=True
 n=m.node_tree.nodes.get('Principled BSDF');n.inputs['Base Color'].default_value=(*color,1);n.inputs['Roughness'].default_value=rough;n.inputs['Metallic'].default_value=metal
 return m
colors=[material('Gore | oxblood',(.38,.025,.045)),material('Gore | champagne',(.83,.69,.42)),material('Gore | peacock',(.025,.24,.27)),material('Gore | warm ivory',(.87,.80,.62))]
wicker=material('Handwoven willow',(.32,.15,.055)); dark=material('Leather edge binding',(.055,.025,.014)); brass=material('Burner brass',(.49,.29,.07),.8,.26); steel=material('Burner black steel',(.045,.052,.06),.8,.28)
def xyz(x,y,z):return (x,-z,y)
def box(name,pos,size,mat,bevel=.02):
 bpy.ops.mesh.primitive_cube_add(size=1,location=xyz(*pos));o=bpy.context.object;o.name=name;o.dimensions=(size[0],size[2],size[1]);bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
 if bevel:
  mod=o.modifiers.new('Soft edges','BEVEL');mod.width=bevel;mod.segments=2;bpy.ops.object.modifier_apply(modifier=mod.name)
 o.data.materials.append(mat);o.parent=root;return o
def line(name,a,b,r,mat):
 av,bv=Vector(xyz(*a)),Vector(xyz(*b));d=bv-av
 bpy.ops.mesh.primitive_cylinder_add(vertices=8,radius=r,depth=d.length,location=(av+bv)/2);o=bpy.context.object;o.name=name;o.rotation_euler=d.to_track_quat('Z','Y').to_euler();o.data.materials.append(mat);o.parent=root;return o
def join(parts,name):
 bpy.ops.object.select_all(action='DESELECT')
 for o in parts:o.select_set(True)
 bpy.context.view_layer.objects.active=parts[0];bpy.ops.object.join();o=parts[0];o.name=name;return o

# Closed basket, genuinely woven slats, padded rim, four suspension uprights.
parts=[box('Basket floor',(0,.16,0),(2.45,.25,1.85),wicker)]
for y in range(12):
 h=.32+y*.085
 for z in [-.90,.90]:parts.append(box('Willow horizontal',(0,h,z),(2.4,.045,.055),wicker,.006))
 for x in [-1.2,1.2]:parts.append(box('Willow horizontal',(x,h,0),(.055,.045,1.8),wicker,.006))
for i in range(32):
 x=-1.16+i*2.32/31
 for z in [-.9,.9]:parts.append(box('Willow vertical',(x,.78,z+.012*math.sin(i)),(.027,1.02,.035),wicker,.004))
for i in range(24):
 z=-.85+i*1.7/23
 for x in [-1.2,1.2]:parts.append(box('Willow vertical',(x,.78,z),(.035,1.02,.027),wicker,.004))
join(parts,'Woven_Basket')
for z in [-.92,.92]:box('Padded basket rim',(0,1.36,z),(2.53,.16,.16),dark,.06)
for x in [-1.23,1.23]:box('Padded basket rim',(x,1.36,0),(.16,.16,1.85),dark,.06)
for x in [-1,1]:
 for z in [-.7,.7]:line('Upright',(x,1.35,z),(x*.78,2.95,z*.78),.034,steel)
for x in [-.45,.45]:
 bpy.ops.mesh.primitive_cylinder_add(vertices=20,radius=.27,depth=.76,location=xyz(x,.72,.48));o=bpy.context.object;o.name='Propane cylinder';o.data.materials.append(brass);o.parent=root
 box('Burner throat',(x,2.95,0),(.48,.35,.48),steel,.04)
for z in [-.6,.6]:line('Burner frame',(-.85,2.76,z),(.85,2.76,z),.035,brass)

N=24; RINGS=49; WIDTH=5
def point(t,a):
 r=.87*(1-t)+7.1*math.sin(math.pi*t)**.52*(.42+.58*t)
 # Each gore has a subtle inflated bulge between sewn load tapes.
 r*=1+.017*math.sin(a*N/2)**2
 return (r*math.cos(a),3.75+14.4*t,r*math.sin(a))
def collapsed(p,t,a):
 x,y,z=p
 return (1.2+15.8*t+.22*math.sin(a*3+t*15),.22+.18*math.sin(t*48+a*3)**2+.06*math.cos(a*9),z*.58+.14*math.sin(t*31+a*4))
def side(p,t,a):
 x,y,z=p
 return ((y-3.75)*.95, 3.75+x*.61+2.6*math.sin(math.pi*t),z*.9)
for gore in range(N):
 verts=[];params=[]
 for j in range(RINGS):
  t=j/(RINGS-1)
  for k in range(WIDTH):
   a=2*math.pi*(gore+k/(WIDTH-1))/N;verts.append(xyz(*point(t,a)));params.append((t,a))
 faces=[]
 for j in range(RINGS-1):
  for k in range(WIDTH-1):
   q=j*WIDTH+k;faces.append((q,q+1,q+1+WIDTH,q+WIDTH))
 mesh=bpy.data.meshes.new('Sewn nylon gore');mesh.from_pydata(verts,[],faces);mesh.update();o=bpy.data.objects.new('Envelope_Gore_%02d'%gore,mesh);scene.collection.objects.link(o);o.parent=root;o.data.materials.append(colors[gore%4])
 for p in mesh.polygons:p.use_smooth=True
 o.shape_key_add(name='Basis')
 for name,fn in [('Collapsed',collapsed),('SideInflated',side)]:
  key=o.shape_key_add(name=name)
  for i,(t,a) in enumerate(params):key.data[i].co=xyz(*fn(point(t,a),t,a))
 # Author animation for Blender inspection; browser drives the same morphs.
 c=o.data.shape_keys.key_blocks['Collapsed'];s=o.data.shape_keys.key_blocks['SideInflated']
 for frame,cv,sv in [(1,1,0),(40,1,0),(240,0,1),(360,0,0),(440,0,0)]:
  c.value=cv;s.value=sv;c.keyframe_insert('value',frame=frame);s.keyframe_insert('value',frame=frame)
 # UVs for later fabric replacement.
 uv=mesh.uv_layers.new(name='Gore UV')
 for poly in mesh.polygons:
  for li in poly.loop_indices:
   vi=mesh.loops[li].vertex_index;t,a=params[vi];uv.data[li].uv=(a/(2*math.pi),t)
 # Load tape down each seam, sharing the envelope's deformation keys.
 a=2*math.pi*gore/N;vv=[];pp=[]
 for j in range(RINGS):
  t=j/(RINGS-1)
  for da in [-.003,.003]:vv.append(xyz(*point(t,a+da)));pp.append((t,a+da))
 mm=bpy.data.meshes.new('Load tape');mm.from_pydata(vv,[],[(i,i+1,i+3,i+2) for i in range(0,(RINGS-1)*2,2)]);mm.update();tape=bpy.data.objects.new('Envelope_Tape_%02d'%gore,mm);scene.collection.objects.link(tape);tape.parent=root;tape.data.materials.append(colors[1]);tape.shape_key_add(name='Basis')
 for name,fn in [('Collapsed',collapsed),('SideInflated',side)]:
  key=tape.shape_key_add(name=name)
  for i,(t,aa) in enumerate(pp):key.data[i].co=xyz(*fn(point(t,aa),t,aa))
 c=tape.data.shape_keys.key_blocks['Collapsed'];s=tape.data.shape_keys.key_blocks['SideInflated']
 for frame,cv,sv in [(1,1,0),(40,1,0),(240,0,1),(360,0,0),(440,0,0)]:
  c.value=cv;s.value=sv;c.keyframe_insert('value',frame=frame);s.keyframe_insert('value',frame=frame)

# Fan is an independent assembly, left at the launch site by the runtime.
fan=bpy.data.objects.new('Inflation_Fan_Base',None);scene.collection.objects.link(fan);fan.parent=root
base=box('Fan wheeled skid',(2.3,.22,0),(.85,.16,1.05),steel);base.parent=fan
bpy.ops.mesh.primitive_torus_add(major_segments=32,minor_segments=8,major_radius=.52,minor_radius=.065,location=xyz(2.3,.83,0),rotation=(0,math.pi/2,0));housing=bpy.context.object;housing.name='Fan safety cage';housing.data.materials.append(steel);housing.parent=fan
rotor=bpy.data.objects.new('Fan_Rotor',None);scene.collection.objects.link(rotor);rotor.location=xyz(2.3,.83,0);rotor.parent=fan
for i in range(5):
 a=i*math.pi*2/5;o=box('Fan blade',(0,.26*math.cos(a),.26*math.sin(a)),(.045,.12,.52),brass,.025);o.parent=rotor;o.rotation_euler.x=a
for i in range(8):
 a=i*math.pi*2/8;o=line('Fan cage spoke',(2.36,.83,0),(2.36,.83+.5*math.cos(a),.5*math.sin(a)),.01,steel);o.parent=fan
scene.frame_end=440;scene.render.fps=24;scene.frame_set(1)
bpy.ops.wm.save_as_mainfile(filepath=str(OUT/'hot-air-balloon-editable.blend'))
# Export upright basis plus morph targets; runtime controls all flight and destruction.
for o in bpy.data.objects:
 if o.type=='MESH' and o.data.shape_keys:
  o.data.shape_keys.animation_data_clear()
  for k in o.data.shape_keys.key_blocks:k.value=0
bpy.ops.object.select_all(action='SELECT')
bpy.ops.export_scene.gltf(filepath=str(OUT/'balloon.glb'),export_format='GLB',use_selection=True,export_yup=True,export_animations=False,export_morph=True,export_extras=True)
print('BALLOON_EXPORT_COMPLETE',flush=True)
