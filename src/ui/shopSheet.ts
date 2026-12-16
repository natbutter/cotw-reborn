import { getBiomeForDepth } from '../game/data/biomes';
import { ITEM_TEMPLATES } from '../game/data/items';
import { RUNE_DEFS, RUNEWORDS, VILLAGE_UPGRADES } from '../game/data/saga';
import type { GameEngine } from '../game/engine';
import {
  compareItemToEquipped,
  countCursedCarried,
  countUnidentifiedCarried,
  EQUIP_SLOT_LABELS,
} from '../game/inventory';
import type { EquipSlot, RunewordId, ShopId, VillageUpgradeId } from '../game/types';
import { getSpriteDataUrl } from '../render/sprites';
import {
  describeItemStats,
  esc,
  formatItemName,
  getItemCategoryMeta,
  getItemEffectLine,
  RARITY_COLOR,
  SHOP_META,
} from './helpers';
import { pxIcon } from './icons';

export class ShopSheet {
  private subTab: 'buy' | 'sell' | 'forge' = 'buy';

  render(backdrop: HTMLElement, engine: GameEngine, shopId: ShopId, onClose: () => void, onRefresh: () => void) {
    const meta = SHOP_META[shopId];
    const p = engine.state.player;

    backdrop.className = 'sheet-backdrop';
    backdrop.innerHTML = `
      <div class="sheet-panel">
        <div class="sheet-header">
          <div>
            <h2>${meta.icon} ${esc(meta.title)}</h2>
            <div class="muted" style="font-size:0.76rem">${esc(meta.subtitle)} · Purse: ${p.gold}g · ${pxIcon('dust', 13)} ${p.runeDust} Dust</div>
          </div>
          <button class="btn btn-sm" id="btn-close-shop">${pxIcon('close')}</button>
        </div>
        <div class="sheet-body" id="shop-body"></div>
      </div>
    `;

    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) onClose();
    });
    backdrop.querySelector('#btn-close-shop')?.addEventListener('click', onClose);

    const body = backdrop.querySelector('#shop-body') as HTMLElement;
    if (shopId === 'shop_temple') {
      this.renderTemple(body, engine, onRefresh);
    } else if (shopId === 'shop_bank') {
      this.renderBank(body, engine, onRefresh);
    } else if (shopId === 'shop_tavern') {
      this.renderTavern(body, engine, onRefresh);
    } else {
      this.renderMerchant(body, engine, shopId, onRefresh);
    }
  }

  private renderMerchant(body: HTMLElement, engine: GameEngine, shopId: ShopId, onRefresh: () => void) {
    if (this.subTab === 'forge' && shopId !== 'shop_smithy') {
      this.subTab = 'buy';
    }
    const stock = engine.state.shopInventories[shopId] ?? [];
    const carried = engine.state.player.inventory;
    const gold = engine.state.player.gold;
    const dust = engine.state.player.runeDust;
    const unidCount = countUnidentifiedCarried(engine.state);
    const canId = unidCount > 0 && gold >= 35;

    const equippedList = (Object.entries(engine.state.player.equipment) as Array<[EquipSlot, (typeof carried)[number]]>)
      .filter(([, it]) => Boolean(it));

    body.innerHTML = `
      ${
        shopId === 'shop_sage'
          ? `<div class="card" style="display:flex;justify-content:space-between;align-items:center;gap:8px">
              <div>
                <div style="font-weight:700">Runemaster Identification</div>
                <div class="muted" style="font-size:0.75rem">${unidCount > 0 ? `${unidCount} unidentified item(s) carried.` : 'All carried items are already known.'}</div>
              </div>
              <button class="btn btn-sm btn-primary" id="btn-sage-id" ${!canId ? 'disabled' : ''}>
                ${unidCount === 0 ? 'All Known' : gold < 35 ? 'Need 35g' : 'Identify All (35g)'}
              </button>
            </div>`
          : ''
      }
      <div class="btn-row">
        <button class="tab-btn ${this.subTab === 'buy' ? 'active' : ''}" data-st="buy">Buy Goods (${stock.length})</button>
        <button class="tab-btn ${this.subTab === 'sell' ? 'active' : ''}" data-st="sell">Sell Carried (${carried.length})</button>
        ${
          shopId === 'shop_smithy'
            ? `<button class="tab-btn ${this.subTab === 'forge' ? 'active' : ''}" data-st="forge">${pxIcon('anvil', 14)} Runic Forge (${dust} Dust)</button>`
            : ''
        }
      </div>
      <div class="item-list">
        ${
          this.subTab === 'forge' && shopId === 'shop_smithy'
            ? `<div class="card" style="display:flex;justify-content:space-between;align-items:center;gap:10px;border-color:rgba(251,146,60,0.45)">
                <div>
                  <div style="font-weight:700;color:#fb923c">${pxIcon('flame', 15)} Reforge Mystery Relic</div>
                  <div class="muted" style="font-size:0.75rem">Transmute Rune Dust into guaranteed Rare (75%) or Legendary (25%) gear!</div>
                </div>
                <button class="btn btn-sm btn-primary" id="btn-forge-mystery" ${dust < 25 || gold < 60 ? 'disabled' : ''}>
                  ${dust < 25 ? 'Need 25 Dust' : gold < 60 ? 'Need 60g' : 'Forge (25 Dust + 60g)'}
                </button>
              </div>
              <div class="card-title" style="margin-top:6px"><span>${pxIcon('anvil', 15)} Temper Equipped Gear (+1 Enchantment)</span></div>
              ${
                equippedList.length === 0
                  ? '<div class="muted">No gear currently equipped to temper.</div>'
                  : equippedList
                      .map(([slot, eq]) => {
                        const tpl = ITEM_TEMPLATES[eq.templateId];
                        const dustCost = 15 + Math.max(0, eq.enchantment) * 10;
                        const maxed = eq.enchantment >= 6;
                        const canTemper = !maxed && dust >= dustCost && gold >= 40;
                        return `
                        <div class="item-row rarity-border-${eq.rarity ?? 'common'}">
                          <img class="pixel-img" src="${getSpriteDataUrl(tpl.spriteKey)}" alt=""/>
                          <div class="item-row-main">
                            <div class="item-row-name" style="color:${RARITY_COLOR[eq.rarity ?? 'common']}">[${EQUIP_SLOT_LABELS[slot]}] ${esc(formatItemName(engine.state, eq))}${eq.runewordName ? ` <span class="usage-badge usage-charges">[${esc(eq.runewordName)}]</span>` : ''}</div>
                            <div class="item-row-sub">${esc(describeItemStats(engine.state, eq))}</div>
                          </div>
                          <button class="btn btn-sm btn-salvage" data-temper-slot="${slot}" ${!canTemper ? 'disabled' : ''}>
                            ${maxed ? 'Max +6' : `Temper +1 (${dustCost}d + 40g)`}
                          </button>
                        </div>`;
                      })
                      .join('')
              }
              <div class="card-title" style="margin-top:10px"><span>${pxIcon('sword', 15)} Elder Futhark Runewords</span></div>
              ${
                !engine.state.player.villageUpgrades.includes('smithy_runeforge')
                  ? `<div class="card" style="display:flex;justify-content:space-between;align-items:center;gap:8px">
                      <div>
                        <div style="font-weight:700">${esc(VILLAGE_UPGRADES.smithy_runeforge.name)}</div>
                        <div class="muted" style="font-size:0.75rem">${esc(VILLAGE_UPGRADES.smithy_runeforge.summary)}</div>
                      </div>
                      <button class="btn btn-sm btn-primary" data-buy-vup="smithy_runeforge" ${gold < VILLAGE_UPGRADES.smithy_runeforge.goldCost || dust < VILLAGE_UPGRADES.smithy_runeforge.dustCost ? 'disabled' : ''}>
                        Build (${VILLAGE_UPGRADES.smithy_runeforge.goldCost}g + ${VILLAGE_UPGRADES.smithy_runeforge.dustCost}d)
                      </button>
                    </div>`
                  : (Object.values(RUNEWORDS))
                      .map((rw) => {
                        const targetSlot: EquipSlot | undefined = rw.slotTypes.includes('weapon')
                          ? engine.state.player.equipment.weapon ? 'weapon' : undefined
                          : rw.slotTypes.includes('armor')
                            ? engine.state.player.equipment.armor ? 'armor' : undefined
                            : engine.state.player.equipment.shield ? 'shield' : undefined;
                        const eq = targetSlot ? engine.state.player.equipment[targetSlot] : undefined;
                        const hasRunes = rw.runeCost.every((r) => (engine.state.player.runes[r] ?? 0) >= 1);
                        const canEngrave = Boolean(eq) && hasRunes && gold >= rw.goldCost && dust >= rw.dustCost && eq?.runewordId !== rw.id;
                        const runeStr = rw.runeCost.map((r) => `${RUNE_DEFS[r].glyph}${RUNE_DEFS[r].name}(${engine.state.player.runes[r] ?? 0})`).join(' + ');
                        return `
                          <div class="runeword-row">
                            <div style="min-width:0;flex:1">
                              <div style="font-weight:700;color:var(--gold-bright)">${esc(rw.name)} <span class="muted" style="font-size:0.72rem">[${runeStr}]</span></div>
                              <div class="muted" style="font-size:0.74rem">${esc(rw.summary)}</div>
                            </div>
                            <button class="btn btn-sm btn-primary" data-engrave-rw="${rw.id}" data-engrave-slot="${targetSlot ?? ''}" ${!canEngrave ? 'disabled' : ''}>
                              ${eq?.runewordId === rw.id ? 'Engraved' : !eq ? `Equip ${rw.slotTypes[0]}` : `Engrave (${rw.goldCost}g+${rw.dustCost}d)`}
                            </button>
                          </div>`;
                      })
                      .join('')
              }`
            : this.subTab === 'buy'
            ? stock.length === 0
              ? '<div class="muted">Sold out! Explore deeper and return later for fresh stock.</div>'
              : stock
                  .map((it) => {
                    const tpl = ITEM_TEMPLATES[it.templateId];
                    const price = engine.getBuyPrice(it);
                    const afford = gold >= price;
                    const cmp = compareItemToEquipped(engine.state.player, it, engine.state);
                    const metaInfo = getItemCategoryMeta(it);
                    const effectLine = getItemEffectLine(engine.state, it);
                    const usageTag = `<span class="usage-badge usage-${metaInfo.usageKind}">${esc(metaInfo.usageBadge)}</span>`;
                    const mythicTag = price >= 1500 ? `<span class="mythic-badge">${pxIcon('crown', 11)} MYTHIC VAULT</span>` : '';
                    const upgTag =
                      cmp && (cmp.verdict === 'upgrade' || cmp.verdict === 'empty_slot')
                        ? `<span class="cmp-badge cmp-up">▲ ${esc(cmp.slotLabel)} Upgrade</span>`
                        : cmp
                          ? `<span class="slot-chip">${esc(cmp.slotLabel)}</span>`
                          : `<span class="slot-chip">${esc(metaInfo.categoryLabel)}</span>`;
                    return `
                    <div class="item-row rarity-border-${it.rarity ?? 'common'}">
                      <img class="pixel-img" src="${getSpriteDataUrl(tpl.spriteKey)}" alt=""/>
                      <div class="item-row-main">
                        <div class="item-row-name" style="color:${RARITY_COLOR[it.rarity ?? 'common']}">${esc(formatItemName(engine.state, it))} ${usageTag} ${upgTag} ${mythicTag}</div>
                        <div class="item-row-sub">${esc(effectLine)}</div>
                      </div>
                      <button class="btn btn-sm btn-primary" ${!afford ? 'disabled' : ''} data-buy="${it.uid}">${price}g</button>
                    </div>`;
                  })
                  .join('')
            : carried.length === 0
              ? '<div class="muted">Your inventory is empty.</div>'
              : carried
                  .map((item) => {
                    const tpl = ITEM_TEMPLATES[item.templateId];
                    const price = engine.getSellPrice(item);
                    const metaInfo = getItemCategoryMeta(item);
                    const effectLine = getItemEffectLine(engine.state, item);
                    return `
                    <div class="item-row rarity-border-${item.rarity ?? 'common'}">
                      <img class="pixel-img" src="${getSpriteDataUrl(tpl.spriteKey)}" alt=""/>
                      <div class="item-row-main">
                        <div class="item-row-name" style="color:${RARITY_COLOR[item.rarity ?? 'common']}">${esc(formatItemName(engine.state, item))} <span class="usage-badge usage-${metaInfo.usageKind}">${esc(metaInfo.usageBadge)}</span></div>
                        <div class="item-row-sub">${esc(effectLine)}</div>
                      </div>
                      <button class="btn btn-sm" ${item.cursed && item.identified ? 'disabled' : ''} data-sell="${item.uid}">
                        ${item.cursed && item.identified ? 'Cursed' : `Sell +${price}g`}
                      </button>
                    </div>`;
                  })
                  .join('')
        }
      </div>
    `;

    body.querySelector('#btn-sage-id')?.addEventListener('click', () => {
      engine.sageIdentifyAll();
      onRefresh();
    });
    body.querySelector('#btn-forge-mystery')?.addEventListener('click', () => {
      engine.smithyForgeMystery();
      onRefresh();
    });
    body.querySelectorAll<HTMLButtonElement>('[data-temper-slot]').forEach((b) => {
      b.addEventListener('click', () => {
        engine.smithyTemperSlot(b.dataset.temperSlot as EquipSlot);
        onRefresh();
      });
    });
    body.querySelectorAll<HTMLButtonElement>('[data-buy-vup]').forEach((b) => {
      b.addEventListener('click', () => {
        engine.purchaseVillageUpgrade(b.dataset.buyVup as VillageUpgradeId);
        onRefresh();
      });
    });
    body.querySelectorAll<HTMLButtonElement>('[data-engrave-rw]').forEach((b) => {
      b.addEventListener('click', () => {
        const slot = b.dataset.engraveSlot as EquipSlot;
        const rw = b.dataset.engraveRw as RunewordId;
        if (slot && rw) engine.inscribeRuneword(slot, rw);
        onRefresh();
      });
    });
    body.querySelectorAll<HTMLButtonElement>('[data-st]').forEach((b) => {
      b.addEventListener('click', () => {
        this.subTab = b.dataset.st as typeof this.subTab;
        onRefresh();
      });
    });
    body.querySelectorAll<HTMLButtonElement>('[data-buy]').forEach((b) => {
      b.addEventListener('click', () => {
        engine.buyFromShop(shopId, b.dataset.buy!);
        onRefresh();
      });
    });
    body.querySelectorAll<HTMLButtonElement>('[data-sell]').forEach((b) => {
      b.addEventListener('click', () => {
        engine.sellToShop(b.dataset.sell!);
        onRefresh();
      });
    });
  }

  private renderTemple(body: HTMLElement, engine: GameEngine, onRefresh: () => void) {
    const p = engine.state.player;
    const needsHeal =
      p.hp < p.maxHp ||
      p.mp < p.maxMp ||
      p.statusEffects.some((e) => e.kind === 'poison' || e.kind === 'burn' || e.kind === 'chill');
    const canHeal = needsHeal && p.gold >= 25;

    const cursedCount = countCursedCarried(engine.state);
    const canUncurse = cursedCount > 0 && p.gold >= 60;
    const koTurns = p.companion.koTurns ?? 0;
    const canRevivePet = koTurns > 0 && p.gold >= 40;

    body.innerHTML = `
      <div class="card" style="display:flex;flex-direction:column;gap:12px">
        <div class="muted">The priests of Tyr tend to weary heroes returning from the mountain shafts.</div>
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px">
          <div>
            <div style="font-weight:700">Full Restoration</div>
            <div class="muted" style="font-size:0.75rem">Restore all HP, MP, and cleanse poison/burn/chill.</div>
          </div>
          <button class="btn btn-primary btn-sm" id="btn-temple-heal" ${!canHeal ? 'disabled' : ''}>
            ${!needsHeal ? 'Already Full' : p.gold < 25 ? 'Need 25g' : 'Blessing (25g)'}
          </button>
        </div>
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px">
          <div>
            <div style="font-weight:700">Break Hexes & Curses</div>
            <div class="muted" style="font-size:0.75rem">${cursedCount > 0 ? `${cursedCount} cursed item(s) detected.` : 'No curses found on your gear.'}</div>
          </div>
          <button class="btn btn-sm" id="btn-temple-uncurse" ${!canUncurse ? 'disabled' : ''}>
            ${cursedCount === 0 ? 'No Curses' : p.gold < 60 ? 'Need 60g' : 'Remove Curses (60g)'}
          </button>
        </div>
        ${
          koTurns > 0
            ? `<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;border-top:1px solid var(--border);padding-top:10px">
                <div>
                  <div style="font-weight:700;color:#fca5a5">Restore Fallen Companion (${esc(engine.getCompanionName())})</div>
                  <div class="muted" style="font-size:0.75rem">Recovering for ${koTurns} more turn(s). Temple revival brings them back at once.</div>
                </div>
                <button class="btn btn-primary btn-sm" id="btn-temple-revive-pet" ${!canRevivePet ? 'disabled' : ''}>
                  ${p.gold < 40 ? 'Need 40g' : 'Revive Pet (40g)'}
                </button>
              </div>`
            : ''
        }
      </div>
    `;

    body.querySelector('#btn-temple-heal')?.addEventListener('click', () => {
      engine.templeHeal();
      onRefresh();
    });
    body.querySelector('#btn-temple-uncurse')?.addEventListener('click', () => {
      engine.templeRemoveCurses();
      onRefresh();
    });
    body.querySelector('#btn-temple-revive-pet')?.addEventListener('click', () => {
      engine.templeReviveCompanion();
      onRefresh();
    });
  }

  private renderBank(body: HTMLElement, engine: GameEngine, onRefresh: () => void) {
    const state = engine.state;
    const carried = state.player.inventory;

    body.innerHTML = `
      <div class="card" style="display:flex;flex-direction:column;gap:10px">
        <div style="display:flex;justify-content:space-between;align-items:center">
          <div>
            <div style="font-weight:700;color:var(--gold-bright)">Vault Balance: ${state.bankGold}g</div>
            <div class="muted" style="font-size:0.75rem">Purse: ${state.player.gold}g (Safe even if you revive in Classic mode)</div>
          </div>
        </div>
        <div class="btn-row">
          <button class="btn btn-sm" id="btn-dep-100" ${state.player.gold < 1 ? 'disabled' : ''}>Deposit 100g</button>
          <button class="btn btn-sm" id="btn-dep-all" ${state.player.gold < 1 ? 'disabled' : ''}>Deposit All</button>
          <button class="btn btn-sm" id="btn-wd-100" ${state.bankGold < 1 ? 'disabled' : ''}>Withdraw 100g</button>
          <button class="btn btn-sm" id="btn-wd-all" ${state.bankGold < 1 ? 'disabled' : ''}>Withdraw All</button>
        </div>
      </div>

      <div class="card-title"><span>Vaulted Relics (${state.bankItems.length})</span></div>
      <div class="item-list">
        ${
          state.bankItems.length === 0
            ? '<div class="muted">No items stored in the vault.</div>'
            : state.bankItems
                .map((it) => {
                  const tpl = ITEM_TEMPLATES[it.templateId];
                  return `
                  <div class="item-row">
                    <img class="pixel-img" src="${getSpriteDataUrl(tpl.spriteKey)}" alt=""/>
                    <div class="item-row-main">
                      <div class="item-row-name">${esc(formatItemName(state, it))}</div>
                      <div class="item-row-sub">${esc(describeItemStats(state, it))}</div>
                    </div>
                    <button class="btn btn-sm btn-primary" data-wd-item="${it.uid}">Take</button>
                  </div>`;
                })
                .join('')
        }
      </div>

      <div class="card-title"><span>Deposit from Inventory (${carried.length})</span></div>
      <div class="item-list">
        ${carried
          .map((item) => {
            const tpl = ITEM_TEMPLATES[item.templateId];
            return `
            <div class="item-row rarity-border-${item.rarity ?? 'common'}">
              <img class="pixel-img" src="${getSpriteDataUrl(tpl.spriteKey)}" alt=""/>
              <div class="item-row-main">
                <div class="item-row-name" style="color:${RARITY_COLOR[item.rarity ?? 'common']}">${esc(formatItemName(state, item))}</div>
                <div class="item-row-sub">${esc(describeItemStats(state, item))}</div>
              </div>
              <button class="btn btn-sm" data-dep-item="${item.uid}">Store</button>
            </div>`;
          })
          .join('')}
      </div>
    `;

    body.querySelector('#btn-dep-100')?.addEventListener('click', () => {
      engine.bankDepositGold(100);
      onRefresh();
    });
    body.querySelector('#btn-dep-all')?.addEventListener('click', () => {
      engine.bankDepositGold(state.player.gold);
      onRefresh();
    });
    body.querySelector('#btn-wd-100')?.addEventListener('click', () => {
      engine.bankWithdrawGold(100);
      onRefresh();
    });
    body.querySelector('#btn-wd-all')?.addEventListener('click', () => {
      engine.bankWithdrawGold(state.bankGold);
      onRefresh();
    });
    body.querySelectorAll<HTMLButtonElement>('[data-wd-item]').forEach((b) => {
      b.addEventListener('click', () => {
        engine.bankWithdrawItem(b.dataset.wdItem!);
        onRefresh();
      });
    });
    body.querySelectorAll<HTMLButtonElement>('[data-dep-item]').forEach((b) => {
      b.addEventListener('click', () => {
        engine.bankDepositItem(b.dataset.depItem!);
        onRefresh();
      });
    });
  }

  private renderTavern(body: HTMLElement, engine: GameEngine, onRefresh: () => void) {
    const p = engine.state.player;
    const b = p.bounty;
    const needsRest = p.hp < p.maxHp || p.mp < p.maxMp;
    const canRest = needsRest && p.gold >= 10;

    body.innerHTML = `
      <div class="card" style="display:flex;flex-direction:column;gap:10px">
        <div style="font-weight:700;color:var(--gold-bright)">Active Bounty Board</div>
        ${
          b
            ? `<div>
                <div style="font-weight:600">${esc(b.title)}</div>
                <div class="muted">Slain: ${b.progress}/${b.requiredCount} · Reward: ${b.rewardGold}g & ${b.rewardXp} XP</div>
              </div>
              <div class="btn-row">
                ${
                  b.completed
                    ? '<button class="btn btn-primary btn-sm" id="btn-claim-bounty">Claim Bounty Reward!</button>'
                    : '<button class="btn btn-sm" id="btn-reroll-bounty">Request New Bounty</button>'
                }
              </div>`
            : '<div class="muted">No bounty active.</div>'
        }
      </div>
      <div class="card" style="display:flex;justify-content:space-between;align-items:center;gap:8px">
        <div>
          <div style="font-weight:700">Warm Hearth & Ale</div>
          <div class="muted" style="font-size:0.75rem">Rest by the hearth to recover HP & MP (10g).</div>
        </div>
        <button class="btn btn-sm btn-primary" id="btn-tavern-rest" ${!canRest ? 'disabled' : ''}>
          ${!needsRest ? 'Full HP/MP' : p.gold < 10 ? 'Need 10g' : 'Rest (10g)'}
        </button>
      </div>

      <div class="card-title" style="margin-top:6px"><span>${pxIcon('crown', 14)} Skaldheim Village Upgrades & Trophy Wall (${p.bossesSlain.length} Trophies)</span></div>
      <div style="display:flex;flex-direction:column;gap:8px">
        ${Object.values(VILLAGE_UPGRADES)
          .filter((u) => u.building === 'shop_tavern')
          .map((u) => {
            const built = p.villageUpgrades.includes(u.id);
            const canBuy = !built && p.gold >= u.goldCost && p.runeDust >= u.dustCost;
            return `
              <div class="runeword-row">
                <div style="min-width:0;flex:1">
                  <div style="font-weight:700;color:${built ? '#4ade80' : 'var(--gold-bright)'}">${esc(u.name)} ${built ? '✓' : ''}</div>
                  <div class="muted" style="font-size:0.74rem">${esc(u.summary)}</div>
                </div>
                <button class="btn btn-sm ${built ? '' : 'btn-primary'}" data-buy-tavern-up="${u.id}" ${!canBuy ? 'disabled' : ''}>
                  ${built ? 'Built' : `Build (${u.goldCost}g + ${u.dustCost}d)`}
                </button>
              </div>`;
          })
          .join('')}
      </div>
    `;

    body.querySelector('#btn-claim-bounty')?.addEventListener('click', () => {
      engine.tavernClaimBounty();
      onRefresh();
    });
    body.querySelectorAll<HTMLButtonElement>('[data-buy-tavern-up]').forEach((btn) => {
      btn.addEventListener('click', () => {
        engine.purchaseVillageUpgrade(btn.dataset.buyTavernUp as VillageUpgradeId);
        onRefresh();
      });
    });
    body.querySelector('#btn-reroll-bounty')?.addEventListener('click', () => {
      engine.rollTavernBounty();
      onRefresh();
    });
    body.querySelector('#btn-tavern-rest')?.addEventListener('click', () => {
      if (engine.state.player.hp >= engine.state.player.maxHp && engine.state.player.mp >= engine.state.player.maxMp) {
        return;
      }
      if (engine.state.player.gold >= 10) {
        engine.state.player.gold -= 10;
        engine.state.player.hp = engine.state.player.maxHp;
        engine.state.player.mp = engine.state.player.maxMp;
        engine.addLog('A warm hearth and horn of mead restore your vigor!', 'info');
      } else {
        engine.addLog('Need 10g for a room and ale.', 'danger');
      }
      onRefresh();
    });
  }
}

export function renderWaygateModal(
  backdrop: HTMLElement,
  engine: GameEngine,
  onClose: () => void,
  onRefresh: () => void,
) {
  const gates = [...engine.state.player.unlockedWaygates].sort((a, b) => {
    if (a === 0) return -1;
    if (b === 0) return 1;
    return b - a;
  });

  backdrop.className = 'sheet-backdrop center-modal';
  backdrop.innerHTML = `
    <div class="sheet-panel">
      <div class="sheet-header">
        <h2>${pxIcon('waygate', 18)} Runestone Waygate</h2>
        <button class="btn btn-sm" id="btn-close-wg">${pxIcon('close')}</button>
      </div>
      <div class="sheet-body">
        <div class="muted">Travel between Skaldheim Village and reached dungeon floors, or launch a <strong>Fresh Grind</strong> to respawn foes &amp; treasure on any unlocked floor.</div>
        <div class="item-list">
          ${gates
            .map((d) => {
              const biome = getBiomeForDepth(d);
              const isBossFloor = d > 0 && d % 5 === 0;
              const lvl = engine.state.levels[d];
              const foes = lvl ? lvl.monsters.filter((m) => m.hp > 0).length : 0;
              const resets = engine.state.floorResets?.[d] ?? 0;
              const statusText =
                d === 0
                  ? d === engine.state.currentDepth
                    ? 'Current Location · Safe Haven'
                    : 'Attuned · Safe Haven'
                  : `${d === engine.state.currentDepth ? 'Current · ' : ''}${foes} foe${foes === 1 ? '' : 's'} remaining${resets > 0 ? ` · Grind #${resets}` : ''}`;
              return `
            <div class="item-row">
              <div class="item-row-main">
                <div class="item-row-name">${d === 0 ? 'Skaldheim Village (Surface)' : `Floor ${d} — ${esc(biome.name)} ${isBossFloor ? pxIcon('crown', 14) : ''}`}</div>
                <div class="item-row-sub">${statusText}</div>
              </div>
              <div class="btn-row">
                ${
                  d > 0
                    ? `<button class="btn btn-sm btn-upgrade" data-wg-reset="${d}" title="Respawn monsters and loot on Floor ${d}">${pxIcon('reload', 12)} Fresh Grind</button>`
                    : ''
                }
                <button class="btn btn-sm btn-primary" ${d === engine.state.currentDepth ? 'disabled' : ''} data-wg="${d}">Travel</button>
              </div>
            </div>`;
            })
            .join('')}
        </div>
      </div>
    </div>
  `;

  backdrop.addEventListener('click', (e) => {
    if (e.target === backdrop) onClose();
  });
  backdrop.querySelector('#btn-close-wg')?.addEventListener('click', onClose);
  backdrop.querySelectorAll<HTMLButtonElement>('[data-wg]').forEach((b) => {
    b.addEventListener('click', () => {
      engine.useWaygateTo(Number(b.dataset.wg));
      onClose();
      onRefresh();
    });
  });
  backdrop.querySelectorAll<HTMLButtonElement>('[data-wg-reset]').forEach((b) => {
    b.addEventListener('click', () => {
      engine.repopulateFloor(Number(b.dataset.wgReset));
      onClose();
      onRefresh();
    });
  });
}
