/**
 * 经典挡板打砖块 (Classic Paddle Brick Breaker / Arkanoid)
 * Pure HTML5 Canvas + Procedural Web Audio, zero external dependencies.
 */

const CANVAS_W = 480;
const CANVAS_H = 600;

// Arena geometry (11 columns × crisp beveled bricks, generous ceiling bounce pocket)
const ARENA_LEFT = 12;
const ARENA_RIGHT = 468;
const ARENA_TOP = 12;
const ARENA_BOTTOM = 600;

const COLS = 11;
const BRICK_W = 36;
const BRICK_H = 20;
const GAP_X = 4;
const GAP_Y = 5;
const GRID_W = COLS * BRICK_W + (COLS - 1) * GAP_X; // 436px
const GRID_LEFT = Math.round((CANVAS_W - GRID_W) / 2); // 22px (10px inside each wall)
const GRID_TOP = 64; // 52px ceiling channel above row 0

const PADDLE_Y = 554;
const PADDLE_H = 14;
const PADDLE_BASE_W = 92;
const PADDLE_WIDE_MULT = 1.48;
const PADDLE_KEY_SPEED = 590; // px/s

const BALL_RADIUS = 7;
const BALL_BASE_SPEED = 465; // px/s on Stage 1
const BALL_MAX_SPEED = 600;
const MAX_SUBSTEP_DIST = 2.8;
const MAX_ACTIVE_BALLS = 12;
const MIN_PADDLE_DEG = 22;
const MAX_PADDLE_DEG = 158;
const MIN_VY_RATIO = Math.sin((14 * Math.PI) / 180); // Prevents infinite horizontal loops

const POWERUP_DROP_CHANCE = 0.26;
const POWERUP_FALL_SPEED = 136;
const POWERUP_W = 50;
const POWERUP_H = 20;
const MAX_FALLING_POWERUPS = 5;

const WIDE_DURATION = 14;
const FIREBALL_DURATION = 8;
const LASER_DURATION = 10;
const LASER_INTERVAL = 0.32;
const LASER_SPEED = 780;

const STAGE_CLEAR_DELAY = 2.4;
const INITIAL_LIVES = 3;

const STORAGE_BEST_KEY = 'downdawn_arkanoid_best_score_v1';
const STORAGE_THEME_KEY = 'downdawn_brick_theme_v1';
const STORAGE_SOUND_KEY = 'downdawn_brick_sound_v1';

// Pentatonic C5–C7 frequencies for rising musical combo bounces
const PENTATONIC = [
  523.25, 587.33, 659.25, 783.99, 880.0,
  1046.5, 1174.66, 1318.51, 1567.98, 1760.0, 2093.0,
];

const POWERUP_DEFS = {
  multiball: {
    type: 'multiball',
    symbol: '×3',
    label: '多球裂变',
    toast: '×3 多球裂变!',
    color: '#10B981',
    light: '#34D399',
    dark: '#065F46',
    weight: 28,
  },
  wide: {
    type: 'wide',
    symbol: '↔',
    label: '加宽挡板',
    toast: '↔ 挡板加宽 14s',
    color: '#38BDF8',
    light: '#7DD3FC',
    dark: '#075985',
    weight: 28,
  },
  fireball: {
    type: 'fireball',
    symbol: '🔥',
    label: '穿透火球',
    toast: '🔥 穿透火球 8s',
    color: '#F97316',
    light: '#FDBA74',
    dark: '#9A3412',
    weight: 22,
  },
  laser: {
    type: 'laser',
    symbol: '⚡',
    label: '双管激光',
    toast: '⚡ 双管激光 10s',
    color: '#A855F7',
    light: '#E9D5FF',
    dark: '#581C87',
    weight: 22,
  },
};

const POWERUP_LIST = Object.values(POWERUP_DEFS);

// Vibrant arcade brick color slots (1..6)
const BRICK_PALETTE = {
  '1': { h: 355, s: 90, l: 62 }, // Coral Red
  '2': { h: 24,  s: 94, l: 58 }, // Tangerine
  '3': { h: 46,  s: 92, l: 54 }, // Arcade Gold
  '4': { h: 158, s: 76, l: 46 }, // Emerald
  '5': { h: 199, s: 89, l: 55 }, // Sky Cyan
  '6': { h: 270, s: 82, l: 64 }, // Vivid Violet
};

// 6 Handcrafted Classic Stages (11 columns each)
// Legend: '.' empty, '1'-'6' 1-HP color bricks, 'A' 2-HP Armored, 'H' 3-HP Heavy Armored, 'B' Explosive 💥
const STAGES = [
  {
    name: '彩虹阶梯',
    rows: [
      '11111111111',
      '22222222222',
      '33333333333',
      '.444B4B444.',
      '.555555555.',
      '..6666666..',
    ],
  },
  {
    name: '钻石堡垒',
    rows: [
      '.....A.....',
      '....A5A....',
      '...A545A...',
      '..A54B45A..',
      '.A54BHB45A.',
      '..A54B45A..',
      '...A545A...',
      '....A5A....',
      '.....A.....',
    ],
  },
  {
    name: '像素飞船',
    rows: [
      '..6.....6..',
      '...6...6...',
      '..5555555..',
      '.55B555B55.',
      '55555A55555',
      '5.4444444.5',
      '5.4.....4.5',
      '...33.33...',
    ],
  },
  {
    name: '双塔核心',
    rows: [
      '.AAAA.AAAA.',
      '.11B1.1B11.',
      '.2222.2222.',
      '.3A33.33A3.',
      '.4444.4444.',
      '.55B5.5B55.',
      '.A66A.A66A.',
    ],
  },
  {
    name: '蜂巢矩阵',
    rows: [
      'A2A3A4A3A2A',
      '2B3.4B4.3B2',
      'A3A5A6A5A3A',
      '3.5B6H6B5.3',
      'A4A6A5A6A4A',
      '4B6.5B5.6B4',
      'A5A4A3A4A5A',
    ],
  },
  {
    name: '终极核心',
    rows: [
      'HA111H111AH',
      'A22B222B22A',
      '33A66A66A33',
      '4B6HBHBH6B4',
      '55A66A66A55',
      'A44B444B44A',
      '.HA33H33AH.',
    ],
  },
];

const THEMES = {
  dark: {
    bg: '#171D2E',
    bgTopGlow: 'rgba(56, 189, 248, 0.08)',
    bgBottomVoid: 'rgba(8, 11, 20, 0.56)',
    grid: 'rgba(148, 168, 214, 0.06)',
    wallBorder: 'rgba(148, 168, 214, 0.22)',
    wallGlow: 'rgba(56, 189, 248, 0.14)',
    paddleBodyTop: '#334469',
    paddleBodyBot: '#1d2740',
    paddleStroke: 'rgba(186, 214, 255, 0.34)',
    paddleCap: '#38bdf8',
    paddleCapWide: '#7dd3fc',
    ballCore: '#ffffff',
    ballRim: '#7dd3fc',
    ballTrailRGB: '56, 189, 248',
    aimGuide: 'rgba(125, 211, 252, 0.65)',
    hintBg: 'rgba(17, 21, 33, 0.78)',
    hintBorder: 'rgba(148, 168, 214, 0.24)',
    hintText: '#dbe7ff',
    comboBg: 'rgba(17, 21, 33, 0.82)',
    comboText: '#fde68a',
    brickText: '#ffffff',
    brickTextShadow: 'rgba(9, 13, 24, 0.55)',
    armorTop: '#94a3b8',
    armorMid: '#64748b',
    armorBot: '#334155',
    heavyTop: '#fcd34d',
    heavyMid: '#d97706',
    heavyBot: '#78350f',
    bombTop: '#fb7185',
    bombMid: '#e11d48',
    bombBot: '#881337',
  },
  light: {
    bg: '#f4f7fc',
    bgTopGlow: 'rgba(2, 132, 199, 0.06)',
    bgBottomVoid: 'rgba(203, 213, 225, 0.42)',
    grid: 'rgba(30, 44, 78, 0.055)',
    wallBorder: 'rgba(30, 44, 78, 0.18)',
    wallGlow: 'rgba(2, 132, 199, 0.08)',
    paddleBodyTop: '#334155',
    paddleBodyBot: '#1e293b',
    paddleStroke: 'rgba(15, 23, 42, 0.28)',
    paddleCap: '#0284c7',
    paddleCapWide: '#38bdf8',
    ballCore: '#0f172a',
    ballRim: '#0284c7',
    ballTrailRGB: '2, 132, 199',
    aimGuide: 'rgba(2, 132, 199, 0.62)',
    hintBg: 'rgba(255, 255, 255, 0.88)',
    hintBorder: 'rgba(30, 44, 78, 0.16)',
    hintText: '#1e293b',
    comboBg: 'rgba(255, 255, 255, 0.92)',
    comboText: '#b45309',
    brickText: '#ffffff',
    brickTextShadow: 'rgba(15, 23, 42, 0.38)',
    armorTop: '#94a3b8',
    armorMid: '#64748b',
    armorBot: '#475569',
    heavyTop: '#f59e0b',
    heavyMid: '#b45309',
    heavyBot: '#78350f',
    bombTop: '#f43f5e',
    bombMid: '#be123c',
    bombBot: '#881337',
  },
};

/* ============================================================================
 * Procedural Musical Web Audio Synth
 * ========================================================================== */
class SoundEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.noiseBuffer = null;
    this.enabled = true;
    this.lastHitAt = 0;
    this.lastWallAt = 0;
    this.lastLaserAt = 0;
    this.lastBoomAt = 0;
  }

  ensureContext() {
    if (!this.enabled) return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();

      const comp = this.ctx.createDynamicsCompressor();
      comp.threshold.value = -16;
      comp.knee.value = 18;
      comp.ratio.value = 6;
      comp.attack.value = 0.003;
      comp.release.value = 0.12;

      const gain = this.ctx.createGain();
      gain.gain.value = 0.32;
      comp.connect(gain);
      gain.connect(this.ctx.destination);
      this.master = comp;

      // Pre-build short noise buffer for explosive booms
      const len = Math.floor(this.ctx.sampleRate * 0.35);
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 1.8);
      }
      this.noiseBuffer = buf;
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  playPaddleBoop(relOffset = 0) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const baseFreq = 310 + Math.abs(relOffset) * 110;

    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(baseFreq, now);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * 1.42, now + 0.055);

    env.gain.setValueAtTime(0.001, now);
    env.gain.linearRampToValueAtTime(0.26, now + 0.006);
    env.gain.exponentialRampToValueAtTime(0.001, now + 0.095);

    osc.connect(env);
    env.connect(this.master);
    osc.start(now);
    osc.stop(now + 0.1);
  }

  playWallTick() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    if (now - this.lastWallAt < 0.055) return;
    this.lastWallAt = now;

    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(250, now);
    osc.frequency.exponentialRampToValueAtTime(160, now + 0.032);

    env.gain.setValueAtTime(0.08, now);
    env.gain.exponentialRampToValueAtTime(0.001, now + 0.04);

    osc.connect(env);
    env.connect(this.master);
    osc.start(now);
    osc.stop(now + 0.045);
  }

  playBrickHit(combo, destroyed, armored) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    if (now - this.lastHitAt < 0.028) return;
    this.lastHitAt = now;

    const idx = Math.min(PENTATONIC.length - 1, Math.max(0, combo - 1) % PENTATONIC.length);
    const freq = PENTATONIC[idx] * (armored && !destroyed ? 0.75 : 1);

    const osc = ctx.createOscillator();
    const overtone = ctx.createOscillator();
    const env = ctx.createGain();
    const overGain = ctx.createGain();

    osc.type = destroyed ? 'triangle' : 'sine';
    osc.frequency.setValueAtTime(freq, now);
    if (destroyed) {
      osc.frequency.exponentialRampToValueAtTime(freq * 1.18, now + 0.065);
    }

    overtone.type = 'sine';
    overtone.frequency.setValueAtTime(freq * 2, now);
    overGain.gain.setValueAtTime(destroyed ? 0.2 : 0.12, now);
    overGain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);

    env.gain.setValueAtTime(0.001, now);
    env.gain.linearRampToValueAtTime(destroyed ? 0.25 : 0.18, now + 0.004);
    env.gain.exponentialRampToValueAtTime(0.001, now + (destroyed ? 0.13 : 0.085));

    osc.connect(env);
    overtone.connect(overGain);
    overGain.connect(env);
    env.connect(this.master);

    osc.start(now);
    overtone.start(now);
    osc.stop(now + 0.14);
    overtone.stop(now + 0.06);
  }

  playExplosion() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    if (now - this.lastBoomAt < 0.045) return;
    this.lastBoomAt = now;

    // Sub-bass punch
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(145, now);
    osc.frequency.exponentialRampToValueAtTime(34, now + 0.28);

    env.gain.setValueAtTime(0.001, now);
    env.gain.linearRampToValueAtTime(0.45, now + 0.008);
    env.gain.exponentialRampToValueAtTime(0.001, now + 0.3);

    osc.connect(env);
    env.connect(this.master);
    osc.start(now);
    osc.stop(now + 0.32);

    // Filtered crackle burst
    if (this.noiseBuffer) {
      const noise = ctx.createBufferSource();
      noise.buffer = this.noiseBuffer;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(1100, now);
      filter.frequency.exponentialRampToValueAtTime(180, now + 0.26);

      const nEnv = ctx.createGain();
      nEnv.gain.setValueAtTime(0.32, now);
      nEnv.gain.exponentialRampToValueAtTime(0.001, now + 0.28);

      noise.connect(filter);
      filter.connect(nEnv);
      nEnv.connect(this.master);
      noise.start(now);
      noise.stop(now + 0.3);
    }
  }

  playLaserPew() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    if (now - this.lastLaserAt < 0.07) return;
    this.lastLaserAt = now;

    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const env = ctx.createGain();

    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(1480, now);
    osc.frequency.exponentialRampToValueAtTime(360, now + 0.085);

    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1600, now);
    filter.Q.value = 1.6;

    env.gain.setValueAtTime(0.001, now);
    env.gain.linearRampToValueAtTime(0.16, now + 0.004);
    env.gain.exponentialRampToValueAtTime(0.001, now + 0.09);

    osc.connect(filter);
    filter.connect(env);
    env.connect(this.master);
    osc.start(now);
    osc.stop(now + 0.095);
  }

  playPowerup(type) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const chordMap = {
      multiball: [587.33, 880.0, 1174.66],
      wide: [523.25, 659.25, 1046.5],
      fireball: [440.0, 659.25, 987.77],
      laser: [659.25, 987.77, 1318.51],
    };
    const notes = chordMap[type] || [523.25, 783.99, 1046.5];
    notes.forEach((f, i) => {
      const t = now + i * 0.048;
      const osc = ctx.createOscillator();
      const env = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, t);
      env.gain.setValueAtTime(0.001, t);
      env.gain.linearRampToValueAtTime(0.24, t + 0.006);
      env.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
      osc.connect(env);
      env.connect(this.master);
      osc.start(t);
      osc.stop(t + 0.17);
    });
  }

  playLaunch() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(340, now);
    osc.frequency.exponentialRampToValueAtTime(620, now + 0.065);
    env.gain.setValueAtTime(0.16, now);
    env.gain.exponentialRampToValueAtTime(0.001, now + 0.075);
    osc.connect(env);
    env.connect(this.master);
    osc.start(now);
    osc.stop(now + 0.08);
  }

  playStageClear() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.51];
    notes.forEach((f, i) => {
      const t = now + i * 0.075;
      const osc = ctx.createOscillator();
      const env = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, t);
      env.gain.setValueAtTime(0.001, t);
      env.gain.linearRampToValueAtTime(0.25, t + 0.008);
      env.gain.exponentialRampToValueAtTime(0.001, t + 0.26);
      osc.connect(env);
      env.connect(this.master);
      osc.start(t);
      osc.stop(t + 0.28);
    });
  }

  playLifeLost() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const notes = [392.0, 311.13, 246.94];
    notes.forEach((f, i) => {
      const t = now + i * 0.095;
      const osc = ctx.createOscillator();
      const env = ctx.createGain();
      osc.type = 'sawtooth';
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 900;
      osc.frequency.setValueAtTime(f, t);
      env.gain.setValueAtTime(0.001, t);
      env.gain.linearRampToValueAtTime(0.18, t + 0.008);
      env.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
      osc.connect(filter);
      filter.connect(env);
      env.connect(this.master);
      osc.start(t);
      osc.stop(t + 0.2);
    });
  }

  playGameOver() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const notes = [440, 392, 349.23, 261.63];
    notes.forEach((f, i) => {
      const t = now + i * 0.12;
      const osc = ctx.createOscillator();
      const env = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, t);
      env.gain.setValueAtTime(0.001, t);
      env.gain.linearRampToValueAtTime(0.22, t + 0.01);
      env.gain.exponentialRampToValueAtTime(0.001, t + 0.3);
      osc.connect(env);
      env.connect(this.master);
      osc.start(t);
      osc.stop(t + 0.32);
    });
  }
}

/* ============================================================================
 * Geometry & Drawing Helpers
 * ========================================================================== */
function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

function drawRoundedRect(ctx, x, y, w, h, r) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

function getNormalBrickColors(colorKey, isLight) {
  const p = BRICK_PALETTE[colorKey] || BRICK_PALETTE['5'];
  const l = isLight ? Math.max(40, p.l - 7) : p.l;
  return {
    top: `hsl(${p.h}, ${Math.min(98, p.s + 4)}%, ${Math.min(78, l + 13)}%)`,
    mid: `hsl(${p.h}, ${p.s}%, ${l}%)`,
    bot: `hsl(${p.h}, ${p.s}%, ${Math.max(24, l - 16)}%)`,
    spark: `hsl(${p.h}, 95%, 68%)`,
  };
}

function pickWeightedPowerupType() {
  const total = POWERUP_LIST.reduce((acc, p) => acc + p.weight, 0);
  let r = Math.random() * total;
  for (const p of POWERUP_LIST) {
    r -= p.weight;
    if (r <= 0) return p.type;
  }
  return 'multiball';
}

function normalizePowerupType(input) {
  if (!input) return pickWeightedPowerupType();
  const key = String(input).toLowerCase().trim();
  if (key === 'multiball' || key === 'multi' || key === 'x3' || key === '×3') return 'multiball';
  if (key === 'wide' || key === 'expand' || key === 'paddle' || key === '↔') return 'wide';
  if (key === 'fireball' || key === 'fire' || key === '🔥') return 'fireball';
  if (key === 'laser' || key === 'lasers' || key === '⚡') return 'laser';
  return POWERUP_DEFS[key] ? key : 'multiball';
}

/* ============================================================================
 * Main Arkanoid / Classic Paddle Brick Breaker Controller
 * ========================================================================== */
class PaddleBrickGame {
  constructor() {
    this.canvas = document.getElementById('gameCanvas');
    this.ctx = this.canvas.getContext('2d');
    this.sound = new SoundEngine();

    this.ui = {
      themeBtn: document.getElementById('themeBtn'),
      stageNameBadge: document.getElementById('stageNameBadge'),
      scoreVal: document.getElementById('scoreVal'),
      bestScoreVal: document.getElementById('bestScoreVal'),
      stageVal: document.getElementById('stageVal'),
      livesVal: document.getElementById('livesVal'),
      ballCounterBadge: document.getElementById('ballCounterBadge'),

      buffRowMultiball: document.getElementById('buffRowMultiball'),
      buffRowWide: document.getElementById('buffRowWide'),
      buffRowFireball: document.getElementById('buffRowFireball'),
      buffRowLaser: document.getElementById('buffRowLaser'),

      buffMetaMultiball: document.getElementById('buffMetaMultiball'),
      buffMetaWide: document.getElementById('buffMetaWide'),
      buffMetaFireball: document.getElementById('buffMetaFireball'),
      buffMetaLaser: document.getElementById('buffMetaLaser'),

      buffBarMultiball: document.getElementById('buffBarMultiball'),
      buffBarWide: document.getElementById('buffBarWide'),
      buffBarFireball: document.getElementById('buffBarFireball'),
      buffBarLaser: document.getElementById('buffBarLaser'),

      pauseBtn: document.getElementById('pauseBtn'),
      pauseBtnText: document.getElementById('pauseBtnText'),
      restartBtn: document.getElementById('restartBtn'),
      soundBtn: document.getElementById('soundBtn'),

      pauseOverlay: document.getElementById('pauseOverlay'),
      resumeOverlayBtn: document.getElementById('resumeOverlayBtn'),

      stageClearOverlay: document.getElementById('stageClearOverlay'),
      clearTitle: document.getElementById('clearTitle'),
      clearBonusText: document.getElementById('clearBonusText'),
      nextStageName: document.getElementById('nextStageName'),
      clearProgressFill: document.getElementById('clearProgressFill'),
      nextStageBtn: document.getElementById('nextStageBtn'),

      gameoverOverlay: document.getElementById('gameoverOverlay'),
      newRecordBadge: document.getElementById('newRecordBadge'),
      goScore: document.getElementById('goScore'),
      goStage: document.getElementById('goStage'),
      goBestScore: document.getElementById('goBestScore'),
      goRestartBtn: document.getElementById('goRestartBtn'),
    };

    this.reducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.theme = this.loadTheme();
    this.sound.enabled = this.loadSoundPref();
    this.bestScore = this.loadBestScore();

    this.dpr = 1;
    this.nextId = 1;
    this.animTime = 0;
    this.lastFrameTime = 0;

    // Input state
    this.keys = { left: false, right: false };
    this.touchPointerId = null;
    this.touchDownPos = null;
    this.touchDragged = false;

    // Visual effects
    this.particles = [];
    this.shockwaves = [];
    this.floatTexts = [];
    this.pendingExplosions = [];
    this.shakeTimer = 0;
    this.shakeAmp = 0;
    this.turretFlash = 0;

    this.applyTheme(this.theme);
    this.syncSoundButton();
    this.setupCanvasScale();
    this.bindEvents();
    this.resetGame();
    this.exposeDebug();

    requestAnimationFrame((ts) => this.loop(ts));
  }

  /* ---- Persistence ---- */
  loadBestScore() {
    try {
      const val = parseInt(localStorage.getItem(STORAGE_BEST_KEY), 10);
      return Number.isFinite(val) && val > 0 ? val : 0;
    } catch {
      return 0;
    }
  }

  saveBestScore(val) {
    try {
      localStorage.setItem(STORAGE_BEST_KEY, String(val));
    } catch {
      // ignore storage errors
    }
  }

  loadTheme() {
    try {
      const saved = localStorage.getItem(STORAGE_THEME_KEY);
      if (saved === 'light' || saved === 'dark') return saved;
    } catch {
      // ignore
    }
    return 'dark';
  }

  applyTheme(theme) {
    this.theme = theme === 'light' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', this.theme);
    try {
      localStorage.setItem(STORAGE_THEME_KEY, this.theme);
    } catch {
      // ignore
    }
  }

  loadSoundPref() {
    try {
      return localStorage.getItem(STORAGE_SOUND_KEY) !== 'off';
    } catch {
      return true;
    }
  }

  syncSoundButton() {
    const on = this.sound.enabled;
    this.ui.soundBtn.textContent = on ? '音效：开' : '音效：关';
    this.ui.soundBtn.setAttribute('aria-pressed', String(on));
  }

  setupCanvasScale() {
    this.dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    this.canvas.width = Math.round(CANVAS_W * this.dpr);
    this.canvas.height = Math.round(CANVAS_H * this.dpr);
  }

  /* ---- Game Lifecycle ---- */
  resetGame() {
    this.score = 0;
    this.lives = INITIAL_LIVES;
    this.beatRecordThisRun = false;
    this.phaseBeforePause = 'ready';
    this.loadStage(1, true);
  }

  getStageMeta(stageNum) {
    const safeStage = Math.max(1, Math.floor(stageNum));
    const idx = (safeStage - 1) % STAGES.length;
    const loop = Math.floor((safeStage - 1) / STAGES.length);
    const blueprint = STAGES[idx];
    const displayName = loop > 0 ? `${blueprint.name} +${loop}` : blueprint.name;
    return { stageNum: safeStage, idx, loop, blueprint, displayName };
  }

  getBallSpeedForStage(stageNum) {
    const boost = (stageNum - 1) * 14;
    return Math.min(BALL_MAX_SPEED, BALL_BASE_SPEED + boost);
  }

  loadStage(stageNum, isFreshRun = false) {
    const meta = this.getStageMeta(stageNum);
    this.stage = meta.stageNum;
    this.stageName = meta.displayName;
    this.stageLoop = meta.loop;
    this.phase = 'ready';
    this.phaseBeforePause = 'ready';
    this.combo = 0;
    this.stageClearTimer = 0;

    if (isFreshRun || this.lives <= 0) {
      if (this.lives <= 0) this.lives = INITIAL_LIVES;
    }
    this.ui.gameoverOverlay.hidden = true;
    this.ui.pauseOverlay.hidden = true;
    this.ui.stageClearOverlay.hidden = true;

    // Reset paddle & buffs cleanly per stage (wide/fireball/laser reset cleanly on new stage)
    this.buffs = { wide: 0, fireball: 0, laser: 0 };
    this.laserCooldown = 0;
    this.turretFlash = 0;

    this.paddle = {
      x: CANVAS_W / 2,
      y: PADDLE_Y,
      width: PADDLE_BASE_W,
      targetWidth: PADDLE_BASE_W,
      h: PADDLE_H,
      vx: 0,
      hitFlash: 0,
      recoil: 0,
    };

    this.powerups = [];
    this.lasers = [];
    this.particles = [];
    this.shockwaves = [];
    this.floatTexts = [];
    this.pendingExplosions = [];
    this.shakeTimer = 0;
    this.shakeAmp = 0;

    this.buildBricks(meta.blueprint, meta.loop);
    this.spawnMagnetizedBall();
    this.updateHUD();
  }

  buildBricks(blueprint, loopBoost) {
    this.bricks = [];
    blueprint.rows.forEach((rowStr, r) => {
      for (let c = 0; c < COLS && c < rowStr.length; c++) {
        const ch = rowStr[c];
        if (!ch || ch === '.' || ch === ' ') continue;

        const x = GRID_LEFT + c * (BRICK_W + GAP_X);
        const y = GRID_TOP + r * (BRICK_H + GAP_Y);

        let type = 'normal';
        let hp = 1 + loopBoost;
        let colorKey = ch;
        let points = 50;

        if (ch === 'A') {
          type = 'armored';
          hp = 2 + loopBoost;
          points = 110;
        } else if (ch === 'H') {
          type = 'heavy';
          hp = 3 + loopBoost;
          points = 180;
        } else if (ch === 'B') {
          type = 'explosive';
          hp = 1;
          points = 140;
        }

        this.bricks.push({
          id: this.nextId++,
          col: c,
          row: r,
          x,
          y,
          w: BRICK_W,
          h: BRICK_H,
          type,
          colorKey,
          hp,
          maxHp: hp,
          points,
          hitFlash: 0,
          detonated: false,
        });
      }
    });
  }

  createBall(x, y, vx, vy, speed) {
    return {
      id: this.nextId++,
      x,
      y,
      vx,
      vy,
      speed,
      r: BALL_RADIUS,
      stuck: false,
      stuckOffset: 0,
      trail: [],
    };
  }

  spawnMagnetizedBall() {
    const speed = this.getBallSpeedForStage(this.stage);
    const ball = this.createBall(
      this.paddle.x,
      this.paddle.y - this.paddle.h / 2 - BALL_RADIUS - 1,
      0,
      0,
      speed
    );
    ball.stuck = true;
    ball.stuckOffset = 0;
    this.balls = [ball];
  }

  getLaunchAngleDeg() {
    // Slight English from paddle motion, defaulting to crisp 74° up-right so it immediately breaks cleanly
    const bias = clamp(this.paddle.vx / 480, -1, 1);
    if (Math.abs(bias) > 0.08) {
      return clamp(90 - bias * 30, 52, 128);
    }
    return 74;
  }

  releaseBall(ball, angleDegOverride) {
    const deg = typeof angleDegOverride === 'number' && Number.isFinite(angleDegOverride)
      ? clamp(angleDegOverride, MIN_PADDLE_DEG, MAX_PADDLE_DEG)
      : this.getLaunchAngleDeg();
    const rad = (deg * Math.PI) / 180;
    ball.stuck = false;
    ball.vx = Math.cos(rad) * ball.speed;
    ball.vy = -Math.sin(rad) * ball.speed;
    this.enforceMinVertical(ball);
  }

  launch(angleDegOverride) {
    if (this.phase === 'stage_clear') {
      this.advanceToNextStage();
      return true;
    }
    if (this.phase !== 'ready') return false;
    this.sound.ensureContext();
    let launched = false;
    for (const ball of this.balls) {
      if (ball.stuck) {
        this.releaseBall(ball, angleDegOverride);
        launched = true;
      }
    }
    if (launched) {
      this.phase = 'playing';
      this.sound.playLaunch();
      this.updateHUD();
    }
    return launched;
  }

  advanceToNextStage() {
    if (this.phase !== 'stage_clear') return;
    this.loadStage(this.stage + 1, false);
  }

  togglePause() {
    if (this.phase === 'gameover' || this.phase === 'stage_clear') return;
    if (this.phase === 'paused') {
      this.phase = this.phaseBeforePause || 'playing';
      this.ui.pauseOverlay.hidden = true;
    } else {
      this.phaseBeforePause = this.phase;
      this.phase = 'paused';
      this.ui.pauseOverlay.hidden = false;
    }
    this.updateHUD();
  }

  movePaddleTo(targetX) {
    const halfW = this.paddle.width / 2;
    const prevX = this.paddle.x;
    this.paddle.x = clamp(targetX, ARENA_LEFT + halfW, ARENA_RIGHT - halfW);
    const dx = this.paddle.x - prevX;
    this.paddle.vx = clamp(dx * 60, -900, 900);

    for (const ball of this.balls) {
      if (ball.stuck) {
        ball.x = clamp(
          this.paddle.x + ball.stuckOffset,
          ARENA_LEFT + ball.r,
          ARENA_RIGHT - ball.r
        );
        ball.y = this.paddle.y - this.paddle.h / 2 - ball.r - 1;
      }
    }
    return this.paddle.x;
  }

  /* ---- Input Binding ---- */
  bindEvents() {
    window.addEventListener('resize', () => this.setupCanvasScale());

    this.ui.themeBtn.addEventListener('click', (e) => {
      e.currentTarget.blur();
      this.applyTheme(this.theme === 'dark' ? 'light' : 'dark');
    });

    this.ui.soundBtn.addEventListener('click', (e) => {
      e.currentTarget.blur();
      this.sound.enabled = !this.sound.enabled;
      try {
        localStorage.setItem(STORAGE_SOUND_KEY, this.sound.enabled ? 'on' : 'off');
      } catch {
        // ignore
      }
      this.syncSoundButton();
      if (this.sound.enabled) this.sound.playLaunch();
    });

    this.ui.pauseBtn.addEventListener('click', (e) => {
      e.currentTarget.blur();
      this.togglePause();
    });

    this.ui.resumeOverlayBtn.addEventListener('click', (e) => {
      e.currentTarget.blur();
      if (this.phase === 'paused') this.togglePause();
    });

    this.ui.restartBtn.addEventListener('click', (e) => {
      e.currentTarget.blur();
      this.resetGame();
    });

    this.ui.goRestartBtn.addEventListener('click', (e) => {
      e.currentTarget.blur();
      this.resetGame();
    });

    this.ui.nextStageBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      e.currentTarget.blur();
      this.advanceToNextStage();
    });

    this.ui.stageClearOverlay.addEventListener('click', () => {
      this.advanceToNextStage();
    });

    window.addEventListener('keydown', (e) => {
      if (e.code === 'ArrowLeft' || e.code === 'KeyA') {
        this.keys.left = true;
      } else if (e.code === 'ArrowRight' || e.code === 'KeyD') {
        this.keys.right = true;
      } else if (e.code === 'Space') {
        e.preventDefault();
        if (this.phase === 'ready') {
          this.launch();
        } else if (this.phase === 'stage_clear') {
          this.advanceToNextStage();
        } else if (this.phase === 'paused') {
          this.togglePause();
        }
      } else if (e.code === 'KeyP' || e.code === 'Escape') {
        if (this.phase === 'playing' || this.phase === 'ready' || this.phase === 'paused') {
          e.preventDefault();
          this.togglePause();
        }
      } else if (e.code === 'Enter') {
        if (this.phase === 'gameover') {
          e.preventDefault();
          this.resetGame();
        } else if (this.phase === 'stage_clear') {
          e.preventDefault();
          this.advanceToNextStage();
        }
      }
    });

    window.addEventListener('keyup', (e) => {
      if (e.code === 'ArrowLeft' || e.code === 'KeyA') {
        this.keys.left = false;
      } else if (e.code === 'ArrowRight' || e.code === 'KeyD') {
        this.keys.right = false;
      }
    });

    window.addEventListener('blur', () => {
      this.keys.left = false;
      this.keys.right = false;
    });

    const getCanvasX = (ev) => {
      const rect = this.canvas.getBoundingClientRect();
      return ((ev.clientX - rect.left) / rect.width) * CANVAS_W;
    };

    this.canvas.addEventListener('pointermove', (ev) => {
      if (this.phase === 'paused' || this.phase === 'gameover') return;
      const cx = getCanvasX(ev);
      if (ev.pointerType === 'touch') {
        if (this.touchPointerId !== ev.pointerId) return;
        if (this.touchDownPos && Math.abs(ev.clientX - this.touchDownPos.x) > 10) {
          this.touchDragged = true;
        }
      }
      this.movePaddleTo(cx);
    });

    this.canvas.addEventListener('pointerdown', (ev) => {
      if (ev.button !== 0 && ev.pointerType === 'mouse') return;
      this.sound.ensureContext();
      if (this.phase === 'paused' || this.phase === 'gameover') return;

      const cx = getCanvasX(ev);
      this.movePaddleTo(cx);

      if (ev.pointerType === 'touch') {
        this.touchPointerId = ev.pointerId;
        this.touchDownPos = { x: ev.clientX, y: ev.clientY };
        this.touchDragged = false;
        this.canvas.setPointerCapture(ev.pointerId);
      } else {
        if (this.phase === 'ready') {
          this.launch();
        } else if (this.phase === 'stage_clear') {
          this.advanceToNextStage();
        }
      }
    });

    const endTouch = (ev) => {
      if (this.touchPointerId !== ev.pointerId) return;
      const wasTap = !this.touchDragged;
      this.touchPointerId = null;
      this.touchDownPos = null;
      this.touchDragged = false;
      if (this.canvas.hasPointerCapture(ev.pointerId)) {
        this.canvas.releasePointerCapture(ev.pointerId);
      }
      if (wasTap) {
        if (this.phase === 'ready') {
          this.launch();
        } else if (this.phase === 'stage_clear') {
          this.advanceToNextStage();
        }
      }
    };

    this.canvas.addEventListener('pointerup', endTouch);
    this.canvas.addEventListener('pointercancel', endTouch);
  }

  /* ---- Score, Combo & Juice Helpers ---- */
  getComboMultiplier() {
    if (this.combo >= 18) return 5;
    if (this.combo >= 12) return 4;
    if (this.combo >= 7) return 3;
    if (this.combo >= 3) return 2;
    return 1;
  }

  addScore(amount) {
    this.score += Math.round(amount);
    if (this.score > this.bestScore) {
      this.bestScore = this.score;
      this.beatRecordThisRun = true;
      this.saveBestScore(this.bestScore);
    }
  }

  triggerShake(amp, duration = 0.16) {
    if (this.reducedMotion) return;
    this.shakeAmp = Math.max(this.shakeAmp, amp);
    this.shakeTimer = Math.max(this.shakeTimer, duration);
  }

  spawnParticles(x, y, color, count, speedMin = 60, speedMax = 240, sizeMin = 2, sizeMax = 4.5) {
    if (this.reducedMotion && count > 6) count = 6;
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = speedMin + Math.random() * (speedMax - speedMin);
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        size: sizeMin + Math.random() * (sizeMax - sizeMin),
        color,
        alpha: 1,
        life: 0.28 + Math.random() * 0.28,
        maxLife: 0.56,
        gravity: 240,
      });
    }
    if (this.particles.length > 260) {
      this.particles.splice(0, this.particles.length - 260);
    }
  }

  spawnFloatText(x, y, text, color, scale = 1) {
    this.floatTexts.push({
      x: clamp(x, ARENA_LEFT + 34, ARENA_RIGHT - 34),
      y,
      text,
      color,
      scale,
      life: 0.78,
      maxLife: 0.78,
    });
  }

  /* ---- Power-Up Spawning & Activation ---- */
  spawnPowerup(typeInput, x, y) {
    const type = normalizePowerupType(typeInput);
    const def = POWERUP_DEFS[type];
    const px = clamp(
      typeof x === 'number' && Number.isFinite(x) ? x : this.paddle.x,
      ARENA_LEFT + POWERUP_W / 2 + 4,
      ARENA_RIGHT - POWERUP_W / 2 - 4
    );
    const py = typeof y === 'number' && Number.isFinite(y) ? y : 210;

    const capsule = {
      id: this.nextId++,
      type,
      x: px,
      y: py,
      w: POWERUP_W,
      h: POWERUP_H,
      vy: POWERUP_FALL_SPEED,
      phase: Math.random() * Math.PI * 2,
    };
    this.powerups.push(capsule);
    return { id: capsule.id, type: def.type, x: capsule.x, y: capsule.y };
  }

  maybeDropPowerup(brick) {
    if (this.powerups.length >= MAX_FALLING_POWERUPS) return;
    if (Math.random() > POWERUP_DROP_CHANCE) return;
    const type = pickWeightedPowerupType();
    this.spawnPowerup(type, brick.x + brick.w / 2, brick.y + brick.h / 2);
  }

  applyPowerup(type) {
    const def = POWERUP_DEFS[type];
    if (!def) return;

    this.sound.playPowerup(type);
    this.addScore(150);
    this.spawnParticles(this.paddle.x, this.paddle.y - 6, def.light, 16, 70, 220, 2.2, 4.5);
    this.spawnFloatText(this.paddle.x, this.paddle.y - 24, def.toast, def.light, 1.06);

    if (type === 'multiball') {
      // Release any stuck ball first
      for (const b of this.balls) {
        if (b.stuck) {
          this.releaseBall(b);
          if (this.phase === 'ready') this.phase = 'playing';
        }
      }
      const existing = [...this.balls];
      for (const b of existing) {
        if (this.balls.length >= MAX_ACTIVE_BALLS) break;
        const baseAngle = Math.atan2(b.vy, b.vx);
        const offsets = [-0.36, 0.36];
        for (const off of offsets) {
          if (this.balls.length >= MAX_ACTIVE_BALLS) break;
          const a = baseAngle + off;
          const nb = this.createBall(
            b.x,
            b.y,
            Math.cos(a) * b.speed,
            Math.sin(a) * b.speed,
            b.speed
          );
          this.enforceMinVertical(nb);
          this.balls.push(nb);
        }
      }
    } else if (type === 'wide') {
      this.buffs.wide = WIDE_DURATION;
      this.paddle.targetWidth = Math.round(PADDLE_BASE_W * PADDLE_WIDE_MULT);
    } else if (type === 'fireball') {
      this.buffs.fireball = FIREBALL_DURATION;
    } else if (type === 'laser') {
      this.buffs.laser = LASER_DURATION;
      this.laserCooldown = Math.min(this.laserCooldown, 0.06);
    }

    this.updateHUD();
  }

  /* ---- Brick Damage & Explosive Chains ---- */
  damageBrick(brick, dmg, hitX, hitY, source = 'ball') {
    if (!brick || brick.hp <= 0) return;

    brick.hp -= dmg;
    brick.hitFlash = 1.0;

    const cx = brick.x + brick.w / 2;
    const cy = brick.y + brick.h / 2;
    const isLight = this.theme === 'light';

    if (brick.hp <= 0) {
      this.combo += 1;
      const mult = this.getComboMultiplier();
      const gained = brick.points * mult;
      this.addScore(gained);

      // Remove brick
      const idx = this.bricks.indexOf(brick);
      if (idx !== -1) this.bricks.splice(idx, 1);

      if (brick.type === 'explosive') {
        this.detonateBrick(brick);
      } else {
        const sparkColor =
          brick.type === 'heavy'
            ? '#fcd34d'
            : brick.type === 'armored'
              ? '#cbd5e1'
              : getNormalBrickColors(brick.colorKey, isLight).spark;

        const pCount = source === 'fireball' ? 14 : 10;
        this.spawnParticles(cx, cy, sparkColor, pCount, 65, 220, 2, 4.4);
        if (source === 'fireball') {
          this.spawnParticles(cx, cy, '#fb923c', 7, 80, 200, 2.5, 4.8);
        }
        this.sound.playBrickHit(this.combo, true, brick.type !== 'normal');
        if (mult >= 2 || brick.points >= 110) {
          this.spawnFloatText(
            cx,
            cy - 4,
            mult >= 2 ? `+${gained} ×${mult}` : `+${gained}`,
            mult >= 3 ? '#fde68a' : sparkColor,
            mult >= 3 ? 1.05 : 0.92
          );
        }
      }

      if (source !== 'explosion' || Math.random() < 0.45) {
        this.maybeDropPowerup(brick);
      }
    } else {
      // Survived armored hit
      this.combo += 1;
      this.addScore(20);
      this.sound.playBrickHit(this.combo, false, true);
      const chipColor = brick.type === 'heavy' ? '#fde68a' : '#e2e8f0';
      this.spawnParticles(hitX, hitY, chipColor, 6, 50, 150, 1.8, 3.2);
    }
  }

  detonateBrick(brick) {
    if (brick.detonated) return;
    brick.detonated = true;

    const cx = brick.x + brick.w / 2;
    const cy = brick.y + brick.h / 2;

    this.sound.playExplosion();
    this.triggerShake(6.5, 0.22);

    this.shockwaves.push({
      x: cx,
      y: cy,
      r: 10,
      maxR: 112,
      life: 0.34,
      maxLife: 0.34,
    });

    this.spawnParticles(cx, cy, '#fb7185', 16, 90, 310, 2.6, 5.2);
    this.spawnParticles(cx, cy, '#facc15', 12, 70, 250, 2.2, 4.5);
    this.spawnFloatText(cx, cy - 8, 'BOOM!', '#fde047', 1.15);

    // Damage 3×3 neighborhood
    const neighbors = this.bricks.filter(
      (b) =>
        b !== brick &&
        b.hp > 0 &&
        Math.abs(b.col - brick.col) <= 1 &&
        Math.abs(b.row - brick.row) <= 1
    );

    for (const nb of neighbors) {
      if (nb.type === 'explosive' && !nb.detonated) {
        if (!this.pendingExplosions.some((pe) => pe.brick === nb)) {
          this.pendingExplosions.push({ brick: nb, timer: 0.065 });
        }
      } else {
        this.damageBrick(nb, 2, nb.x + nb.w / 2, nb.y + nb.h / 2, 'explosion');
      }
    }
  }

  /* ---- Physics & Collision ---- */
  enforceMinVertical(ball) {
    const minVy = ball.speed * MIN_VY_RATIO;
    if (Math.abs(ball.vy) < minVy) {
      const signY = ball.vy === 0 ? -1 : Math.sign(ball.vy);
      const signX = ball.vx === 0 ? 1 : Math.sign(ball.vx);
      ball.vy = signY * minVy;
      ball.vx = signX * Math.sqrt(Math.max(1, ball.speed * ball.speed - ball.vy * ball.vy));
    }
  }

  hasNeighborBrick(brick, dCol, dRow) {
    const tc = brick.col + dCol;
    const tr = brick.row + dRow;
    for (let i = 0; i < this.bricks.length; i++) {
      const b = this.bricks[i];
      if (b.hp > 0 && b.col === tc && b.row === tr) return true;
    }
    return false;
  }

  stepBall(ball, stepDt) {
    ball.x += ball.vx * stepDt;
    ball.y += ball.vy * stepDt;

    // 1) Arena Wall Collisions
    if (ball.x - ball.r < ARENA_LEFT) {
      ball.x = ARENA_LEFT + ball.r;
      ball.vx = Math.abs(ball.vx);
      this.enforceMinVertical(ball);
      this.sound.playWallTick();
      this.spawnParticles(ARENA_LEFT + 2, ball.y, '#7dd3fc', 3, 35, 110, 1.5, 2.6);
    } else if (ball.x + ball.r > ARENA_RIGHT) {
      ball.x = ARENA_RIGHT - ball.r;
      ball.vx = -Math.abs(ball.vx);
      this.enforceMinVertical(ball);
      this.sound.playWallTick();
      this.spawnParticles(ARENA_RIGHT - 2, ball.y, '#7dd3fc', 3, 35, 110, 1.5, 2.6);
    }

    if (ball.y - ball.r < ARENA_TOP) {
      ball.y = ARENA_TOP + ball.r;
      ball.vy = Math.abs(ball.vy);
      this.enforceMinVertical(ball);
      this.sound.playWallTick();
      this.spawnParticles(ball.x, ARENA_TOP + 2, '#7dd3fc', 3, 35, 110, 1.5, 2.6);
    }

    // 2) Bottom Paddle Collision (only when descending)
    if (ball.vy > 0) {
      const px1 = this.paddle.x - this.paddle.width / 2;
      const px2 = this.paddle.x + this.paddle.width / 2;
      const py1 = this.paddle.y - this.paddle.h / 2;
      const py2 = this.paddle.y + this.paddle.h / 2;

      const cx = clamp(ball.x, px1, px2);
      const cy = clamp(ball.y, py1, py2);
      const dx = ball.x - cx;
      const dy = ball.y - cy;

      if (dx * dx + dy * dy <= ball.r * ball.r && ball.y <= py2 + 2) {
        const rel = clamp((ball.x - this.paddle.x) / (this.paddle.width / 2), -1, 1);
        const english = clamp(this.paddle.vx / 1100, -0.18, 0.18);
        let effRel = clamp(rel + english * 0.35, -1, 1);

        // Prevent exact vertical dead-center loops
        if (Math.abs(effRel) < 0.04) {
          effRel = (ball.vx >= 0 ? 1 : -1) * 0.05;
        }

        // Authentic controllable Arkanoid bounce angle: 22° (right edge) to 158° (left edge)
        const deg = clamp(90 - effRel * 68, MIN_PADDLE_DEG, MAX_PADDLE_DEG);
        const rad = (deg * Math.PI) / 180;
        ball.vx = Math.cos(rad) * ball.speed;
        ball.vy = -Math.sin(rad) * ball.speed;
        ball.y = py1 - ball.r - 0.5;

        this.paddle.hitFlash = 1.0;
        this.paddle.recoil = 3.2;
        if (this.balls.length === 1) {
          this.combo = 0;
        }
        this.sound.playPaddleBoop(rel);
        this.spawnParticles(
          ball.x,
          py1,
          this.buffs.fireball > 0 ? '#fb923c' : '#7dd3fc',
          7,
          55,
          170,
          1.8,
          3.4
        );
        return;
      }
    }

    // 3) Brick Collisions
    const isFireball = this.buffs.fireball > 0;
    let closestBrick = null;
    let closestDistSq = Infinity;
    let closestDx = 0;
    let closestDy = 0;
    let closestCx = 0;
    let closestCy = 0;

    // Collect intersecting bricks (fireball can plow through multiple in one step!)
    for (let i = this.bricks.length - 1; i >= 0; i--) {
      const b = this.bricks[i];
      if (b.hp <= 0) continue;

      const cx = clamp(ball.x, b.x, b.x + b.w);
      const cy = clamp(ball.y, b.y, b.y + b.h);
      const dx = ball.x - cx;
      const dy = ball.y - cy;
      const dSq = dx * dx + dy * dy;

      if (dSq <= ball.r * ball.r) {
        if (isFireball) {
          // Blazing fireball plows straight through bricks without bouncing!
          this.damageBrick(b, b.hp, cx, cy, 'fireball');
        } else if (dSq < closestDistSq) {
          closestDistSq = dSq;
          closestBrick = b;
          closestDx = dx;
          closestDy = dy;
          closestCx = cx;
          closestCy = cy;
        }
      }
    }

    if (!isFireball && closestBrick) {
      const b = closestBrick;
      const absDx = Math.abs(closestDx);
      const absDy = Math.abs(closestDy);

      // Compute overlap depths to handle seam / inside edge hits accurately
      const halfW = b.w / 2;
      const halfH = b.h / 2;
      const overlapX = halfW + ball.r - Math.abs(ball.x - (b.x + halfW));
      const overlapY = halfH + ball.r - Math.abs(ball.y - (b.y + halfH));

      let flipX = false;
      if (absDx === 0 && absDy === 0) {
        flipX = overlapX < overlapY;
      } else if (Math.abs(absDx - absDy) < 0.75) {
        flipX = overlapX < overlapY;
      } else {
        flipX = absDx > absDy;
      }

      // Guard horizontal seam bounces if an adjacent horizontal brick blocks that face
      if (flipX) {
        const hitLeftFace = ball.x < b.x + halfW;
        if (
          (hitLeftFace && this.hasNeighborBrick(b, -1, 0)) ||
          (!hitLeftFace && this.hasNeighborBrick(b, 1, 0))
        ) {
          flipX = false;
        }
      } else {
        const hitTopFace = ball.y < b.y + halfH;
        if (
          (hitTopFace && this.hasNeighborBrick(b, 0, -1)) ||
          (!hitTopFace && this.hasNeighborBrick(b, 0, 1))
        ) {
          flipX = true;
        }
      }

      if (flipX) {
        if (ball.x < b.x + halfW) {
          ball.x = b.x - ball.r - 0.4;
          ball.vx = -Math.abs(ball.vx);
        } else {
          ball.x = b.x + b.w + ball.r + 0.4;
          ball.vx = Math.abs(ball.vx);
        }
      } else {
        if (ball.y < b.y + halfH) {
          ball.y = b.y - ball.r - 0.4;
          ball.vy = -Math.abs(ball.vy);
        } else {
          ball.y = b.y + b.h + ball.r + 0.4;
          ball.vy = Math.abs(ball.vy);
        }
      }

      this.enforceMinVertical(ball);
      this.damageBrick(b, 1, closestCx, closestCy, 'ball');
    }
  }

  fireTwinLasers() {
    const leftX = this.paddle.x - this.paddle.width / 2 + 9;
    const rightX = this.paddle.x + this.paddle.width / 2 - 9;
    const y = this.paddle.y - this.paddle.h / 2 - 8;

    this.lasers.push(
      { id: this.nextId++, x: leftX, y, prevY: y },
      { id: this.nextId++, x: rightX, y, prevY: y }
    );
    this.turretFlash = 1.0;
    this.sound.playLaserPew();
  }

  updateLasers(dt) {
    for (let i = this.lasers.length - 1; i >= 0; i--) {
      const bolt = this.lasers[i];
      bolt.prevY = bolt.y;
      bolt.y -= LASER_SPEED * dt;

      if (bolt.y < ARENA_TOP - 8) {
        this.lasers.splice(i, 1);
        continue;
      }

      // Vertical sweep test against bricks (lowest brick first)
      let hitBrick = null;
      let lowestBottom = -Infinity;
      for (let j = 0; j < this.bricks.length; j++) {
        const b = this.bricks[j];
        if (b.hp <= 0) continue;
        if (bolt.x + 2.5 >= b.x && bolt.x - 2.5 <= b.x + b.w) {
          const brickBottom = b.y + b.h;
          const brickTop = b.y;
          if (bolt.y <= brickBottom && bolt.prevY >= brickTop) {
            if (brickBottom > lowestBottom) {
              lowestBottom = brickBottom;
              hitBrick = b;
            }
          }
        }
      }

      if (hitBrick) {
        this.spawnParticles(bolt.x, lowestBottom, '#e9d5ff', 5, 45, 140, 1.6, 3.0);
        this.damageBrick(hitBrick, 1, bolt.x, lowestBottom, 'laser');
        this.lasers.splice(i, 1);
      }
    }
  }

  handleLifeLost() {
    this.lives -= 1;
    this.combo = 0;
    this.buffs = { wide: 0, fireball: 0, laser: 0 };
    this.paddle.targetWidth = PADDLE_BASE_W;
    this.lasers = [];
    this.powerups = [];
    this.triggerShake(7.5, 0.28);

    if (this.lives <= 0) {
      this.lives = 0;
      this.phase = 'gameover';
      this.sound.playGameOver();
      this.showGameOver();
    } else {
      this.sound.playLifeLost();
      this.phase = 'ready';
      this.spawnMagnetizedBall();
    }
    this.updateHUD();
  }

  triggerStageClear() {
    if (this.phase === 'stage_clear') return;
    this.phase = 'stage_clear';
    this.stageClearTimer = STAGE_CLEAR_DELAY;
    this.powerups = [];
    this.lasers = [];

    const stageBonus = 500 * this.stage + 200 * this.lives;
    this.addScore(stageBonus);
    this.sound.playStageClear();

    const nextMeta = this.getStageMeta(this.stage + 1);
    this.ui.clearTitle.textContent = `第 ${this.stage} 关通关！`;
    this.ui.clearBonusText.textContent = `通关奖励 +${stageBonus.toLocaleString()}`;
    this.ui.nextStageName.textContent = `第 ${nextMeta.stageNum} 关 · ${nextMeta.displayName}`;
    this.ui.clearProgressFill.style.transform = 'scaleX(1)';
    this.ui.stageClearOverlay.hidden = false;
    this.updateHUD();
  }

  showGameOver() {
    this.ui.goScore.textContent = this.score.toLocaleString();
    this.ui.goStage.textContent = String(this.stage);
    this.ui.goBestScore.textContent = this.bestScore.toLocaleString();
    this.ui.newRecordBadge.hidden = !(this.beatRecordThisRun && this.score > 0);
    this.ui.gameoverOverlay.hidden = false;
  }

  /* ---- Update Loop ---- */
  update(dt) {
    this.animTime += dt;

    if (this.phase === 'paused' || this.phase === 'gameover') {
      return;
    }

    // Screen micro-shake decay
    if (this.shakeTimer > 0) {
      this.shakeTimer = Math.max(0, this.shakeTimer - dt);
      if (this.shakeTimer === 0) this.shakeAmp = 0;
    }

    // Update particles & shockwaves even during stage clear so celebrations finish smoothly
    this.updateEffects(dt);

    if (this.phase === 'stage_clear') {
      this.stageClearTimer -= dt;
      const ratio = clamp(this.stageClearTimer / STAGE_CLEAR_DELAY, 0, 1);
      this.ui.clearProgressFill.style.transform = `scaleX(${ratio.toFixed(3)})`;
      if (this.stageClearTimer <= 0) {
        this.advanceToNextStage();
      }
      return;
    }

    // Keyboard paddle movement
    const dir = (this.keys.right ? 1 : 0) - (this.keys.left ? 1 : 0);
    if (dir !== 0) {
      this.movePaddleTo(this.paddle.x + dir * PADDLE_KEY_SPEED * dt);
    } else {
      this.paddle.vx *= Math.pow(0.001, dt);
    }

    // Elastic paddle width interpolation
    const widthDiff = this.paddle.targetWidth - this.paddle.width;
    if (Math.abs(widthDiff) > 0.25) {
      this.paddle.width += widthDiff * Math.min(1, dt * 14);
      const halfW = this.paddle.width / 2;
      this.paddle.x = clamp(this.paddle.x, ARENA_LEFT + halfW, ARENA_RIGHT - halfW);
    } else {
      this.paddle.width = this.paddle.targetWidth;
    }

    // Paddle micro-feedback decay
    if (this.paddle.hitFlash > 0) this.paddle.hitFlash = Math.max(0, this.paddle.hitFlash - dt * 5.5);
    if (this.paddle.recoil > 0) this.paddle.recoil = Math.max(0, this.paddle.recoil - dt * 24);
    if (this.turretFlash > 0) this.turretFlash = Math.max(0, this.turretFlash - dt * 7);

    // Brick flash decay
    for (let i = 0; i < this.bricks.length; i++) {
      if (this.bricks[i].hitFlash > 0) {
        this.bricks[i].hitFlash = Math.max(0, this.bricks[i].hitFlash - dt * 6);
      }
    }

    // Keep stuck ball synced on paddle when ready (and still allow any debug-spawned powerups to fall & be caught)
    if (this.phase === 'ready') {
      for (const ball of this.balls) {
        if (ball.stuck) {
          ball.x = clamp(
            this.paddle.x + ball.stuckOffset,
            ARENA_LEFT + ball.r,
            ARENA_RIGHT - ball.r
          );
          ball.y = this.paddle.y - this.paddle.h / 2 - ball.r - 1;
        }
      }
      if (this.powerups.length > 0) {
        this.updatePowerups(dt);
      }
      return;
    }

    // ---- Active Gameplay ('playing') ----
    // 1) Update Buff Timers
    if (this.buffs.wide > 0) {
      this.buffs.wide = Math.max(0, this.buffs.wide - dt);
      if (this.buffs.wide === 0) {
        this.paddle.targetWidth = PADDLE_BASE_W;
      }
    }

    if (this.buffs.fireball > 0) {
      this.buffs.fireball = Math.max(0, this.buffs.fireball - dt);
    }

    if (this.buffs.laser > 0) {
      this.buffs.laser = Math.max(0, this.buffs.laser - dt);
      this.laserCooldown -= dt;
      if (this.laserCooldown <= 0 && this.buffs.laser > 0) {
        this.laserCooldown = LASER_INTERVAL;
        this.fireTwinLasers();
      }
    }

    // 2) Staggered Chained Explosions
    for (let i = this.pendingExplosions.length - 1; i >= 0; i--) {
      const pe = this.pendingExplosions[i];
      pe.timer -= dt;
      if (pe.timer <= 0) {
        this.pendingExplosions.splice(i, 1);
        if (pe.brick.hp > 0 && !pe.brick.detonated) {
          this.damageBrick(pe.brick, pe.brick.hp, pe.brick.x + pe.brick.w / 2, pe.brick.y + pe.brick.h / 2, 'explosion');
        }
      }
    }

    // 3) Sub-stepped Ball Movement & Collisions
    for (let i = this.balls.length - 1; i >= 0; i--) {
      const ball = this.balls[i];
      if (ball.stuck) continue;

      const dist = Math.hypot(ball.vx * dt, ball.vy * dt);
      const steps = Math.max(1, Math.ceil(dist / MAX_SUBSTEP_DIST));
      const stepDt = dt / steps;

      for (let s = 0; s < steps; s++) {
        this.stepBall(ball, stepDt);
      }

      // Record smooth trail
      ball.trail.push({ x: ball.x, y: ball.y });
      if (ball.trail.length > 9) ball.trail.shift();

      // Blazing fireball ember particles
      if (this.buffs.fireball > 0 && Math.random() < 0.65) {
        this.particles.push({
          x: ball.x + (Math.random() - 0.5) * 6,
          y: ball.y + (Math.random() - 0.5) * 6,
          vx: -ball.vx * 0.14 + (Math.random() - 0.5) * 35,
          vy: -ball.vy * 0.14 + (Math.random() - 0.5) * 35,
          size: 2.2 + Math.random() * 2.5,
          color: Math.random() < 0.5 ? '#fb923c' : '#fde047',
          alpha: 0.9,
          life: 0.22,
          maxLife: 0.22,
          gravity: -20,
        });
      }

      if (ball.y - ball.r > CANVAS_H + 10) {
        this.balls.splice(i, 1);
      }
    }

    // 4) Update Twin Laser Bolts
    if (this.lasers.length > 0) {
      this.updateLasers(dt);
    }

    // 5) Update Falling Power-Up Capsules
    this.updatePowerups(dt);

    // 6) Check Stage Clear or Life Lost
    if (this.bricks.length === 0 && this.pendingExplosions.length === 0) {
      this.triggerStageClear();
      return;
    }

    if (this.balls.length === 0) {
      this.handleLifeLost();
      return;
    }

    this.updateHUD();
  }

  updatePowerups(dt) {
    const px1 = this.paddle.x - this.paddle.width / 2 - 4;
    const px2 = this.paddle.x + this.paddle.width / 2 + 4;
    const py1 = this.paddle.y - this.paddle.h / 2 - 4;
    const py2 = this.paddle.y + this.paddle.h / 2 + 6;

    for (let i = this.powerups.length - 1; i >= 0; i--) {
      const p = this.powerups[i];
      p.y += p.vy * dt;
      p.phase += dt * 5;

      const hitPaddle =
        p.x + p.w / 2 >= px1 &&
        p.x - p.w / 2 <= px2 &&
        p.y + p.h / 2 >= py1 &&
        p.y - p.h / 2 <= py2;

      if (hitPaddle) {
        this.powerups.splice(i, 1);
        this.applyPowerup(p.type);
      } else if (p.y - p.h / 2 > CANVAS_H + 12) {
        this.powerups.splice(i, 1);
      }
    }
  }

  updateEffects(dt) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += (p.gravity || 0) * dt;
      p.alpha = clamp(p.life / p.maxLife, 0, 1);
    }

    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const sw = this.shockwaves[i];
      sw.life -= dt;
      if (sw.life <= 0) {
        this.shockwaves.splice(i, 1);
        continue;
      }
      const progress = 1 - sw.life / sw.maxLife;
      sw.r = 10 + (sw.maxR - 10) * (1 - Math.pow(1 - progress, 3));
    }

    for (let i = this.floatTexts.length - 1; i >= 0; i--) {
      const ft = this.floatTexts[i];
      ft.life -= dt;
      if (ft.life <= 0) {
        this.floatTexts.splice(i, 1);
        continue;
      }
      ft.y -= 38 * dt;
    }
  }

  /* ---- HUD Sync ---- */
  updateHUD() {
    this.ui.scoreVal.textContent = this.score.toLocaleString();
    this.ui.bestScoreVal.textContent = this.bestScore.toLocaleString();

    const baseStageIdx = ((this.stage - 1) % STAGES.length) + 1;
    this.ui.stageVal.textContent = this.stageLoop > 0
      ? `${this.stage} (L${this.stageLoop + 1})`
      : `${baseStageIdx} / ${STAGES.length}`;
    this.ui.stageNameBadge.textContent = `${this.stage} · ${this.stageName}`;

    // Lives hearts
    const hearts = this.ui.livesVal.children;
    for (let i = 0; i < hearts.length; i++) {
      hearts[i].classList.toggle('is-alive', i < this.lives);
    }
    this.ui.livesVal.setAttribute('aria-label', `剩余 ${this.lives} 条生命`);

    // Active balls badge & multiball bar
    const ballCount = this.balls.length;
    this.ui.ballCounterBadge.textContent = `${ballCount} 球`;

    const multiActive = ballCount > 1;
    this.ui.buffRowMultiball.classList.toggle('is-active', multiActive);
    this.ui.buffMetaMultiball.textContent = multiActive ? `${ballCount} / ${MAX_ACTIVE_BALLS}` : '最多 12 球';
    this.ui.buffBarMultiball.style.width = multiActive
      ? `${Math.min(100, (ballCount / MAX_ACTIVE_BALLS) * 100).toFixed(1)}%`
      : '0%';

    // Timed buffs
    this.syncTimedBuffUI(this.ui.buffRowWide, this.ui.buffMetaWide, this.ui.buffBarWide, this.buffs.wide, WIDE_DURATION);
    this.syncTimedBuffUI(this.ui.buffRowFireball, this.ui.buffMetaFireball, this.ui.buffBarFireball, this.buffs.fireball, FIREBALL_DURATION);
    this.syncTimedBuffUI(this.ui.buffRowLaser, this.ui.buffMetaLaser, this.ui.buffBarLaser, this.buffs.laser, LASER_DURATION);

    // Pause button state
    const canPause = this.phase === 'playing' || this.phase === 'ready' || this.phase === 'paused';
    this.ui.pauseBtn.disabled = !canPause;
    this.ui.pauseBtnText.textContent = this.phase === 'paused' ? '继续游戏' : '暂停游戏';
  }

  syncTimedBuffUI(rowEl, metaEl, barEl, remaining, maxDur) {
    const active = remaining > 0;
    rowEl.classList.toggle('is-active', active);
    metaEl.textContent = active ? `${remaining.toFixed(1)}s` : `${maxDur}s`;
    barEl.style.width = active ? `${((remaining / maxDur) * 100).toFixed(1)}%` : '0%';
  }

  /* ---- Canvas Rendering ---- */
  render() {
    const ctx = this.ctx;
    const th = THEMES[this.theme];
    const isLight = this.theme === 'light';

    ctx.save();
    ctx.scale(this.dpr, this.dpr);

    // Micro-shake offset
    if (this.shakeTimer > 0 && this.shakeAmp > 0) {
      const mag = this.shakeAmp * (this.shakeTimer / 0.24);
      ctx.translate((Math.random() - 0.5) * mag * 2, (Math.random() - 0.5) * mag * 2);
    }

    // 1) Playfield Background
    ctx.fillStyle = th.bg;
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

    // Subtle top ambient sheen
    const topGlow = ctx.createRadialGradient(CANVAS_W / 2, 0, 10, CANVAS_W / 2, 120, 320);
    topGlow.addColorStop(0, th.bgTopGlow);
    topGlow.addColorStop(1, 'transparent');
    ctx.fillStyle = topGlow;
    ctx.fillRect(0, 0, CANVAS_W, 340);

    // Subtle bottom missed-ball void vignette
    const botGrad = ctx.createLinearGradient(0, PADDLE_Y + 6, 0, CANVAS_H);
    botGrad.addColorStop(0, 'transparent');
    botGrad.addColorStop(1, th.bgBottomVoid);
    ctx.fillStyle = botGrad;
    ctx.fillRect(ARENA_LEFT, PADDLE_Y + 6, ARENA_RIGHT - ARENA_LEFT, CANVAS_H - PADDLE_Y - 6);

    // Crisp subtle arcade background grid
    ctx.strokeStyle = th.grid;
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = ARENA_LEFT + 28; x < ARENA_RIGHT; x += 28) {
      ctx.moveTo(x + 0.5, ARENA_TOP);
      ctx.lineTo(x + 0.5, CANVAS_H);
    }
    for (let y = ARENA_TOP + 28; y < CANVAS_H; y += 28) {
      ctx.moveTo(ARENA_LEFT, y + 0.5);
      ctx.lineTo(ARENA_RIGHT, y + 0.5);
    }
    ctx.stroke();

    // Inner arena top/side metallic rails
    ctx.strokeStyle = th.wallBorder;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(ARENA_LEFT, CANVAS_H);
    ctx.lineTo(ARENA_LEFT, ARENA_TOP + 8);
    ctx.quadraticCurveTo(ARENA_LEFT, ARENA_TOP, ARENA_LEFT + 8, ARENA_TOP);
    ctx.lineTo(ARENA_RIGHT - 8, ARENA_TOP);
    ctx.quadraticCurveTo(ARENA_RIGHT, ARENA_TOP, ARENA_RIGHT, ARENA_TOP + 8);
    ctx.lineTo(ARENA_RIGHT, CANVAS_H);
    ctx.stroke();

    // 2) Bricks
    this.renderBricks(ctx, th, isLight);

    // 3) Shockwave Rings
    this.renderShockwaves(ctx);

    // 4) Falling Power-Up Capsules
    this.renderPowerups(ctx);

    // 5) Twin Laser Bolts
    this.renderLasers(ctx);

    // 6) Launch Aim Guide (when ready)
    if (this.phase === 'ready' && this.balls.length > 0 && this.balls[0].stuck) {
      this.renderLaunchGuide(ctx, th, this.balls[0]);
    }

    // 7) Bottom Paddle (with Wide countdown bar & Twin Laser Turrets!)
    this.renderPaddle(ctx, th);

    // 8) Balls & Trails
    this.renderBalls(ctx, th);

    // 9) Sparks & Debris Particles
    this.renderParticles(ctx);

    // 10) Floating Score / Buff Callouts
    this.renderFloatTexts(ctx);

    // 11) Live Combo Badge (top-left inside arena)
    if (this.combo >= 3) {
      this.renderComboBadge(ctx, th);
    }

    // 12) Launch Prompt Chip (only when ready)
    if (this.phase === 'ready') {
      this.renderLaunchHint(ctx, th);
    }

    ctx.restore();
  }

  renderBricks(ctx, th, isLight) {
    for (let i = 0; i < this.bricks.length; i++) {
      const b = this.bricks[i];
      const x = b.x;
      const y = b.y;
      const w = b.w;
      const h = b.h;

      let cTop;
      let cMid;
      let cBot;

      if (b.type === 'armored') {
        cTop = th.armorTop;
        cMid = th.armorMid;
        cBot = th.armorBot;
      } else if (b.type === 'heavy') {
        cTop = th.heavyTop;
        cMid = th.heavyMid;
        cBot = th.heavyBot;
      } else if (b.type === 'explosive') {
        cTop = th.bombTop;
        cMid = th.bombMid;
        cBot = th.bombBot;
      } else {
        const pal = getNormalBrickColors(b.colorKey, isLight);
        cTop = pal.top;
        cMid = pal.mid;
        cBot = pal.bot;
      }

      // Soft drop shadow
      ctx.save();
      ctx.fillStyle = isLight ? 'rgba(15, 23, 42, 0.14)' : 'rgba(0, 0, 0, 0.34)';
      drawRoundedRect(ctx, x, y + 2, w, h, 4.5);
      ctx.fill();

      // Explosive subtle pulsing glow
      if (b.type === 'explosive') {
        const pulse = 0.5 + 0.5 * Math.sin(this.animTime * 6.5 + b.col);
        ctx.shadowColor = `rgba(251, 113, 133, ${(0.38 + pulse * 0.35).toFixed(2)})`;
        ctx.shadowBlur = 10 + pulse * 5;
      }

      // Beveled gradient body
      const grad = ctx.createLinearGradient(x, y, x, y + h);
      grad.addColorStop(0, cTop);
      grad.addColorStop(0.55, cMid);
      grad.addColorStop(1, cBot);
      ctx.fillStyle = grad;
      drawRoundedRect(ctx, x, y, w, h, 4.5);
      ctx.fill();
      ctx.shadowBlur = 0;

      // Crisp top specular highlight strip
      ctx.fillStyle = 'rgba(255, 255, 255, 0.28)';
      drawRoundedRect(ctx, x + 2.5, y + 2, w - 5, 4.2, 2);
      ctx.fill();

      // Armored / Heavy metallic rim border
      if (b.type === 'armored' || b.type === 'heavy') {
        ctx.strokeStyle = b.type === 'heavy' ? 'rgba(254, 243, 199, 0.65)' : 'rgba(226, 232, 240, 0.55)';
        ctx.lineWidth = 1.25;
        drawRoundedRect(ctx, x + 0.75, y + 0.75, w - 1.5, h - 1.5, 4);
        ctx.stroke();
      }

      // Progressive crack overlay when damaged (hp < maxHp)
      if (b.hp < b.maxHp) {
        const damageRatio = 1 - b.hp / b.maxHp;
        ctx.strokeStyle = 'rgba(15, 23, 42, 0.68)';
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        ctx.moveTo(x + w * 0.28, y + 1.5);
        ctx.lineTo(x + w * 0.44, y + h * 0.48);
        ctx.lineTo(x + w * 0.35, y + h - 2);
        if (damageRatio >= 0.5) {
          ctx.moveTo(x + w * 0.44, y + h * 0.48);
          ctx.lineTo(x + w * 0.72, y + h * 0.66);
          ctx.lineTo(x + w * 0.64, y + h - 1.5);
        }
        ctx.stroke();
      }

      // Explosive starburst icon OR crisp HP indicator for multi-HP bricks
      if (b.type === 'explosive') {
        this.drawExplosionIcon(ctx, x + w / 2, y + h / 2);
      } else if (b.hp >= 2) {
        ctx.font = '700 11px "JetBrains Mono", ui-monospace, monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = th.brickTextShadow;
        ctx.fillText(String(b.hp), x + w / 2, y + h / 2 + 1.5);
        ctx.fillStyle = th.brickText;
        ctx.fillText(String(b.hp), x + w / 2, y + h / 2 + 0.5);
      }

      // Hit white flash overlay
      if (b.hitFlash > 0) {
        ctx.fillStyle = `rgba(255, 255, 255, ${(b.hitFlash * 0.55).toFixed(2)})`;
        drawRoundedRect(ctx, x, y, w, h, 4.5);
        ctx.fill();
      }

      ctx.restore();
    }
  }

  drawExplosionIcon(ctx, cx, cy) {
    ctx.save();
    ctx.translate(cx, cy);
    const spikes = 8;
    const outerR = 6.2;
    const innerR = 3.0;
    ctx.beginPath();
    for (let i = 0; i < spikes * 2; i++) {
      const r = i % 2 === 0 ? outerR : innerR;
      const a = (i * Math.PI) / spikes - Math.PI / 2;
      const px = Math.cos(a) * r;
      const py = Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fillStyle = '#fef08a';
    ctx.fill();

    ctx.beginPath();
    ctx.arc(0, 0, 2.1, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.restore();
  }

  renderShockwaves(ctx) {
    for (let i = 0; i < this.shockwaves.length; i++) {
      const sw = this.shockwaves[i];
      const alpha = clamp(sw.life / sw.maxLife, 0, 1);
      ctx.save();
      ctx.beginPath();
      ctx.arc(sw.x, sw.y, sw.r, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(253, 224, 71, ${(alpha * 0.85).toFixed(2)})`;
      ctx.lineWidth = 4 * alpha + 1;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(sw.x, sw.y, sw.r * 0.72, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(251, 113, 133, ${(alpha * 0.55).toFixed(2)})`;
      ctx.lineWidth = 2.5 * alpha;
      ctx.stroke();
      ctx.restore();
    }
  }

  renderPowerups(ctx) {
    for (let i = 0; i < this.powerups.length; i++) {
      const p = this.powerups[i];
      const def = POWERUP_DEFS[p.type];
      const x = p.x - p.w / 2;
      const y = p.y - p.h / 2;
      const pulse = 0.5 + 0.5 * Math.sin(p.phase);

      ctx.save();
      ctx.shadowColor = def.color;
      ctx.shadowBlur = 10 + pulse * 6;

      // Glowing rounded pill body
      const grad = ctx.createLinearGradient(x, y, x, y + p.h);
      grad.addColorStop(0, def.light);
      grad.addColorStop(0.45, def.color);
      grad.addColorStop(1, def.dark);
      ctx.fillStyle = grad;
      drawRoundedRect(ctx, x, y, p.w, p.h, p.h / 2);
      ctx.fill();

      ctx.shadowBlur = 0;

      // Crisp border
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.75)';
      ctx.lineWidth = 1.4;
      drawRoundedRect(ctx, x + 0.7, y + 0.7, p.w - 1.4, p.h - 1.4, p.h / 2);
      ctx.stroke();

      // Glass highlight streak
      ctx.fillStyle = 'rgba(255, 255, 255, 0.34)';
      drawRoundedRect(ctx, x + 7, y + 2.5, p.w - 14, 4, 2);
      ctx.fill();

      // Centered crisp icon/label
      ctx.font = '800 11.5px "JetBrains Mono", "PingFang SC", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = 'rgba(8, 12, 22, 0.55)';
      ctx.fillText(def.symbol, p.x, p.y + 1.5);
      ctx.fillStyle = '#ffffff';
      ctx.fillText(def.symbol, p.x, p.y + 0.5);

      ctx.restore();
    }
  }

  renderLasers(ctx) {
    for (let i = 0; i < this.lasers.length; i++) {
      const bolt = this.lasers[i];
      ctx.save();
      ctx.shadowColor = '#a855f7';
      ctx.shadowBlur = 12;

      // Outer violet plasma beam
      ctx.fillStyle = '#c084fc';
      drawRoundedRect(ctx, bolt.x - 2.6, bolt.y - 12, 5.2, 20, 2.6);
      ctx.fill();

      // Hot gold-white inner core
      ctx.fillStyle = '#fef08a';
      drawRoundedRect(ctx, bolt.x - 1.2, bolt.y - 10, 2.4, 16, 1.2);
      ctx.fill();
      ctx.restore();
    }
  }

  renderLaunchGuide(ctx, th, ball) {
    const deg = this.getLaunchAngleDeg();
    const rad = (deg * Math.PI) / 180;
    const dx = Math.cos(rad);
    const dy = -Math.sin(rad);

    ctx.save();
    ctx.strokeStyle = th.aimGuide;
    ctx.lineWidth = 2;
    ctx.setLineDash([4, 5]);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(ball.x + dx * 12, ball.y + dy * 12);
    ctx.lineTo(ball.x + dx * 74, ball.y + dy * 74);
    ctx.stroke();

    // Small arrowhead dot
    ctx.setLineDash([]);
    ctx.fillStyle = th.aimGuide;
    ctx.beginPath();
    ctx.arc(ball.x + dx * 76, ball.y + dy * 76, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  renderPaddle(ctx, th) {
    const p = this.paddle;
    const x = p.x - p.width / 2;
    const y = p.y - p.h / 2 + p.recoil;
    const w = p.width;
    const h = p.h;
    const isWide = this.buffs.wide > 0;
    const hasLaser = this.buffs.laser > 0;

    ctx.save();

    // Twin Laser Turrets mounted on paddle ends when ⚡ Laser buff is active!
    if (hasLaser) {
      const leftTurretX = x + 9;
      const rightTurretX = x + w - 9;
      const turretY = y - 6;

      [leftTurretX, rightTurretX].forEach((tx) => {
        ctx.save();
        ctx.shadowColor = '#a855f7';
        ctx.shadowBlur = 8 + this.turretFlash * 10;

        // Barrel
        ctx.fillStyle = '#7e22ce';
        drawRoundedRect(ctx, tx - 3.5, turretY - 3, 7, 10, 2.5);
        ctx.fill();

        // Gold muzzle tip
        ctx.fillStyle = this.turretFlash > 0.3 ? '#ffffff' : '#fde047';
        drawRoundedRect(ctx, tx - 2, turretY - 5, 4, 4, 1.5);
        ctx.fill();
        ctx.restore();
      });
    }

    // Soft under-glow
    ctx.shadowColor = hasLaser
      ? 'rgba(168, 85, 247, 0.5)'
      : isWide
        ? 'rgba(56, 189, 248, 0.55)'
        : 'rgba(56, 189, 248, 0.28)';
    ctx.shadowBlur = isWide || hasLaser ? 16 : 10;

    // Main paddle capsule body
    const bodyGrad = ctx.createLinearGradient(x, y, x, y + h);
    bodyGrad.addColorStop(0, th.paddleBodyTop);
    bodyGrad.addColorStop(1, th.paddleBodyBot);
    ctx.fillStyle = bodyGrad;
    drawRoundedRect(ctx, x, y, w, h, h / 2);
    ctx.fill();
    ctx.shadowBlur = 0;

    // Luminous angled bumper end-caps (visual cue for sharp-angle edges!)
    ctx.save();
    drawRoundedRect(ctx, x, y, w, h, h / 2);
    ctx.clip();
    const capW = 14;
    const capColor = hasLaser ? '#c084fc' : isWide ? th.paddleCapWide : th.paddleCap;
    ctx.fillStyle = capColor;
    ctx.fillRect(x, y, capW, h);
    ctx.fillRect(x + w - capW, y, capW, h);

    // Top specular glass highlight
    ctx.fillStyle = 'rgba(255, 255, 255, 0.28)';
    ctx.fillRect(x + 4, y + 2, w - 8, 3.5);
    ctx.restore();

    // Crisp rim outline
    ctx.strokeStyle = isWide ? 'rgba(125, 211, 252, 0.8)' : th.paddleStroke;
    ctx.lineWidth = 1.3;
    drawRoundedRect(ctx, x + 0.6, y + 0.6, w - 1.2, h - 1.2, h / 2);
    ctx.stroke();

    // Inset countdown bar right on the paddle when Wide buff is active!
    if (isWide) {
      const ratio = clamp(this.buffs.wide / WIDE_DURATION, 0, 1);
      const barW = Math.max(20, w - 38);
      const bx = p.x - barW / 2;
      const by = y + h / 2 - 1.5;

      ctx.fillStyle = 'rgba(8, 15, 30, 0.45)';
      drawRoundedRect(ctx, bx, by, barW, 3.2, 1.6);
      ctx.fill();

      ctx.fillStyle = '#7dd3fc';
      drawRoundedRect(ctx, bx, by, barW * ratio, 3.2, 1.6);
      ctx.fill();
    } else {
      // Sleek center notch accent
      ctx.fillStyle = hasLaser ? '#fde047' : 'rgba(226, 240, 255, 0.55)';
      drawRoundedRect(ctx, p.x - 10, y + h / 2 - 1.3, 20, 2.6, 1.3);
      ctx.fill();
    }

    // Bounce impact flash
    if (p.hitFlash > 0) {
      ctx.fillStyle = `rgba(255, 255, 255, ${(p.hitFlash * 0.42).toFixed(2)})`;
      drawRoundedRect(ctx, x, y, w, h, h / 2);
      ctx.fill();
    }

    ctx.restore();
  }

  renderBalls(ctx, th) {
    const isFireball = this.buffs.fireball > 0;

    for (let i = 0; i < this.balls.length; i++) {
      const b = this.balls[i];

      // Motion trail
      if (!b.stuck && b.trail.length > 1) {
        for (let t = 0; t < b.trail.length; t++) {
          const pt = b.trail[t];
          const frac = (t + 1) / b.trail.length;
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, b.r * (0.35 + frac * 0.55), 0, Math.PI * 2);
          ctx.fillStyle = isFireball
            ? `rgba(249, 115, 22, ${(frac * 0.45).toFixed(2)})`
            : `rgba(${th.ballTrailRGB}, ${(frac * 0.36).toFixed(2)})`;
          ctx.fill();
        }
      }

      ctx.save();
      if (isFireball) {
        // Blazing Fireball Aura
        ctx.shadowColor = '#f97316';
        ctx.shadowBlur = 18;
        const grad = ctx.createRadialGradient(b.x - 1.5, b.y - 1.5, 1, b.x, b.y, b.r + 2);
        grad.addColorStop(0, '#ffffff');
        grad.addColorStop(0.4, '#fde047');
        grad.addColorStop(0.75, '#f97316');
        grad.addColorStop(1, '#ea580c');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.r + 1.2, 0, Math.PI * 2);
        ctx.fill();
      } else {
        // Crisp Arcade Chrome-Cyan Ball
        ctx.shadowColor = th.ballRim;
        ctx.shadowBlur = 10;
        const grad = ctx.createRadialGradient(b.x - 2, b.y - 2, 1, b.x, b.y, b.r);
        grad.addColorStop(0, th.ballCore);
        grad.addColorStop(0.72, th.ballCore);
        grad.addColorStop(1, th.ballRim);
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  renderParticles(ctx) {
    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      ctx.save();
      ctx.globalAlpha = p.alpha;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * (0.5 + 0.5 * p.alpha), 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  renderFloatTexts(ctx) {
    const isLight = this.theme === 'light';
    for (let i = 0; i < this.floatTexts.length; i++) {
      const ft = this.floatTexts[i];
      const alpha = clamp(ft.life / ft.maxLife, 0, 1);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.font = `800 ${Math.round(13 * ft.scale)}px "JetBrains Mono", "PingFang SC", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineJoin = 'round';
      ctx.lineWidth = 3.2;
      ctx.strokeStyle = isLight ? 'rgba(15, 23, 42, 0.78)' : 'rgba(9, 13, 24, 0.88)';
      ctx.strokeText(ft.text, ft.x, ft.y);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, ft.x, ft.y);
      ctx.restore();
    }
  }

  renderComboBadge(ctx, th) {
    const mult = this.getComboMultiplier();
    const label = `${this.combo} 连击 · ×${mult}`;
    ctx.save();
    ctx.font = '700 12px "JetBrains Mono", "PingFang SC", sans-serif';
    const tw = ctx.measureText(label).width;
    const bw = tw + 20;
    const bh = 24;
    const bx = ARENA_LEFT + 10;
    const by = ARENA_TOP + 10;

    ctx.fillStyle = th.comboBg;
    ctx.strokeStyle = 'rgba(251, 191, 36, 0.55)';
    ctx.lineWidth = 1.2;
    drawRoundedRect(ctx, bx, by, bw, bh, 999);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = th.comboText;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, bx + bw / 2, by + bh / 2 + 0.5);
    ctx.restore();
  }

  renderLaunchHint(ctx, th) {
    const text = '点击画布 或 按 Space 发射弹球';
    const pulse = 0.76 + 0.24 * Math.sin(this.animTime * 4.2);

    ctx.save();
    ctx.globalAlpha = pulse;
    ctx.font = '600 12.5px "PingFang SC", "Microsoft YaHei UI", sans-serif';
    const tw = ctx.measureText(text).width;
    const bw = tw + 26;
    const bh = 30;
    const bx = (CANVAS_W - bw) / 2;
    const by = 432;

    ctx.fillStyle = th.hintBg;
    ctx.strokeStyle = th.hintBorder;
    ctx.lineWidth = 1.2;
    drawRoundedRect(ctx, bx, by, bw, bh, 999);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = th.hintText;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, bx + bw / 2, by + bh / 2 + 0.5);
    ctx.restore();
  }

  /* ---- Main Animation Loop ---- */
  loop(ts) {
    if (!this.lastFrameTime) this.lastFrameTime = ts;
    const dt = Math.min(0.05, Math.max(0.001, (ts - this.lastFrameTime) / 1000));
    this.lastFrameTime = ts;

    this.update(dt);
    this.render();

    requestAnimationFrame((nextTs) => this.loop(nextTs));
  }

  /* ---- Debug API for Automated E2E Testing & Cover Capture ---- */
  exposeDebug() {
    const game = this;
    window.__brickDebug = {
      get state() {
        return {
          phase: game.phase,
          stage: game.stage,
          stageName: game.stageName,
          score: game.score,
          bestScore: game.bestScore,
          lives: game.lives,
          combo: game.combo,
          multiplier: game.getComboMultiplier(),
          paddle: {
            x: Number(game.paddle.x.toFixed(1)),
            y: game.paddle.y,
            width: Number(game.paddle.width.toFixed(1)),
            baseWidth: PADDLE_BASE_W,
          },
          ballsCount: game.balls.length,
          balls: game.balls.map((b) => ({
            x: Number(b.x.toFixed(1)),
            y: Number(b.y.toFixed(1)),
            vx: Number(b.vx.toFixed(1)),
            vy: Number(b.vy.toFixed(1)),
            stuck: b.stuck,
          })),
          bricksCount: game.bricks.length,
          bricks: game.bricks.map((b) => ({
            col: b.col,
            row: b.row,
            hp: b.hp,
            maxHp: b.maxHp,
            type: b.type,
          })),
          powerupsCount: game.powerups.length,
          powerups: game.powerups.map((p) => ({
            type: p.type,
            x: Number(p.x.toFixed(1)),
            y: Number(p.y.toFixed(1)),
          })),
          lasersCount: game.lasers.length,
          buffs: {
            wide: Number(game.buffs.wide.toFixed(2)),
            fireball: Number(game.buffs.fireball.toFixed(2)),
            laser: Number(game.buffs.laser.toFixed(2)),
          },
          theme: game.theme,
          soundEnabled: game.sound.enabled,
        };
      },
      launch(angleDeg) {
        return game.launch(angleDeg);
      },
      movePaddleTo(x) {
        if (typeof x !== 'number' || !Number.isFinite(x)) return game.paddle.x;
        return game.movePaddleTo(x);
      },
      spawnPowerup(type, x, y) {
        return game.spawnPowerup(type, x, y);
      },
      loadStage(stageNum) {
        const n = typeof stageNum === 'number' && Number.isFinite(stageNum) ? stageNum : 1;
        game.loadStage(n, false);
        return this.state;
      },
      restart() {
        game.resetGame();
        return this.state;
      },
    };
  }
}

if (document.readyState === 'loading') {
  window.addEventListener('DOMContentLoaded', () => {
    new PaddleBrickGame();
  });
} else {
  new PaddleBrickGame();
}
