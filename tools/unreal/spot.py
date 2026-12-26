import json,numpy as np
f='/home/claude/ue/VMAXTitan/Surse/detalii.json';J=json.load(open(f));P=json.load(open('/home/claude/ue/VMAXTitan/Surse/pozitii.json'));T=json.load(open('/home/claude/ue/dump/track.json'))['S']
C=np.array([[s['x'],s['y'],s['z']] for s in T]);print('lampi y',sorted({q[1] for q in P['lampi']}),'hala',P['hala'],'pod max',C[:,1].max());o=[]
for q in P['stalpi']:
    p=np.array([q[0],q[2]]);d=np.hypot(C[:,0]-p[0],C[:,2]-p[1]);k=d.argmin()
    if 4.0<d[k]<9:o.append((k,d[k],q))
o.sort();s=[];last=-99
for k,d,q in o:
    if k-last<70 or len(C)-k+(s[0][0] if s else 0)<70 and s:continue
    s.append((k,d,q));last=k
print(len(o),len(s));R=[]
for i,(k,d,q) in enumerate(s):
    v=np.array([C[k,0]-q[0],C[k,2]-q[2]]);v/=np.linalg.norm(v);a=np.array([q[0]+v[0]*.55,6.9,q[2]+v[1]*.55]);t=C[k]-a;R.append([round(float(x),3) for x in a]+[round(float(np.degrees(np.arctan2(t[2],t[0]))),2),round(float(np.degrees(np.arctan2(t[1],np.hypot(t[0],t[2])))),2)])
J['proiectoare']=R;json.dump(J,open(f,'w'));print(R[:3])
