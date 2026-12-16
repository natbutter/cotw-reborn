import { ITEM_TEMPLATES } from '../game/data/items';
import { ARCHETYPE_PRESETS } from '../game/data/presets';
import { getCompanionNextXp, getCompanionTitle } from '../game/data/saga';
import type { GameEngine } from '../game/engine';
import {
  compareItemToEquipped,
  EQUIP_SLOT_LABELS,
  getAvailableUpgrades,
  getItemTemplate,
  getMaxInventorySlots,
  getSalvageDustValue,
  getUsedInventorySlots,
  isItemKnown,
  previewSalvageJunk,
  RARITY_LABELS,
} from '../game/inventory';
import { exportSaveJson, saveGameState, saveSettings } from '../game/storage';
import type { CompanionStance, EquipSlot, GameSettings, ItemInstance, StatBlock } from '../game/types';
import { getSpriteDataUrl } from '../render/sprites';
import {
  describeItemStats,
  esc,
  formatItemName,
  getItemCategoryMeta,
  getItemEffectLine,
  RARITY_COLOR,
} from './helpers';
import { openAssignHotkeyModal } from './hotkeyModal';
import { pxIcon } from './icons';

export interface InventorySheetCallbacks {
  settings: GameSettings;
  onClose: () => void;
  onRefresh: () => void;
  onRequestTarget: (itemUid: string, promptName: string) => void;
  onSettingsChanged: () => void;
  onQuitToTitle: () => void;
  onOpenAutoGrind?: () => void;
}

const LEFT_PAPERDOLL_SLOTS: Array<{ slot: EquipSlot; hint: string }> = [
  { slot: 'helm', hint: 'Helm' },
  { slot: 'amulet', hint: 'Amulet' },
  { slot: 'weapon', hint: 'Weapon' },
  { slot: 'bracers', hint: 'Bracers' },
  { slot: 'gloves', hint: 'Gloves' },
  { slot: 'ringLeft', hint: 'L. Ring' },
];

const RIGHT_PAPERDOLL_SLOTS: Array<{ slot: EquipSlot; hint: string }> = [
  { slot: 'cloak', hint: 'Cloak' },
  { slot: 'armor', hint: 'Armor' },
  { slot: 'shield', hint: 'Shield' },
  { slot: 'belt', hint: 'Belt' },
  { slot: 'boots', hint: 'Boots' },
  { slot: 'ringRight', hint: 'R. Ring' },
];

function itemMatchesSlot(item: ItemInstance, slot: EquipSlot): boolean {
  const tpl = getItemTemplate(item);
  if (!tpl?.equipSlot) return false;
  if (tpl.equipSlot === 'ring') return slot === 'ringLeft' || slot === 'ringRight';
  return tpl.equipSlot === slot;
}

export class InventorySheet {
  private tab: 'hero' | 'log' | 'settings' = 'hero';
  private filter: 'all' | 'gear' | 'consumables' | 'upgrades' = 'all';
  private sortMode: 'type' | 'upgrades' | 'value' | 'rarity' | 'name' = 'type';
  private slotFilter: EquipSlot | null = null;
  private selectedItemUid: string | null = null;
  private hoveredTargetSlots: EquipSlot[] = [];

  setTab(tab: 'hero' | 'log' | 'settings') {
    this.tab = tab;
  }

  private getTargetSlotsForItem(item: ItemInstance | undefined): EquipSlot[] {
    if (!item) return [];
    const tpl = getItemTemplate(item);
    if (!tpl?.equipSlot) return [];
    if (tpl.equipSlot === 'ring') return ['ringLeft', 'ringRight'];
    return [tpl.equipSlot];
  }

  render(backdrop: HTMLElement, engine: GameEngine, cb: InventorySheetCallbacks) {
    const state = engine.state;
    const p = state.player;
    const usedSlots = getUsedInventorySlots(p);
    const maxSlots = getMaxInventorySlots(p);
    const upgrades = getAvailableUpgrades(state);

    // Ensure selectedItemUid still exists
    if (this.selectedItemUid && !p.inventory.some((i) => i.uid === this.selectedItemUid)) {
      this.selectedItemUid = null;
    }
    if (!this.selectedItemUid && p.inventory.length > 0 && this.tab === 'hero') {
      // Auto-select top upgrade if present, otherwise first item
      this.selectedItemUid = upgrades[0]?.item.uid ?? p.inventory[0].uid;
    }

    backdrop.className = 'sheet-backdrop';
    backdrop.innerHTML = `
      <div class="sheet-panel sheet-panel-wide">
        <div class="sheet-header">
          <div>
            <h2>${esc(p.name)} · Lv.${p.level} ${esc(ARCHETYPE_PRESETS[p.archetype].name)}</h2>
            <div class="muted" style="font-size:0.74rem">
              HP ${p.hp}/${p.maxHp} · MP ${p.mp}/${p.maxMp} · Gold ${p.gold}g · ${pxIcon('dust', 13)} ${p.runeDust} Dust · ${pxIcon('bag', 13)} ${usedSlots}/${maxSlots} (+2/Lv)
            </div>
          </div>
          <button class="btn btn-sm" id="btn-close-inv">${pxIcon('close')}</button>
        </div>

        <div class="tab-bar">
          <button class="tab-btn ${this.tab === 'hero' ? 'active' : ''}" data-htab="hero">
            ${pxIcon('sword', 14)} Hero & Inventory ${p.unspentStatPoints > 0 ? `(+${p.unspentStatPoints})` : upgrades.length > 0 ? `(${upgrades.length} Up)` : ''}
          </button>
          <button class="tab-btn ${this.tab === 'log' ? 'active' : ''}" data-htab="log">${pxIcon('scroll', 14)} Combat Log</button>
          <button class="tab-btn ${this.tab === 'settings' ? 'active' : ''}" data-htab="settings">${pxIcon('gear', 14)} System</button>
        </div>

        <div class="sheet-body" id="inv-sheet-body"></div>
      </div>
    `;

    backdrop.onclick = (e) => {
      if (e.target === backdrop) cb.onClose();
    };
    backdrop.querySelector('#btn-close-inv')?.addEventListener('click', cb.onClose);
    backdrop.querySelectorAll<HTMLButtonElement>('[data-htab]').forEach((b) => {
      b.addEventListener('click', () => {
        this.tab = b.dataset.htab as typeof this.tab;
        this.render(backdrop, engine, cb);
      });
    });

    const body = backdrop.querySelector('#inv-sheet-body') as HTMLElement;
    if (this.tab === 'hero') {
      this.renderHeroTab(body, backdrop, engine, cb);
    } else if (this.tab === 'log') {
      this.renderLogTab(body, engine);
    } else {
      this.renderSettingsTab(body, engine, cb);
    }
  }

  private renderHeroTab(
    body: HTMLElement,
    backdrop: HTMLElement,
    engine: GameEngine,
    cb: InventorySheetCallbacks,
  ) {
    const state = engine.state;
    const p = state.player;
    const d = engine.getDerived();
    const usedSlots = getUsedInventorySlots(p);
    const maxSlots = getMaxInventorySlots(p);
    const upgrades = getAvailableUpgrades(state);
    const salvagePreview = previewSalvageJunk(state);
    const selectedItem = p.inventory.find((i) => i.uid === this.selectedItemUid);
    const activeTargetSlots =
      this.hoveredTargetSlots.length > 0
        ? this.hoveredTargetSlots
        : this.getTargetSlotsForItem(selectedItem);

    const renderSlotTile = (slot: EquipSlot, hint: string) => {
      const eq = p.equipment[slot];
      const tpl = eq ? ITEM_TEMPLATES[eq.templateId] : undefined;
      const iconUrl = tpl ? getSpriteDataUrl(tpl.spriteKey) : '';
      const isTarget = activeTargetSlots.includes(slot);
      const isFiltered = this.slotFilter === slot;
      const rarityClass = eq ? `rarity-${eq.rarity ?? 'common'}` : '';
      const badge = eq && eq.enchantment !== 0 ? `${eq.enchantment > 0 ? '+' : ''}${eq.enchantment}` : '';

      return `
        <button class="d3-slot ${eq ? 'occupied' : 'empty'} ${rarityClass} ${isTarget ? 'is-target-slot' : ''} ${isFiltered ? 'is-slot-filtered' : ''}"
                data-pd-slot="${slot}"
                title="${eq ? esc(formatItemName(state, eq)) : `Empty ${hint} slot`}">
          <span class="d3-slot-label">${hint}</span>
          ${iconUrl ? `<img class="d3-slot-img" src="${iconUrl}" alt="" />` : '<span class="d3-slot-ghost">＋</span>'}
          ${badge ? `<span class="d3-slot-badge">${badge}</span>` : ''}
          ${eq?.cursed ? `<span class="d3-slot-curse">${pxIcon('skull', 11)}</span>` : ''}
        </button>
      `;
    };

    const heroPortraitUrl = getSpriteDataUrl(p.spriteKey);
    const comp = p.companion;
    const compUrl = getSpriteDataUrl(comp.kind === 'raven' ? 'pet_raven' : 'pet_wolf');

    const statKeys: Array<keyof StatBlock> = ['str', 'int', 'con', 'dex'];
    const filteredItems = this.getFilteredInventory(engine);
    const groundHere = engine.currentLevel.groundItems.filter(
      (g) => g.x === p.x && g.y === p.y,
    );
    const compStatusText = !comp.active
      ? 'Dismissed'
      : comp.koTurns > 0
        ? `KO (${comp.koTurns}t)`
        : comp.grindExpedition
          ? `Grinding F${comp.grindExpedition.targetDepth} (${comp.grindExpedition.turnsRemaining}t)`
          : comp.bountyCourierTurns > 0
            ? `Courier (${comp.bountyCourierTurns}t)`
            : 'Active';
    const renderGroupedInventory = (): string => {
      if (filteredItems.length === 0) {
        return '<div class="muted card">No items match this filter.</div>';
      }
      if (this.sortMode !== 'type' || this.slotFilter) {
        return filteredItems.map((it) => this.renderInventoryRow(engine, it)).join('');
      }
      let currentGroup = '';
      const chunks: string[] = [];
      for (const it of filteredItems) {
        const meta = getItemCategoryMeta(it);
        if (meta.groupTitle !== currentGroup) {
          currentGroup = meta.groupTitle;
          chunks.push(`<div class="bag-group-title">${esc(currentGroup)}</div>`);
        }
        chunks.push(this.renderInventoryRow(engine, it));
      }
      return chunks.join('');
    };

    body.innerHTML = `
      <!-- DIABLO 3 PAPER DOLL & HERO STATS -->
      <div class="d3-paperdoll-wrap">
        <div class="d3-slot-col">
          ${LEFT_PAPERDOLL_SLOTS.map((s) => renderSlotTile(s.slot, s.hint)).join('')}
        </div>

        <div class="d3-center-pedestal">
          <div class="d3-hero-stage">
            <img class="d3-hero-sprite" src="${heroPortraitUrl}" alt="${esc(p.name)}" />
            ${
              comp.active
                ? `<img class="d3-pet-sprite" src="${compUrl}" title="${comp.kind === 'raven' ? 'Huginn the Raven' : 'Fenrir-Kin Wolf'}" alt="" />`
                : ''
            }
          </div>

          <div class="d3-combat-summary">
            <div><span class="muted">Offense</span><strong>${d.damageMin}–${d.damageMax} ${d.damageType}</strong></div>
            <div><span class="muted">Defense</span><strong>AC ${d.ac} · ${Math.round(d.dodgeChance * 100)}% Dodge</strong></div>
            <div><span class="muted">Crit / Spell</span><strong>${Math.round(d.critChance * 100)}% · +${d.spellPower} SP</strong></div>
            <div><span class="muted">Resists</span><strong>F${d.resistances.fire ?? 0} C${d.resistances.frost ?? 0} L${d.resistances.lightning ?? 0}</strong></div>
          </div>

          <div class="d3-attr-row">
            ${statKeys
              .map(
                (k) => `
              <div class="d3-attr-chip">
                <span><strong>${k.toUpperCase()}</strong> ${d.effectiveStats[k]}</span>
                ${
                  p.unspentStatPoints > 0
                    ? `<button class="btn btn-sm btn-primary" style="padding:1px 6px" data-alloc="${k}">+1</button>`
                    : ''
                }
              </div>`,
              )
              .join('')}
          </div>

          <div class="d3-companion-bar">
            <span class="muted" style="font-size:0.7rem">${esc(getCompanionTitle(comp.kind, comp.level))} · Lv.${comp.level} (${esc(compStatusText)}):</span>
            <button class="btn btn-sm ${comp.active && comp.kind === 'raven' ? 'btn-primary' : ''}" data-comp="raven" title="Reveals traps & strikes foes with runic bolts">${pxIcon('raven', 14)} Raven</button>
            <button class="btn btn-sm ${comp.active && comp.kind === 'wolf' ? 'btn-primary' : ''}" data-comp="wolf" title="Hunts & bites nearby foes">${pxIcon('wolf', 14)} Wolf</button>
            ${
              cb.onOpenAutoGrind
                ? `<button class="btn btn-sm" id="btn-hero-autogrind" title="Send companion to auto-grind a dungeon floor">${pxIcon('compass', 13)} Auto-Grind</button>`
                : ''
            }
          </div>
          <div class="stance-row">
            <span class="muted" style="font-size:0.68rem">Stance (${comp.level >= 5 ? 'MAX' : `${comp.xp}/${getCompanionNextXp(comp.level)} XP`}):</span>
            ${(
              [
                ['scout', 'Scout (Loot & Traps)'],
                ['vanguard', 'Vanguard (-20% Dmg Taken)'],
                ['harrier', 'Harrier (Aggro Attack)'],
              ] as const
            )
              .map(
                ([st, tip]) =>
                  `<button class="btn btn-sm ${comp.stance === st ? 'btn-primary' : ''}" data-stance="${st}" title="${tip}" style="padding:2px 7px;font-size:0.68rem">${st[0].toUpperCase() + st.slice(1)}</button>`,
              )
              .join('')}
          </div>
        </div>

        <div class="d3-slot-col">
          ${RIGHT_PAPERDOLL_SLOTS.map((s) => renderSlotTile(s.slot, s.hint)).join('')}
        </div>
      </div>

      <!-- SIDE-BY-SIDE COMPARISON / INSPECTOR -->
      ${this.renderInspectorCard(engine, selectedItem)}

      <!-- GROUND ITEMS AT FEET -->
      ${
        groundHere.length > 0
          ? `<div class="card" style="border-color:rgba(245,158,11,0.5);padding:8px 10px">
              <div class="card-title" style="margin-bottom:4px">
                <span>At Your Feet (${groundHere.length})</span>
                <button class="btn btn-sm btn-primary" id="btn-pickup-all">Pick Up All (G)</button>
              </div>
              <div class="muted" style="font-size:0.76rem">
                ${groundHere.map((g) => (g.gold ? `${g.gold}g` : esc(formatItemName(state, g.item!)))).join(' · ')}
              </div>
            </div>`
          : ''
      }

      <!-- INVENTORY ACTION BAR & SLOT COUNTER -->
      <div class="d3-inv-toolbar">
        <div class="d3-capacity-pills">
          <span class="pill ${usedSlots >= maxSlots ? 'danger' : ''}">${pxIcon('bag', 13)} Slots ${usedSlots} / ${maxSlots} (+2/Lv)</span>
          <span class="pill" style="border-color:rgba(192,132,252,0.45);color:#d8b4fe">${pxIcon('dust', 13)} ${p.runeDust} Dust</span>
        </div>
        <div class="btn-row">
          ${
            upgrades.length > 0
              ? `<button class="btn btn-sm btn-upgrade" id="btn-equip-best">${pxIcon('upgrade', 13)} Equip Best (${upgrades.length})</button>`
              : ''
          }
          ${
            salvagePreview.count > 0
              ? `<button class="btn btn-sm btn-salvage" id="btn-salvage-junk">${pxIcon('salvage', 13)} Salvage Junk (${salvagePreview.count} → +${salvagePreview.dust} Dust)</button>`
              : ''
          }
        </div>
      </div>

      <!-- FILTER STRIP -->
      <div class="btn-row">
        ${(['all', 'gear', 'consumables', 'upgrades'] as const)
          .map((f) => {
            const label =
              f === 'all'
                ? `All (${p.inventory.length})`
                : f === 'gear'
                  ? 'Gear'
                  : f === 'consumables'
                    ? 'Potions & Scrolls'
                    : `Upgrades (${upgrades.length})`;
            return `<button class="btn btn-sm ${this.filter === f && !this.slotFilter ? 'btn-primary' : ''}" data-inv-filter="${f}">${label}</button>`;
          })
          .join('')}
        ${
          this.slotFilter
            ? `<button class="btn btn-sm btn-primary" id="btn-clear-slot-filter">Slot: ${EQUIP_SLOT_LABELS[this.slotFilter]} ${pxIcon('close', 12)}</button>`
            : ''
        }
      </div>

      <!-- SORT STRIP -->
      <div class="btn-row" style="align-items:center">
        <span class="muted" style="font-size:0.72rem;margin-right:2px">Organize bag:</span>
        ${(
          [
            ['type', 'Type & Usage'],
            ['upgrades', 'Upgrades'],
            ['value', 'Gold Value'],
            ['rarity', 'Rarity'],
            ['name', 'Name'],
          ] as const
        )
          .map(
            ([mode, label]) =>
              `<button class="btn btn-sm ${this.sortMode === mode ? 'btn-primary' : ''}" data-inv-sort="${mode}">${label}</button>`,
          )
          .join('')}
      </div>

      <!-- FLAT INVENTORY LIST -->
      <div class="item-list">
        ${renderGroupedInventory()}
      </div>
    `;

    // Listeners: Stat allocate
    body.querySelectorAll<HTMLButtonElement>('[data-alloc]').forEach((btn) => {
      btn.addEventListener('click', () => {
        engine.allocateStat(btn.dataset.alloc as keyof StatBlock);
        cb.onRefresh();
      });
    });

    // Listeners: Companion switcher & Auto-Grind
    body.querySelectorAll<HTMLButtonElement>('[data-comp]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const kind = btn.dataset.comp as 'raven' | 'wolf';
        const toggleOff = p.companion.active && p.companion.kind === kind;
        engine.setCompanion(kind, !toggleOff);
        cb.onRefresh();
      });
    });
    body.querySelectorAll<HTMLButtonElement>('[data-stance]').forEach((btn) => {
      btn.addEventListener('click', () => {
        engine.setCompanionStance(btn.dataset.stance as CompanionStance);
        cb.onRefresh();
      });
    });
    body.querySelector('#btn-hero-autogrind')?.addEventListener('click', () => {
      cb.onClose();
      cb.onOpenAutoGrind?.();
    });

    // Listeners: Paper-doll slot tap -> filter & show equipped details
    body.querySelectorAll<HTMLButtonElement>('[data-pd-slot]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const slot = btn.dataset.pdSlot as EquipSlot;
        this.slotFilter = this.slotFilter === slot ? null : slot;
        this.render(backdrop, engine, cb);
      });
    });

    // Listeners: Slot filter clear / unequip
    body.querySelector('#btn-clear-slot-filter')?.addEventListener('click', () => {
      this.slotFilter = null;
      this.render(backdrop, engine, cb);
    });
    body.querySelector('#btn-unequip-filtered')?.addEventListener('click', () => {
      if (this.slotFilter) {
        engine.unequipSlot(this.slotFilter);
        cb.onRefresh();
      }
    });

    // Listeners: Pickup, Equip Best, Salvage Junk
    body.querySelector('#btn-pickup-all')?.addEventListener('click', () => {
      engine.pickupAllAtPlayer();
      cb.onRefresh();
    });
    body.querySelector('#btn-equip-best')?.addEventListener('click', () => {
      const n = engine.equipAllUpgrades();
      if (n > 0) engine.addLog(`Equipped ${n} gear upgrade(s).`, 'victory');
      cb.onRefresh();
    });
    body.querySelector('#btn-salvage-junk')?.addEventListener('click', () => {
      engine.salvageJunk();
      cb.onRefresh();
    });

    // Listeners: Filter & Sort pills
    body.querySelectorAll<HTMLButtonElement>('[data-inv-filter]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.slotFilter = null;
        this.filter = btn.dataset.invFilter as typeof this.filter;
        this.render(backdrop, engine, cb);
      });
    });
    body.querySelectorAll<HTMLButtonElement>('[data-inv-sort]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.sortMode = btn.dataset.invSort as typeof this.sortMode;
        this.render(backdrop, engine, cb);
      });
    });

    // Listeners: Select item row / hover pulse on paper-doll
    body.querySelectorAll<HTMLElement>('[data-select-uid]').forEach((row) => {
      row.addEventListener('click', (e) => {
        if ((e.target as HTMLElement).closest('button')) return;
        this.selectedItemUid = row.dataset.selectUid!;
        this.render(backdrop, engine, cb);
      });
      row.addEventListener('mouseenter', () => {
        const it = p.inventory.find((i) => i.uid === row.dataset.selectUid);
        this.hoveredTargetSlots = this.getTargetSlotsForItem(it);
        body.querySelectorAll<HTMLElement>('[data-pd-slot]').forEach((el) => {
          const s = el.dataset.pdSlot as EquipSlot;
          el.classList.toggle('is-target-slot', this.hoveredTargetSlots.includes(s));
        });
      });
      row.addEventListener('mouseleave', () => {
        this.hoveredTargetSlots = [];
        const fallback = this.getTargetSlotsForItem(selectedItem);
        body.querySelectorAll<HTMLElement>('[data-pd-slot]').forEach((el) => {
          const s = el.dataset.pdSlot as EquipSlot;
          el.classList.toggle('is-target-slot', fallback.includes(s));
        });
      });
    });

    // Listeners: Item Actions (Equip, Use, Hotkey, Salvage, Drop)
    body.querySelectorAll<HTMLButtonElement>('[data-equip-uid]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const slot = btn.dataset.equipSlot as EquipSlot | undefined;
        engine.equipItem(btn.dataset.equipUid!, slot);
        cb.onRefresh();
      });
    });
    body.querySelectorAll<HTMLButtonElement>('[data-use-uid]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const uid = btn.dataset.useUid!;
        const it = p.inventory.find((i) => i.uid === uid);
        const tpl = it ? ITEM_TEMPLATES[it.templateId] : undefined;
        if (tpl?.category === 'wand') {
          cb.onClose();
          cb.onRequestTarget(uid, tpl.name);
          return;
        }
        engine.useItem(uid);
        cb.onRefresh();
      });
    });
    body.querySelectorAll<HTMLButtonElement>('[data-hotkey-uid]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const it = p.inventory.find((i) => i.uid === btn.dataset.hotkeyUid);
        if (!it) return;
        const tpl = ITEM_TEMPLATES[it.templateId];
        if (!tpl) return;
        openAssignHotkeyModal(
          engine,
          { kind: 'item', id: it.templateId },
          formatItemName(state, { ...it, quantity: 1 }),
          tpl.spriteKey,
          () => cb.onRefresh(),
        );
      });
    });
    body.querySelectorAll<HTMLButtonElement>('[data-salvage-uid]').forEach((btn) => {
      btn.addEventListener('click', () => {
        engine.salvageItem(btn.dataset.salvageUid!);
        cb.onRefresh();
      });
    });
    body.querySelectorAll<HTMLButtonElement>('[data-drop-uid]').forEach((btn) => {
      btn.addEventListener('click', () => {
        engine.dropItem(btn.dataset.dropUid!);
        cb.onRefresh();
      });
    });
  }

  private renderInspectorCard(engine: GameEngine, selectedItem: ItemInstance | undefined): string {
    const state = engine.state;
    const p = state.player;

    // If slotFilter is active & selected item doesn't fit that slot, show the equipped item in that slot
    if (this.slotFilter && (!selectedItem || !itemMatchesSlot(selectedItem, this.slotFilter))) {
      const eq = p.equipment[this.slotFilter];
      const slotName = EQUIP_SLOT_LABELS[this.slotFilter];
      if (!eq) {
        return `
          <div class="d3-compare-card">
            <div class="muted" style="font-size:0.8rem">
              <strong>${slotName} Slot (Empty)</strong> — Showing carried items that fit ${slotName}.
            </div>
          </div>`;
      }
      const eqTpl = ITEM_TEMPLATES[eq.templateId];
      const url = eqTpl ? getSpriteDataUrl(eqTpl.spriteKey) : '';
      return `
        <div class="d3-compare-card">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:10px">
            <div style="display:flex;align-items:center;gap:8px">
              ${url ? `<img class="item-icon" src="${url}" alt="" />` : ''}
              <div>
                <div style="font-weight:700;color:${RARITY_COLOR[eq.rarity ?? 'common']}">Equipped (${slotName}): ${esc(formatItemName(state, eq))}${eq.runewordName ? ` <span class="usage-badge usage-charges">[${esc(eq.runewordName)}]</span>` : ''}</div>
                <div class="muted" style="font-size:0.74rem">${esc(describeItemStats(state, eq))}</div>
                ${eq.legendaryPowerText ? `<div class="d3-leg-power">★ ${esc(eq.legendaryPowerText)}</div>` : ''}
              </div>
            </div>
            ${
              eq.cursed
                ? '<span class="pill danger">Cursed — Needs Remove Curse</span>'
                : `<button class="btn btn-sm" id="btn-unequip-filtered">Unequip</button>`
            }
          </div>
        </div>
      `;
    }

    if (!selectedItem) return '';
    const tpl = getItemTemplate(selectedItem);
    if (!tpl) return '';
    const selName = formatItemName(state, selectedItem);
    const selUrl = getSpriteDataUrl(tpl.spriteKey);
    const known = isItemKnown(selectedItem, state);

    // Non-gear item (Consumable / Wand / Tome / Treasure)
    const meta = getItemCategoryMeta(selectedItem);
    const effectLine = getItemEffectLine(state, selectedItem);
    if (!tpl.equipSlot) {
      const canUse = tpl.category !== 'treasure';
      const canHotkey = tpl.category !== 'treasure' && tpl.category !== 'tome';
      const boundIdx = p.hotbar.findIndex((b) => b?.kind === 'item' && b.id === selectedItem.templateId);
      return `
        <div class="d3-compare-card">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap">
            <div style="display:flex;align-items:center;gap:10px">
              <img class="item-icon" src="${selUrl}" alt="" />
              <div>
                <div style="font-weight:700;color:${RARITY_COLOR[selectedItem.rarity ?? 'common']}">
                  ${esc(selName)}
                  <span class="usage-badge usage-${meta.usageKind}">${esc(meta.usageBadge)}</span>
                  <span class="slot-chip">${esc(meta.categoryLabel)}</span>
                </div>
                <div class="muted" style="font-size:0.76rem">${esc(effectLine)}</div>
                ${boundIdx >= 0 ? `<div style="font-size:0.72rem;color:#7dd3fc">Currently bound to Hotkey [${boundIdx + 1}]</div>` : ''}
              </div>
            </div>
            <div class="btn-row">
              ${canUse ? `<button class="btn btn-sm btn-primary" data-use-uid="${selectedItem.uid}">${tpl.category === 'wand' ? 'Channel' : tpl.category === 'tome' ? 'Learn' : 'Use'}</button>` : ''}
              ${canHotkey ? `<button class="btn btn-sm" data-hotkey-uid="${selectedItem.uid}">${pxIcon('edit', 13)} Set Hotkey</button>` : ''}
              <button class="btn btn-sm btn-danger" data-drop-uid="${selectedItem.uid}">Drop</button>
            </div>
          </div>
        </div>
      `;
    }

    // Gear item -> 2-column side-by-side comparison!
    const cmp = compareItemToEquipped(p, selectedItem, state, this.slotFilter ?? undefined);
    const eq = cmp?.currentItem;
    const eqTpl = eq ? getItemTemplate(eq) : undefined;
    const eqUrl = eqTpl ? getSpriteDataUrl(eqTpl.spriteKey) : '';
    const isRing = tpl.equipSlot === 'ring';
    const verdictBadge =
      cmp?.verdict === 'upgrade' || cmp?.verdict === 'empty_slot'
        ? `<span class="cmp-badge cmp-up">${pxIcon('upgrade', 11)} ${cmp.slotLabel} Upgrade</span>`
        : cmp?.verdict === 'downgrade'
          ? `<span class="cmp-badge cmp-down">Weaker</span>`
          : cmp?.verdict === 'cursed'
            ? `<span class="cmp-badge cmp-curse">${pxIcon('skull', 11)} Cursed</span>`
            : '';

    return `
      <div class="d3-compare-card rarity-border-${selectedItem.rarity ?? 'common'}">
        <div class="d3-compare-cols">
          <div class="d3-compare-col">
            <div class="d3-compare-eyebrow">Currently Equipped · ${cmp?.slotLabel ?? ''}</div>
            ${
              eq
                ? `<div style="display:flex;align-items:center;gap:8px">
                    ${eqUrl ? `<img class="item-icon" src="${eqUrl}" alt="" />` : ''}
                    <div>
                      <div style="font-weight:700;font-size:0.82rem;color:${RARITY_COLOR[eq.rarity ?? 'common']}">${esc(formatItemName(state, eq))}</div>
                      <div class="muted" style="font-size:0.72rem">${esc(describeItemStats(state, eq))}</div>
                      ${eq.legendaryPowerText ? `<div class="d3-leg-power">★ ${esc(eq.legendaryPowerText)}</div>` : ''}
                    </div>
                  </div>`
                : `<div class="muted" style="font-size:0.78rem;padding:6px 0">Empty ${cmp?.slotLabel ?? ''} slot</div>`
            }
          </div>

          <div class="d3-compare-col">
            <div class="d3-compare-eyebrow" style="display:flex;justify-content:space-between;align-items:center;gap:4px">
              <span>Selected (${RARITY_LABELS[selectedItem.rarity ?? 'common']}) <span class="usage-badge usage-${meta.usageKind}">${esc(meta.usageBadge)}</span></span>
              ${verdictBadge}
            </div>
            <div style="display:flex;align-items:center;gap:8px">
              <img class="item-icon" src="${selUrl}" alt="" />
              <div>
                <div style="font-weight:700;font-size:0.82rem;color:${RARITY_COLOR[selectedItem.rarity ?? 'common']}">${esc(selName)}</div>
                <div class="muted" style="font-size:0.72rem">${esc(effectLine)}</div>
                ${known && selectedItem.legendaryPowerText ? `<div class="d3-leg-power">★ ${esc(selectedItem.legendaryPowerText)}</div>` : ''}
                ${cmp && cmp.statDiffs.length > 0 ? `<div class="cmp-diffs">${cmp.statDiffs.map((s) => `<span class="${s.startsWith('+') ? 'diff-pos' : s.startsWith('-') ? 'diff-neg' : ''}">${esc(s)}</span>`).join(' · ')}</div>` : ''}
              </div>
            </div>
          </div>
        </div>

        <div class="btn-row" style="margin-top:8px;justify-content:flex-end">
          ${
            isRing
              ? `<button class="btn btn-sm btn-primary" data-equip-uid="${selectedItem.uid}" data-equip-slot="ringLeft">Equip L. Ring</button>
                 <button class="btn btn-sm btn-primary" data-equip-uid="${selectedItem.uid}" data-equip-slot="ringRight">Equip R. Ring</button>`
              : `<button class="btn btn-sm btn-primary" data-equip-uid="${selectedItem.uid}">${cmp?.currentItem ? `Swap into ${cmp.slotLabel}` : `Equip ${cmp?.slotLabel ?? ''}`}</button>`
          }
          <button class="btn btn-sm btn-salvage" data-salvage-uid="${selectedItem.uid}">${pxIcon('salvage', 13)} Salvage (+${getSalvageDustValue(selectedItem)}d)</button>
          <button class="btn btn-sm btn-danger" data-drop-uid="${selectedItem.uid}">Drop</button>
        </div>
      </div>
    `;
  }

  private renderInventoryRow(engine: GameEngine, it: ItemInstance): string {
    const state = engine.state;
    const p = state.player;
    const tpl = getItemTemplate(it);
    const url = tpl ? getSpriteDataUrl(tpl.spriteKey) : '';
    const cmp = compareItemToEquipped(p, it, state, this.slotFilter ?? undefined);
    const isSel = this.selectedItemUid === it.uid;
    const rarity = it.rarity ?? 'common';
    const meta = getItemCategoryMeta(it);
    const effectLine = getItemEffectLine(state, it);
    const usageTag = `<span class="usage-badge usage-${meta.usageKind}">${esc(meta.usageBadge)}</span>`;

    let badge = usageTag;
    if (cmp) {
      const slotTag = `<span class="slot-chip">${esc(cmp.slotLabel)}</span>`;
      if (cmp.verdict === 'upgrade' || cmp.verdict === 'empty_slot') {
        badge = `${usageTag} ${slotTag} <span class="cmp-badge cmp-up">${pxIcon('upgrade', 11)} ${cmp.verdict === 'empty_slot' ? 'Fills Slot' : 'Upgrade'}</span>`;
      } else if (cmp.verdict === 'downgrade') {
        badge = `${usageTag} ${slotTag} <span class="cmp-badge cmp-down">Weaker</span>`;
      } else if (cmp.verdict === 'cursed') {
        badge = `${usageTag} ${slotTag} <span class="cmp-badge cmp-curse">${pxIcon('skull', 11)} Cursed</span>`;
      } else {
        badge = `${usageTag} ${slotTag}`;
      }
    } else {
      badge = `${usageTag} <span class="slot-chip">${esc(meta.categoryLabel)}</span>`;
    }

    return `
      <div class="item-row ${isSel ? 'is-selected' : ''} ${cmp && (cmp.verdict === 'upgrade' || cmp.verdict === 'empty_slot') ? 'is-upgrade' : ''} rarity-border-${rarity}"
           data-select-uid="${it.uid}">
        <div class="item-row-left">
          ${url ? `<img class="item-icon" src="${url}" alt="" />` : ''}
          <div>
            <div class="item-name" style="color:${RARITY_COLOR[rarity]}">
              ${rarity === 'legendary' ? pxIcon('sparkle', 13) + ' ' : ''}${esc(formatItemName(state, it))} ${badge}
            </div>
            <div class="item-sub">${esc(effectLine)} <span class="muted">(${engine.getBuyPrice(it)}g)</span></div>
          </div>
        </div>
        <div class="btn-row">
          ${tpl?.equipSlot ? `<button class="btn btn-sm btn-primary" data-equip-uid="${it.uid}" ${this.slotFilter ? `data-equip-slot="${this.slotFilter}"` : ''}>Equip</button>` : ''}
          ${!tpl?.equipSlot && tpl?.category !== 'treasure' ? `<button class="btn btn-sm btn-primary" data-use-uid="${it.uid}">${tpl?.category === 'wand' ? 'Channel' : tpl?.category === 'tome' ? 'Learn' : 'Use'}</button>` : ''}
          ${tpl?.equipSlot ? `<button class="btn btn-sm btn-salvage" data-salvage-uid="${it.uid}" title="Salvage into Rune Dust">${pxIcon('salvage', 12)} +${getSalvageDustValue(it)}d</button>` : ''}
        </div>
      </div>
    `;
  }

  private getFilteredInventory(engine: GameEngine): ItemInstance[] {
    let items = [...engine.state.player.inventory];
    if (this.slotFilter) {
      items = items.filter((it) => itemMatchesSlot(it, this.slotFilter!));
    } else if (this.filter === 'gear') {
      items = items.filter((it) => Boolean(getItemTemplate(it)?.equipSlot));
    } else if (this.filter === 'consumables') {
      items = items.filter((it) => !getItemTemplate(it)?.equipSlot);
    } else if (this.filter === 'upgrades') {
      const upgSet = new Set(getAvailableUpgrades(engine.state).map((u) => u.item.uid));
      items = items.filter((it) => upgSet.has(it.uid));
    }

    const rarityRank: Record<string, number> = {
      legendary: 4,
      epic: 3,
      rare: 2,
      uncommon: 1,
      common: 0,
    };

    items.sort((a, b) => {
      if (this.sortMode === 'type') {
        const ma = getItemCategoryMeta(a);
        const mb = getItemCategoryMeta(b);
        if (ma.groupOrder !== mb.groupOrder) return ma.groupOrder - mb.groupOrder;
        const valDiff = engine.getBuyPrice(b) - engine.getBuyPrice(a);
        if (valDiff !== 0) return valDiff;
      } else if (this.sortMode === 'upgrades') {
        const ca = compareItemToEquipped(engine.state.player, a, engine.state);
        const cb = compareItemToEquipped(engine.state.player, b, engine.state);
        const upScore = (c: ReturnType<typeof compareItemToEquipped>, it: ItemInstance) => {
          if (c?.verdict === 'upgrade' || c?.verdict === 'empty_slot') return 3;
          if (getItemTemplate(it)?.equipSlot) return 2;
          return 1;
        };
        const sd = upScore(cb, b) - upScore(ca, a);
        if (sd !== 0) return sd;
        const valDiff = engine.getBuyPrice(b) - engine.getBuyPrice(a);
        if (valDiff !== 0) return valDiff;
      } else if (this.sortMode === 'value') {
        const valDiff = engine.getBuyPrice(b) - engine.getBuyPrice(a);
        if (valDiff !== 0) return valDiff;
      } else if (this.sortMode === 'rarity') {
        const rd = (rarityRank[b.rarity ?? 'common'] ?? 0) - (rarityRank[a.rarity ?? 'common'] ?? 0);
        if (rd !== 0) return rd;
        const valDiff = engine.getBuyPrice(b) - engine.getBuyPrice(a);
        if (valDiff !== 0) return valDiff;
      }
      return formatItemName(engine.state, a).localeCompare(formatItemName(engine.state, b));
    });

    return items;
  }

  private renderLogTab(body: HTMLElement, engine: GameEngine) {
    body.innerHTML = `
      <div class="item-list">
        ${engine.state.log
          .map(
            (entry) => `
          <div class="log-line ${entry.tone}" style="padding:4px 0;border-bottom:1px solid rgba(255,255,255,0.05);font-size:0.82rem">
            <span class="muted">[T${entry.turn}]</span> ${esc(entry.text)}
          </div>`,
          )
          .join('')}
      </div>
    `;
  }

  private renderSettingsTab(
    body: HTMLElement,
    engine: GameEngine,
    cb: InventorySheetCallbacks,
  ) {
    const { settings } = cb;
    const state = engine.state;
    body.innerHTML = `
      <div class="card" style="display:flex;flex-direction:column;gap:10px">
        <div class="card-title"><span>Touch & Display</span></div>
        <div class="btn-row">
          <button class="btn btn-sm" id="btn-toggle-dpad">On-Screen D-Pad: ${settings.showDpad ? 'ON' : 'OFF'}</button>
          <button class="btn btn-sm" id="btn-flip-hand">Thumb Layout: ${settings.dpadLeftHanded ? 'Left-Handed' : 'Right-Handed'}</button>
        </div>
        <div class="btn-row" style="align-items:center">
          <span class="muted">Map Zoom:</span>
          ${[1, 1.25, 1.5, 2]
            .map(
              (z) =>
                `<button class="btn btn-sm ${settings.zoom === z ? 'btn-primary' : ''}" data-zoom="${z}">${z}×${z === 1.25 ? ' (Rec)' : ''}</button>`,
            )
            .join('')}
        </div>
        <div class="btn-row">
          <button class="btn btn-sm" id="btn-toggle-sfx">SFX: ${settings.sfxEnabled ? 'ON' : 'OFF'}</button>
          <button class="btn btn-sm" id="btn-toggle-music">Ambient Music: ${settings.musicEnabled ? 'ON' : 'OFF'}</button>
        </div>
      </div>

      <div class="card" style="display:flex;flex-direction:column;gap:10px">
        <div class="card-title"><span>Saves & Controls</span></div>
        <div class="btn-row">
          ${
            state.mode === 'classic'
              ? `<button class="btn btn-sm btn-primary" id="btn-save-now">${pxIcon('save', 14)} Save Game</button>`
              : '<span class="muted">Ironman auto-saves every turn.</span>'
          }
          <button class="btn btn-sm" id="btn-export-json">${pxIcon('export', 14)} Export Save JSON</button>
          <button class="btn btn-sm btn-danger" id="btn-quit-title">Return to Title</button>
        </div>
        <div class="muted" style="font-size:0.76rem;line-height:1.4">
          <strong>Desktop Keys:</strong> WASD / Arrows / Numpad / QEZC diagonals · Space/. wait · G pickup · X auto-explore · R rest · I/P Hero & Bag · K Spells · M minimap · 1–6 hotbar.
        </div>
      </div>
    `;

    body.querySelector('#btn-toggle-dpad')?.addEventListener('click', () => {
      settings.showDpad = !settings.showDpad;
      saveSettings(settings);
      cb.onSettingsChanged();
      cb.onRefresh();
    });
    body.querySelector('#btn-flip-hand')?.addEventListener('click', () => {
      settings.dpadLeftHanded = !settings.dpadLeftHanded;
      saveSettings(settings);
      cb.onSettingsChanged();
      cb.onRefresh();
    });
    body.querySelectorAll<HTMLButtonElement>('[data-zoom]').forEach((b) => {
      b.addEventListener('click', () => {
        settings.zoom = Number(b.dataset.zoom);
        saveSettings(settings);
        cb.onSettingsChanged();
        cb.onRefresh();
      });
    });
    body.querySelector('#btn-toggle-sfx')?.addEventListener('click', () => {
      settings.sfxEnabled = !settings.sfxEnabled;
      saveSettings(settings);
      cb.onSettingsChanged();
      cb.onRefresh();
    });
    body.querySelector('#btn-toggle-music')?.addEventListener('click', () => {
      settings.musicEnabled = !settings.musicEnabled;
      saveSettings(settings);
      cb.onSettingsChanged();
      cb.onRefresh();
    });
    body.querySelector('#btn-save-now')?.addEventListener('click', () => {
      saveGameState(engine.state);
      engine.addLog('Expedition saved to local storage.', 'info');
      cb.onRefresh();
    });
    body.querySelector('#btn-export-json')?.addEventListener('click', () => {
      const json = exportSaveJson(engine.state);
      const blob = new Blob([json], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `cotw-${engine.state.player.name.toLowerCase()}-f${engine.state.currentDepth}.json`;
      a.click();
      URL.revokeObjectURL(url);
    });
    body.querySelector('#btn-quit-title')?.addEventListener('click', () => {
      saveGameState(engine.state);
      cb.onClose();
      cb.onQuitToTitle();
    });
  }
}
