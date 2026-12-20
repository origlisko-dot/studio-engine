"""A film made in Blender that moves with the scroll (Studio Engine v0.19, D-060).

Builds an original product scene in headless Blender, animates it on one timeline and renders every frame in Cycles,
on a transparent background with the product's shadow, as numbered WebP images. A site shows the frame that matches
how far the visitor has scrolled through the section. The camera comes down from above (the opening), circles the
product, steps back while the parts come apart, closes in on the top, and ends on the assembled product; timeline
markers name the chapters.

It writes a film folder:
  wide/0000.webp ...  the frames for wide screens (1600 x 900 by default), the product in the middle;
  tall/0000.webp ...  the same film for phones held upright (720 x 1280), the product higher, leaving room for text;
  film.json           frames, chapters, sizes and bytes of each set, the render settings and the generator.
Frames already rendered are kept: run it again after an interruption and it goes on where it stopped.

Usage (made and tested with Blender 5.3.0 only):
  blender -b --factory-startup -P tools/blender/build_film.py -- --out assets/films/cylinder
For a quick look: --frames 5 (one frame per chapter) --samples 8 --sets wide --out <a scratch folder>.
Options: --product cylinder|bottle  --color #b3121b  --frames 120  --samples 24  --wide 1600x900  --tall 720x1280
         --sets wide,tall  --quality 80  --threads 0 (all)
A new film is offered in the composer once it is added to FILMS in src/composer/sections.js.
Nothing is downloaded: every mesh, material and light is made here, with build_product.py's geometry and materials.
"""
import argparse
import json
import math
import os
import sys
import time

import bpy
from mathutils import Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
sys.dont_write_bytecode = True  # no __pycache__ beside the scripts in the repository
import build_product as bp  # noqa: E402  geometry, materials and lights of the product shot

# Each chapter: where it sits on the timeline (0-1), the camera's azimuth from the front and elevation in degrees,
# its distance in framing distances (1 = the product fills the frame's height with some room), where it aims as a
# share of the product's height, and how far apart the parts are (0 together, 1 apart). The camera rests at each.
CHAPTERS = [
    {'id': 'opening', 'at': 0.0, 'az': -150, 'el': 46, 'dist': 1.5, 'aim': 0.45, 'apart': 0.0},
    {'id': 'form', 'at': 0.25, 'az': 32, 'el': 10, 'dist': 1.0, 'aim': 0.5, 'apart': 0.0},
    {'id': 'build', 'at': 0.5, 'az': 70, 'el': 16, 'dist': 1.4, 'aim': 0.62, 'apart': 1.0},
    {'id': 'detail', 'at': 0.75, 'az': 128, 'el': 24, 'dist': 0.42, 'aim': 0.9, 'apart': 0.2},
    {'id': 'ready', 'at': 1.0, 'az': -24, 'el': 7, 'dist': 1.05, 'aim': 0.5, 'apart': 0.0},
]
# Each set's lens: the vertical field of view in degrees, and how far the picture is moved up (a share of its height),
# so text can sit under the product on a phone. The camera's path is the same for both.
SETS = {'wide': {'vfov': 30.0, 'up': 0.0}, 'tall': {'vfov': 40.0, 'up': 0.12}}
FRAMING_VFOV = 30.0
# How far each group rises when the parts are apart, in metres (the cylinder: the body lifts off its foot ring,
# the collar and the valve above it; the bottle: the cap).
APART = {'cylinder': {'Body': 0.18, 'Collar': 0.63, 'Valve': 0.98}, 'bottle': {'Glass': 0.0, 'Cap': 0.55}}
GROUPS = {
    'cylinder': {'Body': ['Body'], 'Foot': ['FootRing'], 'Collar': ['Collar', 'CollarBead'], 'Valve': ['Valve', 'Spout', 'Handwheel', 'Spoke']},
    'bottle': {'Glass': ['Glass', 'Liquid'], 'Cap': ['Cap']},
}


def parse():
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    p = argparse.ArgumentParser()
    p.add_argument('--product', default='cylinder', choices=['cylinder', 'bottle'])
    p.add_argument('--color', default='#b3121b')
    p.add_argument('--out', default='assets/films/cylinder')
    p.add_argument('--frames', type=int, default=120)
    p.add_argument('--samples', type=int, default=24)
    p.add_argument('--wide', default='1600x900')
    p.add_argument('--tall', default='720x1280')
    p.add_argument('--sets', default='wide,tall')
    p.add_argument('--quality', type=int, default=80)
    p.add_argument('--threads', type=int, default=0)
    a = p.parse_args(argv)
    a.sets = [s for s in a.sets.split(',') if s in SETS]
    if a.frames < 2 or not a.sets:
        p.error('--frames must be 2 or more, and --sets must name wide and/or tall')
    return a


def smoother(t):
    t = min(1.0, max(0.0, t))
    return t * t * t * (t * (t * 6 - 15) + 10)


def at(u, key):
    """A chapter value at u (0-1), eased between the chapters around it, so the camera rests at each chapter."""
    for a, b in zip(CHAPTERS, CHAPTERS[1:]):
        if u <= b['at']:
            return a[key] + (b[key] - a[key]) * smoother((u - a['at']) / (b['at'] - a['at']))
    return CHAPTERS[-1][key]


def unwrap_azimuths():
    """Consecutive chapters turn the short way round."""
    prev = None
    for c in CHAPTERS:
        if prev is not None:
            while c['az'] - prev > 180:
                c['az'] -= 360
            while c['az'] - prev < -180:
                c['az'] += 360
        prev = c['az']


def fcurves_of(ob):
    """The F-curves of an object's action, in the layered actions of Blender 4.4+ or the older flat ones."""
    ad = ob.animation_data
    if not ad or not ad.action:
        return []
    out = []
    for layer in getattr(ad.action, 'layers', []):
        for strip in layer.strips:
            for bag in getattr(strip, 'channelbags', []):
                out.extend(bag.fcurves)
    return out or list(getattr(ad.action, 'fcurves', []))


def build(a):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.frame_start, scene.frame_end = 0, a.frames - 1
    mats = bp.make_mats(a.color)
    parts = bp.cylinder_product(mats) if a.product == 'cylinder' else bp.bottle_product(mats)
    product = bpy.data.objects.new('Product', None)
    scene.collection.objects.link(product)
    coll = bpy.data.collections.new('ProductParts')
    scene.collection.children.link(coll)
    groups = {}
    for gname, prefixes in GROUPS[a.product].items():
        g = bpy.data.objects.new(f'{gname}Group', None)
        scene.collection.objects.link(g)
        g.parent = product
        groups[gname] = g
        for p in parts:
            if any(p.name == x or p.name.startswith(x + '.') for x in prefixes):
                p.parent = g
    for p in parts:
        if p.name not in coll.objects:
            coll.objects.link(p)
    bpy.context.view_layer.update()
    height = max((p.matrix_world @ Vector(c)).z for p in parts for c in p.bound_box)
    return scene, product, groups, parts, coll, height


def frame_of(c, a):
    return round(c['at'] * (a.frames - 1))


def animate(a, scene, groups, height):
    unwrap_azimuths()
    for c in CHAPTERS:
        scene.timeline_markers.new(c['id'], frame=frame_of(c, a))
    # The parts: keys at the chapters, eased in and out by Blender's Bezier curves.
    for gname, g in groups.items():
        lift = APART[a.product].get(gname, 0.0)
        for c in CHAPTERS:
            g.location = (0, 0, lift * c['apart'])
            g.keyframe_insert('location', frame=frame_of(c, a))
    # The camera: one key per frame, computed here, so the path is exact.
    cd = bpy.data.cameras.new('Camera')
    cd.sensor_fit = 'VERTICAL'
    cd.sensor_height = 24.0
    cd.clip_start, cd.clip_end = 0.05, 100.0
    cam = bpy.data.objects.new('Camera', cd)
    scene.collection.objects.link(cam)
    scene.camera = cam
    cam.rotation_mode = 'QUATERNION'
    framing = (height * 0.62) / math.tan(math.radians(FRAMING_VFOV) / 2)
    prev = None
    last = max(1, a.frames - 1)
    for f in range(a.frames):
        u = f / last
        az, el = math.radians(at(u, 'az')), math.radians(at(u, 'el'))
        d = at(u, 'dist') * framing
        target = Vector((0, 0, at(u, 'aim') * height))
        pos = target + d * Vector((math.sin(az) * math.cos(el), -math.cos(az) * math.cos(el), math.sin(el)))
        q = (target - pos).to_track_quat('-Z', 'Y')
        if prev is not None and prev.dot(q) < 0:
            q.negate()
        prev = q
        cam.location, cam.rotation_quaternion = pos, q
        cam.keyframe_insert('location', frame=f)
        cam.keyframe_insert('rotation_quaternion', frame=f)
    for fc in fcurves_of(cam):
        for k in fc.keyframe_points:
            k.interpolation = 'LINEAR'
    return cam


def lens(cam, name):
    """A set's field of view, and the picture moved up for the tall set (a lens shift: no change of perspective)."""
    s = SETS[name]
    cam.data.lens = cam.data.sensor_height / (2 * math.tan(math.radians(s['vfov']) / 2))
    cam.data.shift_x = 0.0
    cam.data.shift_y = -s['up']


def light(scene, coll):
    """build_product's studio lights without its cove: the site shows the product on its own background, so the
    frames are transparent, with the product's shadow caught on an invisible round floor."""
    bp.area('Top', (0, 0.3, 6.5), (3.2, 3.2), 1100, target=(0, 0, 0))
    bp.area('KeyStrip', (-2.0, -4.6, 1.4), (0.35, 5.0), 420, receivers=coll)
    bp.area('LeftSoft', (-4.2, -2.4, 2.0), (1.8, 4.5), 380, receivers=coll)
    bp.area('RimR', (3.4, 2.6, 1.8), (0.5, 4.0), 520, color=(0.92, 0.96, 1.0), receivers=coll)
    bp.area('RimL', (-3.0, 3.0, 2.0), (0.5, 4.0), 300, receivers=coll)
    # Not much wider than the shadow: a wide floor meets the camera at a grazing angle near the horizon, where the
    # catcher's noise drew a faint stripe across the frames. It only catches the shadow: the product neither
    # reflects it nor takes light from it, as on the site, where there is no floor (its edge showed in the paint).
    bpy.ops.mesh.primitive_circle_add(vertices=96, radius=4.5, fill_type='NGON', location=(0, 0, 0))
    floor = bpy.context.active_object
    floor.name = 'ShadowFloor'
    floor.is_shadow_catcher = True
    floor.visible_glossy = floor.visible_diffuse = floor.visible_transmission = False
    w = bpy.data.worlds.new('World')
    scene.world = w
    w.use_nodes = True
    w.node_tree.nodes['Background'].inputs['Color'].default_value = (0.02, 0.02, 0.022, 1)


def render_settings(a, scene):
    bp.setup_render(a.samples, a.wide, 'CPU')
    c = scene.cycles
    if a.product == 'cylinder':
        # Paint, metal and rubber: no glass, so far fewer bounces than build_product's (set for the bottle).
        c.max_bounces, c.diffuse_bounces, c.glossy_bounces, c.transmission_bounces, c.transparent_max_bounces = 8, 3, 4, 2, 4
    c.adaptive_threshold = 0.02
    scene.render.use_persistent_data = True  # keep the scene's acceleration structure between frames
    scene.render.film_transparent = True
    if a.threads > 0:
        scene.render.threads_mode, scene.render.threads = 'FIXED', a.threads
    s = scene.render.image_settings
    s.file_format, s.color_mode, s.quality = 'WEBP', 'RGBA', a.quality


def render_set(a, scene, cam, name, out):
    w, h = map(int, getattr(a, name).split('x'))
    scene.render.resolution_x, scene.render.resolution_y = w, h
    lens(cam, name)
    folder = os.path.join(out, name)
    os.makedirs(folder, exist_ok=True)
    took, done = [], 0
    for f in range(a.frames):
        path = os.path.join(folder, f'{f:04d}.webp')
        if os.path.exists(path) and os.path.getsize(path) > 0:
            continue  # rendered before: kept, so an interrupted run goes on where it stopped
        scene.frame_set(f)
        scene.render.filepath = path
        t0 = time.time()
        bpy.ops.render.render(write_still=True)
        took.append(time.time() - t0)
        done += 1
        print(f'FRAME {name} {f + 1}/{a.frames} {took[-1]:.1f}s', flush=True)
    files = [os.path.join(folder, f'{f:04d}.webp') for f in range(a.frames)]
    return {'size': [w, h], 'path': f'{name}/', 'vfov': SETS[name]['vfov'], 'up': SETS[name]['up'],
            'bytes': sum(os.path.getsize(p) for p in files if os.path.exists(p)),
            'rendered': done, 'secondsPerFrame': round(sum(took) / len(took), 1) if took else None}


def webp_info(path):
    """Width, height and alpha of a WebP file, read from its header (VP8X, or VP8L for lossless)."""
    with open(path, 'rb') as f:
        b = f.read(40)
    if b[:4] != b'RIFF' or b[8:12] != b'WEBP':
        return None
    kind = b[12:16]
    if kind == b'VP8X':
        flags = b[20]
        return 1 + int.from_bytes(b[24:27], 'little'), 1 + int.from_bytes(b[27:30], 'little'), bool(flags & 0x10)
    if kind == b'VP8L':
        bits = int.from_bytes(b[21:25], 'little')
        return 1 + (bits & 0x3FFF), 1 + ((bits >> 14) & 0x3FFF), bool((bits >> 28) & 1)
    if kind == b'VP8 ':
        return int.from_bytes(b[26:28], 'little') & 0x3FFF, int.from_bytes(b[28:30], 'little') & 0x3FFF, False
    return None


def check(a, out, sets):
    """Every frame of every set is there, a WebP of the set's size, with transparency."""
    bad = []
    for name, info in sets.items():
        for f in range(a.frames):
            p = os.path.join(out, name, f'{f:04d}.webp')
            meta = webp_info(p) if os.path.exists(p) else None
            if not meta or list(meta[:2]) != info['size'] or not meta[2]:
                bad.append(f'{name}/{f:04d}.webp: {meta}')
    return bad


def main():
    a = parse()
    out = os.path.abspath(a.out)
    os.makedirs(out, exist_ok=True)
    scene, product, groups, parts, coll, height = build(a)
    cam = animate(a, scene, groups, height)
    light(scene, coll)
    render_settings(a, scene)
    t0 = time.time()
    sets = {name: render_set(a, scene, cam, name, out) for name in a.sets}
    bad = check(a, out, sets)
    manifest = {
        'format': 'studio-film', 'version': 1,
        'generator': f'Blender {bpy.app.version_string}, Cycles', 'script': 'tools/blender/build_film.py',
        'product': a.product, 'color': a.color, 'frames': a.frames, 'ext': 'webp', 'digits': 4,
        'chapters': [{'id': c['id'], 'frame': frame_of(c, a)} for c in CHAPTERS],
        'sets': sets,
        'render': {'samples': a.samples, 'quality': a.quality, 'transparent': True, 'minutes': round((time.time() - t0) / 60, 1)},
        'licence': 'Original work, generated by tools/blender/build_film.py; no third-party models, textures or HDRIs.',
    }
    with open(os.path.join(out, 'film.json'), 'w', encoding='utf-8') as f:
        json.dump(manifest, f, indent=2)
        f.write('\n')
    print('FILM', json.dumps({k: manifest[k] for k in ('frames', 'chapters', 'sets', 'render')}))
    if bad:
        print('CHECK FAILED', len(bad), bad[:5])
        sys.exit(1)
    print('CHECK OK: every frame is a transparent WebP of its set\'s size')


if __name__ == '__main__':
    main()
