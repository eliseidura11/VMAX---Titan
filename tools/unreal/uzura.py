# harta uzurii pe toata pista (1 pixel = 1.6-2.3 cm): R = cauciuc pe nivelul de jos, B = pe pod, G = praf la margini
import numpy as np,cv2,json,re
S=json.load(open('/home/claude/ue/dump/track.json'))['S'];C=np.array([[s[k] for k in('x','y','z','rx','rz','curv','slope','tx','tz')] for s in S]);N=len(C)
src=open('/home/claude/ue/VMAXTitan/Plugins/VMAXKart/Source/VMAXKart/Private/Fizica/VmaxTrackData.h').read()
O=np.array([float(v) for v in re.search(r'LINE_OFFS\[\] = \{([^}]*)\}',src).group(1).split(',')]);K=len(O)
def spread(A):
    o=np.zeros(N)
    for i in range(N):
        u=i/N*len(A);k=int(u);t=u-k;a,b,c,d=[A[(k+q)%len(A)] for q in(-1,0,1,2)];o[i]=.5*(2*b+(c-a)*t+(2*a-5*b+4*c-d)*t*t+(3*b-a-3*c+d)*t**3)
    return np.clip(o,-2.7,2.7)
line=spread(O);X0,X1,Z0,Z1=-31.5,32.5,-48.5,47.5;W=H=4096;sx,sz=W/(X1-X0),H/(Z1-Z0);rng=np.random.default_rng(11);hw=3.5
ku=np.convolve(np.r_[C[-9:,5],C[:,5],C[:9,5]],np.ones(9)/9,'same')[9:-9];ab=np.abs(ku);lat=np.clip(ab/.18,0,1)
ahead=np.array([ab[(np.arange(i,i+24))%N].max() for i in range(N)]);fr=np.clip((ahead-ab)/.18,0,1)*(ab<.06)      # zona de franare
jos,sus=np.zeros((H,W),np.float32),np.zeros((H,W),np.float32)
def neted(a,k): f=np.fft.rfft(a);f[k:]=0;r=np.fft.irfft(f,N);return r/(r.std()+1e-9)
def pt(d): return np.c_[(C[:,0]+C[:,3]*d-X0)*sx,(C[:,2]+C[:,4]*d-Z0)*sz]
def banda(d,lat_m,alfa):                                         # o urma continua, cu taria pe segmente
    A,Bb=pt(d-lat_m/2),pt(d+lat_m/2)
    for y in(0,1):
        L=np.zeros((H,W),np.uint8)
        for i in range(N):
            j=(i+1)%N;v=alfa[i]*(1-np.clip((C[i,1]-1.3)/.4,0,1) if y==0 else np.clip((C[i,1]-1.1)/.4,0,1))
            if v<.01:continue
            q=np.array([A[i],Bb[i],Bb[j],A[j]]);cv2.fillConvexPoly(L,np.round(q*16).astype(np.int32),int(v*255),cv2.LINE_AA,4)
        T=jos if y==0 else sus;T+=(1-T)*(L.astype(np.float32)/255)
for lap in range(60):                                             # 60 de treceri, fiecare putin altfel
    d=line+neted(rng.standard_normal(N),14)*(.16 if lap<40 else .55)+rng.normal(0,.1);base=.035+.085*lat+.05*fr
    var=np.clip(1+.6*neted(rng.standard_normal(N),60),0,2.2)
    for off,wd in((-.52,.17),(.52,.17),(-.49,.11),(.49,.11)): banda(d+off,wd*rng.uniform(.7,1.1),np.clip(base*var*(1.15 if wd>.15 else .6),0,1))
for _ in range(110):                                              # franari blocate si derapaje: urme scurte, inchise
    i0=rng.choice(N,p=(lat+1.6*fr+.02)/(lat+1.6*fr+.02).sum());n=int(rng.uniform(5,26));a=np.zeros(N);k=(i0+np.arange(n))%N;a[k]=np.sin(np.linspace(.15,np.pi-.05,n))*rng.uniform(.25,.6)
    d=np.clip(line+rng.normal(0,.7)+np.interp((np.arange(N)-i0)%N,[0,n,N],[0,rng.normal(0,.35),0]),-2.9,2.9)
    for off in rng.choice([-.54,.54],size=rng.integers(1,3),replace=False): banda(d+off,rng.uniform(.10,.17),a)
g=rng.standard_normal((H//4,W//4)).astype(np.float32);nz=sum(cv2.resize(cv2.GaussianBlur(g,(0,0),s),(W,H),interpolation=cv2.INTER_CUBIC)*s for s in(1,3,9,27));nz/=nz.std();fin=rng.standard_normal((H,W)).astype(np.float32)
fin=cv2.GaussianBlur(fin,(0,0),.8);fin/=fin.std()
for T in(jos,sus): T*=np.clip(1+.16*nz+.13*fin,0,1.6);cv2.GaussianBlur(T,(0,0),.7,dst=T)
# praf: se aduna la margine, unde nu calca nimeni
pr=np.zeros((H,W),np.float32)
for e in np.arange(1.7,3.46,.12):
    for sg in(-1,1):
        m=np.zeros((H,W),np.uint8);al=np.clip((e-1.9)/1.4,0,1)*np.clip((np.abs(line-sg*e)-.7)/1.0,0,1);A,Bb=pt(np.full(N,sg*(e-.08))),pt(np.full(N,sg*(e+.08)))
        for i in range(N):
            if al[i]>.01: cv2.fillConvexPoly(m,np.round(np.array([A[i],Bb[i],Bb[(i+1)%N],A[(i+1)%N]])*16).astype(np.int32),int(al[i]*255),cv2.LINE_AA,4)
        pr=np.maximum(pr,m/255.)
pr=cv2.GaussianBlur(pr.astype(np.float32),(0,0),4)*np.clip(.55+.33*nz+.2*fin,0,1.3)
o=np.dstack([sus,pr,jos]);print('medii',o.mean((0,1)),'max',o.max((0,1)));cv2.imwrite('/home/claude/ue/VMAXTitan/Surse/Texturi/T_Uzura_Pista.jpg',np.clip(o*255,0,255).astype(np.uint8),[1,93])
cv2.imwrite('/tmp/uz.jpg',cv2.resize(np.hstack([jos,sus,pr])*255,(1500,500),interpolation=cv2.INTER_AREA));x,z=int((C[330,0]-X0)*sx),int((C[330,2]-Z0)*sz);cv2.imwrite('/tmp/uz2.jpg',np.clip((jos+sus)[max(0,z-500):z+500,max(0,x-700):x+700]*255,0,255))
