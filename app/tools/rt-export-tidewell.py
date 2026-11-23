"""RT-VIEW-01 RT2: 「조수정」 장면의 진짜 평가 메시(세계 좌표 · 꼭짓점 법선 · 삼각형 · 삼각형마다 재질 번호)와 그 프레임의 빛·카메라를 /tmp로 내보냄(저장소에 안 넣음 — 6.8 MB).
쓰는 법: python3.13 -c "import bpy,sys; bpy.ops.wm.open_mainfile(filepath='<tidewell.blend>'); sys.argv=['x','--','1760']; exec(open('app/tools/rt-export-tidewell.py').read())"
→ /tmp/rt2/f<프레임>.bin + .json (e2e/blend-rt.spec.ts가 있으면 씀 · Growth는 render_tidewell.py 장 II 값 0.68)."""
import os
os.makedirs('/tmp/rt2', exist_ok=True)
import bpy, json, struct, sys, math
F=int(sys.argv[sys.argv.index('--')+1]) if '--' in sys.argv else 1760
s=bpy.context.scene; s.frame_set(F)
mod=bpy.data.objects['Crystal'].modifiers['GeometryNodes']
gid=next(i.identifier for i in mod.node_group.interface.items_tree if getattr(i,'item_type','')=='SOCKET' and i.name=='Growth')
getattr(mod.properties.inputs,gid).value=0.68
bpy.context.view_layer.update()
dg=bpy.context.evaluated_depsgraph_get()
hdr={'frame':F,'meshes':[],'lights':[],'anim':{}}
blob=bytearray()
for o in s.objects:
    if o.type!='MESH' or o.hide_render: continue
    oe=o.evaluated_get(dg); me=oe.to_mesh(); me.calc_loop_triangles()
    mw=oe.matrix_world; nm=mw.to_3x3().inverted().transposed()
    pos=[];nor=[]
    for v in me.vertices:
        p=mw@v.co; pos+= [p.x,p.y,p.z]
        n=(nm@v.normal).normalized(); nor+=[n.x,n.y,n.z]
    idx=[];fm=[]
    for t in me.loop_triangles: idx+=list(t.vertices); fm.append(t.material_index)
    off=len(blob)
    blob+=struct.pack('%df'%len(pos),*pos); blob+=struct.pack('%df'%len(nor),*nor); blob+=struct.pack('%dI'%len(idx),*idx); blob+=struct.pack('%dB'%len(fm),*fm)
    while len(blob)%4: blob+=b'\0'
    hdr['meshes'].append({'object':o.name,'off':off,'nv':len(pos)//3,'nt':len(fm),'materials':[(m.name if m else '') for m in me.materials],'smooth':any(p.use_smooth for p in me.polygons)})
    oe.to_mesh_clear()
for o in s.objects:
    if o.type=='LIGHT':
        L=o.data
        d={'name':o.name,'type':L.type,'color':list(L.color),'energy':L.energy,'radius':getattr(L,'shadow_soft_size',0),'matrix':[x for r in o.matrix_world for x in r]}
        if L.type=='SPOT': d.update(spotSize=L.spot_size,spotBlend=L.spot_blend)
        if L.type=='AREA': d.update(size=[L.size,L.size_y if L.shape in('RECTANGLE','ELLIPSE') else L.size],shape=L.shape)
        hdr['lights'].append(d)
c=s.camera
hdr['camera']={'name':c.name,'matrix':[x for r in c.matrix_world for x in r],'frame':[list(v) for v in c.data.view_frame(scene=s)],'lens':c.data.lens,'clip':[c.data.clip_start,c.data.clip_end]}
w=s.world.node_tree.nodes['Background']
hdr['world']={'color':list(w.inputs['Color'].default_value)[:3],'strength':w.inputs['Strength'].default_value}
mv=bpy.data.materials['TW_MistMat'].node_tree.nodes
hdr['mist']={n.name:{i.name:(list(i.default_value) if hasattr(i.default_value,'__len__') else i.default_value) for i in n.inputs if hasattr(i,'default_value') and not i.is_linked} for n in mv if n.type in('PRINCIPLED_VOLUME','VALUE','MAP_RANGE','MATH')}
hdr['mistObj']={'loc':list(bpy.data.objects['Mist'].matrix_world.translation),'dims':list(bpy.data.objects['Mist'].dimensions)}
open('/tmp/rt2/f%d.bin'%F,'wb').write(blob); open('/tmp/rt2/f%d.json'%F,'w').write(json.dumps(hdr))
print('OK',len(blob),[ (m['object'],m['nv'],m['nt']) for m in hdr['meshes']])
