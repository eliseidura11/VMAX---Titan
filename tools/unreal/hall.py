import json,base64,numpy as np,cv2,sys
sys.path.insert(0,'/home/claude/ue/w');from glb import *
R='/home/claude/ue/';M=json.load(open(R+'dump/scene.json'));tr=json.load(open(R+'dump/track.json'))
f32=lambda s,k:np.frombuffer(base64.b64decode(s),np.float32).reshape(-1,k)
def geo(m,inst=True):
    p=f32(m['p'],3);n=f32(m['n'],3) if m['n'] else None;u=f32(m['uv'],2) if m['uv'] else np.zeros((len(p),2),np.float32);c=f32(m['col'],3) if m['col'] else None
    i=np.frombuffer(base64.b64decode(m['idx']),np.uint32) if m['idx'] else np.arange(len(p));p,u=p[i],u[i];n=n[i] if n is not None else fnorm(p);c=c[i] if c is not None else None
    W=np.array(m['world']).reshape(4,4).T;Ms=[W]
    if m['inst'] and inst: Ms=[W@q.reshape(4,4).T for q in f32(m['inst'],16)]
    P=[];N=[]
    for A in Ms:
        x=p@A[:3,:3].T+A[:3,3];nn=n@np.linalg.inv(A[:3,:3]);l=np.linalg.norm(nn,axis=1,keepdims=True);nn=nn/np.maximum(l,1e-9)
        if np.linalg.det(A[:3,:3])<0: x=x.reshape(-1,3,3)[:,::-1].reshape(-1,3);nn=nn.reshape(-1,3,3)[:,::-1].reshape(-1,3)
        P.append(x);N.append(nn)
    k=len(Ms);P=np.concatenate(P);N=np.concatenate(N);bad=np.linalg.norm(N,axis=1)<.5;N[bad]=fnorm(P)[bad]
    return P.astype(np.float32),N.astype(np.float32),np.tile(u,(k,1)),(np.tile(c,(k,1)) if c is not None else None)
top=lambda m:int(m['path'].split('/')[1])
def sel(f): return [m for m in M if m['vis'] and f(m)]
def cat(ms,s=None,flip=False):
    G=[geo(m) for m in ms];P=np.concatenate([g[0] for g in G]);N=np.concatenate([g[1] for g in G]);U=boxuv(P,s) if s else np.concatenate([g[2] for g in G])*([1,-1] if flip else [1,1])+([0,1] if flip else [0,0]);return P,N,U.astype(np.float32)
# ---- texturi PBR din fotografiile jocului
g=GLB();T='/home/claude/vt/assets/tex/'
def pbr(k,mean,rough,rv,metal=0,ns=1.0,size=1024,sat=0.35,con=1.0):
    i=cv2.imread(T+k+'.jpg');h0,w0=i.shape[:2];sc=size/max(h0,w0);i=cv2.resize(i,(int(w0*sc),int(h0*sc)),interpolation=cv2.INTER_LANCZOS4)
    L=(i.astype(np.float32)/255)**2.2;gy=L.mean(2,keepdims=True);L=gy+(L-gy)*sat;r=L/L.mean((0,1))[None,None];r=1+(r-1)*con
    base=np.clip(np.array(mean)[::-1]*r,0.004,0.95);b=(np.clip(base,0,1)**(1/2.2)*255).astype(np.uint8)
    H=cv2.GaussianBlur(gy[:,:,0]/gy.mean(),(0,0),.9);pad=lambda a:np.pad(a,1,mode='wrap');q=pad(H);gx=(q[1:-1,2:]-q[1:-1,:-2])*2.2*ns;gy2=(q[2:,1:-1]-q[:-2,1:-1])*2.2*ns;n=np.dstack([-gx,gy2,np.ones_like(gx)]);n/=np.linalg.norm(n,axis=2,keepdims=True);nm=((n*.5+.5)*255).astype(np.uint8)[:,:,::-1]
    ro=np.clip(rough+(1-H)*rv,.04,1);o=np.dstack([np.full_like(ro,metal),ro,np.ones_like(ro)]);return g.tex('T_'+k+'_Culoare',b),g.tex('T_'+k+'_ORM',(o*255).astype(np.uint8)),g.tex('T_'+k+'_Normal',nm,q=95)
PB={}
def mt(name,k,mean,rough,rv=.12,metal=0,ns=1,**o):
    key=(k,);cm=o.pop('con',1.0);sat=o.pop('sat',.3)
    if key not in PB: PB[key]=(pbr(k,(.5,.5,.5),.5,rv,1.0,1.0,con=cm,sat=sat))
    b,r,n=PB[key];return g.mat(name,color=np.minimum(np.array(mean)*2,1),rough=min(1,rough*2),metal=metal,base=b,orm=r,normal=n,ns=ns,**o)
pic=lambda i,k=1:(lambda a:cv2.resize(a,None,fx=k,fy=k,interpolation=cv2.INTER_LANCZOS4) if k!=1 else a)(cv2.imread(R+f'dump/map{i}.png',-1))
def flat(name,i,rough,k=2,**o):
    a=pic(i,k);al=a.shape[2]==4 and o.get('mode');return g.mat(name,rough=rough,base=g.tex('T_'+name[2:],a if al else a[:,:,:3],png=bool(al)),**o)
# ---- materiale: albedo liniar masurat / plauzibil
mAs=mt('M_Asfalt','asphalt',(.052,.052,.054),.88,ns=1.0,con=.9);mBe=mt('M_Podea_Beton','concrete',(.16,.16,.163),.72,ns=.5)
mR=g.mat('M_Bordura_Rosu',color=(.62,.62,.62),rough=.62,base=g.tex('T_Vopsea_Rosie',cv2.resize(cv2.imread(T+'red.jpg'),None,fx=2,fy=2,interpolation=cv2.INTER_LANCZOS4)));mW=g.mat('M_Bordura_Alb',color=(.78,.77,.74),rough=.6,base=g.tex('T_Vopsea_Alba',cv2.resize(cv2.imread(T+'white.jpg'),None,fx=2,fy=2,interpolation=cv2.INTER_LANCZOS4)))
mPl=mt('M_Plastic_Negru','wall',(.022,.022,.023),.46,ns=.5,two=True);mSt=mt('M_Otel_Zincat','steel',(.42,.43,.45),.36,metal=1,ns=.35);mNg=mt('M_Otel_Negru','steel',(.028,.028,.031),.45,ns=.35,two=True);mRe=mt('M_Arc_Rosu','steel',(.42,.02,.012),.36,ns=.25)
mCo=mt('M_Beton_Negru','concrete',(.045,.045,.048),.8,ns=.8);mVi=mt('M_Vinil_Negru','vinyl',(.022,.022,.024),.5,ns=.8);mVR=mt('M_Vinil_Rosu','vinyl',(.42,.022,.015),.46,ns=.8);mCu=g.mat('M_Curea',color=(.012,.012,.013),rough=.7)
mTa=mt('M_Tabla_Neagra','steel',(.03,.03,.034),.5,ns=.4);mPV=g.mat('M_Vopsea_Alba_Podea',color=(.6,.6,.58),rough=.65);mPR=g.mat('M_Vopsea_Rosie_Podea',color=(.34,.012,.008),rough=.6)
mSt2=g.mat('M_Sticla',color=(.75,.82,.84),alpha=.16,rough=.04,mode='BLEND',two=True)
mLa=g.mat('M_Lampa_LED',color=(0,0,0),rough=.6,emis=(.96,.985,1),estr=3500);mTv=g.mat('M_Tub_Vertical',color=(0,0,0),rough=.6,emis=(.94,.98,1),estr=2500);mLR=g.mat('M_LED_Rosu',color=(0,0,0),rough=.6,emis=(1,.012,.005),estr=420)
wall=lambda i,n:flat(n,i,.48,2,two=True)
info={}
CEL=16.
def add(name,parts,cut=False):
    if not cut: info[name]=g.mesh(name,parts);return
    # bucati de 16 m: Lumen si umbrele lucreaza mult mai bine cu piese mici decat cu o plasa cat toata hala
    C={}
    for P,N,U,m in parts:
        P,N,U=[np.asarray(a,np.float32) for a in(P,N,U)]
        while 1:                                             # muchiile mai lungi de o celula se taie la mijloc
            T=P.reshape(-1,3,3);L=np.linalg.norm(T-np.roll(T,-1,1),axis=2);e=L.argmax(1);b=L.max(1)>CEL
            if not b.any():break
            i=np.nonzero(b)[0];o=[(e[b]+q)%3 for q in range(3)]
            def sp(a): t=a.reshape(-1,3,a.shape[1]);A,B,D=(t[i,q] for q in o);M=(A+B)/2;return np.concatenate([t[~b],np.stack([A,M,D],1),np.stack([M,B,D],1)]).reshape(-1,a.shape[1])
            P,N,U=sp(P),sp(N),sp(U)
        c=P.reshape(-1,3,3).mean(1);k=(np.floor((c[:,0]+40)/CEL).astype(int)*100+np.floor((c[:,2]+56)/CEL).astype(int)).repeat(3)
        for q in np.unique(k): s=k==q;C.setdefault(q,[]).append((P[s],N[s],U[s],m))
    info[name]=[g.mesh('%s_%02d'%(name,i+1),p) for i,(q,p) in enumerate(sorted(C.items()))]
ms=lambda i,t=lambda k:k<191:sel(lambda m:m['mat']==i and t(top(m)))
P,N,U=cat(ms(0),.62);print('asfalt normale in sus',(N[:,1]>0).mean());add('Asfalt',[(P,N,U,mAs)],True)
P,N,U=cat(ms(1),1/1.35);print('borduri sus',(N[:,1]>0).mean());C=np.concatenate([geo(m)[3] for m in ms(1)]);u0=cat(ms(1))[2];c=C.reshape(-1,3,3).mean(1);red=(c[:,0]>c[:,1]*2.2).repeat(3);print('borduri rosu/alb',red.sum()//3,(~red).sum()//3);add('Borduri',[(P[red],N[red],U[red],mR),(P[~red],N[~red],U[~red],mW)],True)
add('Parapet',[(*cat(ms(2),flip=True),wall(2,'M_Parapet_Carouri')),(*cat(ms(3),flip=True),wall(3,'M_Parapet_Sageti')),(*cat(ms(4),flip=True),wall(4,'M_Parapet_Simplu')),(*cat(ms(5),1.1),mPl)],True)
add('Arcuri_Parapet',[(*cat(ms(8),2.5),mRe),(*cat(sel(lambda m:m['mat']==9 and top(m)<2),1.6),mNg)],True)
add('Blocuri_Hexagonale',[(*cat(sel(lambda m:m['mat']==10 and m['path'] in('/0/12','/1/11')),.8),mPl)])
add('Pod',[(*cat(ms(11),.45),mNg),(*cat(ms(12),.5),mNg)],True);add('Pod_Stalpi',[(*cat(sel(lambda m:m['path'] in('/0/17','/0/19')),.8),mNg),(*cat(sel(lambda m:m['path']=='/0/18'),1.8),mSt),(*cat(sel(lambda m:m['path']=='/0/20'),.9),mVi)])
add('Pod_Balustrada',[(*cat(sel(lambda m:m['path']=='/0/6'),1.8),mSt)],True);add('Pod_Sticla',[(*cat(ms(7),1),mSt2)])
add('Bariere_Rosu_Alb',[(*cat(ms(15),flip=True),flat('M_Bariera',15,.5,4,two=True))])
add('Linie_Sosire',[(*cat(ms(16),flip=True),flat('M_Linie_Sosire',16,.6,4))]);add('Grila_Start',[(*cat(ms(17),1),mPV)])
A=np.zeros((1024,1024,4),np.uint8);A[:,:,:3]=200;gp=[]
for k,i in enumerate(range(18,34)):
    im=pic(i,2);x,y=(k%4)*256,(k//4)*256;A[y:y+256,x:x+256]=im;p,n,u=cat(ms(i),flip=True);gp.append((p,n,(u*.98+.01)*.25+[k%4*.25,k//4*.25]))
A[A[:,:,3]<8,:3]=(188,196,196);mGn=g.mat('M_Numere_Grila',rough=.62,base=g.tex('T_Numere_Grila',A,png=True),mode='MASK');add('Grila_Numere',[tuple(np.concatenate([q[j] for q in gp]).astype(np.float32) for j in range(3))+(mGn,)])
add('Logo_Pista',[(*cat(ms(34),flip=True),flat('M_Logo_Pista',34,.62,3,mode='MASK'))])
add('Hala_Podea',[(*cat(ms(35),.28),mBe)],True)
# pereti: soclu de beton + tabla cutata, modelata
Pw=np.concatenate([geo(m)[0] for i in(36,37,38,39) for m in ms(i)]);x0,y0,z0=Pw.min(0);x1,y1,z1=Pw.max(0);print('hala',x0,x1,y0,y1,z0,z1)
def tri(a,b,c,d): return [a,b,c,a,c,d]
prof=[(0,0),(.07,0),(.095,.038),(.165,.038),(.19,0)];per=.25;V=[];S=[]
for (ax,az),(bx,bz) in (((x0,z0),(x1,z0)),((x1,z0),(x1,z1)),((x1,z1),(x0,z1)),((x0,z1),(x0,z0))):
    d=np.array([bx-ax,bz-az]);L=np.hypot(*d);d=d/L;n=np.array([-d[1],d[0]]);pts=[]
    for k in range(int(L/per)+1):
        for s,h in prof:
            q=k*per+s
            if q<=L: pts.append((np.array([ax,az])+d*q+n*(h+.02)))
    pts.append(np.array([ax,az])+d*L+n*.02)
    for a,b in zip(pts[:-1],pts[1:]): V+=tri((a[0],1.1,a[1]),(b[0],1.1,b[1]),(b[0],y1,b[1]),(a[0],y1,a[1]))
    a,b=np.array([ax,az]),np.array([bx,bz]);i=n*.16;S+=tri((a+i)[[0,0,1]]*[1,0,1],(b+i)[[0,0,1]]*[1,0,1],(b+i)[[0,0,1]]*[1,0,1]+[0,1.1,0],(a+i)[[0,0,1]]*[1,0,1]+[0,1.1,0])+tri((a+i)[[0,0,1]]*[1,0,1]+[0,1.1,0],(b+i)[[0,0,1]]*[1,0,1]+[0,1.1,0],b[[0,0,1]]*[1,0,1]+[0,1.1,0],a[[0,0,1]]*[1,0,1]+[0,1.1,0])
V=np.array(V,np.float32);S=np.array([np.array(q,float) for q in S],np.float32);ctr=np.array([(x0+x1)/2,5,(z0+z1)/2])
def inward(V):
    t=V.reshape(-1,3,3).copy();n=np.cross(t[:,1]-t[:,0],t[:,2]-t[:,0]);n/=np.linalg.norm(n,axis=1,keepdims=True)+1e-9;c=t.mean(1);w=(ctr-c);w[:,1]=np.where(np.abs(n[:,1])>.7,50,0);bad=(n*w).sum(1)<0;t[bad]=t[bad][:,::-1];return t.reshape(-1,3)
V=inward(V);S=inward(S);add('Hala_Pereti',[(V,fnorm(V),boxuv(V,.5),mTa),(S,fnorm(S),boxuv(S,.4),mCo)],True)
add('Hala_Tavan',[(*cat(ms(40),.35),mTa)],True);add('Hala_Grinzi',[(*cat(ms(46),.4),mNg)],True);add('Hala_Ventilatie',[(*cat(ms(47),.6),mSt)],True)
bn=[]
for i in(41,43,44):
    im=pic(i,2)[:,:,:3];tx=g.tex(f'T_Banner_{i}',im);bn.append((*cat(ms(i),flip=True),g.mat(f'M_Banner_{len(bn)+1}',rough=.55,base=tx,emis=(1,1,1),estr=6,etex=tx)))
add('Bannere',bn+[(*cat(ms(42),1),mCu)]);add('LED_Rosu',[(*cat(ms(45),1),mLR)],True)
add('Tuburi_Verticale',[(*cat(sel(lambda m:m['path']=='/140'),1.6),mNg),(*cat(ms(55),1),mTv)])
add('Schela_Standuri',[(*cat(sel(lambda m:m['mat']==6 and 142<=top(m)<=148),1.8),mSt),(*cat(sel(lambda m:m['mat']==10 and 142<=top(m)<=148),.8),mPl)]);add('Marcaje_Standuri',[(*cat(ms(56),1),mPR),(*cat(ms(57),1),mPV)])
scr=np.full((256,1536,3),(8,7,6),np.uint8);cv2.putText(scr,'VMAX TITAN',(330,170),cv2.FONT_HERSHEY_DUPLEX,4.2,(235,240,240),9,cv2.LINE_AA);ts=g.tex('T_Ecran_Sosire',scr)
add('Poarta_Sosire',[(*cat(sel(lambda m:top(m)==202 and m['mat']==6),1.8),mSt),(*cat(sel(lambda m:top(m)==202 and m['mat'] in(10,285)),.8),mPl),(*cat(sel(lambda m:m['path']=='/202/6'),flip=True),g.mat('M_Ecran_Sosire',rough=.3,base=ts,emis=(1,1,1),estr=60,etex=ts))])
P,N,U=cat(sel(lambda m:m['path']=='/201'));a=pic(284,2);ok=a[:,:,3];print('urme alfa',ok.mean());P=P.copy();add('Urme_Cauciuc',[(P,N,U,g.mat('M_Urme_Cauciuc',color=(.35,.35,.35),alpha=.8,rough=.82,base=g.tex('T_Urme_Cauciuc',a,png=True),mode='BLEND'))],True)
# ---- piese repetate: un singur model + pozitii
one=lambda ps,s,mm:(lambda G:(np.concatenate([x[0] for x in G]).astype(np.float32),np.concatenate([x[1] for x in G]),boxuv(np.concatenate([x[0] for x in G]),s) if s else np.concatenate([x[2] for x in G])*[1,-1]+[0,1],mm))([geo(dict(m,world=np.eye(4).ravel().tolist()),inst=False) for m in M if m['path'] in ps])
w=one(['/134'],None,flat('M_Stalp_Carouri',50,.5,2));add('Stalp_Hala',[one(['/132'],.35,mCo),one(['/133','/138'],1.8,mSt),(w[0],w[1],w[2].astype(np.float32),w[3]),one(['/135'],.9,mVi),one(['/136'],.9,mVR),one(['/137'],1,mCu)])
add('Lampa',[one(['/117'],1,mLa),(lambda q:(q[0]+[0,.05,0],q[1],q[2],q[3]))(one(['/118'],1.6,mNg))]);add('Lampa_Pod',[one(['/0/16'],1,mLa)])
g.save(R+'VMAXTitan/Surse/Modele/VMAX_Hala.glb');print(info,'total',sum(np.sum(v) for v in info.values()),'plase',sum(np.size(v) for v in info.values()))
def pos(p):
    m=[x for x in M if x['path']==p][0];o=[]
    for q in f32(m['inst'],16): A=q.reshape(4,4).T;o.append([round(float(v),4) for v in A[:3,3]]+[round(float(np.degrees(np.arctan2(A[2,0],A[0,0]))),2)])
    return o
karts=[[round(v,3) for v in m['world'][12:15]]+[round(float(np.degrees(np.arctan2(m['world'][2],m['world'][0]))),2)] for m in M if m['path'].endswith('/0/0') and 193<=top(m)<=199 and m['path'].count('/')==3]
json.dump(dict(stalpi=pos('/132'),lampi=pos('/117'),lampi_pod=pos('/0/16'),tuburi=pos('/141'),karturi_parcate=karts,hala=[float(v) for v in(x0,x1,y0,y1,z0,z1)],asfalt=[[round(float(v),3) for v in cat(ms(0),1)[0].min(0)],[round(float(v),3) for v in cat(ms(0),1)[0].max(0)]]),open(R+'VMAXTitan/Surse/pozitii.json','w'));print('stalpi',len(pos('/132')),'lampi',len(pos('/117')),len(pos('/0/16')),'karturi',karts)
