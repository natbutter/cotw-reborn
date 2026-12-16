import { getBiomeForDepth } from '../game/data/biomes';
import { MONSTER_TEMPLATES } from '../game/data/monsters';
import type { GameEngine } from '../game/engine';
import { getSpriteDataUrl } from '../render/sprites';
import { esc } from './helpers';
import { pxIcon } from './icons';

export function renderAutoGrindModal(
  backdrop: HTMLElement,
  engine: GameEngine,
  onClose: () => void,
  onRefresh: () => void,
) {
  const p = engine.state.player;
  const c = p.companion;
  const petName = engine.getCompanionName();
  const petUrl = getSpriteDataUrl(c.kind === 'raven' ? 'pet_raven' : 'pet_wolf');
  const maxFloor = Math.max(1, p.deepestFloor || 1);
  const b = p.bounty;
  const bountyBiome = b ? MONSTER_TEMPLATES[b.targetTemplateId]?.biome : undefined;

  let statusHtml = '';
  let canDispatch = false;
  if (!c.active) {
    statusHtml = `<span class="risk-badge risk-moderate">Dismissed — Summon in Hero & Bag to send out</span>`;
  } else if (c.koTurns > 0) {
    statusHtml = `<span class="risk-badge risk-deadly">${pxIcon('skull', 12)} Knocked Out (${c.koTurns}t remaining · Heal at Temple for 40g)</span>`;
  } else if (c.grindExpedition) {
    statusHtml = `<span class="risk-badge risk-moderate">${pxIcon('compass', 12)} Grinding Floor ${c.grindExpedition.targetDepth} (${c.grindExpedition.turnsRemaining}/${c.grindExpedition.totalTurns}t left)</span>`;
  } else if (c.bountyCourierTurns > 0) {
    statusHtml = `<span class="risk-badge risk-safe">${pxIcon('scroll', 12)} Delivering Bounty (${c.bountyCourierTurns}t left)</span>`;
    canDispatch = true;
  } else {
    statusHtml = `<span class="risk-badge risk-safe">Ready to Hunt</span>`;
    canDispatch = true;
  }

  const floorRows: string[] = [];
  for (let d = 1; d <= maxFloor; d++) {
    const biome = getBiomeForDepth(d);
    const evalRes = engine.evaluateGrindRisk(d);
    const matchesBounty = Boolean(b && !b.completed && bountyBiome === biome.id);
    floorRows.push(`
      <div class="item-row">
        <div class="item-row-left">
          <div style="min-width:0">
            <div class="item-name">
              Floor ${d} — ${esc(biome.name)}
              <span class="risk-badge risk-${evalRes.riskTier}">${evalRes.riskTier.toUpperCase()} · ${Math.round(evalRes.koChance * 100)}% KO Risk</span>
              ${matchesBounty ? `<span class="cmp-badge cmp-up">Bounty Match</span>` : ''}
            </div>
            <div class="item-sub">
              ${evalRes.turns} turns · Est. +${evalRes.estGold[0]}–${evalRes.estGold[1]}g · +${evalRes.estXp[0]}–${evalRes.estXp[1]} XP · +${evalRes.estDust[0]}–${evalRes.estDust[1]} Dust · 1–2 Items
            </div>
          </div>
        </div>
        <button class="btn btn-sm ${evalRes.riskTier === 'deadly' || evalRes.riskTier === 'risky' ? 'btn-danger' : 'btn-primary'}"
                data-grind-floor="${d}"
                ${!canDispatch ? 'disabled' : ''}>
          Send Pet
        </button>
      </div>
    `);
  }

  backdrop.className = 'sheet-backdrop center-modal';
  backdrop.innerHTML = `
    <div class="sheet-panel sheet-panel-wide">
      <div class="sheet-header">
        <div style="display:flex;align-items:center;gap:10px">
          <img class="pixel-img" src="${petUrl}" alt="" style="width:36px;height:36px"/>
          <div>
            <h2>${pxIcon('sword', 16)} Companion Auto-Grind</h2>
            <div class="muted" style="font-size:0.75rem">${esc(petName)} hunts autonomously while you explore — higher floors yield richer loot but risk Knockout!</div>
          </div>
        </div>
        <button class="btn btn-sm" id="btn-close-grind">${pxIcon('close')}</button>
      </div>
      <div class="sheet-body">
        <div class="card" style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;padding:9px 11px">
          <div>
            <strong>${esc(petName)} (${c.kind === 'raven' ? 'Huginn Raven' : 'Fenrir-Kin Wolf'})</strong>
            <div style="margin-top:4px">${statusHtml}</div>
          </div>
          <div class="btn-row">
            <button class="btn btn-sm ${c.kind === 'raven' ? 'btn-primary' : ''}" data-gcomp="raven">${pxIcon('raven', 13)} Raven</button>
            <button class="btn btn-sm ${c.kind === 'wolf' ? 'btn-primary' : ''}" data-gcomp="wolf">${pxIcon('wolf', 13)} Wolf</button>
          </div>
        </div>

        <div class="muted" style="font-size:0.76rem">
          Warning: If overwhelmed on a risky/deadly floor, ${esc(petName)} is Knocked Out for 16–35 turns (or heal early at Tyr’s Temple for 40g).
        </div>

        <div class="item-list">
          ${floorRows.reverse().join('')}
        </div>
      </div>
    </div>
  `;

  backdrop.onclick = (e) => {
    if (e.target === backdrop) onClose();
  };
  backdrop.querySelector('#btn-close-grind')?.addEventListener('click', onClose);
  backdrop.querySelectorAll<HTMLButtonElement>('[data-gcomp]').forEach((b) => {
    b.addEventListener('click', () => {
      engine.setCompanion(b.dataset.gcomp as 'raven' | 'wolf', true);
      onRefresh();
    });
  });
  backdrop.querySelectorAll<HTMLButtonElement>('[data-grind-floor]').forEach((b) => {
    b.addEventListener('click', () => {
      const floor = Number(b.dataset.grindFloor);
      if (engine.startCompanionAutoGrind(floor)) {
        onClose();
        onRefresh();
      }
    });
  });
}
