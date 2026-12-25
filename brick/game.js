/**
 * 肉鸽弹球打砖块 (Roguelike Ballz / Brick Breaker)
 * Pure HTML5 Canvas + Procedural Web Audio, zero external dependencies.
 */

const CANVAS_W = 440;
const CANVAS_H = 600;

// Arena geometry (7 columns × 10 rows; row 0 is open ceiling bounce pocket, bricks spawn at row 1)
const ARENA_LEFT = 7;
const ARENA_RIGHT = 433;
const ARENA_TOP = 10;
const ARENA_BOTTOM = 560;
const COLS = 7;
const CELL_W = 54;
const CELL_H = 44;
const GAP = 6;
const ROW_STEP = CELL_H + GAP;
const ROW_BASE_Y = 14; // row 1 top = 64px, leaving 54px ceiling bounce pocket above row 1
const DANGER_ROW = 10; // reaching row >= 10 crosses danger line -> Game Over
const DANGER_Y = ROW_BASE_Y + DANGER_ROW * ROW_STEP - 2; // 512px
const LAUNCH_Y = 550;

const BALL_RADIUS = 6.5;
const BALL_SPEED = 690; // px / s at 1×
const LAUNCH_INTERVAL = 0.055; // 55ms sequential spacing
const MAX_SUBSTEP_DIST = 3.2; // prevents tunneling even at 2×/3× speed
const MIN_AIM_DEG = 10;
const MAX_AIM_DEG = 170;
const AUTO_SPEEDUP_TIME = 6.0; // seconds -> 2×
const ULTRA_SPEEDUP_TIME = 15.0; // seconds -> 3×
const SHIFT_DURATION = 0.22; // smooth row advance animation (s)
const RECALL_DURATION = 0.22; // fast recall glide (s)

const STORAGE_BEST_KEY = 'downdawn_brick_best_round_v1';
const STORAGE_THEME_KEY = 'downdawn_brick_theme_v1';
const STORAGE_SOUND_KEY = 'downdawn_brick_sound_v1';

// Pentatonic C5–C7 frequencies for rising musical marimba bounces
const PENTATONIC = [
  523.25, 587.33, 659.25, 783.99, 880.0,
  1046.5, 1174.66, 1318.51, 1567.98, 1760.0, 2093.0,
];

// Curated warm-to-cool brick color stops (low HP coral -> amber -> teal -> sky -> violet -> magenta)
const HP_STOPS = [
  { hp: 1,   h: 6,   s: 88, l: 64 }, // Coral
  { hp: 5,   h: 28,  s: 92, l: 58 }, // Tangerine
  { hp: 11,  h: 44,  s: 90, l: 54 }, // Amber
  { hp: 20,  h: 168, s: 72, l: 46 }, // Teal
  { hp: 34,  h: 205, s: 86, l: 56 }, // Sky
  { hp: 54,  h: 256, s: 82, l: 65 }, // Violet
  { hp: 82,  h: 312, s: 78, l: 60 }, // Magenta
  { hp: 120, h: 350, s: 84, l: 60 }, // Crimson-Rose
];

const THEMES = {
  dark: {
    bg: '#181e2e',
    bgTopGlow: 'rgba(56, 189, 248, 0.06)',
    grid: 'rgba(148, 168, 214, 0.075)',
    border: 'rgba(148, 168, 214, 0.16)',
    dangerLine: 'rgba(255, 107, 87, 0.45)',
    dangerTint: 'rgba(255, 107, 87, 0.065)',
    railBg: '#121725',
    railLine: 'rgba(148, 168, 214, 0.18)',
    aimPrimary: '#38bdf8',
    aimBounce: 'rgba(56, 189, 248, 0.62)',
    ballCore: '#ffffff',
    ballRim: '#7dd3fc',
    ballTrail: 'rgba(56, 189, 248, 0.42)',
    ballFastTrail: 'rgba(251, 191, 36, 0.5)',
    ballRecall: 'rgba(125, 211, 252, 0.55)',
    brickText: '#ffffff',
    brickTextShadow: 'rgba(9, 13, 24, 0.48)',
    orbPlus: '#34d399',
    orbLaser: '#fbbf24',
    laserBeam: '#fef08a',
    laserGlow: 'rgba(251, 191, 36, 0.65)',
    labelText: '#d6e2ff',
    cancelText: 'rgba(255, 140, 124, 0.92)',
  },
  light: {
    bg: '#f5f8fd',
    bgTopGlow: 'rgba(2, 132, 199, 0.05)',
    grid: 'rgba(30, 44, 78, 0.065)',
    border: 'rgba(30, 44, 78, 0.14)',
    dangerLine: 'rgba(232, 85, 64, 0.48)',
    dangerTint: 'rgba(232, 85, 64, 0.06)',
    railBg: '#e9eff9',
    railLine: 'rgba(30, 44, 78, 0.14)',
    aimPrimary: '#0284c7',
    aimBounce: 'rgba(2, 132, 199, 0.55)',
    ballCore: '#1e293b',
    ballRim: '#0284c7',
    ballTrail: 'rgba(2, 132, 199, 0.34)',
    ballFastTrail: 'rgba(217, 119, 6, 0.42)',
    ballRecall: 'rgba(2, 132, 199, 0.45)',
    brickText: '#ffffff',
    brickTextShadow: 'rgba(15, 23, 42, 0.32)',
    orbPlus: '#059669',
    orbLaser: '#d97706',
    laserBeam: '#f59e0b',
    laserGlow: 'rgba(245, 158, 11, 0.48)',
    labelText: '#1e293b',
    cancelText: '#d84733',
  },
};

/* ============================================================================
 * Procedural Web Audio Synth (Musical, Polyphony-Capped)
 * ========================================================================== */
class SoundEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.enabled = true;
    this.lastHitAt = 0;
    this.lastBreakAt = 0;
    this.lastWallAt = 0;
    this.lastLaserAt = 0;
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
      gain.gain.value = 0.3;
      comp.connect(gain);
      gain.connect(this.ctx.destination);
      this.master = comp;
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  playBrickHit(combo) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    if (now - this.lastHitAt < 0.034) return;
    this.lastHitAt = now;

    const idx = Math.min(PENTATONIC.length - 1, Math.floor(combo * 0.65) % PENTATONIC.length);
    const freq = PENTATONIC[idx] * (1 + (Math.random() - 0.5) * 0.008);

    const osc = ctx.createOscillator();
    const overtone = ctx.createOscillator();
    const env = ctx.createGain();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.exponentialRampToValueAtTime(freq * 0.992, now + 0.09);

    overtone.type = 'sine';
    overtone.frequency.setValueAtTime(freq * 2, now);

    const overGain = ctx.createGain();
    overGain.gain.setValueAtTime(0.18, now);
    overGain.gain.exponentialRampToValueAtTime(0.001, now + 0.045);

    env.gain.setValueAtTime(0.001, now);
    env.gain.linearRampToValueAtTime(0.24, now + 0.005);
    env.gain.exponentialRampToValueAtTime(0.001, now + 0.11);

    osc.connect(env);
    overtone.connect(overGain);
    overGain.connect(env);
    env.connect(this.master);

    osc.start(now);
    overtone.start(now);
    osc.stop(now + 0.12);
    overtone.stop(now + 0.06);
  }

  playBrickBreak(combo) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    if (now - this.lastBreakAt < 0.046) return;
    this.lastBreakAt = now;

    const idx = Math.min(PENTATONIC.length - 1, (Math.floor(combo * 0.65) + 2) % PENTATONIC.length);
    const freq = PENTATONIC[idx];

    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.exponentialRampToValueAtTime(freq * 1.48, now + 0.08);

    env.gain.setValueAtTime(0.001, now);
    env.gain.linearRampToValueAtTime(0.26, now + 0.004);
    env.gain.exponentialRampToValueAtTime(0.001, now + 0.15);

    osc.connect(env);
    env.connect(this.master);
    osc.start(now);
    osc.stop(now + 0.16);
  }

  playWallBounce() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    if (now - this.lastWallAt < 0.068) return;
    this.lastWallAt = now;

    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(240, now);
    osc.frequency.exponentialRampToValueAtTime(140, now + 0.035);

    env.gain.setValueAtTime(0.07, now);
    env.gain.exponentialRampToValueAtTime(0.001, now + 0.04);

    osc.connect(env);
    env.connect(this.master);
    osc.start(now);
    osc.stop(now + 0.045);
  }

  playPickupPlus() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const notes = [880, 1318.51];
    notes.forEach((f, i) => {
      const t = now + i * 0.05;
      const osc = ctx.createOscillator();
      const env = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, t);
      env.gain.setValueAtTime(0.001, t);
      env.gain.linearRampToValueAtTime(0.24, t + 0.006);
      env.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
      osc.connect(env);
      env.connect(this.master);
      osc.start(t);
      osc.stop(t + 0.15);
    });
  }

  playLaserZap() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    if (now - this.lastLaserAt < 0.055) return;
    this.lastLaserAt = now;

    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const env = ctx.createGain();

    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(1280, now);
    osc.frequency.exponentialRampToValueAtTime(290, now + 0.11);

    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1400, now);
    filter.Q.value = 1.8;

    env.gain.setValueAtTime(0.001, now);
    env.gain.linearRampToValueAtTime(0.22, now + 0.005);
    env.gain.exponentialRampToValueAtTime(0.001, now + 0.12);

    osc.connect(filter);
    filter.connect(env);
    env.connect(this.master);
    osc.start(now);
    osc.stop(now + 0.13);
  }

  playLaunch() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(360, now);
    osc.frequency.exponentialRampToValueAtTime(540, now + 0.045);
    env.gain.setValueAtTime(0.1, now);
    env.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
    osc.connect(env);
    env.connect(this.master);
    osc.start(now);
    osc.stop(now + 0.055);
  }

  playGameOver() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const notes = [440, 349.23, 261.63];
    notes.forEach((f, i) => {
      const t = now + i * 0.11;
      const osc = ctx.createOscillator();
      const env = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, t);
      env.gain.setValueAtTime(0.001, t);
      env.gain.linearRampToValueAtTime(0.22, t + 0.01);
      env.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
      osc.connect(env);
      env.connect(this.master);
      osc.start(t);
      osc.stop(t + 0.26);
    });
  }
}

/* ============================================================================
 * Geometry & Color Helpers
 * ========================================================================== */
function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

function easeOutCubic(t) {
  return 1 - Math.pow(1 - t, 3);
}

function colToX(col) {
  return ARENA_LEFT + GAP + col * (CELL_W + GAP);
}

function rowToY(row) {
  return ROW_BASE_Y + row * ROW_STEP;
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function getBrickColors(hp, isLight) {
  const safeHp = Math.max(1, hp);
  let lower = HP_STOPS[0];
  let upper = HP_STOPS[HP_STOPS.length - 1];

  if (safeHp >= upper.hp) {
    // Wrap gracefully through hue space for very high rounds
    const extra = Math.log2(safeHp / upper.hp) * 42;
    const h = (upper.h + extra) % 360;
    const l = isLight ? 48 : 58;
    return {
      fill: `hsl(${h.toFixed(1)}, 80%, ${l}%)`,
      top: `hsl(${h.toFixed(1)}, 85%, ${Math.min(78, l + 13)}%)`,
      edge: `hsl(${h.toFixed(1)}, 78%, ${Math.max(26, l - 16)}%)`,
      glow: `hsla(${h.toFixed(1)}, 88%, 60%, 0.34)`,
    };
  }

  for (let i = 0; i < HP_STOPS.length - 1; i++) {
    if (safeHp >= HP_STOPS[i].hp && safeHp <= HP_STOPS[i + 1].hp) {
      lower = HP_STOPS[i];
      upper = HP_STOPS[i + 1];
      break;
    }
  }

  const span = Math.max(1, upper.hp - lower.hp);
  const t = clamp((safeHp - lower.hp) / span, 0, 1);
  const h = lerp(lower.h, upper.h, t);
  const s = lerp(lower.s, upper.s, t);
  const baseL = lerp(lower.l, upper.l, t);
  const l = isLight ? Math.max(40, baseL - 7) : baseL;

  return {
    fill: `hsl(${h.toFixed(1)}, ${s.toFixed(1)}%, ${l.toFixed(1)}%)`,
    top: `hsl(${h.toFixed(1)}, ${Math.min(96, s + 4).toFixed(1)}%, ${Math.min(78, l + 12).toFixed(1)}%)`,
    edge: `hsl(${h.toFixed(1)}, ${s.toFixed(1)}%, ${Math.max(24, l - 15).toFixed(1)}%)`,
    glow: `hsla(${h.toFixed(1)}, ${s.toFixed(1)}%, ${l.toFixed(1)}%, 0.34)`,
  };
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

/* ============================================================================
 * Main Game Controller
 * ========================================================================== */
class BrickBreakerGame {
  constructor() {
    this.canvas = document.getElementById('gameCanvas');
    this.ctx = this.canvas.getContext('2d');
    this.sound = new SoundEngine();

    this.ui = {
      themeBtn: document.getElementById('themeBtn'),
      statusBanner: document.getElementById('statusBanner'),
      statusTitle: document.getElementById('statusTitle'),
      statusSub: document.getElementById('statusSub'),
      roundVal: document.getElementById('roundVal'),
      ballCountVal: document.getElementById('ballCountVal'),
      pendingBallsBadge: document.getElementById('pendingBallsBadge'),
      bestRoundVal: document.getElementById('bestRoundVal'),
      recallBtn: document.getElementById('recallBtn'),
      restartBtn: document.getElementById('restartBtn'),
      soundBtn: document.getElementById('soundBtn'),
      speedPill: document.getElementById('speedPill'),
      speedPillText: document.getElementById('speedPillText'),
      gameoverOverlay: document.getElementById('gameoverOverlay'),
      newRecordBadge: document.getElementById('newRecordBadge'),
      goRound: document.getElementById('goRound'),
      goMaxBalls: document.getElementById('goMaxBalls'),
      goBestRound: document.getElementById('goBestRound'),
      goRestartBtn: document.getElementById('goRestartBtn'),
    };

    this.reducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.theme = this.loadTheme();
    this.sound.enabled = this.loadSoundPref();
    this.bestRound = this.loadBestRound();

    this.dpr = 1;
    this.nextEntityId = 1;
    this.animTime = 0;
    this.lastFrameTime = 0;

    // Input & aiming state
    this.pointerActive = false;
    this.pointerInside = false;
    this.pointerCancel = false;
    this.aimAngle = -Math.PI / 2;

    // Visual juice arrays
    this.particles = [];
    this.lasers = [];
    this.floatTexts = [];
    this.shakeTimer = 0;
    this.shakeAmp = 0;

    this.applyTheme(this.theme);
    this.syncSoundButton();
    this.setupCanvasScale();
    this.bindEvents();
    this.resetGame();
    this.exposeDebug();

    requestAnimationFrame((ts) => this.loop(ts));
  }

  /* ---- Persistence ---- */
  loadBestRound() {
    try {
      const raw = localStorage.getItem(STORAGE_BEST_KEY);
      const parsed = parseInt(raw, 10);
      return Number.isFinite(parsed) && parsed >= 1 ? parsed : 1;
    } catch {
      return 1;
    }
  }

  saveBestRound(val) {
    try {
      localStorage.setItem(STORAGE_BEST_KEY, String(val));
    } catch {
      // Ignore storage errors in restricted environments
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
      const saved = localStorage.getItem(STORAGE_SOUND_KEY);
      if (saved === 'off') return false;
    } catch {
      // ignore
    }
    return true;
  }

  syncSoundButton() {
    const on = this.sound.enabled;
    this.ui.soundBtn.textContent = on ? '音效：开' : '音效：关';
    this.ui.soundBtn.setAttribute('aria-pressed', String(on));
  }

  /* ---- Retina HiDPI Canvas Scaling ---- */
  setupCanvasScale() {
    this.dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    this.canvas.width = Math.round(CANVAS_W * this.dpr);
    this.canvas.height = Math.round(CANVAS_H * this.dpr);
  }

  /* ---- Core Game State ---- */
  resetGame() {
    this.phase = 'aim'; // 'aim' | 'firing' | 'shifting' | 'gameover'
    this.round = 1;
    this.ballCount = 1;
    this.pendingBalls = 0;
    this.maxBalls = 1;
    this.score = 0;
    this.roundsSinceLaser = 0;
    this.beatRecordThisRun = false;

    this.launchX = CANVAS_W / 2;
    this.nextLaunchX = null;
    this.aimAngle = -Math.PI / 2;
    this.fireAngle = -Math.PI / 2;

    this.balls = [];
    this.returningBalls = [];
    this.ballsToLaunch = 0;
    this.launchCooldown = 0;
    this.volleyElapsed = 0;
    this.speedMultiplier = 1;
    this.combo = 0;
    this.recalling = false;
    this.recallTimer = 0;

    this.shiftTimer = 0;
    this.bricks = [];
    this.orbs = [];
    this.particles = [];
    this.lasers = [];
    this.floatTexts = [];
    this.shakeTimer = 0;
    this.shakeAmp = 0;

    this.pointerActive = false;
    this.pointerCancel = false;

    this.ui.gameoverOverlay.hidden = true;
    this.ui.speedPill.hidden = true;

    this.spawnRow(1, false);
    this.updateHUD();
  }

  spawnRow(roundNum, animateFromTop) {
    const cols = [0, 1, 2, 3, 4, 5, 6];
    // Fisher-Yates shuffle
    for (let i = cols.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [cols[i], cols[j]] = [cols[j], cols[i]];
    }

    // 1) Guaranteed +1 ball orb every round so snowballing feels crisp and reliable
    const plusCol = cols.pop();
    const startY = animateFromTop ? rowToY(0) : rowToY(1);
    const targetY = rowToY(1);

    this.orbs.push({
      id: this.nextEntityId++,
      type: 'plus',
      col: plusCol,
      row: 1,
      x: colToX(plusCol) + CELL_W / 2,
      y: startY + CELL_H / 2,
      fromY: startY + CELL_H / 2,
      toY: targetY + CELL_H / 2,
      radius: 12,
      collected: false,
      triggered: false,
      activeBallIds: new Set(),
      pulsePhase: Math.random() * Math.PI * 2,
    });

    // 2) Bonus laser orb: showcase on Round 1, then from Round 2+ at least once every 3 rounds
    let spawnLaser = false;
    if (roundNum === 1) {
      spawnLaser = true;
      this.roundsSinceLaser = 0;
    } else if (roundNum >= 2) {
      this.roundsSinceLaser += 1;
      if (this.roundsSinceLaser >= 3 || Math.random() < 0.42) {
        spawnLaser = true;
        this.roundsSinceLaser = 0;
      }
    }

    if (spawnLaser && cols.length >= 2) {
      const laserCol = cols.pop();
      const axis = roundNum === 1 ? 'h' : (Math.random() < 0.56 ? 'h' : 'v');
      this.orbs.push({
        id: this.nextEntityId++,
        type: 'laser',
        axis,
        col: laserCol,
        row: 1,
        x: colToX(laserCol) + CELL_W / 2,
        y: startY + CELL_H / 2,
        fromY: startY + CELL_H / 2,
        toY: targetY + CELL_H / 2,
        radius: 13.5,
        collected: false,
        triggered: false,
        activeBallIds: new Set(),
        pulsePhase: Math.random() * Math.PI * 2,
      });
    }

    // 3) Determine brick count for this row
    let minBricks = 4;
    let maxBricks = 4;
    if (roundNum >= 2 && roundNum <= 4) {
      minBricks = 3;
      maxBricks = 5;
    } else if (roundNum >= 5 && roundNum <= 11) {
      minBricks = 4;
      maxBricks = 5;
    } else if (roundNum >= 12) {
      minBricks = 4;
      maxBricks = 6;
    }
    const count = Math.min(
      cols.length - (roundNum === 1 ? 1 : 0),
      minBricks + Math.floor(Math.random() * (maxBricks - minBricks + 1))
    );

    let elitesSpawned = 0;
    const maxElites = roundNum >= 8 ? 2 : 1;

    for (let i = 0; i < count; i++) {
      const col = cols[i];
      let hp = roundNum;
      let isElite = false;

      if (roundNum === 1) {
        hp = i < 2 ? 2 : 1;
      } else if (roundNum >= 3 && elitesSpawned < maxElites && Math.random() < 0.22) {
        hp = roundNum * 2;
        isElite = true;
        elitesSpawned += 1;
      } else if (roundNum >= 4) {
        const variance = Math.round(roundNum * (0.88 + Math.random() * 0.24));
        hp = Math.max(1, variance);
      }

      this.bricks.push({
        id: this.nextEntityId++,
        col,
        row: 1,
        x: colToX(col),
        y: startY,
        fromY: startY,
        toY: targetY,
        w: CELL_W,
        h: CELL_H,
        hp,
        maxHp: hp,
        isElite,
        hitFlash: 0,
        punch: 0,
      });
    }
  }

  /* ---- Input Handling ---- */
  bindEvents() {
    window.addEventListener('resize', () => this.setupCanvasScale());

    this.ui.themeBtn.addEventListener('click', () => {
      this.applyTheme(this.theme === 'dark' ? 'light' : 'dark');
    });

    this.ui.soundBtn.addEventListener('click', () => {
      this.sound.enabled = !this.sound.enabled;
      try {
        localStorage.setItem(STORAGE_SOUND_KEY, this.sound.enabled ? 'on' : 'off');
      } catch {
        // ignore
      }
      this.syncSoundButton();
      if (this.sound.enabled) this.sound.playLaunch();
    });

    this.ui.recallBtn.addEventListener('click', () => this.recallBalls());
    this.ui.restartBtn.addEventListener('click', () => this.resetGame());
    this.ui.goRestartBtn.addEventListener('click', () => this.resetGame());

    window.addEventListener('keydown', (e) => {
      if (e.code === 'Space') {
        if (this.phase === 'firing') {
          e.preventDefault();
          this.recallBalls();
        }
      } else if (e.code === 'Enter' && this.phase === 'gameover') {
        e.preventDefault();
        this.resetGame();
      }
    });

    const getCanvasPos = (ev) => {
      const rect = this.canvas.getBoundingClientRect();
      return {
        x: ((ev.clientX - rect.left) / rect.width) * CANVAS_W,
        y: ((ev.clientY - rect.top) / rect.height) * CANVAS_H,
      };
    };

    const updateAimFromPos = (pos, allowCancel) => {
      const dx = pos.x - this.launchX;
      const dy = pos.y - LAUNCH_Y;
      if (allowCancel && pos.y > LAUNCH_Y - 10) {
        this.pointerCancel = true;
        return;
      }
      this.pointerCancel = false;
      const safeDy = Math.min(-14, dy);
      let angle = Math.atan2(safeDy, dx);
      const minRad = (-MAX_AIM_DEG * Math.PI) / 180;
      const maxRad = (-MIN_AIM_DEG * Math.PI) / 180;
      angle = clamp(angle, minRad, maxRad);
      this.aimAngle = angle;
    };

    this.canvas.addEventListener('pointerenter', (ev) => {
      this.pointerInside = true;
      if (this.phase === 'aim') {
        updateAimFromPos(getCanvasPos(ev), false);
      }
    });

    this.canvas.addEventListener('pointerleave', () => {
      this.pointerInside = false;
      if (!this.pointerActive) {
        this.pointerCancel = false;
      }
    });

    this.canvas.addEventListener('pointerdown', (ev) => {
      if (ev.button !== 0 && ev.pointerType === 'mouse') return;
      if (this.phase !== 'aim') return;
      this.sound.ensureContext();
      this.canvas.setPointerCapture(ev.pointerId);
      this.pointerActive = true;
      this.pointerInside = true;
      updateAimFromPos(getCanvasPos(ev), false);
    });

    this.canvas.addEventListener('pointermove', (ev) => {
      if (this.phase !== 'aim') return;
      const pos = getCanvasPos(ev);
      if (this.pointerActive) {
        updateAimFromPos(pos, true);
      } else {
        this.pointerInside = true;
        updateAimFromPos(pos, false);
      }
    });

    const finishPointer = (ev) => {
      if (!this.pointerActive) return;
      this.pointerActive = false;
      if (this.canvas.hasPointerCapture(ev.pointerId)) {
        this.canvas.releasePointerCapture(ev.pointerId);
      }
      if (this.phase === 'aim' && !this.pointerCancel) {
        updateAimFromPos(getCanvasPos(ev), true);
        if (!this.pointerCancel) {
          this.fireVolley(this.aimAngle);
        }
      }
      this.pointerCancel = false;
    };

    this.canvas.addEventListener('pointerup', finishPointer);
    this.canvas.addEventListener('pointercancel', () => {
      this.pointerActive = false;
      this.pointerCancel = false;
    });
  }

  /* ---- Firing & Recall ---- */
  fireVolley(angleRad) {
    if (this.phase !== 'aim') return false;
    const minRad = (-MAX_AIM_DEG * Math.PI) / 180;
    const maxRad = (-MIN_AIM_DEG * Math.PI) / 180;
    this.fireAngle = clamp(angleRad, minRad, maxRad);
    this.aimAngle = this.fireAngle;

    this.phase = 'firing';
    this.balls = [];
    this.returningBalls = [];
    this.ballsToLaunch = this.ballCount;
    this.launchCooldown = 0;
    this.nextLaunchX = null;
    this.volleyElapsed = 0;
    this.speedMultiplier = 1;
    this.combo = 0;
    this.recalling = false;
    this.recallTimer = 0;

    // Reset laser orb touch state for new volley
    for (const orb of this.orbs) {
      orb.activeBallIds.clear();
    }

    this.sound.playLaunch();
    this.spawnNextBall();
    this.updateHUD();
    return true;
  }

  spawnNextBall() {
    if (this.ballsToLaunch <= 0) return;
    this.ballsToLaunch -= 1;
    this.launchCooldown = LAUNCH_INTERVAL;

    const vx = Math.cos(this.fireAngle) * BALL_SPEED;
    const vy = Math.sin(this.fireAngle) * BALL_SPEED;

    this.balls.push({
      id: this.nextEntityId++,
      x: this.launchX,
      y: LAUNCH_Y,
      vx,
      vy,
      wallStreak: 0,
      trail: [{ x: this.launchX, y: LAUNCH_Y }],
    });
  }

  recallBalls() {
    if (this.phase !== 'firing' || this.recalling) return false;
    this.recalling = true;
    this.recallTimer = 0;
    this.ballsToLaunch = 0;

    const targetX = this.nextLaunchX !== null ? this.nextLaunchX : this.launchX;
    this.nextLaunchX = targetX;

    for (const b of this.balls) {
      b.recallStartX = b.x;
      b.recallStartY = b.y;
      b.trail = [];
    }
    for (const rb of this.returningBalls) {
      rb.recallStartX = rb.x;
    }
    this.updateHUD();
    return true;
  }

  /* ---- Physics & Collisions ---- */
  update(dt) {
    this.animTime += dt;

    if (this.shakeTimer > 0) {
      this.shakeTimer = Math.max(0, this.shakeTimer - dt);
    }

    // Brick visual feedback decay
    for (const brick of this.bricks) {
      if (brick.hitFlash > 0) brick.hitFlash = Math.max(0, brick.hitFlash - dt / 0.11);
      if (brick.punch > 0) brick.punch = Math.max(0, brick.punch - dt / 0.11);
    }

    this.updateEffects(dt);

    if (this.phase === 'firing') {
      this.updateFiring(dt);
    } else if (this.phase === 'shifting') {
      this.updateShifting(dt);
    }
  }

  updateFiring(dt) {
    if (this.recalling) {
      this.recallTimer += dt;
      const t = clamp(this.recallTimer / RECALL_DURATION, 0, 1);
      const ease = easeOutCubic(t);
      const targetX = this.nextLaunchX;

      for (const b of this.balls) {
        b.x = lerp(b.recallStartX, targetX, ease);
        b.y = lerp(b.recallStartY, LAUNCH_Y, ease);
      }
      for (const rb of this.returningBalls) {
        rb.x = lerp(rb.recallStartX !== undefined ? rb.recallStartX : rb.x, targetX, ease);
      }

      if (t >= 1) {
        this.balls = [];
        this.returningBalls = [];
        this.finishVolley();
      }
      return;
    }

    this.volleyElapsed += dt;

    // Auto speed-up after 6s (2×) and 15s (3×)
    const prevSpeed = this.speedMultiplier;
    if (this.volleyElapsed >= ULTRA_SPEEDUP_TIME) {
      this.speedMultiplier = 3;
    } else if (this.volleyElapsed >= AUTO_SPEEDUP_TIME) {
      this.speedMultiplier = 2;
    }
    if (this.speedMultiplier !== prevSpeed) {
      this.updateHUD();
    }

    // Launch remaining balls on 55ms schedule (scales with speedMultiplier)
    if (this.ballsToLaunch > 0) {
      this.launchCooldown -= dt * this.speedMultiplier;
      while (this.ballsToLaunch > 0 && this.launchCooldown <= 0) {
        this.spawnNextBall();
      }
    }

    const simDt = dt * this.speedMultiplier;
    const stepCount = Math.max(1, Math.ceil((BALL_SPEED * simDt) / MAX_SUBSTEP_DIST));
    const subDt = simDt / stepCount;

    const landedThisFrame = [];

    for (let i = this.balls.length - 1; i >= 0; i--) {
      const ball = this.balls[i];
      let landed = false;

      for (let s = 0; s < stepCount; s++) {
        ball.x += ball.vx * subDt;
        ball.y += ball.vy * subDt;

        // Left & right walls
        if (ball.x - BALL_RADIUS < ARENA_LEFT) {
          ball.x = ARENA_LEFT + BALL_RADIUS;
          ball.vx = Math.abs(ball.vx);
          ball.wallStreak += 1;
          this.preventFlatLoop(ball);
          this.sound.playWallBounce();
        } else if (ball.x + BALL_RADIUS > ARENA_RIGHT) {
          ball.x = ARENA_RIGHT - BALL_RADIUS;
          ball.vx = -Math.abs(ball.vx);
          ball.wallStreak += 1;
          this.preventFlatLoop(ball);
          this.sound.playWallBounce();
        }

        // Top ceiling
        if (ball.y - BALL_RADIUS < ARENA_TOP) {
          ball.y = ARENA_TOP + BALL_RADIUS;
          ball.vy = Math.abs(ball.vy);
          this.preventFlatLoop(ball);
          this.sound.playWallBounce();
        }

        // Floor return check
        if (ball.vy > 0 && ball.y >= LAUNCH_Y) {
          ball.y = LAUNCH_Y;
          landed = true;
          break;
        }

        // Brick collisions
        this.resolveBallBrickCollision(ball);

        // Pickup orb collisions (pass-through, no deflection)
        this.resolveBallOrbCollision(ball);
      }

      if (landed) {
        this.balls.splice(i, 1);
        landedThisFrame.push(ball);
      } else {
        ball.trail.push({ x: ball.x, y: ball.y });
        if (ball.trail.length > 6) ball.trail.shift();
      }
    }

    // Handle balls that landed on the bottom rail
    for (const ball of landedThisFrame) {
      const clampedX = clamp(ball.x, ARENA_LEFT + 22, ARENA_RIGHT - 22);
      if (this.nextLaunchX === null) {
        this.nextLaunchX = clampedX;
      } else {
        this.returningBalls.push({
          x: clampedX,
          y: LAUNCH_Y,
        });
      }
    }

    // Slide returning balls smoothly toward nextLaunchX along the rail
    if (this.nextLaunchX !== null) {
      for (let i = this.returningBalls.length - 1; i >= 0; i--) {
        const rb = this.returningBalls[i];
        const diff = this.nextLaunchX - rb.x;
        const step = 980 * dt;
        if (Math.abs(diff) <= step) {
          this.returningBalls.splice(i, 1);
        } else {
          rb.x += Math.sign(diff) * step;
        }
      }
    }

    if (this.ballsToLaunch === 0 && this.balls.length === 0 && this.returningBalls.length === 0) {
      this.finishVolley();
    }
  }

  preventFlatLoop(ball) {
    const speed = Math.hypot(ball.vx, ball.vy) || BALL_SPEED;
    const minVy = speed * 0.13; // >= ~7.5° slope
    if (Math.abs(ball.vy) < minVy) {
      const dirY = ball.vy >= 0 ? 1 : -1;
      const newVy = dirY * minVy;
      const newVx = Math.sign(ball.vx || 1) * Math.sqrt(Math.max(1, speed * speed - newVy * newVy));
      ball.vx = newVx;
      ball.vy = newVy;
    }
    if (ball.wallStreak >= 4) {
      ball.wallStreak = 0;
      const nudgeVy = ball.vy + speed * 0.1;
      const mag = Math.hypot(ball.vx, nudgeVy) || speed;
      ball.vx = (ball.vx / mag) * speed;
      ball.vy = (nudgeVy / mag) * speed;
    }
  }

  resolveBallBrickCollision(ball) {
    let bestBrick = null;
    let bestDistSq = BALL_RADIUS * BALL_RADIUS;
    let bestCx = 0;
    let bestCy = 0;

    for (let i = 0; i < this.bricks.length; i++) {
      const br = this.bricks[i];
      if (br.hp <= 0) continue;
      // Fast AABB reject
      if (
        ball.x + BALL_RADIUS < br.x ||
        ball.x - BALL_RADIUS > br.x + br.w ||
        ball.y + BALL_RADIUS < br.y ||
        ball.y - BALL_RADIUS > br.y + br.h
      ) {
        continue;
      }

      const cx = clamp(ball.x, br.x, br.x + br.w);
      const cy = clamp(ball.y, br.y, br.y + br.h);
      const dx = ball.x - cx;
      const dy = ball.y - cy;
      const distSq = dx * dx + dy * dy;

      if (distSq < bestDistSq) {
        bestDistSq = distSq;
        bestBrick = br;
        bestCx = cx;
        bestCy = cy;
      }
    }

    if (!bestBrick) return;

    let nx = ball.x - bestCx;
    let ny = ball.y - bestCy;
    const dist = Math.hypot(nx, ny);

    if (dist > 0.0001) {
      nx /= dist;
      ny /= dist;
    } else {
      // Ball center fell inside rectangle — resolve via shallowest face
      const dl = Math.abs(ball.x - bestBrick.x);
      const dr = Math.abs(bestBrick.x + bestBrick.w - ball.x);
      const dt = Math.abs(ball.y - bestBrick.y);
      const db = Math.abs(bestBrick.y + bestBrick.h - ball.y);
      const m = Math.min(dl, dr, dt, db);
      if (m === dl) { nx = -1; ny = 0; }
      else if (m === dr) { nx = 1; ny = 0; }
      else if (m === dt) { nx = 0; ny = -1; }
      else { nx = 0; ny = 1; }
    }

    // Push ball cleanly outside brick
    ball.x = bestCx + nx * (BALL_RADIUS + 0.08);
    ball.y = bestCy + ny * (BALL_RADIUS + 0.08);

    const dot = ball.vx * nx + ball.vy * ny;
    if (dot < 0) {
      ball.vx -= 2 * dot * nx;
      ball.vy -= 2 * dot * ny;
      // Re-normalize speed to avoid floating drift
      const mag = Math.hypot(ball.vx, ball.vy) || BALL_SPEED;
      ball.vx = (ball.vx / mag) * BALL_SPEED;
      ball.vy = (ball.vy / mag) * BALL_SPEED;
    }

    ball.wallStreak = 0;
    this.preventFlatLoop(ball);
    this.damageBrick(bestBrick, 1, bestCx, bestCy);
  }

  damageBrick(brick, amount, hitX, hitY) {
    if (brick.hp <= 0) return;
    brick.hp -= amount;
    brick.hitFlash = 1;
    brick.punch = 1;
    this.score += amount;
    this.combo += 1;
    if (this.phase === 'firing' && !this.recalling && this.speedMultiplier === 1) {
      this.ui.statusSub.textContent = `当前发射 ×${this.ballCount} · 连击 ${this.combo}`;
    }

    const palette = getBrickColors(Math.max(1, brick.hp + amount), this.theme === 'light');

    if (brick.hp <= 0) {
      this.sound.playBrickBreak(this.combo);
      this.triggerShake(2.1, 0.085);
      this.spawnShatterParticles(
        brick.x + brick.w / 2,
        brick.y + brick.h / 2,
        palette.fill,
        palette.top
      );
      const idx = this.bricks.indexOf(brick);
      if (idx !== -1) this.bricks.splice(idx, 1);
    } else {
      this.sound.playBrickHit(this.combo);
      this.spawnHitSparks(hitX, hitY, palette.top);
    }
  }

  resolveBallOrbCollision(ball) {
    for (let i = this.orbs.length - 1; i >= 0; i--) {
      const orb = this.orbs[i];
      if (orb.collected) continue;

      const dx = ball.x - orb.x;
      const dy = ball.y - orb.y;
      const hitDist = BALL_RADIUS + orb.radius;
      const overlapping = dx * dx + dy * dy <= hitDist * hitDist;

      if (orb.type === 'plus') {
        if (overlapping) {
          orb.collected = true;
          this.pendingBalls += 1;
          this.sound.playPickupPlus();
          this.spawnOrbBurst(orb.x, orb.y, THEMES[this.theme].orbPlus, 10);
          this.floatTexts.push({
            x: orb.x,
            y: orb.y - 6,
            text: '+1 球',
            color: THEMES[this.theme].orbPlus,
            life: 0.72,
            maxLife: 0.72,
          });
          this.orbs.splice(i, 1);
          this.updateHUD();
        }
      } else if (orb.type === 'laser') {
        if (overlapping) {
          if (!orb.activeBallIds.has(ball.id)) {
            orb.activeBallIds.add(ball.id);
            orb.triggered = true;
            this.fireLaser(orb);
          }
        } else if (orb.activeBallIds.has(ball.id)) {
          // Ball exited orb radius — can re-trigger on a rebound!
          orb.activeBallIds.delete(ball.id);
        }
      }
    }
  }

  fireLaser(orb) {
    this.sound.playLaserZap();
    this.triggerShake(1.6, 0.07);

    this.lasers.push({
      axis: orb.axis,
      x: orb.x,
      y: orb.y,
      life: 0.24,
      maxLife: 0.24,
    });

    // Collect targets first so splicing broken bricks is safe
    const targets = [];
    for (const br of this.bricks) {
      if (orb.axis === 'h' && br.row === orb.row) {
        targets.push(br);
      } else if (orb.axis === 'v' && br.col === orb.col) {
        targets.push(br);
      }
    }

    for (const br of targets) {
      this.damageBrick(br, 1, br.x + br.w / 2, br.y + br.h / 2);
    }
  }

  finishVolley() {
    if (this.nextLaunchX !== null) {
      this.launchX = this.nextLaunchX;
    }
    this.nextLaunchX = null;

    if (this.pendingBalls > 0) {
      this.ballCount += this.pendingBalls;
      this.pendingBalls = 0;
      if (this.ballCount > this.maxBalls) {
        this.maxBalls = this.ballCount;
      }
    }

    // Consume triggered laser orbs at the end of the volley
    for (let i = this.orbs.length - 1; i >= 0; i--) {
      const orb = this.orbs[i];
      if (orb.type === 'laser' && orb.triggered) {
        this.spawnOrbBurst(orb.x, orb.y, THEMES[this.theme].orbLaser, 8);
        this.orbs.splice(i, 1);
      }
    }

    this.round += 1;
    if (this.round > this.bestRound) {
      this.bestRound = this.round;
      this.beatRecordThisRun = true;
      this.saveBestRound(this.bestRound);
    }

    this.speedMultiplier = 1;
    this.recalling = false;
    this.ui.speedPill.hidden = true;

    // Begin smooth row advance
    this.phase = 'shifting';
    this.shiftTimer = 0;

    for (const br of this.bricks) {
      br.row += 1;
      br.fromY = br.y;
      br.toY = rowToY(br.row);
    }
    for (const orb of this.orbs) {
      orb.row += 1;
      orb.fromY = orb.y;
      orb.toY = rowToY(orb.row) + CELL_H / 2;
    }

    this.spawnRow(this.round, true);
    this.updateHUD();
  }

  updateShifting(dt) {
    this.shiftTimer += dt;
    const t = clamp(this.shiftTimer / SHIFT_DURATION, 0, 1);
    const ease = easeOutCubic(t);

    for (const br of this.bricks) {
      br.y = lerp(br.fromY, br.toY, ease);
    }
    for (const orb of this.orbs) {
      orb.y = lerp(orb.fromY, orb.toY, ease);
    }

    if (t >= 1) {
      // Remove uncollected orbs that slipped past the danger line (orbs never end the game)
      this.orbs = this.orbs.filter((orb) => orb.row < DANGER_ROW);

      // Check Game Over: any brick reaches DANGER_ROW
      const breached = this.bricks.some((br) => br.row >= DANGER_ROW);
      if (breached) {
        this.triggerGameOver();
      } else {
        this.phase = 'aim';
        this.updateHUD();
      }
    }
  }

  triggerGameOver() {
    this.phase = 'gameover';
    this.sound.playGameOver();

    const isRecord = this.beatRecordThisRun && this.round > 1;
    this.ui.goRound.textContent = String(this.round);
    this.ui.goMaxBalls.textContent = String(this.maxBalls);
    this.ui.goBestRound.textContent = String(this.bestRound);
    this.ui.newRecordBadge.hidden = !isRecord;
    this.ui.gameoverOverlay.hidden = false;
    this.updateHUD();
  }

  /* ---- Visual Effects ---- */
  triggerShake(amp, duration) {
    if (this.reducedMotion) return;
    this.shakeAmp = Math.max(this.shakeAmp, amp);
    this.shakeTimer = Math.max(this.shakeTimer, duration);
  }

  spawnHitSparks(x, y, color) {
    const count = 4;
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 70 + Math.random() * 110;
      this.particles.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        size: 2.2 + Math.random() * 2,
        color,
        life: 0.24 + Math.random() * 0.12,
        maxLife: 0.36,
        gravity: 240,
      });
    }
  }

  spawnShatterParticles(cx, cy, colorA, colorB) {
    const count = 14;
    for (let i = 0; i < count; i++) {
      const ang = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.35;
      const spd = 95 + Math.random() * 195;
      this.particles.push({
        x: cx + (Math.random() - 0.5) * 26,
        y: cy + (Math.random() - 0.5) * 18,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 35,
        size: 3.2 + Math.random() * 4.2,
        color: i % 2 === 0 ? colorA : colorB,
        life: 0.38 + Math.random() * 0.22,
        maxLife: 0.6,
        gravity: 420,
      });
    }
  }

  spawnOrbBurst(x, y, color, count) {
    for (let i = 0; i < count; i++) {
      const ang = (Math.PI * 2 * i) / count;
      const spd = 75 + Math.random() * 95;
      this.particles.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        size: 2.6 + Math.random() * 2.4,
        color,
        life: 0.34 + Math.random() * 0.14,
        maxLife: 0.48,
        gravity: 140,
      });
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
      p.vy += p.gravity * dt;
      p.vx *= 0.985;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }

    for (let i = this.lasers.length - 1; i >= 0; i--) {
      this.lasers[i].life -= dt;
      if (this.lasers[i].life <= 0) this.lasers.splice(i, 1);
    }

    for (let i = this.floatTexts.length - 1; i >= 0; i--) {
      const ft = this.floatTexts[i];
      ft.life -= dt;
      ft.y -= 36 * dt;
      if (ft.life <= 0) this.floatTexts.splice(i, 1);
    }
  }

  /* ---- Trajectory Raycast (Sphere-Cast With True 1st Bounce!) ---- */
  computeTrajectory(angleRad) {
    const dx = Math.cos(angleRad);
    const dy = Math.sin(angleRad);

    const first = this.traceSphereRay(this.launchX, LAUNCH_Y, dx, dy, 900);
    const result = {
      startX: this.launchX,
      startY: LAUNCH_Y,
      hitX: first.x,
      hitY: first.y,
      hasBounce: first.hit,
      bounceEndX: first.x,
      bounceEndY: first.y,
    };

    if (first.hit) {
      const dot = dx * first.nx + dy * first.ny;
      const rdx = dx - 2 * dot * first.nx;
      const rdy = dy - 2 * dot * first.ny;
      const second = this.traceSphereRay(
        first.x + first.nx * 0.8,
        first.y + first.ny * 0.8,
        rdx,
        rdy,
        165
      );
      result.bounceEndX = second.x;
      result.bounceEndY = second.y;
    }

    return result;
  }

  traceSphereRay(ox, oy, dx, dy, maxDist) {
    const step = 3.0;
    let dist = 0;
    let x = ox;
    let y = oy;

    while (dist < maxDist) {
      dist += step;
      x = ox + dx * dist;
      y = oy + dy * dist;

      // Left / Right / Top walls
      if (x - BALL_RADIUS <= ARENA_LEFT) {
        return { hit: true, x: ARENA_LEFT + BALL_RADIUS, y, nx: 1, ny: 0 };
      }
      if (x + BALL_RADIUS >= ARENA_RIGHT) {
        return { hit: true, x: ARENA_RIGHT - BALL_RADIUS, y, nx: -1, ny: 0 };
      }
      if (y - BALL_RADIUS <= ARENA_TOP) {
        return { hit: true, x, y: ARENA_TOP + BALL_RADIUS, nx: 0, ny: 1 };
      }
      if (y >= LAUNCH_Y + 4 && dy > 0) {
        return { hit: false, x, y: LAUNCH_Y, nx: 0, ny: -1 };
      }

      // Bricks
      for (let i = 0; i < this.bricks.length; i++) {
        const br = this.bricks[i];
        if (
          x + BALL_RADIUS < br.x ||
          x - BALL_RADIUS > br.x + br.w ||
          y + BALL_RADIUS < br.y ||
          y - BALL_RADIUS > br.y + br.h
        ) {
          continue;
        }
        const cx = clamp(x, br.x, br.x + br.w);
        const cy = clamp(y, br.y, br.y + br.h);
        const vx = x - cx;
        const vy = y - cy;
        const dSq = vx * vx + vy * vy;
        if (dSq <= BALL_RADIUS * BALL_RADIUS) {
          const d = Math.hypot(vx, vy);
          let nx;
          let ny;
          if (d > 0.0001) {
            nx = vx / d;
            ny = vy / d;
          } else {
            const dl = Math.abs(x - br.x);
            const dr = Math.abs(br.x + br.w - x);
            const dt = Math.abs(y - br.y);
            const db = Math.abs(br.y + br.h - y);
            const m = Math.min(dl, dr, dt, db);
            if (m === dl) { nx = -1; ny = 0; }
            else if (m === dr) { nx = 1; ny = 0; }
            else if (m === dt) { nx = 0; ny = -1; }
            else { nx = 0; ny = 1; }
          }
          return {
            hit: true,
            x: cx + nx * BALL_RADIUS,
            y: cy + ny * BALL_RADIUS,
            nx,
            ny,
          };
        }
      }
    }

    return { hit: false, x, y, nx: 0, ny: 0 };
  }

  /* ---- HUD Sync ---- */
  updateHUD() {
    this.ui.roundVal.textContent = String(this.round);
    this.ui.ballCountVal.textContent = String(this.ballCount);
    this.ui.bestRoundVal.textContent = String(this.bestRound);

    if (this.pendingBalls > 0) {
      this.ui.pendingBallsBadge.textContent = `+${this.pendingBalls}`;
      this.ui.pendingBallsBadge.hidden = false;
    } else {
      this.ui.pendingBallsBadge.hidden = true;
    }

    const canRecall = this.phase === 'firing' && !this.recalling;
    this.ui.recallBtn.disabled = !canRecall;

    const banner = this.ui.statusBanner;
    banner.classList.remove('is-firing', 'is-fast', 'is-danger');

    if (this.phase === 'gameover') {
      banner.classList.add('is-danger');
      this.ui.statusTitle.textContent = '防线失守';
      this.ui.statusSub.textContent = `止步第 ${this.round} 回合 · 最高 ${this.maxBalls} 球`;
      this.ui.speedPill.hidden = true;
    } else if (this.phase === 'firing') {
      if (this.recalling) {
        banner.classList.add('is-firing');
        this.ui.statusTitle.textContent = '正在快速收回…';
        this.ui.statusSub.textContent = '所有弹球集合后开启下一回合';
      } else if (this.speedMultiplier > 1) {
        banner.classList.add('is-fast');
        this.ui.statusTitle.textContent = `弹球连弹中 · ${this.speedMultiplier}× 加速`;
        this.ui.statusSub.textContent = '按 Space 或点「一键收回」立即结束本轮';
        this.ui.speedPillText.textContent = `${this.speedMultiplier}× 自动加速`;
        this.ui.speedPill.hidden = false;
      } else {
        banner.classList.add('is-firing');
        this.ui.statusTitle.textContent = '弹球连弹中';
        this.ui.statusSub.textContent = `当前发射 ×${this.ballCount} · 连击 ${this.combo}`;
        this.ui.speedPill.hidden = true;
      }
    } else {
      const hasCritical = this.bricks.some((br) => br.row >= DANGER_ROW - 1);
      if (hasCritical) {
        banner.classList.add('is-danger');
        this.ui.statusTitle.textContent = '警戒！砖块逼近底线';
        this.ui.statusSub.textContent = '优先清理最底排砖块，避免触线';
      } else {
        this.ui.statusTitle.textContent = '准备发射';
        this.ui.statusSub.textContent =
          this.round === 1
            ? '吃掉绿色 +1 球，让下回合连发翻倍'
            : '瞄准侧墙折射，打穿顶区疯狂连弹';
      }
      this.ui.speedPill.hidden = true;
    }
  }

  /* ---- Rendering ---- */
  render() {
    const ctx = this.ctx;
    const theme = THEMES[this.theme];
    const isLight = this.theme === 'light';

    ctx.save();
    ctx.scale(this.dpr, this.dpr);

    // Subtle screen shake
    if (this.shakeTimer > 0) {
      const power = this.shakeAmp * (this.shakeTimer / 0.085);
      ctx.translate((Math.random() - 0.5) * power * 2, (Math.random() - 0.5) * power * 2);
    }

    // 1) Playfield background
    ctx.fillStyle = theme.bg;
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

    // Top subtle ambient glow
    const topGrad = ctx.createRadialGradient(CANVAS_W / 2, 16, 12, CANVAS_W / 2, 16, 260);
    topGrad.addColorStop(0, theme.bgTopGlow);
    topGrad.addColorStop(1, 'transparent');
    ctx.fillStyle = topGrad;
    ctx.fillRect(0, 0, CANVAS_W, 280);

    // 2) Architectural subtle grid inside arena
    ctx.strokeStyle = theme.grid;
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let c = 0; c <= COLS; c++) {
      const gx = Math.round(ARENA_LEFT + GAP / 2 + c * (CELL_W + GAP)) + 0.5;
      ctx.moveTo(gx, ARENA_TOP);
      ctx.lineTo(gx, DANGER_Y);
    }
    for (let r = 1; r <= DANGER_ROW; r++) {
      const gy = Math.round(ROW_BASE_Y + r * ROW_STEP - GAP / 2) + 0.5;
      ctx.moveTo(ARENA_LEFT, gy);
      ctx.lineTo(ARENA_RIGHT, gy);
    }
    ctx.stroke();

    // 3) Danger zone tint & dashed line
    const hasCritical = this.bricks.some((br) => br.row >= DANGER_ROW - 1);
    const dangerPulse = hasCritical ? 0.55 + 0.45 * Math.sin(this.animTime * 6.5) : 0.35;
    ctx.fillStyle = theme.dangerTint;
    ctx.fillRect(ARENA_LEFT, DANGER_Y - ROW_STEP, ARENA_RIGHT - ARENA_LEFT, ROW_STEP);

    ctx.save();
    ctx.strokeStyle = theme.dangerLine;
    ctx.globalAlpha = 0.45 + dangerPulse * 0.55;
    ctx.lineWidth = 1.5;
    ctx.setLineDash([6, 6]);
    ctx.beginPath();
    ctx.moveTo(ARENA_LEFT + 2, DANGER_Y);
    ctx.lineTo(ARENA_RIGHT - 2, DANGER_Y);
    ctx.stroke();
    ctx.restore();

    // 4) Bottom launch rail
    ctx.fillStyle = theme.railBg;
    ctx.fillRect(0, ARENA_BOTTOM, CANVAS_W, CANVAS_H - ARENA_BOTTOM);
    ctx.strokeStyle = theme.railLine;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, ARENA_BOTTOM + 0.5);
    ctx.lineTo(CANVAS_W, ARENA_BOTTOM + 0.5);
    ctx.stroke();

    // Arena inner border
    ctx.strokeStyle = theme.border;
    ctx.lineWidth = 1;
    ctx.strokeRect(ARENA_LEFT + 0.5, ARENA_TOP + 0.5, ARENA_RIGHT - ARENA_LEFT - 1, ARENA_BOTTOM - ARENA_TOP - 1);

    // 5) Laser beams (behind orbs/balls, bright sweep across bricks)
    this.renderLasers(ctx, theme);

    // 6) Bricks
    this.renderBricks(ctx, theme, isLight);

    // 7) Orbs (+1 & ⚡ Laser)
    this.renderOrbs(ctx, theme);

    // 8) Aim trajectory preview (in 'aim' phase)
    if (this.phase === 'aim') {
      this.renderAimPreview(ctx, theme);
    }

    // 9) Balls, trails, returning balls, and launch hub
    this.renderBallsAndLauncher(ctx, theme, isLight);

    // 10) Particles & floating popups
    this.renderParticles(ctx);
    this.renderFloatTexts(ctx);

    ctx.restore();
  }

  renderBricks(ctx, theme, isLight) {
    for (const br of this.bricks) {
      const colors = getBrickColors(br.hp, isLight);
      const shrink = br.punch * 2.1;
      const x = br.x + shrink;
      const y = br.y + shrink;
      const w = br.w - shrink * 2;
      const h = br.h - shrink * 2;
      const critical = br.row >= DANGER_ROW - 1;

      ctx.save();

      // Subtle glow in dark theme or critical pulse
      if (!isLight) {
        ctx.shadowColor = critical ? 'rgba(255, 86, 68, 0.58)' : colors.glow;
        ctx.shadowBlur = critical ? 12 + Math.sin(this.animTime * 8) * 4 : 9;
        ctx.shadowOffsetY = 2;
      } else {
        ctx.shadowColor = 'rgba(20, 32, 60, 0.14)';
        ctx.shadowBlur = 6;
        ctx.shadowOffsetY = 2;
      }

      // Base bevel bottom layer
      drawRoundedRect(ctx, x, y, w, h, 8);
      ctx.fillStyle = colors.edge;
      ctx.fill();

      // Clear shadow for crisp inner tile layers
      ctx.shadowColor = 'transparent';
      ctx.shadowBlur = 0;
      ctx.shadowOffsetY = 0;

      // Main tile face (slight 2.5px tactile top bevel)
      const grad = ctx.createLinearGradient(x, y, x, y + h - 2);
      grad.addColorStop(0, colors.top);
      grad.addColorStop(0.28, colors.fill);
      grad.addColorStop(1, colors.fill);

      drawRoundedRect(ctx, x, y, w, h - 2.5, 7.5);
      ctx.fillStyle = grad;
      ctx.fill();

      // Crisp specular top hairline
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.28)';
      ctx.lineWidth = 1;
      drawRoundedRect(ctx, x + 0.75, y + 0.75, w - 1.5, h - 4, 7);
      ctx.stroke();

      // Elite double-HP subtle diamond accent at top-right corner
      if (br.isElite) {
        ctx.fillStyle = 'rgba(255, 255, 255, 0.65)';
        ctx.beginPath();
        ctx.moveTo(x + w - 9, y + 5.5);
        ctx.lineTo(x + w - 6, y + 8.5);
        ctx.lineTo(x + w - 9, y + 11.5);
        ctx.lineTo(x + w - 12, y + 8.5);
        ctx.closePath();
        ctx.fill();
      }

      // Critical danger warning border on row 9
      if (critical) {
        ctx.strokeStyle = `rgba(255, 255, 255, ${0.45 + 0.4 * Math.sin(this.animTime * 9)})`;
        ctx.lineWidth = 1.8;
        drawRoundedRect(ctx, x + 1, y + 1, w - 2, h - 2, 7.5);
        ctx.stroke();
      }

      // Hit-flash white overlay
      if (br.hitFlash > 0) {
        drawRoundedRect(ctx, x, y, w, h - 2, 7.5);
        ctx.fillStyle = `rgba(255, 255, 255, ${(br.hitFlash * 0.52).toFixed(3)})`;
        ctx.fill();
      }

      // High-contrast monospace HP number
      const hpStr = String(br.hp);
      const fontSize = hpStr.length >= 3 ? 15 : 17.5;
      ctx.font = `700 ${fontSize}px "JetBrains Mono", "Cascadia Code", ui-monospace, Consolas, monospace`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = theme.brickTextShadow;
      ctx.fillText(hpStr, x + w / 2, y + h / 2 + 0.5);
      ctx.fillStyle = theme.brickText;
      ctx.fillText(hpStr, x + w / 2, y + h / 2 - 0.5);

      ctx.restore();
    }
  }

  renderOrbs(ctx, theme) {
    for (const orb of this.orbs) {
      const pulse = Math.sin(this.animTime * 4.4 + orb.pulsePhase);
      const ringR = orb.radius + 2.5 + pulse * 2.2;

      ctx.save();
      if (orb.type === 'plus') {
        // Outer breathing ring
        ctx.beginPath();
        ctx.arc(orb.x, orb.y, ringR, 0, Math.PI * 2);
        ctx.strokeStyle = theme.orbPlus;
        ctx.globalAlpha = 0.32 + pulse * 0.16;
        ctx.lineWidth = 1.8;
        ctx.stroke();

        // Glowing core
        ctx.globalAlpha = 1;
        ctx.shadowColor = theme.orbPlus;
        ctx.shadowBlur = 12;
        ctx.beginPath();
        ctx.arc(orb.x, orb.y, orb.radius, 0, Math.PI * 2);
        ctx.fillStyle = this.theme === 'dark' ? 'rgba(16, 48, 42, 0.92)' : 'rgba(236, 253, 245, 0.96)';
        ctx.fill();
        ctx.lineWidth = 2.2;
        ctx.strokeStyle = theme.orbPlus;
        ctx.stroke();

        ctx.shadowBlur = 0;
        ctx.fillStyle = theme.orbPlus;
        ctx.font = '800 11.5px "JetBrains Mono", ui-monospace, monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('+1', orb.x, orb.y + 0.5);
      } else if (orb.type === 'laser') {
        // Directional tick indicators showing row vs column sweep
        ctx.strokeStyle = theme.orbLaser;
        ctx.globalAlpha = 0.65;
        ctx.lineWidth = 2;
        ctx.beginPath();
        if (orb.axis === 'h') {
          ctx.moveTo(orb.x - orb.radius - 7, orb.y);
          ctx.lineTo(orb.x - orb.radius - 2, orb.y);
          ctx.moveTo(orb.x + orb.radius + 2, orb.y);
          ctx.lineTo(orb.x + orb.radius + 7, orb.y);
        } else {
          ctx.moveTo(orb.x, orb.y - orb.radius - 7);
          ctx.lineTo(orb.x, orb.y - orb.radius - 2);
          ctx.moveTo(orb.x, orb.y + orb.radius + 2);
          ctx.lineTo(orb.x, orb.y + orb.radius + 7);
        }
        ctx.stroke();

        // Outer pulse ring
        ctx.beginPath();
        ctx.arc(orb.x, orb.y, ringR, 0, Math.PI * 2);
        ctx.globalAlpha = 0.28 + pulse * 0.16;
        ctx.lineWidth = 1.6;
        ctx.stroke();

        // Orb body
        ctx.globalAlpha = 1;
        ctx.shadowColor = theme.orbLaser;
        ctx.shadowBlur = 13;
        ctx.beginPath();
        ctx.arc(orb.x, orb.y, orb.radius, 0, Math.PI * 2);
        ctx.fillStyle = this.theme === 'dark' ? 'rgba(54, 38, 12, 0.92)' : 'rgba(255, 251, 235, 0.96)';
        ctx.fill();
        ctx.lineWidth = 2.2;
        ctx.strokeStyle = theme.orbLaser;
        ctx.stroke();

        // Crisp lightning bolt vector inside
        ctx.shadowBlur = 0;
        ctx.fillStyle = theme.orbLaser;
        ctx.beginPath();
        ctx.moveTo(orb.x + 1.5, orb.y - 7.5);
        ctx.lineTo(orb.x - 4.8, orb.y + 0.8);
        ctx.lineTo(orb.x - 0.3, orb.y + 0.8);
        ctx.lineTo(orb.x - 2.0, orb.y + 7.5);
        ctx.lineTo(orb.x + 4.8, orb.y - 0.8);
        ctx.lineTo(orb.x + 0.4, orb.y - 0.8);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }
  }

  renderLasers(ctx, theme) {
    for (const laser of this.lasers) {
      const alpha = clamp(laser.life / laser.maxLife, 0, 1);
      const width = 4 + alpha * 14;

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = theme.laserGlow;
      ctx.lineWidth = width;
      ctx.lineCap = 'round';
      ctx.beginPath();
      if (laser.axis === 'h') {
        ctx.moveTo(ARENA_LEFT + 2, laser.y);
        ctx.lineTo(ARENA_RIGHT - 2, laser.y);
      } else {
        ctx.moveTo(laser.x, ARENA_TOP + 2);
        ctx.lineTo(laser.x, ARENA_BOTTOM - 2);
      }
      ctx.stroke();

      // Hot inner white-gold core
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2 + alpha * 3;
      ctx.stroke();
      ctx.restore();
    }
  }

  renderAimPreview(ctx, theme) {
    if (this.pointerCancel) {
      ctx.save();
      ctx.font = '600 12px "PingFang SC", "Microsoft YaHei UI", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = theme.cancelText;
      ctx.fillText('松手取消发射', this.launchX, LAUNCH_Y - 22);
      ctx.restore();
      return;
    }

    const traj = this.computeTrajectory(this.aimAngle);
    const activeOpacity = this.pointerActive || this.pointerInside ? 0.96 : 0.46;

    const drawDotLine = (x1, y1, x2, y2, spacing, color, baseAlpha, fadeOut) => {
      const dx = x2 - x1;
      const dy = y2 - y1;
      const len = Math.hypot(dx, dy);
      if (len < 6) return;
      const ux = dx / len;
      const uy = dy / len;
      const phaseOffset = (this.animTime * 32) % spacing;

      for (let d = 12 + phaseOffset; d < len - 2; d += spacing) {
        const ratio = d / len;
        const alpha = fadeOut ? baseAlpha * (1 - ratio * 0.85) : baseAlpha * (0.95 - ratio * 0.15);
        const radius = fadeOut ? 2.5 - ratio * 0.9 : 2.8;
        ctx.beginPath();
        ctx.arc(x1 + ux * d, y1 + uy * d, Math.max(1.2, radius), 0, Math.PI * 2);
        ctx.fillStyle = color;
        ctx.globalAlpha = clamp(alpha, 0.08, 1);
        ctx.fill();
      }
    };

    ctx.save();
    drawDotLine(traj.startX, traj.startY, traj.hitX, traj.hitY, 13, theme.aimPrimary, activeOpacity, false);

    if (traj.hasBounce) {
      // Crisp hollow impact ring at exact first reflection point
      ctx.globalAlpha = activeOpacity;
      ctx.beginPath();
      ctx.arc(traj.hitX, traj.hitY, BALL_RADIUS - 0.5, 0, Math.PI * 2);
      ctx.strokeStyle = theme.aimPrimary;
      ctx.lineWidth = 1.8;
      ctx.stroke();

      // Reflected dotted bounce trajectory
      drawDotLine(
        traj.hitX,
        traj.hitY,
        traj.bounceEndX,
        traj.bounceEndY,
        12,
        theme.aimBounce,
        activeOpacity * 0.85,
        true
      );
    }
    ctx.restore();
  }

  renderBallsAndLauncher(ctx, theme, isLight) {
    // 1) Launch position marker & waiting balls
    const showOriginMarker = this.phase === 'aim' || this.ballsToLaunch > 0;
    if (showOriginMarker) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(this.launchX, LAUNCH_Y, BALL_RADIUS + 4, 0, Math.PI * 2);
      ctx.strokeStyle = theme.aimPrimary;
      ctx.globalAlpha = 0.28;
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.restore();

      this.drawSingleBall(ctx, this.launchX, LAUNCH_Y, theme, isLight, false);
    }

    // 2) Next round landing anchor marker during flight
    if (this.phase === 'firing' && this.nextLaunchX !== null) {
      this.drawSingleBall(ctx, this.nextLaunchX, LAUNCH_Y, theme, isLight, false);
    }

    // 3) Returning balls sliding along the rail
    for (const rb of this.returningBalls) {
      this.drawSingleBall(ctx, rb.x, rb.y, theme, isLight, false);
    }

    // 4) Active in-flight balls + trails
    const isFast = this.speedMultiplier > 1;
    for (const ball of this.balls) {
      if (!this.recalling && ball.trail.length > 1) {
        ctx.save();
        for (let i = 0; i < ball.trail.length - 1; i++) {
          const p = ball.trail[i];
          const frac = (i + 1) / ball.trail.length;
          ctx.beginPath();
          ctx.arc(p.x, p.y, BALL_RADIUS * frac * 0.82, 0, Math.PI * 2);
          ctx.fillStyle = isFast ? theme.ballFastTrail : theme.ballTrail;
          ctx.globalAlpha = frac * 0.42;
          ctx.fill();
        }
        ctx.restore();
      }
      this.drawSingleBall(ctx, ball.x, ball.y, theme, isLight, this.recalling);
    }

    // 5) Ball count pill centered beneath launch hub on the bottom rail
    const anchorX =
      this.phase === 'firing' && this.nextLaunchX !== null ? this.nextLaunchX : this.launchX;
    const displayCount =
      this.phase === 'firing' ? Math.max(0, this.ballsToLaunch) : this.ballCount;
    const labelText =
      this.phase === 'firing'
        ? displayCount > 0
          ? `剩余 ×${displayCount}`
          : this.pendingBalls > 0
            ? `下轮 ×${this.ballCount + this.pendingBalls}`
            : `下轮落点`
        : `×${this.ballCount}`;

    ctx.save();
    ctx.font = '700 12px "JetBrains Mono", "PingFang SC", ui-monospace, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = theme.labelText;
    ctx.fillText(labelText, clamp(anchorX, 46, CANVAS_W - 46), ARENA_BOTTOM + 20);
    ctx.restore();
  }

  drawSingleBall(ctx, x, y, theme, isLight, isRecalling) {
    ctx.save();
    if (isRecalling) {
      ctx.globalAlpha = 0.72;
      ctx.beginPath();
      ctx.arc(x, y, BALL_RADIUS * 0.9, 0, Math.PI * 2);
      ctx.fillStyle = theme.ballRecall;
      ctx.fill();
      ctx.restore();
      return;
    }

    if (!isLight) {
      ctx.shadowColor = this.speedMultiplier > 1 ? 'rgba(251, 191, 36, 0.7)' : 'rgba(125, 211, 252, 0.75)';
      ctx.shadowBlur = 9;
    }

    const grad = ctx.createRadialGradient(x - 2, y - 2, 1, x, y, BALL_RADIUS);
    if (isLight) {
      grad.addColorStop(0, '#475569');
      grad.addColorStop(0.55, '#1e293b');
      grad.addColorStop(1, '#0f172a');
    } else {
      grad.addColorStop(0, '#ffffff');
      grad.addColorStop(0.7, '#e0f2fe');
      grad.addColorStop(1, this.speedMultiplier > 1 ? '#fcd34d' : theme.ballRim);
    }

    ctx.beginPath();
    ctx.arc(x, y, BALL_RADIUS, 0, Math.PI * 2);
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.restore();
  }

  renderParticles(ctx) {
    for (const p of this.particles) {
      const alpha = clamp(p.life / p.maxLife, 0, 1);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = p.color;
      const s = p.size * (0.45 + alpha * 0.55);
      ctx.fillRect(p.x - s / 2, p.y - s / 2, s, s);
      ctx.restore();
    }
  }

  renderFloatTexts(ctx) {
    for (const ft of this.floatTexts) {
      const alpha = clamp(ft.life / ft.maxLife, 0, 1);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.font = '800 13px "JetBrains Mono", "PingFang SC", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, ft.x, ft.y);
      ctx.restore();
    }
  }

  /* ---- Main Loop ---- */
  loop(ts) {
    if (!this.lastFrameTime) this.lastFrameTime = ts;
    const dt = Math.min(0.05, Math.max(0.001, (ts - this.lastFrameTime) / 1000));
    this.lastFrameTime = ts;

    this.update(dt);
    this.render();

    requestAnimationFrame((nextTs) => this.loop(nextTs));
  }

  /* ---- Debug API for Automated Testing ---- */
  exposeDebug() {
    const game = this;
    window.__brickDebug = {
      get state() {
        return {
          phase: game.phase,
          round: game.round,
          bestRound: game.bestRound,
          ballCount: game.ballCount,
          pendingBalls: game.pendingBalls,
          maxBalls: game.maxBalls,
          activeBalls: game.balls.length,
          ballsToLaunch: game.ballsToLaunch,
          bricksCount: game.bricks.length,
          orbsCount: game.orbs.length,
          speedMultiplier: game.speedMultiplier,
          volleyElapsed: Number(game.volleyElapsed.toFixed(2)),
          launchX: Number(game.launchX.toFixed(1)),
          aimAngleDeg: Number(((game.aimAngle * 180) / Math.PI).toFixed(1)),
          score: game.score,
          combo: game.combo,
          theme: game.theme,
          soundEnabled: game.sound.enabled,
          bricks: game.bricks.map((b) => ({
            col: b.col,
            row: b.row,
            hp: b.hp,
            isElite: b.isElite,
          })),
          orbs: game.orbs.map((o) => ({
            type: o.type,
            axis: o.axis || null,
            col: o.col,
            row: o.row,
          })),
        };
      },
      fireAtAngle(angleInput) {
        if (typeof angleInput !== 'number' || !Number.isFinite(angleInput)) return false;
        let rad;
        if (Math.abs(angleInput) <= Math.PI + 0.01) {
          rad = angleInput > 0 ? -angleInput : angleInput;
        } else {
          const deg = angleInput > 0 ? -angleInput : angleInput;
          rad = (deg * Math.PI) / 180;
        }
        return game.fireVolley(rad);
      },
      recallBalls() {
        return game.recallBalls();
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
    new BrickBreakerGame();
  });
} else {
  new BrickBreakerGame();
}
