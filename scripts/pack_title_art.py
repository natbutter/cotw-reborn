"""Pack Blender 3D title screen renders & classic capsule art into src/render/titleArtData.ts."""

from __future__ import annotations

import base64
import io
import os
import numpy as np
from PIL import Image, ImageFilter

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RENDER_DIR = os.path.join(ROOT, "scripts", ".blender_title_renders")
CAPSULE_JPG = os.path.join(ROOT, "capsule_616x353.jpg")
OUT_TITLE_TS = os.path.join(ROOT, "src", "render", "titleArtData.ts")
QA_DIR = os.environ.get("COTW_QA_DIR", os.path.join(ROOT, "scripts", ".scratch"))


def apply_bloom_rgb(img: Image.Image, threshold: int = 185, radius: float = 10.0, intensity: float = 0.55) -> Image.Image:
    """Apply subtle deterministic additive bloom to bright emissive highlights (RGB)."""
    arr = np.asarray(img.convert("RGB"), dtype=np.float32)
    luma = arr.max(axis=2)
    mask = np.clip((luma - threshold) / max(1.0, 255.0 - threshold), 0.0, 1.0)
    bright = np.clip(arr * mask[:, :, None], 0, 255).astype(np.uint8)
    glow = Image.fromarray(bright, mode="RGB").filter(ImageFilter.GaussianBlur(radius=radius))
    glow_arr = np.asarray(glow, dtype=np.float32)
    out = np.clip(arr + glow_arr * intensity, 0, 255).astype(np.uint8)
    return Image.fromarray(out, mode="RGB")


def apply_bloom_rgba(img: Image.Image, threshold: int = 195, radius: float = 7.0, intensity: float = 0.48) -> Image.Image:
    """Apply subtle additive bloom to bright highlights while keeping clean alpha."""
    rgba = img.convert("RGBA")
    arr = np.asarray(rgba, dtype=np.float32)
    rgb = arr[:, :, :3]
    alpha = arr[:, :, 3] / 255.0
    luma = rgb.max(axis=2) * alpha
    mask = np.clip((luma - threshold) / max(1.0, 255.0 - threshold), 0.0, 1.0)
    bright_rgb = np.clip(rgb * mask[:, :, None], 0, 255).astype(np.uint8)
    bright_a = np.clip(mask * 255.0, 0, 255).astype(np.uint8)
    glow_rgb = np.asarray(
        Image.fromarray(bright_rgb, mode="RGB").filter(ImageFilter.GaussianBlur(radius=radius)),
        dtype=np.float32,
    )
    glow_a = np.asarray(
        Image.fromarray(bright_a, mode="L").filter(ImageFilter.GaussianBlur(radius=radius)),
        dtype=np.float32,
    ) / 255.0

    out_rgb = np.clip(rgb + glow_rgb * intensity, 0, 255)
    out_a = np.clip(np.maximum(alpha, glow_a * intensity * 0.85) * 255.0, 0, 255)
    out = np.dstack([out_rgb, out_a]).astype(np.uint8)
    return Image.fromarray(out, mode="RGBA")


def encode_webp_data_url(img: Image.Image, quality: int = 85) -> tuple[str, int]:
    buf = io.BytesIO()
    img.save(buf, format="WEBP", quality=quality, method=6)
    raw = buf.getvalue()
    b64 = base64.b64encode(raw).decode("ascii")
    return f"data:image/webp;base64,{b64}", len(raw)


def pack_title_art():
    bg_path = os.path.join(RENDER_DIR, "reborn_bg.png")
    logo_path = os.path.join(RENDER_DIR, "reborn_logo.png")
    if not os.path.exists(bg_path) or not os.path.exists(logo_path):
        raise FileNotFoundError(
            f"Missing Blender title renders in {RENDER_DIR}. "
            "Run Blender first: /Applications/Blender.app/Contents/MacOS/Blender -b --python scripts/render_blender_title.py"
        )
    if not os.path.exists(CAPSULE_JPG):
        raise FileNotFoundError(f"Missing classic capsule image at {CAPSULE_JPG}")

    # 1. Classic capsule_616x353.jpg
    classic_img = Image.open(CAPSULE_JPG).convert("RGB")
    classic_url, classic_bytes = encode_webp_data_url(classic_img, quality=86)

    # 2. Reborn 3D Norse Citadel backdrop (960x540)
    bg_raw = Image.open(bg_path).convert("RGB")
    bg_bloom = apply_bloom_rgb(bg_raw, threshold=205, radius=9.0, intensity=0.35)
    bg_url, bg_bytes = encode_webp_data_url(bg_bloom, quality=84)

    # 3. Reborn 3D Forged Logo Crest (960x360 RGBA)
    logo_raw = Image.open(logo_path).convert("RGBA")
    logo_bloom = apply_bloom_rgba(logo_raw, threshold=215, radius=6.0, intensity=0.28)
    logo_url, logo_bytes = encode_webp_data_url(logo_bloom, quality=88)

    # 4. 5x2 Dwarf Huskarl Slash Sprite Sheet (1600x640 RGBA)
    cols, rows = 5, 2
    fw, fh = 320, 320
    frame_count = 10
    sheet = Image.new("RGBA", (cols * fw, rows * fh), (0, 0, 0, 0))
    for i in range(frame_count):
        fpath = os.path.join(RENDER_DIR, f"hero_slash_{i:02d}.png")
        if not os.path.exists(fpath):
            raise FileNotFoundError(f"Missing hero slash frame: {fpath}")
        fr = Image.open(fpath).convert("RGBA")
        if fr.size != (fw, fh):
            fr = fr.resize((fw, fh), Image.Resampling.LANCZOS)
        fr_bloom = apply_bloom_rgba(fr, threshold=215, radius=5.0, intensity=0.28)
        cx = (i % cols) * fw
        cy = (i // cols) * fh
        sheet.paste(fr_bloom, (cx, cy), fr_bloom)

    sheet_url, sheet_bytes = encode_webp_data_url(sheet, quality=85)

    # Write QA inspection PNGs
    os.makedirs(QA_DIR, exist_ok=True)
    bg_bloom.save(os.path.join(QA_DIR, "title_reborn_bg_qa.png"))
    logo_bloom.save(os.path.join(QA_DIR, "title_reborn_logo_qa.png"))
    sheet.save(os.path.join(QA_DIR, "title_hero_sheet_qa.png"))

    ts = (
        "// Auto-generated by scripts/pack_title_art.py (Blender 3D Title Screen Assets).\n"
        "// Never hand-edit this file; regenerate via scripts/render_blender_title.py + scripts/pack_title_art.py.\n"
        f'export const TITLE_CLASSIC_WEBP_DATA_URL = "{classic_url}";\n'
        f'export const TITLE_KEY_ART_WEBP_DATA_URL = "{bg_url}";\n'
        f'export const TITLE_REBORN_LOGO_WEBP_DATA_URL = "{logo_url}";\n'
        f'export const TITLE_HERO_SLASH_SHEET_WEBP_DATA_URL = "{sheet_url}";\n'
        "export const TITLE_HERO_SLASH_META = {\n"
        f"  cols: {cols},\n"
        f"  rows: {rows},\n"
        f"  frameWidth: {fw},\n"
        f"  frameHeight: {fh},\n"
        f"  frameCount: {frame_count},\n"
        "} as const;\n"
    )
    with open(OUT_TITLE_TS, "w", encoding="utf-8") as f:
        f.write(ts)

    total_kb = (classic_bytes + bg_bytes + logo_bytes + sheet_bytes) / 1024.0
    print(
        f"Generated titleArtData.ts ({total_kb:.1f} KB WebP total: "
        f"classic={classic_bytes/1024:.1f}KB, bg={bg_bytes/1024:.1f}KB, "
        f"logo={logo_bytes/1024:.1f}KB, heroSheet={sheet_bytes/1024:.1f}KB)."
    )


if __name__ == "__main__":
    pack_title_art()
