import { ITEM_TEMPLATES } from '../game/data/items';
import { SPELLS } from '../game/data/spells';
import type { GameEngine } from '../game/engine';
import { formatItemName, getHotbarBindingInfo, esc } from './helpers';
import type { HotbarBinding } from '../game/types';
import { getSpriteDataUrl } from '../render/sprites';
import { pxIcon } from './icons';

function makeOverlay(): HTMLElement {
  const existing = document.getElementById('hotkey-modal-root');
  if (existing) existing.remove();
  const root = document.createElement('div');
  root.id = 'hotkey-modal-root';
  root.className = 'hotkey-modal-backdrop';
  document.body.appendChild(root);
  return root;
}

export function openAssignHotkeyModal(
  engine: GameEngine,
  binding: HotbarBinding,
  label: string,
  iconSpriteKey: string,
  onDone: () => void,
) {
  const root = makeOverlay();
  const close = () => {
    root.remove();
  };

  const renderSlotRow = (idx: number) => {
    const existing = engine.state.player.hotbar[idx];
    const info = getHotbarBindingInfo(engine, existing);
    const sameAlready = existing && existing.kind === binding.kind && existing.id === binding.id;
    const iconUrl = info.spriteKey ? getSpriteDataUrl(info.spriteKey) : '';

    return `
      <button class="hk-slot-choice ${sameAlready ? 'is-same' : ''}" data-hk-pick="${idx}">
        <span class="hk-num">[${idx + 1}]</span>
        <span class="hk-slot-icon">
          ${iconUrl ? `<img src="${iconUrl}" alt="" />` : '<span class="muted">＋</span>'}
        </span>
        <span class="hk-slot-text">
          <strong>${existing ? `Replace: ${esc(info.label)}` : 'Empty Hotkey Slot'}</strong>
          <small class="muted">${sameAlready ? 'Already assigned here' : existing ? `Will sub out ${esc(info.label)}` : 'Assign with no replacement'}</small>
        </span>
        <span class="hk-action-pill">${sameAlready ? 'Keep' : existing ? 'Sub Out' : 'Bind'}</span>
      </button>
    `;
  };

  const newIconUrl = getSpriteDataUrl(iconSpriteKey);
  root.innerHTML = `
    <div class="hotkey-modal-card">
      <div class="sheet-header" style="padding:10px 12px">
        <div style="display:flex;align-items:center;gap:10px">
          ${newIconUrl ? `<img class="item-icon" src="${newIconUrl}" alt="" />` : ''}
          <div>
            <h3 style="margin:0;font-size:1rem">Bind Hotkey: ${esc(label)}</h3>
            <div class="muted" style="font-size:0.74rem">Tap a hotbar key [1]–[6] to assign or sub out what’s currently in it</div>
          </div>
        </div>
        <button class="btn btn-sm" id="hk-close">${pxIcon('close')}</button>
      </div>
      <div class="hk-slot-list">
        ${[0, 1, 2, 3, 4, 5].map((i) => renderSlotRow(i)).join('')}
      </div>
    </div>
  `;

  root.addEventListener('click', (e) => {
    if (e.target === root) close();
  });
  root.querySelector('#hk-close')?.addEventListener('click', close);
  root.querySelectorAll<HTMLButtonElement>('[data-hk-pick]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const idx = Number(btn.dataset.hkPick);
      engine.state.player.hotbar[idx] = { ...binding };
      engine.addLog(`Bound ${label} → Hotkey [${idx + 1}].`, 'info');
      close();
      onDone();
    });
  });
}

export function openHotbarSlotPickerModal(
  engine: GameEngine,
  initialSlotIndex: number,
  onDone: () => void,
) {
  const root = makeOverlay();
  let selectedSlot = Math.max(0, Math.min(5, initialSlotIndex));

  const close = () => {
    root.remove();
  };

  const render = () => {
    const p = engine.state.player;
    const current = p.hotbar[selectedSlot];
    const currentInfo = getHotbarBindingInfo(engine, current);

    // Collect distinct usable inventory consumables/wands/tomes by templateId
    const seenTemplates = new Set<string>();
    const usableItems: Array<{ templateId: string; label: string; spriteKey: string; qty: number }> = [];
    for (const item of p.inventory) {
      const tpl = ITEM_TEMPLATES[item.templateId];
      if (!tpl || tpl.equipSlot || tpl.category === 'treasure') continue;
      if (seenTemplates.has(item.templateId)) continue;
      seenTemplates.add(item.templateId);
      const totalQty = p.inventory
        .filter((i) => i.templateId === item.templateId)
        .reduce((acc, i) => acc + (i.charges !== undefined ? i.charges : i.quantity), 0);
      usableItems.push({
        templateId: item.templateId,
        label: formatItemName(engine.state, { ...item, quantity: 1 }),
        spriteKey: tpl.spriteKey,
        qty: totalQty,
      });
    }

    root.innerHTML = `
      <div class="hotkey-modal-card hotkey-modal-wide">
        <div class="sheet-header" style="padding:10px 12px">
          <div>
            <h3 style="margin:0;font-size:1rem">Customize Action Hotbar</h3>
            <div class="muted" style="font-size:0.74rem">Pick a slot [1]–[6], then tap any spell or usable item to equip or sub out</div>
          </div>
          <button class="btn btn-sm" id="hk-close">${pxIcon('close')}</button>
        </div>

        <div class="hk-strip">
          ${[0, 1, 2, 3, 4, 5]
            .map((i) => {
              const info = getHotbarBindingInfo(engine, p.hotbar[i]);
              const url = info.spriteKey ? getSpriteDataUrl(info.spriteKey) : '';
              return `
                <button class="hk-strip-btn ${i === selectedSlot ? 'active' : ''}" data-hk-tab="${i}">
                  <span class="hk-num">[${i + 1}]</span>
                  ${url ? `<img src="${url}" alt="" />` : '<span class="muted">Empty</span>'}
                  <span class="hk-strip-name">${esc(info.empty ? 'Empty' : info.label)}</span>
                </button>
              `;
            })
            .join('')}
        </div>

        <div class="hk-current-banner">
          <span>Slot [${selectedSlot + 1}]: <strong>${esc(currentInfo.label)}</strong></span>
          ${
            current
              ? `<button class="btn btn-sm btn-danger" id="hk-clear-slot">Clear Slot [${selectedSlot + 1}]</button>`
              : '<span class="muted" style="font-size:0.74rem">Empty</span>'
          }
        </div>

        <div class="hk-picker-scroll">
          <div class="hk-section-title">Known Spells</div>
          <div class="hk-candidate-grid">
            ${p.knownSpells
              .map((sid) => {
                const sp = SPELLS[sid];
                if (!sp) return '';
                const url = getSpriteDataUrl(sp.iconKey);
                const isEquippedHere = current?.kind === 'spell' && current.id === sid;
                return `
                  <button class="hk-cand-btn ${isEquippedHere ? 'active' : ''}" data-bind-kind="spell" data-bind-id="${sid}">
                    <img src="${url}" alt="" />
                    <div>
                      <div style="font-weight:700;font-size:0.8rem">${esc(sp.name)}</div>
                      <div class="muted" style="font-size:0.7rem">${sp.manaCost} MP · ${sp.targetType}</div>
                    </div>
                  </button>
                `;
              })
              .join('')}
          </div>

          <div class="hk-section-title" style="margin-top:10px">Usable Items & Scrolls in Bag</div>
          ${
            usableItems.length === 0
              ? '<div class="muted" style="font-size:0.78rem;padding:6px">No potions, scrolls, food, or wands currently carried.</div>'
              : `<div class="hk-candidate-grid">
                  ${usableItems
                    .map((it) => {
                      const url = getSpriteDataUrl(it.spriteKey);
                      const isEquippedHere = current?.kind === 'item' && current.id === it.templateId;
                      return `
                        <button class="hk-cand-btn ${isEquippedHere ? 'active' : ''}" data-bind-kind="item" data-bind-id="${it.templateId}">
                          <img src="${url}" alt="" />
                          <div>
                            <div style="font-weight:700;font-size:0.8rem">${esc(it.label)}</div>
                            <div class="muted" style="font-size:0.7rem">×${it.qty} carried</div>
                          </div>
                        </button>
                      `;
                    })
                    .join('')}
                </div>`
          }
        </div>
      </div>
    `;

    root.onclick = (e) => {
      if (e.target === root) close();
    };
    root.querySelector('#hk-close')?.addEventListener('click', close);
    root.querySelectorAll<HTMLButtonElement>('[data-hk-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        selectedSlot = Number(btn.dataset.hkTab);
        render();
      });
    });
    root.querySelector('#hk-clear-slot')?.addEventListener('click', () => {
      engine.state.player.hotbar[selectedSlot] = null;
      engine.addLog(`Cleared Hotkey [${selectedSlot + 1}].`, 'info');
      onDone();
      render();
    });
    root.querySelectorAll<HTMLButtonElement>('[data-bind-kind]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const kind = btn.dataset.bindKind as 'spell' | 'item';
        const id = btn.dataset.bindId!;
        const label = kind === 'spell' ? SPELLS[id]?.name ?? id : ITEM_TEMPLATES[id]?.name ?? id;
        engine.state.player.hotbar[selectedSlot] = { kind, id };
        engine.addLog(`Bound ${label} → Hotkey [${selectedSlot + 1}].`, 'info');
        onDone();
        close();
      });
    });
  };

  render();
}
