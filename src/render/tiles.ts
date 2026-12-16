import type { BiomeId } from '../game/types';
import {
  createCanvas64,
  drawGlowOrb,
  drawMetallicBlade,
  drawPoly,
  drawStoneBlock,
  hash2d,
} from './artUtils';

interface BiomePalette {
  floorBase: string;
  floorStoneA: string;
  floorStoneB: string;
  floorMortar: string;
  floorHighlight: string;
  wallTop: string;
  wallTopRim: string;
  wallFrontA: string;
  wallFrontB: string;
  wallMortar: string;
  accent: string;
}

const BIOME_PALETTES: Record<BiomeId, BiomePalette> = {
  village: {
    floorBase: '#bac6d6',
    floorStoneA: '#cbd6e3',
    floorStoneB: '#aebbc9',
    floorMortar: '#7e8da1',
    floorHighlight: '#e4edf7',
    wallTop: '#56647a',
    wallTopRim: '#94a3b8',
    wallFrontA: '#424e61',
    wallFrontB: '#354052',
    wallMortar: '#1d2430',
    accent: '#fbbf24',
  },
  mines: {
    floorBase: '#27201c',
    floorStoneA: '#352b25',
    floorStoneB: '#2d2520',
    floorMortar: '#17120f',
    floorHighlight: '#4a3c34',
    wallTop: '#4e3e32',
    wallTopRim: '#786252',
    wallFrontA: '#5c493b',
    wallFrontB: '#47382c',
    wallMortar: '#1a130e',
    accent: '#d97706',
  },
  crypts: {
    floorBase: '#1b212d',
    floorStoneA: '#262e3e',
    floorStoneB: '#202736',
    floorMortar: '#10141c',
    floorHighlight: '#3a465c',
    wallTop: '#3a465c',
    wallTopRim: '#627494',
    wallFrontA: '#313b4f',
    wallFrontB: '#252d3d',
    wallMortar: '#10141c',
    accent: '#38bdf8',
  },
  jotunheim: {
    floorBase: '#162636',
    floorStoneA: '#1e3447',
    floorStoneB: '#182b3b',
    floorMortar: '#0d1824',
    floorHighlight: '#376180',
    wallTop: '#416f91',
    wallTopRim: '#84c5eb',
    wallFrontA: '#2e5470',
    wallFrontB: '#224057',
    wallMortar: '#0e1d29',
    accent: '#7dd3fc',
  },
  muspelheim: {
    floorBase: '#211515',
    floorStoneA: '#2f1e1d',
    floorStoneB: '#271918',
    floorMortar: '#120a0a',
    floorHighlight: '#4d302c',
    wallTop: '#4a2925',
    wallTopRim: '#87483d',
    wallFrontA: '#3d201c',
    wallFrontB: '#2e1714',
    wallMortar: '#120807',
    accent: '#fb923c',
  },
  abyss: {
    floorBase: '#14111f',
    floorStoneA: '#1e192e',
    floorStoneB: '#181426',
    floorMortar: '#0a0812',
    floorHighlight: '#372e54',
    wallTop: '#3e325c',
    wallTopRim: '#7560ab',
    wallFrontA: '#2d2345',
    wallFrontB: '#221a36',
    wallMortar: '#090710',
    accent: '#c084fc',
  },
};

export function buildTileSprites(): Record<string, HTMLCanvasElement> {
  const out: Record<string, HTMLCanvasElement> = {};

  // === BIOME FLOORS (4 variants) & 2.5D WALLS ===
  for (const [id, pal] of Object.entries(BIOME_PALETTES) as Array<[BiomeId, BiomePalette]>) {
    for (let v = 0; v < 4; v++) {
      out[`tile_floor_${id}_${v}`] = createCanvas64((ctx) => {
        ctx.fillStyle = pal.floorBase;
        ctx.fillRect(0, 0, 64, 64);

        // Varied flagstones per variant
        const layouts: Array<Array<[number, number, number, number]>> = [
          [
            [2, 2, 29, 28],
            [33, 2, 29, 28],
            [2, 32, 18, 30],
            [22, 32, 40, 30],
          ],
          [
            [2, 2, 38, 22],
            [42, 2, 20, 22],
            [2, 26, 26, 36],
            [30, 26, 32, 36],
          ],
          [
            [2, 2, 28, 36],
            [32, 2, 30, 18],
            [32, 22, 30, 40],
            [2, 40, 28, 22],
          ],
          [
            [2, 2, 60, 28],
            [2, 32, 28, 30],
            [32, 32, 30, 30],
          ],
        ];
        const blocks = layouts[v];
        blocks.forEach(([bx, by, bw, bh], i) => {
          const col = (i + v) % 2 === 0 ? pal.floorStoneA : pal.floorStoneB;
          drawStoneBlock(ctx, bx, by, bw, bh, col, pal.floorHighlight, pal.floorMortar, 3);
        });

        // Subtle stone grain speckles
        for (let s = 0; s < 14; s++) {
          const sx = Math.floor(hash2d(s, v, id.length) * 58) + 3;
          const sy = Math.floor(hash2d(v, s, id.charCodeAt(0)) * 58) + 3;
          ctx.fillStyle = s % 2 === 0 ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.16)';
          ctx.fillRect(sx, sy, 2, 2);
        }

        // Biome-specific micro-details on variant 2 & 3
        if (v >= 2) {
          if (id === 'mines') {
            // Copper ore glints or pebbles
            ctx.fillStyle = '#b45309';
            ctx.fillRect(14, 18, 4, 3);
            ctx.fillStyle = '#f59e0b';
            ctx.fillRect(15, 18, 2, 1);
            ctx.fillStyle = '#57473c';
            ctx.fillRect(46, 48, 5, 4);
          } else if (id === 'crypts' && v === 3) {
            // Faint carved barrow rune
            ctx.strokeStyle = 'rgba(125, 211, 252, 0.18)';
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            ctx.moveTo(32, 10);
            ctx.lineTo(32, 24);
            ctx.moveTo(26, 15);
            ctx.lineTo(38, 19);
            ctx.stroke();
          } else if (id === 'jotunheim') {
            ctx.strokeStyle = 'rgba(186, 230, 253, 0.25)';
            ctx.lineWidth = 1.2;
            ctx.beginPath();
            ctx.moveTo(10, 44);
            ctx.lineTo(24, 38);
            ctx.lineTo(30, 46);
            ctx.stroke();
          } else if (id === 'muspelheim' && v === 3) {
            // Glowing ember crack
            ctx.strokeStyle = 'rgba(249, 115, 22, 0.45)';
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            ctx.moveTo(18, 30);
            ctx.lineTo(30, 32);
            ctx.lineTo(40, 28);
            ctx.stroke();
          } else if (id === 'abyss' && v === 3) {
            drawGlowOrb(ctx, 44, 44, 7, 'rgba(192, 132, 252, 0.22)', 'rgba(192, 132, 252, 0)');
          }
        }
      });
    }

    // Wall Top (2 variants)
    for (let v = 0; v < 2; v++) {
      out[`tile_wall_top_${id}_${v}`] = createCanvas64((ctx) => {
        ctx.fillStyle = pal.wallTop;
        ctx.fillRect(0, 0, 64, 64);
        // Subtle bevel cap & stone seams
        ctx.fillStyle = 'rgba(0,0,0,0.22)';
        ctx.fillRect(0, 28, 64, 3);
        ctx.fillRect(v === 0 ? 30 : 20, 0, 3, 28);
        ctx.fillRect(v === 0 ? 16 : 44, 31, 3, 33);
        ctx.fillStyle = pal.wallTopRim;
        ctx.globalAlpha = 0.25;
        ctx.fillRect(0, 0, 64, 3);
        ctx.globalAlpha = 1;
        // Cracks
        ctx.strokeStyle = pal.wallMortar;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(12, 12);
        ctx.lineTo(22, 18);
        ctx.stroke();
      });
    }

    // Wall Front (3 variants - 2.5D south-facing masonry!)
    for (let v = 0; v < 3; v++) {
      out[`tile_wall_front_${id}_${v}`] = createCanvas64((ctx) => {
        // Top cap (upper 22px)
        ctx.fillStyle = pal.wallTop;
        ctx.fillRect(0, 0, 64, 22);
        ctx.fillStyle = pal.wallTopRim;
        ctx.fillRect(0, 19, 64, 3);
        ctx.fillStyle = 'rgba(255,255,255,0.12)';
        ctx.fillRect(0, 0, 64, 2);

        // Front stone face (lower 42px)
        ctx.fillStyle = pal.wallMortar;
        ctx.fillRect(0, 22, 64, 42);

        const row1H = 19;
        const row2H = 19;
        const offset = v * 8;
        drawStoneBlock(ctx, 1, 24, 28 + (offset % 10), row1H, pal.wallFrontA, pal.wallTopRim, pal.wallMortar, 2);
        drawStoneBlock(ctx, 31 + (offset % 10), 24, 32 - (offset % 10), row1H, pal.wallFrontB, pal.wallTopRim, pal.wallMortar, 2);

        drawStoneBlock(ctx, 1, 45, 16, row2H, pal.wallFrontB, pal.wallTopRim, pal.wallMortar, 2);
        drawStoneBlock(ctx, 19, 45, 28, row2H, pal.wallFrontA, pal.wallTopRim, pal.wallMortar, 2);
        drawStoneBlock(ctx, 49, 45, 14, row2H, pal.wallFrontB, pal.wallTopRim, pal.wallMortar, 2);

        // Bottom ambient grime shadow
        const grd = ctx.createLinearGradient(0, 50, 0, 64);
        grd.addColorStop(0, 'rgba(0,0,0,0)');
        grd.addColorStop(1, 'rgba(0,0,0,0.45)');
        ctx.fillStyle = grd;
        ctx.fillRect(0, 50, 64, 14);

        // Occasional rune/vine/frost accent
        if (v === 2 && id === 'jotunheim') {
          // Icicles hanging from wall lip
          ctx.fillStyle = '#bae6fd';
          drawPoly(ctx, [[12, 22], [17, 22], [14.5, 32]], '#bae6fd');
          drawPoly(ctx, [[44, 22], [50, 22], [47, 34]], '#e0f2fe');
        } else if (v === 1 && id === 'mines') {
          // Timber support beam
          ctx.fillStyle = '#5c3c24';
          ctx.fillRect(6, 22, 8, 42);
          ctx.fillStyle = '#785032';
          ctx.fillRect(7, 22, 3, 42);
        }
      });
    }
  }

  // === NORDIC VILLAGE TIMBER CABIN WALLS ===
  out.tile_wall_village_top = createCanvas64((ctx) => {
    // Snow-dusted dark slate/shingle roof
    ctx.fillStyle = '#334155';
    ctx.fillRect(0, 0, 64, 64);
    ctx.fillStyle = '#475569';
    for (let y = 4; y < 60; y += 12) {
      ctx.fillRect(0, y, 64, 8);
    }
    // Snow drift on roof
    ctx.fillStyle = '#e2edf8';
    ctx.beginPath();
    ctx.roundRect(4, 6, 56, 22, 8);
    ctx.fill();
    ctx.fillStyle = '#cbd9eb';
    ctx.fillRect(10, 24, 44, 5);
  });

  out.tile_wall_village_front = createCanvas64((ctx) => {
    // Snow-laden roof eave (top 22px)
    ctx.fillStyle = '#475569';
    ctx.fillRect(0, 0, 64, 22);
    ctx.fillStyle = '#eef5fc';
    ctx.fillRect(0, 6, 64, 13);
    ctx.fillStyle = '#94a3b8';
    ctx.fillRect(0, 19, 64, 3);

    // Warm timber log wall
    ctx.fillStyle = '#5c3d24';
    ctx.fillRect(0, 22, 64, 42);
    for (let y = 24; y < 62; y += 8) {
      ctx.fillStyle = '#734d2e';
      ctx.fillRect(0, y, 64, 5);
      ctx.fillStyle = '#3d2715';
      ctx.fillRect(0, y + 5, 64, 2);
    }
    // Vertical corner posts
    ctx.fillStyle = '#4a301b';
    ctx.fillRect(0, 22, 7, 42);
    ctx.fillRect(57, 22, 7, 42);

    // Warm glowing mullioned window
    ctx.fillStyle = '#291a0e';
    ctx.fillRect(20, 30, 24, 22);
    ctx.fillStyle = '#fbbf24';
    ctx.fillRect(23, 33, 18, 16);
    ctx.fillStyle = '#fef08a';
    ctx.fillRect(25, 35, 14, 12);
    // Window crossbars
    ctx.fillStyle = '#4a301b';
    ctx.fillRect(31, 33, 2, 16);
    ctx.fillRect(23, 40, 18, 2);
  });

  // === ANIMATED WALL TORCH OVERLAYS ===
  for (let f = 0; f < 2; f++) {
    out[`tile_wall_torch_${f}`] = createCanvas64((ctx) => {
      // Iron bracket
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(29, 34, 6, 16);
      ctx.fillRect(26, 36, 12, 4);
      // Warm glow
      drawGlowOrb(ctx, 32, 28, 22 + f * 3, 'rgba(251, 146, 60, 0.55)', 'rgba(251, 146, 60, 0)');
      // Flame
      drawPoly(
        ctx,
        [
          [26, 35],
          [29, f === 0 ? 18 : 20],
          [32, f === 0 ? 14 : 16],
          [36, f === 0 ? 20 : 17],
          [38, 35],
        ],
        '#ea580c',
      );
      drawPoly(
        ctx,
        [
          [29, 35],
          [32, f === 0 ? 20 : 22],
          [35, 35],
        ],
        '#fde047',
      );
    });
  }

  // === SNOW (4 variants) ===
  for (let v = 0; v < 4; v++) {
    out[`tile_snow_${v}`] = createCanvas64((ctx) => {
      ctx.fillStyle = '#d6e2f0';
      ctx.fillRect(0, 0, 64, 64);
      // Soft wind-swept drifts
      ctx.fillStyle = '#e8f1fa';
      ctx.beginPath();
      ctx.ellipse(18 + v * 6, 18, 18, 8, -0.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#c0d1e6';
      ctx.beginPath();
      ctx.ellipse(42 - v * 4, 46, 16, 6, 0.15, 0, Math.PI * 2);
      ctx.fill();
      if (v === 2) {
        // Subtle footprint / pebble
        ctx.fillStyle = '#9aaec7';
        ctx.fillRect(24, 30, 4, 3);
        ctx.fillRect(32, 34, 4, 3);
      } else if (v === 3) {
        // Tiny frosted grass tuft
        ctx.strokeStyle = '#6b8299';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(46, 28);
        ctx.lineTo(44, 21);
        ctx.moveTo(48, 28);
        ctx.lineTo(51, 20);
        ctx.stroke();
      }
    });
  }

  // === COBBLE (2 variants) ===
  for (let v = 0; v < 2; v++) {
    out[`tile_cobble_${v}`] = createCanvas64((ctx) => {
      ctx.fillStyle = '#475161';
      ctx.fillRect(0, 0, 64, 64);
      const colors = ['#6b778a', '#7c889c', '#5b6678'];
      for (let row = 0; row < 4; row++) {
        for (let col = 0; col < 4; col++) {
          const sx = col * 16 + (row % 2 === 1 ? 6 : 1) - (v * 3);
          const sy = row * 16 + 2;
          const c = colors[(row + col + v) % colors.length];
          drawStoneBlock(ctx, (sx + 64) % 52 + 2, sy, 13, 12, c, '#9aa6ba', '#2e3642', 4);
        }
      }
      // Snow tucked in corner
      ctx.fillStyle = 'rgba(226, 237, 248, 0.45)';
      ctx.fillRect(0, 0, 10, 6);
    });
  }

  // === WOOD FLOOR ===
  out.tile_wood = createCanvas64((ctx) => {
    ctx.fillStyle = '#5c3e26';
    ctx.fillRect(0, 0, 64, 64);
    const planks = ['#6e4b2e', '#624228', '#755134', '#593b23'];
    for (let i = 0; i < 4; i++) {
      const y = i * 16;
      ctx.fillStyle = planks[i];
      ctx.fillRect(0, y + 1, 64, 14);
      ctx.fillStyle = '#382313';
      ctx.fillRect(0, y + 15, 64, 1.5);
      // Nail studs
      ctx.fillStyle = '#271a10';
      ctx.fillRect(6, y + 4, 2, 2);
      ctx.fillRect(6, y + 11, 2, 2);
      ctx.fillRect(56, y + 4, 2, 2);
      ctx.fillRect(56, y + 11, 2, 2);
    }
  });

  // === NORDIC PINE TREE (2 variants) ===
  for (let v = 0; v < 2; v++) {
    out[`tile_tree_${v}`] = createCanvas64((ctx) => {
      // Snow base
      ctx.fillStyle = '#d6e2f0';
      ctx.fillRect(0, 0, 64, 64);
      // Cast shadow on snow
      ctx.fillStyle = 'rgba(30, 50, 80, 0.25)';
      ctx.beginPath();
      ctx.ellipse(36, 54, 20, 7, 0, 0, Math.PI * 2);
      ctx.fill();
      // Trunk
      ctx.fillStyle = '#4a2f1d';
      ctx.fillRect(27, 44, 10, 14);
      ctx.fillStyle = '#69442b';
      ctx.fillRect(28, 44, 4, 14);

      // 3 evergreen tiers
      const tiers = [
        [32, 24, 24, 48],
        [32, 13, 19, 36],
        [32, 4, 13, 24],
      ];
      const greens = ['#143827', '#1a4a33', '#235e41'];
      tiers.forEach(([cx, topY, halfW, botY], idx) => {
        drawPoly(
          ctx,
          [
            [cx + (v === 1 ? 1 : 0), topY],
            [cx + halfW, botY],
            [cx - halfW, botY],
          ],
          greens[idx],
          '#0c2418',
          1.5,
        );
        // Snow bough cap
        drawPoly(
          ctx,
          [
            [cx + (v === 1 ? 1 : 0), topY],
            [cx + halfW * 0.55, topY + (botY - topY) * 0.45],
            [cx, topY + (botY - topY) * 0.32],
            [cx - halfW * 0.45, topY + (botY - topY) * 0.48],
          ],
          '#e6f0fa',
        );
      });
    });
  }

  // === WATER (2 animated frames) ===
  for (let f = 0; f < 2; f++) {
    out[`tile_water_${f}`] = createCanvas64((ctx) => {
      ctx.fillStyle = '#163d5e';
      ctx.fillRect(0, 0, 64, 64);
      ctx.fillStyle = '#1e527d';
      ctx.fillRect(0, f * 8, 64, 24);
      ctx.strokeStyle = '#60a5fa';
      ctx.lineWidth = 2;
      ctx.lineCap = 'round';
      for (let i = 0; i < 3; i++) {
        const y = 14 + i * 18;
        const x = 8 + ((i * 17 + f * 12) % 30);
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.quadraticCurveTo(x + 9, y - 4, x + 18, y);
        ctx.stroke();
      }
      ctx.strokeStyle = 'rgba(224, 242, 254, 0.45)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(22 + f * 6, 26);
      ctx.lineTo(32 + f * 6, 26);
      ctx.stroke();
    });
  }

  // === LAVA (2 animated frames) ===
  for (let f = 0; f < 2; f++) {
    out[`tile_lava_${f}`] = createCanvas64((ctx) => {
      ctx.fillStyle = '#6b140b';
      ctx.fillRect(0, 0, 64, 64);
      drawGlowOrb(ctx, 22 + f * 6, 22, 22, '#f97316', 'rgba(249, 115, 22, 0)');
      drawGlowOrb(ctx, 44 - f * 5, 44, 22, '#ea580c', 'rgba(234, 88, 12, 0)');
      ctx.fillStyle = '#facc15';
      ctx.beginPath();
      ctx.ellipse(24 + f * 4, 24, 10, 5, 0.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(42 - f * 4, 44, 8, 4, -0.4, 0, Math.PI * 2);
      ctx.fill();
      // Basalt crust islands
      ctx.fillStyle = '#2e1613';
      ctx.beginPath();
      ctx.arc(10, 50, 7, 0, Math.PI * 2);
      ctx.arc(52, 14, 6, 0, Math.PI * 2);
      ctx.fill();
    });
  }

  // === GLACIAL ICE ===
  out.tile_ice = createCanvas64((ctx) => {
    const g = ctx.createLinearGradient(0, 0, 64, 64);
    g.addColorStop(0, '#7cc5eb');
    g.addColorStop(0.5, '#5caad4');
    g.addColorStop(1, '#448fb8');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
    // Specular diagonal glints
    ctx.strokeStyle = 'rgba(240, 249, 255, 0.6)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(10, 22);
    ctx.lineTo(24, 8);
    ctx.moveTo(34, 52);
    ctx.lineTo(54, 32);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(14, 116, 144, 0.35)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(18, 42);
    ctx.lineTo(36, 36);
    ctx.lineTo(44, 46);
    ctx.stroke();
  });

  // === BRIDGE ===
  out.tile_bridge = createCanvas64((ctx) => {
    ctx.fillStyle = '#163d5e';
    ctx.fillRect(0, 0, 64, 64);
    ctx.fillStyle = '#5c3c22';
    ctx.fillRect(6, 0, 52, 64);
    for (let y = 0; y < 64; y += 10) {
      ctx.fillStyle = y % 20 === 0 ? '#785130' : '#694628';
      ctx.fillRect(8, y + 1, 48, 8);
    }
    // Side rails
    ctx.fillStyle = '#94673f';
    ctx.fillRect(5, 0, 5, 64);
    ctx.fillRect(54, 0, 5, 64);
    ctx.fillStyle = '#362111';
    ctx.fillRect(10, 0, 2, 64);
    ctx.fillRect(52, 0, 2, 64);
  });

  // === DOORS ===
  out.tile_door_closed = createCanvas64((ctx) => {
    ctx.fillStyle = '#2d241e';
    ctx.fillRect(0, 0, 64, 64);
    // Stone arch frame
    drawStoneBlock(ctx, 2, 2, 60, 60, '#4a5568', '#718096', '#1a202c', 4);
    // Oak door planks
    ctx.fillStyle = '#6b4226';
    ctx.fillRect(10, 8, 44, 52);
    ctx.fillStyle = '#4f2f19';
    for (let x = 20; x <= 44; x += 11) ctx.fillRect(x, 8, 2, 52);
    // Iron bands
    ctx.fillStyle = '#334155';
    ctx.fillRect(10, 18, 44, 5);
    ctx.fillRect(10, 44, 44, 5);
    // Brass ring handle
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(44, 34, 4, 0, Math.PI * 2);
    ctx.stroke();
  });

  out.tile_door_open = createCanvas64((ctx) => {
    ctx.fillStyle = '#2d2520';
    ctx.fillRect(0, 0, 64, 64);
    ctx.fillStyle = '#475569';
    ctx.fillRect(2, 2, 8, 60);
    ctx.fillRect(54, 2, 8, 60);
    // Swung open door leaf
    ctx.fillStyle = '#6b4226';
    ctx.fillRect(10, 6, 10, 52);
    ctx.fillStyle = '#334155';
    ctx.fillRect(10, 18, 10, 4);
    ctx.fillRect(10, 44, 10, 4);
  });

  // === STAIRS ===
  out.tile_stairs_down = createCanvas64((ctx) => {
    ctx.fillStyle = '#181c24';
    ctx.fillRect(0, 0, 64, 64);
    drawStoneBlock(ctx, 4, 4, 56, 56, '#2d3544', '#526078', '#090c12', 4);
    const steps = ['#6e7c94', '#586478', '#444e5e', '#313947', '#1e232e', '#0d1017'];
    steps.forEach((col, i) => {
      ctx.fillStyle = col;
      ctx.fillRect(10 + i * 3, 10 + i * 8, 44 - i * 6, 7);
    });
    // Downward gold arrow hint
    drawPoly(ctx, [[32, 54], [25, 45], [39, 45]], '#f59e0b', '#0b0f17', 1.2);
  });

  out.tile_stairs_up = createCanvas64((ctx) => {
    ctx.fillStyle = '#202633';
    ctx.fillRect(0, 0, 64, 64);
    drawStoneBlock(ctx, 4, 4, 56, 56, '#2d3544', '#64748b', '#0d1117', 4);
    const steps = ['#333c4d', '#49556b', '#62718c', '#7d8fae', '#9eb2d4', '#c5d6f2'];
    steps.forEach((col, i) => {
      ctx.fillStyle = col;
      ctx.fillRect(10, 50 - i * 7, 44, 6);
    });
    drawPoly(ctx, [[32, 9], [25, 18], [39, 18]], '#facc15', '#0b0f17', 1.2);
  });

  // === WAYGATE ===
  out.tile_waygate = createCanvas64((ctx) => {
    ctx.fillStyle = '#1e2533';
    ctx.fillRect(0, 0, 64, 64);
    drawGlowOrb(ctx, 32, 32, 30, 'rgba(56, 189, 248, 0.45)', 'rgba(56, 189, 248, 0)');
    // Carved stone ring
    ctx.strokeStyle = '#64748b';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.arc(32, 32, 22, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(32, 32, 25, 0, Math.PI * 2);
    ctx.stroke();
    // Swirling Bifrost vortex
    drawGlowOrb(ctx, 32, 32, 16, '#e0f2fe', '#0284c7');
    ctx.strokeStyle = '#7dd3fc';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(32, 32, 11, 0.4, Math.PI * 1.5);
    ctx.stroke();
  });

  // === BONFIRE (2 frames) ===
  for (let f = 0; f < 2; f++) {
    out[`tile_bonfire_${f}`] = createCanvas64((ctx) => {
      ctx.fillStyle = '#5b6678';
      ctx.fillRect(0, 0, 64, 64);
      // Stone ring
      for (let i = 0; i < 8; i++) {
        const ang = (i / 8) * Math.PI * 2;
        drawStoneBlock(
          ctx,
          32 + Math.cos(ang) * 20 - 6,
          36 + Math.sin(ang) * 14 - 5,
          12,
          10,
          '#64748b',
          '#94a3b8',
          '#1e293b',
          4,
        );
      }
      // Charred logs
      ctx.fillStyle = '#451a03';
      ctx.fillRect(16, 36, 32, 7);
      ctx.fillRect(22, 32, 20, 12);
      // Multi-layered fire
      drawGlowOrb(ctx, 32, 30, 26, 'rgba(251, 146, 60, 0.5)', 'rgba(251, 146, 60, 0)');
      drawPoly(ctx, [[18, 38], [26, 14 + f * 3], [33, 8 - f * 2], [41, 18], [46, 38]], '#ea580c');
      drawPoly(ctx, [[24, 38], [31, 16 + f * 2], [39, 38]], '#facc15');
      drawPoly(ctx, [[28, 38], [32, 24], [36, 38]], '#fef9c3');
    });
  }

  // === SHRINE ===
  out.tile_shrine = createCanvas64((ctx) => {
    ctx.fillStyle = '#242b38';
    ctx.fillRect(0, 0, 64, 64);
    drawGlowOrb(ctx, 32, 28, 26, 'rgba(251, 191, 36, 0.25)', 'rgba(251, 191, 36, 0)');
    // Stepped plinth
    drawStoneBlock(ctx, 12, 46, 40, 12, '#475569', '#94a3b8', '#0f172a', 2);
    drawStoneBlock(ctx, 18, 38, 28, 10, '#64748b', '#cbd5e1', '#1e293b', 2);
    // Runestone obelisk
    drawPoly(ctx, [[24, 38], [26, 12], [32, 6], [38, 12], [40, 38]], '#94a3b8', '#1e293b', 2);
    // Glowing rune sigil
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(32, 14);
    ctx.lineTo(32, 32);
    ctx.moveTo(27, 20);
    ctx.lineTo(37, 25);
    ctx.moveTo(27, 26);
    ctx.lineTo(37, 20);
    ctx.stroke();
  });

  // === TRAP & CURSED CHEST ===
  out.tile_trap = createCanvas64((ctx) => {
    ctx.fillStyle = 'rgba(127, 29, 29, 0.55)';
    ctx.beginPath();
    ctx.roundRect(10, 10, 44, 44, 6);
    ctx.fill();
    ctx.strokeStyle = '#ef4444';
    ctx.lineWidth = 2;
    ctx.stroke();
    // Iron spikes
    const pts = [
      [20, 24],
      [44, 24],
      [32, 36],
      [20, 48],
      [44, 48],
    ];
    for (const [sx, sy] of pts) {
      drawPoly(ctx, [[sx, sy - 11], [sx + 5, sy], [sx - 5, sy]], '#cbd5e1', '#1e293b', 1.2);
      ctx.fillStyle = '#dc2626';
      ctx.fillRect(sx - 1, sy - 10, 2, 3);
    }
  });

  out.tile_cursed_chest = createCanvas64((ctx) => {
    drawGlowOrb(ctx, 32, 32, 26, 'rgba(220, 38, 38, 0.4)', 'rgba(220, 38, 38, 0)');
    drawStoneBlock(ctx, 12, 20, 40, 28, '#1e1b2e', '#dc2626', '#090a10', 5);
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(18, 20, 4, 28);
    ctx.fillRect(42, 20, 4, 28);
    ctx.fillStyle = '#fca5a5';
    ctx.fillRect(29, 29, 6, 8);
  });

  // === BESPOKE VILLAGE SHOP COUNTER TILES ===
  const shopBase = (painter: (ctx: CanvasRenderingContext2D) => void) =>
    createCanvas64((ctx) => {
      // Wood floor background
      ctx.fillStyle = '#593b23';
      ctx.fillRect(0, 0, 64, 64);
      // Carved oak counter / sign plaque
      drawStoneBlock(ctx, 6, 6, 52, 52, '#241a14', '#d4a853', '#0b0e14', 8);
      ctx.strokeStyle = 'rgba(212, 168, 83, 0.45)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(10, 10, 44, 44);
      painter(ctx);
    });

  // Smithy: Anvil & Hammer
  out.tile_shop_smithy = shopBase((ctx) => {
    drawGlowOrb(ctx, 32, 34, 20, 'rgba(239, 68, 68, 0.35)', 'rgba(239, 68, 68, 0)');
    // Anvil
    drawPoly(ctx, [[16, 34], [48, 34], [42, 42], [22, 42]], '#64748b', '#0f172a', 1.5);
    ctx.fillStyle = '#475569';
    ctx.fillRect(25, 42, 14, 8);
    ctx.fillStyle = '#94a3b8';
    ctx.fillRect(18, 32, 26, 4);
    // Hammer above
    ctx.save();
    ctx.translate(34, 22);
    ctx.rotate(-0.45);
    ctx.fillStyle = '#92400e';
    ctx.fillRect(-10, -2, 20, 4);
    ctx.fillStyle = '#cbd5e1';
    ctx.fillRect(4, -7, 10, 14);
    ctx.restore();
  });

  // Alchemist: Glowing Emerald Alembic
  out.tile_shop_alchemist = shopBase((ctx) => {
    drawGlowOrb(ctx, 32, 36, 20, 'rgba(16, 185, 129, 0.4)', 'rgba(16, 185, 129, 0)');
    ctx.fillStyle = '#a7f3d0';
    ctx.beginPath();
    ctx.arc(32, 39, 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#10b981';
    ctx.beginPath();
    ctx.arc(32, 41, 10, 0, Math.PI);
    ctx.fill();
    ctx.fillStyle = '#cbd5e1';
    ctx.fillRect(28, 17, 8, 12);
    ctx.fillStyle = '#78350f';
    ctx.fillRect(27, 14, 10, 4);
  });

  // General Store: Stitched Pack & Lantern
  out.tile_shop_general = shopBase((ctx) => {
    ctx.fillStyle = '#92400e';
    ctx.beginPath();
    ctx.roundRect(18, 20, 28, 28, 6);
    ctx.fill();
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = '#b45309';
    ctx.beginPath();
    ctx.roundRect(18, 20, 28, 12, 5);
    ctx.fill();
    ctx.fillStyle = '#fde047';
    ctx.fillRect(29, 29, 6, 6);
  });

  // Sage: Runic Tome & Arcane Orb
  out.tile_shop_sage = shopBase((ctx) => {
    drawGlowOrb(ctx, 32, 30, 22, 'rgba(139, 92, 246, 0.4)', 'rgba(139, 92, 246, 0)');
    drawPoly(ctx, [[16, 40], [32, 46], [48, 40], [48, 28], [32, 34], [16, 28]], '#ede0c8', '#4c1d95', 1.5);
    drawGlowOrb(ctx, 32, 22, 9, '#e9d5ff', '#7c3aed');
  });

  // Temple of Tyr: Golden Sunburst
  out.tile_shop_temple = shopBase((ctx) => {
    drawGlowOrb(ctx, 32, 32, 22, 'rgba(250, 204, 21, 0.45)', 'rgba(250, 204, 21, 0)');
    ctx.strokeStyle = '#fde047';
    ctx.lineWidth = 3;
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(32 + Math.cos(a) * 10, 32 + Math.sin(a) * 10);
      ctx.lineTo(32 + Math.cos(a) * 18, 32 + Math.sin(a) * 18);
      ctx.stroke();
    }
    ctx.fillStyle = '#facc15';
    ctx.beginPath();
    ctx.arc(32, 32, 9, 0, Math.PI * 2);
    ctx.fill();
  });

  // Bank: Gold-Banded Dwarven Coffer
  out.tile_shop_bank = shopBase((ctx) => {
    ctx.fillStyle = '#475569';
    ctx.beginPath();
    ctx.roundRect(15, 22, 34, 24, 4);
    ctx.fill();
    ctx.strokeStyle = '#d4a853';
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.fillStyle = '#d4a853';
    ctx.fillRect(21, 22, 4, 24);
    ctx.fillRect(39, 22, 4, 24);
    ctx.fillStyle = '#fde047';
    ctx.fillRect(29, 31, 6, 7);
  });

  // Tavern: Frothing Viking Mead Horn
  out.tile_shop_tavern = shopBase((ctx) => {
    ctx.strokeStyle = '#d97706';
    ctx.lineWidth = 8;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(24, 22);
    ctx.quadraticCurveTo(22, 44, 44, 42);
    ctx.stroke();
    ctx.strokeStyle = '#fef3c7';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(24, 23);
    ctx.quadraticCurveTo(24, 38, 41, 41);
    ctx.stroke();
    // Froth
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(22, 20, 5, 0, Math.PI * 2);
    ctx.arc(28, 19, 4, 0, Math.PI * 2);
    ctx.fill();
  });

  // Loki's Bargain Altar
  out.tile_bargain_altar = createCanvas64((ctx) => {
    ctx.fillStyle = '#334155';
    ctx.fillRect(14, 36, 36, 18);
    ctx.fillStyle = '#475569';
    ctx.fillRect(12, 28, 40, 10);
    drawGlowOrb(ctx, 32, 20, 12, '#c084fc', '#581c87');
  });

  // Destructible Wooden Crate
  out.tile_crate = createCanvas64((ctx) => {
    ctx.fillStyle = '#78350f';
    ctx.fillRect(12, 14, 40, 40);
    ctx.strokeStyle = '#d97706';
    ctx.lineWidth = 3;
    ctx.strokeRect(14, 16, 36, 36);
    ctx.beginPath();
    ctx.moveTo(14, 16);
    ctx.lineTo(50, 52);
    ctx.stroke();
  });

  // Explosive Blasting Keg
  out.tile_explosive_keg = createCanvas64((ctx) => {
    ctx.fillStyle = '#991b1b';
    ctx.fillRect(16, 16, 32, 38);
    ctx.fillStyle = '#475569';
    ctx.fillRect(16, 22, 32, 4);
    ctx.fillRect(16, 42, 32, 4);
    drawGlowOrb(ctx, 32, 12, 7, '#fde047', '#ea580c');
  });

  void drawMetallicBlade;
  return out;
}
