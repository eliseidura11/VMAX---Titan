# urmele de pe parapeti: 12 m x 0.62 m, se repeta pe lungime. R = cauciuc negru, G = praf jos, B = zgarieturi
import numpy as np,cv2
W,H=4096,512;pm=W/12.05;ph=H/.62;rng=np.random.default_rng(5)
def zg(sx,sy):                                                     # zgomot care se repeta pe orizontala
    g=rng.standard_normal((H,W)).astype(np.float32);g=np.hstack([g[:,-1024:],g,g[:,:1024]]);g=cv2.GaussianBlur(g,(0,0),sigmaX=sx,sigmaY=sy)[:,1024:-1024];return g/g.std()
R=np.zeros((H,W),np.float32);Bz=R.copy();fire=np.clip(.62+.5*zg(60,1.0)+.25*zg(4,.8),0,1.3)
def dunga(T,x,h,L,g,a,pan,arc):                                    # x, lungime, grosime in metri; h = inaltimea de la sol
    n=24;t=np.linspace(0,1,n);xs=(x+t*L)*pm;ys=H-(h+pan*t*L+arc*np.sin(t*np.pi))*ph;w=g*ph/2*np.sin(np.linspace(.12,np.pi-.05,n))**.45
    p=np.r_[np.c_[xs,ys-w],np.c_[xs,ys+w][::-1]];x0=int(xs[0])-4;x1=int(xs[-1])+5;y0=max(0,int(p[:,1].min())-3);y1=min(H,int(p[:,1].max())+4)
    if y1<=y0:return
    m=np.zeros((y1-y0,x1-x0),np.uint8);cv2.fillPoly(m,[np.round((p-[x0,y0])*16).astype(np.int32)],255,cv2.LINE_AA,4)
    m=cv2.GaussianBlur(m,(0,0),sigmaX=3,sigmaY=.7).astype(np.float32)/255*np.interp(np.linspace(0,1,x1-x0),[0,.15,.6,1],[.5,1,.8,.1])[None]*a;c=np.arange(x0,x1)%W
    s=T[y0:y1][:,c];T[y0:y1,c]=s+(1-s)*np.clip(m*fire[y0:y1][:,c],0,1)
gr=rng.uniform(0,12.05,9)                                          # locuri unde se loveste des
for i in range(430):
    x=(gr[rng.integers(9)]+rng.normal(0,.55)) if rng.random()<.62 else rng.uniform(0,12.05)
    h=[rng.normal(.13,.035),rng.normal(.235,.02),rng.uniform(.04,.42)][rng.choice(3,p=[.5,.36,.14])];big=rng.random()<.14
    dunga(R,x%12.05,max(.015,h),rng.uniform(.5,2.2) if big else rng.exponential(.28)+.05,rng.uniform(.03,.07) if big else rng.uniform(.004,.024),rng.uniform(.25,.6) if big else rng.uniform(.3,.95),rng.normal(0,.02),rng.normal(0,.006))
for i in range(260): dunga(Bz,rng.uniform(0,12),abs(rng.normal(.17,.1))+.01,rng.exponential(.2)+.03,rng.uniform(.0025,.005),rng.uniform(.4,1),rng.normal(0,.06),0)
hh=(H-np.arange(H)-.5)/ph;G=np.clip(np.exp(-hh/.055)[:,None]*(1+.45*zg(40,6)+.2*zg(2,2))+.16*np.clip(.5+.6*zg(90,40),0,1)+.5*np.exp(-(.62-hh)/.008)[:,None],0,1)
cv2.imwrite('/home/claude/ue/VMAXTitan/Surse/Texturi/T_Uzura_Parapet.jpg',np.clip(np.dstack([Bz,G,R])*255,0,255).astype(np.uint8),[1,94])
cv2.imwrite('/tmp/ur.jpg',np.vstack([255-np.clip(q[:,:2000]*255,0,255).astype(np.uint8) for q in(R,G,Bz)]))
