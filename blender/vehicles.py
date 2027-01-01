"""Models the game's vehicles. Original, unbranded shapes.
Run: Blender -b --factory-startup -P blender/vehicles.py -- public/vehicles <preview folder>
Vehicles point towards +x with wheels on z = 0. Material names tell the game how to draw each part."""
import bpy, math, sys
from mathutils import Matrix, Vector

OUT, PREVIEW = sys.argv[sys.argv.index('--') + 1:][:2]
COLORS = {  # name: (colour, roughness, metal)
    'paint': ('#c9ced2', .3, 0), 'glass': ('#11181e', .06, .5), 'head': ('#fff4dc', .15, 0), 'tail': ('#b81410', .25, 0),
    'trim': ('#17181a', .6, 0), 'rubber': ('#131314', .9, 0), 'metal': ('#d5d8da', .15, 1), 'dark metal': ('#54585c', .4, 1),
    'cream': ('#f3e7cd', .3, 0), 'leather': ('#4a2a1d', .55, 0), 'canvas': ('#1d1d20', .9, 0), 'yellow': ('#f2b90f', .4, 0),
    'plate white': ('#efefe8', .5, 0), 'plate yellow': ('#f0c419', .5, 0), 'ink': ('#0d0d0d', .7, 0), 'blue': ('#2a4a94', .4, 0),
    'orange': ('#ff8a1c', .3, 0), 'floor': ('#3a3b3e', .9, 0), 'green': ('#1f7a43', .5, 0),
}


def material(name):
    if name in bpy.data.materials: return bpy.data.materials[name]
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    color, rough, metal = COLORS[name]
    rgb = [int(color[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    s = m.node_tree.nodes['Principled BSDF'].inputs
    s['Base Color'].default_value = [*[c / 12.92 if c < .04045 else ((c + .055) / 1.055) ** 2.4 for c in rgb], 1]
    s['Roughness'].default_value, s['Metallic'].default_value = rough, metal
    return m


def mesh(points, faces, mats, face_mats=None, smooth=True):
    data = bpy.data.meshes.new('part')
    data.from_pydata(points, [], faces)
    for m in ([mats] if isinstance(mats, str) else mats): data.materials.append(material(m))
    if face_mats:
        for poly, i in zip(data.polygons, face_mats): poly.material_index = i
    for poly in data.polygons: poly.use_smooth = smooth
    o = bpy.data.objects.new('part', data)
    bpy.context.collection.objects.link(o)
    return o


def apply(o, kind, **settings):
    mod = o.modifiers.new(kind, kind)
    for k, v in settings.items(): setattr(mod, k, v)
    bpy.context.view_layer.objects.active = o
    bpy.ops.object.modifier_apply(modifier=mod.name)
    return o


def fix(o):
    bpy.context.view_layer.objects.active = o
    bpy.ops.object.select_all(action='DESELECT')
    o.select_set(True)
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.mesh.normals_make_consistent(inside=False)
    bpy.ops.object.mode_set(mode='OBJECT')
    return o


def loft(rings, mat, detail=2, crease=None):
    """rings: half cross-sections [(x, y, z)...] from the centre line round to the centre line, mirrored in y."""
    n, points, faces = len(rings[0]), [], []
    full = 2 * n - 2
    for r in rings: points += [*r, *[(x, -y, z) for x, y, z in reversed(r[1:-1])]]
    for i in range(len(rings) - 1):
        for j in range(full):
            a, b = i * full + j, i * full + (j + 1) % full
            faces.append((a, b, b + full, a + full))
    for base in (0, (len(rings) - 1) * full):  # end caps, left edge to right edge
        at = lambda j: base + j % full
        faces.append((at(0), at(1), at(-1)))
        for j in range(1, n - 2): faces.append((at(j), at(j + 1), at(-j - 1), at(-j)))
        faces.append((at(n - 2), at(n - 1), at(n)))
    o = fix(mesh(points, faces, mat))
    if detail: apply(o, 'SUBSURF', levels=detail)
    return o


def prism(outline, y1, y2, mat, bevel=0.0, segments=3):
    """Side-view outline [(x, z)...] pushed from y1 to y2."""
    n = len(outline)
    o = fix(mesh([(x, y, z) for y in (y1, y2) for x, z in outline],
                 [tuple(range(n)), tuple(range(2 * n - 1, n - 1, -1)), *[(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)]], mat, smooth=bevel > 0))
    if bevel: apply(o, 'BEVEL', width=bevel, segments=segments, limit_method='ANGLE', angle_limit=.5)
    if bevel: apply(o, 'WEIGHTED_NORMAL')
    return o


def box(size, at, mat, bevel=.01, turn=(0, 0, 0)):
    x, y, z = [s / 2 for s in size]
    o = prism([(-x, -z), (x, -z), (x, z), (-x, z)], -y, y, mat, bevel, 2)
    o.data.transform(Matrix.Translation(at) @ Matrix.Rotation(turn[2], 4, 'Z') @ Matrix.Rotation(turn[1], 4, 'Y') @ Matrix.Rotation(turn[0], 4, 'X'))
    return o


def oval(size, at, mat, turn=0, seg=20):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=seg, ring_count=seg // 2)
    o = bpy.context.object
    o.data.materials.append(material(mat))
    for p in o.data.polygons: p.use_smooth = True
    o.data.transform(Matrix.Translation(at) @ Matrix.Rotation(turn, 4, 'Y') @ Matrix.Diagonal((*size, 1)))
    return o


def tube(points, r, mat, seg=8, smooth=True):
    c = bpy.data.curves.new('tube', 'CURVE')
    c.dimensions, c.bevel_depth, c.bevel_resolution, c.use_fill_caps, c.resolution_u = '3D', r, seg // 4, True, 5
    s = c.splines.new('NURBS' if smooth and len(points) > 2 else 'POLY')
    s.points.add(len(points) - 1)
    for p, co in zip(s.points, points): p.co = (*co, 1)
    if smooth: s.use_endpoint_u, s.order_u = True, 3
    o = bpy.data.objects.new('tube', c)
    bpy.context.collection.objects.link(o)
    o.data.materials.append(material(mat))
    bpy.ops.object.select_all(action='DESELECT')
    o.select_set(True)
    bpy.context.view_layer.objects.active = o
    bpy.ops.object.convert(target='MESH')
    return bpy.context.object


def lathe(profile, at, mat, seg=32):
    """profile [(radius, y)...] spun round the y axis."""
    n, points, faces = len(profile), [], []
    for i in range(seg):
        a = i / seg * math.tau
        points += [(math.cos(a) * r, y, math.sin(a) * r) for r, y in profile]
    for i in range(seg):
        for j in range(n - 1):
            k = (i + 1) % seg
            faces.append((i * n + j, i * n + j + 1, k * n + j + 1, k * n + j))
    o = fix(mesh(points, faces, mat))
    apply(o, 'EDGE_SPLIT', split_angle=.7)
    o.data.transform(Matrix.Translation(at))
    return o


def wheel(r, w, at, rim='metal', spokes=5, hub=.62, seg=32):
    h, k = w / 2, r * hub
    parts = [lathe([(k, -h * .8), (k + (r - k) * .5, -h), (r - .018, -h * .82), (r, -h * .5), (r, h * .5), (r - .018, h * .82), (k + (r - k) * .5, h), (k, h * .8)], at, 'rubber', seg),
             lathe([(k + .004, -h * .82), (k - .012, -h * .86), (k - .03, -h * .5), (k - .03, h * .5), (k - .012, h * .86), (k + .004, h * .82)], at, rim, seg),
             lathe([(0, -h * .75), (k * .22, -h * .75), (k * .26, -h * .5), (k * .26, h * .5), (k * .22, h * .75), (0, h * .75)], at, rim, 16),
             lathe([(0, -h * .2), (k * .8, -h * .2), (k * .8, h * .2), (0, h * .2)], at, 'dark metal', 20)]
    for i in range(spokes):
        a = i / spokes * math.tau
        s = box((k * .95, h * 1.3, k * .24 if spokes < 8 else .012), (0, 0, 0), rim, .008 if spokes < 8 else 0)
        s.data.transform(Matrix.Translation(at) @ Matrix.Rotation(a, 4, 'Y') @ Matrix.Translation((k * .52, 0, 0)))
        parts.append(s)
    return parts


def cut(o, cutter):
    apply(o, 'BOOLEAN', object=cutter, operation='DIFFERENCE', solver='EXACT', material_mode='TRANSFER')
    bpy.data.objects.remove(cutter)
    return o


def groove(o, outline, y, depth=.02, width=.007):
    """Panel gap: a thin ring cut into both sides of the body."""
    c = Vector((sum(p[0] for p in outline) / len(outline), sum(p[1] for p in outline) / len(outline)))
    inner = [tuple(Vector(p) + (c - Vector(p)).normalized() * width * 1.4) for p in outline]
    n = len(outline)
    for side in (1, -1):
        y1, y2 = side * (y - depth), side * (y + .3)
        pts = [(x, yy, z) for yy in (y1, y2) for ring in (outline, inner) for x, z in ring]
        faces = []
        for i in range(n):
            k = (i + 1) % n
            faces += [(i, k, n + k, n + i), (2 * n + i, 2 * n + k, 3 * n + k, 3 * n + i), (i, k, 2 * n + k, 2 * n + i), (n + i, n + k, 3 * n + k, 3 * n + i)]
        cut(o, fix(mesh(pts, faces, 'trim')))


def plate(at, turn, color='plate white', text='TN 19 GTA 750', size=(.44, .1)):
    """Number plate facing +x before turning. The number is made up."""
    parts = [box((.012, *size), (0, 0, 0), color, .003)]
    bpy.ops.object.text_add()
    t = bpy.context.object
    t.data.body, t.data.size, t.data.align_x, t.data.align_y, t.data.resolution_u = text, size[1] * .72, 'CENTER', 'CENTER', 1
    t.data.materials.append(material('ink'))
    bpy.ops.object.convert(target='MESH')
    t = bpy.context.object
    t.data.transform(Matrix.Translation((.0075, 0, 0)) @ Matrix.Rotation(math.pi / 2, 4, 'Z') @ Matrix.Rotation(math.pi / 2, 4, 'X') @ Matrix.Diagonal((size[0] * .92 / max(t.dimensions.x, .01),) * 2 + (1, 1)))
    parts.append(t)
    for p in parts: p.data.transform(Matrix.Translation(at) @ Matrix.Rotation(turn, 4, 'Z'))
    return parts


both = lambda make: [make(1), make(-1)]
flat = lambda items: [p for i in items for p in (flat(i) if isinstance(i, list) else [i])]


def car():
    # x, floor, half widths: floor / middle / shoulder at height / top edge at height, crown
    stations = [(-1.90, .34, .52, .66, .66, .78, .52, .87, .01), (-1.84, .26, .64, .78, .765, .84, .60, .935, .01), (-1.55, .20, .72, .835, .80, .90, .70, .955, .01),
                (-1.22, .19, .73, .845, .81, .90, .73, .95, .01), (-.4, .19, .73, .84, .81, .885, .74, .94, .01), (.45, .19, .73, .84, .81, .875, .74, .935, .02),
                (.95, .19, .73, .845, .81, .86, .70, .935, .03), (1.3, .19, .72, .84, .80, .80, .64, .875, .035), (1.62, .20, .68, .79, .755, .71, .58, .79, .03),
                (1.84, .23, .58, .69, .655, .60, .50, .68, .02), (1.93, .32, .44, .53, .52, .54, .40, .60, .01)]
    body = loft([[(x, 0, zb), (x, wb, zb), (x, wm, .47), (x, ws, zs), (x, wt, zt), (x, 0, zt + c)] for x, zb, wb, wm, ws, zs, wt, zt, c in stations], 'paint')
    for x in (-1.2, 1.24):
        for side in (1, -1): cut(body, lathe([(0, 0), (.355, 0), (.355, .5), (0, .5)], (x, .6 if side > 0 else -1.1, .3), 'trim', 40))
    groove(body, [(.74, .93), (.66, .6), (.6, .27), (-.30, .27), (-.33, .93)], .82)
    groove(body, [(-.35, .93), (-.32, .27), (-.74, .27), (-.92, .62), (-1.14, .72), (-1.18, .93)], .82)
    # Greenhouse: belt ring, window-top ring, roof ring. Glass sits between the pillars.
    belt = [(1.02, 0), (.86, .60), (.70, .715), (-.29, .745), (-.37, .745), (-1.12, .72), (-1.42, .675), (-1.62, .56), (-1.72, 0)]
    top = [(.26, 0), (.15, .50), (.03, .575), (-.31, .60), (-.38, .60), (-1.04, .575), (-1.24, .55), (-1.41, .47), (-1.50, 0)]
    kinds = ['glass', 'paint', 'glass', 'trim', 'glass', 'paint', 'paint', 'glass']
    rows = [[(x, y, .915) for x, y in belt], [(x, y, 1.385 - (.02 if i in (0, 8) else 0)) for i, (x, y) in enumerate(top)],
            [(x * .97 - .02, y * .93, 1.435) for x, y in top], [(x * .8 - .1, y * .6, 1.475) for x, y in top], [(x * .8 - .1, 0, 1.485) for x, y in top]]
    pts, faces, mats, n = [], [], [], len(belt)
    for side in (1, -1):
        base = len(pts)
        pts += [(x, y * side, z) for row in rows for x, y, z in row]
        for r in range(4):
            for i in range(n - 1):
                faces.append(tuple(base + v for v in (r * n + i, r * n + i + 1, (r + 1) * n + i + 1, (r + 1) * n + i)))
                mats.append(['paint', 'glass', 'trim'].index(kinds[i]) if r == 0 else 0)
    cabin = mesh(pts, faces, ['paint', 'glass', 'trim'], mats)
    apply(cabin, 'WELD', merge_threshold=.001)
    fix(cabin)
    crease = cabin.data.attributes.new('crease_edge', 'FLOAT', 'EDGE')
    owner = {}
    for p in cabin.data.polygons:
        for k in p.edge_keys: owner.setdefault(k, []).append(p.material_index)
    for i, e in enumerate(cabin.data.edges):
        if len(set(owner[tuple(sorted(e.vertices))])) > 1: crease.data[i].value = .85
    apply(cabin, 'SUBSURF', levels=2)
    parts = [body, cabin, *flat([wheel(.3, .185, (x, y, .3)) for x in (-1.2, 1.24) for y in (.735, -.735)])]
    parts += both(lambda s: oval((.21, .125, .085), (1.63, s * .60, .69), 'head', .28))
    parts += both(lambda s: oval((.07, .085, .155), (-1.80, s * .66, .80), 'tail', .12))
    parts += both(lambda s: oval((.075, .1, .065), (.67, s * .93, .98), 'paint'))
    parts += both(lambda s: box((.012, .15, .085), (.60, s * .94, .98), 'glass', .004))
    parts += both(lambda s: tube([(.7, s * .72, .93), (.68, s * .86, .96)], .018, 'trim', smooth=False))
    parts += both(lambda s: box((.15, .02, .025), (-.18, s * .835, .80), 'metal', .008)) + both(lambda s: box((.15, .02, .025), (-1.0, s * .84, .815), 'metal', .008))
    parts += [box((.05, .78, .075), (1.90, 0, .575), 'trim', .02), box((.012, .7, .012), (1.93, 0, .60), 'metal', .003), box((.06, .92, .12), (1.875, 0, .33), 'trim', .03),
              box((.05, 1.0, .1), (-1.875, 0, .36), 'trim', .03), box((.02, .5, .02), (-1.71, 0, 1.0), 'trim', .006)]
    parts += both(lambda s: oval((.03, .05, .05), (1.86, s * .53, .36), 'metal')) + both(lambda s: box((1.75, .03, .09), (.02, s * .80, .24), 'trim', .012))
    parts += [tube([(.98, .5, .955), (.72, .1, 1.075)], .008, 'trim', 4, False), tube([(1.03, -.05, .955), (.72, -.45, 1.07)], .008, 'trim', 4, False), tube([(-1.2, 0, 1.47), (-1.33, 0, 1.62)], .006, 'trim', 4, False)]
    parts += plate((1.935, 0, .44), 0) + plate((-1.885, 0, .66), math.pi)
    return parts


def auto():
    # Front cowl narrows towards the single front wheel.
    rows = [(.50, .60, .36, 1.0), (.75, .56, .36, 1.0), (.98, .44, .38, .97), (1.14, .29, .42, .88), (1.2, .16, .50, .74)]
    cowl = loft([[(x, 0, zb), (x, w * .8, zb), (x, w, zb + .16), (x, w * .97, zt - .14), (x, w * .8, zt), (x, 0, zt + .015)] for x, w, zb, zt in rows], 'paint')
    cut(cowl, lathe([(0, -.13), (.3, -.13), (.3, .13), (0, .13)], (.95, 0, .24), 'trim', 32))
    tub = loft([[(x, 0, zb), (x, w * .92, zb), (x, w, zb + .1), (x, w, zt - .06), (x, w * .97, zt), (x, 0, zt)] for x, w, zb, zt in
                [(-1.32, .55, .46, .86), (-1.28, .63, .38, .95), (-.95, .66, .34, .97), (-.45, .66, .32, .97), (-.38, .66, .32, .95)]], 'paint')
    for s in (1, -1): cut(tub, lathe([(0, 0), (.29, 0), (.29, .3), (0, .3)], (-.8, .46 if s > 0 else -.76, .24), 'trim', 32))
    parts = [cowl, tub, box((1.15, 1.2, .06), (.1, 0, .35), 'floor'), box((.9, .04, .16), (.05, .62, .36), 'paint', .015), box((.9, .04, .16), (.05, -.62, .36), 'paint', .015)]
    # Canvas hood with a rounded roof, stretched over hoops.
    parts.append(loft([[(x, 0, zt - .03), (x, w - .04, zt - .1), (x, w, zt - .1), (x, w * .985, zt - .03), (x, w * .7, zt + .035), (x, 0, zt + .05)] for x, w, zt in
                       [(-1.33, .60, 1.66), (-1.25, .645, 1.73), (-.6, .655, 1.76), (.1, .65, 1.75), (.6, .62, 1.71), (.68, .60, 1.67)]], 'canvas'))
    parts += [prism([(-1.33, .92), (-1.28, .92), (-1.24, 1.68), (-1.30, 1.66)], -.60, .60, 'canvas', .015), box((.02, .5, .24), (-1.325, 0, 1.36), 'glass', .01, (0, .06, 0))]
    parts += both(lambda s: prism([(-1.30, .93), (-.72, .93), (-.80, 1.68), (-1.27, 1.66)], s * .625, s * .64, 'canvas', .005))
    parts += both(lambda s: tube([(.80, s * .53, .97), (.70, s * .56, 1.35), (.62, s * .58, 1.68)], .022, 'paint'))
    parts += both(lambda s: tube([(-.36, s * .62, .94), (-.36, s * .62, 1.68)], .02, 'dark metal', smooth=False)) + both(lambda s: tube([(-.36, s * .62, 1.28), (-.72, s * .62, 1.24)], .014, 'dark metal', smooth=False))
    parts += [box((.02, 1.06, .62), (.725, 0, 1.33), 'glass', .01, (0, -.17, 0)), tube([(.80, -.53, 1.0), (.80, .53, 1.0)], .02, 'trim', smooth=False), tube([(.63, -.57, 1.66), (.63, .57, 1.66)], .025, 'paint', smooth=False),
              tube([(.79, .1, 1.04), (.71, -.22, 1.38)], .007, 'trim', 4, False)]
    parts += [box((.42, 1.12, .16), (-.82, 0, .86), 'leather', .05), box((.13, 1.12, .5), (-1.14, 0, 1.14), 'leather', .05, (0, -.12, 0)), box((.34, .5, .14), (.02, 0, .76), 'leather', .05), box((.3, .42, .32), (.02, 0, .52), 'trim', .02),
              box((.07, .5, .3), (-.2, 0, 1.0), 'leather', .03)]
    parts += [tube([(.72, 0, .9), (.55, 0, 1.12)], .025, 'trim', smooth=False), tube([(.46, .30, 1.10), (.55, .12, 1.13), (.55, -.12, 1.13), (.46, -.30, 1.10)], .015, 'dark metal')]
    parts += [lathe([(0, -.02), (.075, -.02), (.105, .03), (.105, .05), (0, .062)], (0, 0, 0), 'metal', 24), lathe([(0, 0), (.09, 0), (.085, .015), (0, .025)], (0, .05, 0), 'head', 24)]
    for p in parts[-2:]: p.data.transform(Matrix.Translation((1.16, 0, .80)) @ Matrix.Rotation(-math.pi / 2, 4, 'Z'))
    parts += both(lambda s: oval((.03, .035, .035), (1.02, s * .43, .82), 'orange')) + both(lambda s: box((.03, .1, .12), (-1.325, s * .47, .74), 'tail', .01)) + both(lambda s: box((.03, .06, .06), (-1.325, s * .47, .62), 'orange', .01))
    parts += both(lambda s: tube([(.72, s * .56, 1.2), (.80, s * .70, 1.28)], .008, 'trim', 4, False)) + both(lambda s: oval((.02, .06, .08), (.80, s * .73, 1.3), 'trim'))
    parts += [tube([(1.2, .30, .42), (1.27, 0, .42), (1.2, -.30, .42)], .02, 'metal'), tube([(-1.30, -.55, .36), (-1.38, 0, .36), (-1.30, .55, .36)], .025, 'dark metal'), box((.16, 1.0, .1), (-1.1, 0, .30), 'trim', .02)]
    parts += flat([wheel(.225, .1, (.95, 0, .225), 'dark metal', 0), wheel(.225, .11, (-.8, .53, .225), 'dark metal', 0), wheel(.225, .11, (-.8, -.53, .225), 'dark metal', 0)])
    parts += [tube([(.95, .075, .225), (1.0, .075, .5)], .02, 'dark metal', smooth=False), tube([(.95, -.075, .225), (1.0, -.075, .5)], .02, 'dark metal', smooth=False)]
    parts += plate((-1.335, 0, .60), math.pi, 'plate yellow', 'TN 19 A 0750', (.34, .09)) + [box((.01, .62, .05), (-1.33, 0, .82), 'green', .003)]
    return parts


def bus():
    rings = [(-5.22, .95, 2.95), (-5.16, 1.18, 3.07), (-4.9, 1.24, 3.1), (0, 1.24, 3.1), (4.6, 1.24, 3.1), (5.02, 1.2, 3.05), (5.2, 1.1, 2.9)]
    lean = lambda x, z: x + (.12 if x > 5 else 0) * max(0, 1 - (z - 1.2) / 1.8)
    body = loft([[(lean(x, .5), 0, .5), (lean(x, .5), w * .96, .5), (lean(x, .6), w, .62), (lean(x, 1.3), w, 1.3), (lean(x, 2.6), w * .985, 2.6), (x, w * .95, t - .14), (x, w * .8, t), (x, 0, t + .05)] for x, w, t in rings], 'paint')
    for x in (-3.0, 3.35):
        for s in (1, -1): cut(body, lathe([(0, 0), (.56, 0), (.56, .5), (0, .5)], (x, .85 if s > 0 else -1.35, .48), 'trim', 40))
    # Window band is cut in, so the glass sits behind the frames.
    parts = [body]
    for s in (1, -1):
        for i in range(7):
            x = -4.35 + i * 1.12
            cut(body, box((1.0, .16, .78), (x, s * 1.24, 2.17), 'trim', .0))
            parts += [box((.98, .02, .76), (x, s * 1.175, 2.17), 'glass', 0), box((.98, .03, .02), (x, s * 1.19, 2.3), 'metal', 0), box((.02, .03, .76), (x, s * 1.19, 2.17), 'metal', 0)]
            parts += [tube([(x - .49, s * 1.2, z), (x + .49, s * 1.2, z)], .009, 'metal', 4, False) for z in (1.92, 2.04)]
    cut(body, box((.86, .16, 2.0), (4.1, 1.24, 1.62), 'trim', 0))
    cut(body, box((.74, .16, .78), (4.12, -1.24, 2.17), 'trim', 0))
    parts += [box((.40, .03, 1.94), (3.9, 1.18, 1.62), 'glass', .01), box((.40, .03, 1.94), (4.31, 1.18, 1.62), 'glass', .01), box((.03, .05, 1.94), (4.105, 1.185, 1.62), 'dark metal', .005), box((.72, .02, .76), (4.12, -1.175, 2.17), 'glass', 0)]
    parts += [loft([[(x, 0, 1.38), (x, w * .9, 1.38), (x, w, 1.46), (x - .10, w, 2.45), (x - .11, w * .9, 2.55), (x - .11, 0, 2.55)] for x, w in [(5.0, 1.06), (5.27, 1.05), (5.36, .98)]], 'glass', 1),
              box((.05, 1.5, .26), (5.2, 0, 2.77), 'trim', .02, (0, -.12, 0)), box((.06, 1.9, .3), (5.32, 0, .98), 'trim', .03), box((.16, 2.36, .26), (5.28, 0, .62), 'trim', .05), box((.14, 2.3, .22), (-5.24, 0, .62), 'trim', .04),
              box((.03, 1.7, .75), (-5.23, 0, 2.2), 'glass', .02), box((.03, 1.3, .5), (-5.24, 0, 1.15), 'trim', .02), tube([(5.355, .0, 1.42), (5.25, .0, 2.52)], .018, 'trim', smooth=False)]
    parts += [box((.02, 1.6, .018), (5.355, 0, z), 'metal', .004) for z in (.90, .98, 1.06)] + [box((.02, 1.2, .025), (-5.26, 0, 1.0 + i * .08), 'dark metal', .004) for i in range(5)]
    parts += [box((8.3, .012, .13), (-.75, s * 1.243, 1.52), 'blue', .003) for s in (1, -1)] + [box((8.3, .012, .03), (-.75, s * 1.243, 1.41), 'blue', .003) for s in (1, -1)]
    for y in (.93, -.93): parts += [oval((.05, .14, .14), (5.31, y, .98), 'head'), oval((.04, .08, .08), (5.33, y * .74, .98), 'head'), oval((.03, .07, .05), (5.3, y * 1.13, .80), 'orange'), box((.03, .16, .3), (-5.23, y * 1.08, 1.0), 'tail', .02), box((.03, .16, .13), (-5.23, y * 1.08, 1.25), 'orange', .02)]
    parts += both(lambda s: tube([(5.1, s * 1.1, 2.6), (5.4, s * 1.3, 2.62), (5.42, s * 1.34, 2.42)], .02, 'trim')) + both(lambda s: box((.07, .2, .38), (5.42, s * 1.34, 2.22), 'trim', .03))
    parts += [box((2.6, 1.3, .1), (-1.5, 0, 3.17), 'dark metal', .03), *[tube([(-2.9 + i * .7, -.7, 3.14), (-2.9 + i * .7, -.7, 3.3), (-2.9 + i * .7, .7, 3.3), (-2.9 + i * .7, .7, 3.14)], .015, 'metal', 4, False) for i in range(5)]]
    parts += flat([wheel(.48, .28, (x, y, .48), 'dark metal', 8, .56) for x in (-3.0, 3.35) for y in (1.06, -1.06)])
    parts += plate((5.375, 0, .62), 0, 'plate yellow', 'TN 19 S 0075') + plate((-5.32, 0, .62), math.pi, 'plate yellow', 'TN 19 S 0075')
    return parts


def bike():
    tank = loft([[(x, 0, zb), (x, w * .8, zb), (x, w, zb + (zt - zb) * .4), (x, w * .72, zt - .02), (x, 0, zt)] for x, w, zb, zt in
                 [(-.06, .07, .76, .83), (.02, .12, .74, .90), (.2, .155, .74, .975), (.36, .15, .77, .97), (.46, .08, .82, .92)]], 'paint')
    side = both(lambda s: prism([(-.1, .52), (.0, .72), (-.34, .74), (-.42, .60)], s * .10, s * .125, 'paint', .012))
    tail = loft([[(x, 0, zb), (x, w, zb), (x, w, zt), (x, 0, zt + .01)] for x, w, zb, zt in [(-.86, .035, .80, .84), (-.76, .075, .74, .835), (-.4, .10, .68, .80), (-.12, .09, .68, .79)]], 'paint')
    seat = loft([[(x, 0, z - .07), (x, w * .9, z - .07), (x, w, z - .02), (x, w * .8, z + .015), (x, 0, z + .02)] for x, w, z in [(-.76, .08, .87), (-.7, .115, .885), (-.42, .125, .875), (-.3, .13, .845), (-.05, .105, .85), (.02, .07, .86)]], 'canvas')
    parts = [tank, *side, tail, seat, *wheel(.3, .085, (-.62, 0, .3), 'dark metal', 5, .72), *wheel(.3, .075, (.68, 0, .3), 'dark metal', 5, .72)]
    parts += both(lambda s: tube([(.68, s * .075, .3), (.50, s * .075, .74)], .021, 'metal', smooth=False)) + both(lambda s: tube([(.53, s * .075, .67), (.42, s * .075, .97)], .026, 'trim', smooth=False))
    parts += [tube([(.33, .34, 1.02), (.40, .24, 1.04), (.44, .1, .99), (.44, -.1, .99), (.40, -.24, 1.04), (.33, -.34, 1.02)], .012, 'trim')] + both(lambda s: tube([(.33, s * .34, 1.02), (.375, s * .24, 1.035)], .018, 'rubber', smooth=False))
    parts += both(lambda s: tube([(.40, s * .22, 1.04), (.38, s * .26, 1.2)], .006, 'trim', 4, False)) + both(lambda s: oval((.012, .055, .04), (.375, s * .28, 1.23), 'trim'))
    parts += [loft([[(x, 0, zb), (x, w, zb), (x, w, zt), (x, 0, zt)] for x, w, zb, zt in [(.44, .10, .80, 1.05), (.52, .105, .80, 1.03), (.60, .07, .84, .95)]], 'paint'), oval((.035, .075, .065), (.585, 0, .895), 'head'), oval((.03, .06, .03), (-.855, 0, .815), 'tail')]
    # Engine with cooling fins, frame, exhaust, chain cover.
    parts += [box((.30, .2, .2), (.02, 0, .37), 'dark metal', .05), lathe([(0, -.13), (.085, -.13), (.09, .13), (0, .13)], (-.05, 0, .37), 'metal', 20)] + [box((.17 - i * .003, .17, .012), (.13, 0, .49 + i * .028), 'metal', .002, (0, -.25, 0)) for i in range(7)]
    parts += [tube([(.42, 0, .92), (.3, 0, .55), (.22, 0, .33), (-.2, 0, .29)], .02, 'trim'), tube([(.40, 0, .85), (.0, 0, .74), (-.75, 0, .74)], .02, 'trim'), tube([(.0, 0, .74), (-.18, 0, .32)], .02, 'trim', smooth=False)]
    parts += [tube([(.2, -.09, .56), (.3, -.13, .42), (.18, -.15, .27), (-.2, -.15, .27)], .02, 'metal'), tube([(-.2, -.15, .27), (-.80, -.17, .37)], .038, 'metal', smooth=False), box((.45, .03, .09), (-.4, .08, .32), 'trim', .02)]
    parts += both(lambda s: tube([(-.62, s * .09, .3), (-.2, s * .09, .32)], .018, 'dark metal', smooth=False)) + both(lambda s: tube([(-.6, s * .11, .34), (-.44, s * .11, .70)], .028, 'metal', smooth=False)) + both(lambda s: tube([(-.02, s * .1, .32), (-.02, s * .22, .32)], .014, 'rubber', smooth=False))
    for x, a, b, w in ((.68, -.4, 2.0, .05), (-.62, .5, 2.6, .06)):
        pts = [(x + math.cos(a + (b - a) * i / 10) * .335, y, .3 + math.sin(a + (b - a) * i / 10) * .335) for i in range(11) for y in (-w, w)]
        m = mesh(pts, [(i * 2, i * 2 + 1, i * 2 + 3, i * 2 + 2) for i in range(10)], 'trim')
        parts.append(apply(m, 'SOLIDIFY', thickness=.008))
    parts += plate((-.90, 0, .64), math.pi, 'plate white', 'TN 19 0075', (.2, .1)) + [tube([(-.80, 0, .74), (-.89, 0, .66)], .012, 'trim', smooth=False)]
    parts += both(lambda s: oval((.02, .035, .02), (.54, s * .17, .88), 'orange')) + both(lambda s: tube([(.5, s * .08, .88), (.54, s * .16, .88)], .006, 'trim', 4, False)) + both(lambda s: tube([(-.7, s * .1, .84), (-.86, s * .07, .90), (-.9, 0, .91)], .012, 'metal'))
    return parts


def scooter():
    # Rear body: a smooth teardrop that is widest over the wheel.
    rear = loft([[(x, 0, zb), (x, w * .7, zb), (x, w, zb + (zt - zb) * .42), (x, w * .86, zb + (zt - zb) * .82), (x, w * .55, zt), (x, 0, zt)] for x, w, zb, zt in
                 [(-.02, .13, .30, .42), (-.09, .165, .30, .62), (-.22, .195, .33, .80), (-.5, .235, .38, .84), (-.8, .22, .44, .84), (-1.0, .15, .52, .80), (-1.12, .06, .60, .74)]], 'paint')
    for s in (1, -1): cut(rear, lathe([(0, -.13), (.275, -.13), (.275, .13), (0, .13)], (-.72, 0, .255), 'trim', 32)) if s > 0 else None
    lean = [rear]
    lean += [box((.56, .33, .055), (.08, 0, .315), 'paint', .025), box((.46, .29, .012), (.08, 0, .349), 'trim', .004)] + [box((.44, .012, .008), (.08, y, .357), 'rubber', .002) for y in (-.12, -.07, -.02, .03, .08, .13)]
    lean += both(lambda s: tube([(-.10, s * .195, .55), (-.4, s * .245, .57), (-.8, s * .225, .60), (-1.07, s * .10, .665)], .009, 'metal'))
    lean += [loft([[(x, 0, z - .07), (x, w * .9, z - .07), (x, w, z - .025), (x, w * .82, z + .015), (x, 0, z + .028)] for x, w, z in
                   [(-1.0, .07, .885), (-.95, .125, .90), (-.72, .155, .91), (-.55, .16, .89), (-.3, .15, .885), (-.12, .115, .885), (-.05, .06, .875)]], 'leather'),
             tube([(-.98, .115, .845), (-.5, .165, .835), (-.06, .10, .835)], .007, 'cream'), tube([(-.98, -.115, .845), (-.5, -.165, .835), (-.06, -.10, .835)], .007, 'cream')]
    lean += [tube([(-.82, .15, .83), (-1.0, .16, .90), (-1.14, .10, .93), (-1.16, 0, .935), (-1.14, -.10, .93), (-1.0, -.16, .90), (-.82, -.15, .83)], .014, 'metal'),
             oval((.045, .10, .05), (-1.095, 0, .685), 'tail'), tube([(-1.10, -.10, .66), (-1.125, 0, .635), (-1.10, .10, .66)], .008, 'metal')]
    lean += both(lambda s: oval((.03, .03, .026), (-1.03, s * .145, .665), 'orange'))
    lean += [box((.40, .15, .15), (-.52, .07, .27), 'dark metal', .05), lathe([(0, .13), (.085, .13), (.10, .15), (.09, .17), (0, .175)], (-.36, 0, .275), 'dark metal', 20), tube([(-.3, -.1, .30), (-.42, -.17, .22), (-.6, -.19, .235)], .017, 'metal'), tube([(-.58, -.19, .235), (-1.0, -.2, .315)], .043, 'metal', 12, False), box((.22, .012, .05), (-.78, -.24, .28), 'dark metal', .006, (0, .19, 0))]
    lean += [tube([(-.72, .12, .255), (-.80, .13, .56)], .022, 'metal', smooth=False)]
    fender = [(-.72 + math.cos(a) * .31, y, .255 + math.sin(a) * .31) for a in [2.2 + i * .13 for i in range(9)] for y in (-.055, .055)]
    lean += [apply(mesh(fender, [(i * 2, i * 2 + 1, i * 2 + 3, i * 2 + 2) for i in range(8)], 'trim'), 'SOLIDIFY', thickness=.01)] + plate((-1.055, 0, .47), math.pi + 0, 'plate white', 'TN 19 0750', (.2, .1)) + [tube([(-1.0, 0, .6), (-1.045, 0, .5)], .012, 'trim', smooth=False)]
    # Leg shield curves round the knees and carries the steering column.
    shield = loft([[(x + .055, 0, z), (x + .035, w * .55, z), (x - .02, w * .92, z), (x - .055, w, z), (x - .06, w * .93, z), (x - .03, w * .5, z), (x - .015, 0, z)] for x, w, z in
                   [(.34, .17, .30), (.355, .20, .36), (.375, .225, .5), (.36, .215, .7), (.33, .18, .86), (.315, .13, .93)]], 'paint')
    lean += [shield, *both(lambda s: tube([(.30, s * .175, .31), (.32, s * .235, .5), (.305, s * .225, .7), (.275, s * .185, .87), (.28, s * .10, .945)], .008, 'metal'))]
    lean += [loft([[(x, 0, z), (x + .012, w * .8, z), (x + .0, w, z), (x - .01, w * .6, z), (x - .02, 0, z)] for x, w, z in [(.415, .012, .40), (.436, .05, .47), (.438, .075, .62), (.42, .06, .78), (.395, .015, .86)]], 'cream', 2),
             *[box((.012, .07 - i * .008, .009), (.447, 0, .54 + i * .03), 'trim', .003) for i in range(4)], box((.05, .2, .15), (.29, 0, .60), 'trim', .02)]
    steer = [tube([(.33, 0, .86), (.32, 0, 1.0)], .03, 'trim', smooth=False),
             loft([[(x, 0, zb), (x, w * .8, zb), (x, w, (zb + zt) / 2), (x, w * .7, zt), (x, 0, zt + .01)] for x, w, zb, zt in [(.20, .09, .99, 1.05), (.26, .19, .955, 1.075), (.33, .20, .90, 1.085), (.40, .115, .885, 1.075), (.435, .09, .91, 1.06)]], 'paint')]
    steer += [lathe([(.072, 0), (.088, .004), (.09, .02), (.082, .03)], (0, 0, 0), 'metal', 28), lathe([(0, .036), (.045, .032), (.08, .016)], (0, 0, 0), 'head', 28), box((.02, .18, .045), (.215, 0, 1.055), 'glass', .008, (0, .5, 0))]
    for p in steer[-3:-1]: p.data.transform(Matrix.Translation((.43, 0, .985)) @ Matrix.Rotation(-math.pi / 2, 4, 'Z'))
    steer += both(lambda s: tube([(.27, s * .17, 1.02), (.24, s * .38, 1.02)], .012, 'dark metal', smooth=False)) + both(lambda s: tube([(.253, s * .27, 1.02), (.24, s * .385, 1.02)], .019, 'rubber', smooth=False)) + both(lambda s: tube([(.30, s * .24, 1.025), (.315, s * .30, 1.02), (.29, s * .39, 1.01)], .006, 'metal', 4))
    steer += both(lambda s: tube([(.27, s * .2, 1.05), (.26, s * .25, 1.17), (.24, s * .29, 1.22)], .006, 'metal', 4)) + both(lambda s: oval((.022, .062, .055), (.245, s * .32, 1.25), 'metal')) + both(lambda s: oval((.008, .054, .047), (.226, s * .32, 1.25), 'glass')) + both(lambda s: oval((.025, .03, .026), (.40, s * .15, .945), 'orange'))
    steer += [tube([(.40, 0, .84), (.52, .0, .60), (.60, .06, .42), (.72, .075, .255)], .024, 'dark metal'),
              loft([[(.72 + math.cos(a) * r1, 0, .255 + math.sin(a) * r1), (.72 + math.cos(a) * r1, w * .75, .255 + math.sin(a) * r1), (.72 + math.cos(a) * (r1 - .05), w, .255 + math.sin(a) * (r1 - .05)), (.72 + math.cos(a) * (r1 - .1), w * .95, .255 + math.sin(a) * (r1 - .1)), (.72 + math.cos(a) * (r1 - .02), 0, .255 + math.sin(a) * (r1 - .02))]
                    for a, w, r1 in [(-.15, .05, .30), (.1, .07, .315), (.6, .082, .325), (1.2, .088, .33), (1.8, .088, .33), (2.4, .075, .32), (2.75, .055, .31)]], 'paint')]
    steer += [tube([(1.03, 0, .33), (.98, 0, .47), (.88, 0, .57)], .007, 'metal')]
    front, back = wheel(.255, .1, (0, 0, 0), 'metal', 5, .62), wheel(.255, .11, (0, 0, 0), 'metal', 5, .62)
    # Hinged stand folded against the frame while riding. Twin fork sliders,
    # grab handle, passenger pegs and a deeper rear mudguard for the commuter.
    lean += [tube([(-.13, -.15, .26), (-.38, -.155, .23), (-.43, -.18, .24)], .015, 'dark metal'),
             box((.075, .19, .34), (-1.005, 0, .405), 'rubber', .03, (0, -.13, 0)),
             box((.056, .285, .115), (-1.078, 0, .681), 'trim', .035),
             box((.04, .24, .07), (-1.114, 0, .69), 'tail', .023)]
    lean += both(lambda s: tube([(-.09, s*.16, .34), (-.27, s*.207, .39), (-.52, s*.235, .46)], .015, 'trim'))
    lean += both(lambda s: tube([(-.3,s*.18,.4),(-.32,s*.245,.40)],.026,'rubber'))
    lean += both(lambda s: tube([(-.22,s*.198,.62),(-.51,s*.236,.69),(-.83,s*.20,.72)], .009,'cream'))
    lean += both(lambda s: tube([(-.73,s*.155,.905),(-.86,s*.155,.966),(-1.055,s*.08,.963)],.014,'dark metal'))
    steer += both(lambda s: tube([(.522,s*.079,.61),(.72,s*.079,.255)],.021,'metal'))
    steer += both(lambda s: tube([(.615,s*.079,.447),(.72,s*.079,.255)],.03,'dark metal'))
    steer += both(lambda s: oval((.023,.033,.034),(.24,s*.39,1.02),'trim'))
    for parts, width in [(front, .054), (back, .059)]:
        parts.append(lathe([(.088,-width),(.112,-width),(.112,-width+.009),(.088,-width+.009)],(0,0,0),'metal',32))
        for i in range(10):
            angle = i * math.tau / 10
            parts.append(oval((.006,.007,.006),(.099*math.cos(angle),-width,.099*math.sin(angle)),'trim'))
    return {'lean': lean, 'steer': steer, 'wheelF': front, 'wheelR': back}


def join(parts, name):
    bpy.ops.object.select_all(action='DESELECT')
    for p in parts: p.select_set(True)
    bpy.context.view_layer.objects.active = parts[0]
    bpy.ops.object.join()
    o = bpy.context.object
    o.name = o.data.name = name
    return o


def preview(name, size):
    """Front, side, top and three-quarter views on one sheet."""
    scene = bpy.context.scene
    scene.render.engine = 'BLENDER_WORKBENCH' if '--quick' in sys.argv else 'BLENDER_EEVEE'
    scene.render.resolution_x, scene.render.resolution_y = 720, 480
    world = scene.world or bpy.data.worlds.new('w')
    scene.world = world
    world.use_nodes = True
    world.node_tree.nodes['Background'].inputs[0].default_value = (.75, .82, .9, 1)
    sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN'))
    sun.data.energy, sun.rotation_euler = 3.5, (.7, .3, .6)
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
    for o in (sun, cam): scene.collection.objects.link(o)
    scene.camera = cam
    mid = Vector((0, 0, size * .2))
    for view, way in {'front': (1, 0, .05), 'side': (0, -1, .05), 'top': (0, 0, 1), 'quarter': (.8, -.75, .42), 'back': (-.8, -.7, .4)}.items():
        cam.location = mid + Vector(way).normalized() * size * 2.4
        cam.rotation_euler = (-Vector(way)).to_track_quat('-Z', 'Y').to_euler()
        cam.data.lens = 75
        scene.render.filepath = f'{PREVIEW}/{name}_{view}.png'
        bpy.ops.render.render(write_still=True)


for name, make, size in (('scooter', scooter, 2.1), ('bike', bike, 1.9), ('auto', auto, 2.9), ('car', car, 3.9), ('bus', bus, 10.6)):
    if '--only' in sys.argv and sys.argv[sys.argv.index('--only') + 1] != name: continue
    bpy.ops.wm.read_factory_settings(use_empty=True)
    made = make()
    objects = [join(parts, key) for key, parts in (made if isinstance(made, dict) else {name: made}).items()]
    for o in objects:
        if o.name in ('wheelF', 'wheelR'): o.location = (.72 if o.name == 'wheelF' else -.72, 0, .255)
        if name != 'scooter': apply(o, 'DECIMATE', ratio=.55)
        print('TRIANGLES', name, o.name, sum(len(p.vertices) - 2 for p in o.data.polygons))
    bpy.ops.export_scene.gltf(filepath=f'{OUT}/{name}.glb', export_yup=True, export_texcoords=False, export_animations=False, export_apply=False)
    if '--blend' in sys.argv:
        bpy.ops.wm.save_as_mainfile(filepath=f'{PREVIEW}/{name}.blend')
    preview(name, size)
