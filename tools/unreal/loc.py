# unde incap stivele de anvelope: harta de ocupare a halei, vazuta de sus
import json,struct,numpy as np,cv2
d=open('/home/claude/ue/VMAXTitan/Surse/Modele/VMAX_Hala.glb','rb').read();n=struct.unpack('<I',d[12:16])[0];j=json.loads(d[20:20+n]);B=d[28+n:]
P=json.load(open('/home/claude/ue/VMAXTitan/Surse/pozitii.json'));S=json.load(open('/home/claude/ue/dump/track.json'));T=S['S'];hw=S.get('HW',S.get('width',7)/2 if 'width' in S else 3.5)
x0,x1,y0,y1,z0,z1=P['hala'];c=.05;W,H=int((x1-x0)/c)+1,int((z1-z0)/c)+1;O=np.zeros((H,W),np.uint8)
def ac(i): a=j['accessors'][i];v=j['bufferViews'][a['bufferView']];k={'VEC3':3,'SCALAR':1}[a['type']];return np.frombuffer(B,{5126:'<f4',5125:'<u4'}[a['componentType']],a['count']*k,v['byteOffset']+a.get('byteOffset',0)).reshape(-1,k)
px=lambda p:np.round((p-[x0,z0])/c).astype(np.int32)
def pune(V,I,off=(0,0,0),yaw=0):
    a=np.radians(yaw);q=np.c_[V[:,0]*np.cos(a)-V[:,2]*np.sin(a)+off[0],V[:,1]+off[1],V[:,0]*np.sin(a)+V[:,2]*np.cos(a)+off[2]];t=q[I];ok=(t[:,:,1].max(1)>.06)&(t[:,:,1].min(1)<1.6)
    for r in t[ok]:cv2.fillConvexPoly(O,px(r[:,[0,2]]),255);cv2.polylines(O,[px(r[:,[0,2]])],True,255,1)
for m in j['meshes']:
    k=m['name']
    if k.startswith(('Hala_Podea','Hala_Tavan','Asfalt','Lampa')):continue
    for p in m['primitives']:
        V,I=ac(p['attributes']['POSITION']),ac(p['indices']).reshape(-1,3)
        for q in(P['stalpi'] if k=='Stalp_Hala' else [(0,0,0,0)]):pune(V,I,q[:3],q[3])
for q in P['karturi_parcate']:cv2.circle(O,tuple(int(v) for v in px(np.array([q[0],q[2]]))),int(1.3/c),255,-1)
pista=np.zeros_like(O)
for s in T:cv2.circle(pista,tuple(int(v) for v in px(np.array([s['x'],s['z']]))),int((hw+.55)/c),255,-1)
O=np.maximum(O,pista);D=cv2.distanceTransform(255-O,cv2.DIST_L2,5)*c;rng=np.random.default_rng(5)
C=np.array([[s['x'],s['z'],s['curv'],s['rx'],s['rz']] for s in T]);ys,xs=np.nonzero(D>.36);i=rng.permutation(len(xs))[:60000];Q=np.c_[xs[i]*c+x0,ys[i]*c+z0]
dt=np.sqrt(((Q[:,None]-C[None,::4,:2])**2).sum(2));near=dt.min(1);k=dt.argmin(1)*4;print('hw',hw,'libere',len(xs)*c*c,'m2')
# randuri in spatele parapetului, pe exteriorul curbelor
out=[];ds=S.get('DS',.1) if isinstance(S.get('DS',None),float) else float(np.hypot(*(C[1,:2]-C[0,:2])))
for i in range(len(C)):
    x,z,cv,rx,rz=C[i]
    if abs(cv)<.075:continue
    for sg in(-np.sign(cv) if (np.hypot(*(C[i,:2]+C[i,3:5]*-np.sign(cv)*5-C[max(0,i-25),:2]))>np.hypot(*(C[i,:2]+C[i,3:5]*np.sign(cv)*5-C[max(0,i-25),:2]))) else np.sign(cv),):
        p=np.array([x+rx*sg*(hw+.98),z+rz*sg*(hw+.98)]);q=((p-[x0,z0])/c).astype(int)
        if not(0<=q[0]<W and 0<=q[1]<H) or D[q[1],q[0]]<.31:continue
        if all((p[0]-o[0])**2+(p[1]-o[2])**2>.60**2 for o in out):out.append([round(float(p[0]),3),0.0,round(float(p[1]),3)])
print('stive',len(out));json.dump(dict(stive=out),open('/home/claude/ue/VMAXTitan/Surse/detalii.json','w'))
v=cv2.cvtColor(255-O//2,cv2.COLOR_GRAY2BGR)
for p in out:cv2.circle(v,tuple(int(q) for q in px(np.array([p[0],p[2]]))),6,(0,0,255),-1)
cv2.imwrite('/tmp/harta.jpg',cv2.resize(v,None,fx=.5,fy=.5,interpolation=cv2.INTER_AREA))
