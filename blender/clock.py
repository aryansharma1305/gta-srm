"""Build the Java Green landmark in metres. Blender -b -P blender/clock.py -- <output dir>"""
import bpy, sys
from math import pi, radians, sin, cos
from pathlib import Path
from mathutils import Vector, Matrix

out = Path(sys.argv[sys.argv.index('--') + 1])
bpy.ops.wm.read_factory_settings(use_empty=True)
def colour(label, rgba):
    m = bpy.data.materials.new(label)
    m.diffuse_color = (*rgba, 1)
    m.use_nodes = True
    shader = m.node_tree.nodes.get('Principled BSDF')
    shader.inputs['Base Color'].default_value = (*rgba, 1)
    shader.inputs['Roughness'].default_value = .63
    return m
white = colour('Ivory plaster', (.95,.87,.70))
marigold = colour('Ochre render', (.92,.49,.038))
shadow = colour('Recess', (.32,.14,.026))
stone = colour('Granite', (.24,.2,.17))
gold = colour('Finial', (.96,.51,.065))
ink = colour('Enamel', (.018,.025,.037))

def finish(mat, angle=0):
    ob = bpy.context.object
    ob.data.materials.append(mat)
    ob.matrix_world = Matrix.Rotation(angle, 4, 'Z') @ ob.matrix_world
    return ob

def block(w,d,h,z,mat,x=0,y=0,a=0):
    bpy.ops.mesh.primitive_cube_add(size=1, location=(x,y,z))
    ob = finish(mat,a)
    ob.scale = (w,d,h)

def column(x,y,z,h,r,mat,a=0,axis=False):
    bpy.ops.mesh.primitive_cylinder_add(vertices=32, radius=r,depth=h,location=(x,y,z),rotation=(pi/2 if axis else 0,0,0))
    finish(mat,a)

for i in range(4):
    block(6.9-i*.44,6.9-i*.44,.2,.1+i*.2,stone if i<2 else white)
block(4.6,4.6,1.35,1.46,marigold)
block(3.54,3.54,6.2,5.36,marigold)
for z,w,h in [(.83,5.1,.12),(1.01,4.8,.11),(2,4.86,.2),(2.19,5.09,.16),
              (8.31,4.7,.25),(8.56,4.98,.24),(8.78,4.38,.18),(12.64,4.4,.2),
              (12.84,4.68,.19),(13.06,5,.22),(13.33,4.18,.35)]:
    block(w,w,h,z,white)
for z in range(7):
    block(3.64,3.64,.103,2.72+z*.825,white)
block(4.13,4.13,3.76,10.68,marigold)
for i in range(4):
    a=i*pi/2
    block(1.5,.2,4.5,5.25,white,0,-1.82,a)
    block(1.28,.2,4.27,5.25,shadow,0,-1.86,a)
    block(1.1,.1,4.08,5.25,marigold,0,-1.97,a)
    for x in [-1.68,1.68]:
        column(x,-2,5.23,5.62,.202,white,a)
        for z,r,h in [(2.43,.32,.32),(2.68,.265,.17),(2.82,.235,.11),(7.86,.27,.16),(8.06,.33,.22)]:
            column(x,-2,z,h,r,white,a)
        block(.24,.2,3.75,10.69,white,x*1.12,-2.09,a)
    for y,r,mat in [(-2.1,1.682,white),(-2.168,1.534,ink),(-2.21,1.484,white)]:
        column(0,y,10.71,.11,r,mat,a,True)
    column(0,-2.34,10.71,.13,.117,ink,a,True)
    for j,label in enumerate(['XII','I','II','III','IV','V','VI','VII','VIII','IX','X','XI']):
        b=j*pi/6
        bpy.ops.object.text_add(location=(1.225*sin(b),-2.274,10.71+1.225*cos(b)), rotation=(pi/2,0,0))
        txt=finish(ink,a)
        txt.data.body=label
        txt.data.size=.327
        txt.data.align_x=txt.data.align_y='CENTER'
        txt.data.resolution_u=3
        txt.data.extrude=.009
    for j in range(60):
        b=j*pi/30
        ob=Vector((1.403*sin(b),-2.28,10.71+1.403*cos(b)))
        block(.032,.018,.061,ob.z,ink,ob.x,ob.y,a)

# Ribbed, two-tone masonry dome.
for i in range(16):
    verts, faces = [], []
    for j in range(13):
        t = j*pi/24
        for k in range(5):
            a = (i + k/4)*pi/8
            r = (1.95 + .085*sin(k*pi/4))*cos(t)
            verts.append((r*cos(a),r*sin(a),13.49+2.29*sin(t)))
            if j and k:
                n=len(verts)-1
                faces.append([n-6,n-5,n,n-1])
    mesh=bpy.data.meshes.new('Dome')
    mesh.from_pydata(verts,[],faces)
    mesh.materials.append(white if i%2 else marigold)
    bpy.context.collection.objects.link(bpy.data.objects.new('Dome',mesh))
for z,r,h in [(15.76,.29,.22),(15.99,.18,.26),(16.31,.048,.6)]:
    column(0,0,z,h,r,gold)
bpy.ops.object.select_all(action='SELECT')
bpy.ops.object.convert(target='MESH')
bpy.context.view_layer.objects.active=bpy.context.selected_objects[0]
bpy.ops.object.join()
bpy.ops.object.transform_apply(location=False,rotation=True,scale=True)
bpy.context.scene.cursor.location=(0,0,0)
bpy.ops.object.origin_set(type='ORIGIN_CURSOR')
bpy.context.object.name='SRM Clock Tower'
bpy.ops.wm.save_as_mainfile(filepath=str(out/'clock.blend'))
bpy.ops.export_scene.gltf(filepath=str(out/'clock.glb'),export_texcoords=False,export_animations=False,export_yup=True)
