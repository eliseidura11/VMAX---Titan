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
import zlib
def ff(e):
    h=zlib.crc32(e.encode());f=(h>>16)/32767.5-1;return 1+.07*f-(.22 if f>.88 else 0)
for i,q in enumerate(J['lampi']): light(q,9000*ff('Lumina_%03d'%(i+1)))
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
TX='/home/claude/ue/VMAXTitan/Surse/Texturi/'
for m in bpy.data.materials:
    k=m.name.split('.')[0]
    if k not in('M_Asfalt','M_Podea_Beton'):continue
    q={'M_Asfalt':'Asfalt','M_Podea_Beton':'Beton'}[k]
    for n in m.node_tree.nodes:
        if n.type!='TEX_IMAGE':continue
        i=n.image.name
        f=TX+f'T_{q}4K_Culoare.jpg' if 'Culoare' in i else TX+f'T_{q}4K_ORM.jpg' if 'ORM' in i else f'/tmp/T_{q}_GL.png'
        cs=n.image.colorspace_settings.name;n.image=bpy.data.images.load(f);n.image.colorspace_settings.name=cs
    for n in m.node_tree.nodes:
        if n.type=='NORMAL_MAP':n.inputs['Strength'].default_value=1

UZ=len(sys.argv)<5 or sys.argv[4]!='vechi'
def uz(m,k):
    nt=m.node_tree;b=[n for n in nt.nodes if n.type=='BSDF_PRINCIPLED'][0];x=VI.MATERIALE[k][6] if k in VI.MATERIALE else {};N=nt.nodes.new;L=nt.links.new
    def M(op,a,c,cl=False):
        n=N('ShaderNodeMath');n.operation=op;n.use_clamp=cl
        for i,v in enumerate((a,c)):
            if isinstance(v,(int,float)): n.inputs[i].default_value=v
            else: L(v,n.inputs[i])
        return n.outputs[0]
    def get(inp):
        i=b.inputs[inp]
        if i.is_linked: return i.links[0].from_socket
        if inp=='Base Color': n=N('ShaderNodeRGB');n.outputs[0].default_value=i.default_value
        else: n=N('ShaderNodeValue');n.outputs[0].default_value=i.default_value
        return n.outputs[0]
    def mx(a,c,t):
        n=N('ShaderNodeMix');n.data_type='RGBA'
        L(t,n.inputs[0]);L(a,n.inputs[6]);n.inputs[7].default_value=(*c,1);return n.outputs[2]
    def fl(a,c,t): return M('ADD',M('MULTIPLY',a,M('SUBTRACT',1,t)),M('MULTIPLY',t,c))
    P=N('ShaderNodeSeparateXYZ');L(N('ShaderNodeNewGeometry').outputs['Position'],P.inputs[0]);X,Yn,Z=P.outputs;Y=M('MULTIPLY',Yn,-1)
    def im(f,u,v):
        c=N('ShaderNodeCombineXYZ');L(u,c.inputs[0]);L(v,c.inputs[1]);t=N('ShaderNodeTexImage');t.image=bpy.data.images.load(TX+f,check_existing=True);t.image.colorspace_settings.name='Non-Color';L(c.outputs[0],t.inputs[0]);q=N('ShaderNodeSeparateColor');L(t.outputs[0],q.inputs[0]);return q.outputs
    AS=[i for i in bpy.data.images if 'asphalt_Culoare' in i.name]
    def va(d):
        c=N('ShaderNodeCombineXYZ');L(M('DIVIDE',X,d),c.inputs[0]);L(M('DIVIDE',Y,d),c.inputs[1]);t=N('ShaderNodeTexImage');t.image=AS[0];L(c.outputs[0],t.inputs[0]);q=N('ShaderNodeSeparateColor');L(t.outputs[0],q.inputs[0]);return q.outputs[0]
    pete=M('MULTIPLY',M('ADD',va(11.3),va(41.7)),1.06);col=get('Base Color');ru=get('Roughness');lu=x.get('luciu',0);ru=M('MULTIPLY',ru,M('ADD',1-lu,M('MULTIPLY',pete,lu)));fel=x.get('fel')
    if fel in('pista','masca'):
        x0,y0,la,lu2=VI.HARTA_PISTA;R,G,B_=im('T_Uzura_Pista.jpg',M('DIVIDE',M('SUBTRACT',X,x0),la),M('SUBTRACT',1,M('DIVIDE',M('SUBTRACT',Y,y0),lu2)))
        su=M('SUBTRACT',M('MULTIPLY',Z,5),6.5,True);ca=M('MULTIPLY',fl(R,B_,su),VI.CAUCIUC_PISTA,True);pr=M('MULTIPLY',G,VI.PRAF_PISTA,True);col=mx(mx(col,(.0125,.0125,.0135),ca),VI.PRAF,pr);ru=fl(fl(ru,.56,ca),.9,pr)
        for n in nt.nodes:
            if n.type=='NORMAL_MAP': L(M('SUBTRACT',n.inputs['Strength'].default_value,M('MULTIPLY',ca,.45)),n.inputs['Strength'])
    elif fel=='parapet':
        uvn=N('ShaderNodeSeparateXYZ');L(N('ShaderNodeUVMap').outputs[0],uvn.inputs[0]);R,G,B_=im('T_Uzura_Parapet.jpg',uvn.outputs[0],uvn.outputs[1]);K=VI.URME_PARAPET
        ne=M('MULTIPLY',M('MULTIPLY',R,K),pete,True);zg=M('MULTIPLY',B_,K*.85,True);pr=M('MULTIPLY',M('MULTIPLY',G,pete),.7*VI.MURDARIE,True)
        col=mx(mx(mx(col,(.04,.039,.038),M('MULTIPLY',ne,.8)),(.40,.39,.38),zg),VI.PRAF,pr);ru=fl(fl(ru,.74,ne),.88,pr)
    elif 'murdarie' in x:
        jo=M('SUBTRACT',1,M('DIVIDE',Z,x['murdarie'][1]/100),True);pr=M('MULTIPLY',M('MULTIPLY',M('MULTIPLY',jo,jo),pete),x['murdarie'][0]*VI.MURDARIE,True);col=mx(col,VI.PRAF,pr);ru=fl(ru,.88,pr)
    L(col,b.inputs['Base Color']);L(ru,b.inputs['Roughness'])
    if fel=='masca':
        F=VI.MATERIALE[k][2];g_=nt.nodes.new('ShaderNodeMix');g_.data_type='RGBA'
        al=b.inputs['Alpha'].links[0].from_socket;to=M('ADD',.27,M('MULTIPLY',ca,.22));L(M('GREATER_THAN',M('MULTIPLY',al,M('ADD',M('MULTIPLY',M('SUBTRACT',va(.9),to),14),.5,True)),.333),b.inputs['Alpha'])
        for n in nt.nodes:
            if n.type=='TEX_IMAGE' and('Logo' in n.image.name or 'Numere' in n.image.name): L(mx(mx(mx(M('MULTIPLY',1,1) if 0 else n.outputs[0],(0,0,0),M('ADD',.5,0)),(.0125,.0125,.0135),ca),VI.PRAF,pr),b.inputs['Base Color'])
if UZ:
    for m in bpy.data.materials:
        k=m.name.split('.')[0]
        if k in VI.MATERIALE and VI.MATERIALE[k][6].get('fel') not in('urme','sticla'): uz(m,k)
        if k in('M_Pilot_Suit','M_Pilot_Rib'):
            nt=m.node_tree;b=[n for n in nt.nodes if n.type=='BSDF_PRINCIPLED'][0]
            for l in list(b.inputs['Roughness'].links): nt.links.remove(l)
            b.inputs['Roughness'].default_value=.86;b.inputs['Specular IOR Level'].default_value=.28;b.inputs['Sheen Weight'].default_value=.35;b.inputs['Sheen Roughness'].default_value=.5
            for n in nt.nodes:
                if n.type=='NORMAL_MAP':n.inputs['Strength'].default_value=1.25
            nm=[n for n in nt.nodes if n.type=='NORMAL_MAP'][0];u=nt.nodes.new('ShaderNodeUVMap');v=nt.nodes.new('ShaderNodeVectorMath');v.operation='SCALE';v.inputs['Scale'].default_value=.5;t=nt.nodes.new('ShaderNodeTexImage');t.image=bpy.data.images.load('/tmp/T_Cute_GL.png',check_existing=True);t.image.colorspace_settings.name='Non-Color';c=nt.nodes.new('ShaderNodeNormalMap');c.inputs['Strength'].default_value=VI.CUTE_COSTUM*(1 if 'Suit' in k else .5);ad=nt.nodes.new('ShaderNodeVectorMath');nz=nt.nodes.new('ShaderNodeVectorMath');nz.operation='NORMALIZE';L=nt.links.new
            L(u.outputs[0],v.inputs[0]);L(v.outputs[0],t.inputs[0]);L(t.outputs[0],c.inputs['Color']);L(nm.outputs[0],ad.inputs[0]);L(c.outputs[0],ad.inputs[1]);L(ad.outputs[0],nz.inputs[0]);L(nz.outputs[0],b.inputs['Normal'])
        WV=any(n.type=='TEX_IMAGE' and n.image and 'weave' in n.image.name for n in m.node_tree.nodes)
        if WV or k=='M_Pilot_Red':
            nt=m.node_tree;b=[n for n in nt.nodes if n.type=='BSDF_PRINCIPLED'][0];L=nt.links.new;b.inputs['Base Color'].default_value=(.02,.0205,.022,1) if WV else (.4,.008,.01,1);b.inputs['Roughness'].default_value=.86;b.inputs['Specular IOR Level'].default_value=.28;b.inputs['Sheen Weight'].default_value=.3
            tw=[i for i in bpy.data.images if 'Twill_Normal' in i.name][0]
            def nn(img,sc,st):
                u=nt.nodes.new('ShaderNodeUVMap');v=nt.nodes.new('ShaderNodeVectorMath');v.operation='SCALE';v.inputs['Scale'].default_value=sc;t=nt.nodes.new('ShaderNodeTexImage');t.image=img;t.image.colorspace_settings.name='Non-Color';c=nt.nodes.new('ShaderNodeNormalMap');c.inputs['Strength'].default_value=st;L(u.outputs[0],v.inputs[0]);L(v.outputs[0],t.inputs[0]);L(t.outputs[0],c.inputs['Color']);return c.outputs[0]
            ad=nt.nodes.new('ShaderNodeVectorMath');nz=nt.nodes.new('ShaderNodeVectorMath');nz.operation='NORMALIZE';L(nn(tw,1,1.25),ad.inputs[0]);L(nn(bpy.data.images.load('/tmp/T_Cute_GL.png',check_existing=True),.2,VI.CUTE_COSTUM*.6),ad.inputs[1]);L(ad.outputs[0],nz.inputs[0]);L(nz.outputs[0],b.inputs['Normal'])
        if k=='M_Kart_RSX2':
            nt=m.node_tree;b=[n for n in nt.nodes if n.type=='BSDF_PRINCIPLED'][0];L=nt.links.new;K=VI.KART_FOLOSIT
            def M(op,a,c,cl=False):
                n=nt.nodes.new('ShaderNodeMath');n.operation=op;n.use_clamp=cl
                for i,v in enumerate((a,c)):
                    if isinstance(v,(int,float)): n.inputs[i].default_value=v
                    else: L(v,n.inputs[i])
                return n.outputs[0]
            def tx(img,sc,ch):
                u=nt.nodes.new('ShaderNodeUVMap');v=nt.nodes.new('ShaderNodeVectorMath');v.operation='SCALE';v.inputs['Scale'].default_value=sc;t=nt.nodes.new('ShaderNodeTexImage');t.image=img;t.image.colorspace_settings.name='Non-Color';q=nt.nodes.new('ShaderNodeSeparateColor');L(u.outputs[0],v.inputs[0]);L(v.outputs[0],t.inputs[0]);L(t.outputs[0],q.inputs[0]);return q.outputs[ch]
            A=[i for i in bpy.data.images if 'asphalt_ORM' in i.name][0];Z=bpy.data.images.load(TX+'T_Uzura_Parapet.jpg',check_existing=True)
            pa=M('MULTIPLY',M('MULTIPLY',M('SUBTRACT',M('ADD',tx(A,.9,1),tx(A,3.1,1)),.82),1.9,True),K);zg=M('MULTIPLY',tx(Z,2,2),K*.45,True);bc=b.inputs['Base Color'].links[0].from_socket;ro=b.inputs['Roughness'].links[0].from_socket
            for t_,cl_ in((M('MULTIPLY',pa,.13),VI.PRAF),(zg,(.24,.235,.23))):
                n=nt.nodes.new('ShaderNodeMix');n.data_type='RGBA';L(t_,n.inputs[0]);L(bc,n.inputs[6]);n.inputs[7].default_value=(*cl_,1);bc=n.outputs[2]
            L(bc,b.inputs['Base Color']);r2=M('ADD',M('MULTIPLY',ro,.72),.26);ro=M('ADD',M('MULTIPLY',ro,M('SUBTRACT',1,pa)),M('MULTIPLY',r2,pa));ro=M('ADD',M('MULTIPLY',ro,M('SUBTRACT',1,zg)),M('MULTIPLY',.62,zg));L(ro,b.inputs['Roughness'])
bpy.ops.import_scene.gltf(filepath=S0+'Modele/VMAX_Detalii.glb')
def cc(n,c,r):
    m=bpy.data.materials.new(n);m.use_nodes=True;b=m.node_tree.nodes['Principled BSDF'];b.inputs['Base Color'].default_value=(*c,1);b.inputs['Roughness'].default_value=r;return m
MM=[cc('n',(.022,.022,.023),.82),cc('r',(.40,.02,.014),.62),cc('a',(.58,.58,.56),.62)]
bas={}
for k in range(3):
    o=bpy.data.objects['Anvelopa'];d=o.data.copy();d.materials.clear();d.materials.append(MM[k]);bas['A%d'%(k+1)]=d;d=bpy.data.objects['Firimitura_%d'%(k+1)].data;d.materials.clear();d.materials.append(MM[0]);bas['F%d'%(k+1)]=d
import random
for l in open('/tmp/inst.txt'):
    k,x,y,z,sc=l.split();x,y,z,sc=[float(v) for v in(x,y,z,sc)];o=bpy.data.objects.new(k,bas[k]);S.collection.objects.link(o);o.location=(x/100,-y/100,z/100);o.scale=(sc,)*3;o.rotation_euler=(0,0,random.random()*6.28)
for n in('Anvelopa','Firimitura_1','Firimitura_2','Firimitura_3'):bpy.data.objects[n].hide_render=True
D=json.load(open(S0+'detalii.json'))
for i,(x,y,z,yw,pi) in enumerate(D['proiectoare']):
    l=bpy.data.lights.new('S','SPOT');r=i%3==2;l.energy=VI.PROIECTOR_LM*(.8 if r else 1)/(2*math.pi*(1-math.cos(math.radians(18))))*4*math.pi;l.spot_size=math.radians(42);l.spot_blend=.6;l.color=(1,.01,.004) if r else (1,1,1);l.shadow_soft_size=.06
    o=bpy.data.objects.new('S',l);S.collection.objects.link(o);o.location=B(x,y,z);yy,pp=math.radians(yw),math.radians(pi);d=Vector((math.cos(pp)*math.cos(yy),-math.cos(pp)*math.sin(yy),math.sin(pp)));o.rotation_euler=d.to_track_quat('-Z','Y').to_euler()
bpy.ops.mesh.primitive_cube_add(size=1,location=(.4,-6.5,5.7));v=bpy.context.object;v.scale=(79,123,11.3);m=bpy.data.materials.new('V');m.use_nodes=True;nt=m.node_tree;nt.nodes.clear();oo=nt.nodes.new('ShaderNodeOutputMaterial');vs=nt.nodes.new('ShaderNodeVolumeScatter');vs.inputs['Density'].default_value=.0018;vs.inputs['Anisotropy'].default_value=.45;nt.links.new(vs.outputs[0],oo.inputs['Volume']);v.data.materials.append(m)
S.cycles.volume_bounces=0;S.view_settings.exposure=-4.45
cam=bpy.data.objects.new('C',bpy.data.cameras.new('C'));S.collection.objects.link(cam);S.camera=cam
k=Vector(B(s['x'],s['y'],s['z']));f=Vector((s['tx'],-s['tz'],0));r=Vector((s['tz']*-1,-s['tx'],0))
def shot(p,t,l,n): cam.location=p;cam.rotation_euler=(t-p).to_track_quat('-Z','Y').to_euler();cam.data.lens=l;S.render.filepath=n;bpy.ops.render.render(write_still=True)
U=Vector((0,0,1))

if sys.argv[3]=='0':shot(k-f*3.1+U*1.45,k+f*4+U*.55,26,'/tmp/d0.jpg')
if sys.argv[3]=='1':
    s2=tr[(150+260)%len(tr)];k=Vector(B(s2['x'],s2['y'],s2['z']));f=Vector((s2['tx'],-s2['tz'],0));shot(k+U*.87,k+f*8+U*.35,22,'/tmp/d1.jpg')

if sys.argv[3]=='2':
    for n in('Pilot_Casca','Pilot_Trunchi'):O[n].hide_render=True
    for o in S.objects:
        if o.name.startswith('Pilot_Casca') or o.name.startswith('Pilot_Trunchi'): o.hide_render=True
    shot(k-f*.26+U*.83,k+f*3+U*.33,17,'/tmp/d2.jpg')
if sys.argv[3]=='3': shot(k+f*2.2+r*1.3+U*.75,k-f*.1+U*.5,42,'/tmp/d3.jpg')
if sys.argv[3]=='4':
    s2=tr[(150+40)%len(tr)];k=Vector(B(s2['x'],s2['y'],s2['z']));f=Vector((s2['tx'],-s2['tz'],0));shot(k+U*1.6,k+f*7,24,'/tmp/d4.jpg')

if sys.argv[3]=='5':
    import numpy as np
    P=[o for o in S.objects if o.type=='MESH' and o.name.startswith('Logo_Pista')][0];c=sum((P.matrix_world@v.co for v in P.data.vertices),Vector())/len(P.data.vertices)
    i=min(range(len(tr)),key=lambda i:(B(tr[i]['x'],tr[i]['y'],tr[i]['z'])-c).length);t=tr[i];f=Vector((t['tx'],-t['tz'],0));print('LOGO',c,i);shot(c-f*3.6+U*1.0,c+f*1.5,22,'/tmp/d5.jpg')
if sys.argv[3]=='6':
    for o in S.objects:
        if o.name.startswith('Pilot_Casca') or o.name.startswith('Pilot_Trunchi'): o.hide_render=True
    shot(k-f*.42+U*.93,k+f*.35+U*.45,20,'/tmp/d6.jpg')
