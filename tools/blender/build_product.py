"""Procedural studio product shot for Studio Engine (headless Blender 4.x).

Builds a generic product (gas cylinder or glass bottle) from lathe profiles,
applies Principled BSDF materials, lights it in a procedural softbox studio
(area lights + infinity cove, no HDRI files), renders Cycles stills and an
optional turntable to PNG, and exports the product as GLB for the web viewer.

Usage:
  blender -b -P tools/blender/build_product.py -- \
      --product cylinder --out shots/ --glb assets/models/gas-cylinder.glb \
      --samples 128 --res 1600x1200 --turntable 0 --color "#b3121b"

Nothing here downloads assets; everything is generated in code.
"""
import argparse, math, os, sys
import bpy, bmesh
from mathutils import Vector


def parse():
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    p = argparse.ArgumentParser()
    p.add_argument('--product', default='cylinder', choices=['cylinder', 'bottle'])
    p.add_argument('--out', default='renders')
    p.add_argument('--glb', default='')
    p.add_argument('--samples', type=int, default=128)
    p.add_argument('--res', default='1600x1200')
    p.add_argument('--turntable', type=int, default=0, help='frame count, 0 = stills only')
    p.add_argument('--tt-samples', type=int, default=32)
    p.add_argument('--tt-res', default='720x720')
    p.add_argument('--color', default='#b3121b')
    p.add_argument('--views', default='hero,front,close')
    p.add_argument('--device', default='CPU')
    return p.parse_args(argv)


def hex_rgba(h, a=1.0):
    h = h.lstrip('#')
    srgb = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    lin = [c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4 for c in srgb]
    return (*lin, a)


# ---------- geometry ----------
def lathe(name, profile, steps=128, close_top=False, close_bottom=False):
    """Revolve a (radius, z) profile around Z into a smooth-shaded mesh."""
    bm = bmesh.new()
    rings = []
    for (r, z) in profile:
        if r < 1e-6:
            v = bm.verts.new((0, 0, z)); rings.append([v] * steps)
        else:
            rings.append([bm.verts.new((r * math.cos(2 * math.pi * i / steps), r * math.sin(2 * math.pi * i / steps), z)) for i in range(steps)])
    for k in range(len(rings) - 1):
        A, B = rings[k], rings[k + 1]
        for i in range(steps):
            j = (i + 1) % steps
            quad = [A[i], A[j], B[j], B[i]]
            uniq = list(dict.fromkeys(quad))
            if len(uniq) >= 3:
                try: bm.faces.new(uniq)
                except ValueError: pass
    if close_bottom: bm.faces.new(list(reversed(rings[0])))
    if close_top: bm.faces.new(rings[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    for poly in me.polygons: poly.use_smooth = True
    ob = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(ob)
    return ob


def arc(cx, cz, r, a0, a1, n):
    return [(cx + r * math.cos(a0 + (a1 - a0) * t / n), cz + r * math.sin(a0 + (a1 - a0) * t / n)) for t in range(n + 1)]


def torus(name, R, r, z, major=128, minor=32):
    bpy.ops.mesh.primitive_torus_add(major_radius=R, minor_radius=r, major_segments=major, minor_segments=minor, location=(0, 0, z))
    ob = bpy.context.active_object; ob.name = name; bpy.ops.object.shade_smooth()
    return ob


def rod(name, radius, depth, loc, rot, verts=32):
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=radius, depth=depth, location=loc, rotation=rot)
    ob = bpy.context.active_object; ob.name = name; bpy.ops.object.shade_smooth()
    return ob


def cylinder_product(mats):
    parts = []
    R = 0.5
    prof = [(0.0, 0.06), (0.40, 0.06)] + arc(0.40, 0.16, 0.10, -math.pi / 2, 0, 12)[1:]
    prof += [(R, 0.2), (R, 1.72)]
    prof += [(R * math.cos(t), 1.72 + 0.42 * math.sin(t)) for t in [i * (math.pi / 2 - 0.27) / 28 for i in range(1, 29)]]
    prof += [(0.13, 2.14), (0.13, 2.18), (0.0, 2.18)]
    body = lathe('Body', prof, steps=192); body.data.materials.append(mats['paint']); parts.append(body)
    foot = lathe('FootRing', [(0.36, 0.0), (0.47, 0.0), (0.48, 0.02), (0.48, 0.16), (0.465, 0.17), (0.375, 0.17), (0.36, 0.15), (0.36, 0.0)], steps=192)
    foot.data.materials.append(mats['steel']); parts.append(foot)
    collar = lathe('Collar', [(0.235, 2.1), (0.265, 2.1), (0.275, 2.115), (0.275, 2.37), (0.265, 2.385), (0.235, 2.385), (0.225, 2.37), (0.225, 2.115), (0.235, 2.1)], steps=160)
    collar.data.materials.append(mats['steel']); parts.append(collar)
    for z in (2.115, 2.37):
        t = torus('CollarBead', 0.275, 0.01, z); t.data.materials.append(mats['steel']); parts.append(t)
    valve = lathe('Valve', [(0.0, 2.18), (0.09, 2.18), (0.09, 2.26), (0.075, 2.27), (0.075, 2.36), (0.11, 2.36), (0.11, 2.42), (0.05, 2.43), (0.05, 2.47), (0.0, 2.47)], steps=96)
    valve.data.materials.append(mats['brass']); parts.append(valve)
    sp = rod('Spout', 0.035, 0.16, (0.13, 0, 2.31), (0, math.pi / 2, 0), 48); sp.data.materials.append(mats['brass']); parts.append(sp)
    wheel = torus('Handwheel', 0.1, 0.018, 2.49, 96, 24); wheel.data.materials.append(mats['rubber']); parts.append(wheel)
    for k in range(3):
        a = k * math.pi / 3
        s = rod('Spoke', 0.012, 0.2, (0, 0, 2.49), (math.pi / 2, 0, a), 16); s.data.materials.append(mats['rubber']); parts.append(s)
    return parts


def bottle_product(mats):
    parts = []
    outer = [(0.0, 0.0), (0.36, 0.0)] + arc(0.36, 0.06, 0.06, -math.pi / 2, 0, 10)[1:] + [(0.42, 0.06), (0.42, 1.05)]
    outer += [(0.42 - 0.29 * (1 - math.cos(t)), 1.05 + 0.42 * math.sin(t)) for t in [i * (math.pi / 2) / 24 for i in range(1, 25)]]
    outer += [(0.13, 1.75), (0.15, 1.78), (0.15, 1.84)]
    glass = lathe('Glass', outer + [(0.125, 1.84)], steps=192)
    sol = glass.modifiers.new('Wall', 'SOLIDIFY'); sol.thickness = 0.025; sol.offset = -1; sol.use_even_offset = True
    glass.data.materials.append(mats['glass']); parts.append(glass)
    # Studio trick: glass/liquid do not block shadow rays, otherwise the floor seen
    # through the bottle sits in its own (caustic-free) shadow and reads as black.
    glass.visible_shadow = False
    liquid = lathe('Liquid', [(0.0, 0.04), (0.39, 0.04), (0.393, 0.82), (0.0, 0.82)], steps=192)
    liquid.data.materials.append(mats['liquid']); parts.append(liquid); liquid.visible_shadow = False
    cap = lathe('Cap', [(0.0, 1.80), (0.17, 1.80), (0.175, 1.82), (0.175, 2.02), (0.165, 2.04), (0.0, 2.04)], steps=160)
    cap.data.materials.append(mats['steel']); parts.append(cap)
    return parts


# ---------- materials ----------
SOCK = {'color': 'Base Color', 'metallic': 'Metallic', 'roughness': 'Roughness', 'coat': 'Coat Weight', 'coat_rough': 'Coat Roughness',
        'transmission': 'Transmission Weight', 'ior': 'IOR', 'aniso': 'Anisotropic', 'spec': 'Specular IOR Level'}


def principled(name, **kw):
    m = bpy.data.materials.new(name); m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    for k, v in kw.items(): b.inputs[SOCK[k]].default_value = v
    return m, b


def make_mats(color):
    paint, b = principled('CarPaint', color=hex_rgba(color), metallic=0.35, roughness=0.32, coat=1.0, coat_rough=0.03)
    nt = paint.node_tree
    noise = nt.nodes.new('ShaderNodeTexNoise'); noise.inputs['Scale'].default_value = 900; noise.inputs['Detail'].default_value = 0
    bump = nt.nodes.new('ShaderNodeBump'); bump.inputs['Strength'].default_value = 0.12; bump.inputs['Distance'].default_value = 0.0005
    nt.links.new(noise.outputs['Fac'], bump.inputs['Height']); nt.links.new(bump.outputs['Normal'], b.inputs['Normal'])
    mats = {'paint': paint}
    mats['steel'], _ = principled('Steel', color=hex_rgba('#9a9ea4'), metallic=1, roughness=0.28, aniso=0.4)
    mats['brass'], _ = principled('Brass', color=hex_rgba('#d8b46a'), metallic=1, roughness=0.22)
    mats['rubber'], _ = principled('Rubber', color=hex_rgba('#151515'), roughness=0.75, spec=0.3)
    mats['glass'], _ = principled('Glass', color=(1, 1, 1, 1), roughness=0.0, transmission=1.0, ior=1.5)
    mats['liquid'], _ = principled('Liquid', color=(1, 1, 1, 1), roughness=0.0, transmission=1.0, ior=1.34)
    nt = mats['liquid'].node_tree
    ab = nt.nodes.new('ShaderNodeVolumeAbsorption'); ab.inputs['Color'].default_value = hex_rgba('#f0a238'); ab.inputs['Density'].default_value = 2.5
    nt.links.new(ab.outputs[0], nt.nodes['Material Output'].inputs['Volume'])
    mats['cove'], _ = principled('Cove', color=hex_rgba('#232524'), roughness=0.6)
    return mats


# ---------- studio ----------
def cove(mat):
    """Infinity cove: floor toward camera (-Y), curving up into a wall behind (+Y)."""
    W, front, back, rad, H = 14, -9.0, 4.0, 2.4, 9.0
    prof = [(front, 0.0), (back - rad, 0.0)]
    prof += [(back - rad + rad * math.sin(t), rad - rad * math.cos(t)) for t in [i * (math.pi / 2) / 28 for i in range(1, 29)]]
    prof += [(back, H)]
    bm = bmesh.new()
    rows = [[bm.verts.new((x, y, z)) for x in (-W, W)] for (y, z) in prof]
    for k in range(len(rows) - 1):
        bm.faces.new((rows[k][0], rows[k][1], rows[k + 1][1], rows[k + 1][0]))
    me = bpy.data.meshes.new('Cove'); bm.to_mesh(me); bm.free()
    for p in me.polygons: p.use_smooth = True
    ob = bpy.data.objects.new('Cove', me); bpy.context.collection.objects.link(ob); ob.data.materials.append(mat)
    return ob


def area(name, loc, size, power, color=(1, 1, 1), target=(0, 0, 1.1), receivers=None):
    d = bpy.data.lights.new(name, 'AREA'); d.shape = 'RECTANGLE'; d.size = size[0]; d.size_y = size[1]; d.energy = power; d.color = color
    ob = bpy.data.objects.new(name, d); bpy.context.collection.objects.link(ob); ob.location = loc
    ob.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
    if receivers is not None:
        # Light linking (Blender 4.0+): strip lights only light the product, so their
        # one-sided emission plane never draws a hard edge across the cove.
        ob.light_linking.receiver_collection = receivers
    return ob


def glow_card(loc, size, strength):
    """Emissive card behind the product: seen through glass/liquid, hidden from the camera."""
    bpy.ops.mesh.primitive_plane_add(size=1, location=loc, rotation=(math.pi / 2, 0, 0))
    ob = bpy.context.active_object; ob.name = 'GlowCard'; ob.scale = (size[0], size[1], 1)
    m = bpy.data.materials.new('Glow'); m.use_nodes = True; nt = m.node_tree
    for n in list(nt.nodes): nt.nodes.remove(n)
    em = nt.nodes.new('ShaderNodeEmission'); em.inputs['Strength'].default_value = strength
    out = nt.nodes.new('ShaderNodeOutputMaterial'); nt.links.new(em.outputs[0], out.inputs['Surface'])
    ob.data.materials.append(m); ob.visible_camera = False; ob.visible_shadow = False; ob.visible_diffuse = False
    return ob


def studio(mats, product_coll, product='cylinder'):
    cove(mats['cove'])
    area('Top', (0, 0.3, 6.5), (3.2, 3.2), 1100, target=(0, 0, 0))
    area('Back', (0, 6.0, 4.0), (8, 3), 260, target=(0, 4.0, 2.0))
    area('KeyStrip', (-2.0, -4.6, 1.4), (0.35, 5.0), 420, receivers=product_coll)
    area('LeftSoft', (-4.2, -2.4, 2.0), (1.8, 4.5), 380, receivers=product_coll)
    area('RimR', (3.4, 2.6, 1.8), (0.5, 4.0), 520, color=(0.92, 0.96, 1.0), receivers=product_coll)
    area('RimL', (-3.0, 3.0, 2.0), (0.5, 4.0), 300, receivers=product_coll)
    w = bpy.data.worlds.new('World'); bpy.context.scene.world = w; w.use_nodes = True
    w.node_tree.nodes['Background'].inputs['Color'].default_value = (0.012, 0.012, 0.013, 1)


VIEWS = {'hero': ((2.6, -5.6, 1.9), 52, 0.5), 'front': ((0, -6.4, 1.3), 58, 0.5), 'close': ((1.1, -2.5, 2.1), 55, 0.86), 'low': ((2.2, -4.8, 0.45), 45, 0.5)}


def camera(view, h):
    loc, lens, ty = VIEWS[view]
    cd = bpy.data.cameras.new('Cam'); cd.lens = lens
    ob = bpy.data.objects.get('Cam')
    if ob is None:
        ob = bpy.data.objects.new('Cam', cd); bpy.context.collection.objects.link(ob)
    ob.data = cd; ob.location = loc
    tgt = Vector((0, 0, h * ty))
    ob.rotation_euler = (tgt - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
    cd.dof.use_dof = view == 'close'; cd.dof.aperture_fstop = 2.8; cd.dof.focus_distance = (tgt - Vector(loc)).length
    bpy.context.scene.camera = ob


def setup_render(samples, res, device):
    s = bpy.context.scene; s.render.engine = 'CYCLES'
    s.cycles.device = device; s.cycles.samples = samples; s.cycles.use_denoising = True; s.cycles.use_adaptive_sampling = True
    s.render.resolution_x, s.render.resolution_y = map(int, res.split('x')); s.render.resolution_percentage = 100
    s.view_settings.view_transform = 'AgX'
    try: s.view_settings.look = 'AgX - Medium High Contrast'
    except TypeError: pass
    s.render.image_settings.file_format = 'PNG'
    # Thick glass + liquid needs many transmission/glossy events; low limits read as black.
    s.cycles.max_bounces = 32; s.cycles.transmission_bounces = 32; s.cycles.glossy_bounces = 16


def main():
    a = parse()
    bpy.ops.wm.read_factory_settings(use_empty=True)
    os.makedirs(a.out, exist_ok=True)
    mats = make_mats(a.color)
    parts = cylinder_product(mats) if a.product == 'cylinder' else bottle_product(mats)
    root = bpy.data.objects.new('Product', None); bpy.context.collection.objects.link(root)
    coll = bpy.data.collections.new('ProductParts'); bpy.context.scene.collection.children.link(coll)
    for p in parts:
        p.parent = root; coll.objects.link(p)
    bpy.context.view_layer.update()
    h = max((p.matrix_world @ Vector(c)).z for p in parts for c in p.bound_box)
    if a.glb:
        os.makedirs(os.path.dirname(os.path.abspath(a.glb)), exist_ok=True)
        bpy.ops.object.select_all(action='DESELECT')
        for p in parts: p.select_set(True)
        root.select_set(True)
        bpy.ops.export_scene.gltf(filepath=os.path.abspath(a.glb), export_format='GLB', use_selection=True, export_apply=True, export_yup=True)
        print('GLB', a.glb, os.path.getsize(a.glb))
    studio(mats, coll, a.product)
    setup_render(a.samples, a.res, a.device)
    for v in [x for x in a.views.split(',') if x]:
        camera(v, h)
        bpy.context.scene.render.filepath = os.path.join(os.path.abspath(a.out), f'blender-{a.product}-{v}.png')
        bpy.ops.render.render(write_still=True); print('STILL', bpy.context.scene.render.filepath)
    if a.turntable > 0:
        setup_render(a.tt_samples, a.tt_res, a.device); camera('hero', h)
        for f in range(a.turntable):
            root.rotation_euler = (0, 0, 2 * math.pi * f / a.turntable)
            bpy.context.scene.render.filepath = os.path.join(os.path.abspath(a.out), 'turntable', f'{a.product}-{f:03d}.png')
            bpy.ops.render.render(write_still=True)
        print('TURNTABLE', a.turntable)


if __name__ == '__main__':
    main()
