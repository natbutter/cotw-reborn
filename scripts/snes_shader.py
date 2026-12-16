"""Shared Style 02 (16-Bit SNES Golden Age RPG) pixel-art shader, ramps, and reference extractors."""

from __future__ import annotations

import math
import os
import cv2
import numpy as np
from PIL import Image, ImageEnhance

TILE_SIZE = 64
OUTLINE_RGB = np.array([32, 22, 36], dtype=np.uint8)  # #201624 warm dark plum-charcoal

_SCRIPTS_DIR = os.path.dirname(os.path.abspath(__file__))
_STYLE_REF_DIR = os.environ.get("COTW_STYLE_REF_DIR", os.path.join(_SCRIPTS_DIR, ".style_refs"))
STYLE02_V2_PATH = os.environ.get(
    "COTW_STYLE02_V2",
    os.path.join(_STYLE_REF_DIR, "norse_dungeon_snes_16bit_v2.jpg"),
)
STYLE02_V1_PATH = os.environ.get(
    "COTW_STYLE02_V1",
    os.path.join(_STYLE_REF_DIR, "norse_dungeon_snes_16bit.jpg"),
)


def _hex(s: str) -> tuple[int, int, int]:
    s = s.lstrip("#")
    return (int(s[0:2], 16), int(s[2:4], 16), int(s[4:6], 16))


# 5-tone hue-shifted SNES color ramps: [deep_shadow, shadow, mid, highlight, specular]
RAMPS: dict[str, list[tuple[int, int, int]]] = {
    "steel": [_hex("#262738"), _hex("#4b536b"), _hex("#828ea8"), _hex("#bec8d9"), _hex("#f2f6fc")],
    "dark_steel": [_hex("#181624"), _hex("#303347"), _hex("#4f566e"), _hex("#7c87a3"), _hex("#b8c4d9")],
    "gold": [_hex("#4a2411"), _hex("#8f521a"), _hex("#cf8b25"), _hex("#f5c647"), _hex("#fff3ad")],
    "bronze": [_hex("#401d12"), _hex("#783e1f"), _hex("#b06530"), _hex("#de9754"), _hex("#facc89")],
    "leather": [_hex("#2e1615"), _hex("#592f21"), _hex("#874c31"), _hex("#b06e46"), _hex("#d4986a")],
    "wood": [_hex("#2b1713"), _hex("#522f20"), _hex("#7a4a30"), _hex("#a66d47"), _hex("#c99163")],
    "skin": [_hex("#572824"), _hex("#944d3b"), _hex("#c97957"), _hex("#eda47e"), _hex("#ffd4b3")],
    "crimson": [_hex("#380e1f"), _hex("#73192b"), _hex("#b02937"), _hex("#e04c46"), _hex("#ff8e6e")],
    "amber": [_hex("#4d1a10"), _hex("#943814"), _hex("#db691c"), _hex("#f7a12f"), _hex("#ffe478")],
    "emerald": [_hex("#122b22"), _hex("#215736"), _hex("#378749"), _hex("#62b55b"), _hex("#a8e07e")],
    "moss": [_hex("#1d2e1c"), _hex("#365428"), _hex("#577a35"), _hex("#80a647"), _hex("#add16b")],
    "cobalt": [_hex("#151a42"), _hex("#263475"), _hex("#3d5ea8"), _hex("#6392d9"), _hex("#9ec9f7")],
    "frost": [_hex("#192a4a"), _hex("#295282"), _hex("#428bbd"), _hex("#7cccf0"), _hex("#dcf8ff")],
    "violet": [_hex("#24133b"), _hex("#462470"), _hex("#733fa8"), _hex("#a66ed9"), _hex("#dbb8ff")],
    "fur_grey": [_hex("#212230"), _hex("#3f4359"), _hex("#676d87"), _hex("#969eb5"), _hex("#cdd4e3")],
    "fur_brown": [_hex("#291615"), _hex("#4d2b22"), _hex("#754533"), _hex("#9e674d"), _hex("#c79171")],
    "fur_white": [_hex("#444e69"), _hex("#7a8aa6"), _hex("#b0c0d6"), _hex("#dce6f2"), _hex("#f7fbff")],
    "bone": [_hex("#423942"), _hex("#786c6b"), _hex("#b0a496"), _hex("#ded3bf"), _hex("#f7f0de")],
    "goblin": [_hex("#1b2b21"), _hex("#315239"), _hex("#4e7a52"), _hex("#75a36e"), _hex("#a5cc91")],
    "ghoul": [_hex("#223330"), _hex("#3f5e56"), _hex("#658c7b"), _hex("#93baa4"), _hex("#c8e3cf")],
    "obsidian": [_hex("#120f1a"), _hex("#241f30"), _hex("#3d354f"), _hex("#5f5475"), _hex("#8c80a6")],
    "sandstone": [_hex("#362922"), _hex("#614e3a"), _hex("#917955"), _hex("#bfa876"), _hex("#e0cc99")],
    "slate": [_hex("#1a212e"), _hex("#303d4f"), _hex("#4d5e73"), _hex("#74899e"), _hex("#a8bdd1")],
    "snow": [_hex("#576f94"), _hex("#87a4cc"), _hex("#bdd6f0"), _hex("#e3f1fc"), _hex("#f7fbff")],
    "black_feather": [_hex("#100e1a"), _hex("#201e33"), _hex("#363654"), _hex("#53577d"), _hex("#858cb5")],
    "magenta_gem": [_hex("#451138"), _hex("#851b5b"), _hex("#c22f7a"), _hex("#ed649d"), _hex("#ffb8d2")],
    "ginger": [_hex("#471910"), _hex("#853317"), _hex("#bf5520"), _hex("#e88135"), _hex("#ffbe6b")],
    "paper": [_hex("#544033"), _hex("#8c6e52"), _hex("#c2a37a"), _hex("#e8d1a0"), _hex("#fcf2d2")],
    "meat": [_hex("#3b1419"), _hex("#702627"), _hex("#a83b34"), _hex("#d46652"), _hex("#f7a181")],
}

RAMP_NAMES = list(RAMPS.keys())
RAMP_ARRAYS = {k: np.array(v, dtype=np.float32) for k, v in RAMPS.items()}

BAYER4 = (
    np.array(
        [
            [0, 8, 2, 10],
            [12, 4, 14, 6],
            [3, 11, 1, 9],
            [15, 7, 13, 5],
        ],
        dtype=np.float32,
    )
    / 16.0
    - 0.5
)


class PixelSurface64:
    """Heightmap + normal-mapped + Bayer-dithered + ink-lined 64x64 SNES pixel artist canvas."""

    def __init__(self, size: int = TILE_SIZE):
        self.size = size
        self.height = np.zeros((size, size), dtype=np.float32)
        self.ramp_idx = np.zeros((size, size), dtype=np.int32)
        self.mask = np.zeros((size, size), dtype=bool)
        self.emissive = np.zeros((size, size, 3), dtype=np.float32)
        self.emissive_w = np.zeros((size, size), dtype=np.float32)
        self.matte = np.ones((size, size), dtype=np.float32) * 0.45
        self.crease_lock = np.zeros((size, size), dtype=np.int32)
        self.ink_mask = np.zeros((size, size), dtype=bool)
        self.sclera_mask = np.zeros((size, size), dtype=bool)
        self.layer_tag = 0

    def _apply_shape(
        self,
        inside: np.ndarray,
        h_vals: np.ndarray,
        ramp: str,
        spec: float = 0.45,
        mode: str = "max",
        new_part: bool = True,
    ):
        if new_part:
            self.layer_tag += 1
        r_id = RAMP_NAMES.index(ramp)
        if mode == "max":
            upd = inside & (h_vals >= self.height - 0.02)
        elif mode == "add":
            upd = inside
            h_vals = self.height + h_vals
        elif mode == "always":
            upd = inside
        else:
            upd = inside & (~self.mask)

        self.height[upd] = h_vals[upd]
        self.ramp_idx[upd] = r_id
        self.mask[upd] = True
        self.matte[upd] = spec
        if new_part:
            self.crease_lock[upd] = self.layer_tag

    def dome(
        self,
        cx: float,
        cy: float,
        rx: float,
        ry: float,
        base_z: float,
        amp_z: float,
        ramp: str,
        spec: float = 0.45,
        mode: str = "max",
        new_part: bool = True,
    ):
        yy, xx = np.mgrid[0 : self.size, 0 : self.size]
        d2 = ((xx - cx) / max(0.5, rx)) ** 2 + ((yy - cy) / max(0.5, ry)) ** 2
        inside = d2 <= 1.0
        h_vals = base_z + amp_z * np.sqrt(np.clip(1.0 - d2, 0.0, 1.0))
        self._apply_shape(inside, h_vals, ramp, spec, mode, new_part)

    def box(
        self,
        x0: float,
        y0: float,
        x1: float,
        y1: float,
        base_z: float,
        amp_z: float,
        ramp: str,
        bevel: float = 1.6,
        spec: float = 0.4,
        mode: str = "max",
        new_part: bool = True,
    ):
        yy, xx = np.mgrid[0 : self.size, 0 : self.size]
        dx = np.minimum(xx - x0, x1 - xx)
        dy = np.minimum(yy - y0, y1 - yy)
        inside = (dx >= 0) & (dy >= 0)
        edge = np.minimum(dx, dy)
        prof = np.clip(edge / max(0.5, bevel), 0.0, 1.0)
        h_vals = base_z + amp_z * (0.45 + 0.55 * np.sqrt(prof))
        self._apply_shape(inside, h_vals, ramp, spec, mode, new_part)

    def capsule(
        self,
        x0: float,
        y0: float,
        x1: float,
        y1: float,
        r0: float,
        r1: float,
        base_z: float,
        amp_z: float,
        ramp: str,
        spec: float = 0.45,
        mode: str = "max",
        new_part: bool = True,
    ):
        yy, xx = np.mgrid[0 : self.size, 0 : self.size]
        vx, vy = x1 - x0, y1 - y0
        l2 = vx * vx + vy * vy
        if l2 < 1e-4:
            self.dome(x0, y0, r0, r0, base_z, amp_z, ramp, spec, mode, new_part)
            return
        t = np.clip(((xx - x0) * vx + (yy - y0) * vy) / l2, 0.0, 1.0)
        px = x0 + t * vx
        py = y0 + t * vy
        rr = r0 + t * (r1 - r0)
        dist = np.hypot(xx - px, yy - py)
        nr = dist / np.maximum(0.4, rr)
        inside = nr <= 1.0
        h_vals = base_z + amp_z * np.sqrt(np.clip(1.0 - nr * nr, 0.0, 1.0))
        self._apply_shape(inside, h_vals, ramp, spec, mode, new_part)

    def poly(
        self,
        pts: list[tuple[float, float]],
        base_z: float,
        amp_z: float,
        ramp: str,
        spec: float = 0.45,
        mode: str = "max",
        crown_dir: tuple[float, float] = (0.0, 0.0),
        new_part: bool = True,
    ):
        m = np.zeros((self.size, self.size), dtype=np.uint8)
        arr = np.array([[int(round(x)), int(round(y))] for x, y in pts], dtype=np.int32)
        cv2.fillPoly(m, [arr], 1)
        inside = m > 0
        if not inside.any():
            return
        dt = cv2.distanceTransform(m, cv2.DIST_L2, 5)
        max_dt = max(1.0, float(dt.max()))
        yy, xx = np.mgrid[0 : self.size, 0 : self.size]
        cy = float(yy[inside].mean())
        cx = float(xx[inside].mean())
        slope = ((xx - cx) * crown_dir[0] + (yy - cy) * crown_dir[1]) / max(4.0, max_dt * 2.0)
        h_vals = base_z + amp_z * (0.35 + 0.65 * np.sqrt(np.clip(dt / max_dt, 0.0, 1.0))) + slope
        self._apply_shape(inside, h_vals, ramp, spec, mode, new_part)

    def ink_line(self, x0: float, y0: float, x1: float, y1: float, thickness: int = 1):
        m = np.zeros((self.size, self.size), dtype=np.uint8)
        cv2.line(m, (int(round(x0)), int(round(y0))), (int(round(x1)), int(round(y1))), 1, thickness)
        self.ink_mask |= m > 0

    def ink_box(self, x0: float, y0: float, x1: float, y1: float):
        m = np.zeros((self.size, self.size), dtype=np.uint8)
        cv2.rectangle(m, (int(round(x0)), int(round(y0))), (int(round(x1)), int(round(y1))), 1, 1)
        self.ink_mask |= m > 0

    def living_eyes(self, y: int, lx: int, rx: int, iris_rgb: tuple[int, int, int] = (32, 22, 36)):
        """Draw expressive SNES eyes (bright sclera + dark/colored pupil + brow)."""
        for ex in (lx, rx):
            if 1 <= ex < self.size - 1 and 1 <= y < self.size - 1:
                self.sclera_mask[y, ex] = True
                self.ink_mask[y - 1, ex - 1 : ex + 2] = True
                self.ink_mask[y, ex - 1] = True
                self.glow_dot(ex + 0.4, y + 0.2, 1.1, iris_rgb, 0.95)

    def groove_h(self, y0: int, y1: int, x0: int, x1: int, step: int = 4, z_dip: float = -0.35):
        """Carve subtle horizontal pixel grooves (shingles, wood planks, ribcage lines)."""
        for yy in range(y0, y1, step):
            self.height[yy, x0:x1] += z_dip
            self.ink_mask[yy, x0:x1] |= self.mask[yy, x0:x1]

    def glow_dot(self, cx: float, cy: float, r: float, rgb: tuple[int, int, int], strength: float = 1.0):
        yy, xx = np.mgrid[0 : self.size, 0 : self.size]
        d = np.hypot(xx - cx, yy - cy)
        w = np.clip(1.0 - d / max(0.5, r), 0.0, 1.0) ** 1.35 * strength
        sel = w > 0.02
        c_arr = np.array(rgb, dtype=np.float32)
        for ch in range(3):
            self.emissive[:, :, ch] = np.where(
                sel, np.maximum(self.emissive[:, :, ch], c_arr[ch] * w), self.emissive[:, :, ch]
            )
        self.emissive_w = np.maximum(self.emissive_w, w)

    def glow_line(
        self, x0: float, y0: float, x1: float, y1: float, r: float, rgb: tuple[int, int, int], strength: float = 1.0
    ):
        yy, xx = np.mgrid[0 : self.size, 0 : self.size]
        vx, vy = x1 - x0, y1 - y0
        l2 = max(1e-4, vx * vx + vy * vy)
        t = np.clip(((xx - x0) * vx + (yy - y0) * vy) / l2, 0.0, 1.0)
        d = np.hypot(xx - (x0 + t * vx), yy - (y0 + t * vy))
        w = np.clip(1.0 - d / max(0.5, r), 0.0, 1.0) ** 1.2 * strength
        sel = w > 0.02
        c_arr = np.array(rgb, dtype=np.float32)
        for ch in range(3):
            self.emissive[:, :, ch] = np.where(
                sel, np.maximum(self.emissive[:, :, ch], c_arr[ch] * w), self.emissive[:, :, ch]
            )
        self.emissive_w = np.maximum(self.emissive_w, w)

    def render(
        self,
        outline: bool = True,
        internal_crease: bool = True,
        noise_amp: float = 0.08,
        seed: int = 11,
    ) -> Image.Image:
        n = self.size
        h = self.height.copy()
        if noise_amp > 0:
            rng = np.random.default_rng(seed)
            h += rng.uniform(-noise_amp, noise_amp, size=(n, n)).astype(np.float32) * self.mask

        h_pad = np.pad(h, 1, mode="edge")
        gx = (h_pad[1:-1, 2:] - h_pad[1:-1, :-2]) * 0.5
        gy = (h_pad[2:, 1:-1] - h_pad[:-2, 1:-1]) * 0.5
        nx, ny, nz = -gx * 1.25, -gy * 1.25, np.ones_like(gx)
        norm = np.sqrt(nx * nx + ny * ny + nz * nz) + 1e-6
        nx /= norm
        ny /= norm
        nz /= norm

        lx, ly, lz = -0.52, -0.68, 0.52
        ndotl = np.clip(nx * lx + ny * ly + nz * lz, 0.0, 1.0)
        shade_val = 0.20 + 0.80 * ndotl
        hx, hy, hz = -0.35, -0.45, 0.82
        hn = math.sqrt(hx * hx + hy * hy + hz * hz)
        spec_term = np.clip(nx * (hx / hn) + ny * (hy / hn) + nz * (hz / hn), 0.0, 1.0) ** 12
        shade_val = np.clip(shade_val + spec_term * self.matte * 0.68, 0.0, 1.0)

        max_h = max(1.0, float(h[self.mask].max())) if self.mask.any() else 1.0
        z_ao = np.clip(0.80 + 0.25 * (h / max_h), 0.70, 1.05)
        shade_val = np.clip(shade_val * z_ao, 0.0, 1.0)

        bayer = np.tile(BAYER4, (n // 4 + 1, n // 4 + 1))[:n, :n]
        tone_f = np.clip(shade_val * 4.0 + bayer * 0.62, 0.0, 4.0)
        idx_lo = np.floor(tone_f).astype(np.int32)
        idx_hi = np.minimum(4, idx_lo + 1)
        frac = (tone_f - idx_lo) > 0.5

        rgb = np.zeros((n, n, 3), dtype=np.float32)
        for r_i, name in enumerate(RAMP_NAMES):
            sel = self.mask & (self.ramp_idx == r_i)
            if not sel.any():
                continue
            ramp_arr = RAMP_ARRAYS[name]
            chosen = np.where(frac[sel], idx_hi[sel], idx_lo[sel])
            rgb[sel] = ramp_arr[chosen]

        if internal_crease and self.mask.any():
            ct = self.crease_lock
            c_pad = np.pad(ct, 1, mode="constant", constant_values=0)
            m_pad = np.pad(self.mask, 1, mode="constant", constant_values=False)
            diff_n = (c_pad[:-2, 1:-1] != ct) & m_pad[:-2, 1:-1] & ((h_pad[:-2, 1:-1] - h) > 0.30)
            diff_w = (c_pad[1:-1, :-2] != ct) & m_pad[1:-1, :-2] & ((h_pad[1:-1, :-2] - h) > 0.30)
            crease = self.mask & (diff_n | diff_w)
            rgb[crease] = rgb[crease] * 0.42 + OUTLINE_RGB.astype(np.float32) * 0.58

        ink_inside = self.mask & self.ink_mask
        rgb[ink_inside] = rgb[ink_inside] * 0.25 + OUTLINE_RGB.astype(np.float32) * 0.75
        rgb[self.mask & self.sclera_mask] = np.array([245.0, 244.0, 232.0], dtype=np.float32)

        rgba = np.zeros((n, n, 4), dtype=np.uint8)
        rgba[self.mask, :3] = np.clip(rgb[self.mask], 0, 255).astype(np.uint8)
        rgba[self.mask, 3] = 255

        if outline and self.mask.any():
            m_pad = np.pad(self.mask, 1, mode="constant", constant_values=False)
            border = (~self.mask) & (
                m_pad[:-2, 1:-1] | m_pad[2:, 1:-1] | m_pad[1:-1, :-2] | m_pad[1:-1, 2:]
            )
            rgba[border, :3] = OUTLINE_RGB
            rgba[border, 3] = 255

        ew = self.emissive_w
        if ew.max() > 0.02:
            glow_mask = ew > 0.08
            for ch in range(3):
                base_c = rgba[:, :, ch].astype(np.float32)
                em_c = self.emissive[:, :, ch]
                blended = np.where(
                    self.mask, np.clip(base_c * (1.0 - ew * 0.42) + em_c * 0.92, 0, 255), np.clip(em_c, 0, 255)
                )
                rgba[:, :, ch] = np.where(glow_mask, blended.astype(np.uint8), rgba[:, :, ch])
            aura_alpha = np.clip((ew - 0.08) * 205.0, 0, 215).astype(np.uint8)
            rgba[:, :, 3] = np.where((~self.mask) & (rgba[:, :, 3] == 0) & glow_mask, aura_alpha, rgba[:, :, 3])

        return Image.fromarray(rgba, mode="RGBA")


def _load_rgb(path: str) -> np.ndarray:
    return np.array(Image.open(path).convert("RGB"))


def make_seamless_tile(patch: np.ndarray, size: int = TILE_SIZE, feather_px: int = 8) -> np.ndarray:
    """Create a crisp 64x64 seamless tile using minimal edge wraparound blending so stone grain stays sharp."""
    pil = Image.fromarray(patch).resize((size, size), Image.Resampling.LANCZOS)
    arr = np.array(pil, dtype=np.float32)
    half = size // 2
    rolled = np.roll(np.roll(arr, half, axis=0), half, axis=1)

    yy, xx = np.mgrid[0:size, 0:size]
    edge_d = np.minimum(np.minimum(xx, size - 1 - xx), np.minimum(yy, size - 1 - yy))
    w_orig = np.clip(edge_d / float(max(2, feather_px)), 0.0, 1.0) ** 0.75
    w3 = w_orig[:, :, None]
    out = arr * w3 + rolled * (1.0 - w3)
    return np.clip(out, 0, 255).astype(np.uint8)


def extract_sprite_clean(
    src_rgb: np.ndarray,
    box: tuple[int, int, int, int],
    target_box: int = 58,
    bottom_align: bool = True,
    pad_margin: int = 12,
    seed_fg_boxes: list[tuple[int, int, int, int]] | None = None,
    bg_type: str = "sandstone",
    gold_only: bool = False,
) -> Image.Image:
    """Cleanly segment a foreground sprite from Style 02 floor/wall using dark-outline flood + GrabCut."""
    x0, y0, x1, y1 = box
    h_img, w_img = src_rgb.shape[:2]
    px0 = max(0, x0 - pad_margin)
    py0 = max(0, y0 - pad_margin)
    px1 = min(w_img, x1 + pad_margin)
    py1 = min(h_img, y1 + pad_margin)

    crop = src_rgb[py0:py1, px0:px1].copy()
    ch, cw = crop.shape[:2]
    hsv = cv2.cvtColor(crop, cv2.COLOR_RGB2HSV)
    h_ch, s_ch, v_ch = hsv[:, :, 0], hsv[:, :, 1], hsv[:, :, 2]

    if gold_only:
        is_gold = (h_ch >= 16) & (h_ch <= 31) & (s_ch >= 145) & (v_ch >= 140)
        fg_raw = cv2.morphologyEx(is_gold.astype(np.uint8), cv2.MORPH_CLOSE, np.ones((3, 3), np.uint8))
        n_g, lbl_g, st_g, _ = cv2.connectedComponentsWithStats(fg_raw)
        fg = np.zeros_like(fg_raw)
        for i in range(1, n_g):
            if st_g[i, cv2.CC_STAT_AREA] >= 38:
                fg[lbl_g == i] = 1
    else:
        ring = np.zeros((ch, cw), dtype=bool)
        ring[:5, :] = True
        ring[-5:, :] = True
        ring[:, :5] = True
        ring[:, -5:] = True
        bg_samples = crop[ring].astype(np.float32)
        bg_median = np.median(bg_samples, axis=0)
        dist_bg = np.linalg.norm(crop.astype(np.float32) - bg_median[None, None, :], axis=2)

        lum = crop.mean(axis=2)
        r_f, g_f, b_f = crop[:, :, 0].astype(np.float32), crop[:, :, 1].astype(np.float32), crop[:, :, 2].astype(np.float32)
        if bg_type == "sandstone":
            # Style 02 sandstone floor: warm yellow-olive grey stone, R slightly > G > B+18, medium sat
            is_stone_hue = (
                (h_ch >= 17)
                & (h_ch <= 34)
                & (s_ch >= 32)
                & (s_ch <= 116)
                & (lum >= 82)
                & (lum <= 178)
                & ((r_f - b_f) >= 16)
                & ((r_f - g_f) <= 28)
            )
            is_bg_color = ((dist_bg < 48.0) & (lum > 64) & (s_ch < 120)) | is_stone_hue
        else:
            is_stone_hue = (s_ch < 58) & (lum >= 62) & (lum <= 155) & (np.abs(r_f - b_f) < 22)
            is_bg_color = ((dist_bg < 44.0) & (lum > 56) & (s_ch < 105)) | is_stone_hue

        seed_fg = np.zeros((ch, cw), dtype=bool)
        if seed_fg_boxes:
            for sb in seed_fg_boxes:
                sx0, sy0 = max(0, sb[0] - px0), max(0, sb[1] - py0)
                sx1, sy1 = min(cw, sb[2] - px0), min(ch, sb[3] - py0)
                seed_fg[sy0:sy1, sx0:sx1] = True

        # Flood-fill definite background from outer border AND clear obvious stone pockets!
        flood_can = (is_bg_color | ring) & (~seed_fg)
        _, labels_cc = cv2.connectedComponents(flood_can.astype(np.uint8))
        border_labels = set(np.unique(labels_cc[ring])) - {0}
        definite_bg = np.isin(labels_cc, list(border_labels)) | (is_stone_hue & (~seed_fg))

        mask = np.full((ch, cw), cv2.GC_PR_FGD, dtype=np.uint8)
        mask[definite_bg] = cv2.GC_BGD
        near_bg = cv2.dilate(definite_bg.astype(np.uint8), np.ones((5, 5), np.uint8), iterations=1) > 0
        mask[near_bg & (~definite_bg) & (lum > 74) & (~seed_fg)] = cv2.GC_PR_BGD
        mask[seed_fg] = cv2.GC_FGD

        bg_model = np.zeros((1, 65), np.float64)
        fg_model = np.zeros((1, 65), np.float64)
        bgr = cv2.cvtColor(crop, cv2.COLOR_RGB2BGR)
        cv2.grabCut(bgr, mask, None, bg_model, fg_model, 7, cv2.GC_INIT_WITH_MASK)
        fg = ((mask == cv2.GC_FGD) | (mask == cv2.GC_PR_FGD)).astype(np.uint8)

        # Remove thin exterior stone-color halo while keeping dark ink outlines intact
        for _ in range(2):
            er = cv2.erode(fg, np.ones((3, 3), np.uint8), iterations=1)
            rim = (fg > 0) & (er == 0)
            fg[rim & ((dist_bg < 42.0) | is_stone_hue) & (lum > 68)] = 0

    num, labels, stats, _ = cv2.connectedComponentsWithStats(fg)
    if num > 1:
        areas = stats[1:, cv2.CC_STAT_AREA]
        max_a = areas.max()
        keep = np.zeros_like(fg)
        for i in range(1, num):
            min_a = 18 if gold_only else max(18, int(max_a * 0.05))
            if stats[i, cv2.CC_STAT_AREA] >= min_a:
                keep[labels == i] = 1
        fg = keep

    ys, xs = np.where(fg > 0)
    if len(xs) == 0:
        return Image.new("RGBA", (TILE_SIZE, TILE_SIZE), (0, 0, 0, 0))
    bx0, bx1 = int(xs.min()), int(xs.max()) + 1
    by0, by1 = int(ys.min()), int(ys.max()) + 1

    rgba = np.zeros((by1 - by0, bx1 - bx0, 4), dtype=np.uint8)
    rgba[:, :, :3] = crop[by0:by1, bx0:bx1]
    rgba[:, :, 3] = fg[by0:by1, bx0:bx1] * 255

    pil_crop = Image.fromarray(rgba, mode="RGBA")
    w_c, h_c = pil_crop.size
    scale = min(target_box / float(w_c), target_box / float(h_c))
    nw = max(8, int(round(w_c * scale)))
    nh = max(8, int(round(h_c * scale)))
    resized = pil_crop.resize((nw, nh), Image.Resampling.LANCZOS)
    resized = ImageEnhance.Sharpness(resized).enhance(1.2)

    r_arr = np.array(resized)
    solid = r_arr[:, :, 3] > 125
    r_arr[~solid] = 0
    r_arr[solid, 3] = 255

    canvas = np.zeros((TILE_SIZE, TILE_SIZE, 4), dtype=np.uint8)
    ox = (TILE_SIZE - nw) // 2
    oy = (TILE_SIZE - 3 - nh) if bottom_align else (TILE_SIZE - nh) // 2
    oy = max(1, oy)
    canvas[oy : oy + nh, ox : ox + nw] = r_arr

    c_mask = canvas[:, :, 3] > 0
    pad = np.pad(c_mask, 1, mode="constant", constant_values=False)
    outline_px = (~c_mask) & (pad[:-2, 1:-1] | pad[2:, 1:-1] | pad[1:-1, :-2] | pad[1:-1, 2:])
    canvas[outline_px, :3] = OUTLINE_RGB
    canvas[outline_px, 3] = 255
    return Image.fromarray(canvas, mode="RGBA")


def recolor_tile_for_biome(base_tile: np.ndarray, biome: str, variant: int = 0) -> np.ndarray:
    """Palette-shift a Style 02 stone tile while retaining sharp masonry grain."""
    arr = base_tile.astype(np.float32) / 255.0
    lum = 0.299 * arr[:, :, 0] + 0.587 * arr[:, :, 1] + 0.114 * arr[:, :, 2]
    lum_n = np.clip((lum - 0.14) / 0.58, 0.0, 1.0)

    if biome == "jotunheim":
        dark = np.array([28, 52, 86]) / 255.0
        mid = np.array([86, 146, 194]) / 255.0
        hi = np.array([208, 240, 255]) / 255.0
        out = np.where(
            lum_n[:, :, None] < 0.5,
            dark + (mid - dark) * (lum_n[:, :, None] * 2.0),
            mid + (hi - mid) * ((lum_n[:, :, None] - 0.5) * 2.0),
        )
    elif biome == "muspelheim":
        dark = np.array([28, 17, 20]) / 255.0
        mid = np.array([82, 44, 40]) / 255.0
        hi = np.array([134, 80, 60]) / 255.0
        out = np.where(
            lum_n[:, :, None] < 0.55,
            dark + (mid - dark) * (lum_n[:, :, None] / 0.55),
            mid + (hi - mid) * ((lum_n[:, :, None] - 0.55) / 0.45),
        )
        crack = np.clip((0.17 - lum_n) / 0.15, 0.0, 1.0)
        yy, xx = np.mgrid[0:TILE_SIZE, 0:TILE_SIZE]
        vein = 0.5 + 0.5 * np.sin((xx + variant * 13) * 0.18 + np.cos(yy * 0.22) * 2.0)
        crack = crack * (0.45 + 0.55 * vein)
        ember = np.array([255, 118, 28]) / 255.0
        out = np.clip(out * (1.0 - crack[:, :, None] * 0.65) + ember * (crack[:, :, None] * 0.90), 0.0, 1.0)
    elif biome == "abyss":
        dark = np.array([24, 15, 44]) / 255.0
        mid = np.array([64, 44, 98]) / 255.0
        hi = np.array([116, 86, 162]) / 255.0
        out = np.where(
            lum_n[:, :, None] < 0.5,
            dark + (mid - dark) * (lum_n[:, :, None] * 2.0),
            mid + (hi - mid) * ((lum_n[:, :, None] - 0.5) * 2.0),
        )
    elif biome == "village":
        dark = np.array([56, 54, 60]) / 255.0
        mid = np.array([116, 112, 110]) / 255.0
        hi = np.array([178, 174, 170]) / 255.0
        out = np.where(
            lum_n[:, :, None] < 0.5,
            dark + (mid - dark) * (lum_n[:, :, None] * 2.0),
            mid + (hi - mid) * ((lum_n[:, :, None] - 0.5) * 2.0),
        )
    else:
        return base_tile

    return np.clip(out * 255.0, 0, 255).astype(np.uint8)
