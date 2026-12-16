import { SoundEngine } from '../audio/sound';
import { getBiomeForDepth } from '../game/data/biomes';
import { ITEM_TEMPLATES } from '../game/data/items';
import { ARCHETYPE_PRESETS } from '../game/data/presets';
import { getSagaMultiplier } from '../game/data/saga';
import { SPELLS } from '../game/data/spells';
import { GameEngine } from '../game/engine';
import {
  findConsumableByTemplate,
  getAvailableUpgrades,
  getMaxInventorySlots,
  getUsedInventorySlots,
} from '../game/inventory';
import { isFloorFullyExplored } from '../game/pathfinding';
import {
  deleteIronmanSave,
  loadSettings,
  recordHallOfHeroes,
  saveGameState,
  saveSettings,
} from '../game/storage';
import type { GameSettings, ShopId } from '../game/types';
import { CanvasRenderer } from '../render/canvasRenderer';
import { getSpriteDataUrl, onSpriteAtlasReady } from '../render/sprites';
import { esc, SHOP_META } from './helpers';
import { renderAutoGrindModal } from './grindModal';
import { openHotbarSlotPickerModal } from './hotkeyModal';
import { pxIcon } from './icons';
import { InventorySheet } from './inventorySheet';
import { renderDeathModal, renderMinimapModal } from './minimapModal';
import { renderBargainModal, renderBoonModal, renderChronicleModal } from './sagaModals';
import { renderWaygateModal, ShopSheet } from './shopSheet';
import { SpellSheet } from './spellSheet';
import { TitleScreen } from './titleScreen';

type ModalKind =
  | { type: 'none' }
  | { type: 'inventory'; tab?: 'hero' | 'log' | 'settings' }
  | { type: 'spells' }
  | { type: 'shop'; shopId: ShopId }
  | { type: 'waygate' }
  | { type: 'minimap' }
  | { type: 'grind' }
  | { type: 'boon' }
  | { type: 'bargain' }
  | { type: 'chronicle' }
  | { type: 'death' };

type PendingTarget =
  | { kind: 'spell'; spellId: string; name: string }
  | { kind: 'item'; itemUid: string; name: string }
  | null;

export class GameApp {
  private root: HTMLElement;
  private engine: GameEngine | null = null;
  private renderer: CanvasRenderer | null = null;
  private sound = new SoundEngine();
  private settings: GameSettings = loadSettings();

  private titleScreen = new TitleScreen();
  private inventorySheet = new InventorySheet();
  private shopSheet = new ShopSheet();
  private spellSheet = new SpellSheet();

  private modal: ModalKind = { type: 'none' };
  private pendingTarget: PendingTarget = null;
  private autoMode: 'none' | 'explore' | 'rest' | 'walk' = 'none';
  private walkTarget: { x: number; y: number } | null = null;
  private autoTimer = 0;

  private lastFrameMs = 0;
  private rafId = 0;
  private keyListenerBound = false;

  constructor(root: HTMLElement) {
    this.root = root;
    this.sound.configure(this.settings.sfxEnabled, this.settings.musicEnabled);
    onSpriteAtlasReady(() => {
      if (this.engine) {
        this.refreshHud();
        if (this.modal.type !== 'none') this.renderModal();
      } else {
        this.showTitle();
      }
    });
    this.showTitle();
  }

  private showTitle() {
    this.stopLoop();
    this.engine = null;
    this.renderer = null;
    this.modal = { type: 'none' };
    this.autoMode = 'none';
    this.titleScreen.render(this.root, {
      onStartNew: (opts) => {
        this.sound.unlock();
        const eng = GameEngine.createNew(opts);
        saveGameState(eng.state);
        this.startGame(eng);
      },
      onLoadState: (state) => {
        this.sound.unlock();
        this.startGame(new GameEngine(state));
      },
      onPlaySfx: (sfx) => {
        this.sound.play(sfx);
      },
      onUnlockAudio: () => {
        this.sound.unlock();
      },
    });
  }

  private startGame(engine: GameEngine) {
    this.titleScreen.destroy();
    this.engine = engine;
    this.modal = { type: 'none' };
    this.pendingTarget = null;
    this.autoMode = 'none';
    this.updateMusicTheme();

    this.root.innerHTML = `
      <div class="game-shell">
        <div class="top-hud" id="top-hud"></div>
        <div class="bounty-strip" id="bounty-strip"></div>
        <div class="village-strip" id="village-strip" style="display:none"></div>
        <div class="viewport-wrap">
          <canvas id="game-canvas"></canvas>
          <div class="floating-log" id="floating-log" title="Tap for full combat log"></div>
          <div class="hover-badge" id="hover-badge" style="display:none"></div>
          <div class="target-banner" id="target-banner" style="display:none"></div>
        </div>
        <div class="bottom-dock" id="bottom-dock"></div>
        <div id="modal-root" style="display:none"></div>
      </div>
    `;

    const canvas = this.root.querySelector('#game-canvas') as HTMLCanvasElement;
    this.renderer = new CanvasRenderer(canvas);
    this.renderer.setZoom(this.settings.zoom);

    this.bindCanvasEvents(canvas);
    if (!this.keyListenerBound) {
      window.addEventListener('keydown', this.handleKeyDown);
      this.keyListenerBound = true;
    }

    this.refreshHud();
    this.startLoop();
  }

  private startLoop() {
    this.lastFrameMs = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - this.lastFrameMs) / 1000);
      this.lastFrameMs = now;

      if (this.engine && this.renderer) {
        this.stepAutoLoop(dt);
        this.flushVisualEvents();
        this.renderer.render(this.engine.state, dt, now / 1000);
      }

      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  private stopLoop() {
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = 0;
    }
  }

  private stepAutoLoop(dt: number) {
    if (!this.engine || this.autoMode === 'none' || this.modal.type !== 'none') return;
    this.autoTimer += dt;
    if (this.autoTimer < 0.09) return;
    this.autoTimer = 0;

    if (this.autoMode === 'explore') {
      const res = this.engine.stepAutoExplore();
      if (!res.moved) {
        this.autoMode = 'none';
      }
      this.afterTurn();
    } else if (this.autoMode === 'rest') {
      const res = this.engine.stepSafeRest();
      if (!res.rested) {
        this.autoMode = 'none';
      }
      this.afterTurn();
    } else if (this.autoMode === 'walk' && this.walkTarget) {
      if (this.engine.getVisibleMonsters().length > 0) {
        this.autoMode = 'none';
        this.walkTarget = null;
        this.refreshHud();
        return;
      }
      const res = this.engine.stepTowardsTile(this.walkTarget.x, this.walkTarget.y);
      if (!res.moved || res.arrived) {
        this.autoMode = 'none';
        this.walkTarget = null;
      }
      this.afterTurn();
    }
  }

  private flushVisualEvents() {
    if (!this.engine || !this.renderer) return;
    const events = this.engine.consumeVisualEvents();
    if (events.length === 0) return;
    for (const ev of events) {
      if (ev.type === 'sfx' && ev.sfx) {
        this.sound.play(ev.sfx);
      } else if (ev.type === 'combo_sfx') {
        this.sound.playComboTone(ev.comboStep ?? 1, ev.comboKind ?? 'hit');
      }
    }
    this.renderer.ingestEvents(events);
  }

  private updateMusicTheme() {
    if (!this.engine) return;
    const d = this.engine.state.currentDepth;
    const p = this.engine.state.player;
    const visMobs = this.engine.getVisibleMonsters();
    const mult = getSagaMultiplier(p.sagaStreak);
    this.sound.setAdaptiveContext({
      inCombat: d > 0 && visMobs.some((m) => !m.isLootDwarf),
      lowHp: p.hp <= p.maxHp * 0.28,
      streakTier: mult >= 1.5 ? 2 : mult >= 1.25 ? 1 : 0,
    });
    if (d === 0) {
      this.sound.setMusicTheme('village');
      return;
    }
    const visBoss = visMobs.some((m) => m.isBoss);
    if (visBoss) {
      this.sound.setMusicTheme('boss');
    } else if (d >= 11) {
      this.sound.setMusicTheme('deep');
    } else {
      this.sound.setMusicTheme('dungeon');
    }
  }

  private afterTurn() {
    if (!this.engine) return;
    this.updateMusicTheme();

    // Handle Ironman permadeath or Classic death
    if (this.engine.state.dead) {
      this.autoMode = 'none';
      if (this.engine.state.mode === 'ironman') {
        recordHallOfHeroes(this.engine.state);
        deleteIronmanSave();
      } else {
        saveGameState(this.engine.state);
      }
      this.modal = { type: 'death' };
      this.renderModal();
    } else {
      if (this.engine.state.mode === 'ironman' || this.engine.state.turn % 3 === 0) {
        saveGameState(this.engine.state);
      }
      const p = this.engine.state.player;
      if (this.modal.type === 'none') {
        if (p.pendingBoonChoices && p.pendingBoonChoices.length > 0) {
          this.openModal({ type: 'boon' });
        } else if (p.pendingBargainId) {
          this.openModal({ type: 'bargain' });
        }
      }
    }

    this.flushVisualEvents();
    this.refreshHud();
  }

  private bindCanvasEvents(canvas: HTMLCanvasElement) {
    canvas.addEventListener('pointermove', (e) => {
      if (!this.engine || !this.renderer || e.pointerType === 'touch') return;
      const tile = this.renderer.screenToTile(e.clientX, e.clientY);
      const level = this.engine.currentLevel;
      const badge = this.root.querySelector('#hover-badge') as HTMLElement;
      if (
        tile.x >= 0 &&
        tile.y >= 0 &&
        tile.x < level.width &&
        tile.y < level.height &&
        level.visible[tile.y * level.width + tile.x]
      ) {
        this.renderer.setHoverTile(tile);
        const mob = level.monsters.find((m) => m.x === tile.x && m.y === tile.y);
        const gnd = level.groundItems.find((g) => g.x === tile.x && g.y === tile.y);
        const t = level.tiles[tile.y * level.width + tile.x];
        let info = '';
        if (mob) {
          const affixText = mob.affixes?.length ? ` [${mob.affixes.join(', ')}]` : '';
          info = `<strong>${esc(mob.name)}</strong> (${mob.hp}/${mob.maxHp} HP)${esc(affixText)}`;
        } else if (gnd) {
          info = gnd.gold ? `${gnd.gold} Gold` : esc(this.engine.itemName(gnd.item!));
        } else if (t.startsWith('shop_')) {
          info = esc(SHOP_META[t as ShopId].title);
        } else if (t === 'cursed_chest') info = 'Cursed Runic Chest (Ambush + Rare Loot!)';
        else if (t === 'bargain_altar') info = 'Loki’s Bargain Altar (High Risk & Reward)';
        else if (t === 'crate') info = 'Supply Crate (Bump to Smash)';
        else if (t === 'explosive_keg') info = 'Dwarven Blasting Keg (Kick or Ignite!)';
        else if (t === 'stairs_down') info = 'Stairs Down';
        else if (t === 'stairs_up') info = 'Stairs Up';
        else if (t === 'waygate') info = 'Runestone Waygate';
        else if (t === 'shrine') info = 'Ancient Shrine';

        if (info) {
          badge.innerHTML = info;
          badge.style.display = 'block';
        } else {
          badge.style.display = 'none';
        }
      } else {
        this.renderer.setHoverTile(null);
        badge.style.display = 'none';
      }
    });

    canvas.addEventListener('pointerleave', () => {
      this.renderer?.setHoverTile(null);
      const badge = this.root.querySelector('#hover-badge') as HTMLElement | null;
      if (badge) badge.style.display = 'none';
    });

    canvas.addEventListener('pointerdown', (e) => {
      if (!this.engine || !this.renderer) return;
      this.sound.unlock();
      if (this.modal.type !== 'none') return;

      const tile = this.renderer.screenToTile(e.clientX, e.clientY);
      const level = this.engine.currentLevel;
      if (tile.x < 0 || tile.y < 0 || tile.x >= level.width || tile.y >= level.height) return;

      // Targeting spell/wand?
      if (this.pendingTarget) {
        const pt = this.pendingTarget;
        this.pendingTarget = null;
        this.renderer.setTargetHighlights([]);
        if (pt.kind === 'spell') {
          this.engine.castSpell(pt.spellId, tile.x, tile.y);
        } else {
          this.engine.useItem(pt.itemUid, tile.x, tile.y);
        }
        this.afterTurn();
        return;
      }

      // Cancel auto modes on tap
      if (this.autoMode !== 'none') {
        this.autoMode = 'none';
        this.walkTarget = null;
        this.refreshHud();
        return;
      }

      const p = this.engine.state.player;
      const dx = tile.x - p.x;
      const dy = tile.y - p.y;

      // Tapped own tile -> trigger context action or wait
      if (dx === 0 && dy === 0) {
        if (!this.tryContextAction()) {
          this.engine.stepPlayerWait();
          this.afterTurn();
        }
        return;
      }

      // Adjacent tap -> immediate 1-step move/attack
      if (Math.abs(dx) <= 1 && Math.abs(dy) <= 1) {
        this.engine.stepPlayerMove(dx, dy);
        this.afterTurn();
        return;
      }

      // Distant tap -> A* walk step-by-step
      const res = this.engine.stepTowardsTile(tile.x, tile.y);
      if (res.moved && !res.arrived) {
        this.autoMode = 'walk';
        this.walkTarget = { x: tile.x, y: tile.y };
      } else if (res.blockedReason) {
        this.engine.addLog(res.blockedReason, 'info');
      }
      this.afterTurn();
    });
  }

  private handleKeyDown = (e: KeyboardEvent) => {
    if (!this.engine) return;
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
    this.sound.unlock();

    if (e.key === 'Escape') {
      if (this.pendingTarget) {
        this.pendingTarget = null;
        this.renderer?.setTargetHighlights([]);
        this.refreshHud();
        return;
      }
      if (this.modal.type !== 'none') {
        this.closeModal();
        return;
      }
    }

    if (this.modal.type !== 'none' || this.engine.state.dead) return;

    const moveMap: Record<string, [number, number]> = {
      ArrowUp: [0, -1],
      w: [0, -1],
      W: [0, -1],
      k: [0, -1],
      ArrowDown: [0, 1],
      s: [0, 1],
      S: [0, 1],
      j: [0, 1],
      ArrowLeft: [-1, 0],
      a: [-1, 0],
      A: [-1, 0],
      h: [-1, 0],
      ArrowRight: [1, 0],
      d: [1, 0],
      D: [1, 0],
      l: [1, 0],
      q: [-1, -1],
      Q: [-1, -1],
      y: [-1, -1],
      e: [1, -1],
      E: [1, -1],
      u: [1, -1],
      z: [-1, 1],
      Z: [-1, 1],
      b: [-1, 1],
      c: [1, 1],
      C: [1, 1],
      n: [1, 1],
      '8': [0, -1],
      '2': [0, 1],
      '4': [-1, 0],
      '6': [1, 0],
      '7': [-1, -1],
      '9': [1, -1],
      '1': [-1, 1],
      '3': [1, 1],
    };

    if (moveMap[e.key] && !['1', '2', '3', '4', '6'].includes(e.key)) {
      e.preventDefault();
      this.autoMode = 'none';
      const [dx, dy] = moveMap[e.key];
      this.engine.stepPlayerMove(dx, dy);
      this.afterTurn();
      return;
    }

    if (e.key === ' ' || e.key === '.') {
      e.preventDefault();
      this.autoMode = 'none';
      this.engine.stepPlayerWait();
      this.afterTurn();
      return;
    }

    if (e.key === 'g' || e.key === 'G') {
      e.preventDefault();
      this.tryContextAction();
      return;
    }
    if (e.key === 'x' || e.key === 'X') {
      e.preventDefault();
      this.toggleAutoExplore();
      return;
    }
    if (e.key === 'r' || e.key === 'R') {
      e.preventDefault();
      this.toggleSafeRest();
      return;
    }
    if (e.key === 'i' || e.key === 'I' || e.key === 'p' || e.key === 'P') {
      e.preventDefault();
      this.openModal({ type: 'inventory', tab: 'hero' });
      return;
    }
    if (e.key === 'v' || e.key === 'V' || e.key === 'k' || e.key === 'K') {
      e.preventDefault();
      this.openModal({ type: 'spells' });
      return;
    }
    if (e.key === 'm' || e.key === 'M') {
      e.preventDefault();
      this.openModal({ type: 'minimap' });
      return;
    }
    if (e.key === 'o' || e.key === 'O') {
      e.preventDefault();
      this.openModal({ type: 'chronicle' });
      return;
    }
    if (e.key === '>' && this.engine.getCurrentTile() === 'stairs_down') {
      this.engine.descendStairs();
      this.afterTurn();
      return;
    }
    if (e.key === '<' && this.engine.getCurrentTile() === 'stairs_up') {
      this.engine.ascendStairs();
      this.afterTurn();
      return;
    }

    if (['1', '2', '3', '4', '5', '6'].includes(e.key)) {
      const idx = Number(e.key) - 1;
      this.triggerHotbar(idx);
    }
  };

  private triggerHotbar(index: number) {
    if (!this.engine) return;
    if (!this.engine.state.player.hotbar[index]) {
      openHotbarSlotPickerModal(this.engine, index, () => this.refreshHud());
      return;
    }
    const res = this.engine.useHotbarSlot(index);
    if (res.needsTarget) {
      const b = this.engine.state.player.hotbar[index]!;
      if (b.kind === 'spell') {
        this.enterSpellTargeting(b.id, res.promptName ?? 'Spell');
      } else {
        const itemName = res.promptName ?? 'Wand';
        const found = findConsumableByTemplate(this.engine.state.player, b.id);
        if (found) {
          this.enterItemTargeting(found.uid, itemName);
        }
      }
      return;
    }
    this.afterTurn();
  }

  private enterSpellTargeting(spellId: string, name: string) {
    if (!this.engine || !this.renderer) return;
    const sp = SPELLS[spellId];
    if (!sp) return;
    this.pendingTarget = { kind: 'spell', spellId, name };
    this.highlightRange(sp.range);
    this.refreshHud();
  }

  private enterItemTargeting(itemUid: string, name: string) {
    if (!this.engine || !this.renderer) return;
    this.pendingTarget = { kind: 'item', itemUid, name };
    this.highlightRange(7);
    this.refreshHud();
  }

  private highlightRange(range: number) {
    if (!this.engine || !this.renderer) return;
    const p = this.engine.state.player;
    const l = this.engine.currentLevel;
    const tiles: Array<{ x: number; y: number }> = [];
    for (let dy = -range; dy <= range; dy++) {
      for (let dx = -range; dx <= range; dx++) {
        const tx = p.x + dx;
        const ty = p.y + dy;
        if (tx >= 0 && ty >= 0 && tx < l.width && ty < l.height) {
          if (l.visible[ty * l.width + tx]) tiles.push({ x: tx, y: ty });
        }
      }
    }
    this.renderer.setTargetHighlights(tiles);
  }

  private toggleAutoExplore() {
    if (!this.engine) return;
    if (this.autoMode === 'explore') {
      this.autoMode = 'none';
    } else {
      const check = this.engine.stepAutoExplore();
      if (check.moved) {
        this.autoMode = 'explore';
      }
      this.afterTurn();
      return;
    }
    this.refreshHud();
  }

  private toggleSafeRest() {
    if (!this.engine) return;
    if (this.autoMode === 'rest') {
      this.autoMode = 'none';
    } else {
      const check = this.engine.stepSafeRest();
      if (check.rested) {
        this.autoMode = 'rest';
      } else if (check.stopReason) {
        this.engine.addLog(check.stopReason, 'info');
      }
      this.afterTurn();
      return;
    }
    this.refreshHud();
  }

  private getContextPrompt(): { label: string; active: boolean } {
    if (!this.engine) return { label: 'Interact', active: false };
    const ground = this.engine.getGroundItemsAtPlayer();
    if (ground.length > 0) {
      const first = ground[0];
      const lbl = first.gold ? `Take ${first.gold}g` : `Take ${this.engine.itemName(first.item!)}`;
      return { label: ground.length > 1 ? `Loot All (${ground.length})` : lbl, active: true };
    }
    const t = this.engine.getCurrentTile();
    if (t === 'stairs_down') {
      return {
        label: this.engine.state.currentDepth === 0 ? 'Enter Mines (F1)' : `Descend to F${this.engine.state.currentDepth + 1}`,
        active: true,
      };
    }
    if (t === 'stairs_up') {
      return {
        label: this.engine.state.currentDepth === 1 ? 'Return to Skaldheim' : `Ascend to F${this.engine.state.currentDepth - 1}`,
        active: true,
      };
    }
    if (t === 'waygate') return { label: 'Use Waygate', active: true };
    if (t === 'shrine') return { label: 'Pray at Shrine', active: true };
    if (t.startsWith('shop_')) {
      return { label: `Enter ${SHOP_META[t as ShopId].title}`, active: true };
    }
    return { label: 'Wait', active: false };
  }

  private tryContextAction(): boolean {
    if (!this.engine) return false;
    const ground = this.engine.getGroundItemsAtPlayer();
    if (ground.length > 0) {
      this.engine.pickupAllAtPlayer();
      this.afterTurn();
      return true;
    }
    const t = this.engine.getCurrentTile();
    if (t === 'stairs_down') {
      this.engine.descendStairs();
      this.afterTurn();
      return true;
    }
    if (t === 'stairs_up') {
      this.engine.ascendStairs();
      this.afterTurn();
      return true;
    }
    if (t === 'waygate') {
      this.openModal({ type: 'waygate' });
      return true;
    }
    if (t === 'shrine') {
      this.engine.prayAtShrine();
      this.afterTurn();
      return true;
    }
    if (t.startsWith('shop_')) {
      this.openModal({ type: 'shop', shopId: t as ShopId });
      return true;
    }
    return false;
  }

  private openModal(modal: ModalKind) {
    this.autoMode = 'none';
    this.modal = modal;
    this.renderModal();
  }

  private closeModal() {
    this.modal = { type: 'none' };
    const mr = this.root.querySelector('#modal-root') as HTMLElement | null;
    if (mr) {
      mr.style.display = 'none';
      mr.innerHTML = '';
    }
    this.refreshHud();
  }

  private renderModal() {
    if (!this.engine) return;
    const mr = this.root.querySelector('#modal-root') as HTMLElement | null;
    if (!mr) return;
    if (this.modal.type === 'none') {
      mr.style.display = 'none';
      return;
    }
    mr.style.display = 'flex';

    const onClose = () => this.closeModal();
    const onRefresh = () => {
      this.afterTurn();
      if (this.modal.type !== 'none') this.renderModal();
    };

    if (this.modal.type === 'inventory') {
      if (this.modal.tab) {
        this.inventorySheet.setTab(this.modal.tab);
        delete this.modal.tab;
      }
      this.inventorySheet.render(mr, this.engine, {
        settings: this.settings,
        onClose,
        onRefresh,
        onRequestTarget: (itemUid, name) => {
          this.enterItemTargeting(itemUid, name);
        },
        onSettingsChanged: () => {
          this.renderer?.setZoom(this.settings.zoom);
          this.sound.configure(this.settings.sfxEnabled, this.settings.musicEnabled);
          this.refreshHud();
        },
        onQuitToTitle: () => this.showTitle(),
        onOpenAutoGrind: () => this.openModal({ type: 'grind' }),
      });
    } else if (this.modal.type === 'spells') {
      this.spellSheet.render(mr, this.engine, onClose, onRefresh, (spellId, name) => {
        this.enterSpellTargeting(spellId, name);
      });
    } else if (this.modal.type === 'shop') {
      this.shopSheet.render(mr, this.engine, this.modal.shopId, onClose, onRefresh);
    } else if (this.modal.type === 'waygate') {
      renderWaygateModal(mr, this.engine, onClose, onRefresh);
    } else if (this.modal.type === 'minimap') {
      renderMinimapModal(mr, this.engine, onClose);
    } else if (this.modal.type === 'grind') {
      renderAutoGrindModal(mr, this.engine, onClose, onRefresh);
    } else if (this.modal.type === 'boon') {
      renderBoonModal(mr, this.engine, onClose, onRefresh);
    } else if (this.modal.type === 'bargain') {
      renderBargainModal(mr, this.engine, onClose, onRefresh);
    } else if (this.modal.type === 'chronicle') {
      renderChronicleModal(mr, this.engine, onClose);
    } else if (this.modal.type === 'death') {
      renderDeathModal(
        mr,
        this.engine,
        () => {
          this.engine?.reviveAtTempleClassic();
          this.closeModal();
          this.afterTurn();
        },
        (loadedState) => {
          if (loadedState) {
            this.closeModal();
            this.startGame(new GameEngine(loadedState));
          }
        },
        () => {
          if (this.engine && this.engine.state.mode === 'classic') {
            recordHallOfHeroes(this.engine.state);
          }
          this.showTitle();
        },
      );
    }
  }

  private refreshHud() {
    if (!this.engine) return;
    const state = this.engine.state;
    const p = state.player;
    const usedSlots = getUsedInventorySlots(p);
    const maxSlots = getMaxInventorySlots(p);
    const biome = getBiomeForDepth(state.currentDepth);

    // 1. Top HUD
    const topHud = this.root.querySelector('#top-hud') as HTMLElement;
    const hpPct = Math.max(0, Math.min(100, (p.hp / Math.max(1, p.maxHp)) * 100));
    const mpPct = Math.max(0, Math.min(100, (p.mp / Math.max(1, p.maxMp)) * 100));

    topHud.innerHTML = `
      <div class="top-row">
        <div class="hero-chip" id="btn-open-hero" style="cursor:pointer">
          <img class="pixel-img" src="${getSpriteDataUrl(p.spriteKey)}" alt=""/>
          <div class="hero-meta">
            <div class="hero-name-line">${esc(p.name)} · Lv.${p.level} ${esc(ARCHETYPE_PRESETS[p.archetype].name)}</div>
            <div class="hero-floor-line">${state.currentDepth === 0 ? 'Skaldheim Village' : `Floor ${state.currentDepth} · ${esc(biome.name)}`}</div>
          </div>
        </div>
        <div class="top-actions">
          <button class="icon-btn" id="btn-map" title="Map (M)">${pxIcon('map', 16)}</button>
          <button class="icon-btn" id="btn-audio" title="Toggle Audio">${this.settings.sfxEnabled ? pxIcon('soundOn', 16) : pxIcon('soundOff', 16)}</button>
          <button class="icon-btn" id="btn-menu" title="Hero & System (P)">
            ${pxIcon('gear', 16)}
            ${p.unspentStatPoints > 0 ? '<span class="badge-dot"></span>' : ''}
          </button>
        </div>
      </div>

      <div class="bars-row">
        <div class="res-bar hp">
          <div class="res-bar-fill" style="width:${hpPct}%"></div>
          <div class="res-bar-text">HP ${p.hp}/${p.maxHp}${p.wardHp > 0 ? ` (+${p.wardHp} Ward)` : ''}</div>
        </div>
        <div class="res-bar mp">
          <div class="res-bar-fill" style="width:${mpPct}%"></div>
          <div class="res-bar-text">MP ${p.mp}/${p.maxMp}</div>
        </div>
        <div class="status-pills">
          <span class="pill" title="Gold">${pxIcon('coin', 12)} ${p.gold}g</span>
          <span class="pill ${usedSlots >= maxSlots ? 'danger' : usedSlots >= maxSlots - 2 ? 'warn' : ''}" title="Inventory Slots (+2 per level)">
            ${pxIcon('bag', 12)} ${usedSlots}/${maxSlots}
          </span>
          <span class="pill" style="border-color:rgba(192,132,252,0.45);color:#d8b4fe" title="Rune Dust (Salvage gear for Dust)">
            ${pxIcon('dust', 12)} ${p.runeDust}d
          </span>
        </div>
      </div>
    `;

    topHud.querySelector('#btn-open-hero')?.addEventListener('click', () => this.openModal({ type: 'inventory', tab: 'hero' }));
    topHud.querySelector('#btn-map')?.addEventListener('click', () => this.openModal({ type: 'minimap' }));
    topHud.querySelector('#btn-audio')?.addEventListener('click', () => {
      this.settings.sfxEnabled = !this.settings.sfxEnabled;
      this.settings.musicEnabled = this.settings.sfxEnabled;
      saveSettings(this.settings);
      this.sound.configure(this.settings.sfxEnabled, this.settings.musicEnabled);
      this.refreshHud();
    });
    topHud.querySelector('#btn-menu')?.addEventListener('click', () => this.openModal({ type: 'inventory', tab: 'settings' }));

    // 2. Persistent Bounty & Companion Auto-Grind Strip
    const bStrip = this.root.querySelector('#bounty-strip') as HTMLElement | null;
    if (bStrip) {
      const b = p.bounty;
      const c = p.companion;
      const petName = this.engine.getCompanionName();
      let bountyHtml = `<span class="bounty-pill muted" id="btn-bounty-bar">${pxIcon('scroll', 13)} <span>No active bounty — Visit Skaldheim Mead Hall</span></span>`;
      if (b) {
        if (c.bountyCourierTurns > 0) {
          bountyHtml = `<button class="bounty-pill is-courier" id="btn-bounty-bar" title="${esc(petName)} is delivering this completed bounty">
            ${pxIcon('scroll', 13)} <span><strong>Bounty Done!</strong> ${esc(petName)} claiming +${b.rewardGold}g (${c.bountyCourierTurns}t)</span>
          </button>`;
        } else if (b.completed) {
          bountyHtml = `<button class="bounty-pill is-ready" id="btn-bounty-bar" title="Claim at Mead Hall or summon companion">
            ${pxIcon('crown', 13)} <span><strong>Bounty Ready:</strong> ${esc(b.title)} — Claim +${b.rewardGold}g</span>
          </button>`;
        } else {
          const pct = Math.round((b.progress / Math.max(1, b.requiredCount)) * 100);
          bountyHtml = `<button class="bounty-pill" id="btn-bounty-bar" title="${esc(`${b.title}: Defeat ${b.requiredCount} ${b.targetName} for ${b.rewardGold}g + ${b.rewardXp} XP`)}">
            ${pxIcon('scroll', 13)} <span><strong>Bounty:</strong> ${esc(b.title)} <em>(${b.progress}/${b.requiredCount})</em> · +${b.rewardGold}g</span>
            <span class="bounty-mini-bar"><span style="width:${pct}%"></span></span>
          </button>`;
        }
      }

      const grindLabel =
        c.koTurns > 0
          ? `${esc(petName)} KO (${c.koTurns}t)`
          : c.grindExpedition
            ? `Grinding F${c.grindExpedition.targetDepth} (${c.grindExpedition.turnsRemaining}t)`
            : c.bountyCourierTurns > 0
              ? `Courier (${c.bountyCourierTurns}t)`
              : !c.active
                ? `Pet Off · Auto-Grind`
                : `Auto-Grind`;
      const grindBtnClass =
        c.koTurns > 0 ? 'btn-danger' : c.grindExpedition ? 'btn-primary' : 'btn-upgrade';

      const streakMult = getSagaMultiplier(p.sagaStreak);
      const streakBadge =
        p.sagaStreak >= 2
          ? `<span class="saga-pill" title="Kill streak without returning to Skaldheim boosts Gold, XP & drops">${pxIcon('flame', 12)} ×${streakMult.toFixed(2)} (${p.sagaStreak})</span>`
          : '';
      const collapseBadge =
        p.vaultCollapseTurns > 0
          ? `<span class="pill danger" title="Vault ceiling collapsing — reach stairs or Waygate!">${pxIcon('skull', 12)} Collapse ${p.vaultCollapseTurns}t</span>`
          : '';

      bStrip.innerHTML = `
        ${bountyHtml}
        ${streakBadge}
        ${collapseBadge}
        <button class="btn btn-sm" id="btn-open-chronicle" title="Skald’s Chronicle: Boons, Runes & Bestiary (O)">
          ${pxIcon('crown', 13)} Saga (${p.boons.length})
        </button>
        <button class="btn btn-sm ${grindBtnClass}" id="btn-open-grind" title="Send companion to grind an unlocked floor">
          ${pxIcon(c.kind === 'raven' ? 'raven' : 'wolf', 13)} ${grindLabel}
        </button>
      `;

      bStrip.querySelector('#btn-bounty-bar')?.addEventListener('click', () => {
        if (!this.engine) return;
        if (this.engine.state.currentDepth === 0) {
          this.openModal({ type: 'shop', shopId: 'shop_tavern' });
        } else {
          this.engine.addLog(
            b?.completed
              ? `Return to Skaldheim Mead Hall (or keep ${petName} active) to claim +${b.rewardGold}g.`
              : `Bounty: ${b ? `${b.title} (${b.progress}/${b.requiredCount})` : 'Visit Skaldheim Mead Hall for a new contract.'}`,
            'info',
          );
          this.refreshHud();
        }
      });
      bStrip.querySelector('#btn-open-chronicle')?.addEventListener('click', () => {
        this.openModal({ type: 'chronicle' });
      });
      bStrip.querySelector('#btn-open-grind')?.addEventListener('click', () => {
        this.openModal({ type: 'grind' });
      });
    }

    // 2b. Village Quick-Visit Bar (Depth 0 only)
    const vStrip = this.root.querySelector('#village-strip') as HTMLElement;
    if (state.currentDepth === 0) {
      vStrip.style.display = 'flex';
      const shops: ShopId[] = [
        'shop_smithy',
        'shop_alchemist',
        'shop_general',
        'shop_sage',
        'shop_temple',
        'shop_bank',
        'shop_tavern',
      ];
      const returnDepth = p.lastDungeonDepth || p.deepestFloor;
      vStrip.innerHTML = `
        <button class="v-pill" id="vp-dungeon" style="border-color:var(--gold-bright);color:var(--gold-bright)">
          ${returnDepth > 0 ? `${pxIcon('waygate', 13)} Return to F${returnDepth}` : `${pxIcon('sword', 13)} Enter Mines (F1)`}
        </button>
        ${p.unlockedWaygates.length > 1 ? `<button class="v-pill" id="vp-waygate">${pxIcon('waygate', 13)} Waygate</button>` : ''}
        ${shops
          .map(
            (sid) =>
              `<button class="v-pill" data-vshop="${sid}">${SHOP_META[sid].icon} ${esc(SHOP_META[sid].title.split(' ')[0])}</button>`,
          )
          .join('')}
      `;
      vStrip.querySelector('#vp-dungeon')?.addEventListener('click', () => {
        this.engine?.returnToLastDungeon();
        this.afterTurn();
      });
      vStrip.querySelector('#vp-waygate')?.addEventListener('click', () => this.openModal({ type: 'waygate' }));
      vStrip.querySelectorAll<HTMLButtonElement>('[data-vshop]').forEach((b) => {
        b.addEventListener('click', () => this.openModal({ type: 'shop', shopId: b.dataset.vshop as ShopId }));
      });
    } else {
      vStrip.style.display = 'none';
    }

    // 3. Floating 3-line Log
    const logEl = this.root.querySelector('#floating-log') as HTMLElement;
    const recent = state.log.slice(0, 3);
    logEl.innerHTML = recent
      .map((l) => `<div class="log-line ${l.tone}">${esc(l.text)}</div>`)
      .join('');
    logEl.onclick = () => this.openModal({ type: 'inventory', tab: 'log' });

    // 4. Targeting Banner
    const tBanner = this.root.querySelector('#target-banner') as HTMLElement;
    if (this.pendingTarget) {
      tBanner.style.display = 'flex';
      tBanner.innerHTML = `
        <span>${pxIcon('target', 14)} Tap tile for <strong>${esc(this.pendingTarget.name)}</strong></span>
        <button class="btn btn-sm btn-danger" id="btn-cancel-target">Cancel</button>
      `;
      tBanner.querySelector('#btn-cancel-target')?.addEventListener('click', () => {
        this.pendingTarget = null;
        this.renderer?.setTargetHighlights([]);
        this.refreshHud();
      });
    } else {
      tBanner.style.display = 'none';
    }

    // 5. Bottom Dock (Hotbar + Thumb Controls)
    const dock = this.root.querySelector('#bottom-dock') as HTMLElement;
    const ctxPrompt = this.getContextPrompt();
    const groundCount = this.engine.getGroundItemsAtPlayer().length;
    const upgradeCount = getAvailableUpgrades(state).length;
    const hasVisibleFoes = this.engine.getVisibleMonsters().length > 0;
    const hasTelegraphs = this.engine.currentLevel.telegraphs.length > 0;
    const fullyExplored = isFloorFullyExplored(state);
    const canExplore = state.currentDepth > 0 && !hasVisibleFoes;
    const needsRest = p.hp < p.maxHp || p.mp < p.maxMp;
    const canRest = needsRest && !hasVisibleFoes && !hasTelegraphs;

    dock.innerHTML = `
      <div class="hotbar-row">
        ${p.hotbar
          .map((b, i) => {
            if (!b) {
              return `<button class="hotbar-slot is-empty" data-hb="${i}" title="Tap to assign Spell or Item"><span class="hotbar-key">${i + 1}</span><span class="muted">＋</span></button>`;
            }
            if (b.kind === 'spell') {
              const sp = SPELLS[b.id];
              const noMp = p.mp < (sp?.manaCost ?? 0);
              const url = sp ? getSpriteDataUrl(sp.iconKey) : '';
              return `<button class="hotbar-slot" data-hb="${i}" ${noMp ? 'disabled' : ''} title="${esc(sp?.name ?? b.id)}">
                <span class="hotbar-key">${i + 1}</span>
                ${url ? `<img class="pixel-img" src="${url}" alt=""/>` : `<span style="font-size:0.7rem;font-weight:700;color:#93c5fd">${esc(sp?.name ?? b.id)}</span>`}
                <span class="hotbar-qty">${sp?.manaCost ?? 0}m</span>
              </button>`;
            }
            const tpl = ITEM_TEMPLATES[b.id];
            const qty = this.countTemplateInBags(b.id);
            return `<button class="hotbar-slot" data-hb="${i}" ${qty <= 0 ? 'disabled' : ''} title="${esc(tpl?.name ?? b.id)}">
              <span class="hotbar-key">${i + 1}</span>
              ${tpl ? `<img class="pixel-img" src="${getSpriteDataUrl(tpl.spriteKey)}" alt=""/>` : ''}
              <span class="hotbar-qty">${qty > 0 ? `×${qty}` : '0'}</span>
            </button>`;
          })
          .join('')}
        <button class="hotbar-edit-btn" id="btn-edit-hotbar" title="Customize Hotbar & Sub Out Slots">${pxIcon('edit', 14)}</button>
      </div>

      <div class="thumb-controls ${this.settings.dpadLeftHanded ? 'left-handed' : ''}">
        ${
          this.settings.showDpad
            ? `<div class="dpad-grid">
                <button class="dpad-btn" data-dir="-1,-1">↖</button>
                <button class="dpad-btn" data-dir="0,-1">▲</button>
                <button class="dpad-btn" data-dir="1,-1">↗</button>
                <button class="dpad-btn" data-dir="-1,0">◀</button>
                <button class="dpad-btn wait-btn" data-dir="0,0" title="Wait 1 Turn">•</button>
                <button class="dpad-btn" data-dir="1,0">▶</button>
                <button class="dpad-btn" data-dir="-1,1">↙</button>
                <button class="dpad-btn" data-dir="0,1">▼</button>
                <button class="dpad-btn" data-dir="1,1">↘</button>
              </div>`
            : ''
        }

        <div class="action-grid">
          <button class="action-btn ${ctxPrompt.active ? 'context-active' : ''}" id="btn-ctx">
            ${esc(ctxPrompt.label)}
          </button>
          <button class="action-btn ${this.autoMode === 'explore' ? 'running' : ''}" id="btn-explore" ${!canExplore && this.autoMode !== 'explore' ? 'disabled' : ''}>
            ${this.autoMode === 'explore' ? 'Stop' : fullyExplored ? `${pxIcon('stairs', 14)} To Stairs` : `${pxIcon('compass', 14)} Explore`}
          </button>
          <button class="action-btn ${this.autoMode === 'rest' ? 'running' : ''}" id="btn-rest" ${!canRest && this.autoMode !== 'rest' ? 'disabled' : ''}>
            ${this.autoMode === 'rest' ? 'Resting' : `${pxIcon('camp', 14)} Rest`}
          </button>
          <button class="action-btn" id="btn-bag">
            ${pxIcon('bag', 14)} Bag ${upgradeCount > 0 ? `<span class="tag-chip tag-upgrade" style="padding:1px 5px">${pxIcon('upgrade', 10)} ${upgradeCount}</span>` : groundCount > 0 ? `(${groundCount}!)` : ''}
          </button>
          <button class="action-btn" id="btn-spells">
            ${pxIcon('sparkle', 14)} Spells
          </button>
        </div>
      </div>
    `;

    dock.querySelectorAll<HTMLButtonElement>('[data-hb]').forEach((btn) => {
      btn.addEventListener('click', () => this.triggerHotbar(Number(btn.dataset.hb)));
    });
    dock.querySelector('#btn-edit-hotbar')?.addEventListener('click', () => {
      if (this.engine) {
        openHotbarSlotPickerModal(this.engine, 0, () => this.refreshHud());
      }
    });
    dock.querySelectorAll<HTMLButtonElement>('[data-dir]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.sound.unlock();
        this.autoMode = 'none';
        const [dx, dy] = btn.dataset.dir!.split(',').map(Number);
        this.engine?.stepPlayerMove(dx, dy);
        this.afterTurn();
      });
    });

    dock.querySelector('#btn-ctx')?.addEventListener('click', () => {
      if (!this.tryContextAction()) {
        this.engine?.stepPlayerWait();
        this.afterTurn();
      }
    });
    dock.querySelector('#btn-explore')?.addEventListener('click', () => this.toggleAutoExplore());
    dock.querySelector('#btn-rest')?.addEventListener('click', () => this.toggleSafeRest());
    dock.querySelector('#btn-bag')?.addEventListener('click', () => this.openModal({ type: 'inventory', tab: 'hero' }));
    dock.querySelector('#btn-spells')?.addEventListener('click', () => this.openModal({ type: 'spells' }));
  }

  private countTemplateInBags(templateId: string): number {
    if (!this.engine) return 0;
    let total = 0;
    for (const it of this.engine.state.player.inventory) {
      if (it.templateId === templateId) {
        total += it.charges !== undefined ? it.charges : it.quantity;
      }
    }
    return total;
  }
}
