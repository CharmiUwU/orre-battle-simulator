"""The pictures of the stages, drawn from the rooms of the player's own disc and from the stages that Spectacle 11n adds. Its own previews show only the
first picture of every material; here a material is mixed as on the console: several pictures one over the other, colours for grey ones (the lava of Mt.
Battle), light that is added (lamps, waterfalls), surfaces with one side."""
import contextlib
import ctypes as ct
import functools
import json
from multiprocessing import get_context
import os
from pathlib import Path
import runpy
import subprocess
import sys
import tempfile
import threading

import numpy as np
from PIL import Image

HERE = Path(__file__).resolve().parent
SPECTACLE = HERE.parents[1] / 'spectacle/builders'
DEEP = 60000                        # the importer walks through the rooms step by step into the depth
FINE = 2                            # drawn so many times as large and then made smaller
WRAP = {'CLAMP': 0, 'REPEAT': 1, 'MIRROR': 2}
LAID = {name: i for i, name in enumerate(('NONE', 'REPLACE', 'MULTIPLY', 'ADD', 'SUBTRACT', 'MIX', 'ALPHA_MASK', 'RGB_MASK'))} | {'PASS': 0}
SHARE = {name: i for i, name in enumerate(('ZERO', 'ONE', 'SRC_COLOR', 'INV_SRC_COLOR', 'SRC_ALPHA', 'INV_SRC_ALPHA'))} | {'DST_ALPHA': 1, 'INV_DST_ALPHA': 0}
BIAS = {'ZERO': 0, 'PLUS_HALF': .5, 'MINUS_HALF': -.5}
SCALE = {'SCALE_1': 1, 'SCALE_2': 2, 'SCALE_4': 4, 'SCALE_HALF': .5}
# numbers of the console: two values of a corner, a value that stands in the corner itself, and the orders for its graphics chip
NORMAL, NORMAL_AND_MORE, DIRECT = 10, 25, 1
QUADS, TRIANGLES, STRIP, FAN, KIND = 0x80, 0x90, 0x98, 0xa0, 0xf8
ALWAYS = 7                          # the test of the opacity that lets everything pass
NEVER = 2                           # so opaque nothing can be
PLAIN = .7                          # the colour of a material that is neither light nor dark under the lamps of a room
MOST = 8                            # layers of one material

previews = runpy.run_path(str(SPECTACLE / 'previews/build.py'))
VIEWS = json.loads((SPECTACLE / 'previews/cameras.json').read_text(encoding='utf8')) | {
    # turned to what makes the place: lamps, the gate of Mt. Battle, the bridge of the ship, the gate of the key lair, the way into the cave, a glass roof,
    # falling lava, the rocks before the sky; at Bell Tower the upper end of a shaft of light stays outside
    '8': {'az': 180, 'h': 1.4, 'look': 1, 'exposure': 1.5}, '19': {'az': 0, 'look': 1.5}, '42': {'az': 90, 'look': 1.3},
    '44': {'az': 5, 'look': 1.3, 'exposure': 1.25}, '47': {'az': 0, 'look': 1.2, 'exposure': 1.25}, '48': {'az': 90, 'look': 1.3, 'exposure': 1.3},
    '50': {'az': 335, 'look': 1.3, 'exposure': 1.15}, '60': {'az': 225, 'look': 1.3}, '77': {'az': 0, 'look': 1, 'fov': 50},
}


class Layer(ct.Structure):
    _fields_ = [('texels', ct.c_void_p), *((name, ct.c_int32) for name in ('w', 'h', 'wrap_s', 'wrap_t', 'colour', 'alpha')), ('part', ct.c_float)]


class View(ct.Structure):
    _fields_ = [('picture', ct.c_void_p), ('depth', ct.c_void_p), ('w', ct.c_int32), ('h', ct.c_int32), ('focal', ct.c_float)]


class Surface(ct.Structure):
    _fields_ = [('layers', ct.POINTER(Layer)), *((name, ct.c_int32) for name in ('count', 'lit', 'source', 'target', 'side')),
                ('least', ct.c_float), ('firm', ct.c_float)]


def entry(given, texels):
    """what goes into one place of a combiner: the picture's colour or opacity, or a value of the disc"""
    name = given.source.name
    if name == 'TEXTURE_COLOR':
        return texels[:, :3]
    if name == 'TEXTURE_ALPHA':
        return texels[:, 3:]
    if name in ('ZERO', 'HALF', 'ONE'):
        return {'ZERO': 0., 'HALF': .5, 'ONE': 1.}[name]
    value = given.value or (0., 0., 0., 1.)
    return np.array(value[:3] if given.channel == 'RGB' else value['RGBA'.index((given.channel or 'A')[0])], np.float32)


def combined(stage, texels):
    """what a combiner of the disc makes of a picture"""
    a, b, c, d = (entry(given, texels) for given in (stage.input_a, stage.input_b, stage.input_c, stage.input_d))
    mixed = a + (b - a) * c
    return np.clip(((d - mixed if stage.operation.name == 'SUBTRACT' else d + mixed) + BIAS[stage.bias.name]) * SCALE[stage.scale.name], 0, 1)


def coloured(layer, known):
    """the texels of a layer, as its combiner colours them; known: those of the layers before it"""
    key = layer.image.image_id, layer.image.palette_id, repr(layer.combiner)
    if key not in known:
        texels = np.frombuffer(bytes(layer.image.pixels), np.uint8).reshape(-1, 4)
        if layer.combiner:
            given = texels.astype(np.float32) / 255
            out = given.copy()
            for part, stage in ((slice(0, 3), layer.combiner.color), (slice(3, 4), layer.combiner.alpha)):
                if stage:
                    out[:, part] = combined(stage, given)
            texels = (out * 255 + .5).astype(np.uint8)
        known[key] = texels
    return known[key]


def mirrored(layer):
    return layer.coord_type.name == 'REFLECTION'


def places(layer, mesh, index, facing):
    """where the corners lie in the picture of a layer: as the mesh says, or for a mirrored one as they face the camera"""
    uv = facing if mirrored(layer) else values_at(mesh.uv_layers[layer.uv_index].uvs, mesh, index, (0., 0.))
    uv = np.nan_to_num(uv) * (layer.repeat_s or 1, layer.repeat_t or 1)
    turn = layer.rotation[2]
    uv = (uv - layer.translation[:2]) @ np.array([[np.cos(turn), -np.sin(turn)], [np.sin(turn), np.cos(turn)]])
    return uv / [scale or 1 for scale in layer.scale[:2]]


def values_at(values, mesh, index, usual):
    """the values of the corners, which a mesh keeps for its points or for its corners"""
    return np.array(previews['layer'](values, index, len(mesh.vertices), usual), np.float32)


def colours(mesh, material, index):
    """red, green, blue and how opaque the corners are, before any picture"""
    rgba = values_at(mesh.color_layers[0].colors if mesh.color_layers else None, mesh, index, (1., 1., 1., 1.))
    if material.color_source.name == 'MATERIAL' or not mesh.color_layers:
        rgba[:, :3] = np.minimum(1, np.array(material.diffuse_color[:3]) / (PLAIN if material.lighting.name == 'LIT' else 1))
    if material.alpha_source.name == 'MATERIAL':
        rgba[:, 3] = 1
    if material.alpha_source.name != 'VERTEX':
        rgba[:, 3] *= material.alpha
    return rgba


def mixing(material, mesh, known):
    """the layers of a material that are seen, and the same for what draws"""
    seen = [layer for layer in material.texture_layers if layer.image and not layer.is_bump and (mirrored(layer) or layer.uv_index < len(mesh.uv_layers))
            and layer.lightmap_channel.name not in ('SPECULAR', 'SHADOW')][:MOST]
    return seen, (Layer * MOST)(*(
        Layer(coloured(layer, known).ctypes.data, layer.image.width, layer.image.height, WRAP[layer.wrap_s.name], WRAP[layer.wrap_t.name],
              LAID[layer.color_blend.name], LAID[layer.alpha_blend.name], layer.blend_factor) for layer in seen))


def surface(material, mesh, layers, count):
    """how a mesh goes onto the picture"""
    how, clear = material.fragment_blending, material.is_translucent
    shares = (how.source_factor.name, how.dest_factor.name) if how else ('SRC_ALPHA', 'INV_SRC_ALPHA') if clear else ('ONE', 'ZERO')
    if clear:
        least, firm = 1 / 255, NEVER if shares[1] == 'ONE' else .5
    else:
        least, firm = .5 if how and {how.alpha_test_threshold_0, how.alpha_test_threshold_1} != {ALWAYS} else 0, 0
    return Surface(layers, count, material.lighting.name == 'LIT', *(SHARE[name] for name in shares), mesh.cull_front - mesh.cull_back, least, firm)


def surfaces(scenes, eye, matrix, known):
    """(is it drawn after the solid ones, its corners as the camera sees them, Surface) for every mesh; known: keeps the pictures"""
    for model, mesh in ((model, mesh) for scene in scenes for model in scene.models for mesh in model.meshes):
        index = np.array([i for face in mesh.faces for i in face], np.int32)
        starts = np.cumsum([0, *map(len, mesh.faces)])
        corners = np.array([(s, s + i, s + i + 1) for s, face in zip(starts, mesh.faces) for i in range(1, len(face) - 1)], np.int32).reshape(-1)
        if mesh.is_hidden or not mesh.material or not len(corners):
            continue
        xyz, normals = np.array(mesh.vertices, np.float32)[index] * 10, values_at(mesh.normals, mesh, index, (0., 1., 0.))
        if mesh.bone_weights is None and mesh.parent_bone_index is not None:
            world = np.array(model.bones[mesh.parent_bone_index].world_matrix, np.float32)
            xyz, normals = xyz @ world[:3, :3].T + world[:3, 3], normals @ world[:3, :3].T
        normals = normals @ matrix
        facing = normals[:, :2] / np.maximum(np.linalg.norm(normals, axis=1, keepdims=True), 1e-6) / 2 + .5
        seen, layers = mixing(mesh.material, mesh, known)
        values = np.c_[(xyz - eye) @ matrix, colours(mesh, mesh.material, index), *(places(layer, mesh, index, facing) for layer in seen)]
        yield mesh.material.is_translucent, np.ascontiguousarray(values[corners], np.float32), surface(mesh.material, mesh, layers, len(seen))


def picture(draw, scenes, options):
    """the view of Spectacle's preview, with all layers of the materials"""
    eye, matrix, focal = previews['camera'](list(previews['scene'](scenes)), options)
    w, h = previews['width'] * FINE, previews['height'] * FINE
    frame = np.zeros((h, w, 3), np.float32)                         # black where a room has neither wall nor sky, as in the game
    depth = np.zeros((h, w), np.float32)
    view = View(frame.ctypes.data, depth.ctypes.data, w, h, focal * FINE)
    known = {}
    for _, corners, how in sorted(surfaces(scenes, eye, matrix, known), key=lambda one: one[0]):
        draw(ct.byref(view), ct.byref(how), corners.ctypes.data, len(corners) // 3)
    small = frame.reshape(h // FINE, FINE, w // FINE, FINE, 3).mean((1, 3)) * options.get('exposure', 1)
    return Image.fromarray((small.clip(0, 1) * 255 + .5).astype(np.uint8))


def compiled(folder):
    library = Path(folder) / 'stage.dylib'
    subprocess.run(['clang', '-O3', '-std=c11', '-dynamiclib', HERE / 'stage.c', '-o', library], check=True)
    return library


def opened(library):
    """draw() of stage.c"""
    drawer = ct.CDLL(str(library)).draw
    drawer.argtypes, drawer.restype = [ct.c_void_p, ct.c_void_p, ct.c_void_p, ct.c_int32], None
    return drawer


def prepare(job):
    """(launcher, importer, library) for load(). The importer, which reads the rooms, is the one that Spectacle 11n has used; without it the launcher's
    script fetches the same again."""
    launcher, used = Path(job['launcher']) / 'scripts/3ds2pkx', Path(job['cache']) / 'pbr-tools'
    sys.path.append(str(launcher))
    import make_models
    pins = json.loads((launcher / 'downloads.json').read_text(encoding='utf8'))
    return launcher, make_models.addon(pins, str(used if used.is_dir() else job['parts'])), compiled(job['parts'])


def load(launcher, importer, library):
    """for every process that draws"""
    global reader, drawer
    sys.path[:0] = [str(launcher / 'stubs'), str(importer), str(SPECTACLE / 'rooms')]
    sys.modules.pop('sitecustomize', None)
    import sitecustomize                                            # stands in for the parts of Blender that the importer asks for
    import hsd_survey
    from shared.Nodes.Classes.Mesh.PObject import PObject
    PObject.read_geometry = in_blocks(PObject.read_geometry)
    sys.setrecursionlimit(DEEP)
    reader, drawer = hsd_survey.load, opened(library)


def corners_of(mesh, parser):
    """(the corners of a mesh as rows of bytes, its triangles) out of the list for the console's graphics chip"""
    wide = sum(parser.getTypeLength(value.getFormat()) for value in mesh.vertex_list.vertices)
    orders = parser.read_chunk(mesh.display_list_chunk_count * mesh.display_list_chunk_size, mesh.display_list_address, parser._startOffset(True))
    corners, triangles, at, total = [np.empty((0, wide), np.uint8)], [np.empty((0, 3), np.int64)], 0, 0
    while at + 3 <= len(orders) and orders[at]:
        many, step = int.from_bytes(orders[at + 1:at + 3], 'big'), np.arange(0xffff)[:, None]
        made = {QUADS: (step[:many // 4] * 4 + [[3, 2, 1, 3, 1, 0]]).reshape(-1, 3), TRIANGLES: step[:many // 3] * 3 + [[0, 2, 1]],
                STRIP: step[:max(many - 2, 0)] + np.where(step[:max(many - 2, 0)] % 2, [[0, 1, 2]], [[1, 0, 2]]),
                FAN: step[:max(many - 2, 0)] * [[0, 1, 1]] + [[0, 2, 1]]}.get(orders[at] & KIND)
        if made is not None:
            triangles.append(made + total)
        corners.append(np.frombuffer(orders, np.uint8, many * wide, at + 3).reshape(many, wide))
        at, total = at + 3 + many * wide, total + many
    return np.concatenate(corners), np.concatenate(triangles)


def in_blocks(read):
    """the importer's read_geometry() for a mesh whose corners are places in lists, a whole list at a time instead of number by number. The importer also
    takes the values of a corner in the order in which a mesh names them; the console has one order for all: place, normal, colours, pictures."""
    def geometry(mesh, parser):
        values = mesh.vertex_list.vertices
        values.sort(key=lambda value: NORMAL if value.attribute == NORMAL_AND_MORE else value.attribute)
        if any(value.getFormat() not in ('uchar', 'ushort') or value.attribute_type == DIRECT for value in values):
            return read(mesh, parser)
        corners, triangles = corners_of(mesh, parser)
        sources, faces, at = [], [], 0
        for value in values:
            wide = parser.getTypeLength(value.getFormat())
            used, places = np.unique(corners[:, at:at + wide] @ (256 ** np.arange(wide)[::-1]), return_inverse=True)
            sources.append(mesh.read_vertex_data(parser, value, used.tolist()))
            faces.append(places[triangles].tolist())
            at += wide
        return sources, faces, []
    return geometry


def draw(out, room):
    """the picture of one room: (its row, the name of its file, its bytes)"""
    row, name, data = room
    with tempfile.TemporaryDirectory() as folder:
        path = Path(folder) / name
        path.write_bytes(data)
        with open(os.devnull, 'w') as silent, contextlib.redirect_stdout(silent):
            scenes = reader(str(path))
    picture(drawer, scenes, VIEWS.get(str(row), {})).save(Path(out) / f'{row:02d}.jpg', quality=88, subsampling=0)
    return row


def build(job, out):
    """draw all stages into the folder out; how many"""
    count, ahead = 0, threading.Semaphore(2 * int(job['jobs']))     # the rooms are large: only a few are read before their turn

    def rooms():
        for room in previews['rooms']['archives']({'xd': job['xd'], 'packs': ['stadiums'], 'mods': str(Path(job['kit']) / 'mods')}):
            ahead.acquire()
            yield room
    with get_context('spawn').Pool(int(job['jobs']), load, prepare(job)) as pool:
        for count, _ in enumerate(pool.imap_unordered(functools.partial(draw, str(out)), rooms()), 1):
            ahead.release()
    return count
