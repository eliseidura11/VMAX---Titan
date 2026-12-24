# Pregateste pilotul si volanul pentru joc: python3 tools/pilot/export.py (cere: pip install bpy opencv-python scipy)
# Sursa: VMAX_RSX2_Pilot.zip dezarhivat in /home/claude/in/p si Sodi_RSX2_Volan_Final.zip in /home/claude/in/v; schimba caile daca e nevoie.
import bpy,numpy as np,json,cv2,os
from scipy.spatial import cKDTree
bpy.ops.wm.open_mainfile(filepath='/home/claude/in/p/VMAX_RSX2.blend')
S=bpy.context.scene;D=bpy.data.objects
arm=D['Armature'];BN=[b.name for b in arm.data.bones]
heads={b.name:np.array(arm.matrix_world@b.head_local) for b in arm.data.bones};tails={b.name:np.array(arm.matrix_world@b.tail_local) for b in arm.data.bones}
cv=lambda p:np.stack([p[...,0],p[...,2],-p[...,1]],-1)
# volanul separat de kart
k=D['SK_Sodi_RSX2'];gi=k.vertex_groups['Steering'].index
w=k.copy();w.data=k.data.copy();w.name='Wheel';S.collection.objects.link(w)
import bmesh
def keep(o,steer):
    bm=bmesh.new();bm.from_mesh(o.data);l=bm.verts.layers.deform.active
    bmesh.ops.delete(bm,geom=[v for v in bm.verts if ((v[l].get(gi,0)>.5)!=steer)],context='VERTS');bm.to_mesh(o.data);bm.free()
keep(w,True);keep(k,False)
OB=['Arms','Legs','Body','Helmet','Wheel']
# ---- ocluzie coapta in varfuri
S.render.engine='CYCLES';S.cycles.device='CPU';S.cycles.samples=96;S.world.light_settings.distance=45
S.render.bake.target='VERTEX_COLORS'
for n in OB:
    o=D[n];a=o.data.color_attributes.new('AO','BYTE_COLOR','CORNER') if n!='Wheel' else o.data.color_attributes.new('AO','BYTE_COLOR','CORNER');o.data.color_attributes.active_color=a
    bpy.ops.object.select_all(action='DESELECT');o.select_set(True);bpy.context.view_layer.objects.active=o
    bpy.ops.object.bake(type='AO')
def arr(o):
    m=o.data;m.calc_loop_triangles();T=np.empty(len(m.loop_triangles)*3,int);m.loop_triangles.foreach_get('loops',T);mi=np.empty(len(m.loop_triangles),int);m.loop_triangles.foreach_get('material_index',mi)
    li=np.empty(len(m.loops),int);m.loops.foreach_get('vertex_index',li);P=np.empty(len(m.vertices)*3);m.vertices.foreach_get('co',P);P=P.reshape(-1,3)
    N=np.empty(len(m.loops)*3,np.float32);m.corner_normals.foreach_get('vector',N);N=N.reshape(-1,3);U=np.empty(len(m.loops)*2,np.float32);m.uv_layers[0].data.foreach_get('uv',U);U=U.reshape(-1,2)
    return m,T,mi,li,P,N,U
srgb=lambda c:np.where(c<=.0031308,c*12.92,1.055*np.maximum(c,1e-9)**(1/2.4)-.055)
bc=cv2.cvtColor(cv2.imread('/home/claude/in/v/Textures/T_RSX2_BaseColor.png'),cv2.COLOR_BGR2RGB);orm=cv2.cvtColor(cv2.imread('/home/claude/in/v/Textures/T_RSX2_ORM.png'),cv2.COLOR_BGR2RGB)
bcb=cv2.blur(bc,(9,9));ormb=cv2.blur(orm,(9,9))
MAT={'Belt':(2,(.0041,.005,.0078),0,.44),'Ink':(0,(.0012,.002,.0033),0,.24),'Logo':(3,(1,1,1),0,.56),'Red':(5,(.708,.0004,.0066),0,.32),'Rib':(2,(.0179,.0199,.0254),0,.69),'Rubber':(0,(.0037,.0041,.0066),0,.58),'Silver':(0,(.7445,.7593,.7818),.2,.39),'Suit':(1,(1,1,1),0,.8),'Steel':(0,(.325,.344,.3787),.8,.29),'Ceramic':(4,(1,1,1),.0,.21),'Glass':(6,(.0046,.009,.0189),.69,.104),'Print':(3,(1,1,1),0,.21)}
# atlas de semne: carbon stanga 512x1024, apoi mark si print
RECT={'Logo':(520/1024,8/1024,496/1024,248/1024),'Print':(520/1024,264/1024,496/1024,248/1024)}
AOref={}
def ao_of(o):
    m,T,mi,li,P,N,U=arr(o);c=np.empty(len(m.loops)*4,np.float32);m.color_attributes['AO'].data.foreach_get('color_srgb' if False else 'color',c);v=c.reshape(-1,4)[:,0]
    AOref[o.name]=(cKDTree(np.c_[P[li],N*2.0]),v);print(o.name,'ao',v.min(),v.mean(),v.max())
NREF={n:arr(D[n]) for n in OB};NTREE={n:cKDTree(NREF[n][4][NREF[n][3]]) for n in OB}
for n in OB: ao_of(D[n])
out=bytearray();meta=[]
def emit(name,lod,objs):
    V=[];I=[];base=0
    for n in objs:
        o=D[n];src=o
        if lod:
            # fiecare material se simplifica separat: cusaturile si dungile subtiri pastreaza mai multe triunghiuri decat panza
            RT={1:{'Red':.75,'Silver':.75,'Logo':.8,'Print':.8,'Suit':.4,'Ceramic':.5,'Glass':.5},2:{'Red':.22,'Silver':.22,'Logo':.25,'Print':.3,'Suit':.12,'Ceramic':.2,'Glass':.3}}[lod];DF={1:.35,2:.09}[lod]
            parts=[];nm=len(o.data.materials) if n!='Wheel' else 1
            for q in range(nm):
                c=o.copy();c.data=o.data.copy();S.collection.objects.link(c)
                for md in list(c.modifiers): c.modifiers.remove(md)
                bm=bmesh.new();bm.from_mesh(c.data)
                if n!='Wheel': bmesh.ops.delete(bm,geom=[f for f in bm.faces if f.material_index!=q],context='FACES')
                bmesh.ops.remove_doubles(bm,verts=bm.verts,dist=1e-4);bm.to_mesh(c.data);nf=len(bm.faces);bm.free()
                if not nf: bpy.data.objects.remove(c);continue
                md=c.modifiers.new('d','DECIMATE');md.ratio=RT.get(o.data.materials[q].name.split('.')[0],DF) if n!='Wheel' else {1:.35,2:.08}[lod];md.use_collapse_triangulate=True
                bpy.context.view_layer.objects.active=c;bpy.ops.object.modifier_apply(modifier='d');parts.append(c)
            bpy.ops.object.select_all(action='DESELECT')
            for c in parts: c.select_set(True)
            bpy.context.view_layer.objects.active=parts[0]
            if len(parts)>1: bpy.ops.object.join()
            src=parts[0]
        m,T,mi,li,P,N,U=arr(src)
        L=T;tm=np.repeat(mi,3);p=P[li[L]];nn=N[L].copy();_t=p.reshape(-1,3,3);_f=np.cross(_t[:,1]-_t[:,0],_t[:,2]-_t[:,0]);_f/=np.linalg.norm(_f,axis=1,keepdims=True)+1e-12;_f=_f.repeat(3,0);
        if lod:
            m0,T0,mi0,li0,P0_,N0,_=NREF[n];kt=NTREE[n];_,ix=kt.query(p,k=12);dt=np.einsum('ijk,ik->ij',N0[ix],_f);bst=dt.argmax(1);good=dt.max(1)>.3;cand=N0[ix[np.arange(len(ix)),bst]];nn=np.where(good[:,None],cand,_f)
        _z=np.linalg.norm(nn,axis=1)<.6;nn[_z]=_f[_z];nn[np.linalg.norm(nn,axis=1)<.6]=(0,0,1);uv=U[L].copy();c=len(L)
        col=np.zeros((c,3));ro=np.zeros(c);me=np.zeros(c);kd=np.zeros(c,int)
        if n=='Wheel':
            cen=uv.reshape(-1,3,2).mean(1).repeat(3,0);carb=(cen[:,0]>.125)&(cen[:,0]<.25)&(cen[:,1]<.25)
            px=np.clip((cen[:,0]*4096).astype(int),0,4095);py=np.clip(((1-cen[:,1])*4096).astype(int),0,4095)
            col=bcb[py,px]/255.;ro=ormb[py,px,1]/255.;me=ormb[py,px,2]/255.;kd[carb]=7;col[carb]=1
            uv[carb]=np.c_[(uv[carb,0]-.125)*8*.5, uv[carb,1]*4];uv[~carb]=0
        else:
            for q,mt in enumerate(m.materials):
                s=tm==q;K,C,M,R=MAT[mt.name.split('.')[0]];kd[s]=K;col[s]=srgb(np.array(C));me[s]=M;ro[s]=R
                if mt.name in RECT: x,y,w0,h0=RECT[mt.name];u=uv[s];uv[s]=np.c_[x+u[:,0]*w0,1-(y+(1-u[:,1])*h0)]
                elif K in(0,4,5,6): uv[s]=0
        t,v=AOref[n];d,ix=t.query(np.c_[p,nn*2.0],k=3);a=v[ix].mean(1)
        G=np.zeros((len(m.vertices),4),np.uint8);W=np.zeros((len(m.vertices),4))
        if n!='Wheel':
            names=[g.name for g in src.vertex_groups]
            for vv in m.vertices:
                gs=sorted([(g.weight,BN.index(names[g.group])) for g in vv.groups if names[g.group] in BN and g.weight>1e-3],reverse=True)[:4];s=sum(x for x,_ in gs) or 1
                for e,(x,b) in enumerate(gs): G[vv.index,e]=b;W[vv.index,e]=x/s
        vi=li[L];q3=cv(p)/100
        if n=='Wheel': q3=q3-HUB
        elif n=='Helmet': q3=q3-HH
        rec=np.zeros(c,dtype=[('p','<i2',3),('n','i1',3),('ao','u1'),('uv','<i2',2),('c','u1',3),('r','u1'),('j','u1',4),('w','u1',4),('m','u1'),('k','u1')])
        rec['p']=np.round(q3*20000);rec['n']=np.round(cv(nn)*127);rec['ao']=np.round(np.clip(a,0,1)*255);rec['uv']=np.round(uv*4096);rec['c']=np.round(np.clip(col,0,1)*255);rec['r']=np.round(ro*255);rec['m']=np.round(me*255);rec['k']=kd
        rec['j']=G[vi];ww=np.round(W[vi]*255).astype(int);ww[:,0]+=np.where(ww.sum(1)>0,255-ww.sum(1),0);rec['w']=np.clip(ww,0,255)
        un,inv=np.unique(rec.view('V%d'%rec.dtype.itemsize),return_inverse=True);V.append(un.view(rec.dtype));I.append(inv.ravel()+base);base+=len(un)
        if lod: bpy.data.objects.remove(src)
    V=np.concatenate(V);I=np.concatenate(I).reshape(-1,3);I=I[(I[:,0]!=I[:,1])&(I[:,1]!=I[:,2])&(I[:,0]!=I[:,2])]
    # ordine buna pentru cache: varfurile in ordinea folosirii
    _,f=np.unique(I.ravel(),return_index=True);od=np.argsort(f);rm=np.empty(len(V),int);uq=np.unique(I.ravel());rm[uq[od]]=np.arange(len(uq));V=V[uq[od]];I=rm[I]
    e={'n':name,'l':lod,'c':len(V),'t':I.size,'o':{}}
    for f in V.dtype.names:
        while len(out)%4: out.append(0)
        if name in('wheel','helmet') and f in 'jw': continue
        e['o'][f]=len(out);out.extend(V[f].tobytes())
    while len(out)%4: out.append(0)
    e['i']=len(out);e['w32']=int(len(V)>65535);out.extend(I.astype('<u4' if e['w32'] else '<u2').tobytes());meta.append(e);print(name,lod,len(V),I.shape[0],len(out)//1024,'KB')
HUB=cv(np.array([6.759,0,54.282]))/100;HH=cv(heads['Helmet'])/100
for l in(0,1,2):
    emit('limbs',l,['Arms','Legs']);emit('torso',l,['Body']);emit('helmet',l,['Helmet']);emit('wheel',l,['Wheel'])
bones=[{'n':b.name,'p':b.parent.name if b.parent else None,'h':[round(float(x),5) for x in cv(heads[b.name])/100],'t':[round(float(x),5) for x in cv(tails[b.name])/100]} for b in arm.data.bones]
for b in bones: print(b)
H=json.dumps({'parts':meta,'bones':bones,'hub':[float(x) for x in HUB]},separators=(',',':')).encode();H+=b' '*(-len(H)%4)
A='assets/pilot';os.makedirs(A,exist_ok=True)
import struct
open(A+'/pilot.bin','wb').write(struct.pack('<I',len(H))+H+bytes(out));print('total',len(out)//1024)
# ---- texturi
P0='/home/claude/in/p/Pilot_Textures/';J=lambda n,i,q:cv2.imwrite(f'{A}/{n}.jpg',i,[1,q])
a=np.zeros((1024,1024,3),np.uint8);nm=np.full((1024,1024,3),(255,128,128),np.uint8)
a[:,:512]=cv2.imread('/home/claude/in/v/Textures/T_RSX2_BaseColor.png')[3072:4096,512:1024]
n=cv2.imread('/home/claude/in/v/Textures/T_RSX2_NormalDX.png')[3072:4096,512:1024];n[:,:,1]=255-n[:,:,1];nm[:,:512]=n
for f,(x,y,w0,h0) in (('mark',RECT['Logo']),('print',RECT['Print'])):
    i=cv2.imread(P0+f+'.png');X,Y,WW,HH2=[int(round(v*1024)) for v in(x,y,w0,h0)];i=cv2.resize(i,(WW,HH2),interpolation=cv2.INTER_AREA);a[max(0,Y-8):Y+HH2+8,X-8:X+WW+8]=cv2.copyMakeBorder(i,min(8,Y),8,8,8,cv2.BORDER_REPLICATE)[:,:1024-X+8]
J('marks',a,90);J('marks_n',nm,88)
t=cv2.imread(P0+'Twill_BaseColor.png');J('twill',t,86)
tn=cv2.imread(P0+'Twill_Normal.png');tr=cv2.imread(P0+'Twill_Roughness.png',0);J('twill_n',tn,86);J('twill_r',tr,82)
cv2.imwrite(A+'/weave.png',cv2.imread(P0+'weave.png'))
