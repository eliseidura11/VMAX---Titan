# piesele pentru instantiere procedurala: 3 firimituri de cauciuc si o anvelopa
import sys;sys.path.insert(0,'/home/claude/ue/w')
import numpy as np
from glb import GLB,fnorm
g=GLB();mk=g.mat('M_Cauciuc',color=(.03,.03,.03),rough=.8);rng=np.random.default_rng(3)
def ico(n):
    p=(1+5**.5)/2;V=np.array([[-1,p,0],[1,p,0],[-1,-p,0],[1,-p,0],[0,-1,p],[0,1,p],[0,-1,-p],[0,1,-p],[p,0,-1],[p,0,1],[-p,0,-1],[-p,0,1]],float);V/=np.linalg.norm(V[0])
    F=np.array([[0,11,5],[0,5,1],[0,1,7],[0,7,10],[0,10,11],[1,5,9],[5,11,4],[11,10,2],[10,7,6],[7,1,8],[3,9,4],[3,4,2],[3,2,6],[3,6,8],[3,8,9],[4,9,5],[2,4,11],[6,2,10],[8,6,7],[9,8,1]]);T=V[F]
    for _ in range(n): a,b,c=T[:,0],T[:,1],T[:,2];ab,bc,ca=a+b,b+c,c+a;T=np.concatenate([np.stack(q,1) for q in((a,ab,ca),(ab,b,bc),(ca,bc,c),(ab,bc,ca))]);T/=np.linalg.norm(T,axis=2,keepdims=True)
    return T.reshape(-1,3)
def netede(P):
    k=np.round(P*1e5).astype(int);u,i=np.unique(k,axis=0,return_inverse=True);i=i.ravel();f=fnorm(P);n=np.zeros((len(u),3));np.add.at(n,i,f);n/=np.linalg.norm(n,axis=1,keepdims=True)+1e-9;return n[i]
for k,(sx,sy,sz) in enumerate(((1,.45,.6),(1.7,.35,.42),(.8,.5,.7))):
    P=ico(1);q=rng.normal(size=(5,3))*2.2;ph=rng.uniform(0,6,5);d=1+.16*sum(np.sin(P@w+p) for w,p in zip(q,ph));P=P*d[:,None]*[sx,sy,sz]
    if k==1:P[:,1]+=.5*P[:,0]**2*.35;P[:,2]+=.35*np.sin(P[:,0]*1.6)          # fasie rasucita
    P=P*.01;P[:,1]-=P[:,1].min();print('firimitura',g.mesh(f'Firimitura_{k+1}',[(P.astype(np.float32),netede(P).astype(np.float32),(P[:,[0,2]]*20).astype(np.float32),mk)]))
# anvelopa culcata, axa pe verticala: diametru 58 cm, latime 18 cm
R0,RO,W=.185,.29,.18;pr=[(R0,.022),(R0+.008,.006),(.215,0),(.255,.004),(.277,.013),(.287,.028)]
for j in range(4):
    y=.034+j*.030;pr+=[(RO,y),(RO+.001,y+.011),(RO,y+.022),(RO-.008,y+.0235),(RO-.008,y+.0285)]
pr=pr[:-2];pr+=[(.287,W-.028),(.277,W-.013),(.255,W-.004),(.215,W),(R0+.008,W-.006),(R0,W-.022),(R0+.02,W-.05),(R0+.055,W*.5),(R0+.02,.05),(R0,.022)]
pr=np.array(pr);S=72;a=np.linspace(0,2*np.pi,S+1);ring=np.stack([np.cos(a),np.sin(a)],1);L=np.r_[0,np.cumsum(np.linalg.norm(np.diff(pr,axis=0),axis=1))]
v=lambda i,j:np.c_[pr[i,0]*ring[j,0],np.full(np.size(j),pr[i,1]),pr[i,0]*ring[j,1]]
P=[];U=[];j=np.arange(S)
for i in range(len(pr)-1):
    q=[v(i,j),v(i+1,j),v(i+1,j+1),v(i,j+1)];u=[np.c_[np.full(S,L[i+x]*3),(j+y)/S*5] for x,y in((0,0),(1,0),(1,1),(0,1))]
    for t in((0,1,2),(0,2,3)):P.append(np.stack([q[z] for z in t],1).reshape(-1,3));U.append(np.stack([u[z] for z in t],1).reshape(-1,2))
P=np.concatenate(P);U=np.concatenate(U);c=np.c_[P[:,0],P[:,1]*0,P[:,2]];c/=np.linalg.norm(c,axis=1,keepdims=True);ctr=c*.238+[0,W/2,0]
N=netede(P);t=P.reshape(-1,3,3).mean(1).repeat(3,0);ct=t.copy();ct[:,1]=0;ct/=np.linalg.norm(ct,axis=1,keepdims=True)+1e-9
f=fnorm(P);s=np.sign((N*f).sum(1));tor=(f*(t-(ct*.238+[0,W/2,0]))).sum(1)
flip=(tor.reshape(-1,3).mean()<0);N=-N if flip else N
print('anvelopa',g.mesh('Anvelopa',[(P.astype(np.float32),N.astype(np.float32),U.astype(np.float32),mk)]));g.save('/home/claude/ue/VMAXTitan/Surse/Modele/VMAX_Detalii.glb')
