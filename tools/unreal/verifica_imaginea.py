import bpy,json,math,sys
from mathutils import Vector,Matrix
S0='/home/claude/ue/VMAXTitan/Surse/';J=json.load(open(S0+'pozitii.json'))
bpy.ops.wm.read_factory_settings(use_empty=True);S=bpy.context.scene
for f in("VMAX_Hala",'VMAX_Kart','VMAX_Pilot_Static','VMAX_Pilot_Brate'): bpy.ops.import_scene.gltf(filepath=S0+'Modele/'+f+'.glb')
O={o.name:o for o in bpy.data.objects};print(sorted(O)[:60])
B=lambda x,y,z:Vector((x,-z,y))
def inst(o,x,y,z,a=0):
    c=o.copy();S.collection.objects.link(c);c.matrix_world=Matrix.Translation(B(x,y,z))@Matrix.Rotation(-math.radians(a),4,'Z');return c
for n,k in(('Stalp_Hala','stalpi'),('Lampa','lampi'),('Lampa_Pod','lampi_pod')):
    for q in J[k]: inst(O[n],*q)
    bpy.data.objects.remove(O[n])
def light(q,p,sy=.09):
    l=bpy.data.lights.new('L','AREA');l.shape='RECTANGLE';l.size=1.5;l.size_y=sy;l.energy=p;l.color=(1,1,1);o=bpy.data.objects.new('L',l);S.collection.objects.link(o);o.matrix_world=Matrix.Translation(B(*q[:3])+Vector((0,0,-.06)))@Matrix.Rotation(-math.radians(q[3]),4,'Z')
for q in J['lampi']: light(q,9000)
for q in J['lampi_pod']: light(q,1700)
# kart la start
off={'Kart_Caroserie':(0,0,0),'Kart_Roata_FS':(.5227,.1447,-.496),'Kart_Roata_FD':(.5227,.1447,.496),'Kart_Roata_SS':(-.5858,.1514,-.496),'Kart_Roata_SD':(-.5858,.1514,.496),'Kart_Volan':(.0676,.5428,0),'Pilot_Trunchi':(0,0,0),'Pilot_Picioare':(0,0,0),'Pilot_Casca':(-.3135,.7346,0),'Pilot_Schelet':(0,0,0)}
def place(x,y,z,a,dr=True):
    M=Matrix.Translation(B(x,y,z))@Matrix.Rotation(-math.radians(a),4,'Z')
    for n,p in off.items():
        if n.startswith('Pilot') and not dr: continue
        o=O[n]
        if n=='Pilot_Schelet':
            if dr=='own': o.matrix_world=M@o.matrix_world
            continue
        c=o.copy();S.collection.objects.link(c);c.matrix_world=M@Matrix.Translation(B(*p))
for q in J['karturi_parcate']: place(*q,dr=False)
tr=json.load(open('/home/claude/ue/dump/track.json'))['S'];s=tr[150];a=math.degrees(math.atan2(s['tz'],s['tx']));place(s['x'],s['y']+.03,s['z'],a,'own')
for n in off:
    if n!='Pilot_Schelet': O[n].hide_render=True
S.render.engine='CYCLES';S.cycles.samples=int(sys.argv[1]);S.cycles.use_denoising=True;S.cycles.max_bounces=5;S.view_settings.view_transform='AgX';S.view_settings.look='AgX - Medium High Contrast';S.view_settings.exposure=-float(sys.argv[2])
w=bpy.data.worlds.new('W');S.world=w;w.color=(0,0,0)
S.render.resolution_x=1280;S.render.resolution_y=720;S.render.image_settings.file_format='JPEG';S.render.use_persistent_data=True
sys.path.insert(0,'/tmp');import types
U=types.ModuleType('unreal');from unittest.mock import MagicMock
U.__getattr__=lambda n:MagicMock();sys.modules['unreal']=U
sys.dont_write_bytecode=True;sys.path.insert(0,'/home/claude/ue/VMAXTitan/Content/Python');import vmax_imagine as VI
for m in bpy.data.materials:
    k=m.name.split('.')[0]
    if k not in VI.MATERIALE: continue
    tc,p,cul,rug,met,nn,x=VI.MATERIALE[k];nt=m.node_tree;bs=[n for n in nt.nodes if n.type=='BSDF_PRINCIPLED'][0]
    if p:
        l=bs.inputs['Roughness'].links
        if l:
            src=l[0].from_socket;ma=nt.nodes.new('ShaderNodeMath');ma.operation='MULTIPLY';ma.use_clamp=True;ma.inputs[1].default_value=2*rug/max(.01,min(1,2*rug));nt.links.new(src,ma.inputs[0]);nt.links.new(ma.outputs[0],bs.inputs['Roughness'])
    e=x.get('niti') or x.get('lumina_textura') or 0
    if e: bs.inputs['Emission Strength'].default_value=e
    if k=='M_Sticla': bs.inputs['Base Color'].default_value=(.02,.024,.025,1);bs.inputs['Alpha'].default_value=.08
cam=bpy.data.objects.new('C',bpy.data.cameras.new('C'));S.collection.objects.link(cam);S.camera=cam
k=Vector(B(s['x'],s['y'],s['z']));f=Vector((s['tx'],-s['tz'],0));r=Vector((s['tz']*-1,-s['tx'],0))
def shot(p,t,l,n): cam.location=p;cam.rotation_euler=(t-p).to_track_quat('-Z','Y').to_euler();cam.data.lens=l;S.render.filepath=n;bpy.ops.render.render(write_still=True)
U=Vector((0,0,1))
shot(k-f*3.1+U*1.45,k+f*4+U*.55,26,'/tmp/c0.jpg')
