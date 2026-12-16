import { SPELLS } from '../game/data/spells';
import type { GameEngine } from '../game/engine';
import type { SpellDef, SpellSchool } from '../game/types';
import { getSpriteDataUrl } from '../render/sprites';
import { esc } from './helpers';
import { openAssignHotkeyModal } from './hotkeyModal';
import { pxIcon, type PixelIconName } from './icons';

const SCHOOL_ORDER: SpellSchool[] = ['healing', 'combat', 'divination', 'movement', 'protection'];

const SCHOOL_META: Record<SpellSchool, { label: string; icon: PixelIconName }> = {
  healing: { label: 'Healing & Restoration', icon: 'sun' },
  combat: { label: 'Offensive Evocation', icon: 'flame' },
  divination: { label: 'Divination & Utility', icon: 'scroll' },
  movement: { label: 'Translocation', icon: 'waygate' },
  protection: { label: 'Warding & Defense', icon: 'shield' },
};

function getSpellEffectSummary(sp: SpellDef, spellPower: number): string {
  const estPower = Math.round(sp.powerBase + spellPower * sp.powerPerInt);
  if (sp.school === 'combat') {
    return `Deals ~${estPower} ${sp.damageType ?? 'arcane'} dmg`;
  }
  if (sp.id === 'minor_heal' || sp.id === 'greater_heal' || sp.id === 'cure_affliction') {
    return `Restores ~${estPower} HP`;
  }
  if (sp.id === 'shield_of_tyr') {
    return `+${Math.max(4, estPower)} AC (18t)`;
  }
  if (sp.id === 'elemental_ward') {
    return `+${Math.min(60, estPower)}% All Resists (20t)`;
  }
  return 'Utility Cast';
}

export class SpellSheet {
  render(
    backdrop: HTMLElement,
    engine: GameEngine,
    onClose: () => void,
    onRefresh: () => void,
    onRequestSpellTarget: (spellId: string, name: string) => void,
  ) {
    const p = engine.state.player;
    const d = engine.getDerived();
    const known = p.knownSpells.map((id) => SPELLS[id]).filter(Boolean);

    backdrop.className = 'sheet-backdrop';
    backdrop.innerHTML = `
      <div class="sheet-panel">
        <div class="sheet-header">
          <div>
            <h2>${pxIcon('sparkle', 17)} Runic Grimoire</h2>
            <div class="muted" style="font-size:0.75rem">Mana: ${p.mp}/${p.maxMp} MP · Spell Power +${d.spellPower} · ${known.length} Spells Known</div>
          </div>
          <button class="btn btn-sm" id="btn-close-spells">${pxIcon('close')}</button>
        </div>
        <div class="sheet-body" id="spell-body">
          ${
            known.length === 0
              ? '<div class="muted">You do not know any spells yet. Purchase Spell Tomes from Mimir’s Runehall!</div>'
              : SCHOOL_ORDER.map((school) => {
                  const list = known.filter((s) => s.school === school);
                  if (list.length === 0) return '';
                  const meta = SCHOOL_META[school];
                  return `
                    <div class="card-title" style="margin-top:6px">
                      <span>${pxIcon(meta.icon, 14)} ${meta.label}</span>
                    </div>
                    <div class="item-list">
                      ${list
                        .map((sp) => {
                          const boundSlot = p.hotbar.findIndex((b) => b?.kind === 'spell' && b.id === sp.id);
                          const url = getSpriteDataUrl(sp.iconKey);
                          const targetLabel =
                            sp.targetType === 'self'
                              ? 'Self Cast'
                              : sp.targetType === 'area'
                                ? `Area · Rad ${sp.radius ?? 2} · Rng ${sp.range}`
                                : `Bolt/Tile · Rng ${sp.range}`;
                          const effText = getSpellEffectSummary(sp, d.spellPower);
                          return `
                        <div class="item-row">
                          <div class="item-row-left">
                            ${url ? `<img class="item-icon" src="${url}" alt="" />` : ''}
                            <div>
                              <div class="item-name">
                                ${esc(sp.name)}
                                <span class="usage-badge usage-learn">${sp.manaCost} MP</span>
                                <span class="slot-chip">${targetLabel}</span>
                              </div>
                              <div class="item-sub" style="color:var(--gold-bright)">${esc(effText)}</div>
                              <div class="item-sub">${esc(sp.description)}</div>
                            </div>
                          </div>
                          <div class="btn-row">
                            <button class="btn btn-sm" data-hotkey-sp="${sp.id}">
                              ${pxIcon('edit', 13)} ${boundSlot >= 0 ? `[${boundSlot + 1}]` : 'Hotkey'}
                            </button>
                            <button class="btn btn-sm btn-primary" ${p.mp < sp.manaCost ? 'disabled' : ''} data-cast="${sp.id}">Cast</button>
                          </div>
                        </div>`;
                        })
                        .join('')}
                    </div>
                  `;
                }).join('')
          }
        </div>
      </div>
    `;

    backdrop.onclick = (e) => {
      if (e.target === backdrop) onClose();
    };
    backdrop.querySelector('#btn-close-spells')?.addEventListener('click', onClose);

    backdrop.querySelectorAll<HTMLButtonElement>('[data-cast]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const spId = btn.dataset.cast!;
        const sp = SPELLS[spId];
        if (!sp) return;
        if (sp.targetType === 'self') {
          engine.castSpell(spId);
          onClose();
          onRefresh();
        } else {
          onClose();
          onRequestSpellTarget(spId, sp.name);
        }
      });
    });

    backdrop.querySelectorAll<HTMLButtonElement>('[data-hotkey-sp]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const spId = btn.dataset.hotkeySp!;
        const sp = SPELLS[spId];
        if (!sp) return;
        openAssignHotkeyModal(engine, { kind: 'spell', id: spId }, sp.name, sp.iconKey, onRefresh);
      });
    });
  }
}
