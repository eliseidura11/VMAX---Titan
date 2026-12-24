# kartul (fiecare piesa cu pivotul ei) si pilotul, din modelele Blender ale lui Elis -> GLB pentru Unreal
import bpy,bmesh,numpy as np,cv2,os
from mathutils import Vector,Matrix
OUT='/home/claude/ue/VMAXTitan/Surse/Modele/';TX='/home/claude/in/v/Textures/'
os.makedirs('/tmp/kt',exist_ok=True)
n=cv2.imread(TX+'T_RSX2_NormalDX.png');n[:,:,1]=255-n[:,:,1];cv2.imwrite('/tmp/kt/T_RSX2_Normal.png',n)
def exp(objs,f,skins=False):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs:o.hide_set(False);o.select_set(True)
    bpy.context.view_layer.objects.active=objs[0]
    bpy.ops.export_scene.gltf(filepath=OUT+f,export_format='GLB',use_selection=True,export_apply=not skins,export_skins=skins,export_animations=False,export_yup=True,export_image_format='AUTO',export_all_influences=False,export_def_bones=False);print(f,os.path.getsize(OUT+f)//1024,'KB')
# ---- kartul
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.fbx(filepath='/home/claude/in/v/SK_Sodi_RSX2.fbx')
arm=[o for o in bpy.data.objects if o.type=='ARMATURE'][0];k=[o for o in bpy.data.objects if o.type=='MESH'][0]
heads={b.name:arm.matrix_world@b.head_local for b in arm.data.bones}
m=bpy.data.materials.new('M_Kart_RSX2');m.use_nodes=True;nt=m.node_tree;bs=nt.nodes['Principled BSDF']
def tx(f,nc):
    t=nt.nodes.new('ShaderNodeTexImage');t.image=bpy.data.images.load(f);t.image.colorspace_settings.name='Non-Color' if nc else 'sRGB';return t
nt.links.new(tx(TX+'T_RSX2_BaseColor.png',0).outputs[0],bs.inputs['Base Color']);sp=nt.nodes.new('ShaderNodeSeparateColor');nt.links.new(tx(TX+'T_RSX2_ORM.png',1).outputs[0],sp.inputs[0]);nt.links.new(sp.outputs[1],bs.inputs['Roughness']);nt.links.new(sp.outputs[2],bs.inputs['Metallic'])
nm=nt.nodes.new('ShaderNodeNormalMap');nt.links.new(tx('/tmp/kt/T_RSX2_Normal.png',1).outputs[0],nm.inputs['Color']);nt.links.new(nm.outputs[0],bs.inputs['Normal']);nt.links.new(tx(TX+'T_RSX2_Emissive.png',0).outputs[0],bs.inputs['Emission Color']);bs.inputs['Emission Strength'].default_value=60
W=k.matrix_world.copy();parts=[]
for g in ['Root','Wheel_FL','Wheel_FR','Wheel_RL','Wheel_RR','Steering']:
    o=k.copy();o.data=k.data.copy();o.parent=None;o.modifiers.clear();bpy.context.scene.collection.objects.link(o);gi=k.vertex_groups[g].index
    bm=bmesh.new();bm.from_mesh(o.data);l=bm.verts.layers.deform.active;bmesh.ops.delete(bm,geom=[v for v in bm.verts if v[l].get(gi,0)<.5],context='VERTS');p=heads[g] if g!='Root' else Vector();bmesh.ops.transform(bm,matrix=Matrix.Translation(-p)@W,verts=bm.verts);bm.to_mesh(o.data);bm.free();o.vertex_groups.clear();o.matrix_world=Matrix.Identity(4)
    nmn={'Root':'Kart_Caroserie','Wheel_FL':'Kart_Roata_FS','Wheel_FR':'Kart_Roata_FD','Wheel_RL':'Kart_Roata_SS','Wheel_RR':'Kart_Roata_SD','Steering':'Kart_Volan'}[g];o.name=nmn;o.data.name=nmn;o.data.materials.clear();o.data.materials.append(m);parts.append(o);print(nmn,len(o.data.polygons),[round(x,4) for x in p])
bpy.data.objects.remove(k);exp(parts,'VMAX_Kart.glb')
# ---- pilotul
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath='/home/claude/in/p/Pilot_VMAX.glb')
arm=[o for o in bpy.data.objects if o.type=='ARMATURE'][0];O={o.name.split('.')[0]:o for o in bpy.data.objects if o.type=='MESH'}
H=arm.matrix_world@arm.data.bones['Helmet'].head_local;print('os casca',[round(x,4) for x in H])
E0={s:arm.matrix_world@arm.data.bones['Forearm.'+s].head_local for s in 'LR'}
for mt in bpy.data.materials: mt.name='M_Pilot_'+mt.name
def static(src,name,p):
    o=src.copy();o.data=src.data.copy();bpy.context.scene.collection.objects.link(o);M=src.matrix_world.copy();o.parent=None;o.modifiers.clear();o.vertex_groups.clear();o.data.transform(Matrix.Translation(-p)@M);o.matrix_world=Matrix.Identity(4);o.name=name;o.data.name=name;return o
st=[static(O['Body'],'Pilot_Trunchi',Vector()),static(O['Legs'],'Pilot_Picioare',Vector()),static(O['Helmet'],'Pilot_Casca',H)]
exp(st,'VMAX_Pilot_Static.glb')
a=O['Arms']
for s in 'LR':                                                # tranzitie treptata la cot, ca in jocul web
    A=arm.data.bones['Arm.'+s];F=arm.data.bones['Forearm.'+s];E=arm.matrix_world@F.head_local;n=((E-arm.matrix_world@A.head_local).normalized()+(arm.matrix_world@F.tail_local-E).normalized()).normalized();ga,gf=a.vertex_groups['Arm.'+s],a.vertex_groups['Forearm.'+s]
    for v in a.data.vertices:
        d=a.matrix_world@v.co-E
        if d.length>.13:continue
        w=sum(g.weight for g in v.groups if g.group in(ga.index,gf.index))
        if w<.78:continue
        t=min(1,max(0,d.dot(n)/.105+.5));f=t*t*(3-2*t);ga.add([v.index],1-f,'REPLACE');gf.add([v.index],f,'REPLACE')
        for g in list(v.groups):
            if g.group not in(ga.index,gf.index): a.vertex_groups[g.group].remove([v.index])
for b in arm.data.bones: b.name=b.name.replace('.','_')
arm.name='Pilot_Schelet';a.name='Pilot_Brate';a.data.name='Pilot_Brate'
for n in('Body','Legs','Helmet'): bpy.data.objects.remove(O[n])
exp([arm,a],'VMAX_Pilot_Brate.glb',True)
