import json,struct,sys
p=sys.argv[1]; g=open(p,'rb').read(); n=struct.unpack('<I',g[12:16])[0]; j=json.loads(g[20:20+n]); rest=g[20+n:]
for nd in j['nodes']:
    if 'mesh' in nd: j['meshes'][nd['mesh']]['name']=nd['name']
for i,im in enumerate(j.get('images',[])): im.setdefault('name','VT_Tex_%02d'%i)
js=json.dumps(j,separators=(',',':')).encode(); js+=b' '*(-len(js)%4)
open(p,'wb').write(struct.pack('<III',0x46546C67,2,20+len(js)+len(rest))+struct.pack('<II',len(js),0x4E4F534A)+js+rest)
print('ok',len(j['meshes']),len(set(m['name'] for m in j['meshes'])))
