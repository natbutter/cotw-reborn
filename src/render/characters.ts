import { createOutlined64, drawGlowOrb, drawMetallicBlade, drawPoly } from './artUtils';

export const CHARACTER_SPRITE_KEYS = [
  'hero_huskarl',
  'hero_mage',
  'hero_skald',
  'hero_valkyrie',
  'mob_rat',
  'mob_kobold',
  'mob_goblin',
  'mob_goblin_mage',
  'mob_spider',
  'mob_skeleton',
  'mob_draugr',
  'mob_wight',
  'mob_ghoul',
  'mob_wolf',
  'mob_troll',
  'mob_jotun',
  'mob_hound',
  'mob_fire_giant',
  'mob_drake',
  'mob_fallen',
  'mob_wyrm',
  'mob_loot_dwarf',
  'pet_raven',
  'pet_wolf',
  'boss_grishnak',
  'boss_halvdan',
  'boss_hrungnir',
  'boss_surtur',
  'boss_abyssal',
] as const;

function drawEyes(ctx: CanvasRenderingContext2D, lx: number, rx: number, y: number, col: string, r = 2) {
  ctx.fillStyle = col;
  ctx.beginPath();
  ctx.arc(lx, y, r, 0, Math.PI * 2);
  ctx.arc(rx, y, r, 0, Math.PI * 2);
  ctx.fill();
}

function drawLegsBoots(ctx: CanvasRenderingContext2D, legCol: string, bootCol: string, y = 44) {
  ctx.fillStyle = legCol;
  ctx.fillRect(23, y, 7, 10);
  ctx.fillRect(34, y, 7, 10);
  ctx.fillStyle = bootCol;
  ctx.beginPath();
  ctx.roundRect(21, y + 7, 10, 6, 2);
  ctx.roundRect(33, y + 7, 10, 6, 2);
  ctx.fill();
}

export function buildCharacterSprites(): Record<string, HTMLCanvasElement> {
  const out: Record<string, HTMLCanvasElement> = {};

  // === HEROES ===
  out.hero_huskarl = createOutlined64((ctx) => {
    // Crimson fur-lined cloak
    drawPoly(ctx, [[18, 25], [46, 25], [50, 52], [14, 52]], '#991b1b');
    drawPoly(ctx, [[20, 25], [44, 25], [46, 30], [18, 30]], '#cbd5e1'); // fur collar
    drawLegsBoots(ctx, '#334155', '#451a03');
    // Armored torso + gold belt
    ctx.fillStyle = '#475569';
    ctx.beginPath();
    ctx.roundRect(22, 26, 20, 20, 4);
    ctx.fill();
    ctx.fillStyle = '#d4a853';
    ctx.fillRect(22, 39, 20, 4);
    // Head + Gjermundbu helm + beard
    ctx.fillStyle = '#e6b88a';
    ctx.beginPath();
    ctx.arc(32, 19, 8, 0, Math.PI * 2);
    ctx.fill();
    drawPoly(ctx, [[26, 21], [38, 21], [35, 29], [29, 29]], '#b45309'); // ginger beard
    // Steel spectacle helm
    ctx.fillStyle = '#94a3b8';
    ctx.beginPath();
    ctx.arc(32, 16, 9, Math.PI, 0);
    ctx.fill();
    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(31, 9, 2, 12);
    drawEyes(ctx, 29, 35, 18, '#0f172a', 1.4);
    // Roundshield (right/left side)
    ctx.fillStyle = '#b45309';
    ctx.beginPath();
    ctx.arc(17, 37, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#d4a853';
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.fillStyle = '#cbd5e1';
    ctx.beginPath();
    ctx.arc(17, 37, 3, 0, Math.PI * 2);
    ctx.fill();
    // Bearded Axe
    ctx.fillStyle = '#78350f';
    ctx.fillRect(46, 20, 3, 24);
    drawPoly(ctx, [[47, 16], [56, 14], [55, 28], [47, 24]], '#cbd5e1');
  });

  out.hero_mage = createOutlined64((ctx) => {
    // Flowing indigo robes
    drawPoly(ctx, [[22, 24], [42, 24], [48, 55], [16, 55]], '#312e81');
    drawPoly(ctx, [[27, 25], [37, 25], [40, 55], [24, 55]], '#4338ca');
    // Rune gold sash
    ctx.fillStyle = '#d4a853';
    ctx.fillRect(24, 37, 16, 3);
    // Hooded head
    ctx.fillStyle = '#1e1b4b';
    ctx.beginPath();
    ctx.arc(32, 18, 9, 0, Math.PI * 2);
    ctx.fill();
    drawPoly(ctx, [[22, 21], [32, 6], [42, 21]], '#3730a3');
    // Glowing arcane eyes inside shadow hood
    drawEyes(ctx, 29, 35, 18, '#38bdf8', 1.8);
    // Ash staff with glowing cyan orb
    ctx.fillStyle = '#78350f';
    ctx.fillRect(47, 16, 3, 39);
    drawGlowOrb(ctx, 48.5, 13, 8, 'rgba(56, 189, 248, 0.7)', 'rgba(56, 189, 248, 0)');
    ctx.fillStyle = '#7dd3fc';
    ctx.beginPath();
    ctx.arc(48.5, 13, 4, 0, Math.PI * 2);
    ctx.fill();
  });

  out.hero_skald = createOutlined64((ctx) => {
    // Emerald cloak & leather jerkin
    drawPoly(ctx, [[20, 26], [44, 26], [48, 50], [16, 50]], '#14532d');
    drawLegsBoots(ctx, '#1e293b', '#451a03');
    ctx.fillStyle = '#78350f';
    ctx.beginPath();
    ctx.roundRect(23, 25, 18, 20, 4);
    ctx.fill();
    // Gold baldric
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(23, 26);
    ctx.lineTo(41, 43);
    ctx.stroke();
    // Face & windswept auburn hair
    ctx.fillStyle = '#f1c27d';
    ctx.beginPath();
    ctx.arc(32, 18, 7.5, 0, Math.PI * 2);
    ctx.fill();
    drawPoly(ctx, [[23, 18], [26, 9], [38, 10], [41, 18], [32, 13]], '#9a3412');
    drawEyes(ctx, 29, 35, 18, '#0f172a', 1.4);
    // Twin rune sword & horn
    drawMetallicBlade(ctx, 44, 38, 54, 16, 4, '#f8fafc', '#94a3b8');
    ctx.fillStyle = '#d4a853';
    ctx.fillRect(42, 36, 7, 3);
  });

  out.hero_valkyrie = createOutlined64((ctx) => {
    // Flowing white/gold cape
    drawPoly(ctx, [[19, 25], [45, 25], [49, 53], [15, 53]], '#cbd5e1');
    drawLegsBoots(ctx, '#64748b', '#94a3b8');
    // Gleaming gilded cuirass
    ctx.fillStyle = '#94a3b8';
    ctx.beginPath();
    ctx.roundRect(22, 25, 20, 20, 4);
    ctx.fill();
    ctx.fillStyle = '#eab308';
    ctx.fillRect(25, 28, 14, 5);
    ctx.fillRect(22, 39, 20, 3);
    // Head + Winged Valkyrie Helm
    ctx.fillStyle = '#f1c27d';
    ctx.beginPath();
    ctx.arc(32, 19, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#e2e8f0';
    ctx.beginPath();
    ctx.arc(32, 16, 8, Math.PI, 0);
    ctx.fill();
    // Wings
    drawPoly(ctx, [[23, 15], [12, 8], [16, 19]], '#f8fafc');
    drawPoly(ctx, [[41, 15], [52, 8], [48, 19]], '#f8fafc');
    drawEyes(ctx, 29.5, 34.5, 19, '#0369a1', 1.4);
    // Radiant spear
    ctx.fillStyle = '#92400e';
    ctx.fillRect(48, 18, 2.5, 38);
    drawPoly(ctx, [[49.2, 6], [53, 18], [45.5, 18]], '#fef08a');
  });

  // === MONSTERS ===
  out.mob_rat = createOutlined64((ctx) => {
    // Long pink tail
    ctx.strokeStyle = '#be9b9b';
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(18, 42);
    ctx.quadraticCurveTo(8, 38, 12, 26);
    ctx.stroke();
    // Hunched fur body
    ctx.fillStyle = '#78716c';
    ctx.beginPath();
    ctx.ellipse(31, 39, 15, 10, -0.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#a8a29e';
    ctx.beginPath();
    ctx.ellipse(44, 37, 9, 6, 0.2, 0, Math.PI * 2);
    ctx.fill();
    // Ears & red eyes
    ctx.fillStyle = '#d6b3b3';
    ctx.beginPath();
    ctx.arc(38, 30, 4, 0, Math.PI * 2);
    ctx.fill();
    drawEyes(ctx, 44, 48, 35, '#ef4444', 1.8);
  });

  out.mob_kobold = createOutlined64((ctx) => {
    drawLegsBoots(ctx, '#92400e', '#451a03', 45);
    ctx.fillStyle = '#78350f';
    ctx.beginPath();
    ctx.roundRect(24, 28, 16, 18, 4);
    ctx.fill();
    // Snouted reptilian head + horns
    ctx.fillStyle = '#b45309';
    ctx.beginPath();
    ctx.ellipse(32, 21, 9, 7, 0, 0, Math.PI * 2);
    ctx.fill();
    drawPoly(ctx, [[26, 16], [22, 9], [29, 14]], '#fde68a');
    drawPoly(ctx, [[38, 16], [42, 9], [35, 14]], '#fde68a');
    drawEyes(ctx, 29, 35, 20, '#fde047', 1.8);
    // Mining pickaxe
    ctx.fillStyle = '#78350f';
    ctx.fillRect(45, 22, 3, 25);
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(39, 20);
    ctx.quadraticCurveTo(47, 17, 53, 25);
    ctx.stroke();
  });

  out.mob_goblin = createOutlined64((ctx) => {
    drawLegsBoots(ctx, '#3f6212', '#292524', 44);
    ctx.fillStyle = '#57534e';
    ctx.beginPath();
    ctx.roundRect(23, 26, 18, 19, 4);
    ctx.fill();
    // Pointy-eared green head
    drawPoly(ctx, [[23, 18], [13, 14], [22, 22]], '#65a30d');
    drawPoly(ctx, [[41, 18], [51, 14], [42, 22]], '#65a30d');
    ctx.fillStyle = '#65a30d';
    ctx.beginPath();
    ctx.arc(32, 19, 8, 0, Math.PI * 2);
    ctx.fill();
    drawEyes(ctx, 29, 35, 18, '#facc15', 1.9);
    // Jagged cleaver
    drawMetallicBlade(ctx, 44, 38, 52, 20, 5, '#cbd5e1', '#64748b');
  });

  out.mob_goblin_mage = createOutlined64((ctx) => {
    drawPoly(ctx, [[22, 25], [42, 25], [46, 53], [18, 53]], '#5b21b6');
    drawPoly(ctx, [[22, 19], [13, 15], [22, 23]], '#84cc16');
    drawPoly(ctx, [[42, 19], [51, 15], [42, 23]], '#84cc16');
    ctx.fillStyle = '#84cc16';
    ctx.beginPath();
    ctx.arc(32, 19, 8, 0, Math.PI * 2);
    ctx.fill();
    drawPoly(ctx, [[23, 15], [32, 5], [41, 15]], '#7c3aed');
    drawEyes(ctx, 29, 35, 19, '#38bdf8', 1.8);
    // Spark staff
    ctx.fillStyle = '#4c1d95';
    ctx.fillRect(47, 18, 3, 35);
    drawGlowOrb(ctx, 48.5, 16, 7, '#fde047', 'rgba(250, 204, 21, 0)');
  });

  out.mob_spider = createOutlined64((ctx) => {
    // 8 jointed spider legs
    ctx.strokeStyle = '#27272a';
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    for (let i = 0; i < 4; i++) {
      const y = 24 + i * 7;
      ctx.beginPath();
      ctx.moveTo(26, y);
      ctx.lineTo(13, y - 6 + i * 2);
      ctx.lineTo(8, y + 6 + i * 2);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(38, y);
      ctx.lineTo(51, y - 6 + i * 2);
      ctx.lineTo(56, y + 6 + i * 2);
      ctx.stroke();
    }
    // Abdomen + Cephalothorax
    ctx.fillStyle = '#18181b';
    ctx.beginPath();
    ctx.ellipse(32, 24, 12, 11, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#3f3f46';
    ctx.beginPath();
    ctx.arc(32, 39, 8, 0, Math.PI * 2);
    ctx.fill();
    // Venom hourglass & cluster eyes
    drawPoly(ctx, [[29, 20], [35, 20], [32, 24], [35, 28], [29, 28], [32, 24]], '#84cc16');
    drawEyes(ctx, 29, 35, 42, '#a3e635', 2);
  });

  out.mob_skeleton = createOutlined64((ctx) => {
    // Ribcage & bones
    ctx.fillStyle = '#cbd5e1';
    ctx.fillRect(29, 26, 6, 18);
    for (let y = 28; y <= 37; y += 4) ctx.fillRect(24, y, 16, 2.5);
    ctx.fillRect(25, 44, 4, 12);
    ctx.fillRect(35, 44, 4, 12);
    // Skull
    ctx.fillStyle = '#f1f5f9';
    ctx.beginPath();
    ctx.arc(32, 17, 8.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(27, 21, 10, 5);
    drawEyes(ctx, 28.5, 35.5, 17, '#0f172a', 2.2);
    drawEyes(ctx, 28.5, 35.5, 17, '#38bdf8', 1);
    // Shield + rusted blade
    ctx.fillStyle = '#64748b';
    ctx.beginPath();
    ctx.arc(17, 36, 8, 0, Math.PI * 2);
    ctx.fill();
    drawMetallicBlade(ctx, 43, 38, 52, 17, 4, '#cbd5e1', '#475569');
  });

  out.mob_draugr = createOutlined64((ctx) => {
    drawLegsBoots(ctx, '#334155', '#1e293b', 44);
    ctx.fillStyle = '#1e293b';
    ctx.beginPath();
    ctx.roundRect(21, 25, 22, 20, 4);
    ctx.fill();
    ctx.fillStyle = '#64748b';
    ctx.fillRect(24, 28, 16, 3);
    // Pale-blue rotting head + iron horned helm
    ctx.fillStyle = '#64748b';
    ctx.beginPath();
    ctx.arc(32, 18, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#334155';
    ctx.beginPath();
    ctx.arc(32, 15, 9, Math.PI, 0);
    ctx.fill();
    drawPoly(ctx, [[23, 14], [17, 7], [25, 12]], '#94a3b8');
    drawPoly(ctx, [[41, 14], [47, 7], [39, 12]], '#94a3b8');
    drawEyes(ctx, 29, 35, 18, '#38bdf8', 2);
    drawMetallicBlade(ctx, 44, 40, 55, 14, 5, '#93c5fd', '#1d4ed8');
  });

  out.mob_wight = createOutlined64((ctx) => {
    drawGlowOrb(ctx, 32, 32, 24, 'rgba(6, 182, 212, 0.28)', 'rgba(6, 182, 212, 0)');
    drawPoly(ctx, [[20, 22], [44, 22], [50, 54], [38, 49], [32, 56], [25, 49], [14, 54]], '#0e7490');
    ctx.fillStyle = '#a5f3fc';
    ctx.beginPath();
    ctx.arc(32, 17, 8, 0, Math.PI * 2);
    ctx.fill();
    drawPoly(ctx, [[22, 20], [32, 6], [42, 20]], '#164e63');
    drawEyes(ctx, 29, 35, 17, '#e0f2fe', 2);
  });

  out.mob_ghoul = createOutlined64((ctx) => {
    // Hunched feral posture
    ctx.fillStyle = '#4d7c0f';
    ctx.beginPath();
    ctx.ellipse(32, 34, 12, 13, 0.15, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(23, 43, 6, 11);
    ctx.fillRect(35, 43, 6, 11);
    ctx.fillStyle = '#84cc16';
    ctx.beginPath();
    ctx.arc(34, 20, 8, 0, Math.PI * 2);
    ctx.fill();
    drawEyes(ctx, 31, 37, 19, '#ef4444', 1.8);
    // Long claws
    ctx.strokeStyle = '#bef264';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(42, 32);
    ctx.lineTo(52, 38);
    ctx.moveTo(42, 36);
    ctx.lineTo(51, 43);
    ctx.stroke();
  });

  out.mob_wolf = createOutlined64((ctx) => {
    // White frost wolf
    ctx.fillStyle = '#cbd5e1';
    ctx.beginPath();
    ctx.ellipse(30, 38, 15, 9, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(18, 42, 4, 11);
    ctx.fillRect(25, 43, 4, 10);
    ctx.fillRect(36, 43, 4, 10);
    ctx.fillRect(41, 42, 4, 11);
    // Bushy tail + snout
    drawPoly(ctx, [[16, 36], [7, 29], [14, 41]], '#94a3b8');
    ctx.fillStyle = '#e2e8f0';
    ctx.beginPath();
    ctx.arc(44, 29, 8, 0, Math.PI * 2);
    ctx.fill();
    drawPoly(ctx, [[48, 28], [57, 31], [48, 34]], '#f8fafc');
    drawPoly(ctx, [[39, 23], [41, 14], [45, 22]], '#94a3b8');
    drawEyes(ctx, 44, 48, 28, '#38bdf8', 1.7);
  });

  out.mob_troll = createOutlined64((ctx) => {
    // Broad glacier troll
    ctx.fillStyle = '#1e3a8a';
    ctx.fillRect(20, 44, 9, 13);
    ctx.fillRect(35, 44, 9, 13);
    ctx.fillStyle = '#3b82f6';
    ctx.beginPath();
    ctx.roundRect(15, 22, 34, 24, 9);
    ctx.fill();
    // Ice-crusted shoulders
    ctx.fillStyle = '#93c5fd';
    ctx.beginPath();
    ctx.arc(17, 26, 7, 0, Math.PI * 2);
    ctx.arc(47, 26, 7, 0, Math.PI * 2);
    ctx.fill();
    // Head + tusks
    ctx.fillStyle = '#60a5fa';
    ctx.beginPath();
    ctx.arc(32, 16, 8.5, 0, Math.PI * 2);
    ctx.fill();
    drawPoly(ctx, [[27, 22], [25, 17], [29, 21]], '#f8fafc');
    drawPoly(ctx, [[37, 22], [39, 17], [35, 21]], '#f8fafc');
    drawEyes(ctx, 29, 35, 15, '#fef08a', 1.9);
  });

  out.mob_jotun = createOutlined64((ctx) => {
    drawPoly(ctx, [[20, 22], [44, 22], [49, 54], [15, 54]], '#1d4ed8');
    ctx.fillStyle = '#7dd3fc';
    ctx.beginPath();
    ctx.arc(32, 15, 8.5, 0, Math.PI * 2);
    ctx.fill();
    // Frost crown
    drawPoly(ctx, [[24, 11], [27, 4], [32, 9], [37, 4], [40, 11]], '#e0f2fe');
    drawEyes(ctx, 29, 35, 15, '#ffffff', 1.8);
    drawGlowOrb(ctx, 15, 32, 7, '#e0f2fe', 'rgba(56, 189, 248, 0)');
  });

  out.mob_hound = createOutlined64((ctx) => {
    drawGlowOrb(ctx, 32, 35, 22, 'rgba(239, 68, 68, 0.3)', 'rgba(239, 68, 68, 0)');
    ctx.fillStyle = '#991b1b';
    ctx.beginPath();
    ctx.ellipse(30, 38, 15, 9, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(19, 43, 4, 11);
    ctx.fillRect(40, 43, 4, 11);
    // Flame mane
    drawPoly(ctx, [[34, 29], [42, 19], [48, 28], [40, 37]], '#f97316');
    ctx.fillStyle = '#dc2626';
    ctx.beginPath();
    ctx.arc(45, 29, 7, 0, Math.PI * 2);
    ctx.fill();
    drawEyes(ctx, 45, 49, 28, '#fde047', 1.8);
  });

  out.mob_fire_giant = createOutlined64((ctx) => {
    ctx.fillStyle = '#27272a';
    ctx.fillRect(20, 44, 9, 13);
    ctx.fillRect(35, 44, 9, 13);
    ctx.fillStyle = '#431407';
    ctx.beginPath();
    ctx.roundRect(16, 22, 32, 24, 6);
    ctx.fill();
    // Molten chest crack
    ctx.strokeStyle = '#f97316';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(26, 27);
    ctx.lineTo(32, 35);
    ctx.lineTo(38, 28);
    ctx.stroke();
    // Flaming beard & helm
    ctx.fillStyle = '#9a3412';
    ctx.beginPath();
    ctx.arc(32, 16, 8, 0, Math.PI * 2);
    ctx.fill();
    drawPoly(ctx, [[27, 19], [37, 19], [32, 29]], '#f97316');
    drawEyes(ctx, 29, 35, 15, '#fde047', 1.8);
    // Forge Hammer
    ctx.fillStyle = '#52525b';
    ctx.fillRect(49, 20, 3, 30);
    ctx.fillStyle = '#fb923c';
    ctx.fillRect(43, 12, 15, 9);
  });

  out.mob_drake = createOutlined64((ctx) => {
    // Wings
    drawPoly(ctx, [[30, 30], [10, 12], [14, 34]], '#b91c1c');
    drawPoly(ctx, [[34, 30], [54, 12], [50, 34]], '#b91c1c');
    // Serpentine torso & tail
    drawPoly(ctx, [[24, 30], [40, 30], [36, 52], [28, 52]], '#ea580c');
    ctx.fillStyle = '#facc15';
    ctx.fillRect(29, 32, 6, 18);
    // Horned drake head
    ctx.fillStyle = '#dc2626';
    ctx.beginPath();
    ctx.arc(32, 22, 8, 0, Math.PI * 2);
    ctx.fill();
    drawPoly(ctx, [[26, 17], [21, 9], [29, 14]], '#facc15');
    drawPoly(ctx, [[38, 17], [43, 9], [35, 14]], '#facc15');
    drawEyes(ctx, 29, 35, 22, '#fef08a', 1.8);
  });

  out.mob_fallen = createOutlined64((ctx) => {
    // Dark winged shieldmaiden
    drawPoly(ctx, [[22, 22], [10, 14], [14, 38]], '#581c87');
    drawPoly(ctx, [[42, 22], [54, 14], [50, 38]], '#581c87');
    ctx.fillStyle = '#3b0764';
    ctx.beginPath();
    ctx.roundRect(22, 24, 20, 25, 4);
    ctx.fill();
    ctx.fillStyle = '#c084fc';
    ctx.beginPath();
    ctx.arc(32, 17, 7.5, 0, Math.PI * 2);
    ctx.fill();
    drawEyes(ctx, 29, 35, 17, '#f0abfc', 1.8);
    drawMetallicBlade(ctx, 45, 40, 55, 14, 4, '#e9d5ff', '#9333ea');
  });

  out.mob_wyrm = createOutlined64((ctx) => {
    drawGlowOrb(ctx, 32, 32, 24, 'rgba(168, 85, 247, 0.28)', 'rgba(168, 85, 247, 0)');
    // Coiled wyrm body
    ctx.strokeStyle = '#4c1d95';
    ctx.lineWidth = 11;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(14, 48);
    ctx.bezierCurveTo(18, 28, 46, 54, 48, 34);
    ctx.bezierCurveTo(48, 22, 30, 18, 28, 20);
    ctx.stroke();
    ctx.fillStyle = '#7e22ce';
    ctx.beginPath();
    ctx.arc(27, 20, 9, 0, Math.PI * 2);
    ctx.fill();
    drawPoly(ctx, [[23, 13], [19, 5], [27, 11]], '#c084fc');
    drawEyes(ctx, 24, 30, 19, '#38bdf8', 2);
  });

  out.mob_loot_dwarf = createOutlined64((ctx) => {
    drawGlowOrb(ctx, 32, 32, 24, 'rgba(250, 204, 21, 0.35)', 'rgba(250, 204, 21, 0)');
    drawLegsBoots(ctx, '#b45309', '#78350f', 45);
    ctx.fillStyle = '#eab308';
    ctx.beginPath();
    ctx.roundRect(22, 26, 20, 19, 5);
    ctx.fill();
    ctx.fillStyle = '#f1c27d';
    ctx.beginPath();
    ctx.arc(32, 19, 7.5, 0, Math.PI * 2);
    ctx.fill();
    drawEyes(ctx, 29, 35, 18, '#fef08a', 1.8);
  });

  out.pet_raven = createOutlined64((ctx) => {
    drawPoly(ctx, [[32, 24], [10, 16], [16, 36]], '#1e1b4b');
    drawPoly(ctx, [[32, 24], [54, 16], [48, 36]], '#1e1b4b');
    ctx.fillStyle = '#312e81';
    ctx.beginPath();
    ctx.arc(32, 32, 9, 0, Math.PI * 2);
    ctx.fill();
    drawEyes(ctx, 29, 35, 29, '#38bdf8', 1.8);
  });

  out.pet_wolf = createOutlined64((ctx) => {
    drawGlowOrb(ctx, 32, 34, 20, 'rgba(56, 189, 248, 0.3)', 'rgba(56, 189, 248, 0)');
    ctx.fillStyle = '#7dd3fc';
    ctx.beginPath();
    ctx.ellipse(30, 38, 13, 8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(43, 30, 7, 0, Math.PI * 2);
    ctx.fill();
    drawEyes(ctx, 43, 47, 29, '#e0f2fe', 1.6);
  });

  // === MILESTONE BOSSES (Larger, crowned, dramatic) ===
  out.boss_grishnak = createOutlined64((ctx) => {
    drawGlowOrb(ctx, 32, 32, 28, 'rgba(217, 119, 6, 0.25)', 'rgba(217, 119, 6, 0)');
    ctx.fillStyle = '#292524';
    ctx.fillRect(19, 45, 10, 14);
    ctx.fillRect(35, 45, 10, 14);
    // Massive troll chest + spiked pauldrons
    ctx.fillStyle = '#3f6212';
    ctx.beginPath();
    ctx.roundRect(14, 20, 36, 28, 10);
    ctx.fill();
    ctx.fillStyle = '#78350f';
    ctx.fillRect(16, 36, 32, 6);
    drawPoly(ctx, [[12, 24], [22, 18], [20, 30]], '#94a3b8');
    drawPoly(ctx, [[52, 24], [42, 18], [44, 30]], '#94a3b8');
    // Warlord horned head + tusks
    ctx.fillStyle = '#65a30d';
    ctx.beginPath();
    ctx.arc(32, 16, 9, 0, Math.PI * 2);
    ctx.fill();
    drawPoly(ctx, [[25, 10], [20, 2], [29, 8]], '#d97706');
    drawPoly(ctx, [[39, 10], [44, 2], [35, 8]], '#d97706');
    drawEyes(ctx, 29, 35, 15, '#ef4444', 2.2);
    // Giant Iron Cleaver
    drawMetallicBlade(ctx, 48, 44, 58, 12, 7, '#e2e8f0', '#64748b');
  });

  out.boss_halvdan = createOutlined64((ctx) => {
    drawGlowOrb(ctx, 32, 32, 28, 'rgba(56, 189, 248, 0.3)', 'rgba(56, 189, 248, 0)');
    drawPoly(ctx, [[16, 22], [48, 22], [53, 56], [11, 56]], '#0f172a');
    ctx.fillStyle = '#334155';
    ctx.beginPath();
    ctx.roundRect(20, 22, 24, 25, 5);
    ctx.fill();
    ctx.fillStyle = '#475569';
    ctx.beginPath();
    ctx.arc(32, 16, 8.5, 0, Math.PI * 2);
    ctx.fill();
    // Gold Jarl Crown
    drawPoly(ctx, [[22, 12], [24, 3], [29, 9], [32, 2], [35, 9], [40, 3], [42, 12]], '#fbbf24');
    drawEyes(ctx, 29, 35, 16, '#38bdf8', 2.2);
    drawMetallicBlade(ctx, 48, 44, 58, 10, 6, '#bae6fd', '#0284c7');
  });

  out.boss_hrungnir = createOutlined64((ctx) => {
    drawGlowOrb(ctx, 32, 32, 28, 'rgba(125, 211, 252, 0.3)', 'rgba(125, 211, 252, 0)');
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(19, 45, 10, 14);
    ctx.fillRect(35, 45, 10, 14);
    ctx.fillStyle = '#64748b';
    ctx.beginPath();
    ctx.roundRect(14, 20, 36, 28, 8);
    ctx.fill();
    // Glowing Stone Heart on chest
    drawPoly(ctx, [[32, 26], [38, 33], [32, 41], [26, 33]], '#38bdf8', '#e0f2fe', 1.5);
    ctx.fillStyle = '#94a3b8';
    ctx.beginPath();
    ctx.arc(32, 14, 9, 0, Math.PI * 2);
    ctx.fill();
    drawPoly(ctx, [[23, 10], [20, 2], [28, 8]], '#7dd3fc');
    drawPoly(ctx, [[41, 10], [44, 2], [36, 8]], '#7dd3fc');
    drawEyes(ctx, 29, 35, 14, '#e0f2fe', 2.2);
    // Stone Club
    ctx.fillStyle = '#475569';
    drawPoly(ctx, [[48, 44], [54, 12], [60, 15], [52, 46]], '#cbd5e1');
  });

  out.boss_surtur = createOutlined64((ctx) => {
    drawGlowOrb(ctx, 32, 30, 30, 'rgba(249, 115, 22, 0.45)', 'rgba(249, 115, 22, 0)');
    ctx.fillStyle = '#18181b';
    ctx.fillRect(19, 45, 10, 14);
    ctx.fillRect(35, 45, 10, 14);
    ctx.fillStyle = '#450a0a';
    ctx.beginPath();
    ctx.roundRect(15, 20, 34, 27, 6);
    ctx.fill();
    // Flame crown & horns
    drawPoly(ctx, [[22, 16], [14, 3], [27, 11]], '#f97316');
    drawPoly(ctx, [[42, 16], [50, 3], [37, 11]], '#f97316');
    ctx.fillStyle = '#991b1b';
    ctx.beginPath();
    ctx.arc(32, 16, 9, 0, Math.PI * 2);
    ctx.fill();
    drawEyes(ctx, 29, 35, 15, '#fef08a', 2.2);
    // Blazing Twilight Sword
    drawMetallicBlade(ctx, 48, 46, 58, 8, 7, '#fef08a', '#ea580c');
  });

  out.boss_abyssal = createOutlined64((ctx) => {
    drawGlowOrb(ctx, 32, 32, 30, 'rgba(192, 132, 252, 0.42)', 'rgba(192, 132, 252, 0)');
    // Eldritch winged serpent lord
    drawPoly(ctx, [[24, 26], [6, 8], [14, 38]], '#3b0764');
    drawPoly(ctx, [[40, 26], [58, 8], [50, 38]], '#3b0764');
    ctx.fillStyle = '#1e1b4b';
    ctx.beginPath();
    ctx.roundRect(21, 22, 22, 30, 8);
    ctx.fill();
    // Astral crest & crown
    ctx.fillStyle = '#581c87';
    ctx.beginPath();
    ctx.arc(32, 16, 9.5, 0, Math.PI * 2);
    ctx.fill();
    drawPoly(ctx, [[23, 11], [19, 2], [28, 7], [32, 1], [36, 7], [45, 2], [41, 11]], '#e879f9');
    drawEyes(ctx, 28, 36, 16, '#f43f5e', 2.3);
  });

  return out;
}
