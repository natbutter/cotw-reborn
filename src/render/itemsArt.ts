import { createOutlined64, drawGlowOrb, drawMetallicBlade, drawPoly } from './artUtils';

export const ITEM_SPRITE_KEYS = [
  'item_dagger',
  'item_sword',
  'item_sword_gold',
  'item_sword_frost',
  'item_sword_fire',
  'item_axe',
  'item_spear',
  'item_gungnir',
  'item_hammer',
  'item_hammer_lightning',
  'item_staff',
  'item_shield_wood',
  'item_shield_iron',
  'item_shield_frost',
  'item_armor_leather',
  'item_armor_mail',
  'item_armor_scale',
  'item_armor_plate',
  'item_helm_leather',
  'item_helm_iron',
  'item_circlet',
  'item_bracers',
  'item_gloves',
  'item_boots',
  'item_boots_gold',
  'item_cloak',
  'item_cloak_dark',
  'item_ring_gold',
  'item_ring_ruby',
  'item_ring_iron',
  'item_amulet_emerald',
  'item_amulet_dark',
  'item_belt',
  'item_belt_gold',
  'item_pack',
  'item_pack_dwarf',
  'item_bag_holding',
  'item_pouch',
  'item_chest',
  'item_potion_red',
  'item_potion_blue',
  'item_potion_amber',
  'item_potion_purple',
  'item_potion_green',
  'item_scroll',
  'item_scroll_gold',
  'item_wand_frost',
  'item_wand_fire',
  'item_wand_lightning',
  'item_food',
  'item_mead',
  'item_tome',
  'item_gem',
  'item_gold',
] as const;

export function buildItemSprites(): Record<string, HTMLCanvasElement> {
  const out: Record<string, HTMLCanvasElement> = {};

  // Helper: Sword silhouette
  const makeSword = (light: string, dark: string, hiltCol: string, glow?: string) =>
    createOutlined64((ctx) => {
      if (glow) drawGlowOrb(ctx, 36, 28, 22, glow, 'rgba(0,0,0,0)');
      // Pommel + grip
      ctx.strokeStyle = '#78350f';
      ctx.lineWidth = 4.5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(12, 52);
      ctx.lineTo(22, 42);
      ctx.stroke();
      ctx.fillStyle = hiltCol;
      ctx.beginPath();
      ctx.arc(11, 53, 4, 0, Math.PI * 2);
      ctx.fill();
      // Crossguard
      ctx.strokeStyle = hiltCol;
      ctx.lineWidth = 4.5;
      ctx.beginPath();
      ctx.moveTo(16, 36);
      ctx.lineTo(28, 48);
      ctx.stroke();
      // Blade
      drawMetallicBlade(ctx, 22, 42, 50, 14, 6.5, light, dark);
    });

  out.item_dagger = createOutlined64((ctx) => {
    ctx.strokeStyle = '#78350f';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(16, 48);
    ctx.lineTo(24, 40);
    ctx.stroke();
    ctx.strokeStyle = '#d4a853';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(20, 36);
    ctx.lineTo(28, 44);
    ctx.stroke();
    drawMetallicBlade(ctx, 24, 40, 46, 18, 5, '#f1f5f9', '#64748b');
  });

  out.item_sword = makeSword('#f1f5f9', '#64748b', '#d4a853');
  out.item_sword_gold = makeSword('#fef9c3', '#ca8a04', '#f59e0b', 'rgba(250, 204, 21, 0.25)');
  out.item_sword_frost = makeSword('#e0f2fe', '#0284c7', '#94a3b8', 'rgba(56, 189, 248, 0.45)');
  out.item_sword_fire = makeSword('#fef08a', '#dc2626', '#78350f', 'rgba(249, 115, 22, 0.45)');

  out.item_axe = createOutlined64((ctx) => {
    // Ashwood haft
    ctx.strokeStyle = '#78350f';
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(14, 52);
    ctx.lineTo(44, 18);
    ctx.stroke();
    // Bearded axe head
    drawPoly(
      ctx,
      [[34, 18], [52, 12], [54, 34], [38, 36], [42, 26]],
      '#94a3b8',
    );
    drawPoly(
      ctx,
      [[48, 13], [53, 12], [55, 34], [49, 34]],
      '#e2e8f0',
    );
  });

  out.item_spear = createOutlined64((ctx) => {
    ctx.strokeStyle = '#854d0e';
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(10, 54);
    ctx.lineTo(42, 22);
    ctx.stroke();
    drawMetallicBlade(ctx, 39, 25, 53, 11, 5.5, '#f8fafc', '#64748b');
    ctx.fillStyle = '#d4a853';
    ctx.fillRect(38, 22, 5, 5);
  });

  out.item_gungnir = createOutlined64((ctx) => {
    drawGlowOrb(ctx, 44, 20, 18, 'rgba(56, 189, 248, 0.45)', 'rgba(0,0,0,0)');
    ctx.strokeStyle = '#d4a853';
    ctx.lineWidth = 4.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(10, 54);
    ctx.lineTo(42, 22);
    ctx.stroke();
    drawMetallicBlade(ctx, 38, 26, 54, 10, 6.5, '#e0f2fe', '#0284c7');
  });

  const makeHammer = (headLight: string, headDark: string, haftCol: string, glow?: string) =>
    createOutlined64((ctx) => {
      if (glow) drawGlowOrb(ctx, 42, 22, 20, glow, 'rgba(0,0,0,0)');
      ctx.strokeStyle = haftCol;
      ctx.lineWidth = 5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(13, 52);
      ctx.lineTo(41, 24);
      ctx.stroke();
      ctx.save();
      ctx.translate(42, 22);
      ctx.rotate(-0.78);
      ctx.fillStyle = headDark;
      ctx.beginPath();
      ctx.roundRect(-15, -10, 30, 20, 3);
      ctx.fill();
      ctx.fillStyle = headLight;
      ctx.fillRect(-13, -8, 26, 7);
      ctx.restore();
    });

  out.item_hammer = makeHammer('#cbd5e1', '#475569', '#78350f');
  out.item_hammer_lightning = makeHammer(
    '#bae6fd',
    '#1d4ed8',
    '#d4a853',
    'rgba(56, 189, 248, 0.55)',
  );

  out.item_staff = createOutlined64((ctx) => {
    ctx.strokeStyle = '#78350f';
    ctx.lineWidth = 4.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(14, 54);
    ctx.lineTo(44, 20);
    ctx.stroke();
    drawGlowOrb(ctx, 47, 17, 13, 'rgba(56, 189, 248, 0.65)', 'rgba(56, 189, 248, 0)');
    ctx.fillStyle = '#7dd3fc';
    ctx.beginPath();
    ctx.arc(47, 17, 6.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(45, 15, 2, 0, Math.PI * 2);
    ctx.fill();
  });

  // === SHIELDS ===
  out.item_shield_wood = createOutlined64((ctx) => {
    // Classic Norse Roundshield
    ctx.fillStyle = '#92400e';
    ctx.beginPath();
    ctx.arc(32, 32, 22, 0, Math.PI * 2);
    ctx.fill();
    // Painted quarters
    ctx.fillStyle = '#b91c1c';
    ctx.beginPath();
    ctx.moveTo(32, 32);
    ctx.arc(32, 32, 20, -Math.PI / 2, 0);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(32, 32);
    ctx.arc(32, 32, 20, Math.PI / 2, Math.PI);
    ctx.closePath();
    ctx.fill();
    // Iron rim + boss
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.arc(32, 32, 21, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#94a3b8';
    ctx.beginPath();
    ctx.arc(32, 32, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.arc(30, 30, 2.5, 0, Math.PI * 2);
    ctx.fill();
  });

  const makeKiteShield = (fill: string, trim: string, inner: string, glow?: string) =>
    createOutlined64((ctx) => {
      if (glow) drawGlowOrb(ctx, 32, 32, 26, glow, 'rgba(0,0,0,0)');
      drawPoly(
        ctx,
        [[14, 14], [50, 14], [48, 36], [32, 54], [16, 36]],
        fill,
        trim,
        3,
      );
      drawPoly(
        ctx,
        [[20, 19], [44, 19], [42, 34], [32, 47], [22, 34]],
        inner,
      );
      ctx.fillStyle = trim;
      ctx.fillRect(30, 19, 4, 28);
      ctx.fillRect(21, 29, 22, 4);
    });

  out.item_shield_iron = makeKiteShield('#475569', '#e2e8f0', '#334155');
  out.item_shield_frost = makeKiteShield('#0284c7', '#e0f2fe', '#0369a1', 'rgba(56, 189, 248, 0.45)');

  // === ARMOR ===
  const makeArmor = (base: string, trim: string, shade: string, style: 'leather' | 'mail' | 'scale' | 'plate') =>
    createOutlined64((ctx) => {
      drawPoly(
        ctx,
        [[14, 16], [25, 13], [32, 18], [39, 13], [50, 16], [53, 28], [44, 30], [44, 52], [20, 52], [20, 30], [11, 28]],
        base,
      );
      ctx.fillStyle = shade;
      ctx.fillRect(32, 18, 12, 34);
      if (style === 'mail') {
        ctx.fillStyle = 'rgba(255,255,255,0.22)';
        for (let y = 22; y < 48; y += 6) {
          for (let x = 22; x < 42; x += 6) ctx.fillRect(x, y, 3, 2);
        }
      } else if (style === 'scale') {
        ctx.strokeStyle = trim;
        ctx.lineWidth = 1.5;
        for (let y = 23; y < 48; y += 6) {
          for (let x = 23; x < 42; x += 6) {
            ctx.beginPath();
            ctx.arc(x, y, 3, 0, Math.PI);
            ctx.stroke();
          }
        }
      } else if (style === 'plate') {
        ctx.fillStyle = trim;
        ctx.fillRect(21, 23, 22, 4);
        ctx.fillRect(30, 23, 4, 20);
      }
      // Belt
      ctx.fillStyle = trim;
      ctx.fillRect(20, 38, 24, 4);
    });

  out.item_armor_leather = makeArmor('#92400e', '#d97706', '#78350f', 'leather');
  out.item_armor_mail = makeArmor('#94a3b8', '#e2e8f0', '#64748b', 'mail');
  out.item_armor_scale = makeArmor('#b45309', '#fbbf24', '#78350f', 'scale');
  out.item_armor_plate = makeArmor('#cbd5e1', '#facc15', '#94a3b8', 'plate');

  // === HELMS, BRACERS, GLOVES, BOOTS, CLOAKS ===
  out.item_helm_leather = createOutlined64((ctx) => {
    ctx.fillStyle = '#92400e';
    ctx.beginPath();
    ctx.arc(32, 32, 17, Math.PI, 0);
    ctx.lineTo(49, 44);
    ctx.lineTo(40, 44);
    ctx.lineTo(39, 34);
    ctx.lineTo(25, 34);
    ctx.lineTo(24, 44);
    ctx.lineTo(15, 44);
    ctx.closePath();
    ctx.fill();
    // Fur trim
    ctx.fillStyle = '#e2e8f0';
    ctx.beginPath();
    ctx.roundRect(14, 28, 36, 7, 3);
    ctx.fill();
  });

  out.item_helm_iron = createOutlined64((ctx) => {
    ctx.fillStyle = '#94a3b8';
    ctx.beginPath();
    ctx.arc(32, 30, 17, Math.PI, 0);
    ctx.lineTo(49, 46);
    ctx.lineTo(38, 46);
    ctx.lineTo(38, 36);
    ctx.lineTo(26, 36);
    ctx.lineTo(26, 46);
    ctx.lineTo(15, 46);
    ctx.closePath();
    ctx.fill();
    // Gold brow band & spectacle guard
    ctx.fillStyle = '#d4a853';
    ctx.fillRect(15, 28, 34, 4);
    ctx.fillRect(30, 14, 4, 24);
  });

  out.item_circlet = createOutlined64((ctx) => {
    drawGlowOrb(ctx, 32, 25, 16, 'rgba(56, 189, 248, 0.35)', 'rgba(56, 189, 248, 0)');
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.ellipse(32, 34, 18, 9, 0, 0, Math.PI * 2);
    ctx.stroke();
    drawPoly(ctx, [[32, 18], [38, 25], [32, 32], [26, 25]], '#38bdf8', '#e0f2fe', 1.5);
  });

  // Bracers: Paired forearm vambraces
  out.item_bracers = createOutlined64((ctx) => {
    for (const [bx, rot] of [[21, -0.2], [43, 0.2]] as const) {
      ctx.save();
      ctx.translate(bx, 34);
      ctx.rotate(rot);
      ctx.fillStyle = '#64748b';
      ctx.beginPath();
      ctx.roundRect(-8, -16, 16, 32, 4);
      ctx.fill();
      ctx.fillStyle = '#cbd5e1';
      ctx.fillRect(-5, -14, 4, 28);
      ctx.fillStyle = '#78350f';
      ctx.fillRect(-8, -6, 16, 3);
      ctx.fillRect(-8, 6, 16, 3);
      ctx.restore();
    }
  });

  // Gloves: Articulated gauntlets
  out.item_gloves = createOutlined64((ctx) => {
    for (const [gx, flip] of [[21, 1], [43, -1]] as const) {
      ctx.save();
      ctx.translate(gx, 34);
      ctx.scale(flip, 1);
      ctx.fillStyle = '#78350f';
      ctx.beginPath();
      ctx.roundRect(-8, -6, 16, 22, 4);
      ctx.fill();
      // Fingers + thumb
      ctx.fillStyle = '#92400e';
      for (let f = -6; f <= 4; f += 3.5) {
        ctx.fillRect(f, -15, 3, 10);
      }
      ctx.fillRect(7, -4, 4, 9);
      ctx.fillStyle = '#facc15';
      ctx.fillRect(-8, 5, 16, 3);
      ctx.restore();
    }
  });

  // Boots: Distinct L-shaped tall leather/runic boots!
  const makeBoots = (bodyCol: string, trimCol: string, soleCol: string) =>
    createOutlined64((ctx) => {
      for (const bx of [16, 35]) {
        ctx.fillStyle = bodyCol;
        ctx.beginPath();
        ctx.roundRect(bx, 16, 12, 26, 3);
        ctx.roundRect(bx, 36, 18, 10, 4);
        ctx.fill();
        ctx.fillStyle = trimCol;
        ctx.fillRect(bx, 16, 12, 5);
        ctx.fillStyle = soleCol;
        ctx.fillRect(bx - 1, 45, 19, 3);
      }
    });

  out.item_boots = makeBoots('#78350f', '#cbd5e1', '#292524');
  out.item_boots_gold = makeBoots('#b45309', '#fde047', '#451a03');

  // Cloaks: Flowing draped mantle with clasp
  const makeCloak = (main: string, shade: string, clasp: string) =>
    createOutlined64((ctx) => {
      drawPoly(ctx, [[22, 14], [42, 14], [52, 52], [36, 48], [32, 53], [28, 48], [12, 52]], main);
      drawPoly(ctx, [[32, 16], [42, 14], [52, 52], [36, 48]], shade);
      ctx.fillStyle = clasp;
      ctx.beginPath();
      ctx.arc(32, 18, 4, 0, Math.PI * 2);
      ctx.fill();
    });

  out.item_cloak = makeCloak('#64748b', '#475569', '#d4a853');
  out.item_cloak_dark = makeCloak('#312e81', '#1e1b4b', '#818cf8');

  // === RINGS & AMULETS ===
  const makeRing = (band: string, gem?: string) =>
    createOutlined64((ctx) => {
      ctx.strokeStyle = band;
      ctx.lineWidth = 6.5;
      ctx.beginPath();
      ctx.arc(32, 34, 14, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,0.45)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(32, 34, 14, -2.5, -0.8);
      ctx.stroke();
      if (gem) {
        drawPoly(ctx, [[32, 13], [38, 20], [32, 26], [26, 20]], gem, band, 1.5);
      }
    });

  out.item_ring_gold = makeRing('#f59e0b', '#fef08a');
  out.item_ring_ruby = makeRing('#eab308', '#ef4444');
  out.item_ring_iron = makeRing('#64748b');

  const makeAmulet = (chain: string, gem: string, glow: string) =>
    createOutlined64((ctx) => {
      drawGlowOrb(ctx, 32, 41, 14, glow, 'rgba(0,0,0,0)');
      ctx.strokeStyle = chain;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(22, 14);
      ctx.quadraticCurveTo(32, 34, 42, 14);
      ctx.stroke();
      drawPoly(ctx, [[32, 28], [43, 40], [32, 52], [21, 40]], chain);
      drawPoly(ctx, [[32, 32], [39, 40], [32, 48], [25, 40]], gem);
    });

  out.item_amulet_emerald = makeAmulet('#facc15', '#10b981', 'rgba(16, 185, 129, 0.35)');
  out.item_amulet_dark = makeAmulet('#94a3b8', '#dc2626', 'rgba(220, 38, 38, 0.35)');

  // === BELTS & CONTAINERS ===
  const makeBelt = (leather: string, buckle: string) =>
    createOutlined64((ctx) => {
      ctx.strokeStyle = leather;
      ctx.lineWidth = 9;
      ctx.beginPath();
      ctx.ellipse(32, 33, 20, 12, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = buckle;
      ctx.fillRect(26, 39, 12, 10);
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(29, 42, 6, 4);
    });

  out.item_belt = makeBelt('#78350f', '#d4a853');
  out.item_belt_gold = makeBelt('#92400e', '#fde047');

  const makePack = (body: string, flap: string, trim: string, glow?: string) =>
    createOutlined64((ctx) => {
      if (glow) drawGlowOrb(ctx, 32, 32, 24, glow, 'rgba(0,0,0,0)');
      ctx.fillStyle = body;
      ctx.beginPath();
      ctx.roundRect(16, 16, 32, 34, 7);
      ctx.fill();
      ctx.fillStyle = flap;
      ctx.beginPath();
      ctx.roundRect(16, 16, 32, 16, 6);
      ctx.fill();
      ctx.fillStyle = trim;
      ctx.fillRect(22, 22, 4, 22);
      ctx.fillRect(38, 22, 4, 22);
      ctx.fillRect(29, 29, 6, 5);
    });

  out.item_pack = makePack('#854d0e', '#a16207', '#fbbf24');
  out.item_pack_dwarf = makePack('#475569', '#64748b', '#d4a853');
  out.item_bag_holding = makePack('#312e81', '#4338ca', '#38bdf8', 'rgba(56, 189, 248, 0.45)');

  out.item_pouch = createOutlined64((ctx) => {
    ctx.fillStyle = '#15803d';
    ctx.beginPath();
    ctx.arc(32, 38, 15, 0, Math.PI * 2);
    ctx.fill();
    drawPoly(ctx, [[23, 25], [41, 25], [36, 17], [28, 17]], '#166534');
    ctx.fillStyle = '#facc15';
    ctx.fillRect(24, 24, 16, 3);
  });

  out.item_chest = createOutlined64((ctx) => {
    ctx.fillStyle = '#64748b';
    ctx.beginPath();
    ctx.roundRect(12, 20, 40, 28, 5);
    ctx.fill();
    ctx.fillStyle = '#475569';
    ctx.fillRect(12, 32, 40, 3);
    ctx.fillStyle = '#fbbf24';
    ctx.fillRect(18, 20, 4, 28);
    ctx.fillRect(42, 20, 4, 28);
    ctx.fillRect(29, 29, 6, 8);
  });

  // === POTIONS ===
  const makePotion = (liquid: string, highlight: string, glow: string) =>
    createOutlined64((ctx) => {
      drawGlowOrb(ctx, 32, 37, 20, glow, 'rgba(0,0,0,0)');
      // Cork & neck
      ctx.fillStyle = '#92400e';
      ctx.fillRect(27, 11, 10, 7);
      ctx.fillStyle = '#cbd5e1';
      ctx.fillRect(26, 18, 12, 9);
      // Glass bulb
      ctx.fillStyle = 'rgba(226, 232, 240, 0.4)';
      ctx.beginPath();
      ctx.arc(32, 38, 15, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = liquid;
      ctx.beginPath();
      ctx.arc(32, 39, 12.5, 0, Math.PI * 2);
      ctx.fill();
      // Specular glass highlight
      ctx.fillStyle = highlight;
      ctx.beginPath();
      ctx.ellipse(27, 33, 3.5, 5.5, -0.4, 0, Math.PI * 2);
      ctx.fill();
    });

  out.item_potion_red = makePotion('#ef4444', '#fecaca', 'rgba(239, 68, 68, 0.3)');
  out.item_potion_blue = makePotion('#3b82f6', '#bfdbfe', 'rgba(59, 130, 246, 0.3)');
  out.item_potion_amber = makePotion('#f59e0b', '#fef08a', 'rgba(245, 158, 11, 0.3)');
  out.item_potion_purple = makePotion('#a855f7', '#e9d5ff', 'rgba(168, 85, 247, 0.3)');
  out.item_potion_green = makePotion('#22c55e', '#bbf7d0', 'rgba(34, 197, 94, 0.3)');

  // === SCROLLS & TOMES ===
  const makeScroll = (paper: string, roll: string, ink: string) =>
    createOutlined64((ctx) => {
      ctx.fillStyle = paper;
      ctx.fillRect(17, 16, 30, 32);
      ctx.fillStyle = roll;
      ctx.beginPath();
      ctx.roundRect(13, 12, 38, 7, 3);
      ctx.roundRect(13, 45, 38, 7, 3);
      ctx.fill();
      ctx.strokeStyle = ink;
      ctx.lineWidth = 2;
      for (const y of [25, 32, 39]) {
        ctx.beginPath();
        ctx.moveTo(22, y);
        ctx.lineTo(42, y);
        ctx.stroke();
      }
    });

  out.item_scroll = makeScroll('#f5ebd6', '#a16207', '#64748b');
  out.item_scroll_gold = makeScroll('#fef3c7', '#eab308', '#dc2626');

  // Wands: Slender rune-etched rod + glowing crystal tip
  const makeWand = (wood: string, tip: string, glow: string) =>
    createOutlined64((ctx) => {
      drawGlowOrb(ctx, 47, 17, 14, glow, 'rgba(0,0,0,0)');
      ctx.strokeStyle = wood;
      ctx.lineWidth = 4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(15, 49);
      ctx.lineTo(45, 19);
      ctx.stroke();
      drawPoly(ctx, [[43, 15], [51, 13], [49, 21]], tip);
    });

  out.item_wand_frost = makeWand('#475569', '#7dd3fc', 'rgba(56, 189, 248, 0.5)');
  out.item_wand_fire = makeWand('#78350f', '#fb923c', 'rgba(249, 115, 22, 0.5)');
  out.item_wand_lightning = makeWand('#312e81', '#fde047', 'rgba(250, 204, 21, 0.5)');

  // Food: Roasted venison haunch on the bone
  out.item_food = createOutlined64((ctx) => {
    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(14, 40, 12, 5);
    ctx.beginPath();
    ctx.arc(14, 39, 3, 0, Math.PI * 2);
    ctx.arc(14, 45, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#9a3412';
    ctx.beginPath();
    ctx.ellipse(35, 32, 16, 11, -0.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#c2410c';
    ctx.beginPath();
    ctx.ellipse(33, 30, 10, 6, -0.5, 0, Math.PI * 2);
    ctx.fill();
  });

  // Mead Horn: Curved viking drinking horn with brass rim & froth
  out.item_mead = createOutlined64((ctx) => {
    ctx.strokeStyle = '#d97706';
    ctx.lineWidth = 10;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(22, 19);
    ctx.quadraticCurveTo(20, 47, 48, 44);
    ctx.stroke();
    ctx.fillStyle = '#facc15';
    ctx.fillRect(16, 17, 13, 4);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(22, 15, 5, 0, Math.PI * 2);
    ctx.fill();
  });

  // Tome: Runic leatherbound spellbook
  out.item_tome = createOutlined64((ctx) => {
    drawGlowOrb(ctx, 32, 32, 22, 'rgba(56, 189, 248, 0.3)', 'rgba(0,0,0,0)');
    ctx.fillStyle = '#1e1b4b';
    ctx.beginPath();
    ctx.roundRect(15, 13, 34, 38, 4);
    ctx.fill();
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(15, 13, 6, 38);
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 2;
    ctx.strokeRect(25, 20, 18, 24);
    // Rune star
    ctx.beginPath();
    ctx.moveTo(34, 24);
    ctx.lineTo(34, 40);
    ctx.moveTo(28, 32);
    ctx.lineTo(40, 32);
    ctx.stroke();
  });

  // Amber Gem
  out.item_gem = createOutlined64((ctx) => {
    drawGlowOrb(ctx, 32, 32, 20, 'rgba(245, 158, 11, 0.35)', 'rgba(0,0,0,0)');
    drawPoly(ctx, [[32, 13], [48, 28], [41, 49], [23, 49], [16, 28]], '#d97706');
    drawPoly(ctx, [[32, 16], [42, 28], [32, 44], [22, 28]], '#fbbf24');
    drawPoly(ctx, [[32, 18], [37, 26], [32, 32], [27, 26]], '#fef3c7');
  });

  // Gold Coins stack
  out.item_gold = createOutlined64((ctx) => {
    drawGlowOrb(ctx, 32, 34, 22, 'rgba(250, 204, 21, 0.35)', 'rgba(0,0,0,0)');
    const coins = [
      [24, 42],
      [38, 42],
      [31, 36],
      [26, 28],
      [36, 28],
    ];
    for (const [cx, cy] of coins) {
      ctx.fillStyle = '#ca8a04';
      ctx.beginPath();
      ctx.ellipse(cx, cy + 2, 10, 6, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#facc15';
      ctx.beginPath();
      ctx.ellipse(cx, cy, 10, 6, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fef9c3';
      ctx.beginPath();
      ctx.ellipse(cx - 2, cy - 1, 4, 2, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  });

  return out;
}
