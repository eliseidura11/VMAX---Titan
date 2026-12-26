# cutele costumului: 35 cm x 35 cm, se repeta; cutele merg de jur imprejurul manecii (pe u), usor oblic
import numpy as np,cv2
W=2048;M=.352;pm=W/M;rng=np.random.default_rng(3);H=np.zeros((W*3,W*3),np.float32)
def cuta(cx,cy,L,g,h,a,arc):
    n=40;t=np.linspace(-.5,.5,n);x=t*L;y=arc*(1-4*t*t)+.12*g*np.sin(t*9+cx*80);c,s=np.cos(a),np.sin(a);P=np.c_[(cx+x*c-y*s)*pm+W,(cy+x*s+y*c)*pm+W]
    pr=np.sin(np.linspace(0,np.pi,n))**.8;pad=int(g*pm*2.2);x0,y0=np.maximum(0,P.min(0).astype(int)-pad);x1,y1=np.minimum(3*W,P.max(0).astype(int)+pad)
    f=4;Y,X=np.mgrid[y0:y1:f,x0:x1:f].astype(np.float32);d2=np.full(X.shape,1e12,np.float32);am=np.zeros(X.shape,np.float32);sg=am.copy()
    for (px,py),p_,(qx,qy) in zip(P[:-1],pr,P[1:]):
        dx,dy=qx-px,qy-py;l=dx*dx+dy*dy;u=np.clip(((X-px)*dx+(Y-py)*dy)/l,0,1);ex,ey=X-px-u*dx,Y-py-u*dy;q=ex*ex+ey*ey;b=q<d2;d2[b]=q[b];am[b]=p_;sg[b]=np.sign(dx*ey-dy*ex)[b]
    d=np.sqrt(d2)/(g*pm);w=np.where(sg>0,1.0,.62);z=h*am*(np.exp(-(d/w)**2*1.6)-.42*np.exp(-((d-1.25)/.6)**2)*(sg>0))   # creasta cu o parte mai abrupta si o vale langa
    H[y0:y1,x0:x1]+=cv2.resize(z,(x1-x0,y1-y0),interpolation=cv2.INTER_CUBIC)
for i in range(46):
    m=rng.random();cuta(rng.uniform(0,M),rng.uniform(0,M),rng.uniform(.05,.17),*( (rng.uniform(.006,.011),rng.uniform(.0014,.0030)) if m<.6 else (rng.uniform(.003,.005),rng.uniform(.0005,.0011)) ),rng.normal(0,.33)+(.5 if rng.random()<.25 else 0),rng.normal(0,.012))
T=sum(H[i*W:(i+1)*W,k*W:(k+1)*W] for i in range(3) for k in range(3));T=cv2.GaussianBlur(np.tile(T,(3,3)),(0,0),7)[W:2*W,W:2*W]*pm
gx=(np.roll(T,-1,1)-np.roll(T,1,1))/2;gy=(np.roll(T,-1,0)-np.roll(T,1,0))/2;print('panta 95%',np.percentile(np.hypot(gx,gy),[50,95,99]).round(2))
def salveaza(f,s):                                                # s=+1: verde in jos (DirectX), -1: OpenGL
    n=np.dstack([-gx,-gy*s,np.ones_like(gx)]);n/=np.linalg.norm(n,axis=2)[...,None];cv2.imwrite(f,np.round((n*.5+.5)*255).astype(np.uint8)[...,::-1],[1,95])
salveaza('/home/claude/ue/VMAXTitan/Surse/Texturi/T_Cute_Normal.jpg',1);salveaza('/tmp/T_Cute_GL.png',-1);cv2.imwrite('/tmp/cu.jpg',np.clip(128+110*(-gx*.5-gy*.9),0,255))
