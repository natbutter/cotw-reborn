"""Build the 64x64 Style 02 (16-Bit SNES Golden Age RPG) sprite atlas and title art."""

from __future__ import annotations

import base64
import io
import json
import math
import os
import re
import numpy as np
from PIL import Image, ImageEnhance

from snes_shader import (
    OUTLINE_RGB,
    STYLE02_V1_PATH,
    STYLE02_V2_PATH,
    TILE_SIZE,
    PixelSurface64,
    _load_rgb,
    extract_sprite_clean,
    make_seamless_tile,
    recolor_tile_for_biome,
)

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT_ATLAS_TS = os.path.join(ROOT, "src", "render", "blenderAtlasData.ts")
OUT_TITLE_TS = os.path.join(ROOT, "src", "render", "titleArtData.ts")
SCRATCH_DIR = os.environ.get("COTW_SCRATCH_DIR", os.path.join(ROOT, "scripts", ".scratch"))


def _normalize_tile_luma(tiles: list[np.ndarray]) -> list[np.ndarray]:
    """Match average brightness across tile variants so tiled rooms look completely cohesive."""
    means = [float(t.mean()) for t in tiles]
    target = float(np.mean(means))
    out: list[np.ndarray] = []
    for t, m in zip(tiles, means):
        adj = np.clip(t.astype(np.float32) + (target - m) * 0.72, 0, 255).astype(np.uint8)
        out.append(adj)
    return out


def _overlay_wall_edge_rim(
    tile_rgb: np.ndarray, is_front: bool, accent_rgb: tuple[int, int, int] | None = None
) -> Image.Image:
    arr = tile_rgb.astype(np.float32)
    if is_front:
        arr[0:2, :, :] *= 0.42
        arr[2:5, :, :] = np.clip(arr[2:5, :, :] * 1.24 + 12, 0, 255)
        arr[5:7, :, :] *= 0.72
        arr[-4:-2, :, :] *= 0.65
        arr[-2:, :, :] *= 0.36
        if accent_rgb is not None:
            for x in range(6, TILE_SIZE - 6, 13):
                arr[6:9, x : x + 2, :] = np.array(accent_rgb, dtype=np.float32) * 0.78
    else:
        arr[:3, :, :] *= 0.65
        arr[3:6, :, :] = np.clip(arr[3:6, :, :] * 1.18, 0, 255)
        arr[-3:, :, :] *= 0.50
        arr[:, :3, :] *= 0.65
        arr[:, -3:, :] *= 0.65
    return Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8), mode="RGB").convert("RGBA")


def _make_wall_top_cap(biome: str, base_floor_rgb: np.ndarray) -> Image.Image:
    """Create a crisp 64x64 bevelled stone perimeter coping block matching the biome palette."""
    s = PixelSurface64(TILE_SIZE)
    ramp_map = {
        "mines": "sandstone",
        "crypts": "slate",
        "jotunheim": "frost",
        "muspelheim": "obsidian",
        "abyss": "violet",
        "village": "slate",
    }
    ramp = ramp_map.get(biome, "slate")
    # 2x2 bevelled stone coping blocks with crisp mortar joints
    blocks = [(1, 1, 30, 30), (33, 1, 62, 30), (1, 33, 30, 62), (33, 33, 62, 62)]
    for x0, y0, x1, y1 in blocks:
        s.box(x0, y0, x1, y1, 1.4, 1.5, ramp, bevel=3.2, spec=0.35)
    img = s.render(outline=False, internal_crease=False, noise_amp=0.14, seed=91)
    arr = np.array(img, dtype=np.float32)
    # Dark mortar bed behind blocks
    mortar = np.maximum(12, base_floor_rgb.astype(np.float32) * 0.34)
    bg = img.copy()
    bg_arr = np.array(bg, dtype=np.float32)
    mask = arr[:, :, 3] > 0
    bg_arr[:, :, :3] = np.where(mask[:, :, None], arr[:, :, :3] * 0.85, mortar)
    bg_arr[:, :, 3] = 255
    # Tint with real base tile grain subtly and keep perimeter stone slightly deeper for contrast
    bg_arr[:, :, :3] = np.clip((bg_arr[:, :, :3] * 0.72 + base_floor_rgb.astype(np.float32) * 0.28) * 0.80, 0, 255)
    if biome == "mines":
        # Tiny green moss tufts along joints
        for mx, my in ((14, 30), (46, 30), (30, 18), (30, 50)):
            bg_arr[my - 1 : my + 3, mx - 2 : mx + 3, :3] = np.array([78, 118, 52], dtype=np.float32)
    elif biome == "muspelheim":
        bg_arr[30:33, :, :3] = np.array([185, 68, 22], dtype=np.float32)
    return Image.fromarray(np.clip(bg_arr, 0, 255).astype(np.uint8), mode="RGBA")


def _make_celtic_rune_tile(base_rgb: np.ndarray, knot_patch: np.ndarray, biome: str) -> Image.Image:
    """Blend extracted Style 02 Celtic knotwork slab cleanly onto any biome floor tile."""
    knot_resized = Image.fromarray(knot_patch).resize((50, 24), Image.Resampling.LANCZOS)
    knot_arr = recolor_tile_for_biome(np.array(knot_resized.resize((TILE_SIZE, TILE_SIZE))), biome, 0)
    knot_24 = np.array(Image.fromarray(knot_arr).resize((50, 24), Image.Resampling.LANCZOS), dtype=np.float32)

    out = base_rgb.astype(np.float32).copy()
    ox, oy = 7, 20
    # Smooth 4px edge fade so Celtic slab sits carved flush into the flagstones
    yy, xx = np.mgrid[0:24, 0:50]
    w = np.clip(np.minimum(np.minimum(xx, 49 - xx), np.minimum(yy, 23 - yy)) / 4.0, 0.0, 1.0)[:, :, None]
    out[oy : oy + 24, ox : ox + 50] = out[oy : oy + 24, ox : ox + 50] * (1.0 - w) + knot_24 * w
    return Image.fromarray(np.clip(out, 0, 255).astype(np.uint8), mode="RGB").convert("RGBA")


def extract_style02_assets(v2: np.ndarray, v1: np.ndarray) -> dict[str, Image.Image]:
    out: dict[str, Image.Image] = {}

    knot_patch = v2[546:602, 676:806]

    # --- 1. Mines seamless 64x64 floors & walls from STYLE02_V2 ---
    mines_floor_patches = [
        v2[404:532, 68:196],
        v2[528:656, 376:504],
        v2[376:504, 1004:1132],
        v2[564:676, 844:956],
    ]
    mines_floors = _normalize_tile_luma([make_seamless_tile(p, TILE_SIZE, feather_px=7) for p in mines_floor_patches])
    for i, fl in enumerate(mines_floors):
        out[f"tile_floor_mines_{i}"] = Image.fromarray(fl, mode="RGB").convert("RGBA")
    out["tile_floor_mines_rune"] = _make_celtic_rune_tile(mines_floors[1], knot_patch, "mines")

    mines_wall_patches = [
        v2[82:210, 62:190],
        v2[82:210, 816:944],
    ]
    for i, wp in enumerate(mines_wall_patches):
        sw = make_seamless_tile(wp, TILE_SIZE, feather_px=6)
        out[f"tile_wall_front_mines_{i}"] = _overlay_wall_edge_rim(sw, is_front=True)
    out["tile_wall_top_mines_0"] = _make_wall_top_cap("mines", mines_floors[0])

    # --- 2. Crypts clean interior flagstones & walls from STYLE02_V1 ---
    crypt_floor_patches = [
        v1[514:584, 560:648],
        v1[504:584, 650:748],
        v1[352:472, 636:728],
        v1[644:734, 540:630],
    ]
    crypt_floors = _normalize_tile_luma([make_seamless_tile(p, TILE_SIZE, feather_px=7) for p in crypt_floor_patches])
    for i, fl in enumerate(crypt_floors):
        out[f"tile_floor_crypts_{i}"] = Image.fromarray(fl, mode="RGB").convert("RGBA")
    out["tile_floor_crypts_rune"] = _make_celtic_rune_tile(crypt_floors[0], v1[314:348, 360:488], "crypts")

    crypt_wall_patches = [
        v1[84:204, 184:300],
        v1[78:198, 996:1104],
    ]
    for i, wp in enumerate(crypt_wall_patches):
        sw = make_seamless_tile(wp, TILE_SIZE, feather_px=6)
        out[f"tile_wall_front_crypts_{i}"] = _overlay_wall_edge_rim(sw, is_front=True, accent_rgb=(110, 175, 196))
    out["tile_wall_top_crypts_0"] = _make_wall_top_cap("crypts", crypt_floors[0])

    # --- 3. Jotunheim, Muspelheim, Abyss & Village derived from real Style 02 stone ---
    biome_accents = {
        "jotunheim": (178, 232, 255),
        "muspelheim": (255, 126, 36),
        "abyss": (196, 138, 255),
        "village": None,
    }
    for biome in ("jotunheim", "muspelheim", "abyss", "village"):
        src_fl_list = crypt_floors if biome in ("jotunheim", "village") else mines_floors
        recolored_floors = _normalize_tile_luma([recolor_tile_for_biome(src_fl_list[i], biome, variant=i) for i in range(4)])
        for i, fl in enumerate(recolored_floors):
            out[f"tile_floor_{biome}_{i}"] = Image.fromarray(fl, mode="RGB").convert("RGBA")
        out[f"tile_floor_{biome}_rune"] = _make_celtic_rune_tile(recolored_floors[0], knot_patch, biome)

        src_w_list = [make_seamless_tile(p, TILE_SIZE, 6) for p in (crypt_wall_patches if biome in ("jotunheim", "village") else mines_wall_patches)]
        for i in range(2):
            rw = recolor_tile_for_biome(src_w_list[i], biome, variant=i)
            out[f"tile_wall_front_{biome}_{i}"] = _overlay_wall_edge_rim(
                rw, is_front=True, accent_rgb=biome_accents[biome]
            )
        out[f"tile_wall_top_{biome}_0"] = _make_wall_top_cap(biome, recolored_floors[0])

    out["tile_cobble_0"] = out["tile_floor_village_0"].copy()
    out["tile_wall_village_front"] = out["tile_wall_front_village_0"].copy()
    out["tile_wall_village_top"] = out["tile_wall_top_village_0"].copy()

    # --- 4. Clean Foreground Style 02 Entities & Props ---
    out["hero_huskarl"] = extract_sprite_clean(
        v2,
        box=(402, 260, 626, 448),
        target_box=59,
        bottom_align=True,
        pad_margin=14,
        seed_fg_boxes=[
            (474, 280, 528, 405),
            (416, 336, 464, 398),
            (572, 276, 616, 332),
        ],
    )

    out["mob_goblin"] = extract_sprite_clean(
        v2,
        box=(768, 338, 948, 528),
        target_box=57,
        bottom_align=True,
        pad_margin=14,
        seed_fg_boxes=[
            (822, 354, 876, 456),
            (780, 418, 804, 450),
            (906, 430, 932, 464),
        ],
    )

    # Also extract the crisp undead Draugr directly from STYLE02_V1!
    out["mob_draugr"] = extract_sprite_clean(
        v1,
        box=(730, 336, 948, 518),
        target_box=58,
        bottom_align=True,
        pad_margin=14,
        seed_fg_boxes=[
            (836, 356, 892, 466),
            (748, 396, 792, 438),
        ],
        bg_type="slate",
    )

    out["tile_cursed_chest"] = extract_sprite_clean(
        v2,
        box=(598, 402, 748, 534),
        target_box=54,
        bottom_align=True,
        pad_margin=12,
        seed_fg_boxes=[(608, 414, 738, 520)],
    )
    out["item_chest"] = extract_sprite_clean(
        v2,
        box=(598, 402, 748, 534),
        target_box=48,
        bottom_align=False,
        pad_margin=12,
        seed_fg_boxes=[(608, 414, 738, 520)],
    )

    out["item_gold"] = extract_sprite_clean(
        v2,
        box=(1004, 528, 1114, 594),
        target_box=48,
        bottom_align=False,
        pad_margin=10,
        gold_only=True,
    )

    door_open_pil = Image.fromarray(v2[50:254, 360:574]).resize((62, 62), Image.Resampling.LANCZOS)
    door_open_pil = ImageEnhance.Sharpness(door_open_pil).enhance(1.18)
    door_open_canvas = Image.new("RGBA", (TILE_SIZE, TILE_SIZE), (0, 0, 0, 0))
    door_open_canvas.paste(door_open_pil, (1, 1))
    out["tile_door_open"] = door_open_canvas

    door_closed = door_open_canvas.copy()
    dc_arr = np.array(door_closed)
    wood_surf = PixelSurface64()
    wood_surf.box(19, 19, 44, 59, 0.6, 0.7, "wood", bevel=1.0, spec=0.25)
    wood_surf.groove_h(21, 58, 20, 44, step=6)
    wood_surf.box(19, 25, 44, 28, 1.2, 0.5, "dark_steel", bevel=0.5, spec=0.75)
    wood_surf.box(19, 46, 44, 49, 1.2, 0.5, "dark_steel", bevel=0.5, spec=0.75)
    wood_surf.ink_line(31, 19, 31, 59, 1)
    wood_surf.dome(28, 39, 2.2, 2.2, 1.6, 0.6, "gold", spec=0.9)
    wood_surf.dome(36, 39, 2.2, 2.2, 1.6, 0.6, "gold", spec=0.9)
    p_arr = np.array(wood_surf.render(outline=False, internal_crease=True, seed=99))
    fill_mask = (p_arr[:, :, 3] > 0) & (dc_arr[:, :, 0] < 72) & (dc_arr[:, :, 1] < 65) & (dc_arr[:, :, 2] < 68)
    dc_arr[fill_mask] = p_arr[fill_mask]
    out["tile_door_closed"] = Image.fromarray(dc_arr, mode="RGBA")

    # Clean sculpted wrought-iron Wall Sconce Torch (no brick background slab!)
    for f in range(2):
        ts = PixelSurface64()
        ts.capsule(32, 34, 32, 56, 2.6, 1.8, 1.2, 1.1, "wood", spec=0.2)
        ts.box(25, 31, 39, 36, 1.6, 1.2, "dark_steel", bevel=1.0, spec=0.75)
        ts.box(29, 43, 35, 47, 1.7, 0.8, "dark_steel", bevel=0.5, spec=0.7)
        lean = -2.2 if f == 0 else 2.2
        ts.poly([(25, 31), (28, 20), (32 + lean, 9), (36, 20), (39, 31)], 2.2, 1.6, "crimson")
        ts.poly([(27, 31), (32 + lean * 0.6, 13), (37, 31)], 2.7, 1.4, "amber")
        ts.poly([(29, 31), (32 + lean * 0.3, 19), (35, 31)], 3.1, 1.2, "gold")
        ts.glow_dot(32 + lean * 0.4, 23, 13.0, (255, 165, 50), 0.95)
        out[f"tile_wall_torch_{f}"] = ts.render(seed=70 + f)

    return out


# ---------------------------------------------------------------------------
# Heightmap + Ink-Lined Heroes, Pets, Monsters & Bosses (64x64 SNES pixel art)
# ---------------------------------------------------------------------------

def _add_humanoid_legs(s: PixelSurface64, leg_ramp: str, boot_ramp: str, stance: int = 0):
    off = 2 if stance == 1 else 0
    s.capsule(25 - off, 43, 24 - off, 54, 4.2, 3.5, 0.6, 1.2, leg_ramp, spec=0.25)
    s.capsule(39 + off, 43, 40 + off, 54, 4.2, 3.5, 0.6, 1.2, leg_ramp, spec=0.25)
    s.dome(24 - off, 56, 5.2, 3.6, 0.9, 1.3, boot_ramp, spec=0.4)
    s.dome(40 + off, 56, 5.2, 3.6, 0.9, 1.3, boot_ramp, spec=0.4)
    s.ink_line(20 - off, 55, 28 - off, 55)
    s.ink_line(36 + off, 55, 44 + off, 55)


def _add_round_shield(s: PixelSurface64, cx: float, cy: float, r: float, rim_ramp: str, face_ramp: str, boss_ramp: str = "steel"):
    s.dome(cx, cy, r, r * 1.08, 2.5, 1.2, rim_ramp, spec=0.7)
    s.dome(cx, cy, r * 0.78, r * 0.84, 2.7, 1.4, face_ramp, spec=0.35)
    s.dome(cx, cy, r * 0.28, r * 0.28, 3.4, 1.1, boss_ramp, spec=0.92)


def _add_glow_eyes(s: PixelSurface64, y: int, lx: int, rx: int, col: tuple[int, int, int]):
    s.ink_line(lx - 2, y - 2, lx + 1, y - 1)
    s.ink_line(rx + 2, y - 2, rx - 1, y - 1)
    s.glow_dot(lx, y, 2.0, col, 1.0)
    s.glow_dot(rx, y, 2.0, col, 1.0)


def build_heroes_and_companions() -> dict[str, Image.Image]:
    out: dict[str, Image.Image] = {}

    # hero_mage
    s = PixelSurface64()
    s.poly([(21, 24), (43, 24), (49, 57), (15, 57)], 1.0, 1.8, "cobalt", spec=0.25, crown_dir=(0, -0.3))
    s.poly([(29, 28), (35, 28), (37, 56), (27, 56)], 2.2, 0.9, "gold", spec=0.85)
    s.ink_line(22, 42, 18, 55)
    s.ink_line(42, 42, 46, 55)
    _add_humanoid_legs(s, "cobalt", "leather")
    s.dome(32, 19, 11.2, 11.2, 2.2, 2.2, "cobalt", spec=0.3)
    s.dome(32, 21, 7.2, 7.2, 2.5, 2.2, "skin", spec=0.25)
    s.poly([(26, 23), (38, 23), (36, 36), (32, 40), (28, 36)], 3.2, 1.3, "fur_white", spec=0.25)
    s.ink_line(30, 26, 30, 36)
    s.ink_line(34, 26, 34, 36)
    s.poly([(23, 14), (32, 5), (41, 14)], 2.8, 1.8, "cobalt", spec=0.35)
    s.capsule(22, 30, 17, 39, 3.6, 3.0, 2.0, 1.2, "cobalt")
    s.capsule(42, 30, 48, 37, 3.6, 3.0, 2.0, 1.2, "cobalt")
    s.capsule(50, 14, 49, 56, 2.2, 2.0, 2.6, 1.0, "wood", spec=0.25)
    s.dome(50, 13, 5.2, 5.2, 3.4, 2.0, "frost", spec=0.95)
    s.glow_dot(50, 13, 7.5, (110, 235, 255), 0.95)
    s.living_eyes(19, 29, 35, (65, 165, 235))
    out["hero_mage"] = s.render(seed=101)

    # hero_skald
    s = PixelSurface64()
    s.poly([(19, 25), (45, 25), (48, 52), (16, 52)], 0.9, 1.4, "emerald", spec=0.2)
    _add_humanoid_legs(s, "leather", "leather", stance=1)
    s.box(22, 25, 42, 43, 1.4, 1.7, "leather", bevel=2.0, spec=0.3)
    s.box(22, 36, 42, 40, 2.4, 0.7, "gold", bevel=0.8, spec=0.85)
    s.ink_box(30, 36, 34, 40)
    s.dome(32, 18, 8.8, 8.8, 2.0, 2.3, "skin", spec=0.25)
    s.poly([(26, 22), (38, 22), (35, 30), (29, 30)], 2.8, 1.0, "ginger", spec=0.25)
    s.dome(32, 13, 10.0, 6.2, 2.5, 1.9, "emerald", spec=0.3)
    s.capsule(37, 10, 46, 5, 2.2, 1.0, 2.6, 1.0, "crimson", spec=0.3)
    _add_round_shield(s, 16, 36, 8.2, "gold", "emerald", "bronze")
    s.capsule(42, 30, 47, 36, 3.4, 2.8, 2.2, 1.2, "emerald")
    s.poly([(46, 35), (56, 17), (58, 20), (49, 37)], 2.8, 1.3, "steel", spec=0.95)
    s.living_eyes(18, 29, 35, (40, 120, 75))
    out["hero_skald"] = s.render(seed=102)

    # hero_valkyrie
    s = PixelSurface64()
    s.poly([(19, 25), (45, 25), (49, 54), (15, 54)], 0.8, 1.5, "crimson", spec=0.2)
    _add_humanoid_legs(s, "steel", "gold")
    s.box(22, 25, 42, 43, 1.5, 1.8, "steel", bevel=2.5, spec=0.85)
    s.ink_line(26, 29, 38, 29)
    s.box(23, 36, 41, 40, 2.5, 0.8, "gold", bevel=0.8, spec=0.9)
    s.dome(32, 18, 8.5, 8.5, 2.1, 2.2, "skin", spec=0.25)
    s.poly([(25, 20), (27, 32), (22, 30)], 2.6, 0.8, "gold", spec=0.4)
    s.poly([(39, 20), (37, 32), (42, 30)], 2.6, 0.8, "gold", spec=0.4)
    s.dome(32, 14, 9.5, 7.2, 2.6, 2.1, "steel", spec=0.9)
    s.ink_line(32, 12, 32, 19)  # nasal guard
    s.poly([(22, 14), (11, 5), (15, 17)], 2.7, 1.2, "fur_white", spec=0.45)
    s.poly([(42, 14), (53, 5), (49, 17)], 2.7, 1.2, "fur_white", spec=0.45)
    s.poly([(10, 27), (24, 27), (23, 43), (17, 51), (11, 43)], 2.6, 1.5, "gold", spec=0.85)
    s.poly([(12, 29), (22, 29), (21, 41), (17, 48), (13, 41)], 3.0, 1.1, "cobalt", spec=0.45)
    s.capsule(48, 56, 52, 18, 2.0, 2.0, 2.5, 1.0, "wood", spec=0.25)
    s.poly([(48, 19), (52, 5), (56, 19)], 2.8, 1.5, "gold", spec=0.95)
    s.glow_dot(52, 11, 5.0, (255, 235, 130), 0.7)
    s.living_eyes(18, 29, 35, (45, 110, 200))
    out["hero_valkyrie"] = s.render(seed=103)

    # pet_raven
    s = PixelSurface64()
    s.capsule(30, 48, 28, 57, 1.8, 1.5, 1.0, 0.7, "amber")
    s.capsule(36, 48, 38, 57, 1.8, 1.5, 1.0, 0.7, "amber")
    s.poly([(14, 38), (27, 36), (25, 50), (10, 48)], 1.0, 1.0, "black_feather", spec=0.5)
    s.dome(32, 37, 12.0, 11.0, 1.4, 2.2, "black_feather", spec=0.55)
    s.poly([(18, 22), (32, 31), (13, 38)], 2.2, 1.5, "black_feather", spec=0.6)
    s.poly([(36, 26), (52, 21), (45, 39)], 2.1, 1.4, "black_feather", spec=0.6)
    s.ink_line(19, 27, 29, 32)
    s.ink_line(39, 30, 48, 27)
    s.dome(34, 23, 8.2, 7.8, 2.2, 2.0, "black_feather", spec=0.6)
    s.poly([(40, 21), (51, 24), (41, 27)], 2.3, 1.1, "dark_steel", spec=0.8)
    s.glow_dot(37, 21, 2.2, (100, 240, 255), 1.0)
    s.glow_line(19, 30, 25, 34, 2.2, (70, 220, 255), 0.8)
    out["pet_raven"] = s.render(seed=104)

    # pet_wolf
    s = PixelSurface64()
    s.poly([(15, 35), (7, 29), (12, 41), (20, 39)], 1.0, 1.2, "fur_grey", spec=0.35)
    s.capsule(21, 41, 19, 56, 3.0, 2.4, 0.9, 1.0, "fur_grey")
    s.capsule(28, 42, 27, 57, 3.0, 2.4, 0.9, 1.0, "fur_grey")
    s.capsule(37, 42, 36, 57, 3.0, 2.4, 0.9, 1.0, "fur_grey")
    s.capsule(44, 41, 46, 56, 3.0, 2.4, 0.9, 1.0, "fur_grey")
    s.capsule(20, 36, 40, 35, 9.0, 9.8, 1.4, 2.1, "fur_grey", spec=0.35)
    s.dome(42, 29, 9.5, 8.5, 2.0, 2.0, "fur_white", spec=0.4)
    s.dome(45, 24, 8.2, 7.5, 2.4, 2.1, "fur_grey", spec=0.4)
    s.poly([(49, 23), (58, 26), (48, 29)], 2.3, 1.1, "fur_grey", spec=0.35)
    s.poly([(39, 19), (42, 10), (46, 19)], 2.3, 1.0, "fur_grey")
    s.poly([(46, 19), (50, 10), (52, 20)], 2.3, 1.0, "fur_grey")
    s.glow_dot(49, 22, 2.2, (110, 240, 255), 1.0)
    s.glow_line(26, 35, 34, 34, 2.5, (90, 220, 255), 0.7)
    out["pet_wolf"] = s.render(seed=105)

    return out


def build_monsters_and_bosses() -> dict[str, Image.Image]:
    out: dict[str, Image.Image] = {}

    # mob_goblin_mage
    s = PixelSurface64()
    _add_humanoid_legs(s, "goblin", "leather")
    s.poly([(20, 25), (44, 25), (47, 50), (17, 50)], 1.3, 1.6, "violet", spec=0.3)
    s.ink_line(24, 35, 40, 35)
    s.dome(32, 21, 9.5, 8.5, 2.0, 2.0, "goblin", spec=0.3)
    s.poly([(22, 18), (11, 14), (21, 23)], 1.9, 0.9, "goblin")
    s.poly([(42, 18), (53, 14), (43, 23)], 1.9, 0.9, "goblin")
    s.poly([(21, 17), (32, 6), (43, 17)], 2.5, 1.8, "violet", spec=0.35)
    s.capsule(48, 16, 48, 56, 2.0, 2.0, 2.4, 1.0, "wood")
    s.dome(48, 15, 5.2, 5.2, 3.0, 1.8, "violet", spec=0.8)
    s.glow_dot(48, 15, 7.5, (210, 110, 255), 0.95)
    _add_glow_eyes(s, 20, 29, 35, (250, 190, 255))
    out["mob_goblin_mage"] = s.render(seed=201)

    # mob_kobold
    s = PixelSurface64()
    _add_humanoid_legs(s, "ginger", "leather", stance=1)
    s.dome(31, 35, 11.0, 10.5, 1.4, 1.9, "leather", spec=0.25)
    s.ink_line(24, 38, 38, 38)
    s.dome(32, 21, 9.5, 8.5, 2.0, 2.1, "ginger", spec=0.35)
    s.poly([(24, 21), (14, 12), (24, 26)], 1.8, 0.8, "ginger")
    s.poly([(40, 21), (50, 12), (40, 26)], 1.8, 0.8, "ginger")
    s.poly([(28, 14), (25, 7), (31, 13)], 2.2, 1.0, "bone")
    s.poly([(36, 14), (39, 7), (33, 13)], 2.2, 1.0, "bone")
    s.capsule(42, 31, 49, 37, 3.2, 2.6, 2.0, 1.1, "ginger")
    s.capsule(46, 52, 52, 19, 1.9, 1.9, 2.3, 1.0, "wood")
    s.poly([(42, 19), (52, 14), (59, 25), (50, 22)], 2.6, 1.2, "steel", spec=0.9)
    _add_glow_eyes(s, 21, 29, 35, (255, 220, 80))
    out["mob_kobold"] = s.render(seed=202)

    # mob_rat
    s = PixelSurface64()
    s.capsule(17, 45, 7, 35, 2.2, 1.2, 0.8, 0.8, "meat")
    s.dome(30, 40, 16.0, 12.0, 1.2, 2.3, "fur_brown", spec=0.25)
    s.dome(45, 36, 9.5, 8.0, 1.6, 2.0, "fur_brown", spec=0.3)
    s.poly([(49, 34), (59, 38), (48, 41)], 1.8, 1.2, "fur_brown")
    s.dome(41, 28, 4.2, 4.5, 2.0, 1.1, "meat", spec=0.25)
    s.dome(46, 28, 4.2, 4.5, 2.0, 1.1, "meat", spec=0.25)
    s.capsule(22, 48, 22, 57, 2.8, 2.2, 1.0, 1.0, "fur_brown")
    s.capsule(37, 48, 39, 57, 2.8, 2.2, 1.0, 1.0, "fur_brown")
    s.glow_dot(50, 35, 2.2, (255, 65, 65), 1.0)
    out["mob_rat"] = s.render(seed=203)

    # mob_spider
    s = PixelSurface64()
    for sx_dir in (-1, 1):
        for i, y_off in enumerate((-8, -2, 4, 10)):
            kx = 32 + sx_dir * (16 + (i % 2) * 3)
            fx = 32 + sx_dir * (24 - abs(i - 1.5) * 2)
            s.capsule(32 + sx_dir * 6, 35 + y_off * 0.4, kx, 26 + y_off, 2.2, 1.8, 1.2, 1.0, "obsidian", spec=0.6)
            s.capsule(kx, 26 + y_off, fx, 46 + y_off * 0.8, 1.8, 1.3, 1.2, 1.0, "dark_steel", spec=0.6)
    s.dome(32, 27, 13.0, 11.5, 1.8, 2.5, "obsidian", spec=0.7)
    s.ink_line(26, 22, 32, 32)
    s.ink_line(38, 22, 32, 32)
    s.dome(32, 42, 8.5, 7.5, 2.2, 2.0, "violet", spec=0.75)
    s.glow_dot(28, 46, 2.0, (240, 80, 180), 1.0)
    s.glow_dot(36, 46, 2.0, (240, 80, 180), 1.0)
    s.glow_dot(30, 44, 1.8, (255, 70, 90), 0.9)
    s.glow_dot(34, 44, 1.8, (255, 70, 90), 0.9)
    out["mob_spider"] = s.render(seed=204)

    # mob_wolf
    s = PixelSurface64()
    s.poly([(14, 34), (6, 30), (11, 41), (19, 39)], 1.0, 1.1, "fur_grey")
    for lx, rx in [(20, 18), (27, 26), (38, 37), (45, 47)]:
        s.capsule(lx, 41, rx, 56, 2.8, 2.2, 0.9, 1.0, "fur_grey")
    s.capsule(20, 36, 41, 35, 9.0, 9.5, 1.4, 2.0, "fur_grey")
    s.dome(44, 26, 8.8, 8.0, 2.2, 2.0, "fur_grey")
    s.poly([(48, 24), (58, 27), (47, 30)], 2.2, 1.2, "fur_grey")
    s.poly([(39, 19), (42, 10), (46, 19)], 2.2, 0.9, "fur_grey")
    s.glow_dot(49, 23, 2.2, (255, 180, 60), 0.95)
    out["mob_wolf"] = s.render(seed=205)

    # mob_skeleton (with ribcage ink lines + jaw)
    s = PixelSurface64()
    _add_humanoid_legs(s, "bone", "dark_steel")
    s.box(23, 27, 41, 42, 1.4, 1.5, "bone", bevel=2.0, spec=0.35)
    s.groove_h(29, 41, 24, 40, step=3)
    s.ink_line(32, 27, 32, 42, 1)
    s.dome(32, 18, 8.5, 8.5, 2.0, 2.2, "bone", spec=0.4)
    s.ink_box(29, 22, 35, 24)
    s.dome(32, 13, 9.5, 6.0, 2.4, 1.8, "dark_steel", spec=0.7)
    s.poly([(22, 14), (16, 7), (24, 11)], 2.3, 1.0, "bone")
    s.poly([(42, 14), (48, 7), (40, 11)], 2.3, 1.0, "bone")
    _add_round_shield(s, 17, 36, 7.8, "dark_steel", "wood")
    s.capsule(42, 31, 47, 37, 2.8, 2.4, 1.8, 1.0, "bone")
    s.poly([(46, 36), (55, 14), (58, 17), (49, 38)], 2.5, 1.3, "steel", spec=0.85)
    _add_glow_eyes(s, 19, 29, 35, (255, 100, 70))
    out["mob_skeleton"] = s.render(seed=206)

    # mob_ghoul
    s = PixelSurface64()
    _add_humanoid_legs(s, "ghoul", "ghoul", stance=1)
    s.capsule(29, 38, 34, 24, 10.0, 9.0, 1.4, 1.9, "ghoul", spec=0.25)
    s.groove_h(28, 36, 26, 38, step=3)
    s.poly([(22, 37), (42, 37), (44, 48), (20, 48)], 2.0, 1.1, "leather")
    s.dome(35, 18, 8.5, 8.5, 2.1, 2.1, "ghoul", spec=0.3)
    s.ink_box(32, 22, 38, 24)
    s.capsule(22, 29, 13, 38, 3.2, 2.5, 2.0, 1.1, "ghoul")
    s.capsule(42, 29, 53, 37, 3.2, 2.5, 2.0, 1.1, "ghoul")
    s.glow_dot(11, 40, 2.2, (220, 45, 55), 0.85)
    s.glow_dot(55, 39, 2.2, (220, 45, 55), 0.85)
    _add_glow_eyes(s, 18, 33, 39, (220, 255, 130))
    out["mob_ghoul"] = s.render(seed=207)

    # mob_wight
    s = PixelSurface64()
    s.poly([(21, 23), (43, 23), (51, 57), (38, 53), (32, 58), (24, 53), (13, 57)], 1.2, 2.1, "slate", spec=0.35)
    s.ink_line(24, 32, 19, 53)
    s.ink_line(39, 32, 44, 53)
    s.dome(32, 17, 10.5, 10.5, 2.2, 2.2, "frost", spec=0.5)
    s.dome(32, 19, 6.8, 7.2, 2.6, 1.5, "obsidian", spec=0.1)
    s.capsule(43, 29, 50, 35, 3.4, 2.6, 2.0, 1.1, "slate")
    s.poly([(48, 34), (58, 12), (60, 15), (51, 36)], 2.6, 1.5, "frost", spec=0.95)
    s.glow_dot(55, 20, 6.0, (120, 240, 255), 0.85)
    _add_glow_eyes(s, 19, 29, 35, (140, 250, 255))
    out["mob_wight"] = s.render(seed=209)

    # mob_troll
    s = PixelSurface64()
    s.capsule(24, 44, 22, 56, 5.5, 4.5, 0.9, 1.3, "moss")
    s.capsule(40, 44, 42, 56, 5.5, 4.5, 0.9, 1.3, "moss")
    s.dome(32, 34, 15.5, 14.0, 1.2, 2.6, "moss", spec=0.3)
    s.poly([(21, 41), (43, 41), (45, 50), (19, 50)], 2.0, 1.1, "leather")
    s.dome(32, 18, 10.2, 9.5, 2.2, 2.3, "moss", spec=0.3)
    s.ink_line(27, 23, 37, 23)
    s.poly([(27, 23), (26, 17), (29, 22)], 3.0, 0.8, "bone")
    s.poly([(37, 23), (38, 17), (35, 22)], 3.0, 0.8, "bone")
    s.capsule(18, 31, 13, 44, 4.8, 3.8, 1.8, 1.3, "moss")
    s.capsule(46, 31, 52, 41, 4.8, 3.8, 1.8, 1.3, "moss")
    s.capsule(51, 44, 57, 15, 2.5, 5.2, 2.4, 1.5, "wood", spec=0.3)
    _add_glow_eyes(s, 17, 28, 36, (255, 210, 80))
    out["mob_troll"] = s.render(seed=210)

    # mob_jotun
    s = PixelSurface64()
    s.capsule(24, 43, 22, 57, 5.5, 4.8, 1.0, 1.3, "frost")
    s.capsule(40, 43, 42, 57, 5.5, 4.8, 1.0, 1.3, "frost")
    s.box(17, 23, 47, 45, 1.4, 2.4, "cobalt", bevel=3.0, spec=0.6)
    s.ink_line(21, 37, 43, 37)
    s.poly([(11, 28), (19, 16), (25, 28)], 2.2, 1.6, "frost", spec=0.9)
    s.poly([(39, 28), (45, 16), (53, 28)], 2.2, 1.6, "frost", spec=0.9)
    s.dome(32, 16, 9.8, 9.0, 2.2, 2.3, "frost", spec=0.55)
    s.poly([(25, 19), (39, 19), (36, 30), (28, 30)], 2.9, 1.1, "fur_white")
    s.capsule(51, 52, 53, 12, 2.1, 2.1, 2.4, 1.0, "steel")
    s.poly([(52, 12), (61, 10), (61, 27), (51, 22)], 2.8, 1.5, "frost", spec=0.95)
    _add_glow_eyes(s, 15, 29, 35, (180, 250, 255))
    out["mob_jotun"] = s.render(seed=211)

    # mob_hound
    s = PixelSurface64()
    s.poly([(14, 34), (6, 26), (12, 40), (19, 38)], 1.0, 1.1, "amber")
    for lx, rx in [(20, 18), (27, 26), (38, 37), (45, 47)]:
        s.capsule(lx, 41, rx, 56, 2.8, 2.2, 0.9, 1.0, "obsidian")
    s.capsule(20, 36, 41, 35, 9.0, 9.5, 1.4, 2.0, "obsidian", spec=0.5)
    s.dome(42, 28, 10.5, 9.5, 2.0, 2.1, "crimson", spec=0.6)
    s.dome(45, 25, 8.0, 7.5, 2.5, 2.0, "obsidian", spec=0.55)
    s.poly([(49, 24), (58, 27), (47, 30)], 2.4, 1.2, "obsidian")
    s.glow_dot(41, 25, 8.0, (255, 130, 35), 0.75)
    s.glow_dot(50, 23, 2.4, (255, 230, 90), 1.0)
    out["mob_hound"] = s.render(seed=212)

    # mob_fire_giant
    s = PixelSurface64()
    s.capsule(24, 43, 22, 57, 5.5, 4.8, 1.0, 1.3, "obsidian")
    s.capsule(40, 43, 42, 57, 5.5, 4.8, 1.0, 1.3, "obsidian")
    s.box(17, 23, 47, 45, 1.4, 2.4, "obsidian", bevel=3.0, spec=0.65)
    s.box(22, 26, 42, 41, 2.0, 1.0, "crimson", bevel=1.5, spec=0.5)
    s.ink_line(19, 38, 45, 38)
    s.dome(32, 16, 9.5, 9.0, 2.2, 2.3, "crimson", spec=0.45)
    s.poly([(24, 14), (19, 5), (27, 11)], 2.4, 1.1, "amber")
    s.poly([(40, 14), (45, 5), (37, 11)], 2.4, 1.1, "amber")
    s.poly([(48, 38), (58, 9), (62, 13), (52, 41)], 2.6, 1.5, "amber", spec=0.95)
    s.glow_line(50, 36, 59, 13, 4.0, (255, 140, 30), 0.9)
    _add_glow_eyes(s, 16, 29, 35, (255, 235, 110))
    out["mob_fire_giant"] = s.render(seed=213)

    # mob_drake (explicit wing struts, belly plates, horns & tail!)
    s = PixelSurface64()
    s.poly([(9, 44), (24, 34), (27, 46), (14, 53)], 1.0, 1.2, "crimson")
    s.poly([(24, 27), (5, 13), (11, 34), (26, 36)], 1.7, 1.4, "crimson", spec=0.5)
    s.poly([(38, 27), (58, 11), (53, 33), (37, 36)], 1.7, 1.4, "crimson", spec=0.5)
    s.ink_line(24, 27, 7, 16)
    s.ink_line(24, 30, 12, 28)
    s.ink_line(39, 27, 56, 15)
    s.ink_line(39, 30, 51, 27)
    s.dome(32, 37, 11.5, 12.0, 1.8, 2.3, "crimson", spec=0.45)
    s.dome(32, 39, 7.2, 9.0, 2.3, 1.6, "amber", spec=0.4)
    s.groove_h(32, 47, 26, 38, step=3)
    s.dome(34, 21, 8.8, 8.0, 2.4, 2.1, "crimson", spec=0.45)
    s.poly([(39, 20), (52, 24), (39, 28)], 2.4, 1.2, "crimson")
    s.poly([(28, 16), (22, 7), (31, 14)], 2.5, 1.0, "gold")
    s.poly([(37, 16), (43, 7), (39, 14)], 2.5, 1.0, "gold")
    s.glow_dot(41, 20, 2.2, (255, 220, 80), 1.0)
    out["mob_drake"] = s.render(seed=214)

    # mob_fallen
    s = PixelSurface64()
    s.poly([(22, 26), (5, 12), (10, 34), (23, 37)], 1.2, 1.4, "black_feather", spec=0.55)
    s.poly([(42, 26), (59, 12), (54, 34), (41, 37)], 1.2, 1.4, "black_feather", spec=0.55)
    s.ink_line(21, 27, 8, 17)
    s.ink_line(43, 27, 56, 17)
    _add_humanoid_legs(s, "obsidian", "obsidian")
    s.box(22, 25, 42, 44, 1.6, 1.9, "obsidian", bevel=2.4, spec=0.8)
    s.dome(32, 17, 8.5, 8.5, 2.2, 2.2, "violet", spec=0.6)
    s.capsule(48, 56, 51, 15, 2.0, 2.0, 2.3, 1.0, "dark_steel")
    s.poly([(47, 18), (52, 5), (58, 19), (51, 24)], 2.7, 1.5, "violet", spec=0.9)
    s.glow_dot(52, 14, 5.5, (205, 110, 255), 0.9)
    _add_glow_eyes(s, 18, 29, 35, (235, 120, 255))
    out["mob_fallen"] = s.render(seed=215)

    # mob_wyrm
    s = PixelSurface64()
    s.capsule(18, 50, 44, 50, 5.5, 4.5, 1.0, 1.4, "violet", spec=0.55)
    s.capsule(44, 49, 19, 37, 5.0, 5.5, 1.3, 1.6, "violet", spec=0.55)
    s.capsule(19, 36, 40, 25, 5.5, 6.0, 1.6, 1.8, "violet", spec=0.55)
    s.dome(39, 19, 9.5, 8.0, 2.2, 2.2, "obsidian", spec=0.65)
    s.poly([(45, 17), (56, 21), (44, 25)], 2.3, 1.2, "violet")
    s.poly([(33, 14), (27, 5), (36, 11)], 2.4, 1.1, "gold")
    s.glow_line(24, 34, 36, 28, 3.0, (255, 215, 95), 0.75)
    s.glow_dot(46, 18, 2.4, (255, 225, 90), 1.0)
    out["mob_wyrm"] = s.render(seed=216)

    # mob_loot_dwarf
    s = PixelSurface64()
    _add_humanoid_legs(s, "leather", "leather")
    s.dome(27, 36, 11.5, 11.5, 1.5, 2.0, "crimson", spec=0.3)
    s.dome(45, 36, 11.0, 13.0, 2.0, 2.3, "gold", spec=0.65)
    s.ink_line(40, 28, 50, 28)
    s.dome(28, 20, 9.0, 8.5, 2.2, 2.1, "skin", spec=0.3)
    s.poly([(20, 22), (36, 22), (34, 36), (28, 39), (22, 36)], 2.9, 1.4, "gold", spec=0.35)
    s.box(21, 10, 35, 16, 2.7, 1.0, "gold", bevel=0.8, spec=0.95)
    s.living_eyes(19, 25, 31, (32, 22, 36))
    s.glow_dot(45, 34, 7.0, (255, 215, 70), 0.7)
    out["mob_loot_dwarf"] = s.render(seed=217)

    # --- 5 Imposing Mythic Bosses (sculpted armor + ink details!) ---
    # boss_grishnak
    s = PixelSurface64()
    _add_humanoid_legs(s, "goblin", "dark_steel", stance=1)
    s.box(16, 23, 48, 46, 1.5, 2.5, "dark_steel", bevel=3.0, spec=0.75)
    s.box(18, 37, 46, 42, 2.3, 0.9, "gold", bevel=0.8, spec=0.9)
    s.dome(15, 26, 7.5, 6.0, 2.2, 1.6, "dark_steel", spec=0.85)
    s.dome(49, 26, 7.5, 6.0, 2.2, 1.6, "dark_steel", spec=0.85)
    s.dome(32, 17, 10.2, 9.2, 2.3, 2.3, "goblin", spec=0.35)
    s.ink_box(27, 21, 37, 23)
    s.poly([(20, 16), (10, 11), (21, 21)], 2.0, 1.0, "goblin")
    s.poly([(44, 16), (54, 11), (43, 21)], 2.0, 1.0, "goblin")
    s.poly([(22, 11), (24, 4), (28, 9), (32, 3), (36, 9), (40, 4), (42, 11)], 2.8, 1.3, "gold", spec=0.95)
    s.poly([(48, 38), (58, 11), (62, 26), (52, 40)], 2.7, 1.6, "steel", spec=0.9)
    _add_glow_eyes(s, 17, 28, 36, (255, 95, 65))
    out["boss_grishnak"] = s.render(seed=301)

    # boss_halvdan
    s = PixelSurface64()
    s.poly([(13, 23), (51, 23), (54, 59), (10, 59)], 0.9, 1.8, "cobalt", spec=0.25)
    s.box(18, 24, 46, 47, 1.6, 2.2, "gold", bevel=2.5, spec=0.8)
    s.box(22, 26, 42, 43, 2.1, 1.6, "dark_steel", bevel=2.0, spec=0.7)
    s.ink_line(24, 34, 40, 34)
    s.dome(32, 16, 9.5, 9.0, 2.3, 2.2, "ghoul", spec=0.35)
    s.poly([(22, 11), (24, 4), (29, 9), (32, 3), (35, 9), (40, 4), (42, 11)], 2.8, 1.3, "frost", spec=0.95)
    s.poly([(50, 42), (57, 7), (61, 10), (54, 44)], 2.8, 1.6, "frost", spec=0.95)
    s.glow_line(52, 40, 59, 10, 4.5, (110, 245, 255), 0.95)
    _add_glow_eyes(s, 16, 29, 35, (120, 250, 255))
    out["boss_halvdan"] = s.render(seed=302)

    # boss_hrungnir
    s = PixelSurface64()
    _add_humanoid_legs(s, "frost", "slate", stance=1)
    s.box(15, 21, 49, 46, 1.5, 2.7, "frost", bevel=3.5, spec=0.8)
    s.ink_line(22, 38, 42, 38)
    s.dome(32, 31, 6.0, 6.0, 2.8, 1.5, "cobalt", spec=0.95)
    s.glow_dot(32, 31, 7.0, (120, 240, 255), 0.95)
    s.dome(32, 15, 10.5, 9.5, 2.3, 2.4, "frost", spec=0.65)
    s.poly([(22, 12), (24, 3), (32, 9), (40, 3), (42, 12)], 2.7, 1.5, "snow", spec=0.95)
    s.capsule(50, 54, 53, 18, 2.2, 2.2, 2.5, 1.0, "steel")
    s.box(44, 7, 62, 19, 2.8, 1.8, "sandstone", bevel=2.0, spec=0.5)
    _add_glow_eyes(s, 15, 28, 36, (210, 255, 255))
    out["boss_hrungnir"] = s.render(seed=303)

    # boss_surtur (molten armor plates + horns + flaming greatsword)
    s = PixelSurface64()
    s.poly([(14, 22), (5, 7), (18, 15)], 1.6, 1.5, "amber", spec=0.6)
    s.poly([(50, 22), (59, 7), (46, 15)], 1.6, 1.5, "amber", spec=0.6)
    _add_humanoid_legs(s, "obsidian", "dark_steel", stance=1)
    s.box(15, 22, 49, 45, 1.5, 2.6, "crimson", bevel=3.2, spec=0.7)
    s.groove_h(26, 42, 20, 44, step=4)
    s.dome(15, 25, 7.0, 5.8, 2.3, 1.6, "obsidian", spec=0.8)
    s.dome(49, 25, 7.0, 5.8, 2.3, 1.6, "obsidian", spec=0.8)
    s.dome(32, 16, 10.0, 9.5, 2.4, 2.4, "crimson", spec=0.55)
    s.poly([(23, 13), (14, 2), (26, 9)], 2.6, 1.4, "gold", spec=0.9)
    s.poly([(41, 13), (50, 2), (38, 9)], 2.6, 1.4, "gold", spec=0.9)
    s.poly([(49, 44), (58, 6), (62, 10), (53, 46)], 2.8, 1.7, "amber", spec=0.95)
    s.glow_line(50, 42, 60, 8, 5.5, (255, 155, 35), 1.0)
    s.glow_dot(32, 32, 12.0, (255, 110, 25), 0.45)
    _add_glow_eyes(s, 16, 28, 36, (255, 245, 120))
    out["boss_surtur"] = s.render(seed=304)

    # boss_abyssal
    s = PixelSurface64()
    s.poly([(22, 26), (4, 8), (9, 36), (23, 39)], 1.2, 1.6, "violet", spec=0.6)
    s.poly([(42, 26), (60, 8), (55, 36), (41, 39)], 1.2, 1.6, "violet", spec=0.6)
    s.ink_line(21, 28, 7, 14)
    s.ink_line(43, 28, 57, 14)
    s.poly([(17, 23), (47, 23), (51, 59), (13, 59)], 1.3, 2.2, "obsidian", spec=0.5)
    s.box(22, 24, 42, 45, 2.2, 1.6, "gold", bevel=2.0, spec=0.9)
    s.dome(32, 16, 9.5, 9.2, 2.4, 2.2, "violet", spec=0.65)
    s.poly([(22, 11), (26, 3), (32, 8), (38, 3), (42, 11)], 2.8, 1.4, "gold", spec=0.95)
    s.glow_dot(32, 7, 13.0, (255, 210, 90), 0.7)
    s.glow_dot(32, 33, 8.0, (205, 115, 255), 0.9)
    _add_glow_eyes(s, 16, 29, 35, (255, 235, 140))
    out["boss_abyssal"] = s.render(seed=305)

    return out


# ---------------------------------------------------------------------------
# Village Cottages, Nature, Water/Lava/Ice, Stairs, Waygate, Shrine, Trap
# ---------------------------------------------------------------------------

def _make_village_cottage(roof_ramp: str, wall_ramp: str, sign_rgb: tuple[int, int, int], chimney: bool = False) -> Image.Image:
    s = PixelSurface64()
    s.box(8, 33, 56, 59, 0.8, 1.4, wall_ramp, bevel=1.5, spec=0.25)
    s.box(8, 52, 56, 59, 1.2, 1.0, "slate", bevel=1.0, spec=0.35)
    for bx in (8, 31, 54):
        s.box(bx, 33, bx + 2, 58, 1.6, 0.6, "wood", bevel=0.5, spec=0.2)
    s.poly([(3, 35), (32, 9), (61, 35), (56, 39), (8, 39)], 1.8, 2.6, roof_ramp, spec=0.4, crown_dir=(0, -0.4))
    # Shingle tile rows across pitched roof
    s.groove_h(15, 35, 9, 55, step=5, z_dip=-0.3)
    s.poly([(5, 34), (32, 9), (59, 34), (55, 35), (32, 14), (9, 35)], 2.8, 1.2, "snow", spec=0.35)
    s.box(26, 41, 37, 58, 1.5, 0.9, "wood", bevel=1.0, spec=0.2)
    s.ink_line(31, 41, 31, 58)
    s.box(13, 41, 22, 49, 1.8, 0.7, "amber", bevel=0.8, spec=0.5)
    s.box(42, 41, 51, 49, 1.8, 0.7, "amber", bevel=0.8, spec=0.5)
    # Window muntin crossbars
    s.ink_box(13, 41, 22, 49)
    s.ink_line(17, 41, 17, 49)
    s.ink_line(13, 45, 22, 45)
    s.ink_box(42, 41, 51, 49)
    s.ink_line(46, 41, 46, 49)
    s.ink_line(42, 45, 51, 45)
    if chimney:
        s.box(44, 10, 52, 24, 1.7, 1.3, "slate", bevel=1.0, spec=0.3)
        s.glow_dot(48, 8, 5.0, (220, 225, 240), 0.45)
    s.glow_dot(17, 45, 7.0, (255, 190, 75), 0.8)
    s.glow_dot(46, 45, 7.0, (255, 190, 75), 0.8)
    s.glow_dot(32, 23, 5.5, sign_rgb, 0.95)
    return s.render(seed=401)


def build_village_and_props() -> dict[str, Image.Image]:
    out: dict[str, Image.Image] = {}

    out["tile_shop_smithy"] = _make_village_cottage("crimson", "wood", (255, 145, 50), chimney=True)
    out["tile_shop_alchemist"] = _make_village_cottage("emerald", "paper", (90, 245, 165))
    out["tile_shop_general"] = _make_village_cottage("amber", "wood", (255, 215, 90))
    out["tile_shop_sage"] = _make_village_cottage("cobalt", "slate", (105, 230, 255))
    out["tile_shop_temple"] = _make_village_cottage("gold", "snow", (255, 245, 150))
    out["tile_shop_bank"] = _make_village_cottage("dark_steel", "slate", (250, 210, 75), chimney=True)
    out["tile_shop_tavern"] = _make_village_cottage("crimson", "wood", (255, 175, 65), chimney=True)

    rng = np.random.default_rng(55)
    for v in range(2):
        arr = np.zeros((TILE_SIZE, TILE_SIZE, 3), dtype=np.float32)
        arr[:, :] = np.array([204, 223, 242], dtype=np.float32)
        yy, xx = np.mgrid[0:TILE_SIZE, 0:TILE_SIZE]
        drift = np.sin((xx + v * 17) * 0.2) * np.cos((yy + v * 11) * 0.15)
        arr += drift[:, :, None] * 14.0
        for _ in range(12):
            rx, ry = int(rng.integers(4, 60)), int(rng.integers(4, 60))
            arr[ry : ry + 2, rx : rx + 3] = np.array([154, 180, 214], dtype=np.float32)
        out[f"tile_snow_{v}"] = Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8)).convert("RGBA")

    wood = np.zeros((TILE_SIZE, TILE_SIZE, 3), dtype=np.float32)
    wood[:, :] = np.array([124, 78, 48], dtype=np.float32)
    for y in range(0, TILE_SIZE, 16):
        wood[y : y + 2, :] = np.array([58, 34, 22])
        wood[y + 2 : y + 4, :] = np.array([154, 102, 64])
        off = (y // 16) * 20
        for x in range(off % 32, TILE_SIZE, 32):
            wood[y : min(TILE_SIZE, y + 16), x : x + 2] = np.array([58, 34, 22])
            wood[y + 4 : y + 6, (x + 4) % TILE_SIZE] = np.array([42, 34, 40])
    out["tile_wood"] = Image.fromarray(np.clip(wood, 0, 255).astype(np.uint8)).convert("RGBA")

    bridge = wood.copy()
    bridge[:, :4] = np.array([78, 48, 30])
    bridge[:, -4:] = np.array([78, 48, 30])
    out["tile_bridge"] = Image.fromarray(np.clip(bridge, 0, 255).astype(np.uint8)).convert("RGBA")

    # Dappled 16-bit SNES Water & Crusty Basalt Lava (not diagonal stripes!)
    yy, xx = np.mgrid[0:TILE_SIZE, 0:TILE_SIZE]
    for f in range(2):
        # Water: layered horizontal shimmer ripples
        w = np.zeros((TILE_SIZE, TILE_SIZE, 3), dtype=np.float32)
        w[:, :] = np.array([34, 96, 166], dtype=np.float32)
        rip = (np.sin(yy * 0.4 + f * 3.14) * np.cos(xx * 0.28 + f * 1.4)) > 0.38
        crest = (np.sin(yy * 0.55 + np.sin(xx * 0.25) + f * 3.14)) > 0.72
        w[rip] = np.array([48, 128, 198], dtype=np.float32)
        w[crest] = np.array([138, 212, 245], dtype=np.float32)
        out[f"tile_water_{f}"] = Image.fromarray(np.clip(w, 0, 255).astype(np.uint8)).convert("RGBA")

        # Lava: dark basalt crust floating over glowing orange-gold magma!
        l_field = (
            np.sin(xx * 0.2 + np.cos(yy * 0.22 + f * 1.5))
            + np.cos(yy * 0.24 - np.sin(xx * 0.18))
        ) * 0.5
        lava = np.zeros((TILE_SIZE, TILE_SIZE, 3), dtype=np.float32)
        lava[:, :] = np.array([42, 22, 24], dtype=np.float32)  # cooled basalt crust
        hot_rim = (l_field > 0.15) & (l_field <= 0.42)
        molten = l_field > 0.42
        white_hot = l_field > 0.68
        lava[hot_rim] = np.array([185, 58, 18], dtype=np.float32)
        lava[molten] = np.array([245, 132, 26], dtype=np.float32)
        lava[white_hot] = np.array([255, 228, 92], dtype=np.float32)
        out[f"tile_lava_{f}"] = Image.fromarray(np.clip(lava, 0, 255).astype(np.uint8)).convert("RGBA")

    ice = np.zeros((TILE_SIZE, TILE_SIZE, 3), dtype=np.float32)
    ice[:, :] = np.array([148, 214, 246], dtype=np.float32)
    diag = (np.abs((xx - yy) % 28) < 2) | (np.abs((xx + yy - 32) % 36) < 2)
    ice[diag] = np.array([224, 247, 255])
    out["tile_ice"] = Image.fromarray(ice.astype(np.uint8)).convert("RGBA")

    for tv in range(2):
        s = PixelSurface64()
        s.box(27, 44, 37, 59, 1.0, 1.4, "wood", bevel=1.0)
        layers = [(36, 19, 12), (26, 15, 11), (16, 11, 10)] if tv == 0 else [(38, 17, 13), (27, 14, 11), (16, 10, 10)]
        for ly, rx, ry in layers:
            s.poly([(32 - rx, ly + ry), (32, ly - ry), (32 + rx, ly + ry)], 1.6, 2.2, "emerald", spec=0.35, crown_dir=(0, -0.3))
            s.poly([(32 - rx * 0.72, ly + 1), (32, ly - ry), (32 + rx * 0.72, ly + 1)], 2.5, 1.2, "snow", spec=0.45)
        out[f"tile_tree_{tv}"] = s.render(seed=420 + tv)

    for bf in range(2):
        s = PixelSurface64()
        for a in range(8):
            ang = a * math.pi / 4.0
            s.dome(32 + math.cos(ang) * 14, 47 + math.sin(ang) * 8, 5.0, 4.0, 1.2, 1.2, "slate")
        s.capsule(20, 47, 44, 41, 3.2, 3.2, 1.6, 1.0, "wood")
        s.capsule(20, 41, 44, 47, 3.2, 3.2, 1.6, 1.0, "wood")
        tip_dx = -3 if bf == 0 else 3
        s.poly([(22, 43), (32 + tip_dx, 14), (42, 43)], 2.2, 1.6, "crimson")
        s.poly([(25, 42), (32 + tip_dx * 0.6, 20), (39, 42)], 2.8, 1.4, "amber")
        s.glow_dot(32 + tip_dx * 0.5, 31, 16.0, (255, 165, 50), 0.95)
        out[f"tile_bonfire_{bf}"] = s.render(seed=430 + bf)

    # Rich carved stone stairs down (descending steps into abyss darkness) & up (illuminated stone steps)
    s = PixelSurface64()
    s.box(8, 8, 56, 56, 1.2, 1.4, "sandstone", bevel=2.5)
    s.box(14, 14, 50, 50, 0.3, 0.2, "obsidian", bevel=1.0)
    for i in range(5):
        s.box(15, 15 + i * 7, 49, 21 + i * 7, 1.6 - i * 0.25, 0.7, "sandstone" if i < 2 else "slate" if i < 4 else "obsidian", bevel=1.0)
        s.ink_line(15, 21 + i * 7, 49, 21 + i * 7)
    out["tile_stairs_down"] = s.render(seed=440)

    s = PixelSurface64()
    s.box(8, 8, 56, 56, 1.0, 1.4, "sandstone", bevel=2.5)
    for i in range(5):
        s.box(15, 43 - i * 7, 49, 49 - i * 7, 1.2 + i * 0.25, 0.7, "sandstone" if i < 3 else "gold", bevel=1.0)
        s.ink_line(15, 43 - i * 7, 49, 43 - i * 7)
    s.glow_dot(32, 15, 13.0, (255, 225, 120), 0.85)
    out["tile_stairs_up"] = s.render(seed=441)

    s = PixelSurface64()
    s.box(12, 50, 52, 59, 1.0, 1.2, "slate", bevel=1.5)
    s.poly([(15, 52), (17, 15), (32, 6), (47, 15), (49, 52), (40, 52), (40, 22), (32, 16), (24, 22), (24, 52)], 1.8, 2.0, "frost", spec=0.65)
    s.dome(32, 34, 8.5, 14.0, 2.2, 1.5, "cobalt", spec=0.9)
    s.glow_dot(32, 34, 15.0, (95, 235, 255), 0.98)
    out["tile_waygate"] = s.render(seed=442)

    s = PixelSurface64()
    s.box(16, 46, 48, 58, 1.0, 1.4, "sandstone", bevel=1.8)
    s.box(21, 28, 43, 48, 1.4, 1.6, "moss", bevel=1.5)
    s.box(15, 23, 49, 30, 1.8, 1.5, "sandstone", bevel=1.5)
    s.dome(32, 16, 7.2, 7.2, 2.6, 2.0, "gold", spec=0.95)
    s.glow_dot(32, 16, 12.0, (255, 220, 90), 0.95)
    out["tile_shrine"] = s.render(seed=443)

    s = PixelSurface64()
    s.box(12, 12, 52, 52, 0.8, 1.0, "dark_steel", bevel=1.5)
    for gx in (20, 32, 44):
        for gy in (22, 34, 46):
            s.poly([(gx - 3, gy), (gx, gy - 8), (gx + 3, gy)], 2.0, 1.2, "steel", spec=0.95)
    out["tile_trap"] = s.render(seed=444)

    # Loki's Bargain Altar (carved dark basalt altar + mystic violet/gold rune flame)
    s = PixelSurface64()
    s.box(14, 44, 50, 58, 1.0, 1.4, "obsidian", bevel=1.8)
    s.box(18, 28, 46, 46, 1.4, 1.6, "slate", bevel=1.5)
    s.box(12, 24, 52, 31, 1.8, 1.5, "obsidian", bevel=1.5)
    s.dome(32, 17, 7.5, 7.5, 2.6, 2.0, "violet", spec=0.95)
    s.glow_dot(32, 17, 13.0, (210, 120, 255), 0.98)
    s.glow_dot(32, 17, 5.0, (255, 225, 110), 0.85)
    out["tile_bargain_altar"] = s.render(seed=445)

    # Destructible Wooden Crate
    s = PixelSurface64()
    s.box(12, 14, 52, 56, 1.4, 2.0, "wood", bevel=2.0, spec=0.3)
    s.groove_h(19, 53, 14, 50, step=8)
    s.box(12, 14, 52, 19, 2.2, 1.1, "leather", bevel=0.8)
    s.box(12, 51, 52, 56, 2.2, 1.1, "leather", bevel=0.8)
    s.capsule(16, 18, 48, 52, 2.2, 2.2, 2.3, 0.9, "bronze", spec=0.45)
    s.ink_box(12, 14, 52, 56)
    out["tile_crate"] = s.render(seed=446)

    # Explosive Blasting Keg
    s = PixelSurface64()
    s.dome(32, 38, 15.0, 18.0, 1.5, 2.4, "crimson", spec=0.45)
    s.box(17, 26, 47, 30, 2.6, 0.9, "dark_steel", bevel=0.6, spec=0.8)
    s.box(17, 46, 47, 50, 2.6, 0.9, "dark_steel", bevel=0.6, spec=0.8)
    s.dome(32, 21, 11.0, 4.2, 2.5, 1.0, "wood", spec=0.3)
    s.capsule(32, 19, 36, 12, 1.4, 1.2, 2.6, 0.9, "paper")
    s.glow_dot(36, 11, 7.0, (255, 190, 55), 0.98)
    out["tile_explosive_keg"] = s.render(seed=447)

    return out


# ---------------------------------------------------------------------------
# Items (52 handcrafted 64x64 SNES inventory icons)
# ---------------------------------------------------------------------------

def _sword_icon(blade_ramp: str, hilt_ramp: str = "gold", glow: tuple[int, int, int] | None = None, seed: int = 1) -> Image.Image:
    s = PixelSurface64()
    s.capsule(12, 52, 22, 42, 2.2, 2.2, 1.4, 1.0, "leather")
    s.dome(11, 53, 3.6, 3.6, 1.8, 1.3, hilt_ramp, spec=0.9)
    s.capsule(16, 36, 28, 48, 2.6, 2.6, 2.0, 1.2, hilt_ramp, spec=0.9)
    s.poly([(20, 39), (51, 9), (55, 13), (25, 44)], 2.2, 1.7, blade_ramp, spec=0.95)
    s.ink_line(24, 40, 50, 14)
    if glow:
        s.glow_line(24, 40, 52, 12, 6.0, glow, 0.85)
    return s.render(seed=seed)


def _shield_icon(rim_ramp: str, face_ramp: str, boss_ramp: str = "gold", glow: tuple[int, int, int] | None = None, seed: int = 1) -> Image.Image:
    s = PixelSurface64()
    s.poly([(13, 12), (51, 12), (49, 39), (32, 55), (15, 39)], 1.4, 2.0, rim_ramp, spec=0.8)
    s.poly([(17, 16), (47, 16), (45, 37), (32, 49), (19, 37)], 1.9, 1.8, face_ramp, spec=0.55)
    s.dome(32, 30, 6.5, 6.5, 2.8, 1.8, boss_ramp, spec=0.95)
    if glow:
        s.glow_dot(32, 30, 14.0, glow, 0.65)
    return s.render(seed=seed)


def _armor_icon(main_ramp: str, trim_ramp: str, spec: float = 0.65, seed: int = 1) -> Image.Image:
    s = PixelSurface64()
    s.poly([(15, 13), (25, 11), (32, 17), (39, 11), (49, 13), (54, 26), (45, 31), (44, 53), (20, 53), (19, 31), (10, 26)], 1.4, 2.2, main_ramp, spec=spec)
    s.ink_line(32, 18, 32, 37)
    s.box(21, 37, 43, 42, 2.4, 0.9, trim_ramp, bevel=0.8, spec=0.85)
    s.box(26, 12, 38, 17, 1.2, 0.4, "obsidian", bevel=0.4)
    return s.render(seed=seed)


def _potion_icon(liq_ramp: str, glow: tuple[int, int, int], seed: int = 1) -> Image.Image:
    s = PixelSurface64()
    s.box(26, 10, 38, 17, 1.4, 1.0, "wood", bevel=1.0)
    s.box(24, 16, 40, 24, 1.6, 1.1, "frost", bevel=0.8, spec=0.9)
    s.dome(32, 39, 15.5, 14.5, 1.8, 2.6, liq_ramp, spec=0.95)
    s.dome(26, 34, 4.0, 4.0, 3.8, 1.2, "snow", spec=0.95)
    s.glow_dot(32, 39, 13.0, glow, 0.65)
    return s.render(seed=seed)


def _ring_icon(band_ramp: str, gem_ramp: str | None = None, glow: tuple[int, int, int] | None = None, seed: int = 1) -> Image.Image:
    s = PixelSurface64()
    s.dome(32, 34, 15.0, 14.5, 1.6, 2.0, band_ramp, spec=0.92)
    yy, xx = np.mgrid[0:TILE_SIZE, 0:TILE_SIZE]
    hole = ((xx - 32) / 8.5) ** 2 + ((yy - 35) / 8.0) ** 2 < 1.0
    s.mask[hole] = False
    s.height[hole] = 0.0
    if gem_ramp:
        s.dome(32, 18, 6.2, 5.5, 3.0, 1.8, gem_ramp, spec=0.95)
    if glow:
        s.glow_dot(32, 18, 8.0, glow, 0.8)
    return s.render(seed=seed)


def _wand_icon(shaft_ramp: str, tip_ramp: str, glow: tuple[int, int, int], seed: int = 1) -> Image.Image:
    s = PixelSurface64()
    s.capsule(13, 51, 45, 19, 2.6, 2.2, 1.5, 1.2, shaft_ramp, spec=0.45)
    s.dome(48, 16, 6.5, 6.5, 2.5, 2.0, tip_ramp, spec=0.95)
    s.glow_dot(48, 16, 12.0, glow, 0.95)
    return s.render(seed=seed)


def build_items() -> dict[str, Image.Image]:
    out: dict[str, Image.Image] = {}

    s = PixelSurface64()
    s.capsule(16, 48, 25, 39, 2.2, 2.2, 1.5, 1.0, "leather")
    s.box(21, 36, 28, 43, 2.0, 0.9, "bronze", bevel=0.6)
    s.poly([(24, 37), (46, 16), (48, 19), (28, 41)], 2.2, 1.6, "steel", spec=0.95)
    out["item_dagger"] = s.render(seed=501)

    out["item_sword"] = _sword_icon("steel", "gold", seed=502)
    out["item_sword_gold"] = _sword_icon("gold", "amber", (255, 225, 100), seed=503)
    out["item_sword_frost"] = _sword_icon("frost", "steel", (110, 230, 255), seed=504)
    out["item_sword_fire"] = _sword_icon("amber", "gold", (255, 130, 35), seed=505)

    s = PixelSurface64()
    s.capsule(14, 52, 48, 18, 2.4, 2.2, 1.5, 1.1, "wood")
    s.poly([(35, 15), (53, 12), (55, 32), (38, 30)], 2.2, 1.7, "steel", spec=0.9)
    out["item_axe"] = s.render(seed=506)

    for key, head_ramp, glow in [("item_spear", "steel", None), ("item_gungnir", "gold", (255, 230, 110))]:
        s = PixelSurface64()
        s.capsule(12, 52, 44, 20, 2.1, 2.1, 1.4, 1.0, "wood")
        s.poly([(38, 20), (54, 10), (44, 26)], 2.2, 1.6, head_ramp, spec=0.95)
        if glow:
            s.glow_dot(49, 15, 11.0, glow, 0.95)
        out[key] = s.render(seed=507)

    for key, head_ramp, glow in [("item_hammer", "dark_steel", None), ("item_hammer_lightning", "frost", (120, 240, 255))]:
        s = PixelSurface64()
        s.capsule(13, 51, 44, 20, 2.4, 2.4, 1.5, 1.0, "wood")
        s.poly([(31, 12), (41, 7), (56, 22), (46, 28)], 2.2, 1.9, head_ramp, spec=0.9)
        if glow:
            s.glow_dot(45, 17, 13.0, glow, 0.95)
        out[key] = s.render(seed=508)

    out["item_staff"] = _wand_icon("wood", "frost", (95, 235, 255), seed=509)

    out["item_shield_wood"] = _shield_icon("steel", "crimson", "gold", seed=510)
    out["item_shield_iron"] = _shield_icon("gold", "steel", "gold", seed=511)
    out["item_shield_frost"] = _shield_icon("steel", "frost", "snow", (110, 230, 255), seed=512)

    out["item_armor_leather"] = _armor_icon("leather", "bronze", spec=0.35, seed=513)
    out["item_armor_mail"] = _armor_icon("steel", "dark_steel", spec=0.75, seed=514)
    out["item_armor_scale"] = _armor_icon("emerald", "gold", spec=0.8, seed=515)
    out["item_armor_plate"] = _armor_icon("steel", "gold", spec=0.92, seed=516)

    s = PixelSurface64()
    s.dome(32, 36, 17.0, 14.0, 1.6, 2.2, "leather", spec=0.3)
    s.box(14, 42, 50, 49, 2.1, 1.0, "fur_brown", bevel=1.0)
    out["item_helm_leather"] = s.render(seed=517)

    s = PixelSurface64()
    s.dome(32, 37, 15.0, 13.5, 1.8, 2.3, "steel", spec=0.9)
    s.ink_line(32, 24, 32, 50)
    s.poly([(17, 34), (7, 17), (20, 27)], 2.2, 1.2, "bone")
    s.poly([(47, 34), (57, 17), (44, 27)], 2.2, 1.2, "bone")
    out["item_helm_iron"] = s.render(seed=518)

    s = PixelSurface64()
    s.box(14, 30, 50, 42, 1.8, 1.6, "gold", bevel=1.2, spec=0.95)
    s.poly([(14, 32), (20, 18), (27, 29), (32, 15), (37, 29), (44, 18), (50, 32)], 2.0, 1.5, "gold", spec=0.95)
    s.dome(32, 34, 4.5, 4.5, 3.0, 1.4, "frost", spec=0.95)
    s.glow_dot(32, 34, 9.0, (120, 235, 255), 0.75)
    out["item_circlet"] = s.render(seed=519)

    s = PixelSurface64()
    s.box(14, 20, 28, 45, 1.6, 1.7, "steel", bevel=1.5, spec=0.85)
    s.box(36, 20, 50, 45, 1.6, 1.7, "steel", bevel=1.5, spec=0.85)
    out["item_bracers"] = s.render(seed=520)

    s = PixelSurface64()
    s.box(19, 25, 44, 49, 1.6, 1.8, "leather", bevel=2.0, spec=0.35)
    for fx in (21, 27, 33, 39):
        s.capsule(fx, 26, fx, 14, 2.6, 2.2, 1.6, 1.2, "steel", spec=0.8)
    s.capsule(19, 39, 12, 31, 2.8, 2.4, 1.6, 1.1, "leather")
    out["item_gloves"] = s.render(seed=521)

    for key, b_ramp in [("item_boots", "leather"), ("item_boots_gold", "gold")]:
        s = PixelSurface64()
        s.box(18, 16, 33, 47, 1.6, 1.7, b_ramp, bevel=1.6, spec=0.65)
        s.dome(33, 44, 13.0, 6.5, 1.6, 1.5, b_ramp, spec=0.65)
        out[key] = s.render(seed=522)

    for key, c_ramp, trim in [("item_cloak", "emerald", "gold"), ("item_cloak_dark", "violet", "gold")]:
        s = PixelSurface64()
        s.poly([(22, 12), (42, 12), (51, 51), (13, 51)], 1.4, 2.0, c_ramp, spec=0.3)
        s.ink_line(26, 25, 22, 49)
        s.ink_line(38, 25, 42, 49)
        s.dome(32, 16, 11.0, 5.0, 2.4, 1.1, trim, spec=0.75)
        out[key] = s.render(seed=523)

    out["item_ring_gold"] = _ring_icon("gold", seed=524)
    out["item_ring_ruby"] = _ring_icon("gold", "crimson", (255, 85, 85), seed=525)
    out["item_ring_iron"] = _ring_icon("steel", "frost", (110, 220, 255), seed=526)

    for key, p_ramp, glow in [("item_amulet_emerald", "emerald", (90, 240, 140)), ("item_amulet_dark", "violet", (200, 115, 255))]:
        s = PixelSurface64()
        s.dome(32, 24, 13.0, 12.0, 1.5, 1.3, "gold", spec=0.85)
        yy, xx = np.mgrid[0:TILE_SIZE, 0:TILE_SIZE]
        s.mask[((xx - 32) / 9.5) ** 2 + ((yy - 24) / 9.0) ** 2 < 1.0] = False
        s.poly([(32, 28), (42, 40), (32, 52), (22, 40)], 2.2, 2.0, p_ramp, spec=0.95)
        s.glow_dot(32, 40, 11.0, glow, 0.85)
        out[key] = s.render(seed=527)

    for key, b_ramp, gem in [("item_belt", "leather", "steel"), ("item_belt_gold", "gold", "amber")]:
        s = PixelSurface64()
        s.box(10, 25, 54, 39, 1.5, 1.5, b_ramp, bevel=1.5, spec=0.6)
        s.box(25, 22, 39, 42, 2.3, 1.3, gem, bevel=1.2, spec=0.9)
        out[key] = s.render(seed=528)

    for key, p_ramp, trim in [
        ("item_pack", "leather", "bronze"),
        ("item_pack_dwarf", "dark_steel", "gold"),
        ("item_bag_holding", "violet", "gold"),
    ]:
        s = PixelSurface64()
        s.box(16, 18, 48, 52, 1.5, 2.1, p_ramp, bevel=2.5, spec=0.4)
        s.box(15, 17, 49, 32, 2.2, 1.4, p_ramp, bevel=2.0, spec=0.45)
        s.box(28, 28, 36, 36, 2.8, 1.0, trim, bevel=0.8, spec=0.9)
        if key == "item_bag_holding":
            s.glow_dot(32, 32, 14.0, (205, 120, 255), 0.75)
        out[key] = s.render(seed=529)

    s = PixelSurface64()
    s.dome(32, 38, 14.0, 14.0, 1.6, 2.2, "leather", spec=0.35)
    s.box(25, 16, 39, 25, 1.9, 1.3, "leather", bevel=1.0)
    s.box(23, 24, 41, 28, 2.5, 0.9, "gold", bevel=0.6)
    out["item_pouch"] = s.render(seed=530)

    out["item_potion_red"] = _potion_icon("crimson", (255, 70, 90), seed=531)
    out["item_potion_blue"] = _potion_icon("cobalt", (80, 170, 255), seed=532)
    out["item_potion_amber"] = _potion_icon("amber", (255, 185, 60), seed=533)
    out["item_potion_purple"] = _potion_icon("violet", (200, 110, 255), seed=534)
    out["item_potion_green"] = _potion_icon("emerald", (80, 235, 125), seed=535)

    for key, p_ramp, glow in [("item_scroll", "paper", None), ("item_scroll_gold", "gold", (255, 220, 100))]:
        s = PixelSurface64()
        s.box(16, 16, 48, 48, 1.5, 1.8, p_ramp, bevel=2.0, spec=0.4)
        s.groove_h(23, 42, 20, 44, step=5)
        s.box(13, 13, 51, 20, 2.2, 1.3, p_ramp, bevel=1.2)
        s.box(13, 44, 51, 51, 2.2, 1.3, p_ramp, bevel=1.2)
        s.box(24, 28, 40, 32, 2.4, 0.7, "crimson", bevel=0.5)
        if glow:
            s.glow_dot(32, 32, 14.0, glow, 0.65)
        out[key] = s.render(seed=536)

    out["item_wand_frost"] = _wand_icon("frost", "snow", (110, 235, 255), seed=537)
    out["item_wand_fire"] = _wand_icon("wood", "crimson", (255, 120, 40), seed=538)
    out["item_wand_lightning"] = _wand_icon("gold", "amber", (255, 235, 95), seed=539)

    s = PixelSurface64()
    s.capsule(16, 46, 30, 36, 2.8, 2.8, 1.5, 1.2, "bone")
    s.dome(39, 27, 14.0, 11.5, 1.8, 2.4, "meat", spec=0.45)
    out["item_food"] = s.render(seed=540)

    s = PixelSurface64()
    s.box(18, 20, 44, 50, 1.6, 2.0, "wood", bevel=1.5, spec=0.4)
    s.box(17, 25, 45, 29, 2.1, 0.9, "gold", bevel=0.6)
    s.box(17, 42, 45, 46, 2.1, 0.9, "gold", bevel=0.6)
    s.capsule(44, 26, 51, 42, 2.6, 2.6, 1.5, 1.0, "bronze")
    s.dome(31, 18, 13.0, 5.5, 2.4, 1.3, "snow", spec=0.4)
    out["item_mead"] = s.render(seed=541)

    s = PixelSurface64()
    s.box(15, 14, 49, 50, 1.6, 2.0, "cobalt", bevel=2.0, spec=0.5)
    s.box(15, 14, 22, 50, 2.0, 1.5, "leather", bevel=1.0)
    s.box(29, 25, 39, 39, 2.6, 1.0, "gold", bevel=0.8, spec=0.9)
    s.glow_dot(34, 32, 9.0, (255, 225, 110), 0.7)
    out["item_tome"] = s.render(seed=542)

    s = PixelSurface64()
    s.poly([(32, 11), (50, 27), (43, 51), (21, 51), (14, 27)], 1.8, 2.6, "magenta_gem", spec=0.95)
    s.ink_line(22, 27, 42, 27)
    s.glow_dot(32, 32, 13.0, (255, 120, 190), 0.75)
    out["item_gem"] = s.render(seed=543)

    return out


def build_title_art():
    blender_bg = os.path.join(ROOT, "scripts", ".blender_title_renders", "reborn_bg.png")
    if os.path.exists(blender_bg):
        from pack_title_art import pack_title_art
        pack_title_art()
        return

    if os.path.exists(OUT_TITLE_TS):
        with open(OUT_TITLE_TS, "r", encoding="utf-8") as f:
            if "TITLE_REBORN_LOGO_WEBP_DATA_URL" in f.read():
                print("Preserving existing Blender 3D titleArtData.ts (skipping Style 02 overwrite).")
                return

    im = Image.open(STYLE02_V1_PATH).convert("RGB").resize((480, 270), Image.Resampling.LANCZOS)
    arr = np.array(im, dtype=np.float32)
    yy, xx = np.mgrid[0:270, 0:480]
    cx, cy = 240.0, 145.0
    dist = np.sqrt(((xx - cx) / 260.0) ** 2 + ((yy - cy) / 170.0) ** 2)
    vig = np.clip(1.05 - 0.55 * (dist ** 1.4), 0.28, 1.0)
    arr *= vig[:, :, None]
    arr[:, :, 0] *= 0.86
    arr[:, :, 1] *= 0.88
    arr[:, :, 2] *= 1.02
    out_pil = Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8), mode="RGB")

    buf = io.BytesIO()
    out_pil.save(buf, format="WEBP", quality=84, method=6)
    b64 = base64.b64encode(buf.getvalue()).decode("ascii")
    ts = (
        "// Auto-generated by scripts/build_snes_art_atlas.py (Style 02 Title Backdrop).\n"
        f'export const TITLE_KEY_ART_WEBP_DATA_URL = "data:image/webp;base64,{b64}";\n'
    )
    with open(OUT_TITLE_TS, "w", encoding="utf-8") as f:
        f.write(ts)
    print(f"Generated titleArtData.ts ({len(buf.getvalue()) / 1024:.1f} KB WebP).")


def collect_required_existing_keys() -> set[str]:
    with open(os.path.join(ROOT, "src", "render", "blenderAtlasData.ts"), "r", encoding="utf-8") as f:
        txt = f.read()
    return set(re.findall(r'"([a-z0-9_]+)": \[', txt))


def save_qa_previews(sprites: dict[str, Image.Image]):
    os.makedirs(SCRATCH_DIR, exist_ok=True)
    keys = sorted(sprites.keys())
    cols = math.ceil(math.sqrt(len(keys)))
    rows = math.ceil(len(keys) / cols)
    sheet = Image.new("RGBA", (cols * TILE_SIZE, rows * TILE_SIZE), (26, 22, 36, 255))
    for i, k in enumerate(keys):
        sheet.paste(sprites[k], ((i % cols) * TILE_SIZE, (i // cols) * TILE_SIZE), sprites[k])
    sheet.save(os.path.join(SCRATCH_DIR, "snes_hd_atlas_preview.png"))

    w, h = 11, 7
    room = Image.new("RGBA", (w * TILE_SIZE, h * TILE_SIZE), (24, 20, 33, 255))
    for gy in range(1, h - 1):
        for gx in range(1, w - 1):
            px, py = gx * TILE_SIZE, gy * TILE_SIZE
            if gy == 1:
                if gx == 4:
                    room.paste(sprites["tile_wall_front_mines_0"], (px, py))
                    room.paste(sprites["tile_door_open"], (px, py), sprites["tile_door_open"])
                else:
                    wt = sprites[f"tile_wall_front_mines_{(gx + gy) % 2}"]
                    room.paste(wt, (px, py))
                    if gx in (2, 6, 8):
                        t = sprites["tile_wall_torch_0"]
                        room.paste(t, (px, py), t)
            elif gy == h - 2 or gx == 1 or gx == w - 2:
                room.paste(sprites["tile_wall_top_mines_0"], (px, py))
            else:
                v = (gx * 7 + gy * 13) % 4
                fl = sprites["tile_floor_mines_rune"] if (gx == 5 and gy == 4) else sprites[f"tile_floor_mines_{v}"]
                room.paste(fl, (px, py))
    room.paste(sprites["hero_huskarl"], (3 * TILE_SIZE, 3 * TILE_SIZE - 12), sprites["hero_huskarl"])
    room.paste(sprites["tile_cursed_chest"], (5 * TILE_SIZE, 3 * TILE_SIZE - 4), sprites["tile_cursed_chest"])
    room.paste(sprites["mob_goblin"], (7 * TILE_SIZE, 3 * TILE_SIZE - 10), sprites["mob_goblin"])
    room.paste(sprites["item_gold"], (2 * TILE_SIZE, 4 * TILE_SIZE), sprites["item_gold"])
    room.paste(sprites["item_gold"], (8 * TILE_SIZE, 4 * TILE_SIZE), sprites["item_gold"])
    room.save(os.path.join(SCRATCH_DIR, "snes_hd_room_preview.png"))


def main():
    required_keys = collect_required_existing_keys()
    v2 = _load_rgb(STYLE02_V2_PATH)
    v1 = _load_rgb(STYLE02_V1_PATH)

    sprites: dict[str, Image.Image] = {}
    sprites.update(extract_style02_assets(v2, v1))
    sprites.update(build_heroes_and_companions())
    sprites.update(build_monsters_and_bosses())
    sprites.update(build_village_and_props())
    sprites.update(build_items())

    missing = sorted(required_keys - set(sprites.keys()))
    if missing:
        raise RuntimeError(f"Missing required sprite keys: {missing}")

    keys = sorted(sprites.keys())
    cols = math.ceil(math.sqrt(len(keys)))
    rows = math.ceil(len(keys) / cols)
    atlas = Image.new("RGBA", (cols * TILE_SIZE, rows * TILE_SIZE), (0, 0, 0, 0))
    coords: dict[str, list[int]] = {}
    for idx, k in enumerate(keys):
        c, r = idx % cols, idx // cols
        atlas.paste(sprites[k], (c * TILE_SIZE, r * TILE_SIZE), sprites[k])
        coords[k] = [c, r]

    buf = io.BytesIO()
    atlas.save(buf, format="WEBP", quality=88, method=6)
    webp_bytes = buf.getvalue()
    if len(webp_bytes) > 650_000:
        buf = io.BytesIO()
        atlas.save(buf, format="WEBP", quality=82, method=6)
        webp_bytes = buf.getvalue()

    b64 = base64.b64encode(webp_bytes).decode("ascii")
    ts_content = (
        "// Auto-generated by scripts/build_snes_art_atlas.py (Style 02 16-bit SNES 64x64 atlas).\n"
        f"export const BLENDER_ATLAS_TILE_SIZE = {TILE_SIZE};\n"
        f"export const BLENDER_ATLAS_COORDS: Record<string, [number, number]> = {json.dumps(coords, indent=2)};\n"
        f'export const BLENDER_ATLAS_WEBP_DATA_URL = "data:image/webp;base64,{b64}";\n'
    )
    with open(OUT_ATLAS_TS, "w", encoding="utf-8") as f:
        f.write(ts_content)

    build_title_art()
    save_qa_previews(sprites)
    print(
        f"Generated {len(keys)} Style 02 64x64 SNES sprites into {cols}x{rows} WebP atlas "
        f"({len(webp_bytes) / 1024:.1f} KB binary, {len(ts_content) / 1024:.1f} KB TS)."
    )


if __name__ == "__main__":
    main()
