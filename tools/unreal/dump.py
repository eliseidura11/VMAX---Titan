import asyncio,glob,json,base64,os
from playwright.async_api import async_playwright
OUT='/home/claude/ue/dump'; os.makedirs(OUT,exist_ok=True)
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path=glob.glob('/opt/pw-browsers/chromium-*/chrome-linux*/chrome')[0],args=['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'])
    pg=await b.new_page(viewport={'width':640,'height':360}); pg.on('pageerror',lambda e:print('ERR',e))
    await pg.goto('http://127.0.0.1:8400/index.html?gfx=0',wait_until='commit'); await pg.wait_for_function('window.__vmaxStarted',timeout=90000); await pg.wait_for_timeout(3000); await pg.evaluate('window.requestAnimationFrame=()=>0')
    n=await pg.evaluate("""()=>{const G=__vmax;let sc=null;const r=G.renderer.render;G.renderer.render=(s,c)=>{sc=sc||s};G.draw();G.renderer.render=r;sc.updateMatrixWorld(true);window.L=[];window.M=new Map();
     const walk=(o,path)=>{if(o.isMesh&&!o.isSkinnedMesh&&o.geometry&&o.geometry.attributes.position){const m=[].concat(o.material)[0];if(!M.has(m))M.set(m,M.size);L.push([path,o,m])}o.children.forEach((c,i)=>walk(c,path+'/'+i))};walk(sc,'');return L.length}""")
    meta=[]
    for i in range(n):
        r=await pg.evaluate("""i=>{const [path,o,m]=L[i],g=o.geometry,f=a=>{const u=new Uint8Array(a.buffer,a.byteOffset,a.byteLength);let s='';for(let k=0;k<u.length;k+=32768)s+=String.fromCharCode.apply(null,u.subarray(k,k+32768));return btoa(s)};
          const at=n=>{const a=g.attributes[n];if(!a)return null;const c=new Float32Array(a.count*a.itemSize);for(let k=0;k<a.count;k++)for(let j=0;j<a.itemSize;j++)c[k*a.itemSize+j]=[a.getX,a.getY,a.getZ,a.getW][j].call(a,k);return f(c)};
          let inst=null;if(o.isInstancedMesh)inst=f(new Float32Array(o.instanceMatrix.array.slice(0,o.count*16)));
          let c=m.color?[m.color.r,m.color.g,m.color.b]:[1,1,1];
          return {path,mat:M.get(m),type:m.type,name:m.name,color:c,rough:m.roughness,metal:m.metalness,opacity:m.opacity,transp:m.transparent,key:m.userData?.pkey||'',map:!!m.map,vis:o.visible,p:at('position'),n:at('normal'),uv:at('uv'),col:at('color'),idx:g.index?f(new Uint32Array(g.index.array)):null,world:Array.from(o.matrixWorld.elements),inst}}""",i)
        meta.append(r)
    json.dump(meta,open(OUT+'/scene.json','w'))
    maps=await pg.evaluate("""()=>{const o={};for(const [m,i] of M)if(m.map&&m.map.image){const im=m.map.image,c=document.createElement('canvas');c.width=im.width;c.height=im.height;const x=c.getContext('2d');if(im.data){const d=x.createImageData(im.width,im.height);d.data.set(im.data);x.putImageData(d,0,0)}else x.drawImage(im,0,0);o[i]=[c.toDataURL('image/png'),m.map.flipY,m.map.repeat.x,m.map.repeat.y]}return o}""")
    for k,(u,f,rx,ry) in maps.items(): open(f'{OUT}/map{k}.png','wb').write(base64.b64decode(u.split(',')[1]))
    json.dump({k:v[1:] for k,v in maps.items()},open(OUT+'/maps.json','w'))
    ex=await pg.evaluate("""()=>{const S=__vmax.S;return {S:S.map(s=>({x:s.x,y:s.y,z:s.z,tx:s.tx,tz:s.tz,rx:s.rx,rz:s.rz,slope:s.slope,curv:s.curv,s:s.s})),keys:Object.keys(S[0]),cols:window.__hallCols}}""")
    json.dump(ex,open(OUT+'/track.json','w')); print(n,len(maps),len(ex['S']),ex['keys'])
    await b.close()
asyncio.run(main())
