"""Headless Blender 5.3 renderer for Castle of the Winds: Reborn title screen assets.

Renders into scripts/.blender_title_renders/:
  - reborn_bg.png          (960x540 opaque RGB Norse citadel backdrop)
  - reborn_logo.png        (960x360 transparent RGBA 3D forged title crest)
  - hero_slash_00..09.png  (320x320 transparent RGBA articulated dwarf Huskarl poses)
"""

from __future__ import annotations

import math
import os
import bpy
import bmesh
from mathutils import Euler, Matrix, Vector

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), ".blender_title_renders")
os.makedirs(OUT_DIR, exist_ok=True)

FONT_COPPERPLATE = "/System/Library/Fonts/Supplemental/Copperplate.ttc"
FONT_IMPACT = "/System/Library/Fonts/Supplemental/Impact.ttf"


# ---------------------------------------------------------------------------
# Scene & Material Helpers (Blender 5.3 EEVEE)
# ---------------------------------------------------------------------------

def reset_scene(width: int, height: int, transparent: bool, samples: int = 32):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.engine = "BLENDER_EEVEE"
    scene.render.resolution_x = width
    scene.render.resolution_y = height
    scene.render.resolution_percentage = 100
    scene.render.film_transparent = transparent
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGBA" if transparent else "RGB"
    if hasattr(scene.eevee, "taa_render_samples"):
        scene.eevee.taa_render_samples = samples
    if hasattr(scene.eevee, "use_shadows"):
        scene.eevee.use_shadows = True
    if hasattr(scene.view_settings, "view_transform"):
        try:
            scene.view_settings.view_transform = "Standard"
        except Exception:
            pass
    scene.view_settings.exposure = 0.0

    world = bpy.data.worlds.new("NorseWorld")
    scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    if bg:
        bg.inputs[0].default_value = (0.04, 0.05, 0.11, 1.0)
        bg.inputs[1].default_value = 0.8
    return scene


def make_mat(
    name: str,
    base_color: tuple[float, float, float],
    metallic: float = 0.0,
    roughness: float = 0.45,
    emission: tuple[float, float, float] | None = None,
    emission_strength: float = 0.0,
    coat: float = 0.0,
    alpha: float = 1.0,
):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    if bsdf:
        bsdf.inputs["Base Color"].default_value = (*base_color, 1.0)
        bsdf.inputs["Metallic"].default_value = metallic
        bsdf.inputs["Roughness"].default_value = roughness
        if "Coat Weight" in bsdf.inputs:
            bsdf.inputs["Coat Weight"].default_value = coat
        if emission is not None:
            bsdf.inputs["Emission Color"].default_value = (*emission, 1.0)
            bsdf.inputs["Emission Strength"].default_value = emission_strength
        if "Alpha" in bsdf.inputs:
            bsdf.inputs["Alpha"].default_value = alpha
    return mat


def add_light(scene, name: str, kind: str, loc, rot_deg, energy: float, color, size: float = 3.0):
    ldata = bpy.data.lights.new(name=name, type=kind)
    ldata.energy = energy
    ldata.color = color
    if kind == "AREA":
        ldata.size = size
    elif kind == "POINT":
        ldata.shadow_soft_size = size * 0.15
    lobj = bpy.data.objects.new(name, ldata)
    scene.collection.objects.link(lobj)
    lobj.location = loc
    lobj.rotation_euler = Euler([math.radians(a) for a in rot_deg], "XYZ")
    return lobj


def link_obj(obj, parent=None):
    bpy.context.scene.collection.objects.link(obj)
    if parent is not None:
        obj.parent = parent
    return obj


def set_smooth(obj, smooth: bool = True):
    if obj.type == "MESH" and obj.data:
        for p in obj.data.polygons:
            p.use_smooth = smooth


def make_empty(name: str, loc=(0, 0, 0), rot=(0, 0, 0), parent=None):
    obj = bpy.data.objects.new(name, None)
    obj.empty_display_size = 0.2
    obj.location = loc
    obj.rotation_euler = rot
    return link_obj(obj, parent)


def make_box(name: str, loc, size, mat, rot=(0, 0, 0), bevel: float = 0.0, parent=None):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=size, verts=bm.verts)
    if bevel > 0:
        bmesh.ops.bevel(bm, geom=bm.edges[:], offset=bevel, segments=2, affect="EDGES")
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    obj.location = loc
    obj.rotation_euler = rot
    obj.data.materials.append(mat)
    set_smooth(obj, bevel > 0)
    return link_obj(obj, parent)


def make_sphere(name: str, loc, r: float, mat, scale=(1, 1, 1), rot=(0, 0, 0), segs: int = 20, rings: int = 14, parent=None):
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=segs, v_segments=rings, radius=r)
    if scale != (1, 1, 1):
        bmesh.ops.scale(bm, vec=scale, verts=bm.verts)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    obj.location = loc
    obj.rotation_euler = rot
    obj.data.materials.append(mat)
    set_smooth(obj, True)
    return link_obj(obj, parent)


def make_cone(name: str, loc, r1: float, r2: float, depth: float, mat, verts: int = 16, rot=(0, 0, 0), scale=(1, 1, 1), parent=None):
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=verts, radius1=r1, radius2=r2, depth=depth)
    if scale != (1, 1, 1):
        bmesh.ops.scale(bm, vec=scale, verts=bm.verts)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    obj.location = loc
    obj.rotation_euler = rot
    obj.data.materials.append(mat)
    set_smooth(obj, verts >= 10)
    return link_obj(obj, parent)


def make_cyl(name: str, loc, r: float, depth: float, mat, verts: int = 16, rot=(0, 0, 0), scale=(1, 1, 1), parent=None):
    return make_cone(name, loc, r, r, depth, mat, verts=verts, rot=rot, scale=scale, parent=parent)


def make_torus(name: str, loc, major_r: float, minor_r: float, mat, rot=(0, 0, 0), major_segs: int = 24, minor_segs: int = 10, scale=(1, 1, 1), parent=None):
    bm = bmesh.new()
    for i in range(major_segs):
        theta = (2.0 * math.pi * i) / major_segs
        ct, st = math.cos(theta), math.sin(theta)
        for j in range(minor_segs):
            phi = (2.0 * math.pi * j) / minor_segs
            cp, sp = math.cos(phi), math.sin(phi)
            x = (major_r + minor_r * cp) * ct
            y = (major_r + minor_r * cp) * st
            z = minor_r * sp
            bm.verts.new((x, y, z))
    bm.verts.ensure_lookup_table()
    for i in range(major_segs):
        ni = (i + 1) % major_segs
        for j in range(minor_segs):
            nj = (j + 1) % minor_segs
            v1 = bm.verts[i * minor_segs + j]
            v2 = bm.verts[ni * minor_segs + j]
            v3 = bm.verts[ni * minor_segs + nj]
            v4 = bm.verts[i * minor_segs + nj]
            bm.faces.new((v1, v2, v3, v4))
    if scale != (1, 1, 1):
        bmesh.ops.scale(bm, vec=scale, verts=bm.verts)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    obj.location = loc
    obj.rotation_euler = rot
    obj.data.materials.append(mat)
    set_smooth(obj, True)
    return link_obj(obj, parent)


def make_curved_horn(name: str, side: float, mat, parent=None):
    """Build a dramatic curved Viking horn sweeping outward and upward."""
    bm = bmesh.new()
    rings = 14
    segs = 12
    ring_verts = []
    for i in range(rings + 1):
        t = i / rings
        # Curve outward (x), slightly back then forward (y), strongly upward (z)
        cx = side * (0.20 + 0.24 * math.sin(t * 1.45) + 0.08 * t)
        cy = -0.02 + 0.07 * math.sin(t * math.pi) - 0.14 * (t ** 1.6)
        cz = 0.06 + 0.34 * (t ** 1.25)
        r = 0.068 * (1.0 - 0.86 * (t ** 1.15)) + 0.005
        # Approximate tangent
        tangent = Vector((side * 0.25, -0.10 * t, 0.36)).normalized()
        up = Vector((0, 1, 0))
        binorm = tangent.cross(up).normalized()
        norm = binorm.cross(tangent).normalized()
        rv = []
        for j in range(segs):
            ang = 2.0 * math.pi * j / segs
            p = Vector((cx, cy, cz)) + (binorm * math.cos(ang) + norm * math.sin(ang)) * r
            rv.append(bm.verts.new(p))
        ring_verts.append(rv)
    for i in range(rings):
        for j in range(segs):
            nj = (j + 1) % segs
            bm.faces.new((ring_verts[i][j], ring_verts[i + 1][j], ring_verts[i + 1][nj], ring_verts[i][nj]))
    # Cap tip
    tip_c = bm.verts.new(
        sum((v.co for v in ring_verts[-1]), Vector()) / segs
    )
    for j in range(segs):
        nj = (j + 1) % segs
        bm.faces.new((ring_verts[-1][j], tip_c, ring_verts[-1][nj]))
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    obj.data.materials.append(mat)
    set_smooth(obj, True)
    return link_obj(obj, parent)


def make_bearded_axe_head(name: str, mat_steel, mat_edge, mat_rune, parent=None):
    """Build a heavy double-layer bearded Norse battle-axe head."""
    # Main steel blade cheek
    bm = bmesh.new()
    # Profile points in (X=outward, Z=vertical)
    profile = [
        (0.03, 0.10),
        (0.18, 0.17),
        (0.36, 0.27),
        (0.42, 0.12),
        (0.41, -0.10),
        (0.33, -0.34),
        (0.18, -0.22),
        (0.12, -0.08),
        (0.03, -0.06),
    ]
    front_v = [bm.verts.new((x, -0.025, z)) for (x, z) in profile]
    back_v = [bm.verts.new((x, 0.025, z)) for (x, z) in profile]
    # Taper outward edge thinner
    for idx in (2, 3, 4, 5):
        front_v[idx].co.y = -0.008
        back_v[idx].co.y = 0.008
    bm.faces.new(front_v)
    bm.faces.new(list(reversed(back_v)))
    n = len(profile)
    for i in range(n):
        ni = (i + 1) % n
        bm.faces.new((front_v[i], back_v[i], back_v[ni], front_v[ni]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    blade = bpy.data.objects.new(name, mesh)
    blade.data.materials.append(mat_steel)
    set_smooth(blade, False)
    link_obj(blade, parent)

    # Glowing molten cutting edge strip
    bm_e = bmesh.new()
    edge_pts = [
        (0.35, 0.27),
        (0.44, 0.12),
        (0.43, -0.10),
        (0.34, -0.36),
        (0.30, -0.31),
        (0.38, -0.09),
        (0.39, 0.11),
        (0.32, 0.24),
    ]
    ef = [bm_e.verts.new((x, -0.011, z)) for (x, z) in edge_pts]
    eb = [bm_e.verts.new((x, 0.011, z)) for (x, z) in edge_pts]
    bm_e.faces.new(ef)
    bm_e.faces.new(list(reversed(eb)))
    for i in range(len(edge_pts)):
        ni = (i + 1) % len(edge_pts)
        bm_e.faces.new((ef[i], eb[i], eb[ni], ef[ni]))
    bmesh.ops.recalc_face_normals(bm_e, faces=bm_e.faces[:])
    mesh_e = bpy.data.meshes.new(name + "_Edge")
    bm_e.to_mesh(mesh_e)
    bm_e.free()
    edge_obj = bpy.data.objects.new(name + "_Edge", mesh_e)
    edge_obj.data.materials.append(mat_edge)
    link_obj(edge_obj, parent)

    # Glowing cyan Norse rune sigil on blade cheek (both sides)
    make_box(name + "_RuneV", (0.24, 0.0, 0.01), (0.025, 0.056, 0.18), mat_rune, parent=parent)
    make_box(name + "_RuneD1", (0.27, 0.0, 0.05), (0.022, 0.056, 0.11), mat_rune, rot=(0, 0.65, 0), parent=parent)
    make_box(name + "_RuneD2", (0.27, 0.0, -0.04), (0.022, 0.056, 0.11), mat_rune, rot=(0, -0.65, 0), parent=parent)
    return blade


def make_slash_arc(name: str, mat_core, mat_outer, parent=None):
    """Build a dramatic tapered 3D crescent slash arc mesh."""
    bm = bmesh.new()
    segs = 28
    r_outer = 1.28
    r_inner = 0.72
    span = math.radians(155)
    start_a = -span * 0.5
    outer_top, outer_bot, inner_top, inner_bot = [], [], [], []
    for i in range(segs + 1):
        t = i / segs
        ang = start_a + span * t
        # Taper thickness cleanly at ends
        taper = math.sin(t * math.pi) ** 0.75
        ri = r_outer - (r_outer - r_inner) * taper
        ro = r_outer + 0.08 * taper
        th = 0.035 * taper + 0.003
        ca, sa = math.cos(ang), math.sin(ang)
        outer_top.append(bm.verts.new((ca * ro, sa * ro, th)))
        outer_bot.append(bm.verts.new((ca * ro, sa * ro, -th)))
        inner_top.append(bm.verts.new((ca * ri, sa * ri, th * 0.4)))
        inner_bot.append(bm.verts.new((ca * ri, sa * ri, -th * 0.4)))
    for i in range(segs):
        bm.faces.new((inner_top[i], outer_top[i], outer_top[i + 1], inner_top[i + 1]))
        bm.faces.new((outer_bot[i], inner_bot[i], inner_bot[i + 1], outer_bot[i + 1]))
        bm.faces.new((outer_top[i], outer_bot[i], outer_bot[i + 1], outer_top[i + 1]))
        bm.faces.new((inner_bot[i], inner_top[i], inner_top[i + 1], inner_bot[i + 1]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    arc = bpy.data.objects.new(name, mesh)
    arc.data.materials.append(mat_core)
    set_smooth(arc, True)
    link_obj(arc, parent)

    # Second thin hot outer shock-streak
    bm2 = bmesh.new()
    o2t, o2b, i2t, i2b = [], [], [], []
    for i in range(segs + 1):
        t = i / segs
        ang = start_a + span * t
        taper = math.sin(t * math.pi) ** 0.9
        ro = r_outer + 0.18 * taper
        ri = r_outer + 0.04 * taper
        th = 0.015 * taper + 0.002
        ca, sa = math.cos(ang), math.sin(ang)
        o2t.append(bm2.verts.new((ca * ro, sa * ro, th)))
        o2b.append(bm2.verts.new((ca * ro, sa * ro, -th)))
        i2t.append(bm2.verts.new((ca * ri, sa * ri, th * 0.4)))
        i2b.append(bm2.verts.new((ca * ri, sa * ri, -th * 0.4)))
    for i in range(segs):
        bm2.faces.new((i2t[i], o2t[i], o2t[i + 1], i2t[i + 1]))
        bm2.faces.new((o2b[i], i2b[i], i2b[i + 1], o2b[i + 1]))
    bmesh.ops.recalc_face_normals(bm2, faces=bm2.faces[:])
    mesh2 = bpy.data.meshes.new(name + "_Outer")
    bm2.to_mesh(mesh2)
    bm2.free()
    arc2 = bpy.data.objects.new(name + "_Outer", mesh2)
    arc2.data.materials.append(mat_outer)
    set_smooth(arc2, True)
    link_obj(arc2, parent)
    return arc, arc2


# ---------------------------------------------------------------------------
# RENDER 1: REBORN NORSE CITADEL BACKDROP (960x540)
# ---------------------------------------------------------------------------

def make_mountain_mat():
    mat = bpy.data.materials.new("NorseMountain")
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()

    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Roughness"].default_value = 0.82

    geom = nt.nodes.new("ShaderNodeNewGeometry")
    sep = nt.nodes.new("ShaderNodeSeparateXYZ")
    nt.links.new(geom.outputs["Normal"], sep.inputs["Vector"])

    noise = nt.nodes.new("ShaderNodeTexNoise")
    noise.inputs["Scale"].default_value = 3.2
    noise.inputs["Detail"].default_value = 6.0

    # Combine Normal.Z with subtle noise for rugged snow line
    add_n = nt.nodes.new("ShaderNodeMath")
    add_n.operation = "MULTIPLY_ADD"
    add_n.inputs[1].default_value = 0.22
    nt.links.new(noise.outputs["Fac"], add_n.inputs[0])
    nt.links.new(sep.outputs["Z"], add_n.inputs[2])

    ramp = nt.nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].position = 0.56
    ramp.color_ramp.elements[0].color = (0.045, 0.055, 0.095, 1.0)  # Dark obsidian slate
    ramp.color_ramp.elements[1].position = 0.72
    ramp.color_ramp.elements[1].color = (0.76, 0.85, 0.96, 1.0)    # Moonlit snow

    bump = nt.nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.45
    nt.links.new(noise.outputs["Fac"], bump.inputs["Height"])
    nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])

    nt.links.new(add_n.outputs["Value"], ramp.inputs["Fac"])
    nt.links.new(ramp.outputs["Color"], bsdf.inputs["Base Color"])
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    return mat


def make_aurora_mat(color_a, color_b):
    mat = bpy.data.materials.new("AuroraRibbon")
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Base Color"].default_value = (0.0, 0.0, 0.0, 1.0)
    bsdf.inputs["Roughness"].default_value = 1.0
    bsdf.inputs["Emission Strength"].default_value = 4.2

    tc = nt.nodes.new("ShaderNodeTexCoord")
    sep = nt.nodes.new("ShaderNodeSeparateXYZ")
    nt.links.new(tc.outputs["UV"], sep.inputs["Vector"])

    noise = nt.nodes.new("ShaderNodeTexNoise")
    noise.inputs["Scale"].default_value = 12.0
    noise.inputs["Detail"].default_value = 4.0
    # Stretch vertically for aurora curtains
    map_n = nt.nodes.new("ShaderNodeMapping")
    map_n.inputs["Scale"].default_value = (6.0, 0.4, 1.0)
    nt.links.new(tc.outputs["UV"], map_n.inputs["Vector"])
    nt.links.new(map_n.outputs["Vector"], noise.inputs["Vector"])

    # Vertical fade (strongest in middle-bottom, fading softly up/down)
    v_ramp = nt.nodes.new("ShaderNodeValToRGB")
    v_ramp.color_ramp.elements[0].position = 0.0
    v_ramp.color_ramp.elements[0].color = (0.0, 0.0, 0.0, 1.0)
    e_mid = v_ramp.color_ramp.elements.new(0.28)
    e_mid.color = (1.0, 1.0, 1.0, 1.0)
    v_ramp.color_ramp.elements[2].position = 1.0
    v_ramp.color_ramp.elements[2].color = (0.0, 0.0, 0.0, 1.0)
    nt.links.new(sep.outputs["Y"], v_ramp.inputs["Fac"])

    # Horizontal fade so aurora ribbons never show hard rectangular ends
    h_ramp = nt.nodes.new("ShaderNodeValToRGB")
    h_ramp.color_ramp.elements[0].position = 0.0
    h_ramp.color_ramp.elements[0].color = (0.0, 0.0, 0.0, 1.0)
    eh1 = h_ramp.color_ramp.elements.new(0.18)
    eh1.color = (1.0, 1.0, 1.0, 1.0)
    eh2 = h_ramp.color_ramp.elements.new(0.82)
    eh2.color = (1.0, 1.0, 1.0, 1.0)
    h_ramp.color_ramp.elements[3].position = 1.0
    h_ramp.color_ramp.elements[3].color = (0.0, 0.0, 0.0, 1.0)
    nt.links.new(sep.outputs["X"], h_ramp.inputs["Fac"])

    c_ramp = nt.nodes.new("ShaderNodeValToRGB")
    c_ramp.color_ramp.elements[0].position = 0.15
    c_ramp.color_ramp.elements[0].color = (*color_a, 1.0)
    c_ramp.color_ramp.elements[1].position = 0.85
    c_ramp.color_ramp.elements[1].color = (*color_b, 1.0)
    nt.links.new(sep.outputs["Y"], c_ramp.inputs["Fac"])

    bsdf.inputs["Emission Strength"].default_value = 1.65

    mult = nt.nodes.new("ShaderNodeMath")
    mult.operation = "MULTIPLY"
    nt.links.new(v_ramp.outputs["Color"], mult.inputs[0])
    nt.links.new(noise.outputs["Fac"], mult.inputs[1])

    mult_h = nt.nodes.new("ShaderNodeMath")
    mult_h.operation = "MULTIPLY"
    nt.links.new(mult.outputs["Value"], mult_h.inputs[0])
    nt.links.new(h_ramp.outputs["Color"], mult_h.inputs[1])

    mult2 = nt.nodes.new("ShaderNodeMath")
    mult2.operation = "MULTIPLY"
    mult2.inputs[1].default_value = 0.58
    nt.links.new(mult_h.outputs["Value"], mult2.inputs[0])

    nt.links.new(c_ramp.outputs["Color"], bsdf.inputs["Emission Color"])
    nt.links.new(mult2.outputs["Value"], bsdf.inputs["Alpha"])
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    return mat


def build_mountain_ridge(name: str, x_range, y_pos: float, z_base: float, height: float, seed: float, mat):
    bm = bmesh.new()
    nx, ny = 42, 14
    x0, x1 = x_range
    grid = []
    for j in range(ny):
        ty = j / (ny - 1)
        y = y_pos + (ty - 0.5) * 8.0
        row = []
        for i in range(nx):
            tx = i / (nx - 1)
            x = x0 + (x1 - x0) * tx
            ridge_env = math.sin(ty * math.pi) ** 0.75
            jagged = (
                abs(math.sin(x * 0.24 + seed)) * 0.55
                + abs(math.cos(x * 0.52 - seed * 1.7 + y * 0.2)) * 0.32
                + math.sin(x * 1.15 + seed * 2.3) * 0.13
            )
            z = z_base + height * ridge_env * max(0.05, jagged)
            row.append(bm.verts.new((x, y, z)))
        grid.append(row)
    for j in range(ny - 1):
        for i in range(nx - 1):
            bm.faces.new((grid[j][i], grid[j][i + 1], grid[j + 1][i + 1], grid[j + 1][i]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    obj.data.materials.append(mat)
    set_smooth(obj, False)
    return link_obj(obj)


def build_aurora_ribbon(name: str, y_pos: float, z_base: float, width: float, h: float, phase: float, mat):
    bm = bmesh.new()
    segs = 40
    bot_v, top_v = [], []
    uv_layer = bm.loops.layers.uv.new("UVMap")
    for i in range(segs + 1):
        t = i / segs
        x = (t - 0.5) * width
        y = y_pos + math.sin(t * 5.2 + phase) * 3.4 + math.cos(t * 2.3 - phase) * 1.6
        z0 = z_base + math.sin(t * 4.0 + phase) * 1.1
        vb = bm.verts.new((x, y, z0))
        vt = bm.verts.new((x, y + 0.6, z0 + h + math.cos(t * 6.0 + phase) * 0.8))
        bot_v.append(vb)
        top_v.append(vt)
    for i in range(segs):
        f = bm.faces.new((bot_v[i], bot_v[i + 1], top_v[i + 1], top_v[i]))
        u0, u1 = i / segs, (i + 1) / segs
        uvs = [(u0, 0.0), (u1, 0.0), (u1, 1.0), (u0, 1.0)]
        for loop, uv in zip(f.loops, uvs):
            loop[uv_layer].uv = uv
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    obj.data.materials.append(mat)
    set_smooth(obj, True)
    return link_obj(obj)


def render_reborn_bg():
    scene = reset_scene(960, 540, transparent=False, samples=32)

    # Dramatic Norse twilight sky world shader
    wnt = scene.world.node_tree
    wnt.nodes.clear()
    wout = wnt.nodes.new("ShaderNodeOutputWorld")
    wbg = wnt.nodes.new("ShaderNodeBackground")
    wbg.inputs["Strength"].default_value = 1.0
    wtc = wnt.nodes.new("ShaderNodeTexCoord")
    wsep = wnt.nodes.new("ShaderNodeSeparateXYZ")
    wnt.links.new(wtc.outputs["Generated"], wsep.inputs["Vector"])
    wramp = wnt.nodes.new("ShaderNodeValToRGB")
    wramp.color_ramp.elements[0].position = 0.02
    wramp.color_ramp.elements[0].color = (0.28, 0.08, 0.13, 1.0)  # Fiery crimson-amber horizon
    e1 = wramp.color_ramp.elements.new(0.28)
    e1.color = (0.12, 0.09, 0.25, 1.0)  # Royal twilight purple
    wramp.color_ramp.elements[2].position = 0.68
    wramp.color_ramp.elements[2].color = (0.03, 0.04, 0.11, 1.0)  # Midnight indigo zenith
    wnt.links.new(wsep.outputs["Z"], wramp.inputs["Fac"])
    wnt.links.new(wramp.outputs["Color"], wbg.inputs["Color"])
    wnt.links.new(wbg.outputs["Background"], wout.inputs["Surface"])

    # Camera: dramatic low angle looking across chasm toward Castle of the Winds
    cam_data = bpy.data.cameras.new("BgCam")
    cam_data.lens = 25.0
    cam = bpy.data.objects.new("BgCam", cam_data)
    link_obj(cam)
    cam.location = (0.0, -12.6, 2.95)
    direction = Vector((0.0, 11.0, 4.35)) - cam.location
    cam.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
    scene.camera = cam

    # Materials
    m_mtn = make_mountain_mat()
    m_basalt = make_mat("Basalt", (0.09, 0.09, 0.13), metallic=0.1, roughness=0.82)
    m_castle_stone = make_mat("CastleStone", (0.16, 0.17, 0.23), metallic=0.08, roughness=0.72)
    m_dark_iron = make_mat("DarkIron", (0.06, 0.07, 0.10), metallic=0.88, roughness=0.34)
    m_roof_slate = make_mat("RoofSlate", (0.05, 0.08, 0.15), metallic=0.45, roughness=0.45)
    m_gold = make_mat("NorseGold", (0.92, 0.68, 0.18), metallic=0.92, roughness=0.22)
    m_win_amber = make_mat("WinAmber", (1.0, 0.58, 0.10), emission=(1.0, 0.48, 0.06), emission_strength=3.2)
    m_rune_cyan = make_mat("RuneCyan", (0.15, 0.88, 1.0), emission=(0.12, 0.82, 1.0), emission_strength=2.6)
    m_rune_gold = make_mat("RuneGold", (1.0, 0.68, 0.12), emission=(1.0, 0.56, 0.08), emission_strength=2.6)
    m_lava = make_mat("MoltenChasm", (0.95, 0.22, 0.02), emission=(1.0, 0.26, 0.03), emission_strength=3.0)
    m_flame_core = make_mat("FlameCore", (1.0, 0.90, 0.45), emission=(1.0, 0.82, 0.28), emission_strength=4.5)
    m_flame_mid = make_mat("FlameMid", (1.0, 0.36, 0.03), emission=(1.0, 0.34, 0.02), emission_strength=3.4)
    m_flame_tip = make_mat("FlameTip", (0.78, 0.08, 0.02), emission=(0.85, 0.10, 0.02), emission_strength=2.4)
    m_aurora1 = make_aurora_mat((0.04, 0.86, 0.68), (0.10, 0.48, 0.95))
    m_aurora2 = make_aurora_mat((0.08, 0.78, 0.95), (0.38, 0.20, 0.90))

    # Aurora ribbons
    build_aurora_ribbon("Aurora1", 34.0, 12.2, 50.0, 5.2, 0.4, m_aurora1)
    build_aurora_ribbon("Aurora2", 40.0, 14.5, 58.0, 6.2, 2.2, m_aurora2)

    # Layered jagged Norse mountain ranges
    build_mountain_ridge("MtnFar", (-38, 38), 32.0, -1.5, 17.5, 1.1, m_mtn)
    build_mountain_ridge("MtnMidL", (-32, -5), 19.0, -2.0, 13.5, 3.7, m_mtn)
    build_mountain_ridge("MtnMidR", (5, 32), 19.0, -2.0, 14.0, 5.4, m_mtn)

    # Molten volcanic chasm floor below
    make_box("MoltenFloor", (0, 6.0, -3.4), (36.0, 26.0, 0.4), m_lava)
    for x in (-7.5, -3.2, 2.8, 7.8):
        make_box(f"ChasmRock_{x}", (x, 4.5, -2.4), (3.8, 12.0, 2.2), m_basalt, rot=(0.05, 0.1, x * 0.1))

    # Central craggy peak supporting Castle of the Winds
    make_cone("CastleCrag", (0, 14.5, -0.4), 7.8, 4.8, 7.6, m_mtn, verts=12)
    make_box("CastleBaseWall", (0, 14.2, 3.6), (9.2, 5.8, 2.2), m_castle_stone, bevel=0.12)
    for cx in range(-4, 5):
        if cx != 0:
            make_box(f"Merlon_{cx}", (cx * 1.0, 11.4, 4.95), (0.55, 0.42, 0.55), m_castle_stone)

    # Castle of the Winds Fortress: central stepped keep + flanking watchtowers
    # Central Keep
    make_box("KeepBody", (0, 14.8, 6.3), (4.6, 3.6, 4.2), m_castle_stone, bevel=0.08)
    make_box("KeepRibL", (-2.15, 13.05, 6.4), (0.36, 0.32, 4.1), m_dark_iron)
    make_box("KeepRibR", (2.15, 13.05, 6.4), (0.36, 0.32, 4.1), m_dark_iron)
    make_box("KeepUpper", (0, 15.0, 9.1), (3.1, 2.8, 2.4), m_castle_stone, bevel=0.06)
    make_cone("KeepSteepRoof", (0, 15.0, 11.7), 2.55, 0.08, 3.0, m_roof_slate, verts=4, rot=(0, 0, math.radians(45)))
    make_cone("KeepSpire", (0, 15.0, 13.7), 0.18, 0.02, 1.4, m_gold, verts=8)
    # Glowing amber lancet windows on keep
    for wx in (-1.15, 0.0, 1.15):
        make_box(f"KeepWin1_{wx}", (wx, 12.96, 6.6), (0.36, 0.12, 1.15), m_win_amber)
    for wx in (-0.75, 0.75):
        make_box(f"KeepWin2_{wx}", (wx, 13.56, 9.1), (0.30, 0.12, 0.90), m_win_amber)

    # Flanking Watchtowers (inner + outer)
    towers = [
        (-3.2, 13.8, 6.8, 1.15, 5.2, 2.6),
        (3.2, 13.8, 6.8, 1.15, 5.2, 2.6),
        (-5.2, 15.2, 5.8, 1.05, 4.6, 2.3),
        (5.2, 15.2, 5.8, 1.05, 4.6, 2.3),
    ]
    for idx, (tx, ty, tz, tr, th, rh) in enumerate(towers):
        make_cyl(f"Tower_{idx}", (tx, ty, tz), tr, th, m_castle_stone, verts=10)
        make_cyl(f"TowerBand_{idx}", (tx, ty, tz + th * 0.45), tr * 1.08, 0.35, m_dark_iron, verts=10)
        make_cone(f"TowerRoof_{idx}", (tx, ty, tz + th * 0.5 + rh * 0.5), tr * 1.24, 0.05, rh, m_roof_slate, verts=10)
        make_box(f"TowerWin_{idx}", (tx, ty - tr * 0.94, tz + 0.5), (0.24, 0.12, 0.85), m_win_amber)
        make_sphere(f"TowerBeacon_{idx}", (tx, ty, tz + th * 0.5 + rh + 0.15), 0.16, m_flame_mid)

    # Runic Waygate Arch at fortress entrance
    make_box("GatePillarL", (-1.15, 11.4, 4.4), (0.58, 0.65, 2.6), m_castle_stone, bevel=0.05)
    make_box("GatePillarR", (1.15, 11.4, 4.4), (0.58, 0.65, 2.6), m_castle_stone, bevel=0.05)
    make_box("GateLintel", (0.0, 11.4, 5.85), (3.1, 0.78, 0.65), m_dark_iron, bevel=0.06)
    make_box("GateRuneL", (-1.15, 11.05, 4.4), (0.14, 0.08, 2.0), m_rune_cyan)
    make_box("GateRuneR", (1.15, 11.05, 4.4), (0.14, 0.08, 2.0), m_rune_cyan)
    make_box("GatePortal", (0.0, 11.45, 4.35), (1.7, 0.10, 2.35), m_rune_cyan)

    # Arched Stone Bridge leading across chasm from foreground ledge toward Waygate
    for bi in range(14):
        bt = bi / 13.0
        by = -5.5 + bt * 16.5
        bz = 0.05 + bt * 3.15 + math.sin(bt * math.pi) * 0.75
        pitch = math.atan2(3.15, 16.5) + math.cos(bt * math.pi) * 0.12
        make_box(f"BridgeDeck_{bi}", (0, by, bz), (2.7, 1.35, 0.42), m_castle_stone, rot=(pitch, 0, 0), bevel=0.03)
        if bi % 2 == 0:
            make_box(f"BridgePostL_{bi}", (-1.22, by, bz + 0.48), (0.24, 0.24, 0.65), m_dark_iron)
            make_box(f"BridgePostR_{bi}", (1.22, by, bz + 0.48), (0.24, 0.24, 0.65), m_dark_iron)

    # Foreground Rune Ledge (volcanic flagstones + glowing recessed Norse runes)
    for fx in range(-5, 6):
        for fy in (-10, -8, -6):
            jitter_z = ((fx * 7 + fy * 3) % 5) * 0.015
            make_box(f"Flag_{fx}_{fy}", (fx * 1.45, fy * 1.0, -0.15 + jitter_z), (1.38, 1.88, 0.36), m_basalt, bevel=0.04)

    # Foreground glowing carved runes across the stone ledge
    rune_strokes = [
        (-2.2, -7.2, 0.0, 0.08, 0.95),
        (-2.0, -7.1, 0.55, 0.07, 0.55),
        (-1.1, -7.8, 0.0, 0.08, 0.85),
        (-1.1, -7.8, 0.78, 0.07, 0.65),
        (1.1, -7.8, 0.0, 0.08, 0.85),
        (1.1, -7.8, -0.78, 0.07, 0.65),
        (2.2, -7.2, 0.0, 0.08, 0.95),
        (2.0, -7.1, -0.55, 0.07, 0.55),
        (0.0, -6.9, 0.0, 0.10, 1.05),
        (0.0, -6.8, 0.75, 0.08, 0.72),
    ]
    for idx, (rx, ry, rrot, rw, rl) in enumerate(rune_strokes):
        mat_r = m_rune_gold if idx % 2 == 0 else m_rune_cyan
        make_box(f"FgRune_{idx}", (rx, ry, 0.07), (rw, rl, 0.05), mat_r, rot=(0, 0, rrot))

    # Flanking Heavy Iron Braziers with sculpted multi-layered flames (framed nicely left/right!)
    for side_idx, bx in enumerate((-2.95, 2.95)):
        by = -6.7
        make_cyl(f"BrazierStem_{side_idx}", (bx, by, 0.58), 0.20, 1.0, m_dark_iron, verts=8)
        make_cone(f"BrazierBowl_{side_idx}", (bx, by, 1.18), 0.30, 0.62, 0.42, m_dark_iron, verts=8)
        make_torus(f"BrazierRim_{side_idx}", (bx, by, 1.38), 0.60, 0.06, m_gold, major_segs=16)
        # Multi-layer flames
        make_cone(f"FlameCore_{side_idx}", (bx, by, 1.72), 0.22, 0.02, 0.75, m_flame_core, verts=10)
        make_cone(f"FlameMid_{side_idx}", (bx, by, 1.88), 0.38, 0.03, 1.15, m_flame_mid, verts=10, rot=(0.08, -0.06 * (1 if bx < 0 else -1), 0))
        make_cone(f"FlameTip1_{side_idx}", (bx - 0.14, by + 0.05, 1.98), 0.20, 0.02, 0.95, m_flame_tip, verts=8, rot=(-0.15, 0.14, 0))
        make_cone(f"FlameTip2_{side_idx}", (bx + 0.13, by - 0.05, 1.92), 0.18, 0.02, 0.85, m_flame_tip, verts=8, rot=(0.14, -0.16, 0))
        # Hot fire point light
        add_light(scene, f"FireLight_{side_idx}", "POINT", (bx, by, 2.05), (0, 0, 0), 320.0, (1.0, 0.45, 0.12), size=1.4)

    # Dramatic Lighting: cool Nordic moonlight + molten chasm underglow + rim
    add_light(scene, "MoonSun", "SUN", (0, 0, 20), (35, -24, 15), 1.45, (0.58, 0.82, 1.0))
    add_light(scene, "CastleRim", "AREA", (0, 20, 14), (-52, 0, 180), 650.0, (0.35, 0.88, 1.0), size=12.0)
    add_light(scene, "LavaUnderglow", "AREA", (0, 6.0, -2.0), (165, 0, 0), 950.0, (1.0, 0.32, 0.08), size=14.0)
    add_light(scene, "WaygateGlow", "POINT", (0, 10.6, 4.5), (0, 0, 0), 220.0, (0.28, 0.92, 1.0), size=1.2)

    scene.render.filepath = os.path.join(OUT_DIR, "reborn_bg.png")
    bpy.ops.render.render(write_still=True)


# ---------------------------------------------------------------------------
# RENDER 2: REBORN 3D FORGED LOGO CREST (960x360 RGBA)
# ---------------------------------------------------------------------------

def add_3d_text(name: str, text: str, font_path: str, size: float, extrude: float, bevel_depth: float, loc, mat, char_space: float = 1.05):
    font = bpy.data.fonts.load(font_path)
    cdata = bpy.data.curves.new(name=name + "_Curve", type="FONT")
    cdata.body = text
    cdata.font = font
    cdata.align_x = "CENTER"
    cdata.align_y = "CENTER"
    cdata.size = size
    cdata.extrude = extrude
    cdata.bevel_depth = bevel_depth
    cdata.bevel_resolution = 3
    cdata.space_character = char_space
    obj = bpy.data.objects.new(name, cdata)
    obj.location = loc
    obj.rotation_euler = (math.radians(90), 0, 0)
    obj.data.materials.append(mat)
    return link_obj(obj)


def render_reborn_logo():
    scene = reset_scene(960, 360, transparent=True, samples=32)

    cam_data = bpy.data.cameras.new("LogoCam")
    cam_data.type = "ORTHO"
    cam_data.ortho_scale = 11.4
    cam = bpy.data.objects.new("LogoCam", cam_data)
    link_obj(cam)
    cam.location = (0.0, -8.5, 0.05)
    cam.rotation_euler = (math.radians(90), 0, 0)
    scene.camera = cam

    m_steel = make_mat("LogoSteel", (0.64, 0.72, 0.86), metallic=0.92, roughness=0.22, coat=0.35)
    m_dark_iron = make_mat("LogoIron", (0.14, 0.16, 0.22), metallic=0.88, roughness=0.30)
    m_wood = make_mat("LogoOak", (0.28, 0.15, 0.08), roughness=0.62)
    m_molten_gold = make_mat(
        "MoltenGold",
        (0.95, 0.58, 0.06),
        metallic=0.90,
        roughness=0.22,
        emission=(0.95, 0.36, 0.02),
        emission_strength=0.20,
        coat=0.45,
    )
    m_ember_rim = make_mat(
        "EmberRim",
        (0.38, 0.07, 0.02),
        metallic=0.45,
        roughness=0.30,
        emission=(1.0, 0.26, 0.02),
        emission_strength=1.35,
    )
    m_gold_trim = make_mat("GoldTrim", (0.92, 0.68, 0.16), metallic=0.90, roughness=0.22)
    m_cyan_rune = make_mat("LogoCyanRune", (0.18, 0.90, 1.0), emission=(0.14, 0.84, 1.0), emission_strength=2.2)
    m_slash_steel = make_mat(
        "SlashGleam",
        (0.88, 0.92, 0.98),
        metallic=0.96,
        roughness=0.14,
        emission=(1.0, 0.72, 0.24),
        emission_strength=0.45,
    )

    # 1. Backing Crossed Giant Battle-Axes (facing camera cleanly in X-Z!)
    for side in (-1.0, 1.0):
        ang = side * math.radians(56)
        # Haft
        make_cyl(f"LogoAxeHaft_{side}", (0, 0.85, 0.05), 0.085, 5.4, m_wood, rot=(0, ang, 0))
        make_cyl(f"LogoAxeCap_{side}", (side * -2.35, 0.85, -1.40), 0.11, 0.22, m_gold_trim, rot=(0, ang, 0))
        # Big bearded blade head on upper end facing camera
        pivot = make_empty(f"LogoAxeHeadPivot_{side}", loc=(side * 2.10, 0.82, 1.32), rot=(0, side * math.radians(-26), 0))
        make_bearded_axe_head(f"LogoAxeHead_{side}", m_dark_iron, m_slash_steel, m_cyan_rune, parent=pivot)
        pivot.scale = (side * 2.1, 1.6, 2.1)

    # 2. Central Heraldic Dark-Iron Shield & Runic Wing Bars
    make_cyl("LogoShieldDisc", (0, 0.65, 0.05), 1.65, 0.18, m_dark_iron, verts=8, rot=(math.radians(90), math.radians(22.5), 0))
    make_torus("LogoShieldRim", (0, 0.56, 0.05), 1.62, 0.08, m_gold_trim, rot=(math.radians(90), 0, 0), major_segs=8)
    make_box("LogoWingBar", (0, 0.52, -0.05), (8.2, 0.16, 0.42), m_dark_iron, bevel=0.05)
    make_box("LogoWingRuneL", (-3.1, 0.43, -0.05), (1.7, 0.06, 0.10), m_cyan_rune)
    make_box("LogoWingRuneR", (3.1, 0.43, -0.05), (1.7, 0.06, 0.10), m_cyan_rune)

    # 3. Sharp diagonal metallic cleave bar behind text
    make_box("LogoCleaveBar", (0.1, 0.36, 0.05), (9.4, 0.06, 0.09), m_slash_steel, rot=(0, math.radians(-16), 0))

    # 4. Upper Title: "CASTLE OF THE WINDS" (Copperplate forged platinum-steel + warm gold backing outline)
    add_3d_text(
        "TitleUpperBack",
        "CASTLE OF THE WINDS",
        FONT_COPPERPLATE,
        size=0.80,
        extrude=0.14,
        bevel_depth=0.042,
        loc=(0.0, 0.14, 0.84),
        mat=m_dark_iron,
        char_space=1.08,
    )
    add_3d_text(
        "TitleUpperFront",
        "CASTLE OF THE WINDS",
        FONT_COPPERPLATE,
        size=0.80,
        extrude=0.14,
        bevel_depth=0.022,
        loc=(0.0, 0.02, 0.85),
        mat=m_steel,
        char_space=1.08,
    )

    # 5. Lower Title: "REBORN" (Massive Impact molten-gold with glowing ember back-rim)
    add_3d_text(
        "TitleRebornGlow",
        "REBORN",
        FONT_IMPACT,
        size=2.02,
        extrude=0.22,
        bevel_depth=0.068,
        loc=(0.0, 0.14, -0.44),
        mat=m_ember_rim,
        char_space=1.07,
    )
    add_3d_text(
        "TitleRebornGold",
        "REBORN",
        FONT_IMPACT,
        size=2.02,
        extrude=0.24,
        bevel_depth=0.036,
        loc=(0.0, -0.04, -0.42),
        mat=m_molten_gold,
        char_space=1.07,
    )

    # Dramatic Forge Lighting (sculpted 3D metallic highlights without white washout)
    add_light(scene, "FireKey", "AREA", (-4.5, -5.0, -2.5), (65, 10, -35), 240.0, (1.0, 0.46, 0.12), size=5.0)
    add_light(scene, "GoldTopSpec", "AREA", (0.5, -4.5, 4.8), (42, 0, 8), 260.0, (1.0, 0.84, 0.45), size=6.0)
    add_light(scene, "CyanRim", "AREA", (5.0, -2.2, 1.5), (82, 0, 52), 210.0, (0.20, 0.88, 1.0), size=4.5)
    add_light(scene, "FrontFill", "AREA", (0.0, -6.5, 0.2), (88, 0, 0), 95.0, (0.95, 0.88, 0.82), size=7.0)

    scene.render.filepath = os.path.join(OUT_DIR, "reborn_logo.png")
    bpy.ops.render.render(write_still=True)


# ---------------------------------------------------------------------------
# RENDER 3: ARTICULATED 3D DWARF HUSKARL SLASH FRAMES (320x320 x 10 RGBA)
# ---------------------------------------------------------------------------

def build_dwarf_huskarl():
    """Construct an articulated stout horned-helmet ginger-bearded dwarf Huskarl."""
    m_steel = make_mat("HeroSteel", (0.52, 0.58, 0.68), metallic=0.88, roughness=0.26, coat=0.25)
    m_dark_iron = make_mat("HeroDarkIron", (0.19, 0.21, 0.28), metallic=0.82, roughness=0.36)
    m_gold = make_mat("HeroGold", (0.95, 0.72, 0.20), metallic=0.92, roughness=0.22)
    m_skin = make_mat("HeroSkin", (0.86, 0.62, 0.48), roughness=0.58)
    m_beard = make_mat("HeroBeard", (0.84, 0.33, 0.08), roughness=0.62)
    m_beard_hi = make_mat("HeroBeardHi", (0.94, 0.44, 0.12), roughness=0.55)
    m_tunic = make_mat("HeroTunic", (0.14, 0.42, 0.22), roughness=0.72)
    m_leather = make_mat("HeroLeather", (0.34, 0.18, 0.11), roughness=0.65)
    m_fur = make_mat("HeroFur", (0.48, 0.36, 0.26), roughness=0.88)
    m_cape = make_mat("HeroCape", (0.58, 0.10, 0.12), roughness=0.76)
    m_horn = make_mat("HeroHorn", (0.92, 0.87, 0.74), roughness=0.34, coat=0.2)
    m_eye = make_mat("HeroEye", (0.85, 0.96, 1.0), emission=(0.75, 0.94, 1.0), emission_strength=3.2)
    m_mouth = make_mat("HeroMouth", (0.14, 0.04, 0.05), roughness=0.8)
    m_teeth = make_mat("HeroTeeth", (0.94, 0.92, 0.86), roughness=0.4)
    m_shield_red = make_mat("ShieldRed", (0.72, 0.12, 0.12), roughness=0.48)
    m_shield_ivory = make_mat("ShieldIvory", (0.92, 0.88, 0.78), roughness=0.48)
    m_wood = make_mat("AxeWood", (0.36, 0.20, 0.10), roughness=0.62)
    m_axe_edge = make_mat("AxeEdge", (1.0, 0.80, 0.28), metallic=0.95, roughness=0.14, emission=(1.0, 0.54, 0.10), emission_strength=1.4)
    m_axe_rune = make_mat("AxeRune", (0.15, 0.92, 1.0), emission=(0.12, 0.88, 1.0), emission_strength=3.0)
    m_arc_core = make_mat("SlashArcCore", (1.0, 0.62, 0.08), emission=(1.0, 0.44, 0.04), emission_strength=2.6, alpha=0.80)
    m_arc_outer = make_mat("SlashArcOuter", (0.15, 0.88, 1.0), emission=(0.10, 0.78, 1.0), emission_strength=2.2, alpha=0.68)

    rig = {}
    root = make_empty("HeroRoot", loc=(0, 0, 0))
    rig["root"] = root

    pelvis = make_empty("Pelvis", loc=(0, 0, 0.48), parent=root)
    rig["pelvis"] = pelvis
    # Tunic skirt flare + gold belt
    make_cone("TunicSkirt", (0, 0, -0.02), 0.35, 0.29, 0.30, m_tunic, verts=12, parent=pelvis)
    make_cyl("Belt", (0, 0, 0.10), 0.32, 0.11, m_leather, verts=12, scale=(1.0, 0.78, 1.0), parent=pelvis)
    make_box("BeltBuckle", (0, -0.26, 0.10), (0.16, 0.08, 0.14), m_gold, bevel=0.02, parent=pelvis)

    # Stocky bowed dwarf legs + fur-cuffed boots
    for side_key, sx in (("legL", -0.18), ("legR", 0.18)):
        leg_p = make_empty(side_key, loc=(sx, 0, -0.02), parent=pelvis)
        rig[side_key] = leg_p
        make_cyl(side_key + "_Thigh", (0, 0, -0.14), 0.12, 0.24, m_leather, verts=10, parent=leg_p)
        make_torus(side_key + "_FurCuff", (0, 0, -0.24), 0.115, 0.045, m_fur, major_segs=12, parent=leg_p)
        make_cyl(side_key + "_Boot", (0, -0.02, -0.34), 0.125, 0.20, m_leather, verts=10, parent=leg_p)
        make_box(side_key + "_Toe", (0, -0.09, -0.41), (0.20, 0.26, 0.13), m_dark_iron, bevel=0.03, parent=leg_p)

    # Barrel chest torso
    torso = make_empty("Torso", loc=(0, 0, 0.14), parent=pelvis)
    rig["torso"] = torso
    make_cone("ChestTunic", (0, 0, 0.18), 0.31, 0.39, 0.42, m_tunic, verts=12, scale=(1.05, 0.80, 1.0), parent=torso)
    make_cone("ChestArmor", (0, -0.02, 0.21), 0.28, 0.36, 0.36, m_dark_iron, verts=12, scale=(1.02, 0.78, 1.0), parent=torso)
    make_box("ChestTrim", (0, -0.28, 0.24), (0.34, 0.08, 0.07), m_gold, bevel=0.015, parent=torso)

    # Billowing war cape
    cape = make_empty("Cape", loc=(0, 0.22, 0.34), parent=torso)
    rig["cape"] = cape
    make_cone("CapeCloth", (0, 0.10, -0.34), 0.48, 0.24, 0.78, m_cape, verts=10, scale=(1.15, 0.32, 1.0), rot=(0.18, 0, 0), parent=cape)

    # Head + Horned Helmet + Fierce Face + Massive Braided Ginger Beard
    head = make_empty("Head", loc=(0, -0.02, 0.50), parent=torso)
    rig["head"] = head
    make_sphere("Skull", (0, 0, 0.08), 0.24, m_skin, scale=(1.04, 0.96, 0.95), parent=head)
    # Bulbous dwarf nose
    make_sphere("Nose", (0, -0.24, 0.07), 0.065, m_skin, scale=(1.1, 1.0, 0.85), parent=head)
    # Roaring mouth + teeth
    make_box("Mouth", (0, -0.22, -0.02), (0.14, 0.06, 0.07), m_mouth, parent=head)
    make_box("Teeth", (0, -0.23, 0.005), (0.11, 0.04, 0.025), m_teeth, parent=head)
    # Fierce furrowed brows & glowing eyes
    for sx in (-1, 1):
        make_sphere(f"Eye_{sx}", (sx * 0.085, -0.21, 0.115), 0.032, m_eye, parent=head)
        make_box(f"Brow_{sx}", (sx * 0.09, -0.225, 0.155), (0.11, 0.05, 0.035), m_beard, rot=(0, sx * 0.28, 0), parent=head)

    # Sweeping handlebar moustache
    for sx in (-1, 1):
        make_cone(f"Stache_{sx}", (sx * 0.13, -0.23, 0.01), 0.065, 0.025, 0.24, m_beard_hi, rot=(0.1, 0, sx * -1.25), parent=head)

    # Massive layered braided ginger beard with gold beard rings
    make_cone("BeardMain", (0, -0.17, -0.14), 0.22, 0.10, 0.36, m_beard, verts=12, scale=(1.1, 0.68, 1.0), rot=(-0.18, 0, 0), parent=head)
    for bx, bz, rot_z in ((-0.12, -0.22, 0.15), (0.0, -0.26, 0.0), (0.12, -0.22, -0.15)):
        make_cone(f"Braid_{bx}", (bx, -0.19, bz), 0.07, 0.03, 0.26, m_beard_hi, verts=8, rot=(-0.15, rot_z, 0), parent=head)
        make_torus(f"BraidRing_{bx}", (bx * 1.05, -0.21, bz - 0.06), 0.055, 0.018, m_gold, rot=(0.15, rot_z, 0), major_segs=12, parent=head)

    # Horned Steel Viking Helmet (seated slightly higher so fierce eyes & brows gleam clearly!)
    make_sphere("HelmDome", (0, 0.02, 0.20), 0.265, m_steel, scale=(1.04, 1.04, 0.78), parent=head)
    make_torus("HelmBrow", (0, 0.02, 0.18), 0.262, 0.034, m_dark_iron, major_segs=18, parent=head)
    make_box("HelmNasal", (0, -0.255, 0.13), (0.045, 0.045, 0.11), m_steel, bevel=0.01, parent=head)
    for sx in (-1.0, 1.0):
        make_cyl(f"HornFerrule_{sx}", (sx * 0.22, 0.01, 0.23), 0.072, 0.08, m_dark_iron, rot=(0, sx * math.radians(55), 0), parent=head)
        h_obj = make_curved_horn(f"HelmHorn_{sx}", sx, m_horn, parent=head)
        h_obj.location = (0, 0.02, 0.04)

    # Left Arm + Round Quartered Norse Shield
    shL = make_empty("ShoulderL", loc=(-0.40, 0.0, 0.34), parent=torso)
    rig["shL"] = shL
    make_sphere("PauldronL", (0, 0, 0.03), 0.17, m_dark_iron, scale=(1.0, 1.0, 0.85), parent=shL)
    make_torus("PauldronFurL", (0, 0, -0.02), 0.16, 0.045, m_fur, major_segs=12, parent=shL)
    armL = make_empty("ArmL", loc=(-0.05, -0.04, -0.14), parent=shL)
    rig["armL"] = armL
    make_cyl("ForearmL", (0, -0.04, -0.06), 0.095, 0.28, m_leather, rot=(0.45, 0, 0), parent=armL)
    make_sphere("FistL", (0, -0.12, -0.16), 0.085, m_skin, parent=armL)

    shield_p = make_empty("ShieldPivot", loc=(-0.08, -0.16, -0.14), parent=armL)
    rig["shield"] = shield_p
    # Quartered red & ivory Norse shield (true pie-sector quarters)
    make_cyl("ShieldBody", (0, 0, 0), 0.38, 0.05, m_shield_ivory, verts=24, rot=(math.radians(90), 0, 0), parent=shield_p)
    for q_idx, ang0 in enumerate((math.pi * 0.5, math.pi * 1.5)):
        bm_q = bmesh.new()
        center = bm_q.verts.new((0, -0.028, 0))
        arc_v = []
        for si in range(9):
            a = ang0 + (math.pi * 0.5) * (si / 8.0)
            arc_v.append(bm_q.verts.new((math.cos(a) * 0.36, -0.028, math.sin(a) * 0.36)))
        for si in range(8):
            bm_q.faces.new((center, arc_v[si], arc_v[si + 1]))
        bmesh.ops.recalc_face_normals(bm_q, faces=bm_q.faces[:])
        mq = bpy.data.meshes.new(f"ShieldQ_{q_idx}")
        bm_q.to_mesh(mq)
        bm_q.free()
        qobj = bpy.data.objects.new(f"ShieldQ_{q_idx}", mq)
        qobj.data.materials.append(m_shield_red)
        link_obj(qobj, shield_p)
    make_torus("ShieldRim", (0, 0, 0), 0.38, 0.042, m_dark_iron, rot=(math.radians(90), 0, 0), major_segs=24, parent=shield_p)
    make_sphere("ShieldBoss", (0, -0.05, 0), 0.11, m_steel, scale=(1, 0.7, 1), parent=shield_p)
    make_cone("ShieldSpike", (0, -0.11, 0), 0.045, 0.008, 0.11, m_gold, rot=(math.radians(90), 0, 0), parent=shield_p)

    # Right Arm + Massive Bearded Battle-Axe
    shR = make_empty("ShoulderR", loc=(0.40, 0.0, 0.34), parent=torso)
    rig["shR"] = shR
    make_sphere("PauldronR", (0, 0, 0.03), 0.17, m_dark_iron, scale=(1.0, 1.0, 0.85), parent=shR)
    make_torus("PauldronFurR", (0, 0, -0.02), 0.16, 0.045, m_fur, major_segs=12, parent=shR)
    armR = make_empty("ArmR", loc=(0.05, -0.04, -0.14), parent=shR)
    rig["armR"] = armR
    make_cyl("ForearmR", (0, -0.04, -0.06), 0.095, 0.28, m_leather, rot=(0.45, 0, 0), parent=armR)
    make_sphere("FistR", (0, -0.12, -0.16), 0.085, m_skin, parent=armR)

    axe_p = make_empty("AxePivot", loc=(0.0, -0.14, -0.16), parent=armR)
    rig["axe"] = axe_p
    make_cyl("AxeHaft", (0, 0, 0.30), 0.045, 1.05, m_wood, verts=10, parent=axe_p)
    make_cyl("AxePommel", (0, 0, -0.24), 0.065, 0.09, m_gold, verts=10, parent=axe_p)
    make_cyl("AxeCollar", (0, 0, 0.66), 0.062, 0.14, m_dark_iron, verts=10, parent=axe_p)
    head_p = make_empty("AxeHeadMount", loc=(0.02, 0, 0.68), parent=axe_p)
    make_bearded_axe_head("HeroAxeHead", m_steel, m_axe_edge, m_axe_rune, parent=head_p)

    # 3D Emissive Slash Arc (shifted forward so it frames the swing without blowing out the hero face)
    arc_p = make_empty("SlashArcPivot", loc=(0.12, -0.34, 0.86), parent=root)
    rig["arc_pivot"] = arc_p
    arc_core, arc_outer = make_slash_arc("HeroSlashArc", m_arc_core, m_arc_outer, parent=arc_p)
    rig["arc_objs"] = (arc_core, arc_outer)
    rig["arc_mats"] = (m_arc_core, m_arc_outer)

    return rig


def deg_e(rx: float, ry: float, rz: float):
    return Euler((math.radians(rx), math.radians(ry), math.radians(rz)), "XYZ")


def render_hero_slash_frames():
    scene = reset_scene(320, 320, transparent=True, samples=28)

    cam_data = bpy.data.cameras.new("HeroCam")
    cam_data.type = "ORTHO"
    cam_data.ortho_scale = 3.55
    cam = bpy.data.objects.new("HeroCam", cam_data)
    link_obj(cam)
    cam.location = (0.28, -5.2, 1.32)
    direction = Vector((0.0, 0.0, 0.86)) - cam.location
    cam.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
    scene.camera = cam

    # Crisp Rim + Fire Key + Cool Fill lighting
    add_light(scene, "HeroKey", "AREA", (2.6, -3.5, 3.2), (48, 0, 32), 280.0, (1.0, 0.88, 0.72), size=3.5)
    add_light(scene, "HeroFill", "AREA", (-3.2, -2.5, 1.8), (64, 0, -50), 155.0, (0.48, 0.78, 1.0), size=3.5)
    add_light(scene, "HeroRim", "AREA", (-0.5, 3.2, 2.8), (-46, 0, 175), 260.0, (1.0, 0.65, 0.25), size=3.2)
    slash_light = add_light(scene, "SlashGlow", "POINT", (0.25, -0.9, 0.9), (0, 0, 0), 0.0, (1.0, 0.72, 0.22), size=1.0)

    rig = build_dwarf_huskarl()

    # 10 Action Poses:
    # (root_loc, root_rot, torso_rot, head_rot, cape_rot, shL_rot, armL_rot, shield_rot, shR_rot, armR_rot, axe_rot, arc_rot, arc_vis, arc_cyan_mode)
    poses = [
        # 00: Burst-in charge leaning forward, axe cocked back, shield forward
        ((0.0, 0.0, 0.0), (14, 0, -16), (12, 0, -18), (-10, 0, 14), (38, 0, 10), (-30, 0, 20), (-25, 0, 15), (0, -20, 0), (-35, -35, -45), (-20, 0, 0), (-30, -10, 0), (0, 0, 0), False, False),
        # 01: Deep coiled wind-up twist, axe high-right ready to cleave
        ((0.0, 0.0, -0.04), (8, -8, -42), (6, -10, -28), (0, 8, 35), (26, 12, 18), (-45, 0, 35), (-30, 0, 20), (0, -35, 10), (-115, -25, -40), (-35, 0, -25), (15, -25, 0), (0, 0, 0), False, False),
        # 02: SLASH 1 MID-CLEAVE (upper-right -> lower-left) + blazing molten-gold crescent arc
        ((0.0, -0.1, -0.02), (12, 8, 22), (16, 12, 32), (-8, -6, -24), (42, -16, -15), (-15, 25, -18), (-20, 0, -10), (10, -20, -25), (-55, 45, 72), (-40, 25, 45), (52, 12, 20), (14, -44, -15), True, False),
        # 03: Slash 1 low-left follow-through
        ((0.0, -0.05, -0.08), (18, 10, 48), (16, 14, 28), (-10, -8, -32), (34, -22, -20), (12, 35, -22), (-15, 0, -18), (0, -15, -30), (-15, 58, 86), (-35, 30, 35), (65, 22, 15), (22, -48, 20), True, False),
        # 04: SLASH 2 REVERSE CROSS-RIP (lower-left -> upper-right) + cyan-gold arc
        ((0.0, -0.08, 0.04), (-6, -12, -26), (-8, -10, -28), (6, 8, 24), (35, 18, 12), (-32, -15, 24), (-22, 0, 15), (0, -28, 12), (-95, -42, -62), (-35, -22, -32), (38, -28, -25), (-18, 42, 18), True, True),
        # 05: Slash 2 high-right berserker follow-through
        ((0.0, 0.0, 0.06), (-10, -10, -48), (-12, -8, -26), (8, 6, 30), (30, 14, 18), (-24, -10, 32), (-20, 0, 20), (0, -25, 18), (-132, -20, -45), (-22, -15, -20), (22, -18, 0), (-24, 46, -14), True, True),
        # 06: Airborne overhead leap, axe hoisted high above helmet
        ((0.0, 0.0, 0.14), (-10, 0, 0), (-10, 0, 0), (10, 0, 0), (50, 0, 0), (-45, 0, 18), (-32, 0, 12), (0, -15, 0), (-155, 10, -20), (-30, 0, 10), (-10, 0, 0), (0, 0, 0), False, False),
        # 07: Guillotine downward slam + vertical blazing arc
        ((0.0, -0.1, 0.02), (22, 0, 6), (24, 0, 10), (-14, 0, -6), (48, 0, 0), (10, 18, -12), (-15, 0, -8), (0, -22, -15), (-38, 15, 16), (-45, 0, 12), (76, 0, 0), (84, 0, -90), True, False),
        # 08: Power-landing crouch, boots wide, axe braced low, shield up
        ((0.0, 0.0, -0.14), (16, 0, 12), (14, 0, 10), (-10, 0, -8), (44, 0, 0), (-48, 12, 18), (-35, 0, 10), (12, -32, 0), (-22, 22, 24), (-28, 0, 12), (48, 18, 0), (0, 0, 0), False, False),
        # 09: Heroic ready stance (post-intro steady presence)
        ((0.0, 0.0, 0.0), (4, 0, 14), (4, 0, 8), (-2, 0, -12), (16, 0, 0), (-36, 6, 14), (-28, 0, 12), (4, -28, 4), (-38, -18, -14), (-32, 0, 6), (18, -12, 0), (0, 0, 0), False, False),
    ]

    m_arc_core, m_arc_outer = rig["arc_mats"]

    for idx, p in enumerate(poses):
        (
            r_loc, r_rot, t_rot, h_rot, c_rot,
            sl_rot, al_rot, shd_rot, sr_rot, ar_rot, axe_rot,
            arc_rot, arc_vis, cyan_mode
        ) = p
        rig["root"].location = r_loc
        rig["root"].rotation_euler = deg_e(*r_rot)
        rig["torso"].rotation_euler = deg_e(*t_rot)
        rig["head"].rotation_euler = deg_e(*h_rot)
        rig["cape"].rotation_euler = deg_e(*c_rot)
        rig["shL"].rotation_euler = deg_e(*sl_rot)
        rig["armL"].rotation_euler = deg_e(*al_rot)
        rig["shield"].rotation_euler = deg_e(*shd_rot)
        rig["shR"].rotation_euler = deg_e(*sr_rot)
        rig["armR"].rotation_euler = deg_e(*ar_rot)
        rig["axe"].rotation_euler = deg_e(*axe_rot)
        rig["arc_pivot"].rotation_euler = deg_e(*arc_rot)

        # Leg crouch adjustments for landing/leap frames
        if idx == 6:
            rig["legL"].rotation_euler = deg_e(-38, 0, 8)
            rig["legR"].rotation_euler = deg_e(-38, 0, -8)
        elif idx == 8:
            rig["legL"].rotation_euler = deg_e(-24, 0, 18)
            rig["legR"].rotation_euler = deg_e(-24, 0, -18)
        else:
            rig["legL"].rotation_euler = deg_e(0, 0, 6)
            rig["legR"].rotation_euler = deg_e(0, 0, -6)

        for obj in rig["arc_objs"]:
            obj.hide_render = not arc_vis

        if arc_vis:
            slash_light.data.energy = 42.0
            if cyan_mode:
                slash_light.data.color = (0.20, 0.88, 1.0)
                m_arc_core.node_tree.nodes["Principled BSDF"].inputs["Emission Color"].default_value = (0.18, 0.90, 1.0, 1.0)
                m_arc_outer.node_tree.nodes["Principled BSDF"].inputs["Emission Color"].default_value = (1.0, 0.48, 0.06, 1.0)
            else:
                slash_light.data.color = (1.0, 0.50, 0.10)
                m_arc_core.node_tree.nodes["Principled BSDF"].inputs["Emission Color"].default_value = (1.0, 0.44, 0.04, 1.0)
                m_arc_outer.node_tree.nodes["Principled BSDF"].inputs["Emission Color"].default_value = (0.15, 0.88, 1.0, 1.0)
        else:
            slash_light.data.energy = 0.0

        scene.render.filepath = os.path.join(OUT_DIR, f"hero_slash_{idx:02d}.png")
        bpy.ops.render.render(write_still=True)


def main():
    print("[render_blender_title] Rendering 1/3: reborn_bg.png ...")
    render_reborn_bg()
    print("[render_blender_title] Rendering 2/3: reborn_logo.png ...")
    render_reborn_logo()
    print("[render_blender_title] Rendering 3/3: hero_slash_00..09.png ...")
    render_hero_slash_frames()
    print("[render_blender_title] Done!")


if __name__ == "__main__":
    main()
