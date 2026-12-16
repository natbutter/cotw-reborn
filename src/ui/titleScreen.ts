import { ARCHETYPE_PRESETS, NORSE_NAMES } from '../game/data/presets';
import {
  deleteSaveById,
  importSaveJson,
  listSaveSlots,
  loadHallOfHeroes,
  loadSaveById,
} from '../game/storage';
import type { ArchetypeId, GameMode, GameState, StatBlock } from '../game/types';
import { getSpriteDataUrl } from '../render/sprites';
import {
  TITLE_CLASSIC_WEBP_DATA_URL,
  TITLE_HERO_SLASH_META,
  TITLE_HERO_SLASH_SHEET_WEBP_DATA_URL,
  TITLE_KEY_ART_WEBP_DATA_URL,
  TITLE_REBORN_LOGO_WEBP_DATA_URL,
} from '../render/titleArtData';
import { esc } from './helpers';
import { pxIcon } from './icons';

export interface TitleCallbacks {
  onStartNew: (opts: {
    name: string;
    archetype: ArchetypeId;
    mode: GameMode;
    stats: StatBlock;
  }) => void;
  onLoadState: (state: GameState) => void;
  onPlaySfx?: (sfx: string) => void;
  onUnlockAudio?: () => void;
}

interface TitleSnowflake {
  x: number;
  y: number;
  speed: number;
  drift: number;
  size: number;
  alpha: number;
}

interface TitleEmber {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  life: number;
  maxLife: number;
  color: string;
}

interface TitleSpark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  life: number;
  maxLife: number;
  color: string;
  gravity: number;
  isPixelDebris?: boolean;
}

interface ClassicShard {
  polyNorm: Array<[number, number]>;
  cxNorm: number;
  cyNorm: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  rot: number;
  vrot: number;
  alpha: number;
}

interface ShockwaveRing {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  alpha: number;
  color: string;
  lineWidth: number;
}

interface LightningBolt {
  pts: Array<[number, number]>;
  alpha: number;
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function easeOutCubic(t: number): number {
  const u = clamp01(t);
  return 1 - Math.pow(1 - u, 3);
}

function easeOutBack(t: number): number {
  const u = clamp01(t);
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(u - 1, 3) + c1 * Math.pow(u - 1, 2);
}

export class TitleScreen {
  private name = NORSE_NAMES[0];
  private archetype: ArchetypeId = 'huskarl';
  private mode: GameMode = 'classic';
  private stats: StatBlock = { ...ARCHETYPE_PRESETS.huskarl.baseStats };
  private pool = 0;
  private tab: 'new' | 'saves' | 'hall' = 'new';

  private bgRaf = 0;
  private bgCanvas: HTMLCanvasElement | null = null;
  private screenEl: HTMLElement | null = null;
  private containerEl: HTMLElement | null = null;
  private skipBtnEl: HTMLButtonElement | null = null;
  private keyHandler: ((e: KeyboardEvent) => void) | null = null;
  private activeCallbacks: TitleCallbacks | null = null;

  private classicImg: HTMLImageElement | null = null;
  private bgArtImg: HTMLImageElement | null = null;
  private rebornLogoImg: HTMLImageElement | null = null;
  private heroSheetImg: HTMLImageElement | null = null;

  private introPhase: 'playing' | 'done' = 'playing';
  private introTime = 0;
  private hitstopLeft = 0;
  private shakePower = 0;
  private flashAlpha = 0;

  private triggeredRumble = false;
  private triggeredSlash1 = false;
  private triggeredSlash2 = false;
  private triggeredSlam = false;
  private spawnedShards = false;
  private spawnedLightning1 = false;
  private spawnedLightning2 = false;

  private flakes: TitleSnowflake[] = [];
  private embers: TitleEmber[] = [];
  private sparks: TitleSpark[] = [];
  private shards: ClassicShard[] = [];
  private shockwaves: ShockwaveRing[] = [];
  private lightningBolts: LightningBolt[] = [];
  private stars: Array<{ x: number; y: number; phase: number; bright: number }> = [];

  constructor() {
    for (let i = 0; i < 84; i++) {
      this.flakes.push({
        x: Math.random(),
        y: Math.random(),
        speed: 0.045 + Math.random() * 0.085,
        drift: (Math.random() - 0.5) * 0.025,
        size: i % 5 === 0 ? 3 : 2,
        alpha: 0.30 + Math.random() * 0.55,
      });
    }
    for (let i = 0; i < 64; i++) {
      this.stars.push({
        x: Math.random(),
        y: Math.random() * 0.36,
        phase: Math.random() * Math.PI * 2,
        bright: 0.4 + Math.random() * 0.6,
      });
    }
    for (let i = 0; i < 36; i++) {
      this.embers.push({
        x: Math.random(),
        y: 0.5 + Math.random() * 0.5,
        vx: (Math.random() - 0.5) * 0.04,
        vy: -(0.06 + Math.random() * 0.12),
        size: 1.5 + Math.random() * 2.5,
        life: Math.random(),
        maxLife: 1.4 + Math.random() * 1.8,
        color: i % 3 === 0 ? '#fef08a' : i % 2 === 0 ? '#fb923c' : '#f97316',
      });
    }
    this.preloadAssets();
  }

  private preloadAssets() {
    if (typeof Image === 'undefined') return;
    if (!this.classicImg && TITLE_CLASSIC_WEBP_DATA_URL) {
      const img = new Image();
      img.src = TITLE_CLASSIC_WEBP_DATA_URL;
      this.classicImg = img;
    }
    if (!this.bgArtImg && TITLE_KEY_ART_WEBP_DATA_URL) {
      const img = new Image();
      img.src = TITLE_KEY_ART_WEBP_DATA_URL;
      this.bgArtImg = img;
    }
    if (!this.rebornLogoImg && TITLE_REBORN_LOGO_WEBP_DATA_URL) {
      const img = new Image();
      img.src = TITLE_REBORN_LOGO_WEBP_DATA_URL;
      this.rebornLogoImg = img;
    }
    if (!this.heroSheetImg && TITLE_HERO_SLASH_SHEET_WEBP_DATA_URL) {
      const img = new Image();
      img.src = TITLE_HERO_SLASH_SHEET_WEBP_DATA_URL;
      this.heroSheetImg = img;
    }
  }

  destroy() {
    if (this.bgRaf) {
      cancelAnimationFrame(this.bgRaf);
      this.bgRaf = 0;
    }
    if (this.keyHandler && typeof window !== 'undefined') {
      window.removeEventListener('keydown', this.keyHandler);
      this.keyHandler = null;
    }
    this.bgCanvas = null;
    this.screenEl = null;
    this.containerEl = null;
    this.skipBtnEl = null;
    this.activeCallbacks = null;
  }

  private finishIntro() {
    if (this.introPhase === 'done') return;
    this.introPhase = 'done';
    this.shards = [];
    this.lightningBolts = [];
    if (this.containerEl) {
      this.containerEl.classList.remove('title-intro-hidden');
      this.containerEl.classList.add('title-intro-revealed');
    }
    if (this.skipBtnEl) {
      this.skipBtnEl.style.display = 'none';
    }
  }

  private replayIntro() {
    this.activeCallbacks?.onUnlockAudio?.();
    this.introPhase = 'playing';
    this.introTime = 0;
    this.hitstopLeft = 0;
    this.shakePower = 0;
    this.flashAlpha = 0;
    this.triggeredRumble = false;
    this.triggeredSlash1 = false;
    this.triggeredSlash2 = false;
    this.triggeredSlam = false;
    this.spawnedShards = false;
    this.spawnedLightning1 = false;
    this.spawnedLightning2 = false;
    this.sparks = [];
    this.shards = [];
    this.shockwaves = [];
    this.lightningBolts = [];
    if (this.containerEl) {
      this.containerEl.classList.remove('title-intro-revealed');
      this.containerEl.classList.add('title-intro-hidden');
    }
    if (this.skipBtnEl) {
      this.skipBtnEl.style.display = '';
    }
  }

  render(container: HTMLElement, cb: TitleCallbacks) {
    this.preloadAssets();
    this.activeCallbacks = cb;

    const alreadyMounted =
      this.screenEl &&
      this.bgCanvas &&
      this.containerEl &&
      container.contains(this.screenEl) &&
      container.contains(this.bgCanvas);

    if (!alreadyMounted) {
      this.destroy();
      this.activeCallbacks = cb;

      container.innerHTML = `
        <div class="title-screen" id="title-screen-root">
          <canvas class="title-bg-canvas" id="title-bg-canvas" aria-hidden="true"></canvas>
          <button class="title-skip-pill" id="btn-skip-intro" type="button">Skip Intro [Space / Click]</button>
          <div class="title-container ${this.introPhase === 'playing' ? 'title-intro-hidden' : 'title-intro-revealed'}" id="title-container"></div>
        </div>
      `;

      this.screenEl = container.querySelector('#title-screen-root');
      this.bgCanvas = container.querySelector('#title-bg-canvas');
      this.containerEl = container.querySelector('#title-container');
      this.skipBtnEl = container.querySelector('#btn-skip-intro');

      if (this.skipBtnEl) {
        this.skipBtnEl.style.display = this.introPhase === 'playing' ? '' : 'none';
        this.skipBtnEl.addEventListener('click', (e) => {
          e.stopPropagation();
          this.activeCallbacks?.onUnlockAudio?.();
          this.finishIntro();
        });
      }

      this.screenEl?.addEventListener('click', () => {
        if (this.introPhase === 'playing') {
          this.activeCallbacks?.onUnlockAudio?.();
          this.finishIntro();
        }
      });

      this.keyHandler = (e: KeyboardEvent) => {
        if (this.introPhase !== 'playing') return;
        if (e.code === 'Space' || e.code === 'Enter' || e.code === 'Escape') {
          e.preventDefault();
          this.activeCallbacks?.onUnlockAudio?.();
          this.finishIntro();
        }
      };
      window.addEventListener('keydown', this.keyHandler);

      this.startBackdropLoop();
    }

    const host = this.containerEl;
    if (!host) return;

    const slots = listSaveSlots();
    const hall = loadHallOfHeroes();
    const latest = slots[0];

    host.innerHTML = `
      <div class="hero-banner">
        <div class="plaque-crest">
          ${pxIcon('sword', 16)} <span>SKALDHEIM SAGA</span> ${pxIcon('flame', 16)}
          <button class="btn-replay-intro" id="btn-replay-intro" type="button" title="Replay Blender 3D Slash Intro">
            ${pxIcon('sword', 12)} Replay Intro
          </button>
        </div>
        <img class="title-logo-3d" src="${TITLE_REBORN_LOGO_WEBP_DATA_URL}" alt="Castle of the Winds: Reborn" />
        <p>Blender 3D Reborn Edition · Village to the Niflheim Abyss</p>
      </div>

      ${
        latest
          ? `<div class="card card-continue">
              <div class="btn-row" style="justify-content:space-between;align-items:center">
                <div style="display:flex;align-items:center;gap:10px">
                  <img class="pixel-img" src="${getSpriteDataUrl(ARCHETYPE_PRESETS[latest.archetype].spriteKey)}" alt="" style="width:40px;height:40px"/>
                  <div>
                    <div style="font-weight:700;color:var(--gold-bright)">${esc(latest.name)} · Lv.${latest.level} ${esc(ARCHETYPE_PRESETS[latest.archetype].name)}</div>
                    <div class="muted">${latest.mode === 'ironman' ? 'Ironman' : 'Classic'} · Floor ${latest.currentDepth} (Best F${latest.deepestFloor})</div>
                  </div>
                </div>
                <button class="btn btn-primary" id="btn-continue">Continue</button>
              </div>
            </div>`
          : ''
      }

      <div class="tab-bar title-tabs">
        <button class="tab-btn ${this.tab === 'new' ? 'active' : ''}" data-tab="new">${pxIcon('sword', 14)} Forge Hero</button>
        <button class="tab-btn ${this.tab === 'saves' ? 'active' : ''}" data-tab="saves">${pxIcon('save', 14)} Saves (${slots.length})</button>
        <button class="tab-btn ${this.tab === 'hall' ? 'active' : ''}" data-tab="hall">${pxIcon('crown', 14)} Hall of Heroes (${hall.length})</button>
      </div>

      <div id="title-tab-body"></div>
    `;

    host.querySelector('#btn-replay-intro')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.replayIntro();
    });

    host.querySelector('#btn-continue')?.addEventListener('click', () => {
      if (latest) {
        const st = loadSaveById(latest.saveId);
        if (st) {
          this.destroy();
          cb.onLoadState(st);
        }
      }
    });

    host.querySelectorAll<HTMLButtonElement>('[data-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.tab = btn.dataset.tab as 'new' | 'saves' | 'hall';
        this.render(container, cb);
      });
    });

    const body = host.querySelector('#title-tab-body') as HTMLElement;
    if (this.tab === 'new') {
      this.renderCreator(body, container, cb);
    } else if (this.tab === 'saves') {
      this.renderSaves(body, container, cb);
    } else {
      this.renderHall(body);
    }
  }

  private startBackdropLoop() {
    if (!this.bgCanvas) return;
    let lastMs = performance.now();

    const frame = (nowMs: number) => {
      if (!this.bgCanvas || !document.body.contains(this.bgCanvas)) {
        this.bgRaf = 0;
        return;
      }
      const dt = Math.min(0.05, (nowMs - lastMs) / 1000);
      lastMs = nowMs;
      this.syncCanvasResolution(this.bgCanvas);
      this.drawBackdrop(this.bgCanvas, dt, nowMs / 1000);
      this.bgRaf = requestAnimationFrame(frame);
    };
    this.bgRaf = requestAnimationFrame(frame);
  }

  private syncCanvasResolution(canvas: HTMLCanvasElement) {
    const rect = canvas.getBoundingClientRect();
    const cssW = Math.max(320, rect.width || window.innerWidth || 960);
    const cssH = Math.max(240, rect.height || window.innerHeight || 540);
    const scale = Math.min(1.0, 1280 / cssW, 720 / cssH);
    const targetW = Math.max(320, Math.round(cssW * scale));
    const targetH = Math.max(240, Math.round(cssH * scale));
    if (Math.abs(canvas.width - targetW) > 4 || Math.abs(canvas.height - targetH) > 4) {
      canvas.width = targetW;
      canvas.height = targetH;
    }
  }

  private getClassicRect(W: number, H: number) {
    const aspect = 616 / 353;
    const maxW = W * 0.80;
    const maxH = H * 0.76;
    let cw = maxW;
    let ch = cw / aspect;
    if (ch > maxH) {
      ch = maxH;
      cw = ch * aspect;
    }
    return {
      x: (W - cw) * 0.5,
      y: (H - ch) * 0.5,
      w: cw,
      h: ch,
    };
  }

  private spawnBurst(x: number, y: number, count: number, includeRetroDebris = false) {
    const colors = ['#fff7ed', '#fde047', '#fb923c', '#f97316', '#38bdf8'];
    const retroColors = ['#008800', '#0000ee', '#888800', '#e5e7eb', '#ef4444'];
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 160 + Math.random() * 680;
      const isDebris = includeRetroDebris && i % 4 === 0;
      this.sparks.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - (isDebris ? 140 : 40),
        size: isDebris ? 4 + Math.random() * 5 : 2 + Math.random() * 3.5,
        life: 0,
        maxLife: isDebris ? 0.55 + Math.random() * 0.45 : 0.30 + Math.random() * 0.42,
        color: isDebris
          ? retroColors[i % retroColors.length]
          : colors[i % colors.length],
        gravity: isDebris ? 880 : 380,
        isPixelDebris: isDebris,
      });
    }
  }

  private spawnClassicShards(rect: { x: number; y: number; w: number; h: number }) {
    const polys: Array<Array<[number, number]>> = [
      [[0.0, 0.0], [0.52, 0.0], [0.44, 0.36], [0.0, 0.28]],
      [[0.52, 0.0], [1.0, 0.0], [1.0, 0.34], [0.56, 0.42], [0.44, 0.36]],
      [[0.0, 0.28], [0.44, 0.36], [0.36, 0.66], [0.0, 0.62]],
      [[0.44, 0.36], [0.56, 0.42], [0.64, 0.68], [0.36, 0.66]],
      [[0.56, 0.42], [1.0, 0.34], [1.0, 0.68], [0.64, 0.68]],
      [[0.0, 0.62], [0.36, 0.66], [0.28, 1.0], [0.0, 1.0]],
      [[0.36, 0.66], [0.64, 0.68], [0.72, 1.0], [0.28, 1.0]],
      [[0.64, 0.68], [1.0, 0.68], [1.0, 1.0], [0.72, 1.0]],
    ];

    const cxAll = rect.x + rect.w * 0.5;
    const cyAll = rect.y + rect.h * 0.5;

    this.shards = polys.map((poly) => {
      const cxN = poly.reduce((acc, p) => acc + p[0], 0) / poly.length;
      const cyN = poly.reduce((acc, p) => acc + p[1], 0) / poly.length;
      const sx = rect.x + cxN * rect.w;
      const sy = rect.y + cyN * rect.h;
      const dx = sx - cxAll;
      const dy = sy - cyAll;
      const len = Math.max(1, Math.hypot(dx, dy));
      const impulse = 360 + Math.random() * 440;
      return {
        polyNorm: poly,
        cxNorm: cxN,
        cyNorm: cyN,
        x: sx,
        y: sy,
        vx: (dx / len) * impulse + (Math.random() - 0.5) * 180,
        vy: (dy / len) * impulse - 180 - Math.random() * 140,
        rot: 0,
        vrot: (Math.random() > 0.5 ? 1 : -1) * (4.5 + Math.random() * 7.5),
        alpha: 1,
      };
    });
  }

  private spawnLightning(W: number, H: number) {
    const startX = W * (0.18 + Math.random() * 0.64);
    const pts: Array<[number, number]> = [[startX, 0]];
    let cx = startX;
    let cy = 0;
    const steps = 8;
    for (let i = 1; i <= steps; i++) {
      cy = (H * 0.62 * i) / steps;
      cx += (Math.random() - 0.5) * (W * 0.09);
      pts.push([cx, cy]);
    }
    this.lightningBolts.push({ pts, alpha: 1.0 });
  }

  private drawHeroFrame(
    ctx: CanvasRenderingContext2D,
    frameIdx: number,
    cx: number,
    cy: number,
    size: number,
    flipX = false,
    rotRad = 0,
    alpha = 1,
  ) {
    const img = this.heroSheetImg;
    if (!img || !img.complete || img.naturalWidth === 0) return;
    const { cols, frameWidth, frameHeight, frameCount } = TITLE_HERO_SLASH_META;
    const idx = Math.max(0, Math.min(frameCount - 1, frameIdx));
    const sx = (idx % cols) * frameWidth;
    const sy = Math.floor(idx / cols) * frameHeight;

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(cx, cy);
    if (rotRad !== 0) ctx.rotate(rotRad);
    if (flipX) ctx.scale(-1, 1);
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(img, sx, sy, frameWidth, frameHeight, -size * 0.5, -size * 0.5, size, size);
    ctx.restore();
  }

  private drawSlashStreak(
    ctx: CanvasRenderingContext2D,
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    bend: number,
    thickness: number,
    alpha: number,
    outerColor: string,
    innerColor: string,
  ) {
    if (alpha <= 0.01) return;
    const mx = (x1 + x2) * 0.5;
    const my = (y1 + y2) * 0.5;
    const dx = x2 - x1;
    const dy = y2 - y1;
    const len = Math.max(1, Math.hypot(dx, dy));
    const nx = -dy / len;
    const ny = dx / len;
    const cpx = mx + nx * bend;
    const cpy = my + ny * bend;

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = alpha;
    ctx.lineCap = 'round';

    ctx.strokeStyle = outerColor;
    ctx.lineWidth = thickness * 1.9;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.quadraticCurveTo(cpx, cpy, x2, y2);
    ctx.stroke();

    ctx.strokeStyle = innerColor;
    ctx.lineWidth = thickness * 0.72;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.quadraticCurveTo(cpx, cpy, x2, y2);
    ctx.stroke();
    ctx.restore();
  }

  private drawRebornBackdropLayer(
    ctx: CanvasRenderingContext2D,
    W: number,
    H: number,
    sec: number,
    scale: number,
    brightnessDim = 0.0,
  ) {
    ctx.save();
    const dw = W * scale;
    const dh = H * scale;
    const dx = (W - dw) * 0.5;
    const dy = (H - dh) * 0.5;
    ctx.imageSmoothingEnabled = true;

    if (this.bgArtImg && this.bgArtImg.complete && this.bgArtImg.naturalWidth > 0) {
      // Cover-crop cleanly to fill WxH while preserving aspect
      const imgAspect = this.bgArtImg.naturalWidth / this.bgArtImg.naturalHeight;
      const viewAspect = dw / dh;
      let sx = 0;
      let sy = 0;
      let sw = this.bgArtImg.naturalWidth;
      let sh = this.bgArtImg.naturalHeight;
      if (viewAspect > imgAspect) {
        sh = sw / viewAspect;
        sy = (this.bgArtImg.naturalHeight - sh) * 0.5;
      } else {
        sw = sh * viewAspect;
        sx = (this.bgArtImg.naturalWidth - sw) * 0.5;
      }
      ctx.drawImage(this.bgArtImg, sx, sy, sw, sh, dx, dy, dw, dh);
    } else {
      const grad = ctx.createLinearGradient(0, 0, 0, H);
      grad.addColorStop(0, '#090a1c');
      grad.addColorStop(0.55, '#1c1538');
      grad.addColorStop(1, '#421622');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, W, H);
    }

    // Subtle twinkling stars along zenith
    for (const st of this.stars) {
      const tw = 0.35 + 0.55 * Math.sin(sec * 2.4 + st.phase);
      ctx.fillStyle = `rgba(255, 245, 214, ${(st.bright * tw * 0.7).toFixed(2)})`;
      ctx.fillRect(Math.floor(st.x * W), Math.floor(st.y * H), 2, 2);
    }

    // Gentle animated emerald-cyan aurora shimmer wave
    ctx.fillStyle = 'rgba(45, 212, 191, 0.05)';
    for (let x = 0; x < W; x += 6) {
      const waveY = H * 0.14 + Math.sin(x * 0.015 + sec * 0.9) * (H * 0.03);
      const colH = H * 0.05 + Math.sin(x * 0.024 + sec * 1.2) * (H * 0.02);
      ctx.fillRect(x, waveY, 6, colH);
    }

    // Vignette & optional dim for DOM readability
    const scrim = ctx.createLinearGradient(0, 0, 0, H);
    scrim.addColorStop(0, `rgba(9, 10, 24, ${(0.28 + brightnessDim).toFixed(2)})`);
    scrim.addColorStop(0.55, `rgba(14, 11, 26, ${(0.18 + brightnessDim * 0.8).toFixed(2)})`);
    scrim.addColorStop(1, `rgba(8, 7, 18, ${(0.52 + brightnessDim * 0.6).toFixed(2)})`);
    ctx.fillStyle = scrim;
    ctx.fillRect(0, 0, W, H);
    ctx.restore();
  }

  private drawClassicFrameWithBevel(ctx: CanvasRenderingContext2D, rect: { x: number; y: number; w: number; h: number }) {
    if (this.classicImg && this.classicImg.complete && this.classicImg.naturalWidth > 0) {
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(this.classicImg, rect.x, rect.y, rect.w, rect.h);
    } else {
      ctx.fillStyle = '#006600';
      ctx.fillRect(rect.x, rect.y, rect.w, rect.h);
    }
    ctx.strokeStyle = '#64748b';
    ctx.lineWidth = 3;
    ctx.strokeRect(rect.x - 1.5, rect.y - 1.5, rect.w + 3, rect.h + 3);
  }

  private drawBackdrop(canvas: HTMLCanvasElement, dt: number, sec: number) {
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const W = canvas.width;
    const H = canvas.height;

    // Advance intro timer (respecting micro-hitstop freeze frames)
    if (this.introPhase === 'playing') {
      if (this.hitstopLeft > 0) {
        this.hitstopLeft = Math.max(0, this.hitstopLeft - dt);
      } else {
        this.introTime += dt;
      }
    }

    const t = this.introTime;
    this.shakePower = Math.max(0, this.shakePower - dt * 52);
    this.flashAlpha = Math.max(0, this.flashAlpha - dt * 3.2);

    // Update particles & shockwaves
    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const sp = this.sparks[i];
      sp.life += dt;
      if (sp.life >= sp.maxLife) {
        this.sparks.splice(i, 1);
        continue;
      }
      sp.vy += sp.gravity * dt;
      sp.x += sp.vx * dt;
      sp.y += sp.vy * dt;
    }

    for (let i = this.shards.length - 1; i >= 0; i--) {
      const sh = this.shards[i];
      sh.vy += 980 * dt;
      sh.x += sh.vx * dt;
      sh.y += sh.vy * dt;
      sh.rot += sh.vrot * dt;
      sh.alpha = Math.max(0, sh.alpha - dt * 0.95);
      if (sh.alpha <= 0.01 || sh.y > H + 300) {
        this.shards.splice(i, 1);
      }
    }

    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const sw = this.shockwaves[i];
      sw.radius += (sw.maxRadius - sw.radius) * Math.min(1, dt * 8.5);
      sw.alpha -= dt * 2.1;
      if (sw.alpha <= 0.01) {
        this.shockwaves.splice(i, 1);
      }
    }

    for (let i = this.lightningBolts.length - 1; i >= 0; i--) {
      this.lightningBolts[i].alpha -= dt * 3.8;
      if (this.lightningBolts[i].alpha <= 0.01) {
        this.lightningBolts.splice(i, 1);
      }
    }

    // Update snow & embers
    for (const fl of this.flakes) {
      fl.y += fl.speed * dt;
      fl.x += (fl.drift + Math.sin(sec * 1.4 + fl.y * 8) * 0.012) * dt;
      if (fl.y > 1) {
        fl.y = -0.02;
        fl.x = Math.random();
      }
      if (fl.x < 0) fl.x += 1;
      if (fl.x >= 1) fl.x -= 1;
    }
    for (const em of this.embers) {
      em.life += dt;
      em.x += (em.vx + Math.sin(sec * 3 + em.y * 12) * 0.015) * dt;
      em.y += em.vy * dt;
      if (em.life >= em.maxLife || em.y < -0.05) {
        em.life = 0;
        em.x = 0.08 + Math.random() * 0.84;
        em.y = 0.88 + Math.random() * 0.14;
        em.vy = -(0.07 + Math.random() * 0.13);
      }
    }

    // Compute camera shake
    const sx = (Math.random() - 0.5) * 2 * this.shakePower;
    const sy = (Math.random() - 0.5) * 2 * this.shakePower;

    ctx.save();
    ctx.clearRect(0, 0, W, H);
    ctx.translate(sx, sy);

    const classicRect = this.getClassicRect(W, H);

    if (this.introPhase === 'playing') {
      // One-shot cues
      if (t >= 0.48 && !this.triggeredRumble) {
        this.triggeredRumble = true;
        this.activeCallbacks?.onPlaySfx?.('title_rumble');
      }
      if (t >= 0.85 && !this.triggeredSlash1) {
        this.triggeredSlash1 = true;
        this.activeCallbacks?.onPlaySfx?.('title_slash');
        this.hitstopLeft = 0.045;
        this.shakePower = 20;
        this.flashAlpha = 0.65;
        this.spawnBurst(classicRect.x + classicRect.w * 0.52, classicRect.y + classicRect.h * 0.48, 65, true);
        this.shockwaves.push({
          x: classicRect.x + classicRect.w * 0.5,
          y: classicRect.y + classicRect.h * 0.5,
          radius: 20,
          maxRadius: Math.max(W, H) * 0.52,
          alpha: 0.9,
          color: '#fb923c',
          lineWidth: 6,
        });
      }
      if (t >= 1.50 && !this.triggeredSlash2) {
        this.triggeredSlash2 = true;
        this.activeCallbacks?.onPlaySfx?.('title_shatter');
        this.hitstopLeft = 0.05;
        this.shakePower = 28;
        this.flashAlpha = 0.80;
        if (!this.spawnedShards) {
          this.spawnedShards = true;
          this.spawnClassicShards(classicRect);
        }
        this.spawnBurst(classicRect.x + classicRect.w * 0.5, classicRect.y + classicRect.h * 0.5, 95, true);
        this.shockwaves.push({
          x: classicRect.x + classicRect.w * 0.5,
          y: classicRect.y + classicRect.h * 0.5,
          radius: 30,
          maxRadius: Math.max(W, H) * 0.68,
          alpha: 1.0,
          color: '#38bdf8',
          lineWidth: 8,
        });
      }
      if (t >= 2.15 && !this.spawnedLightning1) {
        this.spawnedLightning1 = true;
        this.spawnLightning(W, H);
      }
      if (t >= 2.50 && !this.triggeredSlam) {
        this.triggeredSlam = true;
        this.activeCallbacks?.onPlaySfx?.('title_slam');
        this.hitstopLeft = 0.055;
        this.shakePower = 30;
        this.flashAlpha = 0.88;
        this.spawnBurst(W * 0.5, H * 0.38, 110, false);
        this.shockwaves.push({
          x: W * 0.5,
          y: H * 0.38,
          radius: 25,
          maxRadius: Math.max(W, H) * 0.78,
          alpha: 1.0,
          color: '#fde047',
          lineWidth: 10,
        });
        this.shockwaves.push({
          x: W * 0.5,
          y: H * 0.38,
          radius: 15,
          maxRadius: Math.max(W, H) * 0.55,
          alpha: 0.9,
          color: '#38bdf8',
          lineWidth: 5,
        });
      }
      if (t >= 2.56 && !this.spawnedLightning2) {
        this.spawnedLightning2 = true;
        this.spawnLightning(W, H);
      }

      // === LAYER 1: Background ===
      if (t < 0.85) {
        ctx.fillStyle = '#05070e';
        ctx.fillRect(0, 0, W, H);
        // Subtle 1993 CRT scanlines
        ctx.fillStyle = 'rgba(255, 255, 255, 0.025)';
        for (let y = 0; y < H; y += 4) {
          ctx.fillRect(0, y, W, 1);
        }
      } else if (t < 1.50) {
        // Reborn backdrop peeks vividly through the widening gash + dark border
        this.drawRebornBackdropLayer(ctx, W, H, sec, 1.06, 0.05);
      } else {
        const bgPunch = t < 2.55 ? 1.12 - 0.12 * easeOutCubic((t - 1.50) / 1.05) : 1.0 + Math.sin(sec * 0.7) * 0.015;
        this.drawRebornBackdropLayer(ctx, W, H, sec, bgPunch, 0.04);
      }

      // === LAYER 2: Classic Capsule Canvas (Phase 1 & Phase 2 Split) ===
      if (t < 0.85) {
        const fadeIn = clamp01(t / 0.16);
        const rumble = t > 0.48 ? ((t - 0.48) / 0.37) * 5.5 : 0;
        const rx = classicRect.x + (Math.random() - 0.5) * rumble * 2;
        const ry = classicRect.y + (Math.random() - 0.5) * rumble * 2;
        ctx.save();
        ctx.globalAlpha = fadeIn;
        this.drawClassicFrameWithBevel(ctx, { ...classicRect, x: rx, y: ry });

        // Molten crack preview from t = 0.50..0.85
        if (t > 0.50) {
          const crackP = clamp01((t - 0.50) / 0.35);
          const x1 = rx + classicRect.w * 0.86;
          const y1 = ry + classicRect.h * 0.08;
          const x2 = x1 - classicRect.w * 0.65 * crackP;
          const y2 = y1 + classicRect.h * 0.82 * crackP;
          this.drawSlashStreak(ctx, x1, y1, x2, y2, -16, 4 + crackP * 5, crackP, '#f97316', '#fef08a');
          if (Math.random() < 0.65) {
            this.sparks.push({
              x: x2,
              y: y2,
              vx: (Math.random() - 0.5) * 180,
              vy: (Math.random() - 0.7) * 180,
              size: 2.5,
              life: 0,
              maxLife: 0.25,
              color: '#fde047',
              gravity: 300,
            });
          }
        }
        ctx.restore();
      } else if (t < 1.50) {
        // Split classic canvas along diagonal slash (upper-right -> lower-left)
        const p = clamp01((t - 0.85) / 0.65);
        const sep = 14 + easeOutCubic(p) * 34;
        const xA = classicRect.x + classicRect.w * 0.88;
        const yA = classicRect.y - 10;
        const xB = classicRect.x + classicRect.w * 0.14;
        const yB = classicRect.y + classicRect.h + 10;

        // Upper-left half shifts up-left
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(classicRect.x - 40, classicRect.y - 40);
        ctx.lineTo(xA, yA);
        ctx.lineTo(xB, yB);
        ctx.lineTo(classicRect.x - 40, classicRect.y + classicRect.h + 40);
        ctx.closePath();
        ctx.clip();
        this.drawClassicFrameWithBevel(ctx, {
          ...classicRect,
          x: classicRect.x - sep * 0.6,
          y: classicRect.y - sep * 0.5,
        });
        ctx.restore();

        // Lower-right half shifts down-right
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(xA, yA);
        ctx.lineTo(classicRect.x + classicRect.w + 40, classicRect.y - 40);
        ctx.lineTo(classicRect.x + classicRect.w + 40, classicRect.y + classicRect.h + 40);
        ctx.lineTo(xB, yB);
        ctx.closePath();
        ctx.clip();
        this.drawClassicFrameWithBevel(ctx, {
          ...classicRect,
          x: classicRect.x + sep * 0.6,
          y: classicRect.y + sep * 0.5,
        });
        ctx.restore();

        // Glowing seared cut edges
        this.drawSlashStreak(
          ctx,
          xA - sep * 0.4,
          yA - sep * 0.3,
          xB - sep * 0.4,
          yB - sep * 0.3,
          -14,
          6,
          0.95 - p * 0.3,
          '#ea580c',
          '#fef9c3',
        );
        this.drawSlashStreak(
          ctx,
          xA + sep * 0.4,
          yA + sep * 0.3,
          xB + sep * 0.4,
          yB + sep * 0.3,
          -14,
          6,
          0.95 - p * 0.3,
          '#ea580c',
          '#fef9c3',
        );
      }

      // === LAYER 3: Flying Spinning Textured Classic Shards ===
      if (this.shards.length > 0 && this.classicImg && this.classicImg.complete && this.classicImg.naturalWidth > 0) {
        for (const sh of this.shards) {
          ctx.save();
          ctx.globalAlpha = sh.alpha;
          ctx.translate(sh.x, sh.y);
          ctx.rotate(sh.rot);
          ctx.beginPath();
          sh.polyNorm.forEach((pt, idx) => {
            const lx = (pt[0] - sh.cxNorm) * classicRect.w;
            const ly = (pt[1] - sh.cyNorm) * classicRect.h;
            if (idx === 0) ctx.moveTo(lx, ly);
            else ctx.lineTo(lx, ly);
          });
          ctx.closePath();
          ctx.save();
          ctx.clip();
          ctx.imageSmoothingEnabled = false;
          ctx.drawImage(
            this.classicImg,
            -sh.cxNorm * classicRect.w,
            -sh.cyNorm * classicRect.h,
            classicRect.w,
            classicRect.h,
          );
          ctx.restore();
          ctx.strokeStyle = 'rgba(251, 146, 60, 0.92)';
          ctx.lineWidth = 3;
          ctx.stroke();
          ctx.restore();
        }
      }

      // === LAYER 4: Jagged Lightning Bolts ===
      for (const bolt of this.lightningBolts) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = bolt.alpha;
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 6;
        ctx.beginPath();
        bolt.pts.forEach(([bx, by], i) => (i === 0 ? ctx.moveTo(bx, by) : ctx.lineTo(bx, by)));
        ctx.stroke();
        ctx.strokeStyle = '#fef9c3';
        ctx.lineWidth = 2.2;
        ctx.stroke();
        ctx.restore();
      }

      // === LAYER 5: Blender 3D Reborn Logo Slice-In (t = 2.28 .. 3.75) ===
      if (t >= 2.28 && this.rebornLogoImg && this.rebornLogoImg.complete && this.rebornLogoImg.naturalWidth > 0) {
        const logoW = Math.min(W * 0.84, 720);
        const logoH = logoW * (this.rebornLogoImg.naturalHeight / this.rebornLogoImg.naturalWidth);
        const lx = (W - logoW) * 0.5;
        const ly = Math.max(24, H * 0.10);

        const sliceP = clamp01((t - 2.28) / 0.24);
        const slamOffset = (1 - easeOutCubic(sliceP)) * (W * 0.48);
        const slamScale = t < 2.52 ? 1.06 : 1.0 + Math.max(0, 1 - (t - 2.52) / 0.28) * 0.08;
        const fadeOut = t > 3.45 ? 1 - clamp01((t - 3.45) / 0.30) : 1.0;

        ctx.save();
        ctx.globalAlpha = fadeOut;
        ctx.translate(W * 0.5, ly + logoH * 0.5);
        ctx.scale(slamScale, slamScale);
        ctx.translate(-W * 0.5, -(ly + logoH * 0.5));

        if (t < 2.52) {
          // Upper-left half flies in from top-left
          ctx.save();
          ctx.translate(-slamOffset, -slamOffset * 0.24);
          ctx.beginPath();
          ctx.moveTo(lx - 40, ly - 40);
          ctx.lineTo(lx + logoW + 40, ly - 40);
          ctx.lineTo(lx + logoW * 0.22, ly + logoH + 40);
          ctx.lineTo(lx - 40, ly + logoH + 40);
          ctx.closePath();
          ctx.clip();
          ctx.drawImage(this.rebornLogoImg, lx, ly, logoW, logoH);
          ctx.restore();

          // Lower-right half flies in from bottom-right
          ctx.save();
          ctx.translate(slamOffset, slamOffset * 0.24);
          ctx.beginPath();
          ctx.moveTo(lx + logoW + 40, ly - 40);
          ctx.lineTo(lx + logoW + 40, ly + logoH + 40);
          ctx.lineTo(lx + logoW * 0.22, ly + logoH + 40);
          ctx.closePath();
          ctx.clip();
          ctx.drawImage(this.rebornLogoImg, lx, ly, logoW, logoH);
          ctx.restore();
        } else {
          ctx.drawImage(this.rebornLogoImg, lx, ly, logoW, logoH);
          // Metallic sheen sweep across unified 3D logo
          const sheenP = clamp01((t - 2.52) / 0.55);
          if (sheenP < 1) {
            ctx.save();
            ctx.globalCompositeOperation = 'lighter';
            const sxPos = lx + sheenP * (logoW + 180) - 90;
            const grad = ctx.createLinearGradient(sxPos - 50, ly, sxPos + 50, ly + logoH);
            grad.addColorStop(0, 'rgba(255,255,255,0)');
            grad.addColorStop(0.5, `rgba(254, 240, 138, ${(0.55 * (1 - sheenP)).toFixed(2)})`);
            grad.addColorStop(1, 'rgba(255,255,255,0)');
            ctx.fillStyle = grad;
            ctx.fillRect(lx, ly, logoW, logoH);
            ctx.restore();
          }
        }
        ctx.restore();
      }

      // === LAYER 6: Blender 3D Dwarf Huskarl Action Choreography ===
      const heroSize = Math.min(W, H) * 0.68;
      if (t >= 0.80 && t < 1.50) {
        // Slash 1: rocket diagonally upper-right -> lower-left
        const p = clamp01((t - 0.80) / 0.70);
        const hx = W * (0.86 - 0.68 * easeOutCubic(p));
        const hy = H * (0.24 + 0.44 * easeOutCubic(p));
        const fIdx = p < 0.16 ? 0 : p < 0.30 ? 1 : p < 0.68 ? 2 : 3;
        if (p > 0.25 && p < 0.78) {
          this.drawSlashStreak(
            ctx,
            W * 0.86,
            H * 0.14,
            W * 0.18,
            H * 0.84,
            -72,
            14,
            1 - Math.abs(p - 0.5) * 1.9,
            '#f97316',
            '#fef9c3',
          );
        }
        this.drawHeroFrame(ctx, fIdx, hx, hy, heroSize * (0.95 + 0.22 * Math.sin(p * Math.PI)), false, -0.08);
      } else if (t >= 1.50 && t < 2.10) {
        // Slash 2: reverse cross-rip lower-left -> upper-right
        const p = clamp01((t - 1.50) / 0.60);
        const hx = W * (0.22 + 0.56 * easeOutCubic(p));
        const hy = H * (0.64 - 0.34 * easeOutCubic(p));
        const fIdx = p < 0.60 ? 4 : 5;
        if (p < 0.65) {
          this.drawSlashStreak(
            ctx,
            W * 0.16,
            H * 0.78,
            W * 0.84,
            H * 0.18,
            68,
            16,
            1 - p * 1.35,
            '#0ea5e9',
            '#fef08a',
          );
        }
        this.drawHeroFrame(ctx, fIdx, hx, hy, heroSize * 1.08, false, 0.06);
      } else if (t >= 2.10 && t < 3.75) {
        // Phase 4 & 5: Overhead leap -> guillotine slam -> landing crouch -> heroic guard
        let hx = W * 0.5;
        let hy = H * 0.55;
        let fIdx = 9;
        let sc = heroSize;

        if (t < 2.34) {
          const p = clamp01((t - 2.10) / 0.24);
          hx = W * (0.76 - 0.26 * easeOutCubic(p));
          hy = H * (0.34 - 0.12 * Math.sin(p * Math.PI));
          fIdx = 6;
          sc = heroSize * 0.96;
        } else if (t < 2.66) {
          const p = clamp01((t - 2.34) / 0.32);
          hx = W * 0.5;
          hy = H * (0.28 + 0.38 * easeOutCubic(p));
          fIdx = p < 0.65 ? 7 : 8;
          sc = heroSize * 1.10;
          if (p < 0.75) {
            this.drawSlashStreak(
              ctx,
              W * 0.5,
              H * 0.08,
              W * 0.5,
              H * 0.86,
              32,
              15,
              1 - p,
              '#f59e0b',
              '#ffffff',
            );
          }
        } else if (t < 3.10) {
          const p = clamp01((t - 2.66) / 0.44);
          hx = W * (0.5 + 0.30 * easeOutCubic(p));
          hy = H * (0.66 + 0.08 * easeOutCubic(p));
          fIdx = p < 0.55 ? 8 : 9;
          sc = heroSize * (1.05 - 0.16 * p);
        } else {
          const p = clamp01((t - 3.10) / 0.65);
          hx = W * (0.80 + 0.06 * easeOutBack(p));
          hy = H * 0.74;
          fIdx = 9;
          sc = heroSize * 0.88;
        }
        this.drawHeroFrame(ctx, fIdx, hx, hy, sc);
      }

      if (t >= 3.75) {
        this.finishIntro();
      }
    } else {
      // === STEADY AMBIENT REBORN BACKDROP ===
      const breath = 1.02 + Math.sin(sec * 0.35) * 0.015;
      this.drawRebornBackdropLayer(ctx, W, H, sec, breath, 0.22);

      // On wide screens, show the Blender 3D Dwarf Huskarl standing guard on the flank
      if (W >= 900) {
        const guardSize = Math.min(W, H) * 0.40;
        const bob = Math.sin(sec * 2.2) * 4;
        this.drawHeroFrame(ctx, 9, W * 0.88, H * 0.77 + bob, guardSize, false, 0, 0.94);
      }
    }

    // === LAYER 7: Snow, Rising Embers, Sparks, Shockwaves & Impact Flash ===
    for (const fl of this.flakes) {
      ctx.fillStyle = `rgba(255, 250, 235, ${fl.alpha.toFixed(2)})`;
      ctx.fillRect(Math.floor(fl.x * W), Math.floor(fl.y * H), fl.size, fl.size);
    }

    for (const em of this.embers) {
      const a = Math.sin(clamp01(em.life / em.maxLife) * Math.PI) * 0.85;
      ctx.fillStyle = em.color;
      ctx.globalAlpha = a;
      ctx.fillRect(em.x * W, em.y * H, em.size, em.size);
    }
    ctx.globalAlpha = 1;

    for (const sp of this.sparks) {
      const a = 1 - clamp01(sp.life / sp.maxLife);
      ctx.save();
      ctx.globalAlpha = a;
      if (!sp.isPixelDebris) ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = sp.color;
      ctx.fillRect(sp.x - sp.size * 0.5, sp.y - sp.size * 0.5, sp.size, sp.size);
      ctx.restore();
    }

    for (const sw of this.shockwaves) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = sw.alpha;
      ctx.strokeStyle = sw.color;
      ctx.lineWidth = sw.lineWidth;
      ctx.beginPath();
      ctx.arc(sw.x, sw.y, sw.radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    if (this.flashAlpha > 0.01) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = `rgba(255, 245, 210, ${this.flashAlpha.toFixed(2)})`;
      ctx.fillRect(-40, -40, W + 80, H + 80);
      ctx.restore();
    }

    ctx.restore();
  }

  private renderCreator(body: HTMLElement, root: HTMLElement, cb: TitleCallbacks) {
    const activePreset = ARCHETYPE_PRESETS[this.archetype];
    const presetCards = Object.values(ARCHETYPE_PRESETS)
      .map(
        (p) => `
      <button class="preset-card ${this.archetype === p.id ? 'selected' : ''}" data-arch="${p.id}">
        <div class="preset-head">
          <img class="pixel-img" src="${getSpriteDataUrl(p.spriteKey)}" alt="${esc(p.name)}"/>
          <div>
            <div style="font-weight:700;color:var(--gold-bright)">${esc(p.name)}</div>
            <div class="muted" style="font-size:0.72rem">${esc(p.subtitle)}</div>
          </div>
        </div>
        <div class="muted" style="font-size:0.74rem;line-height:1.3">${esc(p.description)}</div>
      </button>
    `,
      )
      .join('');

    const statKeys: Array<keyof StatBlock> = ['str', 'int', 'con', 'dex'];
    const statLabels: Record<keyof StatBlock, string> = {
      str: 'STR (Melee / Power)',
      int: 'INT (Mana / Spells)',
      con: 'CON (Health)',
      dex: 'DEX (Hit / Dodge)',
    };

    body.innerHTML = `
      <div class="card" style="display:flex;flex-direction:column;gap:12px">
        <div class="card-title"><span>1. Name & Hero Pedestal</span></div>
        <div class="title-forge-top">
          <div class="title-hero-pedestal">
            <img class="pixel-img title-hero-sprite" src="${getSpriteDataUrl(activePreset.spriteKey)}" alt="${esc(activePreset.name)}"/>
            <div class="pedestal-stone"></div>
            <div class="pedestal-label">${esc(activePreset.name)}</div>
          </div>
          <div style="flex:1;display:flex;flex-direction:column;gap:8px">
            <div class="input-row">
              <input class="text-input" id="hero-name-input" maxlength="20" value="${esc(this.name)}" placeholder="Hero Name"/>
              <button class="btn" id="btn-rand-name" title="Random Norse Name">${pxIcon('dice', 15)} Name</button>
            </div>
            <div class="muted" style="font-size:0.76rem;line-height:1.35">
              ${esc(activePreset.description)}
            </div>
          </div>
        </div>

        <div class="preset-grid">${presetCards}</div>

        <div class="card-title" style="margin-top:4px">
          <span>2. Attributes</span>
          <span style="font-size:0.85rem;color:${this.pool > 0 ? 'var(--gold-bright)' : 'var(--muted)'}">Unspent Points: ${this.pool}</span>
        </div>
        <div class="stat-grid">
          ${statKeys
            .map(
              (k) => `
            <div class="stat-box">
              <div>
                <div style="font-weight:700">${k.toUpperCase()}</div>
                <div class="muted" style="font-size:0.7rem">${statLabels[k]}</div>
              </div>
              <div class="stat-ctrl">
                <button data-dec="${k}">−</button>
                <span style="min-width:24px;text-align:center;font-weight:700">${this.stats[k]}</span>
                <button data-inc="${k}">+</button>
              </div>
            </div>`,
            )
            .join('')}
        </div>

        <div class="card-title" style="margin-top:4px"><span>3. Campaign Mode</span></div>
        <div class="mode-toggle">
          <button class="preset-card ${this.mode === 'classic' ? 'selected' : ''}" data-mode="classic">
            <div style="font-weight:700;color:var(--gold-bright)">Classic Mode</div>
            <div class="muted" style="font-size:0.75rem">Manual save slots + optional Temple revive on death (25% gold fee).</div>
          </button>
          <button class="preset-card ${this.mode === 'ironman' ? 'selected' : ''}" data-mode="ironman">
            <div style="font-weight:700;color:#fca5a5">Ironman (Permadeath)</div>
            <div class="muted" style="font-size:0.75rem">Single auto-save deleted permanently on death. True roguelike honor.</div>
          </button>
        </div>

        <button class="btn btn-primary" id="btn-begin" style="margin-top:4px;font-size:1rem">
          ${pxIcon('sword', 16)} Enter Skaldheim
        </button>
      </div>
    `;

    const nameInput = body.querySelector('#hero-name-input') as HTMLInputElement;
    nameInput.addEventListener('input', () => {
      this.name = nameInput.value;
    });
    body.querySelector('#btn-rand-name')?.addEventListener('click', () => {
      this.name = NORSE_NAMES[Math.floor(Math.random() * NORSE_NAMES.length)];
      nameInput.value = this.name;
    });

    body.querySelectorAll<HTMLButtonElement>('[data-arch]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const arch = btn.dataset.arch as ArchetypeId;
        this.archetype = arch;
        this.stats = { ...ARCHETYPE_PRESETS[arch].baseStats };
        this.pool = 0;
        this.render(root, cb);
      });
    });

    body.querySelectorAll<HTMLButtonElement>('[data-dec]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const k = btn.dataset.dec as keyof StatBlock;
        if (this.stats[k] > 6) {
          this.stats[k]--;
          this.pool++;
          this.render(root, cb);
        }
      });
    });

    body.querySelectorAll<HTMLButtonElement>('[data-inc]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const k = btn.dataset.inc as keyof StatBlock;
        if (this.pool > 0 && this.stats[k] < 22) {
          this.stats[k]++;
          this.pool--;
          this.render(root, cb);
        }
      });
    });

    body.querySelectorAll<HTMLButtonElement>('[data-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.mode = btn.dataset.mode as GameMode;
        this.render(root, cb);
      });
    });

    body.querySelector('#btn-begin')?.addEventListener('click', () => {
      this.destroy();
      cb.onStartNew({
        name: this.name,
        archetype: this.archetype,
        mode: this.mode,
        stats: { ...this.stats },
      });
    });
  }

  private renderSaves(body: HTMLElement, root: HTMLElement, cb: TitleCallbacks) {
    const slots = listSaveSlots();
    body.innerHTML = `
      <div class="card" style="display:flex;flex-direction:column;gap:10px">
        <div class="card-title">
          <span>Saved Expeditions</span>
          <label class="btn btn-sm" style="cursor:pointer">
            ${pxIcon('import', 14)} Import JSON
            <input type="file" id="import-json-file" accept=".json,application/json" style="display:none"/>
          </label>
        </div>
        ${
          slots.length === 0
            ? '<div class="muted">No saved heroes yet. Forge a hero or import a JSON save file.</div>'
            : `<div class="item-list">
                ${slots
                  .map(
                    (s) => `
                  <div class="item-row">
                    <img class="pixel-img" src="${getSpriteDataUrl(ARCHETYPE_PRESETS[s.archetype].spriteKey)}" alt=""/>
                    <div class="item-row-main">
                      <div class="item-row-name">${esc(s.name)} · Lv.${s.level} ${esc(ARCHETYPE_PRESETS[s.archetype].name)}</div>
                      <div class="item-row-sub">${s.mode === 'ironman' ? 'Ironman' : 'Classic'} · Floor ${s.currentDepth} · Best F${s.deepestFloor} · Turn ${s.turn}</div>
                    </div>
                    <button class="btn btn-sm btn-primary" data-load="${s.saveId}">Load</button>
                    <button class="btn btn-sm btn-danger" data-del="${s.saveId}">${pxIcon('close', 13)}</button>
                  </div>`,
                  )
                  .join('')}
              </div>`
        }
      </div>
    `;

    body.querySelectorAll<HTMLButtonElement>('[data-load]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const st = loadSaveById(btn.dataset.load!);
        if (st) {
          this.destroy();
          cb.onLoadState(st);
        }
      });
    });
    body.querySelectorAll<HTMLButtonElement>('[data-del]').forEach((btn) => {
      btn.addEventListener('click', () => {
        deleteSaveById(btn.dataset.del!);
        this.render(root, cb);
      });
    });

    const fileInput = body.querySelector('#import-json-file') as HTMLInputElement;
    fileInput?.addEventListener('change', async () => {
      const f = fileInput.files?.[0];
      if (!f) return;
      try {
        const text = await f.text();
        const state = importSaveJson(text);
        this.destroy();
        cb.onLoadState(state);
      } catch (err) {
        alert((err as Error).message || 'Invalid save file');
      }
    });
  }

  private renderHall(body: HTMLElement) {
    const hall = loadHallOfHeroes();
    body.innerHTML = `
      <div class="card" style="display:flex;flex-direction:column;gap:8px">
        <div class="card-title"><span>Valhalla & Hall of Heroes</span></div>
        ${
          hall.length === 0
            ? '<div class="muted">No fallen or retired legends recorded yet.</div>'
            : `<div class="item-list">
                ${hall
                  .map(
                    (h, idx) => `
                  <div class="item-row">
                    <div style="font-weight:700;color:var(--gold);min-width:26px">#${idx + 1}</div>
                    <div class="item-row-main">
                      <div class="item-row-name">${esc(h.name)} · Lv.${h.level} ${esc(ARCHETYPE_PRESETS[h.archetype]?.name ?? h.archetype)} (${h.mode})</div>
                      <div class="item-row-sub">Score ${h.score} · Best F${h.deepestFloor} · ${h.kills} kills · ${h.bossesSlain} bosses · ${esc(h.causeOfDeath)}</div>
                    </div>
                  </div>`,
                  )
                  .join('')}
              </div>`
        }
      </div>
    `;
  }
}
