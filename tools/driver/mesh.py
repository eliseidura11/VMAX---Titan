import numpy as np,subprocess,os,sys,json,base64
from skimage.measure import marching_cubes
import fast_simplification as fs
env=dict(os.environ,SX='.0676',SY='.543',ST='.45')
P=[('suit',(-.56,.04,-.43),(.62,.92,.43),.0032,22000,4200),('hand',(-.16,.42,-.33),(.14,.68,.33),.0015,15000,1800),('boot',(.40,.03,-.19),(.68,.32,.19),.0024,3000,700),('helmet',(-.57,.82,-.16),(-.17,1.17,.16),.0019,9000,2200),('visor',(-.57,.90,-.16),(-.17,1.08,.16),.0019,1500,500),('grip',(-.04,-.125,-.19),(.04,.125,.19),.0014,9000,1400),('plate',(-.03,-.105,-.165),(.02,.105,.165),.0010,7000,1200)]
SH=np.array([-.385,.725,.19]);EL=np.array([-.215,.545,.30]);HD=np.array([.0676,.543,.152])
def seg(p,a,b):
    ba=b-a;t=np.clip(((p-a)@ba)/(ba@ba),0,1);return np.linalg.norm(p-a-t[:,None]*ba,axis=1),t
def weights(name,v):
    n=len(v);I=np.zeros((n,4),np.uint8);W=np.zeros((n,4),np.float32);W[:,0]=1
    if name in('helmet','visor','boot','grip','plate'):return I,W
    side=v[:,2]>0;q=v.copy();q[:,2]=abs(q[:,2]);base=np.where(side,4,1)
    sm=lambda a,b,x:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1))
    if name=='hand':
        d=EL-HD;d=d/np.linalg.norm(d);s=(q-HD)@d;f=sm(.088,.135,s) # antebrat spre manseta
        I[:,0]=base+2;I[:,1]=base+1;W[:,0]=1-f;W[:,1]=f;return I,W
    # combinezon: corp / brat / antebrat
    ax=EL-SH;L=np.linalg.norm(ax);t=((q-SH)@ax)/(L*L)
    dU,_=seg(q,SH,EL);dF,_=seg(q,EL,HD)
    arm=sm(.12,.085,np.minimum(dU,dF))*sm(-.12,.42,np.where(dF<dU,1,t))*sm(.13,.20,q[:,2]+np.where(q[:,0]>-.2,.1,0))
    legs=(q[:,1]<.47)&(q[:,0]>-.1)&(dF>.075);arm=np.where(legs,0,arm)
    e=EL;d1=(EL-SH)/L;d2=(HD-EL)/np.linalg.norm(HD-EL);b=d1+d2;b/=np.linalg.norm(b);fo=sm(-.045,.045,(q-e)@b)
    I[:,0]=0;I[:,1]=base;I[:,2]=base+1;W[:,0]=1-arm;W[:,1]=arm*(1-fo);W[:,2]=arm*fo
    return I,W
out=[]
for k,(name,lo,hi,h,n0,n1) in enumerate(P):
    N=[int((b-a)/h)+1 for a,b in zip(lo,hi)]
    subprocess.run(['./s','g',str(k),*map(str,lo),*map(str,N),str(h),'/tmp/g.bin'],env=env,check=True)
    g=np.fromfile('/tmp/g.bin',np.float32).reshape(N)
    v,f,_,_=marching_cubes(g,0);v=v*h+np.array(lo)
    if (np.cross(v[f[:,1]]-v[f[:,0]],v[f[:,2]]-v[f[:,0]])*v[f[:,0]]).sum()<0: f=f[:,::-1]
    for lod,n in((0,n0),(1,n1)):
        vv,ff=fs.simplify(v.astype(np.float32),f.astype(np.int32),target_count=n,agg=3)
        vv.astype(np.float32).tofile('/tmp/p.bin');subprocess.run(['./s','q',str(k),'/tmp/p.bin','/tmp/q.bin'],env=env,check=True)
        q=np.fromfile('/tmp/q.bin',np.float32).reshape(-1,4);I,W=weights(name,vv)
        out.append(dict(name=name,lod=lod,v=vv,f=ff,n=q[:,:3],ao=q[:,3],I=I,W=W));print(name,lod,len(f),len(vv),len(ff),'ao',q[:,3].min().round(2),q[:,3].mean().round(2),flush=True)
# impachetare: pozitii 16 biti (metri*20000), normale 8 biti, ao 8 biti, 3 oase
buf=bytearray();meta=[]
def put(a):
    while len(buf)%4:buf.append(0)
    o=len(buf);buf.extend(a.tobytes());return o
for m in out:
    e=dict(n=m['name'],l=m['lod'],c=len(m['v']),t=int(m['f'].size))
    e['p']=put(np.round(m['v']*20000).astype('<i2'));e['m']=put(np.c_[np.round(m['n']*127),np.round(m['ao']*127)].astype(np.int8));e['i']=put(m['f'].astype('<u2'))
    if m['name'] in('suit','hand'):
        w=m['W'][:,:3];w=w/w.sum(1,keepdims=True);w8=np.round(w*255);w8[:,0]+=255-w8.sum(1);w8=np.clip(w8,0,255);e['s']=put(np.c_[m['I'][:,:3],w8].astype(np.uint8))
    meta.append(e)
open('driver.json','w').write(json.dumps(meta));open('driver.bin','wb').write(buf);print(len(buf)//1024,'KB')
