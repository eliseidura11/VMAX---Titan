import numpy as np,cv2,os
N=4096;OUT='/home/claude/ue/VMAXTitan/Surse/Texturi/';os.makedirs(OUT,exist_ok=True)
L=lambda f:np.fromfile(f+'.f32',np.float32).reshape(N,N)
rng=np.random.default_rng(7)
fx=np.fft.rfftfreq(N)*N;fy=np.fft.fftfreq(N)*N;F=np.hypot(fy[:,None],fx[None]).astype(np.float32)
def noise(lo,hi,p=1.0):                      # zgomot fara cusaturi, intre doua frecvente (cicluri pe textura)
    s=np.fft.rfft2(rng.standard_normal((N,N),dtype=np.float32));s*=np.where((F>=lo)&(F<=hi),1/np.maximum(F,1)**p,0);a=np.fft.irfft2(s,s=(N,N)).astype(np.float32);return a/a.std()
sm=lambda a,b,x:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1))
blur=lambda a,s:cv2.GaussianBlur(np.pad(a,64,mode='wrap'),(0,0),s)[64:-64,64:-64]
def scrie(nume,alb,h_mm,rug,mm_px):
    # normala DirectX (verde in jos), din inaltimea reala; albedo si rugozitate aduse la media 0.47 / 0.5 pe care o asteapta materialul
    gx=(np.roll(h_mm,-1,1)-np.roll(h_mm,1,1))/(2*mm_px);gy=(np.roll(h_mm,-1,0)-np.roll(h_mm,1,0))/(2*mm_px)
    n=np.dstack([-gx,-gy,np.ones_like(gx)]);n/=np.linalg.norm(n,axis=2,keepdims=True)
    ao=np.clip(1-np.maximum(0,blur(h_mm,6)-h_mm)*.55-np.maximum(0,blur(h_mm,18)-h_mm)*.3,.25,1)
    alb=alb*(.473/alb.mean((0,1)).mean());rug=np.clip(rug*(.5/rug.mean()),.05,1)
    w=lambda f,a,q:(cv2.imwrite(OUT+f,np.clip(a*255+.5,0,255).astype(np.uint8),[1,q]),print(f,os.path.getsize(OUT+f)//1024,'KB'))
    w(nume+'_Culoare.jpg',np.clip(alb,0,1)[:,:,::-1]**(1/2.2),92);w(nume+'_ORM.jpg',np.dstack([np.zeros_like(rug),rug,ao]),92);w(nume+'_Normal.jpg',(n*.5+.5)[:,:,::-1],94)
    print(nume,'clip',(alb>1).mean().round(4),'panta',np.abs(gx).mean().round(3))
# ---------------- asfalt: 1.613 m pe textura
mm=1613/N;h=[L(f'h{k}') for k in range(3)];t=[L(f't{k}') for k in range(3)]
uz=np.clip(.55+.11*noise(2,40,.9),.2,.9);fin=noise(300,1900,.4);med=noise(40,300,.8)
H=np.maximum(h[0]*1.25-.18,np.maximum(h[1]*.95-.12,h[2]*.55));H=H+fin*.035+med*.05
top=.80-.10*uz;H=np.where(H>top,top+(H-top)*.22,H)                      # varfurile sunt slefuite de cauciucuri
who=np.where((h[0]*1.25-.18>=np.maximum(h[1]*.95-.12,h[2]*.55)),0,np.where(h[1]*.95-.12>=h[2]*.55,1,2));ton=np.choose(who,t)
exp=sm(.34,.72,blur(H,1.0))*uz*1.25                      # cat s-a dus bitumul de pe piatra
pt=.042+.075*np.clip(ton,0,1)**2.2;cald=(np.clip(ton,0,1)*7.3)%1
st=np.dstack([pt*(1+.10*(cald-.4)),pt,pt*(1-.10*(cald-.4))]);bit=np.dstack([.030+0*pt,.030+0*pt,.0315+0*pt])
A=bit+(st-bit)*exp[:,:,None];A*=(1+.10*fin+.07*med+.10*noise(3,20,1.2))[:,:,None];A=np.clip(A,.008,.3)
# praf fin in adancituri, pe alocuri
pr=sm(.3,1.8,noise(2,9,1.0))*sm(.45,.1,H);A+=pr[:,:,None]*np.array([.030,.029,.027])
R=.90-.20*exp+.05*med*.3+.03*fin*.3+.08*pr
scrie('T_Asfalt4K',A.astype(np.float32),(H*1.35).astype(np.float32),R.astype(np.float32),mm)
# ---------------- beton slefuit de hala: 1/scara din hala
b=noise(1.5,40,1.25);m2=noise(20,400,1.0);f2=noise(300,1900,.3);nor=noise(3,60,1.6)
pori=sm(2.9,3.6,noise(250,900,.2));z=np.zeros((N,N),np.float32)
for i in range(420):                                                      # zgarieturi fine
    x,y=rng.uniform(0,N,2);a=rng.normal(.4,.9);l=rng.uniform(150,1500);dx,dy=np.cos(a)*l,np.sin(a)*l
    for ox in(-N,0,N):
        for oy in(-N,0,N): cv2.line(z,(int((x+ox)*16),int((y+oy)*16)),(int((x+dx+ox)*16),int((y+dy+oy)*16)),float(rng.uniform(.25,1)),1,cv2.LINE_AA,4)
cr=0
A=.150*(1+.13*b+.05*m2+.03*f2)*(1-.55*pori)*(1-.6*cr)*(1+.10*z);A=np.dstack([A*1.015,A,A*.975])
R=.40+.075*nor+.03*m2+.25*pori+.35*cr+.13*z;Hm=.02*m2+.008*f2-.45*pori-.5*cr-.025*z
scrie('T_Beton4K',np.clip(A,.01,.6).astype(np.float32),Hm.astype(np.float32),R.astype(np.float32),3571/N)
for k in('Asfalt','Beton'):
    a=cv2.imread(OUT+f'T_{k}4K_Culoare.jpg');cv2.imwrite(f'/tmp/{k}.jpg',np.hstack([a[:900,:900],cv2.resize(a,(900,900),interpolation=cv2.INTER_AREA),cv2.imread(OUT+f'T_{k}4K_Normal.jpg')[:900,:900]]))
