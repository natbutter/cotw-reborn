import { ITEM_TEMPLATES } from '../game/data/items';
import { MONSTER_TEMPLATES } from '../game/data/monsters';
import {
  BARGAIN_EVENTS,
  BOONS,
  getSagaMultiplier,
  RUNE_DEFS,
} from '../game/data/saga';
import type { GameEngine } from '../game/engine';
import type { BoonId, RuneId } from '../game/types';
import { getSpriteDataUrl } from '../render/sprites';
import { esc } from './helpers';
import { pxIcon } from './icons';

export function renderBoonModal(
  backdrop: HTMLElement,
  engine: GameEngine,
  onClose: () => void,
  onRefresh: () => void,
) {
  const p = engine.state.player;
  const choices = p.pendingBoonChoices ?? [];
  backdrop.className = 'sheet-backdrop center-modal';

  backdrop.innerHTML = `
    <div class="sheet-panel sheet-panel-wide">
      <div class="sheet-header">
        <div>
          <h2>${pxIcon('crown', 16)} Aesir Boon — Choose a Blessing</h2>
          <div class="muted" style="font-size:0.75rem">Forge build-defining god synergies. Unlock Duo Boons by mixing 2 Gods!</div>
        </div>
        <button class="btn btn-sm" id="btn-boon-defer">${pxIcon('close')}</button>
      </div>
      <div class="sheet-body" style="display:flex;flex-direction:column;gap:12px">
        ${
          choices.length === 0
            ? '<div class="muted">No blessings currently offered.</div>'
            : `<div class="boon-grid">
                ${choices
                  .map((bid) => {
                    const b = BOONS[bid];
                    return `
                      <button class="boon-card god-${b.god}" data-pick-boon="${b.id}">
                        <div class="boon-god-tag">${esc(b.godLabel)}</div>
                        <div class="boon-name">${esc(b.name)}</div>
                        <div class="boon-desc">${esc(b.summary)}</div>
                        <div class="boon-cta">Claim Blessing →</div>
                      </button>
                    `;
                  })
                  .join('')}
              </div>`
        }
      </div>
    </div>
  `;

  backdrop.addEventListener('click', (e) => {
    if (e.target === backdrop) {
      engine.deferBoonChoices();
      onClose();
    }
  });
  backdrop.querySelector('#btn-boon-defer')?.addEventListener('click', () => {
    engine.deferBoonChoices();
    onClose();
  });
  backdrop.querySelectorAll<HTMLButtonElement>('[data-pick-boon]').forEach((btn) => {
    btn.addEventListener('click', () => {
      engine.pickBoon(btn.dataset.pickBoon as BoonId);
      onClose();
      onRefresh();
    });
  });
}

export function renderBargainModal(
  backdrop: HTMLElement,
  engine: GameEngine,
  onClose: () => void,
  onRefresh: () => void,
) {
  const evId = engine.state.player.pendingBargainId;
  const ev = evId ? BARGAIN_EVENTS[evId] : undefined;
  backdrop.className = 'sheet-backdrop center-modal';

  backdrop.innerHTML = `
    <div class="sheet-panel">
      <div class="sheet-header">
        <div>
          <h2>${pxIcon('flame', 16)} ${esc(ev?.title ?? 'Loki’s Bargain Altar')}</h2>
          <div class="muted" style="font-size:0.75rem">Ancient Altar · High Risk, High Glory</div>
        </div>
        <button class="btn btn-sm" id="btn-bargain-leave">${pxIcon('close')}</button>
      </div>
      <div class="sheet-body" style="display:flex;flex-direction:column;gap:12px">
        ${
          ev
            ? `<div class="card" style="line-height:1.45;color:var(--parchment)">${esc(ev.lore)}</div>
               <div style="display:flex;flex-direction:column;gap:8px">
                 ${ev.choices
                   .map(
                     (c, idx) => `
                   <button class="bargain-choice" data-bargain-choice="${idx}">
                     <div style="font-weight:700;color:var(--gold-bright)">${esc(c.label)}</div>
                     <div class="muted" style="font-size:0.76rem">${esc(c.hint)}</div>
                   </button>`,
                   )
                   .join('')}
               </div>`
            : '<div class="muted">The altar’s flames have faded.</div>'
        }
      </div>
    </div>
  `;

  const finishClose = () => {
    engine.state.player.pendingBargainId = undefined;
    onClose();
  };
  backdrop.addEventListener('click', (e) => {
    if (e.target === backdrop) finishClose();
  });
  backdrop.querySelector('#btn-bargain-leave')?.addEventListener('click', finishClose);
  backdrop.querySelectorAll<HTMLButtonElement>('[data-bargain-choice]').forEach((btn) => {
    btn.addEventListener('click', () => {
      engine.resolveBargainChoice(Number(btn.dataset.bargainChoice));
      onClose();
      onRefresh();
    });
  });
}

export function renderChronicleModal(
  backdrop: HTMLElement,
  engine: GameEngine,
  onClose: () => void,
) {
  const p = engine.state.player;
  const mult = getSagaMultiplier(p.sagaStreak);
  const allMobs = Object.values(MONSTER_TEMPLATES);
  const totalItems = Object.keys(ITEM_TEMPLATES).length;
  const runeIds = Object.keys(RUNE_DEFS) as RuneId[];

  backdrop.className = 'sheet-backdrop';
  backdrop.innerHTML = `
    <div class="sheet-panel sheet-panel-wide">
      <div class="sheet-header">
        <div>
          <h2>${pxIcon('scroll', 16)} Skald’s Chronicle & Codex</h2>
          <div class="muted" style="font-size:0.75rem">
            Streak: ${p.sagaStreak} (×${mult.toFixed(2)} Yield) · Boons: ${p.boons.length} · Discovered Items: ${p.discoveredItems.length}/${totalItems}
          </div>
        </div>
        <button class="btn btn-sm" id="btn-close-chronicle">${pxIcon('close')}</button>
      </div>
      <div class="sheet-body" style="display:flex;flex-direction:column;gap:14px">
        <div class="card">
          <div class="card-title"><span>${pxIcon('crown', 14)} Active Aesir Boons (${p.boons.length})</span></div>
          ${
            p.boons.length === 0
              ? '<div class="muted" style="font-size:0.78rem">Pray at Dungeon Shrines or defeat Bosses to claim Aesir Boons.</div>'
              : `<div class="boon-grid">
                  ${p.boons
                    .map((bid) => {
                      const b = BOONS[bid];
                      return `
                        <div class="boon-card god-${b.god}" style="cursor:default">
                          <div class="boon-god-tag">${esc(b.godLabel)}</div>
                          <div class="boon-name">${esc(b.name)}</div>
                          <div class="boon-desc">${esc(b.summary)}</div>
                        </div>`;
                    })
                    .join('')}
                </div>`
          }
        </div>

        <div class="card">
          <div class="card-title"><span>Elder Futhark Rune Pouch</span></div>
          <div class="chronicle-grid">
            ${runeIds
              .map((rid) => {
                const r = RUNE_DEFS[rid];
                const cnt = p.runes[rid] ?? 0;
                return `
                  <div class="d3-attr-chip" style="justify-content:space-between;opacity:${cnt > 0 ? 1 : 0.48}">
                    <span><strong>${r.glyph} ${r.name}</strong></span>
                    <span class="pill">×${cnt}</span>
                  </div>`;
              })
              .join('')}
          </div>
        </div>

        <div class="card">
          <div class="card-title"><span>Bestiary Mastery (5+ Slain = +10% Damage vs Species)</span></div>
          <div class="chronicle-grid">
            ${allMobs
              .map((m) => {
                const k = p.bestiaryKills[m.id] ?? 0;
                const mastered = k >= 5;
                return `
                  <div class="d3-attr-chip" style="gap:8px;opacity:${k > 0 ? 1 : 0.42}">
                    <img class="pixel-img" src="${getSpriteDataUrl(m.spriteKey)}" style="width:24px;height:24px" alt="" />
                    <div style="min-width:0;flex:1">
                      <div style="font-size:0.76rem;font-weight:700;color:${mastered ? '#fbbf24' : 'var(--parchment)'}">${esc(m.name)}</div>
                      <div class="muted" style="font-size:0.68rem">${k} slain ${mastered ? '· ★ +10% DMG' : k > 0 ? `(${5 - k} to mastery)` : ''}</div>
                    </div>
                  </div>`;
              })
              .join('')}
          </div>
        </div>
      </div>
    </div>
  `;

  backdrop.addEventListener('click', (e) => {
    if (e.target === backdrop) onClose();
  });
  backdrop.querySelector('#btn-close-chronicle')?.addEventListener('click', onClose);
}
