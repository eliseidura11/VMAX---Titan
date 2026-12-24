# scriitor GLB minimal: geometrie + materiale PBR + texturi
import json,struct,numpy as np,cv2
class GLB:
    def __init__(s): s.b=bytearray();s.j=dict(asset=dict(version='2.0',generator='VMAX Titan'),scene=0,scenes=[dict(nodes=[])],nodes=[],meshes=[],accessors=[],bufferViews=[],materials=[],textures=[],images=[],samplers=[dict(magFilter=9729,minFilter=9987,wrapS=10497,wrapT=10497)],extensionsUsed=[]);s.mt={};s.im={}
    def view(s,d,target=None):
        while len(s.b)%4:s.b.append(0)
        v=dict(buffer=0,byteOffset=len(s.b),byteLength=len(d));s.b+=d
        if target:v['target']=target
        s.j['bufferViews'].append(v);return len(s.j['bufferViews'])-1
    def acc(s,a,ct,ty,t,mm=False):
        e=dict(bufferView=s.view(a.tobytes(),t),componentType=ct,count=len(a) if ty!='SCALAR' else a.size,type=ty)
        if mm:e['min']=[float(x) for x in a.min(0)];e['max']=[float(x) for x in a.max(0)]
        s.j['accessors'].append(e);return len(s.j['accessors'])-1
    def tex(s,name,img,png=False,q=92):
        if name in s.im:return s.im[name]
        ok,d=cv2.imencode('.png' if png else '.jpg',img,[] if png else [1,q])
        s.j['images'].append(dict(name=name,mimeType='image/png' if png else 'image/jpeg',bufferView=s.view(d.tobytes())));s.j['textures'].append(dict(source=len(s.j['images'])-1,sampler=0,name=name));s.im[name]=len(s.j['textures'])-1;return s.im[name]
    def mat(s,name,color=(1,1,1),alpha=1,rough=1,metal=0,base=None,orm=None,normal=None,ns=1,emis=None,estr=1,etex=None,mode=None,two=False):
        if name in s.mt:return s.mt[name]
        p=dict(baseColorFactor=[float(c) for c in color]+[alpha],roughnessFactor=float(rough),metallicFactor=float(metal));m=dict(name=name,pbrMetallicRoughness=p)
        if base is not None:p['baseColorTexture']=dict(index=base)
        if orm is not None:p['metallicRoughnessTexture']=dict(index=orm)
        if normal is not None:m['normalTexture']=dict(index=normal,scale=float(ns))
        if emis is not None:
            m['emissiveFactor']=[float(c) for c in emis];m['extensions']=dict(KHR_materials_emissive_strength=dict(emissiveStrength=float(estr)))
            if 'KHR_materials_emissive_strength' not in s.j['extensionsUsed']:s.j['extensionsUsed'].append('KHR_materials_emissive_strength')
            if etex is not None:m['emissiveTexture']=dict(index=etex)
        if mode:m['alphaMode']=mode
        if mode=='MASK':m['alphaCutoff']=.4
        if two:m['doubleSided']=True
        s.j['materials'].append(m);s.mt[name]=len(s.j['materials'])-1;return s.mt[name]
    def mesh(s,name,parts,node=True):
        # parts: [(P,N,UV,material)] triunghiuri desfacute (n*3)
        pr=[]
        for P,N,UV,m in parts:
            # triunghiurile privesc in aceeasi parte cu normalele
            f=(fnorm(P)*N).sum(1).reshape(-1,3).sum(1)<0
            if f.any():P,N,UV=[(lambda t:(t.__setitem__(f,t[f][:,::-1]),t.reshape(a.shape))[1])(a.reshape(-1,3,a.shape[1]).copy()) for a in(P,N,UV)]
            r=np.zeros(len(P),dtype=[('p','<f4',3),('n','<f4',3),('u','<f4',2)]);r['p']=np.round(P,5);r['n']=np.round(N,3);r['u']=np.round(UV,5)
            u,i=np.unique(r.view('V32'),return_inverse=True);u=u.view(r.dtype);i=i.ravel().reshape(-1,3);i=i[(i[:,0]!=i[:,1])&(i[:,1]!=i[:,2])&(i[:,0]!=i[:,2])]
            pr.append(dict(attributes=dict(POSITION=s.acc(u['p'].copy(),5126,'VEC3',34962,True),NORMAL=s.acc(u['n']/np.maximum(np.linalg.norm(u['n'],axis=1,keepdims=True),1e-6),5126,'VEC3',34962),TEXCOORD_0=s.acc(u['u'].copy(),5126,'VEC2',34962)),indices=s.acc(i.astype('<u4').ravel(),5125,'SCALAR',34963),material=m))
        s.j['meshes'].append(dict(name=name,primitives=pr));s.j['nodes'].append(dict(name=name,mesh=len(s.j['meshes'])-1));s.j['scenes'][0]['nodes'].append(len(s.j['nodes'])-1)
        return sum(s.j['accessors'][p['indices']]['count'] for p in pr)//3
    def save(s,f):
        while len(s.b)%4:s.b.append(0)
        s.j['buffers']=[dict(byteLength=len(s.b))]
        if not s.j['extensionsUsed']:del s.j['extensionsUsed']
        for k in('materials','textures','images'):
            if not s.j[k]:del s.j[k]
        J=json.dumps(s.j,separators=(',',':')).encode();J+=b' '*(-len(J)%4)
        open(f,'wb').write(struct.pack('<III',0x46546C67,2,28+len(J)+len(s.b))+struct.pack('<II',len(J),0x4E4F534A)+J+struct.pack('<II',len(s.b),0x4E4942)+bytes(s.b));print(f.split('/')[-1],(28+len(J)+len(s.b))//1024,'KB')
def boxuv(P,s):
    t=P.reshape(-1,3,3);n=np.abs(np.cross(t[:,1]-t[:,0],t[:,2]-t[:,0]));a=n.argmax(1).repeat(3);U=np.where((a==0)[:,None],P[:,[2,1]],np.where((a==1)[:,None],P[:,[0,2]],P[:,[0,1]]));return (U*[1,-1]*s).astype(np.float32)
def fnorm(P):
    t=P.reshape(-1,3,3);n=np.cross(t[:,1]-t[:,0],t[:,2]-t[:,0]);n/=np.linalg.norm(n,axis=1,keepdims=True)+1e-12;return n.repeat(3,0)
