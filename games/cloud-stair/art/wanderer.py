"""Generate the skinned, Z-up mountain traveller without hand-built mesh dependencies.

Run with Blender: blender -b -t 2 --python art/wanderer.py -- art/wanderer.glb
Named deform bones drive continuous stance, IK strides, and two authored falling silhouettes.
"""
import bpy
import math
import os
import sys
from math import cos, pi, sin
from mathutils import Vector

bpy.ops.wm.read_factory_settings(use_empty=True)
meshes=[]

def mat(name,rgb,rough=.82,metal=0):
    m=bpy.data.materials.new(name);m.use_nodes=True
    n=m.node_tree.nodes.get('Principled BSDF')
    n.inputs['Base Color'].default_value=(*rgb,1)
    n.inputs['Roughness'].default_value=rough
    n.inputs['Metallic'].default_value=metal
    return m

ivory=mat('Hemp',(.49,.49,.412),.91)
coat=mat('InkLinen',(.056,.112,.136),.88)
fold=mat('BlueLining',(.122,.197,.210),.91)
pants=mat('CharcoalLinen',(.055,.069,.063),.93)
sole=mat('BootLeather',(.023,.029,.029),.68)
skin=mat('FaceAndHands',(.517,.309,.198),.63)
hair=mat('BlackHair',(.025,.019,.019),.42)
hairlight=mat('HairCord',(.049,.031,.022),.53)
belt=mat('WineSilk',(.27,.024,.024),.64)
trim=mat('OldBronze',(.47,.29,.135),.41,.43)

# Named metric joint layout; keep centered feet above the stage surface.
JOINTS=[
 ('Pelvis',(0,0,.806),(0,0,.979),None),
 ('Spine',(0,0,.979),(0,-.013,1.172),'Pelvis'),
 ('Chest',(0,-.013,1.172),(0,-.033,1.398),'Spine'),
 ('Head',(0,-.033,1.398),(0,-.033,1.694),'Chest'),
]
for name,s in [('L',1),('R',-1)]:
    JOINTS += [
      ('Thigh'+name,(s*.099,0,.812),(s*.109,-.026,.458),'Pelvis'),
      ('Shin'+name,(s*.109,-.026,.458),(s*.112,.003,.107),'Thigh'+name),
      ('Foot'+name,(s*.112,.003,.107),(s*.112,-.176,.052),'Shin'+name),
      ('Arm'+name,(s*.193,-.014,1.305),(s*.258,-.004,1.079),'Chest'),
      ('Forearm'+name,(s*.258,-.004,1.079),(s*.292,-.029,.873),'Arm'+name),
      ('Hand'+name,(s*.292,-.029,.873),(s*.307,-.055,.778),'Forearm'+name),
    ]

def bind(j):return lambda _p,_row: {j:1}
def blend(a,b,t):
    t=max(0,min(1,t));t=t*t*(3-2*t)
    return {a:1-t,b:t}
def body_weights(p,_row):
    return blend('Pelvis','Spine',(p[2]-.798)/.27) if p[2]<1.06 else blend('Spine','Chest',(p[2]-1.06)/.204)

def make(name,verts,faces,m,weights,rows=None,uv=None):
    mesh=bpy.data.meshes.new(name);mesh.from_pydata(verts,[],faces);mesh.update()
    if uv:
        layer=mesh.uv_layers.new(name='Weave')
        for loop in mesh.loops:layer.data[loop.index].uv=uv[loop.vertex_index]
    obj=bpy.data.objects.new(name,mesh);bpy.context.scene.collection.objects.link(obj);mesh.materials.append(m)
    for polygon in mesh.polygons:polygon.use_smooth=True
    for i,p in enumerate(verts):
        for label,strength in weights(p,rows[i] if rows else 0).items():
            if strength<=.0001:continue
            g=obj.vertex_groups.get(label) or obj.vertex_groups.new(name=label)
            g.add([i],strength,'REPLACE')
    meshes.append(obj);return obj

def loft(name,rings,m,weights,n=28,angle=(0,2*pi),folds=0,close=True):
    v=[];f=[];rows=[];uv=[]
    for row,(x,y,z,rx,ry) in enumerate(rings):
        for i in range(n+1):
            u=i/n;a=angle[0]+u*(angle[1]-angle[0])
            k=1+folds*(.58*sin(a*7+row*.33)+.29*sin(a*12-row*.47)+.13*cos(a*4+row*.9))
            v.append((x+sin(a)*rx*k,y-cos(a)*ry*k,z));rows.append(row);uv.append((u,row/(len(rings)-1)))
            if row and i:
                o=row*(n+1)+i
                f.append((o-n-2,o-n-1,o,o-1))
    if close:
        f.append(tuple(range(n-1,-1,-1)))
        f.append(tuple(range((len(rings)-1)*(n+1),(len(rings)-1)*(n+1)+n)))
    return make(name,v,f,m,weights,rows,uv)

def limb(name,path,radii,m,weights,n=16):
    v=[];f=[];rows=[];uv=[]
    for row,p in enumerate(path):
        p=Vector(p);a=Vector(path[max(0,row-1)]);b=Vector(path[min(row+1,len(path)-1)])
        tangent=(b-a).normalized()
        normal=tangent.cross(Vector((0,1,0))).normalized()
        if normal.length<.01:normal=tangent.cross(Vector((1,0,0))).normalized()
        binormal=tangent.cross(normal).normalized()
        rx,ry=radii[row]
        for i in range(n+1):
            u=i/n;theta=2*pi*u
            q=p+normal*(cos(theta)*rx)+binormal*(sin(theta)*ry)
            v.append(tuple(q));rows.append(row);uv.append((u,row/(len(path)-1)))
            if i and row:
                o=row*(n+1)+i
                f.append((o-n-2,o-n-1,o,o-1))
    f += [tuple(range(n-1,-1,-1)),tuple(range((len(path)-1)*(n+1),(len(path)-1)*(n+1)+n))]
    return make(name,v,f,m,weights,rows,uv)

def trimmed_curve(name,pts,radius,m,anchor):
    return limb(name,pts,[(radius,radius)]*len(pts),m,bind(anchor),10)

loft('Overlapping inner jacket',[
 (0,0,.779,.155,.111),(0,0,.835,.145,.115),(0,.003,.897,.135,.110),
 (0,.005,.972,.159,.111),(0,-.005,1.049,.161,.126),(0,-.009,1.106,.171,.130),
 (0,-.008,1.192,.181,.132),(0,-.009,1.262,.202,.121),(0,-.007,1.309,.172,.102),
 (0,-.024,1.351,.096,.074),(0,-.034,1.398,.066,.067),
],ivory,body_weights,folds=.083)
loft('Long open storm coat',[
 (0,.024,.641,.190,.135),(0,.024,.664,.185,.132),(0,.019,.738,.177,.135),
 (0,.014,.806,.165,.130),(0,.015,.875,.148,.127),(0,.012,.942,.152,.123),
 (0,.012,1.027,.165,.124),(0,.006,1.101,.175,.137),(0,.007,1.184,.192,.133),
 (0,.004,1.262,.208,.132),(0,-.001,1.307,.175,.118),(0,-.019,1.357,.089,.087),
],coat,body_weights,n=37,angle=(.37,2*pi-.37),folds=.133,close=False)
loft('Layered cloth sash',[
 (0,.010,.872,.150,.135),(0,.008,.888,.151,.138),(0,.006,.916,.153,.132),(0,.010,.934,.154,.129),
],fold,body_weights,folds=.07)
loft('Dark wine tie',[
 (0,-.029,1.342,.094,.081),(0,-.028,1.367,.096,.086),(0,-.034,1.397,.073,.075),
],belt,bind('Chest'),folds=.149)
trimmed_curve('Plaited sash seam',[(-.139,-.068,.892),(-.093,-.109,.899),(0,-.126,.908),(.079,-.113,.902),(.133,-.060,.89)],.007,trim,'Pelvis')
trimmed_curve('Lapels A',[(-.084,-.091,1.34),(-.130,-.117,1.278),(-.087,-.133,1.219),(-.011,-.138,1.113),(.062,-.110,1.03)],.014,fold,'Chest')
trimmed_curve('Lapels B',[(.081,-.1,1.342),(.107,-.121,1.282),(.101,-.131,1.218),(.045,-.141,1.152),(.008,-.143,1.117)],.010,fold,'Chest')
# Raised back fastening: the simulated silk begins still farther behind it.
loft('Exterior cloud brooch',[(0,.133,1.243,.021,.013),(0,.146,1.251,.051,.013),(0,.154,1.291,.056,.013),(0,.151,1.322,.022,.014)],trim,bind('Chest'),n=18)

# Elliptical sculpted profile with cheekbones and narrow chin, not a sphere at each feature.
loft('Neck',[(0,-.029,1.34,.061,.058),(0,-.032,1.39,.063,.062),(0,-.045,1.461,.059,.066)],skin,bind('Head'))
loft('Face contour',[
 (0,-.080,1.421,.031,.043),(0,-.078,1.434,.060,.064),
 (0,-.061,1.456,.076,.087),(0,-.050,1.481,.085,.091),
 (0,-.044,1.511,.096,.096),(0,-.040,1.536,.099,.083),
 (0,-.037,1.568,.098,.089),(0,-.031,1.598,.097,.087),
 (0,-.028,1.638,.089,.081),(0,-.028,1.669,.069,.065),(0,-.027,1.686,.032,.036),
],skin,bind('Head'),n=36)
loft('Sculpted nose bridge',[
 (0,-.139,1.485,.022,.014),(0,-.143,1.499,.026,.025),(0,-.149,1.509,.023,.025),
 (0,-.126,1.530,.017,.021),(0,-.120,1.556,.015,.015),(0,-.116,1.581,.009,.008),
],skin,bind('Head'),n=17)
trimmed_curve('Soft mouth',[(-.029,-.147,1.468),(0,-.156,1.466),(.028,-.147,1.468)],.0027,belt,'Head')
for sign in [-1,1]:
    x=.106*sign
    loft('Ear',[(x,-.018,1.477,.013,.012),(x,-.019,1.491,.019,.021),(x,-.016,1.527,.019,.023),(x,-.016,1.548,.012,.016)],skin,bind('Head'),n=16)
    trimmed_curve('Canthus',[(sign*.023,-.130,1.546),(sign*.039,-.126,1.547),(sign*.058,-.116,1.547),(sign*.074,-.104,1.549)],.0036,hair,'Head')
    trimmed_curve('Brow',[(sign*.023,-.128,1.562),(sign*.045,-.126,1.568),(sign*.077,-.107,1.566)],.0042,hair,'Head')
loft('Swept hair crown',[
 (0,.003,1.523,.091,.087),(0,.008,1.573,.109,.098),(0,.006,1.612,.113,.110),
 (0,.006,1.653,.113,.108),(0,.005,1.683,.100,.092),(0,.012,1.707,.074,.066),(0,.017,1.719,.036,.042),
],hair,bind('Head'),n=40,angle=(.44,2*pi-.44),folds=.034,close=False)
loft('Parted front hair',[
 (0,-.064,1.607,.082,.064),(0,-.044,1.639,.111,.088),(0,-.029,1.674,.104,.087),(0,-.008,1.707,.075,.066),(0,.015,1.724,.034,.045),
],hair,bind('Head'),n=36,folds=.048)
loft('Topknot',[
 (0,.046,1.702,.037,.036),(0,.056,1.721,.049,.045),(0,.059,1.777,.052,.047),
 (0,.047,1.796,.046,.044),(0,.042,1.808,.021,.020),
],hair,bind('Head'),n=29,folds=.07)
loft('Bronze knot ring',[(0,.052,1.722,.047,.044),(0,.054,1.733,.052,.048),(0,.055,1.745,.049,.046)],trim,bind('Head'),n=27)
trimmed_curve('Gold hair pin',[(-.052,.055,1.743),(.011,.053,1.752),(.075,.052,1.758)],.008,trim,'Head')
for sign in [-1,1]:
    for row in range(3):
        x=sign*(.081+row*.006)
        trimmed_curve('Dressed hair groove',[(x*.24,.045,1.707),(x*.81,.053,1.687),(x,.065,1.655),(x*.96,.069,1.611)],.004,hairlight,'Head')

for side,s in [('L',1),('R',-1)]:
    lw=lambda p,r:blend('Shin'+side,'Thigh'+side,(p[2]-.409)/.110)
    loft('Tapered trouser',[
      (s*.110,.013,.120,.047,.047),(s*.110,.006,.179,.051,.055),(s*.108,.012,.246,.056,.058),
      (s*.107,.012,.334,.065,.064),(s*.105,-.018,.422,.067,.063),(s*.107,-.018,.478,.068,.072),
      (s*.102,-.011,.573,.079,.080),(s*.098,-.001,.667,.083,.088),(s*.096,0,.754,.085,.083),
      (s*.096,0,.810,.087,.087),
    ],pants,lw,n=23,folds=.095)
    fw=lambda p,r:blend('Foot'+side,'Shin'+side,(p[2]-.092)/.064)
    loft('Stitched walking boot',[
      (s*.111,-.062,.017,.064,.123),(s*.111,-.060,.027,.067,.129),(s*.111,-.055,.047,.063,.117),
      (s*.111,-.048,.060,.061,.106),(s*.111,-.015,.081,.053,.073),
      (s*.111,.002,.114,.049,.053),(s*.111,.005,.151,.052,.053),(s*.110,.005,.182,.053,.054),
    ],sole,fw,n=25,folds=.049)
    loft('Boot lining',[(s*.110,.004,.173,.052,.053),(s*.110,.004,.180,.056,.056),(s*.110,.004,.190,.052,.052)],fold,bind('Shin'+side),n=21)
    aw=lambda p,r:blend('Forearm'+side,'Arm'+side,(p[2]-1.032)/.104)
    limb('Fitted travelling sleeve',[(s*.188,-.010,1.315),(s*.211,-.006,1.278),(s*.226,-.010,1.218),
         (s*.243,-.005,1.159),(s*.258,-.002,1.086),(s*.274,-.006,1.020),(s*.282,-.013,.962),(s*.291,-.026,.906)],
         [(0.075,.069),(.074,.068),(.062,.060),(.059,.057),(.053,.054),(.047,.049),(.043,.045),(.038,.041)],coat,aw,20)
    limb('Turned cuff',[(s*.286,-.024,.929),(s*.294,-.031,.900),(s*.296,-.036,.878)],
         [(.042,.042),(.045,.046),(.037,.039)],fold,bind('Forearm'+side),18)
    loft('Parted palm',[
      (s*.311,-.057,.783,.014,.019),(s*.310,-.052,.796,.025,.024),
      (s*.307,-.049,.816,.028,.029),(s*.303,-.044,.849,.030,.027),(s*.295,-.032,.886,.023,.025),
    ],skin,bind('Hand'+side),n=21)
    limb('Hand thumb',[(s*.286,-.051,.842),(s*.279,-.066,.815),(s*.284,-.072,.805)],[(.016,.014),(.012,.010),(.007,.007)],skin,bind('Hand'+side),13)

# One mesh with an actual skin and a small material palette. Keep the bones editable.
bpy.ops.object.select_all(action='DESELECT')
for o in meshes:o.select_set(True)
bpy.context.view_layer.objects.active=meshes[0];bpy.ops.object.join()
obj=bpy.context.object;obj.name='WandererSkin';obj.data.name='WandererSkin'
rigdata=bpy.data.armatures.new('WandererRig')
rig=bpy.data.objects.new('WandererRig',rigdata);bpy.context.scene.collection.objects.link(rig)
bpy.context.view_layer.objects.active=rig
bpy.ops.object.mode_set(mode='EDIT')
for name,head,tail,parent in JOINTS:
    b=rigdata.edit_bones.new(name);b.head=head;b.tail=tail
    if parent:b.parent=rigdata.edit_bones[parent]
bpy.ops.object.mode_set(mode='OBJECT')
mod=obj.modifiers.new('Deform','ARMATURE');mod.object=rig
obj.parent=rig
path=os.path.abspath(sys.argv[sys.argv.index('--')+1]) if '--' in sys.argv else os.path.abspath('art/wanderer.glb')
bpy.ops.export_scene.gltf(filepath=path,export_format='GLB',export_yup=True,export_animations=False,export_draco_mesh_compression_enable=False)
print('WANDERER_OK',os.path.getsize(path), 'vertices',len(obj.data.vertices))
