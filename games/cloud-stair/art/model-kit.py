"""Build the game-ready jade stair, mountain gate, pine and scholar's rock.

blender -b -t 2 --python art/model-kit.py -- art/shanmen-kit.glb
All dimensions use Blender Z-up; the glTF exporter converts to the game's Y-up.
The joined meshes keep material slots but avoid a draw call for each carving/tile.
"""
import bpy
import math
import os
import random
import sys
from math import pi, sin, cos
from mathutils import Vector

bpy.ops.wm.read_factory_settings(use_empty=True)
rng = random.Random(14707)

def material(name, rgb, roughness, metal=0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    bsdf = m.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (*rgb, 1)
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metal
    return m

J = material("PaleJade", (.55,.66,.55), .34)
K = material("DarkJade", (.145,.25,.22), .55)
B = material("AgedGold", (.47,.29,.111), .33, .63)
T = material("WarmTimber", (.157,.066,.038), .77)
U = material("SmokedTimber", (.063,.037,.028), .73)
R = material("RoofGlaze", (.076,.161,.147), .31, .24)
D = material("RoofUnlit", (.047,.073,.065), .62)
L = material("LampPaper", (.96,.55,.24), .73)
bsdf = L.node_tree.nodes.get("Principled BSDF")
bsdf.inputs["Emission Color"].default_value = (.85,.38,.083,1)
bsdf.inputs["Emission Strength"].default_value = .75
S = material("GreyStone", (.144,.214,.202), .86)
color_node=S.node_tree.nodes.new("ShaderNodeVertexColor")
color_node.layer_name="CliffTints"
S.node_tree.links.new(color_node.outputs["Color"],S.node_tree.nodes.get("Principled BSDF").inputs["Base Color"])
G = material("SoftMoss", (.120,.206,.096), .96)
F = material("PineNeedle", (.047,.122,.065), .85)
H = material("PineTips", (.095,.16,.075), .85)

parts = []

def register(o, m, smooth=False):
    o.data.materials.append(m)
    if smooth:
        for p in o.data.polygons:
            p.use_smooth = True
    parts.append(o)
    return o

def mesh(name, verts, faces, m, smooth=False, smooth_faces=None):
    data = bpy.data.meshes.new(name)
    data.from_pydata(verts, [], faces)
    data.update()
    obj = bpy.data.objects.new(name, data)
    bpy.context.scene.collection.objects.link(obj)
    if smooth_faces:
        for idx in smooth_faces:
            data.polygons[idx].use_smooth = True
    return register(obj, m, smooth)

def bevel(o, width, seg=2, weighted=True):
    mod = o.modifiers.new("Minute edge rounding","BEVEL")
    mod.width = width
    mod.segments = seg
    mod.limit_method = 'ANGLE'
    mod.angle_limit = .46
    if weighted:
        wn = o.modifiers.new("Weight sculpted faces","WEIGHTED_NORMAL")
        wn.keep_sharp = True
    return o

def block(name, m, loc, dims, radius=.012, tilt=0):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc)
    o = bpy.context.object
    o.name = name
    o.scale = dims
    o.rotation_euler[1] = tilt
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    register(o,m)
    return bevel(o,radius) if radius else o

def turned(name,m,x,y,profile,count=24):
    verts = [(x+rx*cos(i/count*2*pi),y+ry*sin(i/count*2*pi),z) for z,rx,ry in profile for i in range(count)]
    faces = []
    for k in range(len(profile)-1):
        for i in range(count):
            j=(i+1)%count
            faces.append((k*count+i,k*count+j,(k+1)*count+j,(k+1)*count+i))
    sides = len(faces)
    faces.append(tuple(range(count-1,-1,-1)))
    faces.append(tuple(range((len(profile)-1)*count,len(profile)*count)))
    return mesh(name,verts,faces,m,smooth_faces=range(sides))

def curve_pts(name,m,pts,r=.013):
    curve = bpy.data.curves.new(name,"CURVE")
    curve.dimensions='3D'
    curve.bevel_depth=r
    curve.resolution_u=5
    curve.bevel_resolution=1
    curve.use_fill_caps=True
    spl=curve.splines.new('BEZIER')
    spl.bezier_points.add(len(pts)-1)
    for i,p in enumerate(pts):
        b=spl.bezier_points[i]
        b.co=p[:3]
        b.handle_left_type=b.handle_right_type='AUTO'
        if len(p)>3:b.radius=p[3]
    o=bpy.data.objects.new(name,curve)
    bpy.context.scene.collection.objects.link(o)
    bpy.ops.object.select_all(action="DESELECT")
    o.select_set(True)
    bpy.context.view_layer.objects.active=o
    bpy.ops.object.convert(target='MESH')
    return register(bpy.context.object,m,True)

def make_cloud_engraving(x, z, scale, y=-.236, material=B):
    pts=[(-.58,-.01),(-.42,.17),(-.20,.14),(-.12,.35),(.12,.40),(.28,.26),(.54,.25),(.61,.10),(.46,.01),(.05,.02)]
    curve_pts("Ruyi scroll",material,[(x+px*scale,y,z+pz*scale) for px,pz in pts],.01*scale/.28)

def join(name):
    global parts
    bpy.ops.object.select_all(action="DESELECT")
    for o in parts:
        bpy.context.view_layer.objects.active=o
        try:
            for mod in list(o.modifiers):
                bpy.ops.object.modifier_apply(modifier=mod.name)
        except RuntimeError:
            pass
    for o in parts:o.select_set(True)
    bpy.context.view_layer.objects.active=parts[0]
    bpy.ops.object.join()
    o=bpy.context.object
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    o.name=name
    o.data.name=name
    budget={"JadeStair":.47,"MountainGate":.54,"WindPine":.65}.get(name)
    if budget:
        mod=o.modifiers.new("Game mesh budget","DECIMATE")
        mod.ratio=budget
        mod.use_collapse_triangulate=True
        bpy.ops.object.modifier_apply(modifier=mod.name)
    parts=[]
    return o

# A stair has a solid rounded jade top, worn chamfers and a separate carved skirt.
outline=[]
for k,(cx,cy) in enumerate([(0.455,.43),(-.455,.43),(-.455,-.43),(.455,-.43)]):
    for j in range(7):
        a=(k*90+j*15)*pi/180
        outline.append((cx+.045*cos(a),cy+.070*sin(a)))
n=len(outline)

def jade_slab(levels, name, mat, pad=0):
    verts=[]
    for h,scale in levels:
        for i,(x,y) in enumerate(outline):
            wear=sin(i*2.1+pad)*.004+sin(i*.53)*.004
            verts.append((x*(scale+wear),y*(scale+wear),h+wear*.16))
    faces=[tuple(range(n-1,-1,-1))]
    for layer in range(len(levels)-1):
        for i in range(n):
            j=(i+1)%n
            faces.append((layer*n+i,layer*n+j,(layer+1)*n+j,(layer+1)*n+i))
    faces.append(tuple(range((len(levels)-1)*n,len(levels)*n)))
    o=mesh(name,verts,faces,mat,smooth_faces=range(1,len(faces)-1))
    wn=o.modifiers.new("Stone top normal","WEIGHTED_NORMAL")
    wn.keep_sharp=True
    return o

jade_slab([(-.32,.78),(-.302,.87),(-.265,.91),(-.175,.91),(-.161,.90)],"weathered plinth",K)
jade_slab([(-.183,.91),(-.162,.95),(-.130,.986),(-.112,1),(-.054,1),(-.022,.975),(-.005,.935),(0,.903)],"sculpted jade upper",J)
for front in [-1,1]:
    y=front*.487
    curve_pts("Inlaid jade side",K,[(-.43,y*.99,-.094),(-.403,y,-.121),(-.23,y,-.126),(0,y,-.126),(.23,y,-.126),(.403,y,-.121),(.43,y*.99,-.094)],.005)
    for x in [-.3,0,.3]:
        block("thin gold socket",B,(x,y,-.092),(.045,.009,.029),.003)
join("JadeStair")

# Mountain gate. Full tiled curves and silhouettes are actually modeled, rather than painted on.
for side in [-1,1]:
    x=side*1.21
    block("foundation lower",K,(x,0,.075),(.522,.55,.15),.035)
    block("foundation pale",J,(x,0,.181),(.437,.481,.11),.028)
    turned("Lotus foot",J,x,0,[(.208,.196,.202),(.237,.208,.212),(.276,.199,.204),(.304,.168,.166),(.324,.152,.152)])
    turned("Timber pillar",T,x,-.007,[(.289,.129,.133),(.37,.147,.15),(.59,.155,.157),(1.38,.142,.144),(1.96,.135,.135),(2.18,.148,.14),(2.30,.153,.151)])
    for h in [.405,1.894]:
        turned("weathered ring",U,x,-.002,[(h,.158,.158),(h+.016,.163,.160),(h+.049,.158,.156)])
    for h in [.338,1.97,2.065]:
        turned("aged brass band",B,x,-.002,[(h,.158,.159),(h+.019,.165,.163),(h+.039,.158,.159)])
    for i in range(3):
        block("dougong bracket",U,(x,-.008,2.015+i*.115),(.33+i*.146,.268+i*.071,.080),.014)
        block("bracket pale wood",T,(x,-.025,2.068+i*.116),(.49+i*.115,.219+i*.071,.056),.014)
    # Two paper lanterns hang inside the corners.
    lx=side*.935
    curve_pts("lamp hook",B,[(lx,.03,2.24),(lx,-.083,2.135),(lx,-.089,2.012)],.012)
    turned("silk lantern",L,lx,-.087,[(1.73,.076,.076),(1.78,.101,.104),(1.852,.116,.115),(1.924,.099,.103),(1.959,.071,.081)],20)
    for a in range(10):
        e=2*pi*a/10
        curve_pts("silk rib",U,[(lx+.074*cos(e),-.087+.073*sin(e),1.744),(lx+.117*cos(e),-.087+.117*sin(e),1.84),(lx+.073*cos(e),-.087+.081*sin(e),1.949)],.004)
    for h,rr in [(1.729,.068),(1.957,.071)]:
        turned("lantern fitting",B,lx,-.087,[(h-.017,rr*.85,rr*.85),(h,rr,rr),(h+.017,rr,rr)],16)
    curve_pts("silk tassel",T,[(lx,-.087,1.712),(lx-.019,-.10,1.589),(lx-.010,-.096,1.542)],.013)

block("large underbeam",U,(0,0,2.288),(3.35,.43,.185),.022)
block("lacquered crossbeam",T,(0,-.012,2.37),(3.46,.405,.136),.021)
block("gold crossbeam lining",B,(0,-.225,2.369),(3.25,.016,.022),.004)
block("upper board",T,(0,0,2.498),(3.705,.43,.106),.024)
block("pendant sign frame",B,(0,-.242,2.198),(1.10,.048,.267),.025)
block("dark sign",U,(0,-.272,2.198),(1.032,.055,.211),.020)
for x in [-.32,.0,.32]: make_cloud_engraving(x,2.151,.26,y=-.304)
for sign in [-1,1]:
    for x in [.48,.67,1.03]:
        curve_pts("diagonal under-eave",U,[(sign*x,0,2.396),(sign*x,-.255,2.457),(sign*x,-.42,2.51)],.030)

def roof_height(x,y):
    x_n=abs(x)/2.09
    y_n=abs(y)/.881
    h=2.685 + .323*max(0,1-y_n)**1.37 + .318*x_n**4
    return h - .083*y_n**2
def roof_surface(name,mat,upper,rows,cols):
    v=[]
    for i in range(cols+1):
        x=(i/cols*2-1)*2.09
        shelf=.020*cos((x/4.18+.5)*pi*2*39)
        for j in range(rows+1):
            y=(j/rows*2-1)*(.85+(abs(x)/2.09)**4*.058)
            lap=.010*cos(j*pi*.65)
            v.append((x,y,roof_height(x,y)+(shelf+lap if upper else -.067)))
    f=[]
    for i in range(cols):
        for j in range(rows):
            a=i*(rows+1)+j
            f.append((a,a+rows+1,a+rows+2,a+1) if upper else (a+1,a+rows+2,a+rows+1,a))
    return mesh(name,v,f,mat,True)
roof_surface("Individual rounded glazed tiles",R,True,20,155)
roof_surface("Dark eave underside",D,False,12,43)
for sign in [-1,1]:
    for dz in [-.045,0]:
        curve_pts("Layered sweep of eaves",D if dz<0 else B,
            [(x, sign*(.85+(abs(x)/2.09)**4*.058),roof_height(x,sign*(.85+(abs(x)/2.09)**4*.058))+dz) for x in [i*.206 for i in range(-10,11)]], .027 if dz else .013)
    curve_pts("Ridge end finial",R,[(sign*1.82,0,3.18,1.15),(sign*2.029,0,3.317,1.1),(sign*2.098,0,3.547,.82),(sign*2.01,0,3.72,.41),(sign*1.89,0,3.69,.074)],.073)
    curve_pts("Ridge end ornament",B,[(sign*1.95,0,3.35),(sign*2.079,0,3.52),(sign*2.02,0,3.64)],.010)
curve_pts("Glazed crest",R,[(i*.146,0,roof_height(i*.146,0)+.024) for i in range(-14,15)],.060)
curve_pts("Gold glaze trace",B,[(i*.146,-.024,roof_height(i*.146,0)+.064) for i in range(-14,15)],.012)
join("MountainGate")

# Two sedimentary cliff shapes with different ledges, lean and textures. The
# mineral darks and moss fade across vertices rather than making a painted shelf.
def cliff(name, phase, levels, rock_side):
    seg=51
    verts=[]
    shades=[]
    for j,(z0,w) in enumerate(levels):
        for i in range(seg):
            t=2*pi*i/seg
            rib=(.143*sin(4*t+phase)+.10*cos(7*t+.34*j)+.049*sin(14*t+.7*sin(j*.49))+
                 .19*cos(2*t-phase)+.10*sin(5*t-2.4*z0)+.063*sin(11*t+.8*phase))
            xoff=rock_side*(.19*cos(2.3*z0+phase)+.34*(.2-z0))
            yoff=.15*cos(z0*3.1+phase)
            d=w*(1+rib)
            z=z0+(.111*sin(3*t+phase)+.063*sin(5*t+1.6*j))*w
            verts.append((cos(t)*d+xoff,sin(t)*d*.78+yoff,z))
            night=.75+sin(6*t+phase)*.10+cos(4*t-.51*j)*.10+cos(19*t)*.046
            moss=max(0,min(1,(z0-.06)/.45+sin(t*3+.55*j)*.16))
            shades.append((night*(1-.13*moss),night*(.97+.07*moss),night*(.90-.20*moss),1))
    faces=[]
    for j in range(len(levels)-1):
        for i in range(seg):
            k=(i+1)%seg
            a=j*seg+i;b=j*seg+k
            faces.extend([(a,b,b+seg),(b+seg,a+seg,a)])
    m=mesh("Strata and seams",verts,faces,S,True)
    colors=m.data.color_attributes.new(name="CliffTints",type='BYTE_COLOR',domain='CORNER')
    for loop in m.data.loops:
        colors.data[loop.index].color=shades[loop.vertex_index]
    m.data.color_attributes.active_color=colors
    join(name)

cliff("RidgeRock",.72,[(-1.53,.04),(-1.36,.163),(-1.12,.275),(-.90,.412),(-.72,.491),(-.56,.492),
    (-.45,.61),(-.36,.714),(-.27,.744),(-.18,.751),(-.12,.698),(-.03,.752),(.052,.747),(.088,.599),
    (.155,.624),(.202,.518),(.298,.379),(.343,.207),(.396,.021)],-1)
cliff("RidgeCleft",1.92,[(-1.4,.035),(-1.27,.163),(-1.11,.358),(-.97,.49),(-.77,.593),(-.59,.535),
    (-.45,.61),(-.29,.714),(-.247,.783),(-.18,.81),(-.11,.823),(-.02,.771),(.056,.708),(.122,.616),
    (.174,.49),(.189,.497),(.285,.389),(.368,.279),(.459,.021)],1)

# The tiny needle fans sit along the edges of soft, lobed pine crowns.
# Irregular caps preserve the silhouette; they are not repeated pointed cones.
def crownlet(x, y, z, rx, ry, rz, turn, m):
    n=10
    rings=[(-.55,.29),(-.38,.78),(-.08,1),(.27,.87),(.52,.21)]
    v=[];f=[]
    for j,(h,scale) in enumerate(rings):
        for i in range(n):
            t=2*pi*i/n
            rough=1+.20*sin(t*3+turn)+.13*cos(t*7+j*.72)
            a=cos(t)*rx*scale*rough
            b=sin(t)*ry*scale*rough
            v.append((x+a*cos(turn)-b*sin(turn),y+a*sin(turn)+b*cos(turn),z+rz*(h+.085*cos(3*t+turn))))
            if j:
                k=j*n+i
                nxt=j*n+(i+1)%n
                f.append((k-n,nxt-n,nxt,k))
    f.extend([tuple(range(n-1,-1,-1)),tuple(range((len(rings)-1)*n,len(rings)*n))])
    mesh("Crown clusters",v,f,m,True)

# Pine trunk and asymmetric flattened branch sprays, not stacked cones.
curve_pts("winding trunk",U,[(0,0,0,1.37),(.035,-.018,.39,1.04),(.137,-.036,.72,.86),(.234,-.061,1.01,.67),(.189,-.119,1.35,.38),(.295,-.12,1.6,.098)],.059)
for i in range(7):
    az=(i*2.399+1.55)%(2*pi)
    startz=.59+i*.128
    length=.75-i*.064
    bx=.100+.10*sin(i*.42);by=-.051
    x=cos(az);y=sin(az)
    end=(bx+length*x,by+length*y,startz+.121+i*.012)
    first=(bx+x*length*.44,by+y*length*.40,startz+.012)
    curve_pts("gnarled branch",T,[(bx,by,startz,1),(first[0],first[1],first[2],.72),(*end,.13)],.028-i*.0019)
    for j in range(3):
        for b in [-1,1]:
            az2=az+b*(.88+j*.15)
            fac=.47+j*.22
            branch=(bx+fac*length*x,by+fac*length*y,startz+.09+fac*.108)
            r=length*(.25-j*.043)
            tip=(branch[0]+cos(az2)*r,branch[1]+sin(az2)*r,branch[2]+.052)
            curve_pts("secondary pine branch",T,[(*branch,.8),(*tip,.13)],.011)
            if i<6 and j<2:
                crownlet(tip[0]+cos(az2)*.046,tip[1]+sin(az2)*.045,tip[2]+.036,.118*(1-i*.065),.077,.073,az2,F)
                crownlet(tip[0]+cos(az2)*.111,tip[1]+sin(az2)*.095,tip[2]+.049,.077*(1-i*.065),.061,.066,az2+.3,H if (j+i)%3==0 else F)
            for k in range(8):
                # Pointed foliage blades in interlocking fans, concentrated at branch ends.
                th=az2+(k-3.5)*.20
                base=(tip[0]+cos(th)*rng.uniform(-.035,.034),tip[1]+sin(th)*rng.uniform(-.032,.04),tip[2]+rng.uniform(-.015,.018))
                width=rng.uniform(.023,.052);reach=rng.uniform(.119,.201)*(1-i*.039)
                verts=[base,(base[0]+cos(th+.52)*reach*.56,base[1]+sin(th+.52)*reach*.56,base[2]+width*.6),
                    (base[0]+cos(th)*reach,base[1]+sin(th)*reach,base[2]+width*.86),
                    (base[0]+cos(th-.52)*reach*.52,base[1]+sin(th-.52)*reach*.52,base[2]+width*.57),
                    (base[0]+cos(th)*reach*.59,base[1]+sin(th)*reach*.59,base[2]+width)]
                mesh("pine fan",verts,[(0,1,4),(1,2,4),(2,3,4),(3,0,4)],F if (k+j+i)%5 else H,True)
join("WindPine")

path = os.path.abspath(sys.argv[sys.argv.index("--")+1]) if "--" in sys.argv else os.path.abspath("art/shanmen-kit.glb")
bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', export_draco_mesh_compression_enable=False, export_materials='EXPORT', export_yup=True)
print("SHANMEN_KIT_OK", os.path.getsize(path))
