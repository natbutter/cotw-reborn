export type MusicTheme = 'village' | 'dungeon' | 'deep' | 'boss';

const MIDI_BASE = 440;
function midiToHz(midi: number): number {
  return MIDI_BASE * Math.pow(2, (midi - 69) / 12);
}

export class SoundEngine {
  private ctx: AudioContext | null = null;
  private sfxEnabled = true;
  private musicEnabled = true;
  private musicTimer: number | null = null;
  private theme: MusicTheme = 'village';

  private musicBus: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private nextStepTime = 0;
  private stepIdx = 0;
  private inCombat = false;
  private lowHp = false;
  private streakTier = 0;

  configure(sfxEnabled: boolean, musicEnabled: boolean) {
    this.sfxEnabled = sfxEnabled;
    this.musicEnabled = musicEnabled;
    if (this.musicBus && this.ctx) {
      this.musicBus.gain.setTargetAtTime(musicEnabled ? 0.55 : 0.0, this.ctx.currentTime, 0.08);
    }
    if (!musicEnabled) {
      this.stopMusic();
    } else if (this.ctx) {
      this.startMusicLoop();
    }
  }

  setBiomeMode(isVillage: boolean) {
    this.setMusicTheme(isVillage ? 'village' : 'dungeon');
  }

  setMusicTheme(theme: MusicTheme) {
    if (this.theme !== theme) {
      this.theme = theme;
      this.stepIdx = 0;
    }
  }

  setAdaptiveContext(ctx: { inCombat: boolean; lowHp: boolean; streakTier: number }) {
    this.inCombat = ctx.inCombat;
    this.lowHp = ctx.lowHp;
    this.streakTier = ctx.streakTier;
  }

  playComboTone(step: number, kind: 'hit' | 'coin') {
    if (!this.sfxEnabled) return;
    this.unlock();
    const scale = [62, 65, 67, 69, 72, 74, 77, 79, 81];
    const midi = scale[Math.max(0, step) % scale.length];
    const hz = midiToHz(midi + (kind === 'coin' ? 12 : 0));
    this.playTone(hz, hz * 1.015, 0.14, kind === 'coin' ? 'sine' : 'triangle', 0.11);
  }

  unlock() {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const AC =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.initMusicStudio();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    if (this.musicEnabled && this.musicTimer === null) {
      this.startMusicLoop();
    }
  }

  private initMusicStudio() {
    if (!this.ctx) return;
    const ctx = this.ctx;

    // Reusable noise buffer for drums / shakers
    const nLen = Math.floor(ctx.sampleRate * 0.6);
    const nBuf = ctx.createBuffer(1, nLen, ctx.sampleRate);
    const nData = nBuf.getChannelData(0);
    for (let i = 0; i < nLen; i++) nData[i] = Math.random() * 2 - 1;
    this.noiseBuffer = nBuf;

    // Master music bus -> warm lowpass -> dry + stereo hall ConvolverNode
    const bus = ctx.createGain();
    bus.gain.value = this.musicEnabled ? 0.55 : 0.0;

    const masterFilter = ctx.createBiquadFilter();
    masterFilter.type = 'lowpass';
    masterFilter.frequency.value = 2600;
    masterFilter.Q.value = 0.6;

    const dryGain = ctx.createGain();
    dryGain.gain.value = 0.72;

    const wetGain = ctx.createGain();
    wetGain.gain.value = 0.36;

    const convolver = ctx.createConvolver();
    const irLen = Math.floor(ctx.sampleRate * 2.2);
    const ir = ctx.createBuffer(2, irLen, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const chData = ir.getChannelData(ch);
      let lp = 0;
      for (let i = 0; i < irLen; i++) {
        const env = Math.pow(1 - i / irLen, 2.8);
        const white = (Math.random() * 2 - 1) * env;
        lp = lp * 0.78 + white * 0.22; // Dark stone hall damping
        chData[i] = lp;
      }
    }
    convolver.buffer = ir;

    bus.connect(masterFilter);
    masterFilter.connect(dryGain);
    masterFilter.connect(convolver);
    convolver.connect(wetGain);
    dryGain.connect(ctx.destination);
    wetGain.connect(ctx.destination);

    this.musicBus = bus;
  }

  // === SFX ===
  private playTone(
    freq: number,
    endFreq: number,
    duration: number,
    type: OscillatorType,
    gainPeak: number,
    delay = 0,
  ) {
    if (!this.sfxEnabled || !this.ctx || this.ctx.state !== 'running') return;
    const t0 = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(30, freq), t0);
    if (endFreq !== freq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(30, endFreq), t0 + duration);
    }
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(gainPeak, t0 + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(t0);
    osc.stop(t0 + duration + 0.02);
  }

  private playNoise(duration: number, gainPeak: number, highpass = 600) {
    if (!this.sfxEnabled || !this.ctx || this.ctx.state !== 'running') return;
    const sr = this.ctx.sampleRate;
    const len = Math.max(1, Math.floor(sr * duration));
    const buf = this.ctx.createBuffer(1, len, sr);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.value = highpass;
    const gain = this.ctx.createGain();
    gain.gain.value = gainPeak;
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);
    src.start();
  }

  play(sfx: string) {
    if (!this.sfxEnabled) return;
    this.unlock();
    switch (sfx) {
      case 'step':
        this.playNoise(0.045, 0.05, 900);
        break;
      case 'step_snow':
        this.playNoise(0.06, 0.045, 1600);
        break;
      case 'bump':
        this.playTone(110, 65, 0.08, 'triangle', 0.12);
        break;
      case 'door':
        this.playTone(180, 120, 0.11, 'sawtooth', 0.08);
        break;
      case 'hit':
        this.playNoise(0.07, 0.14, 400);
        this.playTone(210, 85, 0.11, 'triangle', 0.16);
        break;
      case 'crit':
        this.playNoise(0.12, 0.18, 500);
        this.playTone(340, 110, 0.18, 'sawtooth', 0.2);
        this.playTone(680, 440, 0.12, 'square', 0.08, 0.02);
        break;
      case 'player_hit':
        this.playTone(150, 70, 0.14, 'sawtooth', 0.18);
        break;
      case 'miss':
        this.playNoise(0.07, 0.06, 1800);
        break;
      case 'coin':
        this.playTone(987, 1318, 0.09, 'sine', 0.1);
        this.playTone(1318, 1567, 0.12, 'sine', 0.09, 0.05);
        break;
      case 'pickup':
      case 'equip':
        this.playTone(320, 480, 0.08, 'triangle', 0.1);
        break;
      case 'drop':
        this.playTone(260, 140, 0.09, 'triangle', 0.09);
        break;
      case 'heal':
        this.playTone(440, 554, 0.16, 'sine', 0.1);
        this.playTone(659, 880, 0.22, 'sine', 0.08, 0.07);
        break;
      case 'magic':
        this.playTone(523, 784, 0.2, 'triangle', 0.1);
        this.playTone(784, 1046, 0.22, 'sine', 0.08, 0.06);
        break;
      case 'fireball':
        this.playNoise(0.28, 0.2, 220);
        this.playTone(160, 52, 0.28, 'sawtooth', 0.16);
        break;
      case 'frost':
        this.playTone(1100, 620, 0.18, 'sine', 0.11);
        this.playTone(1480, 880, 0.16, 'triangle', 0.07, 0.03);
        break;
      case 'lightning':
        this.playNoise(0.18, 0.18, 1200);
        this.playTone(880, 220, 0.16, 'square', 0.12);
        break;
      case 'teleport':
        this.playTone(300, 950, 0.18, 'sine', 0.12);
        this.playTone(950, 420, 0.18, 'triangle', 0.09, 0.08);
        break;
      case 'stairs':
        this.playTone(293, 220, 0.12, 'triangle', 0.09);
        this.playTone(220, 165, 0.14, 'triangle', 0.09, 0.08);
        break;
      case 'trap':
        this.playTone(220, 90, 0.22, 'sawtooth', 0.18);
        break;
      case 'warning':
        this.playTone(330, 310, 0.18, 'sawtooth', 0.11);
        this.playTone(440, 415, 0.18, 'sawtooth', 0.11, 0.12);
        break;
      case 'level_up':
        this.playTone(293.66, 293.66, 0.14, 'triangle', 0.13, 0);
        this.playTone(369.99, 369.99, 0.14, 'triangle', 0.13, 0.11);
        this.playTone(440.0, 440.0, 0.16, 'triangle', 0.14, 0.22);
        this.playTone(587.33, 587.33, 0.36, 'triangle', 0.16, 0.34);
        break;
      case 'boss_kill':
        this.playTone(220, 220, 0.18, 'sawtooth', 0.14, 0);
        this.playTone(329.63, 329.63, 0.2, 'sawtooth', 0.14, 0.15);
        this.playTone(440, 440, 0.45, 'triangle', 0.18, 0.3);
        break;
      case 'death':
        this.playTone(220, 146, 0.35, 'sawtooth', 0.15, 0);
        this.playTone(146, 98, 0.55, 'sawtooth', 0.15, 0.3);
        break;
      case 'shatter':
        this.playNoise(0.14, 0.16, 2200);
        this.playTone(1320, 740, 0.14, 'triangle', 0.11);
        this.playTone(1760, 1046, 0.12, 'sine', 0.08, 0.03);
        break;
      case 'thunder':
        this.playNoise(0.28, 0.22, 650);
        this.playTone(540, 110, 0.24, 'sawtooth', 0.15);
        break;
      case 'keg_boom':
        this.playNoise(0.36, 0.24, 180);
        this.playTone(130, 42, 0.32, 'sawtooth', 0.2);
        break;
      case 'boon':
        this.playTone(392, 392, 0.14, 'triangle', 0.12, 0);
        this.playTone(493.88, 493.88, 0.14, 'triangle', 0.12, 0.09);
        this.playTone(587.33, 587.33, 0.16, 'triangle', 0.13, 0.18);
        this.playTone(783.99, 783.99, 0.34, 'sine', 0.14, 0.28);
        break;
      case 'crate_break':
        this.playNoise(0.11, 0.15, 420);
        this.playTone(190, 82, 0.1, 'triangle', 0.13);
        break;
      case 'wall_slam':
        this.playNoise(0.16, 0.2, 260);
        this.playTone(150, 58, 0.16, 'sawtooth', 0.18);
        break;
      case 'title_rumble':
        this.playNoise(0.38, 0.12, 160);
        this.playTone(68, 46, 0.36, 'sawtooth', 0.14, 0);
        this.playTone(880, 1760, 0.24, 'sine', 0.08, 0.12);
        this.playTone(1320, 2240, 0.20, 'triangle', 0.06, 0.16);
        break;
      case 'title_slash':
        this.playNoise(0.18, 0.22, 1100);
        this.playTone(580, 110, 0.16, 'sawtooth', 0.20, 0);
        this.playTone(1480, 520, 0.12, 'triangle', 0.11, 0.01);
        this.playTone(120, 42, 0.20, 'triangle', 0.22, 0.02);
        break;
      case 'title_shatter':
        this.playNoise(0.34, 0.24, 1500);
        this.playNoise(0.42, 0.20, 280);
        this.playTone(1760, 620, 0.18, 'triangle', 0.12, 0);
        this.playTone(1240, 480, 0.20, 'sine', 0.10, 0.04);
        this.playTone(165, 44, 0.36, 'sawtooth', 0.20, 0.02);
        break;
      case 'title_slam':
        this.playNoise(0.42, 0.26, 200);
        this.playTone(140, 38, 0.38, 'sawtooth', 0.24, 0);
        // Roaring Norse warhorn / brass power chord swell (D2, A2, D3, F#3, A3)
        this.playTone(73.42, 73.42, 0.72, 'sawtooth', 0.13, 0.04);
        this.playTone(110.0, 110.0, 0.70, 'sawtooth', 0.12, 0.06);
        this.playTone(146.83, 146.83, 0.68, 'triangle', 0.14, 0.08);
        this.playTone(185.0, 185.0, 0.65, 'triangle', 0.11, 0.10);
        this.playTone(220.0, 220.0, 0.65, 'sine', 0.12, 0.12);
        break;
    }
  }

  // === MULTI-INSTRUMENT SOUNDTRACK INSTRUMENTS ===
  private schedHarp(midi: number, t: number, dur = 1.4, vol = 0.09) {
    if (!this.ctx || !this.musicBus) return;
    const freq = midiToHz(midi);
    const osc = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, t);
    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(freq * 2, t);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(freq * 5, t);
    filter.frequency.exponentialRampToValueAtTime(Math.max(300, freq * 1.4), t + dur);

    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(vol, t + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);

    osc.connect(filter);
    osc2.connect(filter);
    filter.connect(gain);
    gain.connect(this.musicBus);
    osc.start(t);
    osc2.start(t);
    osc.stop(t + dur + 0.05);
    osc2.stop(t + dur + 0.05);
  }

  private schedBowedString(midi: number, t: number, dur = 2.2, vol = 0.055) {
    if (!this.ctx || !this.musicBus) return;
    const freq = midiToHz(midi);
    const o1 = this.ctx.createOscillator();
    const o2 = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();

    o1.type = 'sawtooth';
    o1.frequency.setValueAtTime(freq, t);
    o2.type = 'sawtooth';
    o2.frequency.setValueAtTime(freq * 1.004, t); // warm chorus detune

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(520, t);
    filter.frequency.linearRampToValueAtTime(920, t + dur * 0.45);
    filter.frequency.linearRampToValueAtTime(420, t + dur);

    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(vol, t + dur * 0.35);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);

    o1.connect(filter);
    o2.connect(filter);
    filter.connect(gain);
    gain.connect(this.musicBus);
    o1.start(t);
    o2.start(t);
    o1.stop(t + dur + 0.05);
    o2.stop(t + dur + 0.05);
  }

  private schedLurHorn(midi: number, t: number, dur = 1.6, vol = 0.075) {
    if (!this.ctx || !this.musicBus) return;
    const freq = midiToHz(midi);
    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();

    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(freq * 0.985, t);
    osc.frequency.linearRampToValueAtTime(freq, t + 0.12);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(340, t);
    filter.frequency.linearRampToValueAtTime(1150, t + 0.25);
    filter.frequency.exponentialRampToValueAtTime(450, t + dur);

    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(vol, t + 0.18);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.musicBus);
    osc.start(t);
    osc.stop(t + dur + 0.05);
  }

  private schedWarDrum(t: number, accent = false, rim = false) {
    if (!this.ctx || !this.musicBus) return;
    if (!rim) {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(accent ? 98 : 78, t);
      osc.frequency.exponentialRampToValueAtTime(36, t + 0.24);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(accent ? 0.16 : 0.09, t + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.28);
      osc.connect(gain);
      gain.connect(this.musicBus);
      osc.start(t);
      osc.stop(t + 0.3);
    } else if (this.noiseBuffer) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 1800;
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.055, t);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.09);
      src.connect(bp);
      bp.connect(gain);
      gain.connect(this.musicBus);
      src.start(t);
      src.stop(t + 0.1);
    }
  }

  private scheduleBeat(step: number, t: number) {
    if (this.theme === 'village') {
      // D Dorian 16-bar cycle (64 8th-note steps at 96 BPM)
      // Chord progression: Dm(50) - C(48) - G(43) - Am(45) - Bb(46) - C(48) - Dm(50) - Dm(50)
      const bar = Math.floor(step / 8) % 8;
      const sub = step % 8;
      const roots = [50, 48, 43, 45, 46, 48, 50, 50];
      const arpOffsets = [
        [0, 7, 12, 15, 19, 15, 12, 7],
        [0, 7, 12, 16, 19, 16, 12, 7],
        [0, 7, 12, 16, 19, 16, 12, 7],
        [0, 7, 12, 15, 19, 15, 12, 7],
        [0, 7, 12, 16, 19, 16, 12, 7],
        [0, 7, 12, 16, 19, 16, 12, 7],
        [0, 7, 12, 15, 19, 15, 12, 7],
        [0, 7, 12, 15, 19, 15, 12, 7],
      ];
      const melody = [
        62, 0, 65, 69, 67, 0, 65, 64,
        60, 0, 64, 67, 65, 0, 64, 62,
        67, 0, 71, 69, 67, 0, 64, 62,
        65, 0, 64, 62, 60, 0, 57, 0,
        62, 0, 65, 69, 72, 0, 71, 69,
        67, 0, 69, 67, 64, 0, 60, 0,
        62, 65, 69, 67, 65, 64, 62, 0,
        62, 0, 57, 0, 62, 0, 0, 0,
      ];

      // Gentle harp arpeggio
      this.schedHarp(roots[bar] + arpOffsets[bar][sub], t, 1.35, 0.065);
      // Warm cello pad on bar downbeat
      if (sub === 0) {
        this.schedBowedString(roots[bar] - 12, t, 2.5, 0.05);
      }
      // Lead harp melody
      const mel = melody[step % 64];
      if (mel > 0) {
        this.schedHarp(mel, t, 1.8, 0.095);
      }
    } else if (this.theme === 'dungeon') {
      // A Minor / Phrygian haunting atmospheric theme (76 BPM)
      const bar = Math.floor(step / 8) % 4;
      const sub = step % 8;
      const roots = [45, 41, 43, 40]; // Am - F - G - Em
      const mel = [
        69, 0, 0, 72, 71, 0, 69, 0,
        65, 0, 69, 0, 67, 0, 64, 0,
        67, 0, 0, 71, 69, 0, 67, 0,
        64, 0, 67, 65, 64, 0, 0, 0,
      ];
      if (sub === 0) {
        this.schedBowedString(roots[bar], t, 3.0, 0.06);
        this.schedBowedString(roots[bar] + 7, t, 3.0, 0.035);
      }
      if (sub === 0 || sub === 4 || (this.inCombat && sub % 2 === 0)) {
        this.schedWarDrum(t, sub === 0, this.inCombat && sub % 2 === 1);
      }
      if (this.lowHp && sub === 2) {
        this.schedWarDrum(t, true, false);
      }
      const m = mel[step % 32];
      if (m > 0) {
        this.schedHarp(m, t, 2.0, 0.075);
        if (this.streakTier >= 2 && sub % 4 === 0) {
          this.schedLurHorn(m - 12, t, 0.9, 0.045);
        }
      }
    } else if (this.theme === 'deep') {
      // D Phrygian Deep Realms: Frame drums + Lur-horn + dark tagelharpa
      const bar = Math.floor(step / 8) % 4;
      const sub = step % 8;
      const roots = [38, 39, 36, 38]; // D - Eb - C - D
      const hornMel = [
        50, 0, 0, 0, 57, 0, 0, 0,
        51, 0, 0, 0, 55, 0, 53, 0,
        48, 0, 0, 0, 55, 0, 53, 0,
        50, 0, 57, 0, 50, 0, 0, 0,
      ];
      if (sub === 0) {
        this.schedBowedString(roots[bar], t, 2.4, 0.065);
      }
      if (sub === 0 || sub === 3 || sub === 6) {
        this.schedWarDrum(t, sub === 0, false);
      }
      if (sub === 2 || sub === 5) {
        this.schedWarDrum(t, false, true);
      }
      const h = hornMel[step % 32];
      if (h > 0) {
        this.schedLurHorn(h, t, 1.5, 0.065);
      }
    } else {
      // BOSS THEME: 122 BPM driving war drums + heroic brass + ostinato
      const bar = Math.floor(step / 8) % 4;
      const sub = step % 8;
      const bassLine = [38, 38, 45, 38, 41, 41, 43, 40];
      const lead = [
        62, 0, 62, 65, 69, 0, 67, 65,
        64, 0, 65, 64, 60, 0, 62, 0,
        65, 0, 69, 72, 70, 0, 69, 67,
        69, 0, 67, 65, 64, 62, 60, 0,
      ];
      if (sub % 2 === 0) {
        this.schedWarDrum(t, sub === 0 || sub === 4, false);
      } else {
        this.schedWarDrum(t, false, true);
      }
      this.schedBowedString(bassLine[(bar * 2 + Math.floor(sub / 4)) % bassLine.length], t, 0.25, 0.06);
      const l = lead[step % 32];
      if (l > 0) {
        this.schedLurHorn(l, t, 0.45, 0.075);
      }
    }
  }

  private getStepSeconds(): number {
    // 8th-note grid per BPM
    const bpm =
      this.theme === 'village'
        ? 96
        : this.theme === 'dungeon'
          ? 76
          : this.theme === 'deep'
            ? 92
            : 122;
    return 60 / bpm / 2;
  }

  private startMusicLoop() {
    if (this.musicTimer !== null || typeof window === 'undefined' || !this.ctx) return;
    this.nextStepTime = this.ctx.currentTime + 0.05;

    this.musicTimer = window.setInterval(() => {
      if (!this.musicEnabled || !this.ctx || this.ctx.state !== 'running') return;
      const lookahead = 0.25;
      if (this.nextStepTime < this.ctx.currentTime - 0.5) {
        this.nextStepTime = this.ctx.currentTime + 0.05;
      }
      while (this.nextStepTime < this.ctx.currentTime + lookahead) {
        this.scheduleBeat(this.stepIdx, this.nextStepTime);
        this.stepIdx = (this.stepIdx + 1) % 64;
        this.nextStepTime += this.getStepSeconds();
      }
    }, 90);
  }

  stopMusic() {
    if (this.musicTimer !== null && typeof window !== 'undefined') {
      window.clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
  }
}
