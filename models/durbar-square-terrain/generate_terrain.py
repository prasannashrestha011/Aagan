"""Build the Kathmandu Durbar Square terrain in Blender's background mode."""
import argparse
from collections import Counter
from math import ceil, cos, exp, floor, hypot, radians, sin
from pathlib import Path
from random import Random
import sys

import bpy
from mathutils import Quaternion, Vector
import numpy as np


NAME = "Durbar_Square_Terrain"
CLAY = ("975d44", "a16850", "ab775a", "8b5645", "9b7259", "ae795e", "805945")
STONE = ("877d6f", "7e766b", "958979", "a29585", "716d62", "8d8277")
BED = ("786658", "796b5e", "6e5c4e")
BASE = ("594940", "65544a", "6b5950")
WOOD = ("473229", "4e3528", "3c2b23")
LIME = ("b2a48d", "c3b59f", "b6a892")
REGIONS = [(-64, 34, -34, 52), (34, 72, -14, 46), (34, 128, -44, -14)]
MAJU = (-10.8, 33.2)
TRAILOKYA = (0.0, 0.0)
KASTHAMANDAP = (-49.3, -3.3)
KUMARI = (23.7, -21.1)
GADDI = (51.3, 10.0)
GADDI_DABALI = (29.0, 10.5)
PAVERS = (0.246, 0.124)
FLAGS = (0.64, 0.34)
rng = Random(5847)


def linear(hex_color):
    values = [int(hex_color[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple(v / 12.92 if v < 0.04045 else ((v + 0.055) / 1.055) ** 2.4 for v in values)


def tone(palette, factor=1.0):
    return tuple(c * factor for c in linear(rng.choice(palette)))


def blend(a, b, weight):
    return tuple(x + (y - x) * weight for x, y in zip(a, b))


def grade(x, y):
    """Gently pitched base with a shallow runnel at the palace edge."""
    runnel = exp(-((y + 13.7) / 0.42) ** 2) * min(1, max(0, (x - 35) / 7))
    hollow = exp(-((x - 22) / 4.0) ** 2 - ((y + 8) / 2.2) ** 2)
    return -0.0018 * x + 0.0020 * y + 0.017 * sin(x * 0.12 + y * 0.17) - 0.028 * runnel - 0.018 * hollow


def collection(name):
    result = bpy.data.collections.new(name)
    bpy.context.scene.collection.children.link(result)
    return result


def noise_field(random, size, cells):
    grid = random.random((cells, cells), dtype=np.float32)
    coord = np.arange(size) * (cells / size)
    lo = coord.astype(int)
    hi = (lo + 1) % cells
    t = coord - lo
    t = t * t * (3 - 2 * t)
    row0 = grid[np.ix_(lo, lo)] * (1 - t) + grid[np.ix_(lo, hi)] * t
    row1 = grid[np.ix_(hi, lo)] * (1 - t) + grid[np.ix_(hi, hi)] * t
    return row0 * (1 - t[:, None]) + row1 * t[:, None]


def packed_image(name, rgb, data=False):
    size = rgb.shape[0]
    img = bpy.data.images.new(name, size, size, alpha=False)
    img.colorspace_settings.name = "Non-Color" if data else "sRGB"
    rgba = np.ones((size, size, 4), dtype=np.float32)
    rgba[:, :, :3] = rgb
    img.pixels.foreach_set(rgba.ravel())
    img.pack()
    return img


def weathered_material(name, seed, grain, roughness, display):
    """Packed maps and vertex tints use the same PBR channels in Blender and glTF."""
    random = np.random.default_rng(seed)
    size = 512
    broad, mottle, sand, grit = (noise_field(random, size, n) for n in (5, 19, 83, 233))
    pits = np.maximum(0, 0.28 - sand) ** 2 * 8.0
    height = 0.45 * mottle + 0.26 * sand + 0.10 * grit - pits
    dx = (np.roll(height, -1, 1) - np.roll(height, 1, 1)) * grain
    dy = (np.roll(height, -1, 0) - np.roll(height, 1, 0)) * grain
    norm = np.sqrt(1 + dx * dx + dy * dy)
    normal = packed_image(name + " • Normal", np.stack((-dx / norm, -dy / norm, 1 / norm), -1) * 0.5 + 0.5, True)
    value = np.clip(0.80 + 0.15 * broad + 0.09 * mottle + 0.025 * grit - 0.13 * pits, 0, 1)
    albedo = packed_image(name + " • Patina", value[:, :, None])
    rough = np.clip(roughness + 0.20 * (broad - 0.5) + 0.12 * (sand - 0.5), 0, 1)
    orm = packed_image(name + " • Roughness", np.stack((np.ones_like(rough), rough, np.zeros_like(rough)), -1), True)

    mat = bpy.data.materials.new(name)
    mat.diffuse_color = (*linear(display), 1)
    mat.use_nodes = True
    nodes, links = mat.node_tree.nodes, mat.node_tree.links
    bsdf = nodes.get("Principled BSDF")
    bsdf.location = (440, 130)
    nodes.get("Material Output").location = (770, 130)
    tint = nodes.new("ShaderNodeVertexColor")
    tint.layer_name = "SurfaceTint"
    tint.location = (-360, 350)
    multiply = nodes.new("ShaderNodeMix")
    multiply.data_type = "RGBA"
    multiply.blend_type = "MULTIPLY"
    multiply.inputs["Factor"].default_value = 1
    multiply.location = (170, 290)
    links.new(tint.outputs["Color"], next(s for s in multiply.inputs if s.identifier == "A_Color"))
    links.new(next(s for s in multiply.outputs if s.identifier == "Result_Color"), bsdf.inputs["Base Color"])

    color_tex, normal_tex, rough_tex = (nodes.new("ShaderNodeTexImage") for _ in range(3))
    for node, img, y in zip((color_tex, normal_tex, rough_tex), (albedo, normal, orm), (100, -180, -470)):
        node.image = img
        node.location = (-390, y)
    links.new(color_tex.outputs["Color"], next(s for s in multiply.inputs if s.identifier == "B_Color"))

    normal_map = nodes.new("ShaderNodeNormalMap")
    normal_map.location = (170, -80)
    normal_map.inputs["Strength"].default_value = 0.73
    links.new(normal_tex.outputs["Color"], normal_map.inputs["Color"])
    links.new(normal_map.outputs["Normal"], bsdf.inputs["Normal"])
    separate = nodes.new("ShaderNodeSeparateColor")
    separate.location = (170, -390)
    links.new(rough_tex.outputs["Color"], separate.inputs["Color"])
    links.new(separate.outputs["Green"], bsdf.inputs["Roughness"])
    return mat


class Batch:
    def __init__(self):
        self.verts = []
        self.faces = []
        self.colors = []

    def block(self, x0, x1, y0, y1, top, bottom, color, bevel=0, chip=0, yaw=0):
        """Append a closed slab, with an optional worn top edge and clipped corner."""
        w, d = x1 - x0, y1 - y0
        bevel = min(bevel, w / 8, d / 8, (top - bottom) / 3) if isinstance(top, (int, float)) else min(bevel, w / 8, d / 8)
        outline = [(x0, y0), (x1, y0), (x1, y1), (x0, y1)]
        if chip:
            chip = min(chip, w / 4, d / 4)
            outline = [(x0 + chip, y0), (x1, y0), (x1, y1), (x0, y1), (x0, y0 + chip)]
        cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
        low = len(self.verts)
        n = len(outline)
        rings = [(0, bottom, 0.77), (0, top, 0.93)]
        if bevel:
            rings = [(0, bottom, 0.77), (0, top, 0.88), (bevel, top, 1.0)]
        for idx, (inset, level, shade) in enumerate(rings):
            for px, py in outline:
                dx = (px - cx) * (1 - 2 * inset / w)
                dy = (py - cy) * (1 - 2 * inset / d)
                x = cx + dx * cos(yaw) - dy * sin(yaw)
                y = cy + dx * sin(yaw) + dy * cos(yaw)
                z = level(x, y) if callable(level) else level
                self.verts.append((x, y, z - (bevel if bevel and idx == 1 else 0)))
                tint = shade * (1 + (dx / w + 0.7 * dy / d) * 0.07)
                self.colors.append((*[c * tint for c in color], 1))
        self.faces.append(tuple(range(low + n - 1, low - 1, -1)))
        high = low + n * (len(rings) - 1)
        self.faces.append(tuple(range(high, high + n)))
        for ring in range(len(rings) - 1):
            offset = low + ring * n
            for i in range(n):
                a, b = offset + i, offset + (i + 1) % n
                self.faces.append((a, b, b + n, a + n))

    def object(self, name, group, material, tex_size=0.62):
        if not self.faces:
            return None
        coords = np.asarray(self.verts, dtype=np.float32)
        origin = (coords.min(axis=0) + coords.max(axis=0)) * 0.5
        mesh = bpy.data.meshes.new(name)
        mesh.from_pydata(coords - origin, [], self.faces)
        mesh.update()
        mesh.materials.append(material)
        attribute = mesh.color_attributes.new(name="SurfaceTint", type="BYTE_COLOR", domain="POINT")
        attribute.data.foreach_set("color", np.asarray(self.colors, dtype=np.float32).ravel())

        loop_verts = np.empty(len(mesh.loops), dtype=np.int32)
        mesh.loops.foreach_get("vertex_index", loop_verts)
        xyz = coords[loop_verts]
        normals = np.empty(len(mesh.polygons) * 3, dtype=np.float32)
        mesh.polygons.foreach_get("normal", normals)
        sizes = np.empty(len(mesh.polygons), dtype=np.int32)
        mesh.polygons.foreach_get("loop_total", sizes)
        axes = np.repeat(np.argmax(np.abs(normals.reshape(-1, 3)), axis=1), sizes)
        uv = xyz[:, :2].copy()
        uv[axes == 0, 0] = xyz[axes == 0, 1]
        uv[axes != 2, 1] = xyz[axes != 2, 2]
        mesh.uv_layers.new(name="MasonryUV").uv.foreach_set("vector", (uv / tex_size).ravel())
        obj = bpy.data.objects.new(name, mesh)
        obj.location = origin
        group.objects.link(obj)
        return obj


def ground_mesh(group, bedding):
    batch = Batch()
    lookup = {}
    edge_uses = Counter()
    for x0, x1, y0, y1 in REGIONS:
        for y in range(y0, y1, 2):
            for x in range(x0, x1, 2):
                face = []
                for px, py in ((x, y), (x + 2, y), (x + 2, y + 2), (x, y + 2)):
                    if (px, py) not in lookup:
                        lookup[px, py] = len(batch.verts)
                        batch.verts.append((px, py, grade(px, py) - 0.016))
                        batch.colors.append((*tone(BED, 0.93 + 0.10 * cos(px * 0.61 + py * 0.22)), 1))
                    face.append(lookup[px, py])
                batch.faces.append(face)
                edge_uses.update(zip(face, face[1:] + face[:1]))
    ground = batch.object("ground_main • joint bedding", group, bedding, 1.2)

    cut = Batch()
    boundary = [(a, b) for a, b in edge_uses if (b, a) not in edge_uses]
    above = {}
    below = {}
    for a, b in boundary:
        for index in (a, b):
            if index not in below:
                x, y, z = batch.verts[index]
                above[index] = len(cut.verts)
                cut.verts.append((x, y, z))
                cut.colors.append((*linear(BASE[1]), 1))
                below[index] = len(cut.verts)
                cut.verts.append((x, y, -0.92))
                cut.colors.append((*linear(BASE[0]), 1))
        cut.faces.append((above[b], above[a], below[a], below[b]))
    next_edge = dict(boundary)
    start = boundary[0][0]
    loop = [below[start]]
    vertex = next_edge[start]
    while vertex != start:
        loop.append(below[vertex])
        vertex = next_edge[vertex]
    assert len(loop) == len(boundary)
    cut.faces.append(tuple(reversed(loop)))
    cut.object("terrain_edges • section cut", group, bedding, 1.4)
    return ground


def inside(x, y, rect):
    x0, x1, y0, y1 = rect
    return x0 <= x <= x1 and y0 <= y <= y1


def footprint(center, w, d):
    x, y = center
    return (x - w / 2, x + w / 2, y - d / 2, y + d / 2)


def surface_color(x, y, palette, repair, stone):
    brightness = 0.96 + 0.08 * sin(0.81 * x + 0.46 * y) * cos(0.48 * y)
    brightness += 0.075 * sin(2.42 * x - 1.62 * y) * sin(y * 2.13)
    color = tone(palette, brightness * rng.uniform(0.88, 1.13))
    if stone:
        color = blend(color, linear("8a8071"), 0.34)
    track = exp(-((y + 9.3 + 2.1 * sin(x / 12)) / 2.6) ** 2)
    deposits = max(0, sin(x * 0.43 - y * 0.81) * cos(x * 0.81 + y * 0.37))
    dust = 0.06 + 0.25 * track + 0.18 * deposits
    if repair:
        return blend(color, linear("b98568"), 0.46)
    return blend(color, linear("a69a87" if stone else "b09075"), dust)


def lay(batch, rect, palette, pitch, top=grade, exclusions=(), rotate=False, repair=False, chunk=None):
    """Staggered rows clipped to the zone edges with separate geometry for every tile."""
    x0, x1, y0, y1 = rect
    u0_limit, u1_limit, v0_limit, v1_limit = chunk or rect
    if rotate:
        x0, x1, y0, y1 = y0, y1, x0, x1
        u0_limit, u1_limit, v0_limit, v1_limit = v0_limit, v1_limit, u0_limit, u1_limit
    length, width = pitch
    stone = pitch == FLAGS
    count = 0
    for row in range(floor(v0_limit / width), ceil(v1_limit / width)):
        v0, v1 = max(y0, row * width), min(y1, (row + 1) * width)
        phase = (row % 2) * length / 2 + 0.0017 * sin(row * 0.51)
        for col in range(floor((u0_limit - phase) / length), ceil((u1_limit - phase) / length)):
            u0 = max(x0, col * length + phase)
            u1 = min(x1, (col + 1) * length + phase)
            if min(u1 - u0, v1 - v0) < 0.016:
                continue
            if not (u0_limit <= (u0 + u1) / 2 < u1_limit and v0_limit <= (v0 + v1) / 2 < v1_limit):
                continue
            a, b, c, d = (v0, v1, u0, u1) if rotate else (u0, u1, v0, v1)
            x, y = (a + b) / 2, (c + d) / 2
            if any(inside(x, y, r) for r in exclusions):
                continue
            repaired = repair and (
                ((x - 18) / 1.9) ** 2 + ((y + 5.5) / 1.18) ** 2 < 1 + 0.22 * sin(8 * y + 5 * x)
                or ((x - 91) / 4.1) ** 2 + ((y + 24) / 2.8) ** 2 < 1 + 0.16 * sin(4 * y)
            )
            gap = rng.uniform(0.0020, 0.0042) * (1.32 if stone else 1.0)
            if repaired:
                gap *= 0.69
            # shortcut: full bevels are concentrated along the camera routes, add them elsewhere for new close-ups.
            detailed = (hypot(x - 14, y + 8) < 23 or hypot(x - 60, y + 25) < 11
                        or hypot(x + 11, y - 19) < 9)
            bevel = rng.uniform(0.0022, 0.0063) if detailed else 0
            chip = rng.uniform(0.008, 0.027) if detailed and rng.random() < 0.068 else 0
            z = (top(x, y) if callable(top) else top) + rng.uniform(-0.003, 0.003)
            yaw = rng.uniform(-0.019, 0.019) if detailed else 0
            tilt_x, tilt_y = (rng.uniform(-0.021, 0.021) for _ in range(2)) if detailed else (0, 0)
            surface = (lambda px, py: z + tilt_x * (px - x) + tilt_y * (py - y)) if detailed else z
            batch.block(a + gap, b - gap, c + gap, d - gap, surface, z - 0.043,
                        surface_color(x, y, palette, repaired, stone), bevel, chip, yaw)
            count += 1
    return count


def band(batch, center, w, d, thickness, top, color):
    x, y = center
    batch.block(*footprint((x, y), w, d), top, top - thickness, color, min(0.018, thickness / 6))


def face_courses(batch, center, w, d, z0, z1):
    """Show narrow horizontal brick courses and irregular joints on the visible risers."""
    x, y = center
    courses = max(1, round((z1 - z0) / 0.077))
    rise = (z1 - z0) / courses
    for row in range(courses):
        top = z0 + (row + 1) * rise - 0.0025
        for along_x, length, depth in ((True, w, d), (False, d - 0.09, w)):
            pitch = 0.241
            start = -length / 2
            shift = (row % 2) * pitch / 2
            for i in range(-1, ceil(length / pitch)):
                lo = max(start, start + i * pitch + shift) + 0.0025
                hi = min(-start, start + (i + 1) * pitch + shift) - 0.0025
                if hi - lo < 0.017:
                    continue
                for side in (-1, 1):
                    edge = side * (depth / 2 - 0.007)
                    rect = ((x + lo, x + hi, y + edge - 0.025, y + edge + 0.025) if along_x else
                            (x + edge - 0.025, x + edge + 0.025, y + lo, y + hi))
                    batch.block(*rect, top + rng.uniform(-0.001, 0.001), top - rise + 0.0055,
                                tone(CLAY, rng.uniform(0.77, 0.99)), 0.004)


def stone_trim(batch, center, w, d, top, thickness=0.095, width=0.16):
    x, y = center
    for along_x, length, depth in ((True, w, d), (False, d - 2 * width, w)):
        count = max(1, round(length / 0.68))
        for i in range(count):
            lo = -length / 2 + i * length / count + 0.005
            hi = -length / 2 + (i + 1) * length / count - 0.005
            for side in (-1, 1):
                edge = side * (depth / 2 - width / 2)
                rect = ((x + lo, x + hi, y + edge - width / 2, y + edge + width / 2) if along_x else
                        (x + edge - width / 2, x + edge + width / 2, y + lo, y + hi))
                batch.block(*rect, top + rng.uniform(-0.004, 0.004), top - thickness, tone(STONE), 0.01)


def tiered_base(name, group, center, w, d, levels, height, top_width, facing, mats):
    x, y = center
    soil = grade(x, y)
    clay, stone = mats
    core, face, trim, steps, treads = Batch(), Batch(), Batch(), Batch(), Batch()
    riser = height / levels
    inset = (w - top_width) / (2 * max(1, levels - 1))
    for i in range(levels):
        wi, di = w - 2 * i * inset, d - 2 * i * inset
        low = soil + i * riser
        top = low + riser
        band(core, center, wi - 0.05, di - 0.05, riser + (0.28 if i == 0 else 0.02), top - 0.022, tone(BED, 0.84))
        face_courses(face, center, wi, di, low - (0.10 if i == 0 else 0), top - 0.075)
        stone_trim(trim, center, wi + 0.05, di + 0.05, top + 0.005)
        covered = (footprint(center, wi - 2 * inset - 0.15, di - 2 * inset - 0.15),) if i + 1 < levels else ()
        lay(treads, footprint(center, wi - 0.24, di - 0.24), CLAY, (0.285, 0.145),
            top=top - 0.009, exclusions=covered, rotate=i % 2 == 0)
        for sx in (-1, 1):
            for sy in (-1, 1):
                trim.block(*footprint((x + sx * (wi / 2 - 0.15), y + sy * (di / 2 - 0.15)), 0.32, 0.32),
                           top - 0.09, low - 0.012, tone(STONE, 0.87), 0.014)

        if facing and i == 0:
            outer = w / 2 + 1.8
            reach = outer - top_width / 2
            count = round(height / 0.18)
            for step in range(count):
                dist = outer - step * reach / count
                z = soil + (step + 1) * height / count
                a, b = sorted((x + facing * dist, x + facing * (dist - reach / count - 0.034)))
                core.block(a, b, y - 1.01, y + 1.01, z - 0.10, soil - 0.18, tone(CLAY, 0.81), 0.01)
                for column in range(5):
                    lo = y - 1.05 + column * 0.42
                    steps.block(a, b, lo + 0.003, lo + 0.417, z, z - 0.14, tone(STONE), 0.012,
                                0.024 if rng.random() < 0.12 else 0)

    for suffix, batch, mat in (("terraces", core, clay), ("brick risers", face, clay),
                                ("terrace paving", treads, clay), ("stone nosings", trim, stone),
                                ("access steps", steps, stone)):
        batch.object(f"{name} • {suffix}", group, mat)
    return soil + height


def plinth_sockets(name, group, center, width, z, mat):
    batch = Batch()
    x, y = center
    for i in (-1, 0, 1):
        for j in (-1, 0, 1):
            if max(abs(i), abs(j)) == 1:
                band(batch, (x + i * width / 2, y + j * width / 2), 0.46, 0.46, 0.14, z + 0.135, tone(STONE, 0.90))
    batch.object(name + " • column seats", group, mat)


def wall_edge(name, group, center, w, d, height, door, mats, facing="N"):
    clay, stone, timber, plaster = mats
    x, y = center
    z = grade(x, y)
    core, face, trim, threshold, floor_flags = Batch(), Batch(), Batch(), Batch(), Batch()
    band(trim, center, w + 0.17, d + 0.20, 0.33, z + 0.17, tone(STONE, 0.84))
    lay(floor_flags, footprint(center, w - 0.08, d - 0.08), STONE, FLAGS, top=z + 0.187)
    front = y + d / 2 - 0.35
    for segment in (-1, 1):
        width = (w - door) / 2
        cx = x + segment * (door + width) / 2
        band(core, (cx, front), width - 0.035, 0.67, height - 0.13, z + height, tone(LIME if plaster else BED, 0.91))
        if plaster:
            band(trim, (cx, front), width, 0.80, 0.15, z + 0.56, tone(STONE, 0.92))
            for pi in range(3):
                pilaster = cx + (pi - 1) * width * 0.34
                band(core, (pilaster, front + 0.32), 0.55, 0.31, height - 0.57, z + height - 0.02, tone(LIME))
                band(trim, (pilaster, front + 0.33), 0.69, 0.42, 0.18, z + 0.70, tone(STONE))
        else:
            face_courses(face, (cx, front), width, 0.70, z + 0.19, z + height - 0.115)
        band(trim, (cx, front), width + 0.03, 0.81, 0.115, z + height + 0.006, tone(STONE))
        side = (x + segment * (w / 2 - 0.34), front - 1.9)
        band(core, side, 0.65, 3.3, height - 0.13, z + height, tone(LIME if plaster else BED, 0.91))
        if not plaster:
            face_courses(face, side, 0.69, 3.33, z + 0.19, z + height - 0.115)
        band(trim, side, 0.78, 3.37, 0.115, z + height + 0.005, tone(STONE))
    for i in range(3):
        band(trim, (x, y + d / 2 + 0.56 - i * 0.25), door + 0.46 - i * 0.12,
             0.44, (i + 1) * 0.135 + 0.14, z + (i + 1) * 0.135, tone(STONE))
    band(trim, (x, front + 0.03), door + 0.09, 1.08, 0.25, z + 0.402, tone(STONE))
    for sign in (-1, 1):
        px = x + sign * door * 0.48
        band(threshold, (px, front + 0.21), 0.23, 0.50, height - 0.40, z + height, tone(WOOD))
        band(trim, (px, front + 0.21), 0.32, 0.56, 0.16, z + 0.55, tone(STONE, 0.9))
    for suffix, batch, mat in (("wall mass", core, plaster or clay), ("brick courses", face, clay),
                               ("thresholds and coping", trim, stone), ("doorway posts", threshold, timber),
                               ("flagstone floor", floor_flags, stone)):
        if facing == "W":
            batch.verts = [(x - (vy - y), y + (vx - x), vz) for vx, vy, vz in batch.verts]
        elif facing == "S":
            batch.verts = [(2 * x - vx, 2 * y - vy, vz) for vx, vy, vz in batch.verts]
        batch.object(name + " • " + suffix, group, mat)


def point_at(obj, target):
    obj.rotation_euler = (Vector(target) - obj.location).to_track_quat("-Z", "Y").to_euler()


def add_camera(group, name, position, target, lens, ortho=None):
    data = bpy.data.cameras.new(name)
    data.lens = lens
    data.clip_end = 700
    data.clip_start = 0.035
    if ortho:
        data.type = "ORTHO"
        data.ortho_scale = ortho
    obj = bpy.data.objects.new(name, data)
    group.objects.link(obj)
    obj.location = position
    point_at(obj, target)
    return obj


def lighting(group):
    scene = bpy.context.scene
    world = bpy.data.worlds.new("Hazy afternoon")
    world.use_nodes = True
    nodes, links = world.node_tree.nodes, world.node_tree.links
    fill = nodes.get("Background")
    fill.inputs["Color"].default_value = (0.62, 0.73, 0.91, 1)
    fill.inputs["Strength"].default_value = 0.63
    backdrop = nodes.new("ShaderNodeBackground")
    horizon = nodes.new("ShaderNodeValToRGB")
    horizon.color_ramp.elements[0].color = (*linear("c2c7c0"), 1)
    horizon.color_ramp.elements[1].color = (*linear("9baaa9"), 1)
    directions = nodes.new("ShaderNodeTexCoord")
    separate = nodes.new("ShaderNodeSeparateXYZ")
    elevation = nodes.new("ShaderNodeMath")
    elevation.operation = "ABSOLUTE"
    links.new(directions.outputs["Generated"], separate.inputs[0])
    links.new(separate.outputs["Z"], elevation.inputs[0])
    links.new(elevation.outputs[0], horizon.inputs[0])
    links.new(horizon.outputs[0], backdrop.inputs["Color"])
    ray = nodes.new("ShaderNodeLightPath")
    mix = nodes.new("ShaderNodeMixShader")
    links.new(ray.outputs["Is Camera Ray"], mix.inputs[0])
    links.new(fill.outputs[0], mix.inputs[1])
    links.new(backdrop.outputs[0], mix.inputs[2])
    links.new(mix.outputs[0], nodes.get("World Output").inputs["Surface"])
    scene.world = world

    data = bpy.data.lights.new("Late afternoon sun", "SUN")
    data.color = (1.0, 0.85, 0.67)
    data.energy = 2.9
    data.angle = radians(5.0)
    sun = bpy.data.objects.new(data.name, data)
    group.objects.link(sun)
    sun.location = (-50, -95, 61)
    point_at(sun, (0, 0, 0))


def build():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.name = "Kathmandu • Hanuman Dhoka terrain"
    scene.unit_settings.system = "METRIC"
    scene.unit_settings.length_unit = "METERS"
    scene["origin"] = "Trailokya Mohan, 27.70396 N / 85.30628 E. X east, Y north."
    scene["scope"] = "Maru court, palace approach and Basantapur dabali. Reference-led, selective terrain study."
    ground = collection("01   Ground and section edges")
    paving = collection("02   Brick paving and stone flags")
    monuments = collection("03   Monument bases and access")
    edges = collection("04   Palace and courtyard thresholds")
    preview = collection("05   Preview cameras and sun")

    clay = weathered_material("Fired clay • weathered terracotta", 38, 2.3, 0.86, CLAY[0])
    stone = weathered_material("Dressed stone • dusty gray-brown", 76, 2.7, 0.78, STONE[0])
    bed = weathered_material("Compacted earth and joints", 94, 2.0, 0.94, BED[0])
    wood = weathered_material("Dark timber at thresholds", 115, 1.0, 0.78, WOOD[0])
    lime = weathered_material("Weathered lime plaster", 129, 1.1, 0.86, LIME[0])
    ground_mesh(ground, bed)

    structures = (
        footprint(MAJU, 24.75, 24.8), footprint(TRAILOKYA, 15.7, 15.7),
        footprint(KASTHAMANDAP, 18.60, 18.60), footprint(KUMARI, 18.0, 15.0),
        footprint(GADDI, 16.0, 28.0), footprint(GADDI_DABALI, 5.1, 4.6),
        (-61, -28, 42, 52), (1, 34, 45, 52),
        (-40, 13, -34, -27), (61, 72, -11, 46),
    )
    # Rectangular work areas meet at stone bands and thresholds.
    zones = (
        ("Maru west approach", (-64, -34, -34, 18), stone, STONE, FLAGS, False),
        ("Maru court", (-34, 34, -34, 19), clay, CLAY, PAVERS, True),
        ("Yogbir Singh Marg", (-64, 34, 19, 22), stone, STONE, FLAGS, True),
        ("Maju apron and northern lane", (-64, 34, 22, 52), stone, STONE, FLAGS, True),
        ("Kasthamandap north walk", (-64, -34, 18, 19), clay, CLAY, PAVERS, False),
        ("Palace forecourt", (34, 72, -13, 46), stone, STONE, FLAGS, True),
        ("Palace runnel", (34, 72, -14, -13), stone, STONE, FLAGS, False),
        ("Basantapur north edge", (34, 128, -15, -14), stone, STONE, FLAGS, False),
        ("Basantapur south edge", (34, 128, -44, -42), stone, STONE, FLAGS, False),
        ("Basantapur west threshold", (34, 36, -42, -15), stone, STONE, FLAGS, True),
        ("Basantapur dabali", (36, 126, -42, -15), clay, CLAY, PAVERS, False),
        ("Basantapur east threshold", (126, 128, -42, -15), stone, STONE, FLAGS, True),
    )
    total = 0
    for name, (x0, x1, y0, y1), mat, palette, pitch, rotate in zones:
        for x in range(x0, x1, 18):
            for y in range(y0, y1, 18):
                area = (x, min(x + 18, x1), y, min(y + 18, y1))
                batch = Batch()
                count = lay(batch, (x0, x1, y0, y1), palette, pitch, exclusions=structures,
                            rotate=rotate, repair=mat == clay, chunk=area)
                if count:
                    obj = batch.object(f"{name} • {x:+03d} {y:+03d}", paving, mat)
                    obj["pavers"] = count
                    total += count
        print(f"Paved {name}", flush=True)
    scene["pavers"] = total
    assert total > 90_000

    mats = clay, stone
    z = tiered_base("Maju Dega", monuments, MAJU, 24.90, 24.95, 9, 7.44, 8.84, 1, mats)
    plinth_sockets("Maju Dega", monuments, MAJU, 7.75, z, stone)
    z = tiered_base("Trailokya Mohan", monuments, TRAILOKYA, 15.85, 15.85, 5, 3.28, 6.3, -1, mats)
    plinth_sockets("Trailokya Mohan", monuments, TRAILOKYA, 5.4, z, stone)
    z = tiered_base("Kasthamandap", monuments, KASTHAMANDAP, 18.73, 18.73, 2, 0.60, 18.05, 1, mats)
    plinth_sockets("Kasthamandap", monuments, KASTHAMANDAP, 14.8, z, stone)
    tiered_base("Garuda pedestal", monuments, (-11.2, -0.25), 2.45, 2.28, 3, 0.98, 1.03, 0, mats)
    tiered_base("Santanesvara shrine footing", monuments, (6.5, 33), 3.65, 3.65, 3, 0.69, 2.25, 0, mats)
    tiered_base("Gaddi Dabali", monuments, GADDI_DABALI, 5.25, 4.75, 1, 0.43, 5.25, 1, mats)

    # Retain the ground-level portion of each frontage as removable context.
    wall_edge("Kumari Ghar", edges, (23.7, -20.8), 18.1, 14.5, 1.74, 2.1, (clay, stone, wood, None))
    wall_edge("Gaddi Baithak", edges, GADDI, 28.1, 16.15, 2.38, 3.15, (clay, stone, wood, lime), facing="W")
    for name, center, w, d, h, door, facing in (
        ("Maru north frontage", (-44.5, 47), 33.0, 9.8, 2.4, 3.1, "S"),
        ("North court frontage", (17.5, 48.5), 33.0, 6.9, 2.1, 3.8, "S"),
        ("South lane frontage", (-13.5, -30.5), 53.0, 6.8, 1.85, 3.1, "N"),
        ("Palace return", (66.5, 17.5), 56.8, 10.8, 2.5, 2.3, "W"),
    ):
        wall_edge(name, edges, center, w, d, h, door, (clay, stone, wood, None), facing=facing)

    # Set-back stone bands define the open dabali without permanent structures.
    curbs = Batch()
    for y in (-42.12, -14.92):
        for x in np.arange(36.0, 126.0, 0.75):
            level = grade(x + 0.37, y)
            curbs.block(x + 0.006, x + 0.744, y - 0.12, y + 0.12,
                        level + 0.022 + rng.uniform(-0.004, 0.004), level - 0.10, tone(STONE), 0.014)
    curbs.object("Dabali • dressed stone borders", edges, stone)

    aerial = add_camera(preview, "01   Aerial", (93, -154, 135), (31, 2, 0), 42, ortho=208)
    eye = add_camera(preview, "02   Eye level", (24.0, -13.0, grade(24.0, -13.0) + 1.62),
                     (-6, 13.5, 0.65), 34)
    close = add_camera(preview, "03   Paving close-up", (19.0, -8.3, grade(19.0, -8.3) + 0.75),
                       (17.45, -5.9, grade(17.45, -5.9) + 0.06), 42)
    lighting(preview)
    scene.camera = aerial
    for i, camera in enumerate((aerial, eye, close), 1):
        scene.timeline_markers.new(camera.name, frame=i).camera = camera
    scene.frame_end = 3
    scene.frame_set(1)
    scene.render.engine = "CYCLES"
    scene.cycles.samples = 32
    scene.cycles.use_denoising = True
    scene.cycles.max_bounces = 4
    scene.render.resolution_x = 1600
    scene.render.resolution_y = 1066
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGB"
    scene.view_settings.view_transform = "AgX"
    scene.view_settings.look = "AgX - Medium High Contrast"
    for screen in bpy.data.screens:
        for area in screen.areas:
            if area.type == "VIEW_3D":
                view = area.spaces.active
                view.clip_end = 700
                view.region_3d.view_perspective = "ORTHO"
                view.region_3d.view_rotation = Quaternion(aerial.rotation_euler.to_quaternion())
                view.region_3d.view_location = (29, 0, 0)
                view.region_3d.view_distance = 185
                view.shading.color_type = "MATERIAL"
    return scene, (aerial, eye, close)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output-dir", type=Path, help="Write the Blender file and GLB directly to this folder.")
    parser.add_argument("--skip-renders", action="store_true", help="Generate the editable scene and GLB only.")
    args = parser.parse_args(sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else [])
    output = args.output_dir.resolve() if args.output_dir else Path(__file__).resolve().parent
    exports = output if args.output_dir else output / "exports"
    renders = output / "renders"
    exports.mkdir(parents=True, exist_ok=True)
    renders.mkdir(parents=True, exist_ok=True)
    scene, cameras = build()
    bpy.context.preferences.filepaths.save_version = 0
    scene.render.filepath = "//renders/aerial.png"
    result = bpy.ops.wm.save_as_mainfile(filepath=str(output / f"{NAME}.blend"), compress=True)
    assert result == {"FINISHED"}
    result = bpy.ops.export_scene.gltf(
        filepath=str(exports / f"{NAME}.glb"), export_format="GLB", export_animations=False,
        export_vertex_color="MATERIAL", export_all_vertex_colors=False, export_extras=True,
        export_cameras=False, export_lights=False, export_draco_mesh_compression_enable=True,
        export_draco_position_quantization=17, export_draco_texcoord_quantization=15,
        export_draco_color_quantization=9, export_draco_normal_quantization=10,
    )
    assert result == {"FINISHED"}
    if not args.skip_renders:
        for frame, filename, camera in zip(range(1, 4), ("aerial", "eye_level", "paving_close_up"), cameras):
            scene.frame_set(frame)
            scene.camera = camera
            scene.render.filepath = str(renders / (filename + ".png"))
            bpy.ops.render.render(write_still=True)


if __name__ == "__main__":
    main()
