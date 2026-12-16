import base64
import io
import json
import math
import os
import random
from PIL import Image, ImageDraw

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT_TS = os.path.join(ROOT, "src", "render", "blenderAtlasData.ts")
SCRATCH_DIR = os.environ.get("COTW_SCRATCH_DIR", os.path.join(ROOT, "scripts", ".scratch"))
TILE_SIZE = 32

OUTLINE = (34, 24, 28, 255)
CLEAR = (0, 0, 0, 0)


def hx(s: str, a: int = 255):
    s = s.lstrip("#")
    return (int(s[0:2], 16), int(s[2:4], 16), int(s[4:6], 16), a)


def shade(c, factor: float):
    return (
        max(0, min(255, int(c[0] * factor))),
        max(0, min(255, int(c[1] * factor))),
        max(0, min(255, int(c[2] * factor))),
        c[3] if len(c) > 3 else 255,
    )


def new_sprite() -> Image.Image:
    return Image.new("RGBA", (TILE_SIZE, TILE_SIZE), CLEAR)


def outline_sprite(im: Image.Image, col=OUTLINE) -> Image.Image:
    out = im.copy()
    px = im.load()
    opx = out.load()
    for y in range(TILE_SIZE):
        for x in range(TILE_SIZE):
            if px[x, y][3] >= 128:
                continue
            for nx, ny in ((x - 1, y), (x + 1, y), (x, y - 1), (x, y + 1)):
                if 0 <= nx < TILE_SIZE and 0 <= ny < TILE_SIZE and px[nx, ny][3] >= 128:
                    opx[x, y] = col
                    break
    return out


def bevel_block(im: Image.Image, x: int, y: int, w: int, h: int, base, hi, lo):
    if w <= 1 or h <= 1:
        return
    d = ImageDraw.Draw(im)
    d.rectangle([x, y, x + w - 1, y + h - 1], fill=base)
    d.line([x, y, x + w - 2, y], fill=hi)
    d.line([x, y, x, y + h - 2], fill=hi)
    d.line([x + 1, y + h - 1, x + w - 1, y + h - 1], fill=lo)
    d.line([x + w - 1, y + 1, x + w - 1, y + h - 1], fill=lo)


def draw_pixel_art(im: Image.Image, rows: list[str], palette: dict[str, tuple], ox=0, oy=0):
    px = im.load()
    for y, row in enumerate(rows):
        for x, ch in enumerate(row):
            col = palette.get(ch)
            if col and 0 <= ox + x < TILE_SIZE and 0 <= oy + y < TILE_SIZE:
                px[ox + x, oy + y] = col


# === BIOME PALETTES (Style 02: Warm SNES Chrono Trigger / Secret of Mana) ===
BIOMES = {
    "village": {
        "mortar": hx("#54483a"),
        "base": hx("#cad9e8"),
        "hi": hx("#f0f7ff"),
        "lo": hx("#8da5bd"),
        "alt": hx("#b6cadc"),
        "wall_top": hx("#7a6855"),
        "wall_hi": hx("#b39d82"),
        "wall_lo": hx("#4a3d31"),
        "brick_a": hx("#8c7a62"),
        "brick_b": hx("#786752"),
        "moss": hx("#488234"),
        "moss_hi": hx("#7bc44c"),
        "accent": hx("#f5c242"),
    },
    "mines": {
        "mortar": hx("#382b1e"),
        "base": hx("#998256"),
        "hi": hx("#c4ab78"),
        "lo": hx("#6e5b3a"),
        "alt": hx("#877149"),
        "wall_top": hx("#6e5c45"),
        "wall_hi": hx("#a38c6a"),
        "wall_lo": hx("#47392a"),
        "brick_a": hx("#8f774d"),
        "brick_b": hx("#78623d"),
        "moss": hx("#426e2a"),
        "moss_hi": hx("#73b043"),
        "accent": hx("#58d1f5"),
    },
    "crypts": {
        "mortar": hx("#222b36"),
        "base": hx("#526b78"),
        "hi": hx("#7b9aa8"),
        "lo": hx("#384a54"),
        "alt": hx("#465d69"),
        "wall_top": hx("#485c6b"),
        "wall_hi": hx("#738fa3"),
        "wall_lo": hx("#2a3742"),
        "brick_a": hx("#597280"),
        "brick_b": hx("#455a66"),
        "moss": hx("#2f6e59"),
        "moss_hi": hx("#52b38c"),
        "accent": hx("#5eead4"),
    },
    "jotunheim": {
        "mortar": hx("#244263"),
        "base": hx("#6ca0cc"),
        "hi": hx("#abdbff"),
        "lo": hx("#46739c"),
        "alt": hx("#5b8eb8"),
        "wall_top": hx("#5689b8"),
        "wall_hi": hx("#9ed3fa"),
        "wall_lo": hx("#335b82"),
        "brick_a": hx("#689cc9"),
        "brick_b": hx("#5282ad"),
        "moss": hx("#7dd3fc"),
        "moss_hi": hx("#e0f2fe"),
        "accent": hx("#bae6fd"),
    },
    "muspelheim": {
        "mortar": hx("#291517"),
        "base": hx("#663c38"),
        "hi": hx("#995c54"),
        "lo": hx("#452322"),
        "alt": hx("#57312e"),
        "wall_top": hx("#5c322c"),
        "wall_hi": hx("#96544a"),
        "wall_lo": hx("#381b19"),
        "brick_a": hx("#6e4039"),
        "brick_b": hx("#542d29"),
        "moss": hx("#ea580c"),
        "moss_hi": hx("#fde047"),
        "accent": hx("#fb923c"),
    },
    "abyss": {
        "mortar": hx("#1c1529"),
        "base": hx("#503c70"),
        "hi": hx("#7e61ad"),
        "lo": hx("#33244a"),
        "alt": hx("#42305e"),
        "wall_top": hx("#4c396e"),
        "wall_hi": hx("#7e62b0"),
        "wall_lo": hx("#2b1e42"),
        "brick_a": hx("#58427a"),
        "brick_b": hx("#433061"),
        "moss": hx("#9333ea"),
        "moss_hi": hx("#e879f9"),
        "accent": hx("#facc15"),
    },
}


def draw_carved_diamond_rune(im: Image.Image, mortar, hi, accent):
    """Crisp carved Norse diamond & braid relief matching Style 02 floor carvings."""
    px = im.load()
    cx, cy = 15, 15
    for d in range(-6, 7):
        for s in (-1, 1):
            x1, y1 = cx + d, cy + s * (6 - abs(d))
            px[x1, y1] = mortar
            if abs(d) < 6:
                px[x1, y1 + (1 if s < 0 else -1)] = hi
    for k in range(-3, 4):
        px[cx + k, cy] = mortar
        px[cx, cy + k] = mortar
    px[cx, cy] = accent
    px[cx + 1, cy] = hi
    px[cx, cy + 1] = hi


def make_floor_tile(biome_id: str, variant: int) -> Image.Image:
    pal = BIOMES[biome_id]
    im = Image.new("RGBA", (TILE_SIZE, TILE_SIZE), pal["mortar"])
    layouts = [
        [(1, 1, 14, 14), (16, 1, 15, 14), (1, 16, 19, 15), (21, 16, 10, 15)],
        [(1, 1, 20, 13), (22, 1, 9, 13), (1, 15, 11, 16), (13, 15, 18, 16)],
    ]
    for idx, (bx, by, bw, bh) in enumerate(layouts[variant % 2]):
        col = pal["base"] if (idx + variant) % 2 == 0 else pal["alt"]
        bevel_block(im, bx, by, bw, bh, col, pal["hi"], pal["lo"])

    px = im.load()
    if variant == 1:
        draw_carved_diamond_rune(im, pal["mortar"], pal["hi"], pal["lo"])
        # Rich SNES moss cluster in lower left & upper right
        for mx, my, c in [
            (2, 28, pal["moss"]), (3, 28, pal["moss_hi"]), (3, 29, pal["moss"]), (4, 29, pal["moss_hi"]), (2, 29, pal["moss"]),
            (27, 2, pal["moss"]), (28, 2, pal["moss_hi"]), (28, 3, pal["moss"]),
        ]:
            px[mx, my] = c
    else:
        # Clean diagonal stone fissure + moss sprout
        for kx, ky in [(6, 5), (7, 6), (8, 6), (24, 22), (25, 23)]:
            px[kx, ky] = pal["lo"]
        for mx, my, c in [(15, 14, pal["moss"]), (16, 14, pal["moss_hi"]), (15, 15, pal["moss"])]:
            px[mx, my] = c
    return im


def make_wall_top(biome_id: str) -> Image.Image:
    pal = BIOMES[biome_id]
    im = Image.new("RGBA", (TILE_SIZE, TILE_SIZE), pal["mortar"])
    # 2x2 interlocking stone cap blocks with mossy cracks (not a giant plain flat box)
    caps = [(1, 1, 16, 14), (18, 1, 13, 14), (1, 16, 11, 15), (13, 16, 18, 15)]
    for i, (bx, by, bw, bh) in enumerate(caps):
        col = pal["wall_top"] if i % 2 == 0 else shade(pal["wall_top"], 0.9)
        bevel_block(im, bx, by, bw, bh, col, pal["wall_hi"], pal["wall_lo"])
    px = im.load()
    for mx, my, c in [
        (16, 13, pal["moss"]), (17, 14, pal["moss_hi"]), (16, 14, pal["moss"]), (15, 15, pal["moss_hi"]),
        (2, 29, pal["moss"]), (3, 29, pal["moss_hi"]),
    ]:
        px[mx, my] = c
    return im


def make_wall_front(biome_id: str, variant: int) -> Image.Image:
    pal = BIOMES[biome_id]
    im = Image.new("RGBA", (TILE_SIZE, TILE_SIZE), pal["mortar"])
    # Upper stone parapet blocks (2 blocks across)
    bevel_block(im, 0, 0, 15, 7, pal["wall_top"], pal["wall_hi"], pal["wall_lo"])
    bevel_block(im, 16, 0, 16, 7, shade(pal["wall_top"], 0.94), pal["wall_hi"], pal["wall_lo"])
    d = ImageDraw.Draw(im)
    d.line([0, 7, 31, 7], fill=pal["mortar"])
    d.line([0, 8, 31, 8], fill=pal["wall_lo"])
    # 3 staggered courses of rough-hewn SNES masonry
    courses = [
        (9, 7, [(0, 11), (12, 12), (25, 7)]),
        (17, 7, [(0, 6), (7, 13), (21, 11)]),
        (25, 6, [(0, 14), (15, 10), (26, 6)]),
    ]
    for r_i, (ry, rh, spans) in enumerate(courses):
        for c_i, (cx, cw) in enumerate(spans):
            col = pal["brick_a"] if (r_i + c_i + variant) % 2 == 0 else pal["brick_b"]
            bevel_block(im, cx, ry, cw, rh, col, pal["wall_hi"], pal["wall_lo"])
    d.line([0, 31, 31, 31], fill=pal["mortar"])
    if variant == 1:
        # Lush branching vine cluster hanging down the wall
        px = im.load()
        for vx, vy, c in [
            (4, 1, pal["moss_hi"]), (5, 2, pal["moss"]), (4, 3, pal["moss"]), (5, 4, pal["moss_hi"]),
            (5, 5, pal["moss"]), (6, 6, pal["moss"]), (5, 7, pal["moss_hi"]), (5, 8, pal["moss"]), (4, 9, pal["moss"]),
            (22, 1, pal["moss"]), (23, 2, pal["moss_hi"]), (23, 3, pal["moss"]), (24, 4, pal["moss"]),
            (23, 5, pal["moss_hi"]), (23, 6, pal["moss"]), (22, 7, pal["moss"]), (22, 8, pal["moss_hi"]),
            (22, 9, pal["moss"]), (22, 10, pal["moss"]),
        ]:
            px[vx, vy] = c
    return im


def generate_tiles() -> dict[str, Image.Image]:
    out: dict[str, Image.Image] = {}
    for bid in BIOMES:
        out[f"tile_floor_{bid}_0"] = make_floor_tile(bid, 0)
        out[f"tile_floor_{bid}_1"] = make_floor_tile(bid, 1)
        out[f"tile_wall_top_{bid}_0"] = make_wall_top(bid)
        out[f"tile_wall_front_{bid}_0"] = make_wall_front(bid, 0)
        out[f"tile_wall_front_{bid}_1"] = make_wall_front(bid, 1)

    out["tile_wall_village_top"] = make_wall_top("village")
    out["tile_wall_village_front"] = make_wall_front("village", 0)

    # Snow 0/1
    for v in (0, 1):
        im = Image.new("RGBA", (32, 32), hx("#dbeafe"))
        d = ImageDraw.Draw(im)
        px = im.load()
        rng = random.Random(200 + v)
        for _ in range(18):
            x, y = rng.randint(1, 30), rng.randint(1, 30)
            px[x, y] = hx("#b8d0e8") if rng.random() < 0.7 else hx("#ffffff")
        d.arc([4 + v * 6, 8, 16 + v * 6, 16], 0, 180, fill=hx("#a2bedb"))
        out[f"tile_snow_{v}"] = im

    # Cobble road
    cb = Image.new("RGBA", (32, 32), hx("#4a4035"))
    stones = [
        (1, 1, 9, 9), (11, 1, 10, 8), (22, 1, 9, 10),
        (1, 11, 12, 9), (14, 10, 9, 11), (24, 12, 7, 9),
        (1, 21, 9, 10), (11, 22, 11, 9), (23, 22, 8, 9),
    ]
    for i, (x, y, w, h) in enumerate(stones):
        base = hx("#9a8b72") if i % 2 == 0 else hx("#857660")
        bevel_block(cb, x, y, w, h, base, hx("#bfb095"), hx("#635644"))
    out["tile_cobble_0"] = cb

    # Honey wood planks
    wd = Image.new("RGBA", (32, 32), hx("#3d2817"))
    for row in range(4):
        py = row * 8
        col = hx("#9c6838") if row % 2 == 0 else hx("#87572c")
        bevel_block(wd, 0, py, 32, 7, col, hx("#bf854d"), hx("#613c1d"))
        d = ImageDraw.Draw(wd)
        split = 10 + (row * 9) % 16
        d.line([split, py, split, py + 6], fill=hx("#3d2817"))
    out["tile_wood"] = wd

    # Bridge
    br = Image.new("RGBA", (32, 32), hx("#3d2817"))
    for cx in range(0, 32, 8):
        bevel_block(br, cx, 2, 7, 28, hx("#a36d3b"), hx("#c78b52"), hx("#694220"))
    d = ImageDraw.Draw(br)
    d.rectangle([0, 0, 31, 3], fill=hx("#c78b52"))
    d.rectangle([0, 28, 31, 31], fill=hx("#694220"))
    out["tile_bridge"] = br

    # Water 0/1
    for f in (0, 1):
        im = Image.new("RGBA", (32, 32), hx("#2b6cb0"))
        d = ImageDraw.Draw(im)
        for wy in (5, 13, 21, 28):
            off = (f * 5 + wy) % 10
            d.line([2 + off, wy, 9 + off, wy], fill=hx("#63b3ed"))
            d.line([16 + (off % 6), wy + 1, 22 + (off % 6), wy + 1], fill=hx("#bee3f8"))
        out[f"tile_water_{f}"] = im

    # Lava 0/1
    for f in (0, 1):
        im = Image.new("RGBA", (32, 32), hx("#c53030"))
        d = ImageDraw.Draw(im)
        for ly in (4, 12, 20, 27):
            off = (f * 6 + ly) % 8
            d.ellipse([2 + off, ly, 12 + off, ly + 4], fill=hx("#f6ad55"))
            d.line([4 + off, ly + 1, 10 + off, ly + 1], fill=hx("#fef08a"))
        out[f"tile_lava_{f}"] = im

    # Ice
    ice = Image.new("RGBA", (32, 32), hx("#8fd3f4"))
    d = ImageDraw.Draw(ice)
    d.polygon([(3, 3), (12, 3), (6, 12)], fill=hx("#dff6ff"))
    d.line([8, 26, 26, 8], fill=hx("#ffffff"))
    d.line([18, 28, 28, 18], fill=hx("#bce8fc"))
    out["tile_ice"] = ice

    # Doors: Carved Norse stone archway framing iron-strapped oak planks!
    pal_m = BIOMES["mines"]
    dc = Image.new("RGBA", (32, 32), pal_m["mortar"])
    d = ImageDraw.Draw(dc)
    # Stone archway surround
    bevel_block(dc, 1, 1, 30, 30, pal_m["wall_top"], pal_m["wall_hi"], pal_m["wall_lo"])
    d.rectangle([5, 6, 26, 31], fill=pal_m["mortar"])
    # Heavy banded oak door planks inside arch
    bevel_block(dc, 6, 7, 20, 24, hx("#8c5228"), hx("#b8733d"), hx("#573014"))
    for px_x in (11, 16, 21):
        d.line([px_x, 7, px_x, 30], fill=hx("#4a2810"))
    d.rectangle([6, 11, 25, 13], fill=hx("#64748b"))
    d.rectangle([6, 23, 25, 25], fill=hx("#64748b"))
    d.rectangle([21, 17, 24, 20], fill=hx("#f5c242"))  # gold ring handle
    # Keystone carving on arch top
    bevel_block(dc, 12, 1, 8, 6, pal_m["base"], pal_m["hi"], pal_m["lo"])
    out["tile_door_closed"] = dc

    do = make_floor_tile("mines", 0)
    d = ImageDraw.Draw(do)
    bevel_block(do, 2, 1, 5, 30, pal_m["wall_top"], pal_m["wall_hi"], pal_m["wall_lo"])
    bevel_block(do, 25, 1, 5, 30, pal_m["wall_top"], pal_m["wall_hi"], pal_m["wall_lo"])
    bevel_block(do, 6, 4, 4, 24, hx("#8c5228"), hx("#b8733d"), hx("#573014"))
    out["tile_door_open"] = do

    # Stairs down / up
    sd = Image.new("RGBA", (32, 32), hx("#1d1824"))
    for step in range(5):
        w = 26 - step * 3
        col = shade(hx("#968055"), 1.0 - step * 0.14)
        bevel_block(sd, 3 + step * 2, 3 + step * 5, w, 5, col, hx("#bfa776"), hx("#382c20"))
    out["tile_stairs_down"] = sd

    su = Image.new("RGBA", (32, 32), hx("#382c20"))
    for step in range(5):
        col = shade(hx("#bfa776"), 1.0 - (4 - step) * 0.1)
        bevel_block(su, 3 + step * 2, 23 - step * 5, 26 - step * 4, 5, col, hx("#efe2be"), hx("#6e5b3a"))
    out["tile_stairs_up"] = su

    # Outlined props
    for v in (0, 1):
        tr = new_sprite()
        d = ImageDraw.Draw(tr)
        d.rectangle([13, 23, 18, 29], fill=hx("#6b4423"))
        d.polygon([(16, 2), (26, 14), (6, 14)], fill=hx("#2f6b3a"))
        d.polygon([(16, 8), (28, 20), (4, 20)], fill=hx("#245930"))
        d.polygon([(16, 14), (29, 25), (3, 25)], fill=hx("#1b4725"))
        d.polygon([(16, 2), (21, 8), (11, 8)], fill=hx("#eef6ff"))
        if v == 1:
            d.polygon([(10, 14), (15, 14), (13, 17)], fill=hx("#d9ecff"))
        out[f"tile_tree_{v}"] = outline_sprite(tr)

    for f in (0, 1):
        bf = new_sprite()
        d = ImageDraw.Draw(bf)
        d.rectangle([8, 22, 23, 26], fill=hx("#6b4423"))
        d.rectangle([6, 24, 25, 27], fill=hx("#4a2d15"))
        d.polygon([(16, 6 - f * 2), (23, 21), (9, 21)], fill=hx("#ea580c"))
        d.polygon([(16, 10 + f), (20, 21), (12, 21)], fill=hx("#facc15"))
        d.rectangle([15, 15, 17, 19], fill=hx("#fffbeb"))
        out[f"tile_bonfire_{f}"] = outline_sprite(bf)

    for f in (0, 1):
        wt = new_sprite()
        d = ImageDraw.Draw(wt)
        d.rectangle([14, 14, 17, 25], fill=hx("#784824"))
        d.rectangle([12, 12, 19, 15], fill=hx("#475569"))
        d.polygon([(16, 3 + f), (21, 12), (11, 12)], fill=hx("#f97316"))
        d.polygon([(16, 6 + f), (18, 12), (14, 12)], fill=hx("#fde047"))
        wt.putpixel((15 + f, 5), hx("#fffbeb"))
        out[f"tile_wall_torch_{f}"] = outline_sprite(wt)

    wg = new_sprite()
    d = ImageDraw.Draw(wg)
    bevel_block(wg, 7, 3, 18, 27, hx("#64748b"), hx("#94a3b8"), hx("#334155"))
    d.ellipse([10, 8, 21, 23], fill=hx("#0ea5e9"))
    d.ellipse([12, 10, 19, 21], fill=hx("#7dd3fc"))
    d.rectangle([15, 14, 16, 17], fill=hx("#ffffff"))
    out["tile_waygate"] = outline_sprite(wg)

    sh = new_sprite()
    d = ImageDraw.Draw(sh)
    bevel_block(sh, 5, 19, 22, 10, hx("#94a3b8"), hx("#cbd5e1"), hx("#475569"))
    bevel_block(sh, 10, 9, 12, 10, hx("#eab308"), hx("#fde047"), hx("#a16207"))
    d.ellipse([13, 4, 18, 9], fill=hx("#38bdf8"))
    sh.putpixel((15, 5), hx("#ffffff"))
    out["tile_shrine"] = outline_sprite(sh)

    # Style 02 Golden-Trimmed Ornate Azure Runic Chest!
    cc = new_sprite()
    d = ImageDraw.Draw(cc)
    bevel_block(cc, 5, 9, 22, 18, hx("#8c5228"), hx("#ba7640"), hx("#573014"))
    d.line([5, 16, 26, 16], fill=OUTLINE)
    d.rectangle([7, 9, 9, 26], fill=hx("#eab308"))
    d.rectangle([22, 9, 24, 26], fill=hx("#eab308"))
    d.rectangle([14, 14, 17, 19], fill=hx("#fde047"))
    for rx, ry in [(11, 12), (12, 11), (12, 13), (19, 12), (20, 11), (20, 13), (11, 20), (12, 22), (19, 20), (20, 22)]:
        cc.putpixel((rx, ry), hx("#5ce1e6"))
    out["tile_cursed_chest"] = outline_sprite(cc)

    trp = new_sprite()
    d = ImageDraw.Draw(trp)
    bevel_block(trp, 5, 5, 22, 22, hx("#334155"), hx("#475569"), hx("#1e293b"))
    for sx in (9, 16, 22):
        for sy in (11, 21):
            d.polygon([(sx, sy - 4), (sx + 2, sy + 2), (sx - 2, sy + 2)], fill=hx("#f1f5f9"))
    out["tile_trap"] = outline_sprite(trp)

    # 7 Detailed SNES Timber & Shingled Roof Shops!
    shop_specs = {
        "tile_shop_smithy": (hx("#b91c1c"), hx("#ef4444"), hx("#94a3b8")),
        "tile_shop_alchemist": (hx("#047857"), hx("#10b981"), hx("#38bdf8")),
        "tile_shop_general": (hx("#b45309"), hx("#f59e0b"), hx("#fde047")),
        "tile_shop_sage": (hx("#4338ca"), hx("#6366f1"), hx("#7dd3fc")),
        "tile_shop_temple": (hx("#a16207"), hx("#eab308"), hx("#fffbeb")),
        "tile_shop_bank": (hx("#334155"), hx("#64748b"), hx("#facc15")),
        "tile_shop_tavern": (hx("#7c2d12"), hx("#c2410c"), hx("#fb923c")),
    }
    for key, (roof_lo, roof_hi, sign) in shop_specs.items():
        sp = new_sprite()
        d = ImageDraw.Draw(sp)
        # Half-timbered cream plaster + oak beams
        bevel_block(sp, 5, 13, 22, 16, hx("#dfd0b4"), hx("#f7ecd5"), hx("#9e8b70"))
        d.rectangle([5, 13, 7, 28], fill=hx("#694020"))
        d.rectangle([24, 13, 26, 28], fill=hx("#694020"))
        # Warm glowing window + arched door
        d.rectangle([8, 17, 12, 21], fill=hx("#fde047"))
        d.rectangle([15, 18, 21, 28], fill=hx("#694020"))
        # Shingled gable roof
        d.polygon([(16, 2), (30, 14), (2, 14)], fill=roof_lo)
        d.polygon([(16, 3), (27, 13), (5, 13)], fill=roof_hi)
        d.line([4, 13, 27, 13], fill=shade(roof_lo, 0.7))
        d.rectangle([14, 7, 18, 11], fill=sign)  # Emblem crest
        out[key] = outline_sprite(sp)

    return out


# === 29 HAND-CRAFTED 16-BIT SNES CHARACTERS, MONSTERS, PETS & BOSSES ===
# Crisp 22x26 pixel grid art matching Chrono Trigger / Style 02 proportions!
HERO_PIXELS = [
    "......................",
    "....HH..........HH....",
    "...HH.MMMMMMMMMM.HH...",
    "...H.MMMMMMMMMMMM.H...",
    ".....MMRRRRRRRRMM.....",
    ".....MMMMMMMMMMMM.....",
    ".....FFAEFFFFAEFF.....",
    ".....FFBEFFFFBEFF.....",
    "......BBBBBBBBBB......",
    "....CCCCBBBBBBCCCC....",
    "...CCCCTTTTTTTTCCCC...",
    "..SSCCCTTTTTTTTCCC.WW.",
    ".SSSSCCGGGGGGGGCCCWWW.",
    "SSRRSSCTTTTTTTTCCC.WW.",
    "SRRRSSCBBBBBBBBCCC.WW.",
    ".SSSS.CCCCCCCCCCCC.WW.",
    "......LLLL..LLLL......",
    "......LLLL..LLLL......",
    ".....OOOOO..OOOOO.....",
]


def draw_snes_hero(
    tunic, cloth_dark, beard, helm, shield_a, shield_b, weapon_col, horn=True, hood=False
) -> Image.Image:
    im = new_sprite()
    pal = {
        "H": hx("#f5eedc") if horn else hx("#d97706"),
        "M": helm if not hood else tunic,
        "R": shade(helm, 1.25) if not hood else shade(tunic, 1.2),
        "F": hx("#ffd6b0") if not hood else shade(tunic, 0.55),
        "A": hx("#ffffff") if not hood else hx("#bae6fd"),
        "E": hx("#1e293b") if not hood else hx("#38bdf8"),
        "B": beard if beard else hx("#ffd6b0"),
        "C": cloth_dark,
        "T": tunic,
        "G": hx("#eab308"),
        "S": shield_a if shield_a else cloth_dark,
        "W": weapon_col,
        "L": hx("#475569"),
        "O": hx("#693b1a"),
    }
    draw_pixel_art(im, HERO_PIXELS, pal, ox=5, oy=7)
    d = ImageDraw.Draw(im)
    if shield_b:
        # Quartered red/white round Norse shield + iron boss!
        d.ellipse([3, 15, 11, 24], fill=shield_a)
        d.pieslice([3, 15, 11, 24], 0, 90, fill=shield_b)
        d.pieslice([3, 15, 11, 24], 180, 270, fill=shield_b)
        d.arc([3, 15, 11, 24], 0, 360, fill=hx("#e5b869"))
        d.rectangle([6, 19, 8, 20], fill=hx("#e2e8f0"))
    # Detailed Battleaxe / Sword / Staff blade
    if horn and not hood:
        d.line([24, 21, 25, 8], fill=hx("#784824"), width=2)
        d.polygon([(24, 6), (29, 5), (29, 13), (24, 11)], fill=weapon_col)
        d.line([29, 6, 29, 12], fill=hx("#ffffff"))
    elif hood:
        d.line([25, 25, 25, 7], fill=hx("#8c5228"), width=2)
        d.ellipse([23, 4, 27, 8], fill=hx("#5ce1e6"))
        im.putpixel((24, 5), hx("#ffffff"))
    return outline_sprite(im)


GOBLIN_PIXELS = [
    "......................",
    "..EE..............EE..",
    "...EEE..GGGGGG..EEE...",
    "....EEGGGGGGGGGGEE....",
    ".....GGGGGGGGGGGG.....",
    ".....GGKKGGGGKKGG.....",
    ".....GGYGGGGGGYGG.....",
    "......GGWKKKKWGG......",
    ".....RRRRRRRRRRRR.....",
    "....RRRRRRRRRRRRRR....",
    "...GGG.RRRRRRRR.GGG...",
    "..GGG..GGGGGGGG..GGWW.",
    ".......GGGGGGGG...WWW.",
    ".......GGG..GGG.......",
    "......GGG....GGG......",
    ".....OOO......OOO.....",
]


def draw_snes_monster_goblin(skin, rag, eye, horn=False, wand=False) -> Image.Image:
    im = new_sprite()
    pal = {
        "E": shade(skin, 1.15),
        "G": skin,
        "K": shade(skin, 0.65),
        "Y": eye,
        "W": hx("#fffbeb"),
        "R": rag,
        "O": shade(skin, 0.7),
    }
    draw_pixel_art(im, GOBLIN_PIXELS, pal, ox=5, oy=9)
    d = ImageDraw.Draw(im)
    if horn:
        d.polygon([(11, 10), (9, 5), (13, 9)], fill=hx("#e6dec8"))
        d.polygon([(20, 10), (22, 5), (18, 9)], fill=hx("#e6dec8"))
    if wand:
        d.line([24, 23, 27, 8], fill=hx("#7c3aed"), width=2)
        d.ellipse([25, 6, 28, 9], fill=hx("#f472b6"))
    return outline_sprite(im)


def generate_characters() -> dict[str, Image.Image]:
    out: dict[str, Image.Image] = {}
    out["hero_huskarl"] = draw_snes_hero(hx("#b91c1c"), hx("#7f1d1d"), hx("#d97706"), hx("#94a3b8"), hx("#b91c1c"), hx("#f1f5f9"), hx("#cbd5e1"), horn=True)
    out["hero_mage"] = draw_snes_hero(hx("#4338ca"), hx("#312e81"), None, hx("#4338ca"), None, None, hx("#7dd3fc"), horn=False, hood=True)
    out["hero_skald"] = draw_snes_hero(hx("#15803d"), hx("#14532d"), hx("#f59e0b"), hx("#ca8a04"), hx("#15803d"), hx("#fde047"), hx("#e2e8f0"), horn=False)
    out["hero_valkyrie"] = draw_snes_hero(hx("#2563eb"), hx("#1e3a8a"), None, hx("#e2e8f0"), hx("#0284c7"), hx("#e0f2fe"), hx("#f8fafc"), horn=True)

    # Monsters
    rat = new_sprite()
    d = ImageDraw.Draw(rat)
    d.ellipse([8, 15, 24, 25], fill=hx("#785a46"))
    d.arc([9, 15, 22, 20], 180, 360, fill=hx("#9c7860"))
    d.ellipse([19, 14, 26, 20], fill=hx("#8f6d56"))
    d.arc([3, 18, 12, 26], 90, 270, fill=hx("#fca5a5"))
    rat.putpixel((23, 16), hx("#ef4444"))
    out["mob_rat"] = outline_sprite(rat)

    out["mob_kobold"] = draw_snes_monster_goblin(hx("#b45309"), hx("#57534e"), hx("#fde047"))
    out["mob_goblin"] = draw_snes_monster_goblin(hx("#4d9941"), hx("#7c4d2b"), hx("#fde047"))
    out["mob_goblin_mage"] = draw_snes_monster_goblin(hx("#3f824e"), hx("#5b21b6"), hx("#38bdf8"), wand=True)

    sp = new_sprite()
    d = ImageDraw.Draw(sp)
    for lx in (5, 7, 9):
        d.line([13, 16, lx, 11 + lx % 3], fill=hx("#3f2e3d"))
        d.line([18, 16, 31 - lx, 11 + lx % 3], fill=hx("#3f2e3d"))
        d.line([13, 19, lx, 25], fill=hx("#3f2e3d"))
        d.line([18, 19, 31 - lx, 25], fill=hx("#3f2e3d"))
    d.ellipse([10, 12, 21, 23], fill=hx("#2e2130"))
    d.ellipse([12, 16, 19, 22], fill=hx("#6b21a8"))
    sp.putpixel((14, 14), hx("#ef4444"))
    sp.putpixel((17, 14), hx("#ef4444"))
    out["mob_spider"] = outline_sprite(sp)

    out["mob_skeleton"] = draw_snes_monster_goblin(hx("#e2e8f0"), hx("#475569"), hx("#38bdf8"))
    out["mob_draugr"] = draw_snes_monster_goblin(hx("#5c8a7a"), hx("#334155"), hx("#5ce1e6"), horn=True)
    out["mob_wight"] = draw_snes_monster_goblin(hx("#7dd3fc"), hx("#1e3a8a"), hx("#ffffff"), horn=True, wand=True)
    out["mob_ghoul"] = draw_snes_monster_goblin(hx("#6b7f5a"), hx("#7f1d1d"), hx("#facc15"))

    def quad(body, hi, eye, fiery=False):
        im = new_sprite()
        d = ImageDraw.Draw(im)
        for lx in (8, 12, 18, 22):
            d.rectangle([lx, 20, lx + 2, 27], fill=shade(body, 0.72))
        d.ellipse([7, 13, 23, 21], fill=body)
        d.arc([9, 13, 21, 17], 180, 360, fill=hi)
        d.ellipse([18, 9, 27, 17], fill=body)
        d.polygon([(19, 10), (20, 5), (22, 10)], fill=hi)
        d.polygon([(23, 10), (25, 5), (26, 10)], fill=hi)
        d.polygon([(8, 15), (4, 11), (8, 18)], fill=hi if fiery else body)
        im.putpixel((23, 12), eye)
        return outline_sprite(im)

    out["mob_wolf"] = quad(hx("#788599"), hx("#cbd5e1"), hx("#fde047"))
    out["mob_hound"] = quad(hx("#991b1b"), hx("#f97316"), hx("#fde047"), fiery=True)

    def giant(body, hi, armor, eye, crown=False, fire=False, dragon=False):
        im = new_sprite()
        d = ImageDraw.Draw(im)
        if dragon:
            # Winged horned wyrm/drake silhouette
            d.polygon([(3, 16), (9, 5), (15, 13), (11, 20)], fill=shade(body, 0.78))
            d.polygon([(28, 16), (22, 5), (16, 13), (20, 20)], fill=shade(body, 0.78))
            d.line([4, 15, 9, 6], fill=hi)
            d.line([27, 15, 22, 6], fill=hi)
            d.polygon([(11, 26), (13, 14), (19, 14), (21, 26)], fill=body)
            d.rectangle([14, 15, 17, 24], fill=armor)  # belly scales
            d.polygon([(11, 9), (16, 4), (21, 9), (19, 15), (13, 15)], fill=hi)  # snouted head
            d.polygon([(12, 7), (8, 2), (14, 5)], fill=hx("#fde047"))
            d.polygon([(20, 7), (24, 2), (18, 5)], fill=hx("#fde047"))
            im.putpixel((14, 9), eye)
            im.putpixel((18, 9), eye)
            im.putpixel((14, 13), hx("#fffbeb"))
            im.putpixel((17, 13), hx("#fffbeb"))
            return outline_sprite(im)
        d.rectangle([8, 22, 13, 29], fill=shade(body, 0.72))
        d.rectangle([18, 22, 23, 29], fill=shade(body, 0.72))
        d.rounded_rectangle([7, 12, 24, 23], radius=3, fill=armor)
        d.line([8, 13, 23, 13], fill=shade(armor, 1.3))
        d.ellipse([10, 4, 21, 13], fill=body)
        d.arc([11, 4, 20, 9], 180, 360, fill=hi)
        im.putpixel((13, 8), eye)
        im.putpixel((18, 8), eye)
        if crown:
            d.polygon([(11, 5), (13, 1), (16, 4), (19, 1), (20, 5)], fill=hx("#facc15"))
        if fire:
            d.polygon([(16, 1), (20, 6), (12, 6)], fill=hx("#fb923c"))
        d.line([25, 25, 27, 6], fill=hx("#784824"), width=2)
        d.rectangle([23, 4, 29, 9], fill=hx("#cbd5e1"))
        return outline_sprite(im)

    out["mob_troll"] = giant(hx("#4d7c5c"), hx("#73a882"), hx("#574330"), hx("#facc15"))
    out["mob_jotun"] = giant(hx("#5ea9db"), hx("#a5dcff"), hx("#355c82"), hx("#ffffff"), crown=True)
    out["mob_fire_giant"] = giant(hx("#c2410c"), hx("#fb923c"), hx("#451a03"), hx("#fef08a"), fire=True)
    out["mob_drake"] = giant(hx("#dc2626"), hx("#fb923c"), hx("#991b1b"), hx("#fde047"), dragon=True)
    out["mob_fallen"] = giant(hx("#475569"), hx("#94a3b8"), hx("#7f1d1d"), hx("#f43f5e"), crown=True)
    out["mob_wyrm"] = giant(hx("#6d28d9"), hx("#a78bfa"), hx("#3b0764"), hx("#fde047"), dragon=True)

    ld = draw_snes_hero(hx("#eab308"), hx("#b45309"), hx("#ffffff"), hx("#f5c242"), hx("#ca8a04"), hx("#fde047"), hx("#e2e8f0"), horn=False)
    out["mob_loot_dwarf"] = ld

    rv = new_sprite()
    d = ImageDraw.Draw(rv)
    d.ellipse([9, 10, 21, 23], fill=hx("#1e293b"))
    d.ellipse([13, 6, 22, 14], fill=hx("#334155"))
    d.polygon([(21, 9), (26, 11), (21, 12)], fill=hx("#f59e0b"))
    rv.putpixel((18, 9), hx("#38bdf8"))
    out["pet_raven"] = outline_sprite(rv)

    out["pet_wolf"] = quad(hx("#94a3b8"), hx("#e2e8f0"), hx("#38bdf8"))

    out["boss_grishnak"] = giant(hx("#3f7a38"), hx("#68b058"), hx("#991b1b"), hx("#ef4444"), crown=True)
    out["boss_halvdan"] = giant(hx("#5c8a7a"), hx("#99c7b6"), hx("#1e293b"), hx("#38bdf8"), crown=True)
    out["boss_hrungnir"] = giant(hx("#4f91c2"), hx("#99d5ff"), hx("#38bdf8"), hx("#ffffff"), crown=True)
    out["boss_surtur"] = giant(hx("#b91c1c"), hx("#fb923c"), hx("#291310"), hx("#fef08a"), crown=True, fire=True)
    out["boss_abyssal"] = giant(hx("#4c1d95"), hx("#c084fc"), hx("#1e1b4b"), hx("#5ce1e6"), dragon=True)

    return out


# === 55 ITEM ICONS (32x32 SNES RPG Icons) ===
def generate_items() -> dict[str, Image.Image]:
    out: dict[str, Image.Image] = {}

    def sword_icon(light, dark, hilt, aura=None):
        im = new_sprite()
        d = ImageDraw.Draw(im)
        if aura:
            im.putpixel((8, 9), aura)
            im.putpixel((23, 18), aura)
        d.line([6, 25, 24, 7], fill=dark, width=3)
        d.line([7, 24, 24, 7], fill=light, width=1)
        im.putpixel((25, 6), hx("#ffffff"))
        d.line([9, 17, 14, 22], fill=hilt, width=2)
        d.rectangle([5, 24, 7, 26], fill=hilt)
        return outline_sprite(im)

    out["item_dagger"] = sword_icon(hx("#f8fafc"), hx("#64748b"), hx("#eab308"))
    out["item_sword"] = sword_icon(hx("#f8fafc"), hx("#94a3b8"), hx("#eab308"))
    out["item_sword_gold"] = sword_icon(hx("#fef9c3"), hx("#ca8a04"), hx("#f59e0b"), hx("#fde047"))
    out["item_sword_frost"] = sword_icon(hx("#e0f2fe"), hx("#0284c7"), hx("#94a3b8"), hx("#7dd3fc"))
    out["item_sword_fire"] = sword_icon(hx("#fef08a"), hx("#dc2626"), hx("#92400e"), hx("#fb923c"))

    ax = new_sprite()
    d = ImageDraw.Draw(ax)
    d.line([7, 26, 22, 8], fill=hx("#8c5228"), width=2)
    d.polygon([(17, 7), (26, 5), (26, 17), (18, 15)], fill=hx("#94a3b8"))
    d.line([25, 6, 25, 16], fill=hx("#f8fafc"))
    out["item_axe"] = outline_sprite(ax)

    def spear_icon(col, tip, accent=None):
        im = new_sprite()
        d = ImageDraw.Draw(im)
        d.line([5, 26, 21, 10], fill=col, width=2)
        d.polygon([(20, 10), (27, 4), (22, 12)], fill=tip)
        if accent:
            im.putpixel((19, 12), accent)
            im.putpixel((26, 5), hx("#ffffff"))
        return outline_sprite(im)

    out["item_spear"] = spear_icon(hx("#8c5228"), hx("#e2e8f0"))
    out["item_gungnir"] = spear_icon(hx("#ca8a04"), hx("#7dd3fc"), hx("#fde047"))

    def hammer_icon(head, hi):
        im = new_sprite()
        d = ImageDraw.Draw(im)
        d.line([7, 26, 20, 12], fill=hx("#8c5228"), width=2)
        bevel_block(im, 14, 5, 12, 9, head, hi, shade(head, 0.7))
        return outline_sprite(im)

    out["item_hammer"] = hammer_icon(hx("#94a3b8"), hx("#e2e8f0"))
    out["item_hammer_lightning"] = hammer_icon(hx("#38bdf8"), hx("#fef08a"))

    st = new_sprite()
    d = ImageDraw.Draw(st)
    d.line([8, 26, 21, 9], fill=hx("#8c5228"), width=2)
    d.ellipse([19, 4, 26, 11], fill=hx("#38bdf8"))
    st.putpixel((21, 6), hx("#ffffff"))
    out["item_staff"] = outline_sprite(st)

    def shield_icon(col, trim):
        im = new_sprite()
        d = ImageDraw.Draw(im)
        d.ellipse([5, 5, 26, 26], fill=col)
        d.arc([5, 5, 26, 26], 0, 360, fill=trim)
        d.ellipse([13, 13, 18, 18], fill=hx("#e2e8f0"))
        return outline_sprite(im)

    out["item_shield_wood"] = shield_icon(hx("#9c5f2b"), hx("#e5b869"))
    out["item_shield_iron"] = shield_icon(hx("#64748b"), hx("#cbd5e1"))
    out["item_shield_frost"] = shield_icon(hx("#0284c7"), hx("#bae6fd"))

    def armor_icon(col, hi, trim):
        im = new_sprite()
        d = ImageDraw.Draw(im)
        bevel_block(im, 8, 7, 16, 18, col, hi, shade(col, 0.7))
        d.rectangle([4, 7, 9, 14], fill=col)
        d.rectangle([23, 7, 27, 14], fill=col)
        d.rectangle([13, 7, 18, 10], fill=CLEAR)
        d.line([8, 18, 23, 18], fill=trim)
        return outline_sprite(im)

    out["item_armor_leather"] = armor_icon(hx("#9c5f2b"), hx("#c48145"), hx("#e5b869"))
    out["item_armor_mail"] = armor_icon(hx("#64748b"), hx("#cbd5e1"), hx("#e5b869"))
    out["item_armor_scale"] = armor_icon(hx("#22c55e"), hx("#86efac"), hx("#facc15"))
    out["item_armor_plate"] = armor_icon(hx("#cbd5e1"), hx("#ffffff"), hx("#f59e0b"))

    def helm_icon(col, hi, horn=False):
        im = new_sprite()
        d = ImageDraw.Draw(im)
        d.chord([7, 8, 24, 24], 180, 360, fill=col)
        d.rectangle([7, 15, 24, 21], fill=shade(col, 0.8))
        d.line([9, 10, 22, 10], fill=hi)
        if horn:
            d.polygon([(8, 13), (3, 7), (7, 10)], fill=hx("#f5eedc"))
            d.polygon([(23, 13), (28, 7), (24, 10)], fill=hx("#f5eedc"))
        return outline_sprite(im)

    out["item_helm_leather"] = helm_icon(hx("#9c5f2b"), hx("#c48145"))
    out["item_helm_iron"] = helm_icon(hx("#94a3b8"), hx("#f8fafc"), horn=True)

    ci = new_sprite()
    d = ImageDraw.Draw(ci)
    d.ellipse([6, 11, 25, 21], fill=hx("#f5c242"))
    d.ellipse([9, 13, 22, 19], fill=CLEAR)
    d.rectangle([14, 9, 17, 13], fill=hx("#38bdf8"))
    out["item_circlet"] = outline_sprite(ci)

    br = new_sprite()
    bevel_block(br, 6, 10, 8, 13, hx("#94a3b8"), hx("#e2e8f0"), hx("#475569"))
    bevel_block(br, 18, 10, 8, 13, hx("#94a3b8"), hx("#e2e8f0"), hx("#475569"))
    out["item_bracers"] = outline_sprite(br)

    gl = new_sprite()
    bevel_block(gl, 8, 10, 14, 13, hx("#8c5228"), hx("#c48145"), hx("#5c3518"))
    d = ImageDraw.Draw(gl)
    d.rectangle([10, 6, 13, 10], fill=hx("#8c5228"))
    d.rectangle([15, 5, 18, 10], fill=hx("#8c5228"))
    d.rectangle([20, 7, 23, 12], fill=hx("#8c5228"))
    out["item_gloves"] = outline_sprite(gl)

    def boot_icon(col, trim):
        im = new_sprite()
        bevel_block(im, 9, 7, 8, 17, col, trim, shade(col, 0.7))
        bevel_block(im, 9, 19, 15, 6, col, trim, shade(col, 0.7))
        return outline_sprite(im)

    out["item_boots"] = boot_icon(hx("#8c5228"), hx("#c48145"))
    out["item_boots_gold"] = boot_icon(hx("#d97706"), hx("#fde047"))

    def cloak_icon(col, hi):
        im = new_sprite()
        d = ImageDraw.Draw(im)
        d.polygon([(11, 6), (20, 6), (25, 25), (6, 25)], fill=col)
        d.rectangle([12, 6, 19, 9], fill=hi)
        return outline_sprite(im)

    out["item_cloak"] = cloak_icon(hx("#15803d"), hx("#e5b869"))
    out["item_cloak_dark"] = cloak_icon(hx("#4c1d95"), hx("#a78bfa"))

    def ring_icon(col, gem):
        im = new_sprite()
        d = ImageDraw.Draw(im)
        d.ellipse([7, 9, 24, 24], fill=col)
        d.ellipse([11, 13, 20, 20], fill=CLEAR)
        d.rectangle([14, 6, 17, 10], fill=gem)
        return outline_sprite(im)

    out["item_ring_gold"] = ring_icon(hx("#f5c242"), hx("#fef08a"))
    out["item_ring_ruby"] = ring_icon(hx("#f5c242"), hx("#ef4444"))
    out["item_ring_iron"] = ring_icon(hx("#94a3b8"), hx("#38bdf8"))

    def amulet_icon(cord, gem):
        im = new_sprite()
        d = ImageDraw.Draw(im)
        d.arc([7, 5, 24, 20], 160, 380, fill=cord)
        d.polygon([(16, 15), (21, 21), (16, 26), (11, 21)], fill=gem)
        im.putpixel((15, 19), hx("#ffffff"))
        return outline_sprite(im)

    out["item_amulet_emerald"] = amulet_icon(hx("#e5b869"), hx("#10b981"))
    out["item_amulet_dark"] = amulet_icon(hx("#94a3b8"), hx("#a855f7"))

    def belt_icon(col, buckle):
        im = new_sprite()
        bevel_block(im, 5, 12, 22, 8, col, shade(col, 1.25), shade(col, 0.7))
        bevel_block(im, 13, 11, 6, 10, buckle, hx("#fffbeb"), shade(buckle, 0.75))
        return outline_sprite(im)

    out["item_belt"] = belt_icon(hx("#8c5228"), hx("#e5b869"))
    out["item_belt_gold"] = belt_icon(hx("#b45309"), hx("#fde047"))

    for key, col in [
        ("item_pack", hx("#8c5228")),
        ("item_pack_dwarf", hx("#64748b")),
        ("item_bag_holding", hx("#6d28d9")),
        ("item_pouch", hx("#a16207")),
    ]:
        pk = new_sprite()
        bevel_block(pk, 7, 8, 18, 17, col, shade(col, 1.3), shade(col, 0.7))
        d = ImageDraw.Draw(pk)
        d.rectangle([12, 13, 19, 17], fill=hx("#e5b869"))
        out[key] = outline_sprite(pk)
    out["item_chest"] = generate_tiles()["tile_cursed_chest"]

    for key, col, hi in [
        ("item_potion_red", hx("#dc2626"), hx("#fca5a5")),
        ("item_potion_blue", hx("#2563eb"), hx("#93c5fd")),
        ("item_potion_amber", hx("#d97706"), hx("#fde047")),
        ("item_potion_purple", hx("#9333ea"), hx("#e9d5ff")),
        ("item_potion_green", hx("#16a34a"), hx("#86efac")),
    ]:
        pt = new_sprite()
        d = ImageDraw.Draw(pt)
        d.rectangle([13, 5, 18, 7], fill=hx("#b48342"))
        d.rectangle([14, 7, 17, 11], fill=hx("#cbd5e1"))
        d.ellipse([7, 11, 24, 26], fill=col)
        d.arc([9, 13, 18, 22], 130, 240, fill=hi)
        pt.putpixel((11, 15), hx("#ffffff"))
        out[key] = outline_sprite(pt)

    for key, col, ribbon in [
        ("item_scroll", hx("#efe2be"), hx("#dc2626")),
        ("item_scroll_gold", hx("#fef08a"), hx("#38bdf8")),
    ]:
        sc = new_sprite()
        bevel_block(sc, 8, 6, 16, 20, col, hx("#ffffff"), hx("#bfa776"))
        d = ImageDraw.Draw(sc)
        d.rectangle([6, 6, 25, 9], fill=hx("#d6c394"))
        d.rectangle([6, 23, 25, 26], fill=hx("#d6c394"))
        d.line([11, 13, 20, 13], fill=ribbon)
        d.line([11, 17, 18, 17], fill=hx("#38bdf8"))
        out[key] = outline_sprite(sc)

    for key, gem in [
        ("item_wand_frost", hx("#38bdf8")),
        ("item_wand_fire", hx("#fb923c")),
        ("item_wand_lightning", hx("#facc15")),
    ]:
        wd = new_sprite()
        d = ImageDraw.Draw(wd)
        d.line([6, 25, 22, 9], fill=hx("#9c6b35"), width=2)
        d.ellipse([21, 5, 26, 10], fill=gem)
        wd.putpixel((23, 7), hx("#ffffff"))
        out[key] = outline_sprite(wd)

    fd = new_sprite()
    d = ImageDraw.Draw(fd)
    d.ellipse([6, 11, 22, 23], fill=hx("#9c4221"))
    d.rectangle([20, 14, 27, 18], fill=hx("#f5eedc"))
    out["item_food"] = outline_sprite(fd)

    md = new_sprite()
    d = ImageDraw.Draw(md)
    d.polygon([(7, 23), (12, 11), (25, 9), (16, 25)], fill=hx("#c7b28a"))
    d.rectangle([10, 9, 24, 12], fill=hx("#e5b869"))
    out["item_mead"] = outline_sprite(md)

    tm = new_sprite()
    bevel_block(tm, 7, 5, 18, 22, hx("#4338ca"), hx("#818cf8"), hx("#1e1b4b"))
    d = ImageDraw.Draw(tm)
    d.rectangle([14, 11, 17, 19], fill=hx("#fde047"))
    d.rectangle([12, 14, 19, 16], fill=hx("#fde047"))
    out["item_tome"] = outline_sprite(tm)

    gm = new_sprite()
    d = ImageDraw.Draw(gm)
    d.polygon([(16, 5), (25, 14), (16, 26), (7, 14)], fill=hx("#ef4444"))
    d.polygon([(16, 7), (21, 14), (16, 20), (11, 14)], fill=hx("#fca5a5"))
    gm.putpixel((14, 10), hx("#ffffff"))
    out["item_gem"] = outline_sprite(gm)

    # Distinct scattered shiny gold coins (matching Style 02 floor coins!)
    gd = new_sprite()
    d = ImageDraw.Draw(gd)
    for cx, cy in [(6, 19), (19, 20), (11, 13), (21, 12), (14, 22), (15, 15)]:
        d.ellipse([cx, cy, cx + 6, cy + 5], fill=OUTLINE)
        d.ellipse([cx + 1, cy + 1, cx + 5, cy + 4], fill=hx("#d97706"))
        d.ellipse([cx + 1, cy, cx + 5, cy + 3], fill=hx("#facc15"))
        gd.putpixel((cx + 2, cy + 1), hx("#fffbeb"))
    out["item_gold"] = gd

    return out


def save_previews(sprites: dict[str, Image.Image]):
    os.makedirs(SCRATCH_DIR, exist_ok=True)
    keys = sorted(sprites.keys())
    cols = 13
    rows = math.ceil(len(keys) / cols)
    sheet = Image.new("RGBA", (cols * TILE_SIZE, rows * TILE_SIZE), (29, 24, 36, 255))
    for i, k in enumerate(keys):
        sheet.paste(sprites[k], ((i % cols) * TILE_SIZE, (i // cols) * TILE_SIZE), sprites[k])
    sheet.resize((sheet.width * 2, sheet.height * 2), Image.Resampling.NEAREST).save(
        os.path.join(SCRATCH_DIR, "snes_atlas_preview.png")
    )

    rw, rh = 11, 8
    room = Image.new("RGBA", (rw * TILE_SIZE, rh * TILE_SIZE), (29, 24, 36, 255))
    for y in range(rh):
        for x in range(rw):
            sx, sy = x * TILE_SIZE, y * TILE_SIZE
            if y == 0 or y == rh - 1 or x == 0 or x == rw - 1:
                room.paste(sprites["tile_wall_top_mines_0"], (sx, sy))
            elif y == 1:
                t = sprites["tile_door_closed"] if x == 3 else sprites[f"tile_wall_front_mines_{x % 2}"]
                room.paste(t, (sx, sy))
            else:
                v = 1 if (x + y) % 3 == 0 else 0
                room.paste(sprites[f"tile_floor_mines_{v}"], (sx, sy))
    for tx in (2, 6, 9):
        room.paste(sprites["tile_wall_torch_0"], (tx * TILE_SIZE, 1 * TILE_SIZE), sprites["tile_wall_torch_0"])
    room.paste(sprites["hero_huskarl"], (3 * TILE_SIZE, 4 * TILE_SIZE), sprites["hero_huskarl"])
    room.paste(sprites["mob_draugr"], (7 * TILE_SIZE, 4 * TILE_SIZE), sprites["mob_draugr"])
    room.paste(sprites["tile_cursed_chest"], (5 * TILE_SIZE, 4 * TILE_SIZE), sprites["tile_cursed_chest"])
    room.paste(sprites["item_gold"], (2 * TILE_SIZE, 5 * TILE_SIZE), sprites["item_gold"])
    room.paste(sprites["item_gold"], (8 * TILE_SIZE, 5 * TILE_SIZE), sprites["item_gold"])

    room.resize((room.width * 3, room.height * 3), Image.Resampling.NEAREST).save(
        os.path.join(SCRATCH_DIR, "snes_room_preview.png")
    )


def main():
    sprites: dict[str, Image.Image] = {}
    sprites.update(generate_tiles())
    sprites.update(generate_characters())
    sprites.update(generate_items())

    keys = sorted(sprites.keys())
    cols = math.ceil(math.sqrt(len(keys)))
    rows = math.ceil(len(keys) / cols)
    atlas = Image.new("RGBA", (cols * TILE_SIZE, rows * TILE_SIZE), CLEAR)
    coords = {}

    for idx, key in enumerate(keys):
        col = idx % cols
        row = idx // cols
        atlas.paste(sprites[key], (col * TILE_SIZE, row * TILE_SIZE))
        coords[key] = [col, row]

    buf = io.BytesIO()
    atlas.save(buf, format="WEBP", lossless=True, quality=100, method=6)
    webp_bytes = buf.getvalue()
    b64 = base64.b64encode(webp_bytes).decode("ascii")
    data_url = f"data:image/webp;base64,{b64}"

    ts_content = (
        "// Auto-generated by scripts/generate_snes_atlas.py (16-bit SNES Golden Age 32x32 pixel atlas).\n"
        f"export const BLENDER_ATLAS_TILE_SIZE = {TILE_SIZE};\n"
        f"export const BLENDER_ATLAS_COORDS: Record<string, [number, number]> = {json.dumps(coords, indent=2)};\n"
        f'export const BLENDER_ATLAS_WEBP_DATA_URL = "{data_url}";\n'
    )
    with open(OUT_TS, "w", encoding="utf-8") as f:
        f.write(ts_content)

    save_previews(sprites)
    print(
        f"Generated {len(keys)} 16-bit SNES 32x32 sprites into {cols}x{rows} lossless WebP atlas "
        f"({len(webp_bytes) / 1024:.1f} KB binary, {len(ts_content) / 1024:.1f} KB TS)."
    )


if __name__ == "__main__":
    main()
