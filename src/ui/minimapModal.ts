import type { GameEngine } from '../game/engine';
import { isWalkableTile } from '../game/fov';
import { calculateScore, listSaveSlots, loadSaveById } from '../game/storage';
import { esc } from './helpers';
import { pxIcon } from './icons';

export function renderMinimapModal(
  backdrop: HTMLElement,
  engine: GameEngine,
  onClose: () => void,
) {
  const level = engine.currentLevel;
  const p = engine.state.player;

  backdrop.className = 'sheet-backdrop center-modal';
  backdrop.innerHTML = `
    <div class="sheet-panel">
      <div class="sheet-header">
        <h2>Floor ${level.depth} Map</h2>
        <button class="btn btn-sm" id="btn-close-map">${pxIcon('close')}</button>
      </div>
      <div class="sheet-body" style="align-items:center">
        <canvas id="minimap-canvas" style="border:1px solid var(--border-subtle);border-radius:8px;max-width:100%"></canvas>
        <div class="muted" style="font-size:0.76rem">
          Gold = You · Cyan = Waygate / Stairs Up · Orange = Stairs Down · Red = Visible Foe · Yellow = Loot
        </div>
      </div>
    </div>
  `;

  backdrop.addEventListener('click', (e) => {
    if (e.target === backdrop) onClose();
  });
  backdrop.querySelector('#btn-close-map')?.addEventListener('click', onClose);

  const canvas = backdrop.querySelector('#minimap-canvas') as HTMLCanvasElement;
  const scale = 7;
  canvas.width = level.width * scale;
  canvas.height = level.height * scale;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#090d14';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  for (let y = 0; y < level.height; y++) {
    for (let x = 0; x < level.width; x++) {
      const idx = y * level.width + x;
      if (!level.explored[idx]) continue;
      const t = level.tiles[idx];
      if (t === 'stairs_down') ctx.fillStyle = '#fb923c';
      else if (t === 'stairs_up' || t === 'waygate') ctx.fillStyle = '#38bdf8';
      else if (t.startsWith('shop_')) ctx.fillStyle = '#a78bfa';
      else if (!isWalkableTile(t)) ctx.fillStyle = '#334155';
      else ctx.fillStyle = level.visible[idx] ? '#64748b' : '#3f4959';
      ctx.fillRect(x * scale, y * scale, scale - 1, scale - 1);
    }
  }

  for (const g of level.groundItems) {
    if (!level.explored[g.y * level.width + g.x]) continue;
    ctx.fillStyle = '#facc15';
    ctx.fillRect(g.x * scale + 1, g.y * scale + 1, scale - 2, scale - 2);
  }
  for (const m of level.monsters) {
    if (!level.visible[m.y * level.width + m.x]) continue;
    ctx.fillStyle = '#ef4444';
    ctx.fillRect(m.x * scale + 1, m.y * scale + 1, scale - 2, scale - 2);
  }
  ctx.fillStyle = '#fde047';
  ctx.fillRect(p.x * scale, p.y * scale, scale, scale);
}

export function renderDeathModal(
  backdrop: HTMLElement,
  engine: GameEngine,
  onRevive: () => void,
  onReloadLatest: (state: ReturnType<typeof loadSaveById>) => void,
  onRetireToTitle: () => void,
) {
  const st = engine.state;
  const p = st.player;
  const score = calculateScore(st);
  const classicSaved = st.mode === 'classic' ? listSaveSlots().find((s) => s.saveId === st.saveId) : null;

  backdrop.className = 'sheet-backdrop center-modal';
  backdrop.innerHTML = `
    <div class="sheet-panel">
      <div class="sheet-header">
        <h2 style="color:#f87171">Valhalla Calls — Hero Fallen</h2>
      </div>
      <div class="sheet-body">
        <div class="card">
          <div style="font-weight:700;font-size:1.05rem;color:var(--gold-bright)">${esc(p.name)} (Level ${p.level})</div>
          <div class="muted" style="margin-top:4px">${esc(st.deathCause ?? 'Slain in the depths')}</div>
          <div style="margin-top:10px;display:grid;grid-template-columns:1fr 1fr;gap:6px;font-size:0.86rem">
            <div><strong>Deepest Floor:</strong> ${p.deepestFloor}</div>
            <div><strong>Foes Slain:</strong> ${p.kills}</div>
            <div><strong>Bosses Slain:</strong> ${p.bossesSlain.length}</div>
            <div><strong>Final Score:</strong> ${score}</div>
          </div>
        </div>

        ${
          st.mode === 'classic'
            ? `<div class="muted">Classic Mode: Valkyries can bear you back to Skaldheim's Temple of Tyr (25% purse recovery fee), or you may reload your last save.</div>
               <div class="btn-row">
                 <button class="btn btn-primary" id="btn-revive-temple">${pxIcon('sun')} Revive at Temple (−25% gold)</button>
                 ${classicSaved ? `<button class="btn" id="btn-reload-save">${pxIcon('reload')} Reload Last Save</button>` : ''}
                 <button class="btn btn-danger" id="btn-retire">Record & Return to Title</button>
               </div>`
            : `<div class="muted">Ironman Mode: Your auto-save has been erased, and your legend has been inscribed in the Hall of Heroes.</div>
               <div class="btn-row">
                 <button class="btn btn-primary" id="btn-retire">Return to Title Screen</button>
               </div>`
        }
      </div>
    </div>
  `;

  backdrop.querySelector('#btn-revive-temple')?.addEventListener('click', onRevive);
  backdrop.querySelector('#btn-reload-save')?.addEventListener('click', () => {
    if (classicSaved) onReloadLatest(loadSaveById(classicSaved.saveId));
  });
  backdrop.querySelector('#btn-retire')?.addEventListener('click', onRetireToTitle);
}
