"""Build and render the Newa Chén visual reconstruction with Blender 5.2."""
import argparse
from math import ceil, cos, pi, sin
from pathlib import Path
from random import Random
import json
import sys

import bpy
from mathutils import Vector
import numpy as np

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT.parent / "durbar-square-terrain"))
sys.dont_write_bytecode = True
from generate_terrain import Batch, collection, linear, packed_image, noise_field, weathered_material

NAME = "newari_heritage_house"
X, Y, WALL = 4.12, 6.28, 0.43
COURT_X, COURT_Y = -.76, 2.76
ROOF_X, ROOF_Y, RIDGE, RISE = X+1.31, Y+.94, 3.17, 2.37
INNER_X, INNER_Y = COURT_X-1.00, COURT_Y-.92
BASE, STOREY, EAVE = 0.44, 2.108, 6.77
rng = Random(718)
groups = {}
batches = {}
materials = {}
navigation = dict(solids=[], floors=[], stairs=[])
palettes = {
    "brick": ("9b5741", "a75e46", "a96550", "aa624b", "9e5841", "96513a", "ae694f", "a56751", "975840"),
    "mortar": ("6e4e3c", "89654d"),
    "tile": ("62564c", "68584d", "6e594b", "725e51", "66564a", "695345", "736154", "625447"),
    "wood": ("3b281e", "493025", "432b20", "4b3326", "51372a"),
    "trim": ("594031", "473225", "584032", "674735"),
    "stone": ("766e5e", "81786a", "71675c", "888073", "685e53"),
    "plank": ("7a5235", "81583b", "725038", "684831", "8a5c3c"),
    "road": ("9b8170", "96806f", "aa8e76", "8e7867"),
    "iron": ("312a23", "372f26"),
    "bronze": ("9b7950", "785c39", "85704d"),
    "leaf": ("4f5633", "5e6841", "3e4d32", "6e7045"),
    "linen": ("c5ae8a", "ad9472", "cfb896"),
    "red": ("97443d", "753b33"),
}
COLLECTIONS = [
    "01_Foundation", "02_Exterior_Walls", "03_Brick_Details", "04_Roof",
    "05_Roof_Structure", "06_Windows_Doors", "07_Interior", "08_Rooftop_Tower",
    "09_Street_Environment", "10_Lighting_Cameras", "11_Decorations",
]


def shade(mat, value=1):
    return tuple(c * value for c in linear(rng.choice(palettes[mat])))


def build_materials():
    labels = {
        "brick": "Dāchi appā • fired brick", "mortar": "Earth mortar • recessed joints",
        "tile": "Jhingati • weathered clay", "wood": "Aged sal • exposed timber",
        "trim": "Sal • carved and polished edges", "stone": "Stone • plinth and thresholds",
        "plank": "Timber • oiled floorboards", "road": "Earth • worn street",
        "iron": "Forged iron", "bronze": "Aged brass", "leaf": "Street planting",
        "linen": "Handwoven linen", "red": "Madras cotton",
    }
    for i, (key, label) in enumerate(labels.items()):
        material = weathered_material(label, 19 + i, 0.75 if key == "stone" else 0.43,
                                      0.56 if key in ("wood", "trim", "plank", "bronze") else 0.9, palettes[key][0])
        materials[key] = material
        if key in ("iron", "bronze"):
            material.node_tree.nodes.get("Principled BSDF").inputs["Metallic"].default_value = 0.67
        if key in ("wood", "trim", "plank"):
            random = np.random.default_rng(604)
            field = noise_field(random, 512, 60)
            broad = noise_field(random, 512, 9)
            y, x = np.indices(field.shape)
            grain = 0.92 + 0.035 * np.sin(2 * pi * (y / 512 * 43 + 0.24 * broad)) + 0.065 * (field - 0.5)
            material.node_tree.nodes.get("Image Texture").image = packed_image(label + " • Grain", grain[:, :, None])


def batch(group, label, mat):
    return batches.setdefault((group, label, mat), Batch())


def box(group, label, mat, center, size, bevel=0.008, transform=None, value=1):
    x, y, z = center
    w, d, h = size
    target = batch(group, label, mat)
    start = len(target.verts)
    target.block(x-w/2, x+w/2, y-d/2, y+d/2, z+h/2, z-h/2, shade(mat, value), bevel)
    if transform:
        target.verts[start:] = [tuple(transform(p)) for p in target.verts[start:]]


def poly(group, label, mat, vertices, faces, color=None):
    target = batch(group, label, mat)
    offset = len(target.verts)
    target.verts.extend(vertices)
    target.faces.extend(tuple(offset + i for i in face) for face in faces)
    target.colors.extend([(*(color or shade(mat)), 1)] * len(vertices))


def beam(group, label, mat, a, b, width, depth=None):
    start, end = Vector(a), Vector(b)
    middle = (start + end) * 0.5
    orient = (end - start).to_track_quat("Z", "Y")
    box(group, label, mat, (0, 0, 0), (width, depth or width, (end-start).length),
        min(width / 7, 0.009), lambda point: middle + orient @ Vector(point))


def solid(x0, x1, y0, y1, z0, z1):
    navigation["solids"].append([x0, x1, y0, y1, z0, z1])


def floor_rect(x0, x1, y0, y1, z):
    navigation["floors"].append([x0, x1, y0, y1, z])


def block_bounds(group, label, mat, x0, x1, y0, y1, z0, z1, bevel=0.008):
    box(group, label, mat, ((x0+x1)/2, (y0+y1)/2, (z0+z1)/2),
        (x1-x0, y1-y0, z1-z0), bevel)


def subtract(left, right, cuts):
    for a, b in sorted(cuts):
        if b <= left or a >= right:
            continue
        if a > left:
            yield left, a
        left = max(left, b)
    if left < right:
        yield left, right


def courses(group, name, place, left, right, bottom, top, openings=(), face=0, inside=False, pitch=0.222):
    rows = ceil((top - bottom) / 0.069)
    step = (top - bottom) / rows
    for row in range(rows):
        z0 = bottom + row * step
        z1 = z0 + step
        cuts = [(a, b) for a, b, lo, hi, _ in openings if lo < z1 - 0.004 and hi > z0 + 0.004]
        for a, b in subtract(left, right, cuts):
            start = left - (0.5 * pitch if row % 2 else 0)
            while start < b:
                end = start + pitch + rng.uniform(-0.022, 0.022)
                l, r = max(start, a) + 0.003, min(end, b) - 0.003
                if r-l > 0.019:
                    u = (l+r)/2
                    tint = (0.93 + 0.07*cos(u*1.3 + z0*0.9) + 0.05*sin(u*2.1 - z0*0.5))
                    tint *= 0.87 + 0.13 * min(1, (z0-bottom)*1.1) if not inside else 0.94
                    box(group, name, "brick", (u, face+rng.uniform(-0.003, 0.003), (z0+z1)/2),
                        (r-l, 0.046, step-rng.uniform(0.005, 0.009)), 0.0035, place, tint)
                start = end


def wall(name, origin, angle, span, openings, bottom=BASE, top=EAVE, thick=WALL,
         group=2, outside=True, collision=True):
    ox, oy = origin
    c, s = cos(angle), sin(angle)
    def place(p):
        u, v, z = p
        return (ox+c*u-s*v, oy+s*u+c*v, z)

    left, right = -span/2, span/2
    slices = sorted({bottom, top, *(v for opening in openings for v in opening[2:4])})
    for lo, hi in zip(slices, slices[1:]):
        cuts = [(a, b) for a, b, z0, z1, _ in openings if z0 < hi and z1 > lo]
        for a, b in subtract(left, right, cuts):
            box(group, name + " • masonry core", "mortar", ((a+b)/2, thick/2, (lo+hi)/2),
                (b-a, thick-0.018, hi-lo), 0, place)
            if collision:
                x0, y0, _ = place((a, 0, 0))
                x1, y1, _ = place((b, thick, 0))
                solid(min(x0,x1), max(x0,x1), min(y0,y1), max(y0,y1), lo, hi)
    courses(3 if group == 2 else group, name + " • staggered brick courses", place, left, right, bottom, top, openings)
    if outside:
        courses(7, name + " • interior brickwork", place, left, right, bottom, top, openings, thick, True)
    for a, b, lo, hi, kind in openings:
        frame(place, (a+b)/2, b-a, lo, hi, thick, kind, 8 if group == 8 else 6)
    return place


def opening(u, width, low, height, kind):
    return (u-width/2, u+width/2, low, low+height, kind)


def spindle(group, label, place, u, v, z, r):
    vertices = [place((u+cos(i*pi/5)*r, v-depth, z+sin(i*pi/5)*r))
                for depth in (0, 0.018) for i in range(10)]
    poly(group, label, "trim", vertices,
         [tuple(range(9,-1,-1)), tuple(range(10,20))] +
         [(i, (i+1)%10, (i+1)%10+10, i+10) for i in range(10)])


def frame(place, u, w, lo, hi, thick, kind, group):
    if kind == "passage":
        return
    if kind == "triple":
        for i in (-1,0,1):
            frame(place,u+i*w/3,w/3-.065,lo,hi,thick,"bay",group)
        for z,h,d in ((lo-.095,.10,.31),(lo-.22,.068,.28),(hi+.11,.075,.24)):
            box(group,"Triple-window shared entablature","trim",(u,-.10,z),(w+.25,d,h),.008,place)
        return
    label = {"door": "Boarded entry and hardware", "bay": "Carved upper window",
             "lattice": "Recessed lattice window", "slot": "Narrow lower casement",
             "tower": "Dormer casement"}[kind]
    door = kind == "door"
    v, h, z = (0.08 if door else 0.067), hi-lo, (hi+lo)/2
    def member(mat, center, size, bevel=0.007):
        box(group, label, mat, center, size, bevel, place)

    for x in (u-w/2+0.042, u+w/2-0.042):
        member("wood", (x, v, z), (0.13, thick+0.07, h+0.035))
        member("trim", (x, -0.065, z), (0.036, 0.036, h+0.06))
    member("wood", (u, v, hi-0.04), (w+0.22, thick+0.13, 0.12))
    member("trim", (u, -0.072, hi+0.053), (w+0.35, 0.24, 0.046))
    member("stone" if door else "wood", (u, 0.11, lo+0.023), (w+0.17, thick+0.21, 0.066))
    if door:
        # An open leaf keeps the real masonry opening navigable.
        for i in range(6):
            member("wood", (u+w/2-0.108, 0.21+i*0.128, z), (0.046, 0.125, h-0.135))
        for zbar in (lo+0.22, hi-0.25):
            member("trim", (u+w/2-0.14, 0.52, zbar), (0.037, 0.68, 0.079))
        member("bronze", (u+w/2-0.165, 0.8, lo+0.89), (0.06, 0.048, 0.10))
        return
    for side in (-1, 1):
        x = u+side*(w/2-0.10)
        member("trim", (x, -0.022, z), (0.031, 0.055, h-0.11))
    if kind in ("bay", "tower"):
        member("wood", (u, 0.08, z), (0.084, 0.17, h-0.12))
        for dz in (0.17, 0.33, 0.52):
            member("trim", (u, -0.01, lo+dz), (w-0.12, 0.055, 0.033))
        for side in (-1, 1):
            member("wood", (u+side*w*0.32, 0.17, z), (w*0.22, 0.043, h-0.16))
        if kind == "bay":
            for i in range(9):
                spindle(group, label, place, u-w*0.45+w*i*0.1125, -0.196, hi+0.008, 0.025)
            for dz in (0.12, 0.21, 0.29):
                member("wood", (u, -0.102, lo-dz), (w+0.34-0.9*dz, 0.22, 0.055))
    elif kind == "lattice":
        count = max(4, round((w-0.14)/0.091))
        x0, x1 = u-w/2+0.08, u+w/2-0.08
        h0, h1 = lo+0.085, hi-0.085
        for i in range(count+1):
            for j in range(count+1):
                px = x0 + (x1-x0)*i/count
                if i == 0:
                    pz = h0+(h1-h0)*j/count
                    member("wood", (u, 0.087, pz), (w-0.14, 0.027, 0.021))
                if j == 0:
                    member("wood", (px, 0.074, z), (0.021, 0.029, h-0.15))
        for slope in (-1, 1):
            dz = (h1-h0)/(x1-x0)*slope
            for i in range(-count+1, count):
                offset = (h1-h0)*i/count
                hits = [(x, dz*(x-u)+z+offset) for x in (x0, x1) if h0 <= dz*(x-u)+z+offset <= h1]
                hits += [((level-z-offset)/dz+u, level) for level in (h0,h1)
                         if x0+1e-5 < (level-z-offset)/dz+u < x1-1e-5]
                if len(hits) == 2:
                    beam(group, label, "trim", *(place((x, 0.061, level)) for x, level in hits), 0.015, 0.018)
    else:
        for x in (u-w*0.17, u+w*0.17):
            member("wood", (x, 0.09, z), (0.048, 0.065, h-0.09))
        member("wood", (u, 0.08, lo+0.32), (w-0.11, 0.045, 0.072))


def facade():
    front = [
        opening(-3.0, .68, 3.13, 1.0, "lattice"), opening(-.77, .94, BASE, 1.78, "door"),
        opening(-.77, 1.0, 3.00, 1.12, "lattice"), opening(2.52, 1.03, 3.00, 1.12, "lattice"),
        opening(-3.0, .62, 5.28, 1.01, "bay"), opening(-.77, .91, 5.25, 1.13, "bay"),
        opening(2.52, 1.04, 5.25, 1.14, "bay"),
    ]
    right = []
    for i, u in enumerate((-5.02, -2.68, -.32, 2.08, 4.52)):
        right.extend([opening(u, .44 if i else .52, .90, 1.61, "slot"),
                      opening(u, .76, 3.00, 1.11, "lattice"),
                      opening(u, 1.98 if i==2 else .83, 5.24, 1.14, "triple" if i==2 else "bay")])
    back = [opening(u, .94, BASE, 1.85, "door") for u in (-2.44, 0.25, 2.38)]
    back += [opening(u, 1.07, BASE+STOREY*i+.62, 1.05, "lattice")
             for i in (1,2) for u in (-2.44, 0.25, 2.38)]
    front_place = wall("Short street front", (0,-Y), 0, 2*X, front)
    right_place = wall("Long street elevation", (X,0), pi/2, 2*Y, right)
    wall("Courtyard elevation", (0,Y), pi, 2*X, back)
    for x in (-3.3,-1.55,1.11,3.24):
        box(6,"Courtyard timber pilasters","wood",(x,Y+.071,1.46),(.155,.194,2.03))
        box(6,"Courtyard pilaster foot and capital","trim",(x,Y+.09,.53),(.24,.24,.13))
        box(6,"Courtyard pilaster foot and capital","trim",(x,Y+.09,2.37),(.26,.24,.13))
    box(6,"Courtyard continuous timber lintel","wood",(0,Y+.066,2.49),(2*X,.22,.15))
    for sign in (-1,1):
        center = (Y+COURT_Y)*sign/2
        west = [opening(-sign*.38,.63,BASE+STOREY*i+.63,1.04,"lattice" if i<2 else "bay")
                for i in range(3)]
        wall("West outer return",(-X,center),-pi/2,Y-COURT_Y,west)
        wing = [opening(u,.84,BASE+STOREY*i+.58,1.08,"lattice" if i==1 else "bay")
                for u in (-.81,.78) for i in (1,2)]
        wing += [opening(0,.89,BASE,1.81,"door")]
        wall("Inner court return",((COURT_X-X)/2,sign*COURT_Y),0 if sign>0 else pi,
             COURT_X+X,wing)
    courtyard = [opening(u,.77,BASE+STOREY*i+.57,1.08,"lattice" if i==1 else "bay")
                 for u in (-1.90,1.90) for i in (1,2)]
    courtyard += [opening(0,2.34,BASE+STOREY*i+.53,1.20,"triple") for i in (1,2)]
    courtyard += [opening(u,.84,BASE,1.80,"passage") for u in (-1.63,-.44,1.61)]
    wall("Inner court long elevation",(COURT_X,0),-pi/2,2*COURT_Y,courtyard)
    for y in (-2.39,-1.07,.03,1.58,2.36):
        box(6,"Court gallery posts","wood",(COURT_X-.57,y,BASE+1.00),(.165,.167,1.99))
        box(6,"Court gallery post capitals","trim",(COURT_X-.57,y,BASE+1.94),(.252,.25,.13))
        box(6,"Court gallery post plinths","stone",(COURT_X-.57,y,BASE+.055),(.205,.21,.11))
        solid(COURT_X-.66,COURT_X-.48,y-.088,y+.088,BASE,2.48)
    box(6,"Court gallery lintel","wood",(COURT_X-.54,0,2.53),(.23,2*COURT_Y,.19))
    box(6,"Court gallery cover","plank",(COURT_X-.29,0,2.61),(.76,2*COURT_Y,.13))
    for place, span, levels in ((front_place, 2*X, (4.19,)), (right_place, 2*Y, (2.68,))):
        for z in levels:
            for offset, depth in ((0, .10), (.077, .065)):
                box(3, "Corbelled stringcourse", "brick", (0,-.025,z+offset), (span, depth, .064), .006, place)
            for u in np.arange(-span/2+.12,span/2,.14):
                box(3, "Dentil course", "brick", (u,-.039,z-.064), (.074,.10,.078), .004, place)
    for dim, height in ((.62,.15), (.55,.30), (.47,BASE)):
        zones = [(-X-dim,X+dim,-Y-dim,-COURT_Y+dim),
                 (-X-dim,X+dim,COURT_Y-dim,Y+dim),
                 (COURT_X-dim,X+dim,-COURT_Y+dim,COURT_Y-dim)]
        for x0,x1,y0,y1 in zones:
            block_bounds(1,"Raised wraparound masonry plinth","mortar",x0,x1,y0,y1,height-.18,height)
            floor_rect(x0,x1,y0,y1,height)
        for level, length in ((0, 2*(X+dim)), (pi/2, 2*(Y+dim)), (pi, 2*(X+dim)), (-pi/2, 2*(Y+dim))):
            ox = (X+dim)*sin(level)
            oy = -(Y+dim)*cos(level)
            def place(p):
                u,v,z = p
                return (ox+cos(level)*u-sin(level)*v,oy+sin(level)*u+cos(level)*v,z)
            for u in np.arange(-length/2+.10,length/2,.202):
                if level == -pi/2 and abs(u)<COURT_Y-dim:
                    continue
                box(1, "Plinth facing and worn nosing", "stone" if height == .15 else "brick",
                    (u,-.013,height-.061), (.191,.10,.118), .011, place)
    # The lettering is freestanding geometry on the photographed brick face.
    curve = bpy.data.curves.new("Street identification lettering", "FONT")
    curve.body, curve.size, curve.extrude, curve.bevel_depth = "NEWA CHÉN", .265, .008, .0015
    obj = bpy.data.objects.new("NEWA CHÉN • street sign", curve)
    groups[6].objects.link(obj)
    obj.location, obj.rotation_euler = (-.04, -Y-.062, 3.51), (pi/2, 0, 0)
    sign = bpy.data.materials.new("Darkened brass lettering")
    sign.diffuse_color = (*linear("6a5133"), 1)
    sign.use_nodes = True
    shader = sign.node_tree.nodes.get("Principled BSDF")
    shader.inputs["Base Color"].default_value = sign.diffuse_color
    shader.inputs["Roughness"].default_value = .7
    shader.inputs["Metallic"].default_value = .55
    curve.materials.append(sign)
    subtitle = curve.copy()
    subtitle.body,subtitle.size = "SHRESTHA HOUSE",.109
    label = bpy.data.objects.new("Shrestha House • brass subtitle",subtitle)
    groups[6].objects.link(label)
    label.location,label.rotation_euler = (.22,-Y-.063,3.382),(pi/2,0,0)


def roof(label, center, half, ridge, eave, rise, group, structure, cut=None):
    cx,cy = center
    hx,hy = half
    corners = [(-hx,-hy),(hx,-hy),(hx,hy),(-hx,hy)]
    ends = [(0,-ridge),(0,-ridge),(0,ridge),(0,ridge)] if hy > hx else [
        (-ridge,0),(ridge,0),(ridge,0),(-ridge,0)]
    for side in range(4):
        ea, eb = (Vector(corners[i%4]) for i in (side, side+1))
        ra, rb = (Vector(ends[i%4]) for i in (side, side+1))
        run = ((ea+eb-ra-rb)*.5).length

        def point(u, v, lift=0):
            xy = ea.lerp(eb,u).lerp(ra.lerp(rb,u),v)
            z = eave + rise*(0.83*v+0.17*v*v) + 0.127*(abs(2*u-1)**7)*(1-v)**3
            return (cx+xy.x,cy+xy.y,z+lift)

        def hidden(u,v):
            return cut and cut(*point(u,v))

        roof_panel(label,point,hidden,run,group,structure)
        # Overlapping half-round caps cover each hip.
        start,finish = Vector(point(0,0,.023)),Vector(point(0,1,.038))
        ridge_tiles(group,label+" • hip caps",start,finish,.095,lambda t: Vector(point(0,t,.025)))
    a,b = (Vector((cx+u,cy+v,eave+rise+.044)) for u,v in dict.fromkeys(ends))
    ridge_tiles(group,label+" • ridge caps",a,b,.116)


def roof_panel(label,point,hidden,run,group,structure):
    for j in range(28):
        v0,v1 = j/28,(j+1)/28
        for i in range(46):
            u0,u1 = i/46,(i+1)/46
            if hidden((u0+u1)/2,(v0+v1)/2):
                continue
            uv = [(u0,v0),(u1,v0),(u1,v1),(u0,v1)]
            vertices = [point(u,v,h) for h in (-.115, -.014) for u,v in uv]
            poly(group, label+" • timber roof decking", "wood", vertices,
                 [(3,2,1,0),(4,5,6,7)] + [(i,(i+1)%4,(i+1)%4+4,i+4) for i in range(4)])

    rows = ceil(run/.168)
    for j in range(rows):
        v0, v1 = j/rows, min(1,(j+1.16)/rows)
        width = (Vector(point(1,(v0+v1)/2))-Vector(point(0,(v0+v1)/2))).length
        count = max(1,round(width/.152))
        for i in range(count):
            u0,u1 = i/count,(i+1)/count
            if hidden((u0+u1)/2,(v0+v1)/2):
                continue
            jitter = rng.uniform(-.006,.006)
            vertices = [point(u0+(u1-u0)*k/4, v, jitter+height)
                        for v,low in ((v0,0),(v1,-.012)) for height in
                        ([.012+low]*5, [.018+low,.045+low,.057+low,.045+low,.018+low])
                        for k,height in enumerate(height)]
            faces = [(k,k+10,k+11,k+1) for k in range(4)]
            faces += [(k+5,k+6,k+16,k+15) for k in range(4)]
            faces += [(k,k+1,k+6,k+5) for k in range(4)]
            faces += [(k+10,k+15,k+16,k+11) for k in range(4)]
            faces += [(0,5,15,10),(4,14,19,9)]
            x,y,_ = point((u0+u1)/2,(v0+v1)/2)
            mottled = .94 + .095*sin(x*1.73+y*1.08) + .055*sin(y*2.17-x*3.02)
            poly(group,label+" • lapped clay pan tiles","tile",vertices,faces,shade("tile",mottled))

    for u in np.linspace(.025,.975,max(5,round((Vector(point(1,0))-Vector(point(0,0))).length/.32))):
        if not hidden(u,0) and not hidden(u,.27):
            beam(structure,label+" • projecting rafters","wood",point(u,-.012,-.14),point(u,.38,-.14),.065,.086)
    for i in range(40):
        if not hidden((i+.5)/40,0):
            beam(structure,label+" • edge fascia","trim",point(i/40,0,-.14),point((i+1)/40,0,-.14),.105,.105)


def inner_roof_height(x,y):
    return EAVE + 1.58*max(x-INNER_X,abs(y)-INNER_Y)


def main_roof_height(x,y):
    v = max(0,min(1,1-abs(x)/ROOF_X,(ROOF_Y-abs(y))/(ROOF_Y-RIDGE)))
    return EAVE+RISE*(.83*v+.17*v*v)


def courtyard_roof():
    for side in (0,1,-1):
        def point(u,v,lift=0):
            d = 2.12*v
            if side == 0:
                x,y = INNER_X+d,(1-2*u)*(INNER_Y+d)
            else:
                x,y = -ROOF_X + (INNER_X+d+ROOF_X)*(u if side>0 else 1-u),side*(INNER_Y+d)
            return x,y,EAVE+1.58*d+lift

        def hidden(u,v):
            x,y,z = point(u,v)
            return z > main_roof_height(x,y)+.065

        roof_panel("Courtyard-facing tile slope",point,hidden,2.12,4,5)
        valley = []
        for u in np.linspace(0,1,39):
            lo,hi = 0,1
            for _ in range(12):
                v = (lo+hi)/2
                x,y,z = point(u,v)
                if z > main_roof_height(x,y):
                    hi = v
                else:
                    lo = v
            valley.append(tuple(point(u,(lo+hi)/2,.075)))
        for a,b in zip(valley,valley[1:]):
            if (Vector(b)-Vector(a)).length > .005:
                beam(4,"Courtyard roof valley • clay fillet","tile",a,b,.145,.048)


def ridge_tiles(group,label,start,end,radius,path=None):
    direction = end-start
    side = Vector((-direction.y,direction.x,0)).normalized()
    count = ceil(direction.length/.215)
    for i in range(count):
        vertices = []
        for t in (i/count,min(1,(i+1.1)/count)):
            center = path(t) if path else start.lerp(end,t)
            for j in range(7):
                a = pi*j/6
                v = center+side*radius*cos(a)+Vector((0,0,.70*radius*sin(a)))
                vertices.append(tuple(v))
        faces = [(j,j+1,j+8,j+7) for j in range(6)] + [(0,7,13,6),tuple(range(6,-1,-1)),tuple(range(7,14))]
        poly(group,label,"tile",vertices,faces)


def roofs():
    def omit(x,y,z):
        return (-1.79<x<-.06 and -5.84<y<-4.13) or z>inner_roof_height(x,y)+.038
    roof("Main hipped roof",(0,0),(ROOF_X,ROOF_Y),RIDGE,EAVE,RISE,4,5,omit)
    courtyard_roof()
    pegs = []
    for normal, levels, line in ((Vector((0,-1,0)),(-3.62,-2.44,-.63,.77,2.94,3.68),Y),
                                 (Vector((1,0,0)),(-5.70,-4.25,-3.40,-1.85,-.96,.53,1.32,2.95,3.76,5.31),X),
                                 (Vector((0,1,0)),(-3.5,-1.43,1.3,3.5),Y),
                                 (Vector((-1,0,0)),(-5.3,-3.5,3.5,5.3),X)):
        tangent = Vector((-normal.y,normal.x,0))
        for u in levels:
            seat = normal*(line+.01)+tangent*u+Vector((0,0,5.49))
            head = normal*(line+.96)+tangent*u+Vector((0,0,6.67))
            beam(5,"Angled sal eave struts","wood",seat,head,.115,.14)
            beam(5,"Beaded strut edges","trim",seat+normal*.064,head+normal*.064,.035)
            beam(5,"Wall tenon seats","wood",seat+Vector((0,0,-.10)),seat+Vector((0,0,.18)),.153,.18)
            beam(5,"Strut head cleats","wood",head-normal*.27,head+normal*.055,.135,.16)
            pegs.append((seat+normal*.103+Vector((0,0,.105)),normal))
    peg_mesh = Batch()
    peg_mesh.block(-.024,.024,-.024,.024,.026,-.026,shade("trim",1.18),.007)
    first = peg_mesh.object("Eave strut hardwood peg 01",groups[5],materials["trim"])
    parent = bpy.data.objects.new("Eave strut hardwood pegs",None)
    parent.empty_display_size = .01
    groups[5].objects.link(parent)
    for i,(position,normal) in enumerate(pegs):
        peg = first if i==0 else bpy.data.objects.new(f"Eave strut hardwood peg {i+1:02}",first.data)
        if i:
            groups[5].objects.link(peg)
        peg.parent = parent
        peg.location = position
        peg.rotation_euler = normal.to_track_quat("Z","Y").to_euler()
    for y in np.arange(-5.9,6.0,.67):
        west = COURT_X if abs(y)<COURT_Y else -X-.09
        beam(5,"Tie beams and exposed wall plates","wood",(west,y,6.64),(X+.09,y,6.64),.118,.168)
    for x,a,b in ((X,-Y,Y),(-X,-Y,-COURT_Y),(-X,COURT_Y,Y),(COURT_X,-COURT_Y,COURT_Y)):
        beam(5,"Tie beams and exposed wall plates","wood",(x,a,6.63),(x,b,6.63),.19)
    for y in (-1.83,-.62,.59,1.80):
        beam(5,"Courtyard eave struts","wood",(COURT_X,y,5.55),(INNER_X+.07,y,6.66),.113)
    tx,ty,tw,td = -.925,-4.985,.865,.855
    for origin,angle,span,openings in (
        ((tx,ty-td),0,tw*2,[opening(0,.89,8.12,1.08,"tower")]),
        ((tx+tw,ty),pi/2,td*2,[]),
        ((tx,ty+td),pi,tw*2,[]),
        ((tx-tw,ty),-pi/2,td*2,[])):
        wall("Raised brick dormer",origin,angle,span,openings,7.45,9.33,.19,8,False,False)
    roof("Dormer hood",(tx,ty),(1.22,1.11),.42,9.33,.60,8,8)
    for x in (tx-.65,tx+.65):
        beam(8,"Dormer hood brackets","wood",(x,ty-td,8.81),(x,ty-1.08,9.27),.083)


def decking(name, rect, z, material="plank"):
    x0,x1,y0,y1 = rect
    for k,y in enumerate(np.arange(y0,y1,.147)):
        for a,b in subtract(x0,x1, [(s-.002,s+.002) for s in np.arange(x0+1.39+(k%3)*.39,x1,2.13)]):
            end = min(y+.144,y1)
            if b-a>.015 and end-y>.01:
                block_bounds(7,name,material,a,b,y,end,z-.052,z,.003)
    floor_rect(*rect,z)


def furniture():
    for center in ((-2.15,-3.88),(-2.10,2.95)):
        x,y = center
        block_bounds(7,"Low benches • seat boards","plank",x-.94,x+.94,y-.235,y+.235,BASE+.36,BASE+.43)
        for dx in (-.78,.78):
            box(7,"Low benches • feet","wood",(x+dx,y,BASE+.17),(.09,.32,.34))
        solid(x-.94,x+.94,y-.235,y+.235,BASE,BASE+.43)
    x,y,z = -2.64,3.67,BASE+STOREY
    block_bounds(7,"Guest room • raised timber bed","wood",x-.62,x+.62,y-.96,y+.96,z+.13,z+.40)
    box(7,"Guest room • woven bedding","linen",(x,y,z+.47),(1.24,1.85,.13),.040)
    box(7,"Guest room • folded red coverlet","red",(x,y-.53,z+.55),(1.23,.71,.045),.018)
    for dx in (-.31,.31):
        box(7,"Guest room • pillows","linen",(x+dx,y+.64,z+.57),(.53,.35,.11),.047)
    solid(x-.62,x+.62,y-.96,y+.96,z,z+.61)
    for x,y,z in ((-2.7,-3.7,BASE),(-2.4,-3.5,BASE+STOREY),(-2.35,-3.65,BASE+STOREY*2)):
        box(7,"Low tables • lapped joinery","plank",(x,y,z+.53),(1.13,.59,.075),.013)
        for dx in (-.46,.46):
            for dy in (-.20,.20):
                box(7,"Low tables • lapped joinery","wood",(x+dx,y+dy,z+.24),(.075,.075,.48))
        solid(x-.55,x+.55,y-.295,y+.295,z,z+.57)
    for x,y in ((-.86,-3.10),(-.88,3.12)):
        box(7,"Woven runners","red",(x,y,BASE+.007),(1.05,1.48,.016),.004)
        for dy in (-.69,.69):
            box(7,"Woven runner • edge bands","linen",(x,y+dy,BASE+.017),(1.03,.027,.008),.001)


def interior():
    x0,x1,y0,y1 = -X+WALL,X-WALL,-Y+WALL,Y-WALL
    sx0,sx1,sy0,sy1 = .91,3.58,.63,4.17
    rects = [(x0,sx0,y0,y1),(sx0,sx1,y0,sy0),(sx0,sx1,sy1,y1),(sx1,x1,y0,y1)]
    def house_rects(rect):
        a,b,c,d = rect
        for lo,hi in ((c,min(d,-COURT_Y-WALL)),(max(c,-COURT_Y-WALL),min(d,COURT_Y+WALL)),
                      (max(c,COURT_Y+WALL),d)):
            west = max(a,COURT_X+WALL) if lo>=-COURT_Y-WALL and hi<=COURT_Y+WALL else a
            if west<b and lo<hi:
                yield west,b,lo,hi
    for rect in house_rects((x0,x1,y0,y1)):
        decking("Ground floor • staggered board ends",rect,BASE+.007)
    for i in (1,2,3):
        z = BASE+STOREY*i
        for rect in rects if i<3 else [(x0,x1,y0,y1)]:
            for region in house_rects(rect):
                decking(f"Level {i} • tongue-and-groove floor",region,z)
        for y in np.arange(y0+.14,y1,.43):
            spans = [(x0,sx0),(sx1,x1)] if sy0-.08<y<sy1+.08 and i<3 else [(x0,x1)]
            for a,b in spans:
                a = max(a,COURT_X) if abs(y)<COURT_Y else a
                beam(7,f"Level {i} • exposed joists","wood",(a,y,z-.133),(b,y,z-.133),.10,.135)
        for x,a,b in ((-2.2,y0,-COURT_Y),(-2.2,COURT_Y,y1),(.55,y0,y1)):
            beam(7,f"Level {i} • carrying beams","wood",(x,a,z-.195),(x,b,z-.195),.14,.14)
        if i == 3:
            continue
        for x in (-2.2,.55):
            for y in (-3.48,-.72,2.03,4.73):
                if x<COURT_X and abs(y)<COURT_Y:
                    continue
                box(7,"Sal posts • pegged capitals","wood",(x,y,z-STOREY+.96),(.146,.146,1.94))
                box(7,"Sal posts • pegged capitals","trim",(x,y,z-.23),(.255,.24,.12))
                solid(x-.075,x+.075,y-.075,y+.075,z-STOREY,z-.13)

    for i in (0,1,2):
        z = BASE+STOREY*i
        wall(f"Level {i} • cross partition",(.29,-.12),0,1.22,
             [opening(-.10,.81,z,1.83,"door")],z,z+STOREY-.15,.19,7,True)
    for flight in range(2):
        z = BASE+flight*STOREY
        a,b,direction = (1.05,2.17,1) if flight == 0 else (2.32,3.48,-1)
        n = 13
        for i in range(n):
            t0,t1 = i/n,(i+1)/n
            start = sy0+(sy1-sy0)*(t0 if direction==1 else 1-t1)
            end = sy0+(sy1-sy0)*(t1 if direction==1 else 1-t0)
            top = z+STOREY*(i+1)/n
            block_bounds(7,"Stair • nosed treads","plank",a,b,start,end,top-.052,top)
            riser = start if direction==1 else end-.022
            block_bounds(7,"Stair • closed risers","wood",a,b,riser,riser+.022,top-STOREY/n,top-.043)
            floor_rect(a,b,start-.001,end+.001,top)
        start,end = (sy0,sy1) if direction==1 else (sy1,sy0)
        navigation["stairs"].append([a,b,sy0,sy1,z,z+STOREY,direction])
        for x in (a+.032,b-.032):
            beam(7,"Stair • timber stringers","wood",(x,start,z-.045),(x,end,z+STOREY-.045),.095,.18)
            beam(7,"Stair • handrails","trim",(x,start,z+.85),(x,end,z+STOREY+.85),.075)
            for t in (0,.25,.50,.75,1):
                base = z+STOREY*t
                yy = start+(end-start)*t
                box(7,"Stair • balusters and newels","wood",(x,yy,base+.44),(.05,.05,.88))
    for i in (1,2):
        z = BASE+STOREY*i
        for x in (sx0,sx1):
            beam(7,"Landing guardrails","trim",(x,sy0,z+.87),(x,sy1,z+.87),.065)
            for y in np.linspace(sy0,sy1,8):
                box(7,"Landing guardrails","wood",(x,y,z+.44),(.065,.065,.88))
            solid(x-.04,x+.04,sy0,sy1,z,z+.91)
        y, a,b = (sy0,sx0,sx1) if i == 1 else (sy1,sx0,sx1)
        # The other end stays open as the main arrival and departure landing.
        beam(7,"Landing guardrails","trim",(a,y,z+.87),(b,y,z+.87),.065)
        for x in np.linspace(a,b,7):
            box(7,"Landing guardrails","wood",(x,y,z+.44),(.065,.065,.88))
        solid(a,b,y-.04,y+.04,z,z+.91)
    furniture()
    for z in (BASE,BASE+STOREY,BASE+2*STOREY):
        for x,y in ((-2.19,-3.28),(-2.19,3.61),(.55,-1.65)):
            box(7,"Lantern • brass housings","bronze",(x+.13,y,z+1.38),(.13,.16,.22))
            light("Interior lantern", "POINT", (x+.27,y,z+1.44), 27, (1,.73,.49), .16)


def street():
    box(9,"Swotha lane • earth bed","road",(0,0,-.09),(36,42,.18),.05)
    floor_rect(-18,18,-21,21,0)
    for j,y in enumerate(np.arange(-8.45,11.3,.144)):
        for x in np.arange(5.0+(j%2)*.112,9.8,.224):
            dust = sin(x*1.5+y*.72)+.62*sin(y*2.37-x*3.23)
            if x < 5.35 or dust < .55 or rng.random() < .12:
                box(9,"Street paving • staggered repairs","stone" if dust>.24 else "brick",
                    (x,y,.004+rng.uniform(-.006,.006)),(.217,.136,.022),.005,value=.98)
    for j,y in enumerate(np.arange(6.95,10.1,.168)):
        for x in np.arange(-5.0+(j%2)*.132,5.5,.264):
            box(9,"Courtyard staggered brick apron","brick",(x,y,.009),(.256,.159,.027),.004,value=.94)
    for j,y in enumerate(np.arange(-COURT_Y,COURT_Y,.142)):
        for x in np.arange(-5.1+(j%2)*.115,COURT_X-.39,.23):
            box(9,"Inner court brick pavement","brick",(x,y,.007),(.224,.136,.026),.005,value=.91)
    for y in np.arange(-7.0,10.3,.47):
        box(9,"Gutter kerb and drain edge","stone",(5.02,y,.022),(.132,.455,.068),.009)
    for x,y,rad in ((-3.6,-7.7,.43),(-4.12,-7.45,.35),(-2.93,-7.46,.21),(-3.7,7.36,.28),(-3.5,8.23,.25),
                    (3.61,7.77,.27),(3.81,8.43,.29),(-3.3,2.03,.31),(-3.31,-2.05,.34)):
        planter(x,y,rad)
    for _ in range(36):
        x,y = rng.uniform(-5.1,-3.5),rng.uniform(-8.8,-8.12)
        box(9,"Loose clay and rubble","brick",(x,y,rng.uniform(.022,.055)),
            (rng.uniform(.071,.18),rng.uniform(.07,.13),rng.uniform(.047,.105)),.011)
    # The recessed context marks the lane and stays subordinate to the house.
    for j,(x,y,w,d,h) in enumerate(((1.7,12.06,4.7,2.85,7.12),(6.42,12.96,4.78,3.26,7.98),
                                    (10.95,13.80,4.1,3.42,6.38))):
        box(9,"Neighboring brick volumes","brick",(x,y,h/2),(w,d,h),.012,value=.92)
        for z in np.arange(1.30,h-.82,2.04):
            for u in (-w*.24,w*.24):
                box(9,"Neighboring dark window bays","wood",(x+u,y-d/2-.023,z),(.73,.12,.87))
                for dz in (-.44,.46):
                    box(9,"Neighboring stone sills","stone",(x+u,y-d/2-.048,z+dz),(.91,.20,.09))
        for z in np.arange(2.16,h-.08,2.04):
            box(9,"Neighboring stringcourses","stone",(x,y-d/2-.015,z),(w,.135,.095))
        box(9,"Neighboring parapets","brick",(x,y-d/2+.08,h+.14),(w,.20,.34),.012)
        solid(x-w/2,x+w/2,y-d/2,y+d/2,0,h)


def planter(x,y,r):
    for mat, label, profile in (("brick","Terracotta planters",[(.65*r,.02),(r,.34),(r*1.02,.43),(.87*r,.43),(.82*r,.37)]),
                                ("road","Planter soil",[(.84*r,.369),(0,.369)])):
        n = 12
        vertices = [(x+cos(i*2*pi/n)*radius,y+sin(i*2*pi/n)*radius,z)
                    for radius,z in profile for i in range(n)]
        faces = [(j*n+i,j*n+(i+1)%n,(j+1)*n+(i+1)%n,(j+1)*n+i)
                 for j in range(len(profile)-1) for i in range(n)]
        poly(9,label,mat,vertices,faces)
    for i in range(13):
        angle = rng.uniform(0,2*pi)
        dx,dy = cos(angle)*rng.uniform(.11,r),sin(angle)*rng.uniform(.11,r)
        z = rng.uniform(.51,1.37)*(1 if r>.28 else .82)
        beam(9,"Shrub twigs","wood",(x,y,.37),(x+dx,y+dy,z),.008)
        for k in range(6):
            u = (k+3)/9
            a = angle+k*2.4
            q = Vector((x+dx*u,y+dy*u,.37+(z-.37)*u))
            v = Vector((cos(a)*.112,sin(a)*.112,.062))
            tangent = Vector((-sin(a)*.027,cos(a)*.027,0))
            poly(9,"Shrub leaves","leaf",[tuple(p) for p in (q,q+v*.53+tangent,q+v,q+v*.53-tangent,q+v*.52+Vector((0,0,.025)))],
                 [(0,1,4),(1,2,4),(2,3,4),(3,0,4),(3,2,1,0)])


def decorations():
    flag_mats = ["e0b12a","ba416c","3f9b88","db6638","36799a","ddc39c","779a4c"]
    for color in flag_mats:
        key = "flag-"+color
        palettes[key] = (color,)
        materials[key] = weathered_material("Cotton bunting "+color, 540, .14, .9, color)
        materials[key].use_backface_culling = False
    for j,(start,end,sag,bunting) in enumerate((
        ((-6.8,-6.91,5.43),(11.2,-6.23,4.95),.61,True),
        ((-.94,-6.83,4.69),(12.01,4.23,4.73),.58,True),
        ((2.45,-7.62,4.76),(9.72,10.02,4.41),.55,True),
        ((-7.1,-7.2,5.85),(10.2,-6.62,4.98),.36,False),
        ((-7.1,-7.4,5.49),(10.2,-6.3,4.62),.48,False),
        ((5.2,-7.34,6.22),(9.4,11.07,8.75),.49,False))):
        a,b = Vector(start),Vector(end)
        def point(t):
            return a.lerp(b,t)-Vector((0,0,sag*4*t*(1-t)))
        length = (b-a).length
        count = ceil(length/.22)
        for i in range(count):
            beam(11,"Pennant cords" if bunting else "Overhead utility wires","iron",
                 point(i/count),point((i+1)/count),.011 if bunting else .016)
        if bunting:
            count = ceil(length/.47)
            for i in range(count):
                t = (i+.28)/count
                p,q = point(t),point(t+.28/length)
                tip = (p+q)*.5+Vector((rng.uniform(-.11,.11),rng.uniform(-.16,.16),rng.uniform(-.41,-.27)))
                middle = (p+q+tip)/3+Vector((0,.036,0))
                key = "flag-"+flag_mats[(i*3+j*5)%len(flag_mats)]
                poly(11,"Street pennants",key,[tuple(v) for v in (p,q,tip,middle)],
                     [(0,1,3),(1,2,3),(2,0,3)])


def light(name, kind, location, energy, color, size):
    data = bpy.data.lights.new(name, kind)
    data.energy, data.color = energy, color
    if kind == "POINT":
        data.shadow_soft_size = size
    if kind == "AREA":
        data.shape, data.size = "DISK", size
    if kind == "SUN":
        data.angle = size
    obj = bpy.data.objects.new(name,data)
    groups[10].objects.link(obj)
    obj.location = location
    return obj


def aim(obj,target):
    obj.rotation_euler = (Vector(target)-obj.location).to_track_quat("-Z","Y").to_euler()


def camera(name, pos, target, lens, ortho=None):
    data = bpy.data.cameras.new(name)
    data.lens = lens
    if ortho:
        data.type, data.ortho_scale = "ORTHO", ortho
    obj = bpy.data.objects.new(name,data)
    groups[10].objects.link(obj)
    obj.location = pos
    aim(obj,target)
    return obj


def build():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    for i,name in enumerate(COLLECTIONS,1):
        groups[i] = collection(name)
    build_materials()
    facade()
    roofs()
    street()
    decorations()
    interior()

    for (i,label,key),mesh in batches.items():
        mesh.object(label,groups[i],materials[key], .74 if key in ("wood","trim","plank") else .57)
    scene = bpy.context.scene
    world = bpy.data.worlds.new("Warm overcast sky")
    scene.world, world.use_nodes = world,True
    node = world.node_tree.nodes["Background"]
    node.inputs["Color"].default_value = (.70,.77,.88,1)
    node.inputs["Strength"].default_value = .72
    # Use a pale photographic sky and independent soft diffuse illumination.
    sky = world.node_tree.nodes.new("ShaderNodeBackground")
    sky.inputs["Color"].default_value = (.84,.87,.92,1)
    sky.inputs["Strength"].default_value = 1.70
    path = world.node_tree.nodes.new("ShaderNodeLightPath")
    mix = world.node_tree.nodes.new("ShaderNodeMixShader")
    links = world.node_tree.links
    links.new(path.outputs["Is Camera Ray"],mix.inputs[0])
    links.new(node.outputs[0],mix.inputs[1])
    links.new(sky.outputs[0],mix.inputs[2])
    links.new(mix.outputs[0],world.node_tree.nodes["World Output"].inputs[0])
    aim(light("Soft morning sun","SUN",(-3.7,-8,14),1.35,(1,.89,.77),.26),(0,0,2.4))
    aim(light("Open sky fill","AREA",(7,-7,10),1250,(.81,.88,1),11),(0,0,3.5))
    aim(light("Interior ambient bounce","AREA",(-.18,.65,2.05),28,(1,.83,.64),1.45),(1.6,3.5,1.04))
    aim(light("Interior courtyard spill","AREA",(-1.8,5.7,1.88),30,(.73,.85,1),1.35),(-.9,1.0,.64))

    views = [
        ("reference_angle", camera("01 • Getty street-corner alignment",(8.1,-15.15,1.68),(1.15,-2.23,4.48),35)),
        ("isometric", camera("02 • Elevated three-quarter",(18,-23,17.0),(0,-.52,4.30),48,22.7)),
        ("rooftop", camera("03 • Dormer, hip and clay tile detail",(5.2,-11.3,11.0),(-.54,-4.74,8.62),49)),
        ("interior", camera("04 • Timber stair and brick passage",(-.22,.77,BASE+1.19),(1.49,3.28,BASE+1.02),18)),
        ("front",camera("05 • Short street elevation",(0,-22,3.92),(0,0,3.92),44,11.4)),
        ("side",camera("06 • Long street elevation",(23,0,3.96),(0,0,3.96),44,16.5)),
        ("rear",camera("07 • Courtyard elevation",(-11.8,.5,6.3),(-1.3,0,3.85),27)),
        ("street",camera("08 • Eye-level lane approach",(8.7,3.6,1.60),(4.08,-3.8,3.25),26)),
        ("courtyard",camera("09 • Courtyard returns and carved bays",(-12.5,-10.6,13.7),(-1.0,-.05,4.12),40,20.1)),
    ]
    navigation.update(eye=1.6, spawn=[-.77,-9.4,0], orbit=[14.8,-19.3,11.0], target=[0,0,4.19],
                      interior=[-.77,-4.92,BASE+.007])
    data = bpy.data.objects.new("Walkthrough navigation",None)
    data.empty_display_size = .001
    data["walkthrough"] = json.dumps(navigation,separators=(",",":"))
    groups[9].objects.link(data)
    assert any(a<-.77<b and c<-9.4<d and z==0 for a,b,c,d,z in navigation["floors"])
    assert all(not(a<-.77<b and c<-6.1<d and lo<BASE+1.60<hi)
               for a,b,c,d,lo,hi in navigation["solids"])
    assert len(navigation["stairs"])==2

    scene.unit_settings.system = "METRIC"
    scene["Subject"] = "Newa Chén (Shrestha House), Swotha, Patan"
    scene["Evidence"] = "Street elevations and silhouette from Getty 557985273. Interior is conceptual."
    scene.render.engine = "CYCLES"
    scene.cycles.use_denoising = True
    scene.cycles.max_bounces = 5
    scene.cycles.diffuse_bounces = 3
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGB"
    scene.view_settings.view_transform = "AgX"
    scene.view_settings.look = "AgX - Medium Low Contrast"
    scene.frame_end = len(views)
    for i,(_,cam) in enumerate(views,1):
        scene.timeline_markers.new(cam.name,frame=i).camera = cam
    scene.frame_set(2)
    scene.camera = views[1][1]
    for screen in bpy.data.screens:
        for area in screen.areas:
            if area.type == "VIEW_3D":
                view = area.spaces.active
                view.clip_end = 200
                view.region_3d.view_perspective = "ORTHO"
                view.region_3d.view_rotation = views[1][1].rotation_euler.to_quaternion()
                view.region_3d.view_location = (0,0,4)
                view.region_3d.view_distance = 23
                view.shading.color_type = "MATERIAL"
    return scene, views


def resolution(scene, label, draft=False):
    scene.render.resolution_x, scene.render.resolution_y = (
        (1060,1200) if label == "reference_angle" else (1440,1000))
    scene.render.resolution_percentage = 40 if draft else 100
    scene.cycles.samples = 10 if draft else 28


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--draft", action="store_true", help="Render small previews in a temporary folder.")
    parser.add_argument("--render-only", action="store_true", help="Render cameras from an already opened project.")
    parser.add_argument("--view", choices=("reference_angle","isometric","rooftop","interior","courtyard"))
    args = parser.parse_args(sys.argv[sys.argv.index("--")+1:] if "--" in sys.argv else [])
    if args.render_only:
        scene = bpy.context.scene
        labels = ("reference_angle","isometric","rooftop","interior","front","side","rear","street","courtyard")
        views = [(label,marker.camera) for label,marker in zip(labels,sorted(scene.timeline_markers,key=lambda item:item.frame))]
    else:
        scene,views = build()
        if not args.draft:
            resolution(scene,"isometric")
            for obj in groups[11].objects:
                obj["decoration"] = True
            for obj in groups[9].objects:
                if obj.type=="MESH" and "Neighboring" in obj.name:
                    obj["context"] = True
            bpy.context.preferences.filepaths.save_version = 0
            scene.render.filepath = "//../renders/isometric.png"
            assert bpy.ops.wm.save_as_mainfile(filepath=str(ROOT/"blender"/f"{NAME}.blend"),compress=True) == {"FINISHED"}
            result = bpy.ops.export_scene.gltf(
                filepath=str(ROOT/"exports"/f"{NAME}.glb"),export_format="GLB",
                export_animations=False,export_extras=True,export_vertex_color="MATERIAL",
                export_cameras=False,export_lights=False,export_normals=True,
                export_gpu_instances=True,export_draco_mesh_compression_enable=True,export_draco_position_quantization=15,
                export_draco_texcoord_quantization=12,export_draco_normal_quantization=10,
                export_draco_color_quantization=8)
            assert result == {"FINISHED"}
            return
    out = Path("/tmp/newari-house-draft") if args.draft else ROOT/"renders"
    out.mkdir(exist_ok=True,parents=True)
    for i,(label,cam) in enumerate(views,1):
        if label not in ("reference_angle","isometric","rooftop","interior","courtyard") or args.view and label != args.view:
            continue
        scene.frame_set(i)
        scene.camera = cam
        resolution(scene,label,args.draft)
        scene.render.filepath = str(out/(label+".png"))
        bpy.ops.render.render(write_still=True)


if __name__ == "__main__":
    main()
