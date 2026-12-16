import math
import os
import random
import bpy
import bmesh
from mathutils import Euler, Vector

OUT_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), ".blender_renders")
os.makedirs(OUT_DIR, exist_ok=True)


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.engine = "BLENDER_EEVEE"
    scene.render.resolution_x = 96
    scene.render.resolution_y = 96
    scene.render.resolution_percentage = 100
    scene.render.film_transparent = True
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGBA"
    if hasattr(scene.eevee, "taa_render_samples"):
        scene.eevee.taa_render_samples = 16
    if hasattr(scene.view_settings, "view_transform"):
        try:
            scene.view_settings.view_transform = "Standard"
        except Exception:
            pass
    scene.view_settings.exposure = -0.35

    world = bpy.data.worlds.new("StudioWorld")
    scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    if bg:
        bg.inputs[0].default_value = (0.04, 0.06, 0.10, 1.0)
        bg.inputs[1].default_value = 0.45

    return scene


def setup_lights(scene):
    def add_light(name, kind, loc, rot_deg, energy, color, size=3.0):
        ldata = bpy.data.lights.new(name=name, type=kind)
        ldata.energy = energy
        ldata.color = color
        if kind == "AREA":
            ldata.size = size
        lobj = bpy.data.objects.new(name, ldata)
        scene.collection.objects.link(lobj)
        lobj.location = loc
        lobj.rotation_euler = Euler([math.radians(a) for a in rot_deg], "XYZ")
        return lobj

    # Warm Nordic torch key light
    add_light("KeyLight", "AREA", (2.6, -2.5, 4.2), (38, 12, 35), 185.0, (1.0, 0.88, 0.72), size=3.0)
    # Cool fjord-blue fill light
    add_light("FillLight", "AREA", (-3.2, -1.5, 2.4), (58, -10, -55), 95.0, (0.50, 0.74, 1.0), size=3.5)
    # Crisp gold/ice rim backlight
    add_light("RimLight", "AREA", (-0.6, 3.2, 2.8), (-48, 0, 175), 210.0, (0.85, 0.94, 1.0), size=2.6)
    # Overhead soft sun for flat tiles
    add_light("TopSun", "SUN", (0, 0, 5), (16, -14, 0), 1.05, (1.0, 0.96, 0.90))


def setup_cameras(scene):
    # Top-down ortho camera filling [-1, 1] x [-1, 1] tile seamlessly
    top_data = bpy.data.cameras.new("CamTop")
    top_data.type = "ORTHO"
    top_data.ortho_scale = 2.0
    cam_top = bpy.data.objects.new("CamTop", top_data)
    scene.collection.objects.link(cam_top)
    cam_top.location = (0.0, 0.0, 4.5)
    cam_top.rotation_euler = (0.0, 0.0, 0.0)

    # Isometric 3/4 ortho camera for entities, props & items
    iso_data = bpy.data.cameras.new("CamIso")
    iso_data.type = "ORTHO"
    iso_data.ortho_scale = 2.75
    cam_iso = bpy.data.objects.new("CamIso", iso_data)
    scene.collection.objects.link(cam_iso)
    cam_iso.location = (0.0, -3.8, 3.15)
    direction = Vector((0.0, 0.0, 0.62)) - cam_iso.location
    cam_iso.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()

    # Item display camera (tilted presentation angle)
    item_data = bpy.data.cameras.new("CamItem")
    item_data.type = "ORTHO"
    item_data.ortho_scale = 2.25
    cam_item = bpy.data.objects.new("CamItem", item_data)
    scene.collection.objects.link(cam_item)
    cam_item.location = (0.28, -3.5, 2.55)
    direction2 = Vector((0.0, 0.0, 0.12)) - cam_item.location
    cam_item.rotation_euler = direction2.to_track_quat("-Z", "Y").to_euler()

    return cam_top, cam_iso, cam_item


MAT_CACHE = {}


def make_mat(
    name,
    base_color,
    metallic=0.0,
    roughness=0.5,
    emission=None,
    emission_strength=0.0,
    coat=0.0,
    alpha=1.0,
):
    key = (name, base_color, metallic, roughness, emission, emission_strength, coat, alpha)
    if key in MAT_CACHE:
        return MAT_CACHE[key]
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    if bsdf:
        bsdf.inputs["Base Color"].default_value = (*base_color[:3], 1.0)
        bsdf.inputs["Metallic"].default_value = metallic
        bsdf.inputs["Roughness"].default_value = roughness
        if "Coat Weight" in bsdf.inputs:
            bsdf.inputs["Coat Weight"].default_value = coat
        if "Alpha" in bsdf.inputs:
            bsdf.inputs["Alpha"].default_value = alpha
        if emission and "Emission Color" in bsdf.inputs:
            bsdf.inputs["Emission Color"].default_value = (*emission[:3], 1.0)
            bsdf.inputs["Emission Strength"].default_value = emission_strength
        elif roughness > 0.45 and metallic < 0.2:
            # Procedural micro-bump for tactile stone/wood/leather texture
            nt = mat.node_tree
            noise = nt.nodes.new("ShaderNodeTexNoise")
            noise.inputs["Scale"].default_value = 9.0
            noise.inputs["Detail"].default_value = 6.0
            bump = nt.nodes.new("ShaderNodeBump")
            bump.inputs["Strength"].default_value = 0.22
            bump.inputs["Distance"].default_value = 0.04
            nt.links.new(noise.outputs["Fac"], bump.inputs["Height"])
            nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])
    MAT_CACHE[key] = mat
    return mat


def clear_props(collection_objs):
    for obj in list(collection_objs):
        bpy.data.objects.remove(obj, do_unlink=True)
    for mesh in list(bpy.data.meshes):
        if mesh.users == 0:
            bpy.data.meshes.remove(mesh)


def add_box(objs, loc, size, mat, rot=(0, 0, 0), bevel=0.0):
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=loc, rotation=rot)
    obj = bpy.context.active_object
    obj.scale = size
    bpy.ops.object.transform_apply(scale=True)
    if bevel > 0:
        mod = obj.modifiers.new("Bevel", "BEVEL")
        mod.width = bevel
        mod.segments = 2
    obj.data.materials.append(mat)
    objs.append(obj)
    return obj


def add_sphere(objs, loc, radius, mat, scale=(1, 1, 1)):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=18, ring_count=12, radius=radius, location=loc)
    obj = bpy.context.active_object
    obj.scale = scale
    bpy.ops.object.shade_smooth()
    obj.data.materials.append(mat)
    objs.append(obj)
    return obj


def add_cyl(objs, loc, radius, depth, mat, rot=(0, 0, 0), verts=16, bevel=0.0):
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=radius, depth=depth, location=loc, rotation=rot)
    obj = bpy.context.active_object
    if bevel > 0:
        mod = obj.modifiers.new("Bevel", "BEVEL")
        mod.width = bevel
        mod.segments = 2
    bpy.ops.object.shade_smooth()
    obj.data.materials.append(mat)
    objs.append(obj)
    return obj


def add_cone(objs, loc, r1, r2, depth, mat, rot=(0, 0, 0), verts=14):
    bpy.ops.mesh.primitive_cone_add(vertices=verts, radius1=r1, radius2=r2, depth=depth, location=loc, rotation=rot)
    obj = bpy.context.active_object
    bpy.ops.object.shade_smooth()
    obj.data.materials.append(mat)
    objs.append(obj)
    return obj


def add_torus(objs, loc, major_r, minor_r, mat, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_torus_add(
        major_segments=24,
        minor_segments=10,
        major_radius=major_r,
        minor_radius=minor_r,
        location=loc,
        rotation=rot,
    )
    obj = bpy.context.active_object
    bpy.ops.object.shade_smooth()
    obj.data.materials.append(mat)
    objs.append(obj)
    return obj


def render_to(scene, cam, name):
    scene.camera = cam
    scene.render.filepath = os.path.join(OUT_DIR, f"{name}.png")
    bpy.ops.render.render(write_still=True)


# Common Materials (populated after clear_scene)
M_SKIN = M_STEEL = M_IRON = M_GOLD = M_COPPER = M_WOOD = M_LEATHER = None
M_DARK_LEATHER = M_FUR = M_CRIMSON = M_INDIGO = M_EMERALD = M_SNOW = M_ICE = None
M_GLOW_CYAN = M_GLOW_FIRE = M_GLOW_GOLD = M_GLOW_GREEN = M_GLOW_VIOLET = M_GLOW_RED = None


def init_common_materials():
    global M_SKIN, M_STEEL, M_IRON, M_GOLD, M_COPPER, M_WOOD, M_LEATHER
    global M_DARK_LEATHER, M_FUR, M_CRIMSON, M_INDIGO, M_EMERALD, M_SNOW, M_ICE
    global M_GLOW_CYAN, M_GLOW_FIRE, M_GLOW_GOLD, M_GLOW_GREEN, M_GLOW_VIOLET, M_GLOW_RED
    MAT_CACHE.clear()
    M_SKIN = make_mat("skin", (0.88, 0.67, 0.49), roughness=0.6)
    M_STEEL = make_mat("steel", (0.76, 0.81, 0.88), metallic=0.92, roughness=0.24)
    M_IRON = make_mat("iron", (0.36, 0.41, 0.48), metallic=0.88, roughness=0.38)
    M_GOLD = make_mat("gold", (0.94, 0.72, 0.22), metallic=0.95, roughness=0.22)
    M_COPPER = make_mat("copper", (0.82, 0.42, 0.18), metallic=0.88, roughness=0.28)
    M_WOOD = make_mat("wood", (0.36, 0.22, 0.11), roughness=0.72)
    M_LEATHER = make_mat("leather", (0.42, 0.22, 0.10), roughness=0.62)
    M_DARK_LEATHER = make_mat("dark_leather", (0.20, 0.12, 0.08), roughness=0.68)
    M_FUR = make_mat("fur", (0.86, 0.88, 0.92), roughness=0.88)
    M_CRIMSON = make_mat("crimson", (0.64, 0.09, 0.10), roughness=0.65)
    M_INDIGO = make_mat("indigo", (0.18, 0.15, 0.56), roughness=0.62)
    M_EMERALD = make_mat("emerald", (0.10, 0.44, 0.24), roughness=0.65)
    M_SNOW = make_mat("snow", (0.86, 0.92, 0.98), roughness=0.55)
    M_ICE = make_mat("ice", (0.38, 0.76, 0.94), metallic=0.1, roughness=0.14, coat=0.8)
    M_GLOW_CYAN = make_mat("glow_cyan", (0.3, 0.85, 1.0), emission=(0.25, 0.82, 1.0), emission_strength=3.5)
    M_GLOW_FIRE = make_mat("glow_fire", (1.0, 0.42, 0.08), emission=(1.0, 0.35, 0.05), emission_strength=4.2)
    M_GLOW_GOLD = make_mat("glow_gold", (1.0, 0.82, 0.22), emission=(1.0, 0.78, 0.18), emission_strength=3.2)
    M_GLOW_GREEN = make_mat("glow_green", (0.25, 0.92, 0.45), emission=(0.2, 0.88, 0.4), emission_strength=3.2)
    M_GLOW_VIOLET = make_mat("glow_violet", (0.72, 0.35, 1.0), emission=(0.68, 0.28, 1.0), emission_strength=3.5)
    M_GLOW_RED = make_mat("glow_red", (1.0, 0.18, 0.15), emission=(1.0, 0.15, 0.12), emission_strength=3.2)


def render_tiles(scene, cam_top, cam_iso):
    biomes = {
        "village": ((0.55, 0.62, 0.70), (0.30, 0.35, 0.42), (0.22, 0.27, 0.34), (0.9, 0.75, 0.35)),
        "mines": ((0.22, 0.17, 0.14), (0.32, 0.25, 0.20), (0.25, 0.19, 0.15), (0.85, 0.48, 0.18)),
        "crypts": ((0.15, 0.19, 0.26), (0.23, 0.29, 0.38), (0.18, 0.23, 0.32), (0.25, 0.78, 0.95)),
        "jotunheim": ((0.12, 0.22, 0.32), (0.26, 0.48, 0.65), (0.19, 0.36, 0.50), (0.55, 0.90, 1.0)),
        "muspelheim": ((0.17, 0.10, 0.10), (0.32, 0.16, 0.14), (0.24, 0.12, 0.11), (1.0, 0.42, 0.10)),
        "abyss": ((0.10, 0.08, 0.16), (0.24, 0.18, 0.38), (0.18, 0.14, 0.28), (0.76, 0.42, 1.0)),
    }

    for bid, (fl_col, wt_col, wf_col, acc_col) in biomes.items():
        m_mortar = make_mat(f"mortar_{bid}", (fl_col[0] * 0.45, fl_col[1] * 0.45, fl_col[2] * 0.45), roughness=0.9)
        m_fl_a = make_mat(f"fla_{bid}", fl_col, roughness=0.72)
        m_fl_b = make_mat(f"flb_{bid}", (fl_col[0] * 1.15, fl_col[1] * 1.15, fl_col[2] * 1.15), roughness=0.68)
        m_wt = make_mat(f"wt_{bid}", wt_col, roughness=0.62)
        m_wf = make_mat(f"wf_{bid}", wf_col, roughness=0.72)
        m_acc = make_mat(f"acc_{bid}", acc_col, emission=acc_col, emission_strength=1.8 if bid in ("muspelheim", "abyss", "crypts") else 0.0, metallic=0.6 if bid == "mines" else 0.1, roughness=0.35)

        # 2 floor variants
        for v in range(2):
            objs = []
            add_box(objs, (0, 0, -0.15), (2.2, 2.2, 0.2), m_mortar)
            rng = random.Random(hash((bid, v)) & 0xFFFF)
            blocks = [
                ((-0.5, 0.5, 0.0), (0.92, 0.92, 0.14)),
                ((0.5, 0.5, 0.0), (0.92, 0.92, 0.14)),
                ((-0.5, -0.5, 0.0), (0.92, 0.92, 0.14)),
                ((0.5, -0.5, 0.0), (0.92, 0.92, 0.14)),
            ] if v == 0 else [
                ((-0.35, 0.55, 0.0), (1.2, 0.8, 0.14)),
                ((0.62, 0.55, 0.0), (0.68, 0.8, 0.14)),
                ((-0.58, -0.45, 0.0), (0.76, 1.0, 0.14)),
                ((0.38, -0.45, 0.0), (1.14, 1.0, 0.14)),
            ]
            for i, (loc, sz) in enumerate(blocks):
                dz = rng.uniform(-0.015, 0.015)
                add_box(objs, (loc[0], loc[1], dz), sz, m_fl_a if i % 2 == 0 else m_fl_b, bevel=0.04)
            if v == 1:
                add_box(objs, (0.4, -0.3, 0.08), (0.16, 0.16, 0.06), m_acc, rot=(0.2, 0.3, 0.5))
                add_box(objs, (-0.45, 0.35, 0.08), (0.12, 0.12, 0.05), m_acc, rot=(0.1, -0.2, 0.9))
            render_to(scene, cam_top, f"tile_floor_{bid}_{v}")
            clear_props(objs)

        # Wall top
        objs = []
        add_box(objs, (0, 0, 0.2), (2.05, 2.05, 0.4), m_wt, bevel=0.06)
        add_box(objs, (-0.45, 0.45, 0.42), (0.95, 0.95, 0.08), m_wt, bevel=0.03)
        add_box(objs, (0.5, -0.45, 0.42), (0.9, 0.95, 0.08), m_wf, bevel=0.03)
        render_to(scene, cam_top, f"tile_wall_top_{bid}_0")
        clear_props(objs)

        # Wall front (2 variants, stepped 3D brick masonry)
        for v in range(2):
            objs = []
            add_box(objs, (0, 0, 0.0), (2.1, 2.1, 0.5), m_mortar)
            # Top overhanging stone ledge (north half)
            add_box(objs, (0, 0.52, 0.45), (2.02, 0.98, 0.45), m_wt, bevel=0.05)
            # Lower stepped masonry courses (south half)
            add_box(objs, (-0.5, -0.22, 0.28), (0.94, 0.52, 0.35), m_wf, bevel=0.04)
            add_box(objs, (0.5, -0.22, 0.28), (0.94, 0.52, 0.35), m_wt, bevel=0.04)
            add_box(objs, (-0.62, -0.74, 0.18), (0.7, 0.48, 0.3), m_wt, bevel=0.04)
            add_box(objs, (0.15, -0.74, 0.18), (0.82, 0.48, 0.3), m_wf, bevel=0.04)
            add_box(objs, (0.8, -0.74, 0.18), (0.4, 0.48, 0.3), m_wt, bevel=0.04)
            if v == 1 and bid == "mines":
                add_box(objs, (-0.65, -0.45, 0.36), (0.24, 1.0, 0.28), M_WOOD, bevel=0.02)
            elif v == 1 and bid == "jotunheim":
                add_cone(objs, (-0.3, -0.82, 0.35), 0.10, 0.01, 0.35, M_ICE, rot=(math.radians(90), 0, 0))
                add_cone(objs, (0.4, -0.82, 0.35), 0.12, 0.01, 0.42, M_ICE, rot=(math.radians(90), 0, 0))
            render_to(scene, cam_top, f"tile_wall_front_{bid}_{v}")
            clear_props(objs)

    # Village cabin walls
    objs = []
    m_shingle = make_mat("shingle", (0.22, 0.27, 0.35), roughness=0.75)
    add_box(objs, (0, 0, 0.2), (2.05, 2.05, 0.4), m_shingle)
    add_box(objs, (0, 0.2, 0.44), (1.85, 1.2, 0.16), M_SNOW, bevel=0.08)
    render_to(scene, cam_top, "tile_wall_village_top")
    clear_props(objs)

    objs = []
    m_shingle = make_mat("shingle2", (0.25, 0.31, 0.40), roughness=0.72)
    add_box(objs, (0, 0.55, 0.45), (2.05, 0.95, 0.42), m_shingle, bevel=0.04)
    add_box(objs, (0, 0.52, 0.62), (1.92, 0.72, 0.15), M_SNOW, bevel=0.06)
    for idx_y in (-0.18, -0.48, -0.78):
        add_cyl(objs, (0, idx_y, 0.25), 0.15, 2.05, M_WOOD, rot=(0, math.radians(90), 0))
    # Glowing amber window
    add_box(objs, (0, -0.46, 0.34), (0.68, 0.52, 0.22), M_DARK_LEATHER, bevel=0.02)
    add_box(objs, (0, -0.46, 0.42), (0.54, 0.38, 0.14), M_GLOW_GOLD)
    add_box(objs, (0, -0.46, 0.46), (0.06, 0.4, 0.14), M_WOOD)
    add_box(objs, (0, -0.46, 0.46), (0.56, 0.06, 0.14), M_WOOD)
    render_to(scene, cam_top, "tile_wall_village_front")
    clear_props(objs)

    # Snow, Cobble, Wood
    for v in range(2):
        objs = []
        add_box(objs, (0, 0, -0.1), (2.1, 2.1, 0.2), M_SNOW)
        add_sphere(objs, (-0.35 + v * 0.4, 0.3, -0.02), 0.55, M_SNOW, scale=(1.4, 0.8, 0.2))
        add_sphere(objs, (0.45 - v * 0.3, -0.4, -0.03), 0.50, make_mat("snow_sh", (0.76, 0.85, 0.94), roughness=0.6), scale=(1.2, 0.7, 0.18))
        render_to(scene, cam_top, f"tile_snow_{v}")
        clear_props(objs)

    objs = []
    add_box(objs, (0, 0, -0.1), (2.1, 2.1, 0.2), make_mat("cob_bg", (0.22, 0.25, 0.30), roughness=0.9))
    m_cob1 = make_mat("cob1", (0.44, 0.49, 0.56), roughness=0.62)
    m_cob2 = make_mat("cob2", (0.37, 0.42, 0.49), roughness=0.66)
    for r in range(4):
        for c in range(4):
            ox = (c - 1.5) * 0.48 + (0.12 if r % 2 else -0.08)
            oy = (r - 1.5) * 0.48
            add_box(objs, (ox, oy, 0.02), (0.40, 0.40, 0.12), m_cob1 if (r + c) % 2 == 0 else m_cob2, bevel=0.06)
    render_to(scene, cam_top, "tile_cobble_0")
    clear_props(objs)

    objs = []
    m_plank = make_mat("plank", (0.40, 0.26, 0.14), roughness=0.68)
    m_plank2 = make_mat("plank2", (0.34, 0.21, 0.11), roughness=0.72)
    add_box(objs, (0, 0, -0.1), (2.1, 2.1, 0.2), M_DARK_LEATHER)
    for i in range(4):
        y = (i - 1.5) * 0.5
        add_box(objs, (0, y, 0.02), (2.02, 0.46, 0.1), m_plank if i % 2 == 0 else m_plank2, bevel=0.02)
        add_cyl(objs, (-0.82, y, 0.07), 0.04, 0.04, M_IRON)
        add_cyl(objs, (0.82, y, 0.07), 0.04, 0.04, M_IRON)
    render_to(scene, cam_top, "tile_wood")
    clear_props(objs)

    # Pine Trees (2 variants, ISO)
    m_pine = make_mat("pine", (0.09, 0.28, 0.18), roughness=0.78)
    m_pine2 = make_mat("pine2", (0.12, 0.34, 0.22), roughness=0.75)
    for v in range(2):
        objs = []
        add_cyl(objs, (0, 0, 0.22), 0.16, 0.5, M_WOOD)
        for idx_t, (z, rad, h) in enumerate([(0.55, 0.72, 0.65), (0.92, 0.55, 0.58), (1.26, 0.36, 0.48)]):
            add_cone(objs, (0.03 * v, 0, z), rad, 0.03, h, m_pine if idx_t % 2 == 0 else m_pine2)
            add_cone(objs, (0.03 * v, 0, z + 0.12), rad * 0.68, 0.02, h * 0.52, M_SNOW)
        render_to(scene, cam_iso, f"tile_tree_{v}")
        clear_props(objs)

    # Water & Lava (2 frames each)
    for f in range(2):
        objs = []
        m_wat = make_mat("wat", (0.08, 0.25, 0.42), roughness=0.12, coat=0.9)
        add_box(objs, (0, 0, 0), (2.1, 2.1, 0.15), m_wat)
        m_rip = make_mat("rip", (0.35, 0.70, 0.95), roughness=0.1, emission=(0.15, 0.45, 0.75), emission_strength=0.6)
        add_box(objs, (-0.3 + f * 0.35, 0.35, 0.09), (0.65, 0.08, 0.04), m_rip, bevel=0.02)
        add_box(objs, (0.3 - f * 0.3, -0.35, 0.09), (0.75, 0.08, 0.04), m_rip, bevel=0.02)
        render_to(scene, cam_top, f"tile_water_{f}")
        clear_props(objs)

        objs = []
        m_mag = make_mat("mag", (0.52, 0.08, 0.04), roughness=0.4, emission=(0.95, 0.24, 0.04), emission_strength=2.2)
        add_box(objs, (0, 0, 0), (2.1, 2.1, 0.15), m_mag)
        add_sphere(objs, (-0.35 + f * 0.2, 0.2, 0.08), 0.32, M_GLOW_GOLD, scale=(1.3, 0.8, 0.2))
        add_sphere(objs, (0.4 - f * 0.2, -0.35, 0.08), 0.28, M_GLOW_FIRE, scale=(1.1, 0.9, 0.2))
        add_sphere(objs, (-0.5, -0.5, 0.1), 0.22, M_IRON, scale=(1.0, 0.8, 0.3))
        render_to(scene, cam_top, f"tile_lava_{f}")
        clear_props(objs)

    # Ice & Bridge
    objs = []
    add_box(objs, (0, 0, 0), (2.1, 2.1, 0.15), M_ICE)
    add_box(objs, (-0.3, 0.3, 0.09), (0.9, 0.12, 0.04), make_mat("ice_hi", (0.85, 0.96, 1.0), roughness=0.05), rot=(0, 0, 0.7))
    render_to(scene, cam_top, "tile_ice")
    clear_props(objs)

    objs = []
    add_box(objs, (0, 0, -0.15), (2.1, 2.1, 0.15), make_mat("watb", (0.08, 0.25, 0.42), roughness=0.12))
    add_box(objs, (0, 0, 0.02), (1.6, 2.1, 0.12), M_WOOD)
    for y in (-0.75, -0.25, 0.25, 0.75):
        add_box(objs, (0, y, 0.09), (1.55, 0.42, 0.06), make_mat("bpl", (0.48, 0.30, 0.16), roughness=0.65), bevel=0.02)
    add_box(objs, (-0.78, 0, 0.16), (0.14, 2.1, 0.18), M_WOOD, bevel=0.02)
    add_box(objs, (0.78, 0, 0.16), (0.14, 2.1, 0.18), M_WOOD, bevel=0.02)
    render_to(scene, cam_top, "tile_bridge")
    clear_props(objs)

    # Doors, Stairs, Waygate, Bonfire, Shrine, Trap, Torch
    objs = []
    add_box(objs, (0, 0, 0.55), (1.45, 0.26, 1.15), M_IRON, bevel=0.04)
    add_box(objs, (0, -0.02, 0.52), (1.15, 0.30, 1.05), M_WOOD, bevel=0.03)
    add_box(objs, (0, -0.03, 0.35), (1.18, 0.32, 0.10), M_IRON)
    add_box(objs, (0, -0.03, 0.75), (1.18, 0.32, 0.10), M_IRON)
    add_torus(objs, (0.36, -0.20, 0.48), 0.10, 0.03, M_GOLD, rot=(math.radians(90), 0, 0))
    render_to(scene, cam_iso, "tile_door_closed")
    clear_props(objs)

    objs = []
    add_box(objs, (-0.65, 0, 0.55), (0.24, 0.32, 1.15), M_IRON, bevel=0.03)
    add_box(objs, (0.65, 0, 0.55), (0.24, 0.32, 1.15), M_IRON, bevel=0.03)
    add_box(objs, (-0.52, 0.45, 0.52), (0.16, 0.95, 1.02), M_WOOD, bevel=0.02)
    render_to(scene, cam_iso, "tile_door_open")
    clear_props(objs)

    # Stairs down & up
    objs = []
    m_st = make_mat("st_dark", (0.18, 0.21, 0.27), roughness=0.7)
    add_box(objs, (0, 0, -0.15), (2.05, 2.05, 0.2), make_mat("well", (0.04, 0.05, 0.08), roughness=0.95))
    for i in range(5):
        s = 1.75 - i * 0.28
        add_box(objs, (0, 0.18 * i - 0.35, -i * 0.05), (s, 0.38, 0.12), make_mat(f"sd_{i}", (0.38 - i * 0.06, 0.42 - i * 0.06, 0.50 - i * 0.06), roughness=0.65), bevel=0.02)
    add_cone(objs, (0, -0.68, 0.12), 0.22, 0.02, 0.25, M_GLOW_GOLD, rot=(math.radians(-90), 0, 0))
    render_to(scene, cam_top, "tile_stairs_down")
    clear_props(objs)

    objs = []
    add_box(objs, (0, 0, -0.15), (2.05, 2.05, 0.2), m_st)
    for i in range(5):
        add_box(objs, (0, -0.65 + i * 0.32, i * 0.07), (1.45, 0.32, 0.12), make_mat(f"su_{i}", (0.22 + i * 0.10, 0.26 + i * 0.10, 0.34 + i * 0.11), roughness=0.55), bevel=0.02)
    add_cone(objs, (0, 0.68, 0.35), 0.22, 0.02, 0.25, M_GLOW_GOLD, rot=(math.radians(90), 0, 0))
    render_to(scene, cam_top, "tile_stairs_up")
    clear_props(objs)

    # Waygate (3D runic ring + luminous Bifrost vortex)
    objs = []
    add_cyl(objs, (0, 0, 0.06), 0.88, 0.12, M_IRON)
    add_torus(objs, (0, 0, 0.18), 0.72, 0.12, make_mat("wg_st", (0.42, 0.48, 0.58), roughness=0.45))
    add_cyl(objs, (0, 0, 0.14), 0.58, 0.06, M_GLOW_CYAN)
    add_torus(objs, (0, 0, 0.24), 0.42, 0.04, M_GLOW_CYAN)
    render_to(scene, cam_top, "tile_waygate")
    clear_props(objs)

    # Bonfire (2 frames, ISO)
    for f in range(2):
        objs = []
        for i in range(8):
            a = (i / 8.0) * math.pi * 2
            add_sphere(objs, (math.cos(a) * 0.62, math.sin(a) * 0.52, 0.12), 0.16, M_IRON, scale=(1.1, 1.0, 0.75))
        add_cyl(objs, (0, 0, 0.18), 0.09, 0.75, M_WOOD, rot=(math.radians(80), 0, 0.6))
        add_cyl(objs, (0, 0, 0.20), 0.09, 0.75, M_WOOD, rot=(math.radians(80), 0, -0.6))
        add_cone(objs, (0, 0, 0.55 + f * 0.06), 0.34, 0.03, 0.72, M_GLOW_FIRE)
        add_cone(objs, (0.06 * (1 if f == 0 else -1), 0, 0.46), 0.20, 0.02, 0.48, M_GLOW_GOLD)
        render_to(scene, cam_iso, f"tile_bonfire_{f}")
        clear_props(objs)

    # Shrine (ISO)
    objs = []
    add_box(objs, (0, 0, 0.10), (1.1, 0.9, 0.2), M_IRON, bevel=0.04)
    add_box(objs, (0, 0, 0.25), (0.8, 0.65, 0.16), M_STEEL, bevel=0.03)
    add_box(objs, (0, 0, 0.75), (0.45, 0.32, 0.95), make_mat("shr", (0.55, 0.62, 0.72), roughness=0.45), bevel=0.04)
    add_sphere(objs, (0, -0.17, 0.82), 0.14, M_GLOW_GOLD)
    render_to(scene, cam_iso, "tile_shrine")
    clear_props(objs)

    # Trap
    objs = []
    add_box(objs, (0, 0, 0.02), (1.35, 1.35, 0.08), make_mat("trap_b", (0.45, 0.08, 0.08), roughness=0.6), bevel=0.04)
    for sx, sy in [(-0.35, -0.35), (0.35, -0.35), (0, 0), (-0.35, 0.35), (0.35, 0.35)]:
        add_cone(objs, (sx, sy, 0.24), 0.11, 0.01, 0.45, M_STEEL)
    render_to(scene, cam_iso, "tile_trap")
    clear_props(objs)

    # Cursed Runic Chest (obsidian chest with glowing crimson/violet curse lock)
    objs = []
    m_obs = make_mat("obs", (0.10, 0.08, 0.14), roughness=0.32, coat=0.6)
    add_box(objs, (0, 0, 0.38), (1.15, 0.72, 0.62), m_obs, bevel=0.06)
    add_box(objs, (-0.36, 0, 0.40), (0.12, 0.76, 0.66), M_CRIMSON)
    add_box(objs, (0.36, 0, 0.40), (0.12, 0.76, 0.66), M_CRIMSON)
    add_box(objs, (0, -0.38, 0.40), (0.20, 0.08, 0.24), M_GLOW_RED)
    add_torus(objs, (0, 0, 0.74), 0.38, 0.04, M_GLOW_VIOLET)
    render_to(scene, cam_iso, "tile_cursed_chest")
    clear_props(objs)

    # Wall Torches
    for f in range(2):
        objs = []
        add_box(objs, (0, -0.45, 0.12), (0.14, 0.14, 0.45), M_IRON)
        add_cone(objs, (0, -0.45, 0.48 + f * 0.05), 0.18, 0.02, 0.42, M_GLOW_FIRE)
        add_sphere(objs, (0, -0.45, 0.42), 0.11, M_GLOW_GOLD)
        render_to(scene, cam_top, f"tile_wall_torch_{f}")
        clear_props(objs)

    # 7 Village Shop 3D Props (ISO on carved oak counter)
    def shop_wrap(name, builder):
        objs = []
        add_box(objs, (0, 0, 0.15), (1.35, 1.15, 0.26), M_WOOD, bevel=0.05)
        add_box(objs, (0, 0, 0.29), (1.22, 1.02, 0.06), M_GOLD, bevel=0.02)
        builder(objs)
        render_to(scene, cam_iso, name)
        clear_props(objs)

    def b_smithy(objs):
        add_box(objs, (0, 0, 0.48), (0.55, 0.35, 0.32), M_IRON, bevel=0.04)
        add_box(objs, (0, 0, 0.68), (0.85, 0.42, 0.18), M_STEEL, bevel=0.03)
        add_cyl(objs, (0.18, -0.1, 0.92), 0.05, 0.55, M_WOOD, rot=(0, 0.8, 0))
        add_box(objs, (-0.02, -0.1, 1.05), (0.28, 0.18, 0.18), M_STEEL, rot=(0, 0.8, 0), bevel=0.02)

    def b_alch(objs):
        add_sphere(objs, (0, 0, 0.58), 0.32, M_GLOW_GREEN)
        add_cyl(objs, (0, 0, 0.92), 0.10, 0.28, make_mat("gls", (0.75, 0.92, 0.95), roughness=0.1, coat=0.9))
        add_cyl(objs, (0, 0, 1.08), 0.12, 0.10, M_LEATHER)

    def b_gen(objs):
        add_box(objs, (0, 0, 0.62), (0.68, 0.45, 0.64), M_LEATHER, bevel=0.1)
        add_box(objs, (0, -0.22, 0.72), (0.64, 0.12, 0.18), M_GOLD, bevel=0.02)

    def b_sage(objs):
        add_box(objs, (0, 0, 0.45), (0.85, 0.60, 0.14), M_INDIGO, bevel=0.03)
        add_cone(objs, (0, 0, 0.88), 0.22, 0.01, 0.38, M_GLOW_VIOLET)
        add_cone(objs, (0, 0, 0.62), 0.22, 0.01, 0.25, M_GLOW_VIOLET, rot=(math.pi, 0, 0))

    def b_temple(objs):
        add_torus(objs, (0, 0, 0.78), 0.36, 0.07, M_GLOW_GOLD, rot=(math.radians(90), 0, 0))
        add_sphere(objs, (0, 0, 0.78), 0.18, M_GLOW_GOLD)

    def b_bank(objs):
        add_box(objs, (0, 0, 0.56), (0.85, 0.56, 0.48), M_IRON, bevel=0.05)
        add_box(objs, (-0.25, 0, 0.58), (0.10, 0.60, 0.52), M_GOLD)
        add_box(objs, (0.25, 0, 0.58), (0.10, 0.60, 0.52), M_GOLD)
        add_box(objs, (0, -0.30, 0.56), (0.16, 0.08, 0.18), M_GLOW_GOLD)

    def b_tavern(objs):
        add_cyl(objs, (-0.15, 0, 0.62), 0.24, 0.56, M_WOOD)
        add_torus(objs, (-0.15, 0, 0.45), 0.25, 0.03, M_IRON)
        add_torus(objs, (-0.15, 0, 0.78), 0.25, 0.03, M_IRON)
        add_cone(objs, (0.32, -0.1, 0.68), 0.16, 0.04, 0.58, M_GOLD, rot=(0.4, -0.3, 0))
        add_sphere(objs, (0.25, -0.12, 0.94), 0.15, M_SNOW)

    shop_wrap("tile_shop_smithy", b_smithy)
    shop_wrap("tile_shop_alchemist", b_alch)
    shop_wrap("tile_shop_general", b_gen)
    shop_wrap("tile_shop_sage", b_sage)
    shop_wrap("tile_shop_temple", b_temple)
    shop_wrap("tile_shop_bank", b_bank)
    shop_wrap("tile_shop_tavern", b_tavern)


def build_humanoid(objs, body_mat, head_mat, leg_mat, scale=1.0, cloak_mat=None):
    s = scale
    # Boots & Legs
    add_cyl(objs, (-0.15 * s, 0, 0.26 * s), 0.10 * s, 0.48 * s, leg_mat)
    add_cyl(objs, (0.15 * s, 0, 0.26 * s), 0.10 * s, 0.48 * s, leg_mat)
    add_box(objs, (-0.15 * s, -0.04 * s, 0.08 * s), (0.19 * s, 0.28 * s, 0.14 * s), M_DARK_LEATHER, bevel=0.04 * s)
    add_box(objs, (0.15 * s, -0.04 * s, 0.08 * s), (0.19 * s, 0.28 * s, 0.14 * s), M_DARK_LEATHER, bevel=0.04 * s)
    # Tapered heroic torso + pauldrons
    add_cone(objs, (0, 0, 0.72 * s), 0.24 * s, 0.34 * s, 0.54 * s, body_mat, verts=8)
    add_sphere(objs, (-0.32 * s, 0, 0.92 * s), 0.15 * s, body_mat)
    add_sphere(objs, (0.32 * s, 0, 0.92 * s), 0.15 * s, body_mat)
    # Arms
    add_cyl(objs, (-0.36 * s, -0.03 * s, 0.70 * s), 0.085 * s, 0.44 * s, body_mat, rot=(0.15, 0.22, 0))
    add_cyl(objs, (0.36 * s, -0.03 * s, 0.70 * s), 0.085 * s, 0.44 * s, body_mat, rot=(0.15, -0.22, 0))
    # Head
    add_sphere(objs, (0, 0, 1.16 * s), 0.21 * s, head_mat)
    if cloak_mat:
        add_cone(objs, (0, 0.15 * s, 0.64 * s), 0.44 * s, 0.21 * s, 0.85 * s, cloak_mat)


def add_eye_pair(objs, y, z, sep, mat, r=0.045):
    add_sphere(objs, (-sep, y, z), r, mat)
    add_sphere(objs, (sep, y, z), r, mat)


def render_characters(scene, cam_iso):
    # HEROES
    objs = []
    build_humanoid(objs, M_IRON, M_SKIN, M_DARK_LEATHER, 1.0, M_CRIMSON)
    add_box(objs, (0, 0, 0.54), (0.58, 0.36, 0.10), M_GOLD)
    add_sphere(objs, (0, 0, 1.21), 0.24, M_STEEL, scale=(1, 1, 0.75))
    add_box(objs, (0, -0.20, 1.15), (0.06, 0.08, 0.18), M_STEEL)
    add_cyl(objs, (-0.42, -0.15, 0.72), 0.28, 0.08, M_COPPER, rot=(0, math.radians(90), 0))
    add_cyl(objs, (-0.45, -0.15, 0.72), 0.10, 0.10, M_STEEL, rot=(0, math.radians(90), 0))
    add_cyl(objs, (0.46, -0.05, 0.82), 0.04, 0.82, M_WOOD, rot=(0.2, 0, 0))
    add_box(objs, (0.56, -0.12, 1.12), (0.24, 0.06, 0.28), M_STEEL, bevel=0.02)
    render_to(scene, cam_iso, "hero_huskarl")
    clear_props(objs)

    objs = []
    build_humanoid(objs, M_INDIGO, M_DARK_LEATHER, M_INDIGO, 1.0, M_INDIGO)
    add_cone(objs, (0, 0, 1.32), 0.28, 0.02, 0.42, M_INDIGO)
    add_eye_pair(objs, -0.19, 1.16, 0.08, M_GLOW_CYAN)
    add_cyl(objs, (0.46, -0.08, 0.78), 0.04, 1.15, M_WOOD)
    add_sphere(objs, (0.46, -0.08, 1.40), 0.12, M_GLOW_CYAN)
    render_to(scene, cam_iso, "hero_mage")
    clear_props(objs)

    objs = []
    build_humanoid(objs, M_LEATHER, M_SKIN, M_DARK_LEATHER, 1.0, M_EMERALD)
    add_sphere(objs, (0, 0.04, 1.24), 0.23, make_mat("auburn", (0.58, 0.22, 0.08), roughness=0.7))
    add_box(objs, (0.48, -0.10, 0.92), (0.08, 0.05, 0.65), M_STEEL, rot=(0.2, -0.3, 0))
    add_box(objs, (-0.42, -0.12, 0.72), (0.07, 0.05, 0.48), M_STEEL, rot=(0.2, 0.3, 0))
    render_to(scene, cam_iso, "hero_skald")
    clear_props(objs)

    objs = []
    build_humanoid(objs, M_STEEL, M_SKIN, M_STEEL, 1.0, M_FUR)
    add_box(objs, (0, -0.18, 0.78), (0.42, 0.06, 0.22), M_GOLD)
    add_sphere(objs, (0, 0, 1.20), 0.23, M_STEEL)
    add_box(objs, (-0.32, 0, 1.32), (0.30, 0.06, 0.16), M_FUR, rot=(0, -0.45, 0))
    add_box(objs, (0.32, 0, 1.32), (0.30, 0.06, 0.16), M_FUR, rot=(0, 0.45, 0))
    add_cyl(objs, (0.48, -0.08, 0.78), 0.035, 1.15, M_WOOD)
    add_cone(objs, (0.48, -0.08, 1.42), 0.09, 0.01, 0.28, M_GLOW_GOLD)
    render_to(scene, cam_iso, "hero_valkyrie")
    clear_props(objs)

    # MONSTERS
    # Rat
    objs = []
    m_rat = make_mat("rat", (0.42, 0.36, 0.33), roughness=0.8)
    add_sphere(objs, (-0.1, 0, 0.35), 0.38, m_rat, scale=(1.2, 0.85, 0.78))
    add_sphere(objs, (0.32, -0.1, 0.42), 0.22, m_rat, scale=(1.2, 0.8, 0.75))
    add_sphere(objs, (0.20, 0.14, 0.58), 0.10, M_CRIMSON)
    add_eye_pair(objs, -0.22, 0.46, 0.07, M_GLOW_RED, r=0.04)
    add_cyl(objs, (-0.58, 0.1, 0.30), 0.04, 0.55, make_mat("tail", (0.7, 0.5, 0.5), roughness=0.7), rot=(0, 1.2, 0.3))
    render_to(scene, cam_iso, "mob_rat")
    clear_props(objs)

    # Kobold
    objs = []
    m_kob = make_mat("kob", (0.65, 0.32, 0.08), roughness=0.65)
    build_humanoid(objs, M_LEATHER, m_kob, M_DARK_LEATHER, 0.84)
    add_cone(objs, (-0.12, 0, 1.18), 0.06, 0.01, 0.22, M_FUR, rot=(0, -0.3, 0))
    add_cone(objs, (0.12, 0, 1.18), 0.06, 0.01, 0.22, M_FUR, rot=(0, 0.3, 0))
    add_eye_pair(objs, -0.17, 0.98, 0.06, M_GLOW_GOLD)
    add_cyl(objs, (0.38, -0.06, 0.65), 0.035, 0.70, M_WOOD)
    add_box(objs, (0.38, -0.06, 0.98), (0.38, 0.06, 0.08), M_STEEL)
    render_to(scene, cam_iso, "mob_kobold")
    clear_props(objs)

    # Goblin & Goblin Mage
    m_gob = make_mat("gob", (0.30, 0.52, 0.08), roughness=0.65)
    for is_mage in (False, True):
        objs = []
        build_humanoid(objs, M_INDIGO if is_mage else M_DARK_LEATHER, m_gob, M_DARK_LEATHER, 0.88)
        add_cone(objs, (-0.25, 0, 1.05), 0.07, 0.01, 0.25, m_gob, rot=(0, -1.2, 0))
        add_cone(objs, (0.25, 0, 1.05), 0.07, 0.01, 0.25, m_gob, rot=(0, 1.2, 0))
        add_eye_pair(objs, -0.18, 1.03, 0.07, M_GLOW_CYAN if is_mage else M_GLOW_GOLD)
        if is_mage:
            add_cone(objs, (0, 0, 1.25), 0.25, 0.02, 0.36, make_mat("vm", (0.45, 0.15, 0.75), roughness=0.6))
            add_cyl(objs, (0.42, -0.06, 0.72), 0.035, 0.95, M_WOOD)
            add_sphere(objs, (0.42, -0.06, 1.22), 0.10, M_GLOW_GOLD)
            render_to(scene, cam_iso, "mob_goblin_mage")
        else:
            add_box(objs, (0.42, -0.08, 0.80), (0.14, 0.05, 0.45), M_STEEL, rot=(0.2, -0.3, 0))
            render_to(scene, cam_iso, "mob_goblin")
        clear_props(objs)

    # Spider
    objs = []
    m_spi = make_mat("spi", (0.12, 0.12, 0.14), roughness=0.45, coat=0.4)
    add_sphere(objs, (0, 0.22, 0.42), 0.34, m_spi, scale=(1.0, 1.2, 0.85))
    add_sphere(objs, (0, -0.18, 0.34), 0.22, m_spi)
    add_box(objs, (0, 0.22, 0.68), (0.14, 0.20, 0.06), M_GLOW_GREEN)
    add_eye_pair(objs, -0.36, 0.36, 0.07, M_GLOW_GREEN, r=0.05)
    for side in (-1, 1):
        for li in range(4):
            y = -0.18 + li * 0.18
            add_cyl(objs, (side * 0.42, y, 0.28), 0.04, 0.55, m_spi, rot=(0, side * 0.9, 0))
    render_to(scene, cam_iso, "mob_spider")
    clear_props(objs)

    # Skeleton
    objs = []
    m_bone = make_mat("bone", (0.88, 0.86, 0.80), roughness=0.55)
    build_humanoid(objs, m_bone, m_bone, m_bone, 0.96)
    add_eye_pair(objs, -0.19, 1.12, 0.07, M_GLOW_CYAN, r=0.045)
    add_cyl(objs, (-0.42, -0.12, 0.68), 0.26, 0.07, M_IRON, rot=(0, math.radians(90), 0))
    add_box(objs, (0.45, -0.06, 0.88), (0.09, 0.04, 0.55), M_STEEL, rot=(0.15, -0.2, 0))
    render_to(scene, cam_iso, "mob_skeleton")
    clear_props(objs)

    # Draugr
    objs = []
    m_draugr = make_mat("draugr", (0.35, 0.44, 0.54), roughness=0.55)
    build_humanoid(objs, M_IRON, m_draugr, M_IRON, 1.04)
    add_cone(objs, (-0.22, 0, 1.32), 0.07, 0.01, 0.28, M_STEEL, rot=(0, -0.5, 0))
    add_cone(objs, (0.22, 0, 1.32), 0.07, 0.01, 0.28, M_STEEL, rot=(0, 0.5, 0))
    add_eye_pair(objs, -0.20, 1.21, 0.07, M_GLOW_CYAN)
    add_box(objs, (0.48, -0.06, 0.92), (0.11, 0.05, 0.65), M_GLOW_CYAN, rot=(0.2, -0.2, 0))
    render_to(scene, cam_iso, "mob_draugr")
    clear_props(objs)

    # Wight
    objs = []
    m_wight = make_mat("wight", (0.08, 0.42, 0.52), roughness=0.3, emission=(0.1, 0.5, 0.65), emission_strength=0.9)
    add_cone(objs, (0, 0, 0.58), 0.42, 0.18, 1.05, m_wight)
    add_sphere(objs, (0, 0, 1.15), 0.21, M_GLOW_CYAN)
    add_cone(objs, (0, 0, 1.25), 0.26, 0.02, 0.35, M_IRON)
    render_to(scene, cam_iso, "mob_wight")
    clear_props(objs)

    # Ghoul
    objs = []
    m_ghoul = make_mat("ghoul", (0.38, 0.54, 0.14), roughness=0.6)
    build_humanoid(objs, m_ghoul, m_ghoul, m_ghoul, 0.95)
    add_eye_pair(objs, -0.19, 1.10, 0.07, M_GLOW_RED)
    render_to(scene, cam_iso, "mob_ghoul")
    clear_props(objs)

    # Wolf & Cinder Hound
    for key, body_m, eye_m, mane_m in [
        ("mob_wolf", M_FUR, M_GLOW_CYAN, None),
        ("mob_hound", make_mat("chound", (0.55, 0.08, 0.06), roughness=0.5), M_GLOW_GOLD, M_GLOW_FIRE),
    ]:
        objs = []
        add_sphere(objs, (0, 0.05, 0.48), 0.36, body_m, scale=(0.85, 1.35, 0.8))
        for lx in (-0.18, 0.18):
            for ly in (-0.25, 0.25):
                add_cyl(objs, (lx, ly, 0.22), 0.07, 0.38, body_m)
        add_sphere(objs, (0, -0.45, 0.66), 0.22, body_m)
        add_cone(objs, (0, -0.66, 0.62), 0.12, 0.05, 0.24, body_m, rot=(math.radians(90), 0, 0))
        add_cone(objs, (-0.12, -0.42, 0.88), 0.07, 0.01, 0.20, body_m)
        add_cone(objs, (0.12, -0.42, 0.88), 0.07, 0.01, 0.20, body_m)
        if mane_m:
            add_cone(objs, (0, -0.25, 0.78), 0.26, 0.04, 0.35, mane_m, rot=(math.radians(-40), 0, 0))
        add_eye_pair(objs, -0.64, 0.68, 0.07, eye_m, r=0.04)
        render_to(scene, cam_iso, key)
        clear_props(objs)

    # Troll & Jotun & Fire Giant
    m_troll = make_mat("troll", (0.22, 0.48, 0.85), roughness=0.55)
    objs = []
    build_humanoid(objs, m_troll, m_troll, make_mat("tr_l", (0.15, 0.28, 0.55), roughness=0.65), 1.18)
    add_sphere(objs, (-0.38, 0, 1.05), 0.18, M_ICE)
    add_sphere(objs, (0.38, 0, 1.05), 0.18, M_ICE)
    add_eye_pair(objs, -0.22, 1.36, 0.08, M_GLOW_GOLD)
    render_to(scene, cam_iso, "mob_troll")
    clear_props(objs)

    objs = []
    m_jot = make_mat("jot", (0.45, 0.80, 0.96), roughness=0.4)
    build_humanoid(objs, make_mat("jot_r", (0.10, 0.32, 0.72), roughness=0.5), m_jot, M_ICE, 1.08)
    add_cone(objs, (0, 0, 1.42), 0.24, 0.04, 0.28, M_ICE)
    add_sphere(objs, (-0.42, -0.15, 0.85), 0.13, M_GLOW_CYAN)
    render_to(scene, cam_iso, "mob_jotun")
    clear_props(objs)

    objs = []
    m_fg = make_mat("fg", (0.32, 0.10, 0.06), roughness=0.6)
    build_humanoid(objs, m_fg, make_mat("fg_h", (0.55, 0.16, 0.08), roughness=0.5), M_IRON, 1.16)
    add_box(objs, (0, -0.20, 0.85), (0.32, 0.06, 0.24), M_GLOW_FIRE)
    add_cyl(objs, (0.48, -0.06, 0.88), 0.045, 0.95, M_IRON)
    add_box(objs, (0.48, -0.06, 1.36), (0.32, 0.22, 0.22), M_GLOW_FIRE, bevel=0.03)
    render_to(scene, cam_iso, "mob_fire_giant")
    clear_props(objs)

    # Drake
    objs = []
    m_drk = make_mat("drk", (0.85, 0.26, 0.06), roughness=0.42)
    add_cone(objs, (0, 0, 0.58), 0.32, 0.16, 0.85, m_drk)
    add_box(objs, (-0.45, 0.1, 0.85), (0.58, 0.06, 0.42), M_CRIMSON, rot=(0, -0.45, 0))
    add_box(objs, (0.45, 0.1, 0.85), (0.58, 0.06, 0.42), M_CRIMSON, rot=(0, 0.45, 0))
    add_sphere(objs, (0, -0.1, 1.05), 0.22, m_drk)
    add_cone(objs, (-0.12, 0, 1.28), 0.06, 0.01, 0.24, M_GOLD, rot=(0, -0.3, 0))
    add_cone(objs, (0.12, 0, 1.28), 0.06, 0.01, 0.24, M_GOLD, rot=(0, 0.3, 0))
    add_eye_pair(objs, -0.28, 1.08, 0.08, M_GLOW_GOLD)
    render_to(scene, cam_iso, "mob_drake")
    clear_props(objs)

    # Fallen Shieldmaiden
    objs = []
    m_fal = make_mat("fal", (0.25, 0.06, 0.42), roughness=0.45)
    build_humanoid(objs, m_fal, make_mat("fal_h", (0.72, 0.52, 0.96), roughness=0.4), m_fal, 1.02)
    add_box(objs, (-0.42, 0.12, 0.95), (0.48, 0.05, 0.42), M_GLOW_VIOLET, rot=(0, -0.45, 0))
    add_box(objs, (0.42, 0.12, 0.95), (0.48, 0.05, 0.42), M_GLOW_VIOLET, rot=(0, 0.45, 0))
    add_box(objs, (0.48, -0.08, 0.90), (0.09, 0.05, 0.65), M_GLOW_VIOLET, rot=(0.2, -0.2, 0))
    render_to(scene, cam_iso, "mob_fallen")
    clear_props(objs)

    # Wyrm
    objs = []
    m_wy = make_mat("wyrm", (0.35, 0.12, 0.58), roughness=0.4, coat=0.4)
    add_torus(objs, (0, 0.05, 0.32), 0.42, 0.16, m_wy)
    add_cyl(objs, (0, -0.25, 0.72), 0.16, 0.65, m_wy, rot=(0.3, 0, 0))
    add_sphere(objs, (0, -0.38, 1.05), 0.22, m_wy)
    add_eye_pair(objs, -0.56, 1.08, 0.08, M_GLOW_CYAN)
    render_to(scene, cam_iso, "mob_wyrm")
    clear_props(objs)

    # Golden Loot-Dwarf (Treasure Hoarder)
    objs = []
    build_humanoid(objs, M_GOLD, M_SKIN, M_COPPER, 0.88)
    add_cone(objs, (0, -0.14, 0.92), 0.18, 0.02, 0.26, M_COPPER, rot=(math.radians(170), 0, 0))  # ginger beard
    add_sphere(objs, (0, 0.34, 0.76), 0.38, M_LEATHER, scale=(1.1, 0.9, 1.2))  # bulging treasure sack
    add_sphere(objs, (0.12, 0.28, 1.12), 0.13, M_GLOW_GOLD)
    add_sphere(objs, (-0.12, 0.28, 1.12), 0.11, M_GLOW_CYAN)
    add_eye_pair(objs, -0.18, 1.02, 0.06, M_GLOW_GOLD)
    render_to(scene, cam_iso, "mob_loot_dwarf")
    clear_props(objs)

    # Spirit Companion: Huginn Raven
    objs = []
    m_rav = make_mat("rav", (0.10, 0.12, 0.24), roughness=0.35, coat=0.5)
    add_sphere(objs, (0, 0, 0.72), 0.24, m_rav, scale=(0.85, 1.25, 0.95))
    add_box(objs, (-0.42, 0.08, 0.82), (0.58, 0.22, 0.05), m_rav, rot=(0.2, -0.35, 0.15))
    add_box(objs, (0.42, 0.08, 0.82), (0.58, 0.22, 0.05), m_rav, rot=(0.2, 0.35, -0.15))
    add_sphere(objs, (0, -0.22, 0.94), 0.15, m_rav)
    add_cone(objs, (0, -0.40, 0.92), 0.06, 0.01, 0.18, M_GOLD, rot=(math.radians(90), 0, 0))
    add_eye_pair(objs, -0.33, 0.96, 0.06, M_GLOW_CYAN, r=0.04)
    render_to(scene, cam_iso, "pet_raven")
    clear_props(objs)

    # Spirit Companion: Fenrir-Kin Spirit Wolf
    objs = []
    m_sw = make_mat("swolf", (0.45, 0.82, 0.98), roughness=0.22, emission=(0.18, 0.55, 0.85), emission_strength=1.1)
    add_sphere(objs, (0, 0.05, 0.45), 0.30, m_sw, scale=(0.85, 1.35, 0.8))
    for lx in (-0.15, 0.15):
        for ly in (-0.22, 0.22):
            add_cyl(objs, (lx, ly, 0.20), 0.06, 0.34, m_sw)
    add_sphere(objs, (0, -0.40, 0.62), 0.20, m_sw)
    add_cone(objs, (0, -0.58, 0.58), 0.10, 0.04, 0.22, m_sw, rot=(math.radians(90), 0, 0))
    add_cone(objs, (-0.10, -0.38, 0.82), 0.06, 0.01, 0.18, m_sw)
    add_cone(objs, (0.10, -0.38, 0.82), 0.06, 0.01, 0.18, m_sw)
    add_eye_pair(objs, -0.56, 0.64, 0.06, M_GLOW_CYAN, r=0.04)
    render_to(scene, cam_iso, "pet_wolf")
    clear_props(objs)

    # BOSSES (Heroic scale 1.24-1.30, glowing crowns/weapons)
    objs = []
    build_humanoid(objs, make_mat("gr_b", (0.26, 0.42, 0.08), roughness=0.65), make_mat("gr_h", (0.38, 0.58, 0.12), roughness=0.6), M_DARK_LEATHER, 1.24)
    add_cone(objs, (-0.22, 0, 1.54), 0.09, 0.01, 0.32, M_COPPER, rot=(0, -0.5, 0))
    add_cone(objs, (0.22, 0, 1.54), 0.09, 0.01, 0.32, M_COPPER, rot=(0, 0.5, 0))
    add_eye_pair(objs, -0.24, 1.44, 0.09, M_GLOW_RED, r=0.055)
    add_box(objs, (0.56, -0.10, 1.05), (0.22, 0.06, 0.85), M_STEEL, rot=(0.2, -0.2, 0), bevel=0.02)
    render_to(scene, cam_iso, "boss_grishnak")
    clear_props(objs)

    objs = []
    build_humanoid(objs, M_IRON, make_mat("hv_h", (0.32, 0.40, 0.50), roughness=0.5), M_IRON, 1.22, make_mat("hv_c", (0.06, 0.10, 0.18), roughness=0.7))
    add_torus(objs, (0, 0, 1.52), 0.22, 0.05, M_GOLD)
    add_eye_pair(objs, -0.24, 1.42, 0.09, M_GLOW_CYAN, r=0.055)
    add_box(objs, (0.56, -0.08, 1.02), (0.14, 0.05, 0.85), M_GLOW_CYAN, rot=(0.2, -0.2, 0))
    render_to(scene, cam_iso, "boss_halvdan")
    clear_props(objs)

    objs = []
    m_st_heart = make_mat("hr_b", (0.42, 0.48, 0.56), roughness=0.42)
    build_humanoid(objs, m_st_heart, m_st_heart, M_IRON, 1.26)
    add_sphere(objs, (0, -0.22, 0.92), 0.14, M_GLOW_CYAN)
    add_cone(objs, (-0.18, 0, 1.55), 0.08, 0.01, 0.28, M_ICE)
    add_cone(objs, (0.18, 0, 1.55), 0.08, 0.01, 0.28, M_ICE)
    add_eye_pair(objs, -0.24, 1.46, 0.09, M_GLOW_CYAN, r=0.055)
    add_cyl(objs, (0.56, -0.08, 1.02), 0.11, 0.88, M_STEEL, rot=(0.2, -0.25, 0))
    render_to(scene, cam_iso, "boss_hrungnir")
    clear_props(objs)

    objs = []
    build_humanoid(objs, make_mat("su_b", (0.25, 0.04, 0.04), roughness=0.5), make_mat("su_h", (0.55, 0.08, 0.06), roughness=0.45), M_IRON, 1.28)
    add_cone(objs, (-0.22, 0, 1.56), 0.09, 0.01, 0.38, M_GLOW_FIRE, rot=(0, -0.4, 0))
    add_cone(objs, (0.22, 0, 1.56), 0.09, 0.01, 0.38, M_GLOW_FIRE, rot=(0, 0.4, 0))
    add_eye_pair(objs, -0.25, 1.48, 0.09, M_GLOW_GOLD, r=0.055)
    add_box(objs, (0.58, -0.08, 1.06), (0.16, 0.06, 0.98), M_GLOW_FIRE, rot=(0.2, -0.2, 0))
    render_to(scene, cam_iso, "boss_surtur")
    clear_props(objs)

    objs = []
    m_ab = make_mat("ab", (0.16, 0.06, 0.32), roughness=0.35, coat=0.5)
    add_box(objs, (-0.52, 0.14, 0.95), (0.68, 0.06, 0.55), m_ab, rot=(0, -0.5, 0))
    add_box(objs, (0.52, 0.14, 0.95), (0.68, 0.06, 0.55), m_ab, rot=(0, 0.5, 0))
    add_cone(objs, (0, 0, 0.72), 0.44, 0.22, 1.15, m_ab)
    add_sphere(objs, (0, -0.1, 1.32), 0.28, m_ab)
    add_torus(objs, (0, -0.1, 1.52), 0.24, 0.05, M_GLOW_VIOLET)
    add_eye_pair(objs, -0.34, 1.35, 0.10, M_GLOW_RED, r=0.06)
    render_to(scene, cam_iso, "boss_abyssal")
    clear_props(objs)


def render_items(scene, cam_item):
    # Helper for swords
    def r_sword(name, blade_mat, hilt_mat, scale=1.0, glow=None):
        objs = []
        add_cyl(objs, (0, 0, -0.45 * scale), 0.055, 0.38 * scale, M_LEATHER, rot=(0, 0.78, 0))
        add_sphere(objs, (-0.18 * scale, 0, -0.62 * scale), 0.09, hilt_mat)
        add_box(objs, (-0.04 * scale, 0, -0.30 * scale), (0.44 * scale, 0.10, 0.09), hilt_mat, rot=(0, -0.78, 0), bevel=0.02)
        add_box(objs, (0.28 * scale, 0, 0.22 * scale), (0.18 * scale, 0.06, 1.05 * scale), blade_mat, rot=(0, 0.78, 0), bevel=0.02)
        if glow:
            add_sphere(objs, (0.28 * scale, 0, 0.22 * scale), 0.16, glow)
        render_to(scene, cam_item, name)
        clear_props(objs)

    r_sword("item_dagger", M_STEEL, M_GOLD, scale=0.72)
    r_sword("item_sword", M_STEEL, M_GOLD, scale=1.0)
    r_sword("item_sword_gold", M_GOLD, M_GOLD, scale=1.02)
    r_sword("item_sword_frost", make_mat("s_fr", (0.45, 0.85, 1.0), metallic=0.8, roughness=0.15, emission=(0.2, 0.7, 1.0), emission_strength=1.2), M_STEEL, scale=1.04)
    r_sword("item_sword_fire", make_mat("s_fi", (1.0, 0.35, 0.08), metallic=0.7, roughness=0.2, emission=(1.0, 0.3, 0.05), emission_strength=1.5), M_GOLD, scale=1.04)

    # Axe
    objs = []
    add_cyl(objs, (0, 0, 0), 0.05, 1.25, M_WOOD, rot=(0, 0.72, 0))
    add_box(objs, (0.38, 0, 0.32), (0.42, 0.07, 0.48), M_STEEL, rot=(0, 0.72, 0), bevel=0.03)
    render_to(scene, cam_item, "item_axe")
    clear_props(objs)

    # Spear & Legendary Gungnir
    objs = []
    add_cyl(objs, (-0.1, 0, -0.1), 0.04, 1.45, M_WOOD, rot=(0, 0.78, 0))
    add_cone(objs, (0.48, 0, 0.48), 0.12, 0.01, 0.42, M_STEEL, rot=(0, 0.78, 0))
    render_to(scene, cam_item, "item_spear")
    clear_props(objs)

    objs = []
    add_cyl(objs, (-0.1, 0, -0.1), 0.045, 1.50, M_GOLD, rot=(0, 0.78, 0))
    add_cone(objs, (0.48, 0, 0.48), 0.15, 0.01, 0.48, M_GLOW_CYAN, rot=(0, 0.78, 0))
    add_torus(objs, (0.28, 0, 0.28), 0.14, 0.03, M_GLOW_GOLD, rot=(0, 0.78, 0))
    render_to(scene, cam_item, "item_gungnir")
    clear_props(objs)

    # Hammers
    for name, head_m in [("item_hammer", M_STEEL), ("item_hammer_lightning", M_GLOW_CYAN)]:
        objs = []
        add_cyl(objs, (-0.1, 0, -0.1), 0.05, 1.15, M_WOOD, rot=(0, 0.78, 0))
        add_box(objs, (0.32, 0, 0.32), (0.48, 0.30, 0.30), head_m, rot=(0, 0.78, 0), bevel=0.04)
        render_to(scene, cam_item, name)
        clear_props(objs)

    # Staff
    objs = []
    add_cyl(objs, (-0.08, 0, -0.08), 0.045, 1.35, M_WOOD, rot=(0, 0.78, 0))
    add_sphere(objs, (0.44, 0, 0.44), 0.17, M_GLOW_CYAN)
    render_to(scene, cam_item, "item_staff")
    clear_props(objs)

    # Shields
    objs = []
    add_cyl(objs, (0, 0, 0.1), 0.65, 0.10, M_WOOD, rot=(math.radians(65), 0, 0))
    add_torus(objs, (0, -0.04, 0.1), 0.65, 0.05, M_IRON, rot=(math.radians(65), 0, 0))
    add_sphere(objs, (0, -0.08, 0.1), 0.16, M_STEEL)
    render_to(scene, cam_item, "item_shield_wood")
    clear_props(objs)

    for name, body_m, trim_m in [("item_shield_iron", M_IRON, M_STEEL), ("item_shield_frost", M_ICE, M_GLOW_CYAN)]:
        objs = []
        add_box(objs, (0, 0, 0.15), (0.95, 0.12, 1.15), body_m, rot=(0.3, 0, 0), bevel=0.08)
        add_box(objs, (0, -0.07, 0.15), (0.14, 0.06, 0.95), trim_m, rot=(0.3, 0, 0))
        add_box(objs, (0, -0.07, 0.25), (0.78, 0.06, 0.14), trim_m, rot=(0.3, 0, 0))
        render_to(scene, cam_item, name)
        clear_props(objs)

    # Armors
    for name, body_m, trim_m in [
        ("item_armor_leather", M_LEATHER, M_GOLD),
        ("item_armor_mail", M_STEEL, M_IRON),
        ("item_armor_scale", M_COPPER, M_GOLD),
        ("item_armor_plate", M_STEEL, M_GOLD),
    ]:
        objs = []
        add_box(objs, (0, 0, 0.12), (0.85, 0.42, 0.95), body_m, bevel=0.08)
        add_box(objs, (-0.48, 0, 0.35), (0.32, 0.38, 0.32), body_m, rot=(0, 0.2, 0), bevel=0.05)
        add_box(objs, (0.48, 0, 0.35), (0.32, 0.38, 0.32), body_m, rot=(0, -0.2, 0), bevel=0.05)
        add_box(objs, (0, -0.22, -0.08), (0.88, 0.08, 0.12), trim_m)
        render_to(scene, cam_item, name)
        clear_props(objs)

    # Helms & Circlet
    for name, h_m, t_m in [("item_helm_leather", M_LEATHER, M_FUR), ("item_helm_iron", M_STEEL, M_GOLD)]:
        objs = []
        add_sphere(objs, (0, 0, 0.18), 0.50, h_m)
        add_torus(objs, (0, 0, 0.08), 0.48, 0.08, t_m)
        render_to(scene, cam_item, name)
        clear_props(objs)

    objs = []
    add_torus(objs, (0, 0, 0.08), 0.50, 0.07, M_STEEL, rot=(0.3, 0, 0))
    add_sphere(objs, (0, -0.50, 0.22), 0.15, M_GLOW_CYAN)
    render_to(scene, cam_item, "item_circlet")
    clear_props(objs)

    # Bracers & Gloves
    objs = []
    add_cyl(objs, (-0.30, 0, 0.10), 0.18, 0.65, M_IRON, rot=(0, 0.15, 0))
    add_cyl(objs, (0.30, 0, 0.10), 0.18, 0.65, M_IRON, rot=(0, -0.15, 0))
    add_torus(objs, (-0.30, 0, 0.10), 0.19, 0.03, M_GOLD)
    add_torus(objs, (0.30, 0, 0.10), 0.19, 0.03, M_GOLD)
    render_to(scene, cam_item, "item_bracers")
    clear_props(objs)

    objs = []
    for sx in (-0.30, 0.30):
        add_box(objs, (sx, 0, 0.0), (0.32, 0.22, 0.44), M_LEATHER, bevel=0.06)
        add_box(objs, (sx, 0, 0.32), (0.30, 0.16, 0.22), M_LEATHER, bevel=0.04)
        add_box(objs, (sx, -0.12, -0.05), (0.34, 0.05, 0.10), M_GOLD)
    render_to(scene, cam_item, "item_gloves")
    clear_props(objs)

    # Boots
    for name, b_m, t_m in [("item_boots", M_LEATHER, M_FUR), ("item_boots_gold", M_COPPER, M_GOLD)]:
        objs = []
        for sx in (-0.28, 0.28):
            add_cyl(objs, (sx, 0.1, 0.22), 0.17, 0.62, b_m)
            add_box(objs, (sx, -0.10, -0.05), (0.32, 0.48, 0.20), b_m, bevel=0.05)
            add_torus(objs, (sx, 0.1, 0.50), 0.18, 0.05, t_m)
        render_to(scene, cam_item, name)
        clear_props(objs)

    # Cloaks
    for name, c_m, cl_m in [("item_cloak", make_mat("clk1", (0.36, 0.42, 0.50), roughness=0.75), M_GOLD), ("item_cloak_dark", M_INDIGO, M_GLOW_VIOLET)]:
        objs = []
        add_cone(objs, (0, 0, 0.10), 0.68, 0.26, 1.15, c_m)
        add_sphere(objs, (0, -0.26, 0.55), 0.11, cl_m)
        render_to(scene, cam_item, name)
        clear_props(objs)

    # Rings & Amulets
    for name, band_m, gem_m in [
        ("item_ring_gold", M_GOLD, M_GLOW_GOLD),
        ("item_ring_ruby", M_GOLD, M_GLOW_RED),
        ("item_ring_iron", M_IRON, None),
    ]:
        objs = []
        add_torus(objs, (0, 0, 0.10), 0.45, 0.11, band_m, rot=(0.55, 0, 0))
        if gem_m:
            add_sphere(objs, (0, -0.38, 0.36), 0.16, gem_m)
        render_to(scene, cam_item, name)
        clear_props(objs)

    for name, ch_m, gem_m in [("item_amulet_emerald", M_GOLD, M_GLOW_GREEN), ("item_amulet_dark", M_STEEL, M_GLOW_RED)]:
        objs = []
        add_torus(objs, (0, 0, 0.28), 0.42, 0.04, ch_m, rot=(0.45, 0, 0))
        add_cone(objs, (0, -0.25, -0.15), 0.26, 0.02, 0.35, gem_m)
        render_to(scene, cam_item, name)
        clear_props(objs)

    # Belts & Packs
    for name, b_m, bk_m in [("item_belt", M_LEATHER, M_GOLD), ("item_belt_gold", M_COPPER, M_GLOW_GOLD)]:
        objs = []
        add_torus(objs, (0, 0, 0.10), 0.52, 0.10, b_m, rot=(0.45, 0, 0))
        add_box(objs, (0, -0.50, -0.08), (0.30, 0.10, 0.26), bk_m, bevel=0.03)
        render_to(scene, cam_item, name)
        clear_props(objs)

    for name, p_m, t_m, g_m in [
        ("item_pack", M_LEATHER, M_GOLD, None),
        ("item_pack_dwarf", M_IRON, M_GOLD, None),
        ("item_bag_holding", M_INDIGO, M_GLOW_CYAN, M_GLOW_CYAN),
    ]:
        objs = []
        add_box(objs, (0, 0, 0.12), (0.95, 0.62, 0.98), p_m, bevel=0.14)
        add_box(objs, (0, -0.32, 0.18), (0.12, 0.06, 0.65), t_m)
        add_box(objs, (0.28, -0.32, 0.18), (0.12, 0.06, 0.65), t_m)
        if g_m:
            add_sphere(objs, (0, -0.34, 0.25), 0.14, g_m)
        render_to(scene, cam_item, name)
        clear_props(objs)

    objs = []
    add_sphere(objs, (0, 0, 0.05), 0.48, M_EMERALD, scale=(1, 1, 1.1))
    add_torus(objs, (0, 0, 0.42), 0.22, 0.05, M_GOLD)
    render_to(scene, cam_item, "item_pouch")
    clear_props(objs)

    objs = []
    add_box(objs, (0, 0, 0.10), (1.15, 0.72, 0.75), M_IRON, bevel=0.06)
    add_box(objs, (-0.34, 0, 0.11), (0.12, 0.76, 0.79), M_GOLD)
    add_box(objs, (0.34, 0, 0.11), (0.12, 0.76, 0.79), M_GOLD)
    add_box(objs, (0, -0.38, 0.10), (0.18, 0.08, 0.22), M_GOLD)
    render_to(scene, cam_item, "item_chest")
    clear_props(objs)

    # Potions
    for name, liq_m in [
        ("item_potion_red", M_GLOW_RED),
        ("item_potion_blue", M_GLOW_CYAN),
        ("item_potion_amber", M_GLOW_GOLD),
        ("item_potion_purple", M_GLOW_VIOLET),
        ("item_potion_green", M_GLOW_GREEN),
    ]:
        objs = []
        add_sphere(objs, (0, 0, -0.05), 0.46, liq_m)
        add_cyl(objs, (0, 0, 0.45), 0.16, 0.35, make_mat("pglass", (0.85, 0.94, 0.98), roughness=0.08, coat=0.9))
        add_cyl(objs, (0, 0, 0.66), 0.14, 0.18, M_LEATHER)
        render_to(scene, cam_item, name)
        clear_props(objs)

    # Scrolls
    for name, roll_m in [("item_scroll", M_WOOD), ("item_scroll_gold", M_GOLD)]:
        objs = []
        m_pap = make_mat("pap", (0.94, 0.88, 0.74), roughness=0.72)
        add_box(objs, (0, 0, 0.10), (0.88, 0.06, 0.98), m_pap, rot=(0.25, 0, 0))
        add_cyl(objs, (0, -0.14, 0.58), 0.12, 1.02, roll_m, rot=(0, math.radians(90), 0))
        add_cyl(objs, (0, 0.14, -0.38), 0.12, 1.02, roll_m, rot=(0, math.radians(90), 0))
        render_to(scene, cam_item, name)
        clear_props(objs)

    # Wands
    for name, tip_m in [("item_wand_frost", M_GLOW_CYAN), ("item_wand_fire", M_GLOW_FIRE), ("item_wand_lightning", M_GLOW_GOLD)]:
        objs = []
        add_cyl(objs, (-0.1, 0, -0.1), 0.05, 1.15, M_WOOD, rot=(0, 0.78, 0))
        add_cone(objs, (0.38, 0, 0.38), 0.14, 0.01, 0.32, tip_m, rot=(0, 0.78, 0))
        render_to(scene, cam_item, name)
        clear_props(objs)

    # Food, Mead, Tome, Gem, Gold
    objs = []
    add_sphere(objs, (0.12, 0, 0.12), 0.42, make_mat("meat", (0.64, 0.22, 0.08), roughness=0.55), scale=(1.2, 0.85, 0.85))
    add_cyl(objs, (-0.38, 0, -0.15), 0.08, 0.45, M_FUR, rot=(0, 1.1, 0))
    render_to(scene, cam_item, "item_food")
    clear_props(objs)

    objs = []
    add_cone(objs, (0, 0, 0.10), 0.30, 0.08, 0.95, M_GOLD, rot=(0.5, -0.4, 0))
    add_sphere(objs, (-0.18, -0.15, 0.48), 0.24, M_SNOW)
    render_to(scene, cam_item, "item_mead")
    clear_props(objs)

    objs = []
    add_box(objs, (0, 0, 0.10), (0.85, 0.22, 1.05), M_INDIGO, rot=(0.25, -0.15, 0), bevel=0.05)
    add_box(objs, (-0.34, 0, 0.10), (0.18, 0.24, 1.07), M_GLOW_CYAN, rot=(0.25, -0.15, 0))
    add_sphere(objs, (0.05, -0.14, 0.14), 0.14, M_GLOW_GOLD)
    render_to(scene, cam_item, "item_tome")
    clear_props(objs)

    objs = []
    add_cone(objs, (0, 0, 0.32), 0.42, 0.01, 0.55, M_GLOW_GOLD, verts=6)
    add_cone(objs, (0, 0, -0.22), 0.42, 0.01, 0.55, M_GLOW_GOLD, rot=(math.pi, 0, 0), verts=6)
    render_to(scene, cam_item, "item_gem")
    clear_props(objs)

    objs = []
    for cx, cy, cz in [(-0.26, 0, 0), (0.26, 0, 0), (0, -0.15, 0.14), (-0.15, 0.12, 0.28), (0.18, 0.08, 0.28)]:
        add_cyl(objs, (cx, cy, cz), 0.26, 0.10, M_GOLD, rot=(0.35, 0, 0))
    render_to(scene, cam_item, "item_gold")
    clear_props(objs)


def main():
    scene = clear_scene()
    init_common_materials()
    setup_lights(scene)
    cam_top, cam_iso, cam_item = setup_cameras(scene)
    render_tiles(scene, cam_top, cam_iso)
    render_characters(scene, cam_iso)
    render_items(scene, cam_item)
    print("DONE_BLENDER_RENDERS:", len(os.listdir(OUT_DIR)))


if __name__ == "__main__":
    main()
