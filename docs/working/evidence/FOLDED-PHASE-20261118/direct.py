"""Render Folded Phase from an authored native Blender scene, without Renat Table."""
import bpy, numpy as np, pathlib, wave
import sys
p = pathlib.Path(sys.argv[sys.argv.index('--') + 1])
obj=bpy.data.objects['Fold']; mod=obj.modifiers['Fold']
sock=next(s for s in mod.node_group.interface.items_tree if s.name=='Phase')
table=[]
for i in range(256):
 mod[sock.identifier]=i/256;obj.update_tag();bpy.context.view_layer.update()
 table.append(obj.evaluated_get(bpy.context.evaluated_depsgraph_get()).data.vertices[0].co.x)
table=np.array(table)
samples=np.arange(8*48000)
voice=table[(samples*(1+(samples//24000)%3))%256]*(.17+.83*(1-(samples%12000)/12000)**3)*.3
with wave.open(str(p/'direct.wav'),'wb') as out:
 out.setparams((2,2,48000,0,'NONE','none'));out.writeframes(np.repeat(np.rint(voice*32767).astype('<i2'),2).tobytes())
y,x=np.indices((36,64))
with open(p/'direct.rgba','wb') as out:
 for i in range(192):
  v=table[(x*3+y*(1+(i//12)%3)+i*2)%256]
  positive=np.array([108,182,255]); negative=np.array([255,178,92]); bg=np.array([8,9,12])
  rgb=bg+(np.where(v[:,:,None]>=0,positive,negative)-bg)*np.abs(v[:,:,None])
  frame=np.full((36,64,4),255,np.uint8);frame[:,:,:3]=np.rint(rgb)
  out.write(frame.tobytes())
