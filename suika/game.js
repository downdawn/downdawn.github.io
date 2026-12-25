// 合成技术栈 · Tech Stack Suika Merge
// Zero-dependency 2D rigid-circle physics + tactile studio canvas renderer

const WORLD_W = 420;
const WORLD_H = 600;
const DROP_Y = 58;
const DANGER_Y = 112;
const DANGER_LIMIT = 2.2; // seconds above danger line triggers Game Over
const DROP_COOLDOWN_MS = 420;
const MAX_SPAWN_TIER = 4; // Tiers 0..4 (HTML..Py)
const MAX_MERGE_BONUS = 500; // Two AI Agents colliding bonus

const GRAVITY = 1360;
const FIXED_DT = 1 / 60;
const SUBSTEPS = 2;
const RELAX_ITERATIONS = 6;

const STORAGE_BEST_KEY = 'suika_tech_best_v1';
const STORAGE_THEME_KEY = 'suika_tech_theme_v1';
const STORAGE_MUTE_KEY = 'suika_tech_mute_v1';

const TIERS = [
  {
    tier: 0,
    name: 'HTML',
    radius: 18,
    score: 2,
    fill: '#E34F26',
    light: '#FF8663',
    dark: '#A93212',
    textColor: '#FFFFFF',
    faceColor: 'rgba(65, 16, 4, 0.75)',
    fontSize: 10,
    style: 'html',
  },
  {
    tier: 1,
    name: 'CSS',
    radius: 23,
    score: 4,
    fill: '#264DE4',
    light: '#688BFF',
    dark: '#16309E',
    textColor: '#FFFFFF',
    faceColor: 'rgba(12, 22, 74, 0.78)',
    fontSize: 11,
    style: 'css',
  },
  {
    tier: 2,
    name: 'JS',
    radius: 29,
    score: 8,
    fill: '#F0DB4F',
    light: '#FFF39A',
    dark: '#C4A819',
    textColor: '#2B240C',
    faceColor: 'rgba(54, 42, 6, 0.78)',
    fontSize: 14,
    style: 'js',
  },
  {
    tier: 3,
    name: 'TS',
    radius: 35,
    score: 16,
    fill: '#3178C6',
    light: '#6EB0F7',
    dark: '#1C4E8A',
    textColor: '#FFFFFF',
    faceColor: 'rgba(13, 38, 70, 0.78)',
    fontSize: 16,
    style: 'ts',
  },
  {
    tier: 4,
    name: 'Py',
    radius: 42,
    score: 32,
    fill: '#3776AB',
    light: '#68A8DF',
    dark: '#224F77',
    accent: '#FFD43B',
    textColor: '#FFFFFF',
    faceColor: 'rgba(16, 40, 64, 0.8)',
    fontSize: 18,
    style: 'py',
  },
  {
    tier: 5,
    name: 'Go',
    radius: 46,
    score: 64,
    fill: '#00ADD8',
    light: '#68E2FF',
    dark: '#007496',
    textColor: '#FFFFFF',
    faceColor: 'rgba(5, 58, 74, 0.8)',
    fontSize: 19,
    style: 'go',
  },
  {
    tier: 6,
    name: 'React',
    radius: 52,
    score: 128,
    fill: '#20232A',
    light: '#3B4252',
    dark: '#101217',
    accent: '#61DAFB',
    textColor: '#61DAFB',
    faceColor: 'rgba(97, 218, 251, 0.88)',
    fontSize: 16,
    style: 'react',
  },
  {
    tier: 7,
    name: 'Docker',
    radius: 59,
    score: 256,
    fill: '#2496ED',
    light: '#6DC2FF',
    dark: '#1264A8',
    textColor: '#FFFFFF',
    faceColor: 'rgba(10, 48, 86, 0.8)',
    fontSize: 16,
    style: 'docker',
  },
  {
    tier: 8,
    name: 'K8s',
    radius: 67,
    score: 512,
    fill: '#326CE5',
    light: '#74A1FF',
    dark: '#1C44A0',
    textColor: '#FFFFFF',
    faceColor: 'rgba(15, 34, 88, 0.8)',
    fontSize: 20,
    style: 'k8s',
  },
  {
    tier: 9,
    name: 'MCP',
    radius: 74,
    score: 1024,
    fill: '#111827',
    light: '#2D3748',
    dark: '#070A12',
    accent: '#F59E0B',
    textColor: '#FDE68A',
    faceColor: 'rgba(251, 191, 36, 0.9)',
    fontSize: 21,
    style: 'mcp',
  },
  {
    tier: 10,
    name: 'AI Agent',
    radius: 82,
    score: 2048,
    fill: '#6D28D9',
    light: '#A78BFA',
    dark: '#4C1D95',
    accent: '#F59E0B',
    textColor: '#FFFFFF',
    faceColor: 'rgba(255, 248, 225, 0.92)',
    fontSize: 19,
    style: 'agent',
  },
];

// Pentatonic marimba frequencies (C5 -> C7)
const PENTATONIC_HZ = [
  523.25, 587.33, 659.25, 783.99, 880.0,
  1046.5, 1174.66, 1318.51, 1567.98, 1760.0, 2093.0,
];

// DOM references
const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');
const nextCanvas = document.getElementById('nextCanvas');
const nextCtx = nextCanvas.getContext('2d');

const scoreValueEl = document.getElementById('scoreValue');
const bestScoreValueEl = document.getElementById('bestScoreValue');
const nextTierNameEl = document.getElementById('nextTierName');
const comboBadgeEl = document.getElementById('comboBadge');
const ladderGridEl = document.getElementById('ladderGrid');
const unlockedCountEl = document.getElementById('unlockedCount');

const restartBtn = document.getElementById('restartBtn');
const soundBtn = document.getElementById('soundBtn');
const themeBtn = document.getElementById('themeBtn');

const gameOverOverlay = document.getElementById('gameOverOverlay');
const finalScoreEl = document.getElementById('finalScore');
const finalBestBadgeEl = document.getElementById('finalBestBadge');
const finalHighestOrbEl = document.getElementById('finalHighestOrb');
const finalHighestNameEl = document.getElementById('finalHighestName');
const finalMergesEl = document.getElementById('finalMerges');
const overlayRestartBtn = document.getElementById('overlayRestartBtn');

// --- Web Audio Synth ---
class SoundEngine {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.lastClackAt = 0;
    this.lastDangerTick = 0;
  }

  ensureContext() {
    if (this.muted) return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  playDrop(tier) {
    const audio = this.ensureContext();
    if (!audio) return;
    const now = audio.currentTime;
    const osc = audio.createOscillator();
    const gain = audio.createGain();
    osc.type = 'sine';
    const base = 360 - tier * 24;
    osc.frequency.setValueAtTime(base, now);
    osc.frequency.exponentialRampToValueAtTime(base * 0.56, now + 0.065);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.11, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.075);
    osc.connect(gain);
    gain.connect(audio.destination);
    osc.start(now);
    osc.stop(now + 0.08);
  }

  playClack(strength) {
    const audio = this.ensureContext();
    if (!audio) return;
    const nowMs = performance.now();
    if (nowMs - this.lastClackAt < 55) return;
    this.lastClackAt = nowMs;

    const now = audio.currentTime;
    const osc = audio.createOscillator();
    const gain = audio.createGain();
    osc.type = 'triangle';
    const vol = Math.min(0.08, 0.018 + strength * 0.00014);
    osc.frequency.setValueAtTime(220 + Math.random() * 45, now);
    osc.frequency.exponentialRampToValueAtTime(110, now + 0.032);
    gain.gain.setValueAtTime(vol, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.036);
    osc.connect(gain);
    gain.connect(audio.destination);
    osc.start(now);
    osc.stop(now + 0.04);
  }

  playMerge(tier, combo = 1) {
    const audio = this.ensureContext();
    if (!audio) return;
    const now = audio.currentTime;
    const idx = Math.min(tier, PENTATONIC_HZ.length - 1);
    const freq = PENTATONIC_HZ[idx] * (1 + Math.min(combo - 1, 5) * 0.025);

    // Warm marimba fundamental
    const osc1 = audio.createOscillator();
    const gain1 = audio.createGain();
    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(freq * 0.96, now);
    osc1.frequency.exponentialRampToValueAtTime(freq, now + 0.024);
    gain1.gain.setValueAtTime(0.0001, now);
    gain1.gain.linearRampToValueAtTime(0.18, now + 0.01);
    gain1.gain.exponentialRampToValueAtTime(0.0001, now + 0.32);
    osc1.connect(gain1);
    gain1.connect(audio.destination);
    osc1.start(now);
    osc1.stop(now + 0.34);

    // Woody harmonic overtone (4th partial softened -> marimba-like)
    const osc2 = audio.createOscillator();
    const gain2 = audio.createGain();
    osc2.type = 'triangle';
    osc2.frequency.setValueAtTime(freq * 2, now);
    gain2.gain.setValueAtTime(0.0001, now);
    gain2.gain.linearRampToValueAtTime(0.065, now + 0.008);
    gain2.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);
    osc2.connect(gain2);
    gain2.connect(audio.destination);
    osc2.start(now);
    osc2.stop(now + 0.16);

    if (combo >= 2) {
      const osc3 = audio.createOscillator();
      const gain3 = audio.createGain();
      osc3.type = 'sine';
      osc3.frequency.setValueAtTime(freq * 1.5, now + 0.045);
      gain3.gain.setValueAtTime(0.0001, now + 0.045);
      gain3.gain.linearRampToValueAtTime(0.08, now + 0.055);
      gain3.gain.exponentialRampToValueAtTime(0.0001, now + 0.28);
      osc3.connect(gain3);
      gain3.connect(audio.destination);
      osc3.start(now + 0.045);
      osc3.stop(now + 0.3);
    }
  }

  playSingularity() {
    const audio = this.ensureContext();
    if (!audio) return;
    const now = audio.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.51, 1567.98];
    notes.forEach((hz, i) => {
      const t = now + i * 0.065;
      const osc = audio.createOscillator();
      const gain = audio.createGain();
      osc.type = i % 2 === 0 ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(hz, t);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(0.14, t + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.45);
      osc.connect(gain);
      gain.connect(audio.destination);
      osc.start(t);
      osc.stop(t + 0.48);
    });
  }

  playDangerTick(progress) {
    const audio = this.ensureContext();
    if (!audio) return;
    const nowMs = performance.now();
    const interval = progress > 0.65 ? 360 : 620;
    if (nowMs - this.lastDangerTick < interval) return;
    this.lastDangerTick = nowMs;

    const now = audio.currentTime;
    const osc = audio.createOscillator();
    const gain = audio.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(640 + progress * 240, now);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.045, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.08);
    osc.connect(gain);
    gain.connect(audio.destination);
    osc.start(now);
    osc.stop(now + 0.09);
  }

  playGameOver() {
    const audio = this.ensureContext();
    if (!audio) return;
    const now = audio.currentTime;
    const notes = [392.0, 349.23, 293.66];
    notes.forEach((hz, i) => {
      const t = now + i * 0.13;
      const osc = audio.createOscillator();
      const gain = audio.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(hz, t);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(0.11, t + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.28);
      osc.connect(gain);
      gain.connect(audio.destination);
      osc.start(t);
      osc.stop(t + 0.3);
    });
  }
}

const sound = new SoundEngine();

// --- Game State ---
let nextBallId = 1;
const state = {
  score: 0,
  bestScore: 0,
  isNewBest: false,
  gameOver: false,
  balls: [],
  particles: [],
  rings: [],
  floats: [],
  currentTier: 0,
  nextTier: 1,
  aimX: WORLD_W / 2,
  dropCount: 0,
  mergeCount: 0,
  combo: 0,
  comboTimer: 0,
  cooldownMs: 0,
  dangerTimer: 0,
  dangerBallIds: new Set(),
  highestTier: 0,
  unlockedTiers: new Set([0]),
  theme: 'light',
  muted: false,
  elapsed: 0,
  shakeTime: 0,
  shakeMag: 0,
  isTouchAiming: false,
  keysHeld: { left: false, right: false },
};

// --- Persistence Helpers ---
function safeReadStorage(key, fallback) {
  try {
    const val = window.localStorage.getItem(key);
    return val !== null ? val : fallback;
  } catch {
    return fallback;
  }
}

function safeWriteStorage(key, value) {
  try {
    window.localStorage.setItem(key, String(value));
  } catch {
    // ignore storage errors in restricted environments
  }
}

function pickRandomSpawnTier(dropIndex) {
  // Keep opening two drops brisk & small
  if (dropIndex === 0) return 0;
  if (dropIndex === 1) return Math.random() < 0.6 ? 1 : 0;
  const weights = [0.28, 0.26, 0.22, 0.14, 0.10];
  let r = Math.random();
  for (let i = 0; i <= MAX_SPAWN_TIER; i += 1) {
    r -= weights[i];
    if (r <= 0) return i;
  }
  return 0;
}

function clampAimX(x, tier) {
  const r = TIERS[tier].radius;
  const pad = 4;
  return Math.max(r + pad, Math.min(WORLD_W - r - pad, x));
}

function createBall(x, y, tier, opts = {}) {
  const spec = TIERS[tier];
  const r = spec.radius;
  const mass = r * r * 0.01;
  const inertia = 0.5 * mass * r * r;
  return {
    id: nextBallId++,
    tier,
    r,
    x,
    y,
    vx: opts.vx || 0,
    vy: opts.vy || 0,
    angle: opts.angle || 0,
    omega: opts.omega || 0,
    mass,
    invMass: 1 / mass,
    invI: 1 / inertia,
    scale: opts.scale ?? 0.85,
    scaleVel: opts.scaleVel ?? 0,
    age: opts.age ?? 0,
    hasCollided: opts.hasCollided ?? false,
    removed: false,
    blinkTimer: 1.8 + Math.random() * 3.6,
    blinking: 0,
    joyTimer: opts.joyTimer ?? 0,
  };
}

// --- Visual Effects Spawners ---
function spawnMergeBurst(x, y, tier, isSingularity = false) {
  const spec = TIERS[tier];
  const count = isSingularity ? 46 : 16 + Math.min(tier * 2, 16);
  const colors = isSingularity
    ? ['#6D28D9', '#A855F7', '#F59E0B', '#FDE047', '#FFFFFF', '#38BDF8']
    : [spec.light, spec.fill, spec.accent || '#FFFDF7', '#FFFDF7'];

  for (let i = 0; i < count; i += 1) {
    const a = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.35;
    const speed = isSingularity
      ? 120 + Math.random() * 280
      : 65 + Math.random() * (110 + tier * 12);
    state.particles.push({
      x,
      y,
      vx: Math.cos(a) * speed,
      vy: Math.sin(a) * speed - (isSingularity ? 60 : 25),
      size: isSingularity ? 3 + Math.random() * 5 : 2.5 + Math.random() * 3.8,
      color: colors[i % colors.length],
      life: isSingularity ? 0.85 + Math.random() * 0.45 : 0.42 + Math.random() * 0.25,
      maxLife: isSingularity ? 1.2 : 0.65,
      gravity: isSingularity ? 340 : 420,
      star: isSingularity && i % 3 === 0,
    });
  }

  state.rings.push({
    x,
    y,
    radius: spec.radius * 0.45,
    maxRadius: isSingularity ? 175 : spec.radius * 1.95,
    color: isSingularity ? '#F59E0B' : (spec.accent || spec.light),
    life: isSingularity ? 0.65 : 0.34,
    maxLife: isSingularity ? 0.65 : 0.34,
    lineWidth: isSingularity ? 5 : 3.2,
  });

  if (isSingularity) {
    state.rings.push({
      x,
      y,
      radius: 26,
      maxRadius: 225,
      color: '#A855F7',
      life: 0.82,
      maxLife: 0.82,
      lineWidth: 3.5,
    });
  }
}

function spawnFloatingScore(x, y, text, color, big = false) {
  state.floats.push({
    x: Math.max(46, Math.min(WORLD_W - 46, x)),
    y,
    vy: big ? -68 : -54,
    text,
    color,
    big,
    life: big ? 1.25 : 0.82,
    maxLife: big ? 1.25 : 0.82,
  });
}

// --- Score & UI Updates ---
function unlockTier(tier) {
  let changed = false;
  if (!state.unlockedTiers.has(tier)) {
    state.unlockedTiers.add(tier);
    changed = true;
  }
  if (tier > state.highestTier) {
    state.highestTier = tier;
    changed = true;
  }
  if (changed) {
    renderLadder();
  }
}

function addScore(points) {
  state.score += points;
  if (state.score > state.bestScore) {
    state.bestScore = state.score;
    state.isNewBest = true;
    safeWriteStorage(STORAGE_BEST_KEY, state.bestScore);
  }
  syncHud();
}

function syncHud() {
  scoreValueEl.textContent = state.score.toLocaleString('en-US');
  bestScoreValueEl.textContent = state.bestScore.toLocaleString('en-US');
  nextTierNameEl.textContent = TIERS[state.nextTier].name;

  if (state.combo >= 2 && state.comboTimer > 0) {
    comboBadgeEl.textContent = `×${state.combo} 连击`;
    comboBadgeEl.hidden = false;
  } else {
    comboBadgeEl.hidden = true;
  }

  renderNextPreview();
}

function orbCssBackground(spec) {
  if (spec.style === 'agent') {
    return 'linear-gradient(135deg, #6D28D9 0%, #C026D3 52%, #F59E0B 100%)';
  }
  if (spec.style === 'py') {
    return 'linear-gradient(135deg, #3776AB 55%, #FFD43B 100%)';
  }
  if (spec.style === 'react') {
    return 'radial-gradient(circle at 35% 35%, #374151, #20232A 68%, #61DAFB 100%)';
  }
  if (spec.style === 'mcp') {
    return 'radial-gradient(circle at 35% 35%, #1F2937, #111827 68%, #F59E0B 100%)';
  }
  return `radial-gradient(circle at 32% 30%, ${spec.light}, ${spec.fill} 66%, ${spec.dark} 100%)`;
}

function renderLadder() {
  ladderGridEl.innerHTML = '';
  const frag = document.createDocumentFragment();

  TIERS.forEach((spec, idx) => {
    const li = document.createElement('li');
    const unlocked = state.unlockedTiers.has(idx);
    const isPeak = idx === state.highestTier;
    const isFinale = idx === TIERS.length - 1;

    li.className = 'ladder-item';
    if (unlocked) li.classList.add('is-unlocked');
    if (isPeak) li.classList.add('is-peak');
    if (isFinale) li.classList.add('is-finale');

    const left = document.createElement('div');
    left.className = 'ladder-left';

    const rank = document.createElement('span');
    rank.className = 'ladder-rank mono';
    rank.textContent = String(idx + 1).padStart(2, '0');

    const orb = document.createElement('span');
    orb.className = 'ladder-orb';
    const orbSize = Math.round(10 + idx * 0.72);
    orb.style.width = `${orbSize}px`;
    orb.style.height = `${orbSize}px`;
    orb.style.background = orbCssBackground(spec);
    if (spec.style === 'react') {
      orb.style.boxShadow = '0 0 0 1.5px #61DAFB, 0 1px 2px rgba(0,0,0,0.25)';
    } else if (spec.style === 'mcp') {
      orb.style.boxShadow = '0 0 0 1.5px #F59E0B, 0 1px 3px rgba(245,158,11,0.45)';
    }

    const name = document.createElement('span');
    name.className = 'ladder-name mono';
    name.textContent = spec.name;

    left.append(rank, orb, name);
    li.append(left);

    if (isFinale) {
      const tag = document.createElement('span');
      tag.className = 'ladder-tag';
      tag.textContent = unlocked ? '★ 终极达成' : '终极形态';
      li.append(tag);
    }

    frag.append(li);
  });

  ladderGridEl.append(frag);
  unlockedCountEl.textContent = `${state.unlockedTiers.size} / ${TIERS.length}`;
}

// --- Ball Renderer (Shared between Main Canvas & Next Preview) ---
function drawTechBall(c, x, y, r, tier, angle, scale, opts = {}) {
  const spec = TIERS[tier];
  const s = scale ?? 1;
  if (s <= 0.01) return;

  c.save();
  c.translate(x, y);
  c.scale(s, s);

  // Subtle ambient contact shadow
  if (!opts.noShadow) {
    c.save();
    c.beginPath();
    c.arc(2, 4, r * 0.99, 0, Math.PI * 2);
    c.fillStyle = state.theme === 'dark' ? 'rgba(0, 0, 0, 0.34)' : 'rgba(56, 38, 18, 0.14)';
    c.fill();
    c.restore();
  }

  // Outer aura for special high tiers (MCP & AI Agent)
  if (spec.style === 'mcp') {
    c.save();
    c.beginPath();
    c.arc(0, 0, r + 2.5, 0, Math.PI * 2);
    c.strokeStyle = 'rgba(245, 158, 11, 0.55)';
    c.lineWidth = 3;
    c.stroke();
    c.restore();
  } else if (spec.style === 'agent') {
    const pulse = 0.55 + 0.35 * Math.sin(state.elapsed * 4.2);
    c.save();
    c.beginPath();
    c.arc(0, 0, r + 3.2, 0, Math.PI * 2);
    const ringGrad = c.createLinearGradient(-r, -r, r, r);
    ringGrad.addColorStop(0, `rgba(167, 139, 250, ${pulse})`);
    ringGrad.addColorStop(0.5, `rgba(251, 191, 36, ${pulse + 0.1})`);
    ringGrad.addColorStop(1, `rgba(192, 38, 211, ${pulse})`);
    c.strokeStyle = ringGrad;
    c.lineWidth = 3.5;
    c.stroke();
    c.restore();
  }

  // Sphere base fill (world-space top-left studio lighting)
  c.beginPath();
  c.arc(0, 0, r, 0, Math.PI * 2);
  if (spec.style === 'agent') {
    const g = c.createLinearGradient(-r * 0.85, -r * 0.85, r * 0.85, r * 0.85);
    g.addColorStop(0, '#7C3AED');
    g.addColorStop(0.45, '#9333EA');
    g.addColorStop(0.76, '#D97706');
    g.addColorStop(1, '#F59E0B');
    c.fillStyle = g;
  } else {
    const g = c.createRadialGradient(-r * 0.3, -r * 0.32, r * 0.1, 0, 0, r * 1.04);
    g.addColorStop(0, spec.light);
    g.addColorStop(0.56, spec.fill);
    g.addColorStop(1, spec.dark);
    c.fillStyle = g;
  }
  c.fill();

  // Clip interior for rotated brand motifs & badge & cute face
  c.save();
  c.beginPath();
  c.arc(0, 0, r - 0.5, 0, Math.PI * 2);
  c.clip();

  c.rotate(angle);

  // Tier-specific tactile surface accents
  if (spec.style === 'py') {
    // Iconic warm yellow Python accent band along bottom-right without flattening 3D blue gradient
    c.save();
    c.beginPath();
    c.arc(r * 0.62, r * 0.64, r * 0.82, 0, Math.PI * 2);
    const pyGrad = c.createLinearGradient(0, 0, r, r);
    pyGrad.addColorStop(0, '#FFE46B');
    pyGrad.addColorStop(1, '#EAB308');
    c.fillStyle = pyGrad;
    c.fill();
    c.restore();
  } else if (spec.style === 'react') {
    // Faint React triple orbital rings
    c.save();
    c.strokeStyle = 'rgba(97, 218, 251, 0.22)';
    c.lineWidth = 2.2;
    for (let k = 0; k < 3; k += 1) {
      c.save();
      c.rotate((k * Math.PI) / 3);
      c.beginPath();
      c.ellipse(0, 0, r * 0.78, r * 0.3, 0, 0, Math.PI * 2);
      c.stroke();
      c.restore();
    }
    c.restore();
  } else if (spec.style === 'docker') {
    // Subtle container block silhouettes at top
    c.fillStyle = 'rgba(255, 255, 255, 0.18)';
    const bw = r * 0.2;
    const bh = r * 0.14;
    const topY = -r * 0.58;
    c.fillRect(-bw * 1.6, topY, bw, bh);
    c.fillRect(-bw * 0.45, topY, bw, bh);
    c.fillRect(bw * 0.7, topY, bw, bh);
    c.fillRect(-bw * 0.45, topY - bh - 2.5, bw, bh);
  } else if (spec.style === 'k8s') {
    // Subtle 7-spoke helm wheel ring
    c.save();
    c.strokeStyle = 'rgba(255, 255, 255, 0.18)';
    c.lineWidth = 2.5;
    c.beginPath();
    c.arc(0, 0, r * 0.74, 0, Math.PI * 2);
    c.stroke();
    for (let k = 0; k < 7; k += 1) {
      const a = (k * Math.PI * 2) / 7 - Math.PI / 2;
      c.beginPath();
      c.moveTo(Math.cos(a) * r * 0.58, Math.sin(a) * r * 0.58);
      c.lineTo(Math.cos(a) * r * 0.9, Math.sin(a) * r * 0.9);
      c.stroke();
    }
    c.restore();
  } else if (spec.style === 'mcp') {
    // Protocol hub constellation nodes + amber inner ring
    c.save();
    c.strokeStyle = 'rgba(245, 158, 11, 0.28)';
    c.lineWidth = 1.8;
    c.beginPath();
    c.arc(0, 0, r * 0.78, 0, Math.PI * 2);
    c.stroke();
    for (let k = 0; k < 6; k += 1) {
      const a = (k * Math.PI * 2) / 6;
      const nx = Math.cos(a) * r * 0.78;
      const ny = Math.sin(a) * r * 0.78;
      c.beginPath();
      c.arc(nx, ny, 3.2, 0, Math.PI * 2);
      c.fillStyle = '#F59E0B';
      c.fill();
    }
    c.restore();
  } else if (spec.style === 'agent') {
    // Sparkle starfield & little golden crown at top
    c.save();
    const sparkleAngles = [0.4, 1.35, 2.5, 3.7, 4.95, 5.7];
    sparkleAngles.forEach((a, idx) => {
      const dist = r * (idx % 2 === 0 ? 0.76 : 0.68);
      const sx = Math.cos(a) * dist;
      const sy = Math.sin(a) * dist;
      const sz = idx % 2 === 0 ? 5.5 : 3.8;
      c.fillStyle = 'rgba(255, 251, 220, 0.72)';
      c.beginPath();
      c.moveTo(sx, sy - sz);
      c.lineTo(sx + sz * 0.32, sy - sz * 0.32);
      c.lineTo(sx + sz, sy);
      c.lineTo(sx + sz * 0.32, sy + sz * 0.32);
      c.lineTo(sx, sy + sz);
      c.lineTo(sx - sz * 0.32, sy + sz * 0.32);
      c.lineTo(sx - sz, sy);
      c.lineTo(sx - sz * 0.32, sy - sz * 0.32);
      c.closePath();
      c.fill();
    });

    // Cute mini crown above label
    const cy = -r * 0.45;
    c.fillStyle = '#FDE047';
    c.beginPath();
    c.moveTo(-14, cy + 7);
    c.lineTo(-16, cy - 6);
    c.lineTo(-7, cy + 1);
    c.lineTo(0, cy - 10);
    c.lineTo(7, cy + 1);
    c.lineTo(16, cy - 6);
    c.lineTo(14, cy + 7);
    c.closePath();
    c.fill();
    c.restore();
  } else if (spec.style === 'go') {
    // Playful subtle speed arcs
    c.strokeStyle = 'rgba(255, 255, 255, 0.22)';
    c.lineWidth = 2.2;
    c.lineCap = 'round';
    c.beginPath();
    c.arc(0, 0, r * 0.8, -0.55, 0.25);
    c.stroke();
  }

  // Crisp Tech Stack label (shifted slightly upward to leave space for cute smile)
  const labelY = r >= 28 ? -r * 0.1 : -r * 0.04;
  c.font = `700 ${spec.fontSize}px "JetBrains Mono", "Noto Sans SC", monospace`;
  c.textAlign = 'center';
  c.textBaseline = 'middle';

  // Subtle shadow behind light text for razor legibility
  if (spec.textColor !== '#2B240C') {
    c.fillStyle = 'rgba(0, 0, 0, 0.24)';
    c.fillText(spec.name, 0, labelY + 1.2);
  }
  c.fillStyle = spec.textColor;
  c.fillText(spec.name, 0, labelY);

  // Cute tactile Suika face below the badge
  const faceY = r >= 28 ? r * 0.34 : r * 0.44;
  const eyeOffset = r * 0.24;
  const eyeR = Math.max(1.5, Math.min(4.2, r * 0.056));
  const isBlinking = opts.blinking > 0;
  const isJoy = opts.joyTimer > 0;

  // Rosy cheeks for medium & large balls
  if (r >= 29) {
    c.fillStyle =
      spec.style === 'html'
        ? 'rgba(255, 224, 210, 0.32)'
        : 'rgba(255, 130, 150, 0.32)';
    c.beginPath();
    c.ellipse(-eyeOffset * 1.38, faceY + eyeR * 0.7, eyeR * 1.4, eyeR * 0.85, 0, 0, Math.PI * 2);
    c.ellipse(eyeOffset * 1.38, faceY + eyeR * 0.7, eyeR * 1.4, eyeR * 0.85, 0, 0, Math.PI * 2);
    c.fill();
  }

  c.strokeStyle = spec.faceColor;
  c.fillStyle = spec.faceColor;
  c.lineWidth = Math.max(1.3, r * 0.032);
  c.lineCap = 'round';

  if (isBlinking || isJoy) {
    // Happy curved ^ ^ eyes
    [-1, 1].forEach((dir) => {
      c.beginPath();
      c.arc(dir * eyeOffset, faceY + eyeR * 0.35, eyeR * 1.05, Math.PI * 1.15, Math.PI * 1.85);
      c.stroke();
    });
  } else {
    // Glossy dot eyes with white catchlight
    [-1, 1].forEach((dir) => {
      const ex = dir * eyeOffset;
      c.beginPath();
      c.arc(ex, faceY, eyeR, 0, Math.PI * 2);
      c.fill();
      if (r >= 29) {
        c.fillStyle = 'rgba(255, 255, 255, 0.86)';
        c.beginPath();
        c.arc(ex - eyeR * 0.32, faceY - eyeR * 0.32, eyeR * 0.36, 0, Math.PI * 2);
        c.fill();
        c.fillStyle = spec.faceColor;
      }
    });
  }

  // Gentle smile
  if (r >= 22) {
    c.beginPath();
    c.arc(0, faceY + eyeR * 0.1, eyeR * (isJoy ? 1.55 : 1.25), 0.18 * Math.PI, 0.82 * Math.PI);
    c.stroke();
  }

  c.restore(); // end clip & rotation

  // World-space 3D glossy specular highlight (fixed studio light direction)
  c.save();
  c.translate(-r * 0.32, -r * 0.36);
  c.rotate(-0.55);
  c.beginPath();
  c.ellipse(0, 0, r * 0.34, r * 0.17, 0, 0, Math.PI * 2);
  const shine = c.createLinearGradient(0, -r * 0.2, 0, r * 0.2);
  shine.addColorStop(0, 'rgba(255, 255, 255, 0.56)');
  shine.addColorStop(1, 'rgba(255, 255, 255, 0.04)');
  c.fillStyle = shine;
  c.fill();
  c.restore();

  // Warm bottom-right studio bounce reflection
  c.save();
  c.beginPath();
  c.arc(0, 0, r - 2.2, 0.15 * Math.PI, 0.48 * Math.PI);
  c.strokeStyle = 'rgba(255, 245, 224, 0.22)';
  c.lineWidth = Math.max(1.5, r * 0.06);
  c.lineCap = 'round';
  c.stroke();
  c.restore();

  // Crisp tactile outer rim stroke
  c.beginPath();
  c.arc(0, 0, r - 0.75, 0, Math.PI * 2);
  if (spec.style === 'react') {
    c.strokeStyle = '#61DAFB';
    c.lineWidth = 2.6;
  } else if (spec.style === 'mcp') {
    c.strokeStyle = '#F59E0B';
    c.lineWidth = 2.6;
  } else if (spec.style === 'agent') {
    c.strokeStyle = '#FDE68A';
    c.lineWidth = 2.6;
  } else {
    c.strokeStyle = 'rgba(255, 255, 255, 0.28)';
    c.lineWidth = 1.5;
  }
  c.stroke();

  c.restore();
}

function renderNextPreview() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const size = 60;
  if (nextCanvas.width !== size * dpr || nextCanvas.height !== size * dpr) {
    nextCanvas.width = size * dpr;
    nextCanvas.height = size * dpr;
  }
  nextCtx.save();
  nextCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
  nextCtx.clearRect(0, 0, size, size);

  const spec = TIERS[state.nextTier];
  // Scale smoothly so all spawnable tiers (r=18..42) fit comfortably inside 60×60
  const maxVisualR = 23;
  const drawScale = Math.min(1, maxVisualR / spec.radius);
  drawTechBall(nextCtx, size / 2, size / 2, spec.radius, state.nextTier, 0, drawScale, {
    noShadow: true,
    blinking: 0,
    joyTimer: 0,
  });
  nextCtx.restore();
}

// --- Physics Engine (Pure 2D Rigid Circle Solver) ---
function solveWallCollisions(b) {
  // Floor
  if (b.y + b.r > WORLD_H) {
    b.y = WORLD_H - b.r;
    if (b.vy > 0) {
      if (b.vy > 110) sound.playClack(b.vy);
      b.vy = b.vy > 48 ? -b.vy * 0.2 : 0;
    }
    b.hasCollided = true;
    // Rolling floor friction
    const vt = b.vx - b.omega * b.r;
    const denom = b.invMass + b.r * b.r * b.invI;
    const jt = (-vt / denom) * 0.28;
    b.vx += jt * b.invMass;
    b.omega -= jt * b.r * b.invI;
    if (Math.abs(b.vx) < 2.2) b.vx *= 0.85;
  }

  // Left wall
  if (b.x - b.r < 0) {
    b.x = b.r;
    if (b.vx < 0) {
      if (-b.vx > 110) sound.playClack(-b.vx);
      b.vx = -b.vx > 42 ? -b.vx * 0.22 : 0;
    }
    // Tangential friction along left wall (contact at (-r, 0), +y down -> v_c_y = vy - r*omega)
    const vt = b.vy - b.omega * b.r;
    const denom = b.invMass + b.r * b.r * b.invI;
    const jt = (-vt / denom) * 0.18;
    b.vy += jt * b.invMass;
    b.omega -= jt * b.r * b.invI;
  }

  // Right wall
  if (b.x + b.r > WORLD_W) {
    b.x = WORLD_W - b.r;
    if (b.vx > 0) {
      if (b.vx > 110) sound.playClack(b.vx);
      b.vx = b.vx > 42 ? -b.vx * 0.22 : 0;
    }
    // Contact at (+r, 0), +y down -> v_c_y = vy + r*omega
    const vt = b.vy + b.omega * b.r;
    const denom = b.invMass + b.r * b.r * b.invI;
    const jt = (-vt / denom) * 0.18;
    b.vy += jt * b.invMass;
    b.omega += jt * b.r * b.invI;
  }
}

function stepPhysics(dt) {
  const subDt = dt / SUBSTEPS;
  const pendingMerges = [];

  for (let s = 0; s < SUBSTEPS; s += 1) {
    // 1. Integrate forces & velocities
    for (let i = 0; i < state.balls.length; i += 1) {
      const b = state.balls[i];
      if (b.removed) continue;

      b.vy += GRAVITY * subDt;
      b.x += b.vx * subDt;
      b.y += b.vy * subDt;
      b.angle += b.omega * subDt;

      // Gentle damping
      b.vx *= 0.998;
      b.vy *= 0.999;
      b.omega *= 0.986;

      // Micro-sleep damping so tall stacks settle rock-steady
      const speedSq = b.vx * b.vx + b.vy * b.vy;
      if (b.hasCollided && speedSq < 64 && Math.abs(b.omega) < 0.35) {
        b.vx *= 0.92;
        b.vy *= 0.92;
        b.omega *= 0.9;
      }

      solveWallCollisions(b);
    }

    // 2. Iterative circle-circle collision + positional relaxation
    for (let iter = 0; iter < RELAX_ITERATIONS; iter += 1) {
      const n = state.balls.length;
      for (let i = 0; i < n; i += 1) {
        const a = state.balls[i];
        if (a.removed) continue;

        for (let j = i + 1; j < n; j += 1) {
          const b = state.balls[j];
          if (b.removed) continue;

          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const minDist = a.r + b.r;
          const distSq = dx * dx + dy * dy;

          // Slightly forgiving 1.5px merge radius so visually touching identical balls always merge cleanly
          if (a.tier === b.tier) {
            const mergeDist = minDist + 1.5;
            if (distSq < mergeDist * mergeDist) {
              a.removed = true;
              b.removed = true;
              pendingMerges.push([a, b]);
              break;
            }
          }

          if (distSq >= minDist * minDist) continue;

          let dist = Math.sqrt(distSq);
          let nx = 0;
          let ny = -1;
          if (dist > 0.0001) {
            nx = dx / dist;
            ny = dy / dist;
          } else {
            dist = 0.0001;
            nx = (i % 2 === 0 ? 1 : -1) * 0.707;
            ny = -0.707;
          }

          a.hasCollided = true;
          b.hasCollided = true;

          const totalInvMass = a.invMass + b.invMass;
          const overlap = minDist - dist;

          // Positional relaxation with tiny slop to stop vibration
          if (overlap > 0.08) {
            const corr = (overlap - 0.04) * 0.84;
            a.x -= nx * corr * (a.invMass / totalInvMass);
            a.y -= ny * corr * (a.invMass / totalInvMass);
            b.x += nx * corr * (b.invMass / totalInvMass);
            b.y += ny * corr * (b.invMass / totalInvMass);
          }

          // Velocity impulse only on first two iterations to keep bounce clean
          if (iter < 2) {
            const rvx = b.vx - a.vx;
            const rvy = b.vy - a.vy;
            const vn = rvx * nx + rvy * ny;

            if (vn < 0) {
              if (iter === 0 && -vn > 125) {
                sound.playClack(-vn);
              }
              const restitution = -vn > 58 ? 0.16 : 0.0;
              const jn = (-(1 + restitution) * vn) / totalInvMass;

              a.vx -= jn * nx * a.invMass;
              a.vy -= jn * ny * a.invMass;
              b.vx += jn * nx * b.invMass;
              b.vy += jn * ny * b.invMass;

              // Tangential contact friction -> realistic torque & rolling
              const tx = -ny;
              const ty = nx;
              const vt = rvx * tx + rvy * ty - (a.omega * a.r + b.omega * b.r);
              const denomT =
                totalInvMass + a.r * a.r * a.invI + b.r * b.r * b.invI;
              let jt = -vt / denomT;
              const maxFriction = jn * 0.34;
              if (jt > maxFriction) jt = maxFriction;
              if (jt < -maxFriction) jt = -maxFriction;

              a.vx -= jt * tx * a.invMass;
              a.vy -= jt * ty * a.invMass;
              b.vx += jt * tx * b.invMass;
              b.vy += jt * ty * b.invMass;

              a.omega -= jt * a.r * a.invI;
              b.omega -= jt * b.r * b.invI;
            }
          }
        }
      }

      // Re-clamp walls inside relaxation loop so balls never get squeezed out
      for (let i = 0; i < state.balls.length; i += 1) {
        const b = state.balls[i];
        if (b.removed) continue;
        if (b.y + b.r > WORLD_H) b.y = WORLD_H - b.r;
        if (b.x - b.r < 0) b.x = b.r;
        if (b.x + b.r > WORLD_W) b.x = WORLD_W - b.r;
      }
    }
  }

  // 3. Process merges outside collision loop
  if (pendingMerges.length > 0) {
    state.balls = state.balls.filter((b) => !b.removed);

    for (const [a, b] of pendingMerges) {
      const mx = (a.x + b.x) * 0.5;
      const my = (a.y + b.y) * 0.5;

      state.mergeCount += 1;
      if (state.comboTimer > 0) {
        state.combo += 1;
      } else {
        state.combo = 1;
      }
      state.comboTimer = 1.35;

      if (a.tier < TIERS.length - 1) {
        const nextTier = a.tier + 1;
        const nextSpec = TIERS[nextTier];
        const clampedX = Math.max(nextSpec.radius + 2, Math.min(WORLD_W - nextSpec.radius - 2, mx));
        const clampedY = Math.max(nextSpec.radius * 0.45, Math.min(WORLD_H - nextSpec.radius, my));

        const merged = createBall(clampedX, clampedY, nextTier, {
          vx: (a.vx + b.vx) * 0.32,
          vy: Math.min((a.vy + b.vy) * 0.32, -55),
          omega: (a.omega + b.omega) * 0.4,
          scale: 0.46,
          scaleVel: 6.4,
          age: 0.45,
          hasCollided: true,
          joyTimer: 0.85,
        });
        state.balls.push(merged);
        unlockTier(nextTier);

        const comboMult = state.combo >= 2 ? 1 + Math.min(state.combo - 1, 5) * 0.15 : 1;
        const gained = Math.round(nextSpec.score * comboMult);
        addScore(gained);

        spawnMergeBurst(clampedX, clampedY, nextTier, false);
        const label = state.combo >= 2 ? `+${gained} ×${state.combo}` : `+${gained}`;
        spawnFloatingScore(
          clampedX,
          clampedY - nextSpec.radius * 0.5,
          label,
          nextSpec.style === 'js' ? '#B4880A' : (nextSpec.accent || nextSpec.fill),
          nextTier >= 7
        );
        sound.playMerge(nextTier, state.combo);

        if (nextTier >= 7) {
          state.shakeTime = 0.16;
          state.shakeMag = Math.min(6, 2 + (nextTier - 6) * 1.1);
        }
      } else {
        // Double AI Agent Singularity!
        addScore(MAX_MERGE_BONUS);
        spawnMergeBurst(mx, my, TIERS.length - 1, true);
        spawnFloatingScore(mx, my - 24, `+${MAX_MERGE_BONUS} AI 奇点!`, '#F59E0B', true);
        sound.playSingularity();
        state.shakeTime = 0.32;
        state.shakeMag = 7.5;
      }
    }
  }

  // 4. Update ball springs, ages, blinking & danger line check
  state.dangerBallIds.clear();
  let anyInDanger = false;

  for (let i = 0; i < state.balls.length; i += 1) {
    const b = state.balls[i];
    b.age += dt;
    if (b.joyTimer > 0) b.joyTimer = Math.max(0, b.joyTimer - dt);

    // Blink animation
    if (b.blinking > 0) {
      b.blinking = Math.max(0, b.blinking - dt);
    } else {
      b.blinkTimer -= dt;
      if (b.blinkTimer <= 0) {
        b.blinking = 0.13;
        b.blinkTimer = 2.4 + Math.random() * 4.2;
      }
    }

    // Spring pop animation toward scale = 1
    const springForce = (1 - b.scale) * 240;
    b.scaleVel = (b.scaleVel + springForce * dt) * Math.pow(0.06, dt);
    b.scale += b.scaleVel * dt;
    if (Math.abs(1 - b.scale) < 0.002 && Math.abs(b.scaleVel) < 0.01) {
      b.scale = 1;
      b.scaleVel = 0;
    }

    // Danger check: settled/collided ball protruding above DANGER_Y
    const settledEnough = (b.hasCollided && b.age > 0.35) || b.age > 0.95;
    if (settledEnough && b.y - b.r < DANGER_Y) {
      anyInDanger = true;
      state.dangerBallIds.add(b.id);
    }
  }

  if (anyInDanger) {
    state.dangerTimer += dt;
    if (state.dangerTimer > 0.45) {
      sound.playDangerTick(state.dangerTimer / DANGER_LIMIT);
    }
    if (state.dangerTimer >= DANGER_LIMIT) {
      triggerGameOver();
    }
  } else if (state.dangerTimer > 0) {
    state.dangerTimer = Math.max(0, state.dangerTimer - dt * 2.6);
  }
}

function updateEffects(dt) {
  // Combo timer
  if (state.comboTimer > 0) {
    state.comboTimer = Math.max(0, state.comboTimer - dt);
    if (state.comboTimer === 0 && state.combo > 0) {
      state.combo = 0;
      comboBadgeEl.hidden = true;
    }
  }

  // Drop cooldown
  if (state.cooldownMs > 0) {
    state.cooldownMs = Math.max(0, state.cooldownMs - dt * 1000);
  }

  // Screen shake
  if (state.shakeTime > 0) {
    state.shakeTime = Math.max(0, state.shakeTime - dt);
  }

  // Keyboard smooth aim
  if (!state.gameOver) {
    const moveSpeed = 300;
    if (state.keysHeld.left) {
      state.aimX = clampAimX(state.aimX - moveSpeed * dt, state.currentTier);
    }
    if (state.keysHeld.right) {
      state.aimX = clampAimX(state.aimX + moveSpeed * dt, state.currentTier);
    }
  }

  // Particles
  for (let i = state.particles.length - 1; i >= 0; i -= 1) {
    const p = state.particles[i];
    p.life -= dt;
    if (p.life <= 0) {
      state.particles.splice(i, 1);
      continue;
    }
    p.vy += p.gravity * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vx *= 0.985;
  }

  // Shockwave rings
  for (let i = state.rings.length - 1; i >= 0; i -= 1) {
    const r = state.rings[i];
    r.life -= dt;
    if (r.life <= 0) {
      state.rings.splice(i, 1);
      continue;
    }
    const t = 1 - r.life / r.maxLife;
    r.radius += (r.maxRadius - r.radius) * Math.min(1, dt * 12 + t * 0.08);
  }

  // Floating score popups
  for (let i = state.floats.length - 1; i >= 0; i -= 1) {
    const f = state.floats[i];
    f.life -= dt;
    if (f.life <= 0) {
      state.floats.splice(i, 1);
      continue;
    }
    f.y += f.vy * dt;
    f.vy *= 0.94;
  }
}

// --- Main Canvas Renderer ---
function setupRetinaCanvas() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const targetW = Math.round(WORLD_W * dpr);
  const targetH = Math.round(WORLD_H * dpr);
  if (canvas.width !== targetW || canvas.height !== targetH) {
    canvas.width = targetW;
    canvas.height = targetH;
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

function renderScene() {
  setupRetinaCanvas();
  const isDark = state.theme === 'dark';

  ctx.save();

  // Subtle camera micro-shake on huge merges
  if (state.shakeTime > 0) {
    const mag = state.shakeMag * (state.shakeTime / 0.25);
    ctx.translate((Math.random() - 0.5) * mag, (Math.random() - 0.5) * mag);
  }

  // 1. Glass specimen jar interior backdrop
  const bgGrad = ctx.createLinearGradient(0, 0, 0, WORLD_H);
  if (isDark) {
    bgGrad.addColorStop(0, '#221D18');
    bgGrad.addColorStop(0.18, '#1D1814');
    bgGrad.addColorStop(1, '#15110E');
  } else {
    bgGrad.addColorStop(0, '#FCF9F2');
    bgGrad.addColorStop(0.18, '#FBF7EE');
    bgGrad.addColorStop(1, '#F2EBD9');
  }
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, WORLD_W, WORLD_H);

  // Drop zone subtle header tint above DANGER_Y
  ctx.fillStyle = isDark ? 'rgba(255, 240, 214, 0.028)' : 'rgba(186, 152, 108, 0.065)';
  ctx.fillRect(0, 0, WORLD_W, DANGER_Y);

  // Subtle graduated studio measurement ticks along right glass wall
  ctx.save();
  ctx.strokeStyle = isDark ? 'rgba(242, 231, 214, 0.08)' : 'rgba(116, 86, 52, 0.1)';
  ctx.lineWidth = 1;
  for (let y = DANGER_Y + 40; y < WORLD_H - 18; y += 44) {
    const major = ((y - DANGER_Y) / 44) % 2 === 0;
    ctx.beginPath();
    ctx.moveTo(WORLD_W - (major ? 14 : 8), y);
    ctx.lineTo(WORLD_W - 2, y);
    ctx.stroke();
  }
  ctx.restore();

  // Subtle glass side specular streaks
  const leftGlare = ctx.createLinearGradient(0, 0, 26, 0);
  leftGlare.addColorStop(0, isDark ? 'rgba(255, 245, 230, 0.055)' : 'rgba(255, 255, 255, 0.58)');
  leftGlare.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = leftGlare;
  ctx.fillRect(0, 0, 26, WORLD_H);

  // 2. Danger line + live warning bar
  const dangerRatio = Math.min(1, state.dangerTimer / DANGER_LIMIT);
  const dangerActive = dangerRatio > 0.05;
  const dangerPulse = dangerActive ? 0.58 + 0.42 * Math.sin(state.elapsed * 12) : 0;

  if (dangerActive) {
    // Soft crimson warning wash above danger line
    const warnWash = ctx.createLinearGradient(0, 0, 0, DANGER_Y);
    warnWash.addColorStop(0, `rgba(220, 53, 69, ${0.06 + dangerRatio * 0.16})`);
    warnWash.addColorStop(1, `rgba(220, 53, 69, ${0.14 + dangerRatio * 0.18})`);
    ctx.fillStyle = warnWash;
    ctx.fillRect(0, 0, WORLD_W, DANGER_Y);
  }

  ctx.save();
  ctx.setLineDash([7, 6]);
  ctx.lineWidth = dangerActive ? 2.2 : 1.5;
  ctx.strokeStyle = dangerActive
    ? `rgba(220, 53, 69, ${0.65 + dangerPulse * 0.35})`
    : isDark
      ? 'rgba(235, 110, 100, 0.34)'
      : 'rgba(205, 68, 62, 0.35)';
  ctx.beginPath();
  ctx.moveTo(10, DANGER_Y);
  ctx.lineTo(WORLD_W - 10, DANGER_Y);
  ctx.stroke();
  ctx.restore();

  // Danger progress bar + countdown pill when filling up
  if (dangerActive) {
    const barW = (WORLD_W - 20) * dangerRatio;
    ctx.fillStyle = '#DC3545';
    ctx.fillRect(10, DANGER_Y - 2, barW, 4);

    const remaining = Math.max(0, DANGER_LIMIT - state.dangerTimer).toFixed(1);
    const pillText = `警戒 ${remaining}s`;
    ctx.save();
    ctx.font = '700 11px "JetBrains Mono", "Noto Sans SC", sans-serif';
    const tw = ctx.measureText(pillText).width + 16;
    const px = WORLD_W - tw - 10;
    const py = DANGER_Y - 22;
    ctx.fillStyle = 'rgba(217, 56, 58, 0.92)';
    roundRectPath(ctx, px, py, tw, 18, 9);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(pillText, px + tw / 2, py + 9.5);
    ctx.restore();
  }

  // 3. Aim guide line + hanging drop preview ball
  if (!state.gameOver) {
    const spec = TIERS[state.currentTier];
    const ax = clampAimX(state.aimX, state.currentTier);
    const readyRatio = Math.max(0, 1 - state.cooldownMs / DROP_COOLDOWN_MS);

    // Subtle vertical dotted aim guide line
    ctx.save();
    ctx.setLineDash([4, 6]);
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = isDark
      ? `rgba(242, 231, 214, ${0.22 * readyRatio})`
      : `rgba(110, 92, 72, ${0.28 * readyRatio})`;
    ctx.beginPath();
    ctx.moveTo(ax, DROP_Y + spec.radius + 4);
    ctx.lineTo(ax, WORLD_H - 6);
    ctx.stroke();
    ctx.restore();

    // Small wooden dropper indicator notch at top
    ctx.save();
    ctx.fillStyle = isDark ? 'rgba(224, 152, 86, 0.7)' : 'rgba(180, 128, 72, 0.72)';
    ctx.beginPath();
    ctx.moveTo(ax - 6, 4);
    ctx.lineTo(ax + 6, 4);
    ctx.lineTo(ax, 12);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // Hanging preview ball (scales in smoothly as cooldown completes)
    if (readyRatio > 0.15) {
      const previewScale = 0.55 + 0.45 * easeOutBack(readyRatio);
      ctx.save();
      ctx.globalAlpha = 0.45 + 0.55 * readyRatio;
      drawTechBall(ctx, ax, DROP_Y, spec.radius, state.currentTier, 0, previewScale, {
        noShadow: true,
        blinking: 0,
        joyTimer: 0,
      });
      ctx.restore();
    }
  }

  // 4. Render all active physics balls
  for (let i = 0; i < state.balls.length; i += 1) {
    const b = state.balls[i];
    drawTechBall(ctx, b.x, b.y, b.r, b.tier, b.angle, b.scale, {
      blinking: b.blinking,
      joyTimer: b.joyTimer,
    });

    // Visible countdown warning ring around any ball currently violating danger line
    if (dangerActive && state.dangerBallIds.has(b.id)) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.r + 4, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * dangerRatio);
      ctx.strokeStyle = '#EF4444';
      ctx.lineWidth = 3.2;
      ctx.lineCap = 'round';
      ctx.stroke();
      ctx.restore();
    }
  }

  // 5. Merge shockwave rings
  for (let i = 0; i < state.rings.length; i += 1) {
    const r = state.rings[i];
    const alpha = Math.max(0, r.life / r.maxLife);
    ctx.save();
    ctx.beginPath();
    ctx.arc(r.x, r.y, r.radius, 0, Math.PI * 2);
    ctx.strokeStyle = r.color;
    ctx.globalAlpha = alpha * 0.85;
    ctx.lineWidth = r.lineWidth * alpha;
    ctx.stroke();
    ctx.restore();
  }

  // 6. Burst particles & fireworks
  for (let i = 0; i < state.particles.length; i += 1) {
    const p = state.particles[i];
    const alpha = Math.max(0, Math.min(1, p.life / (p.maxLife * 0.75)));
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = p.color;
    if (p.star) {
      const sz = p.size * 1.4;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y - sz);
      ctx.lineTo(p.x + sz * 0.35, p.y - sz * 0.35);
      ctx.lineTo(p.x + sz, p.y);
      ctx.lineTo(p.x + sz * 0.35, p.y + sz * 0.35);
      ctx.lineTo(p.x, p.y + sz);
      ctx.lineTo(p.x - sz * 0.35, p.y + sz * 0.35);
      ctx.lineTo(p.x - sz, p.y);
      ctx.lineTo(p.x - sz * 0.35, p.y - sz * 0.35);
      ctx.closePath();
      ctx.fill();
    } else {
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * (0.4 + 0.6 * alpha), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // 7. Floating +score text
  for (let i = 0; i < state.floats.length; i += 1) {
    const f = state.floats[i];
    const alpha = Math.max(0, Math.min(1, (f.life / f.maxLife) * 1.35));
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.font = f.big
      ? '800 18px "JetBrains Mono", "Noto Sans SC", sans-serif'
      : '700 14px "JetBrains Mono", "Noto Sans SC", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = isDark ? 'rgba(20, 16, 12, 0.85)' : 'rgba(255, 253, 248, 0.92)';
    ctx.strokeText(f.text, f.x, f.y);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, f.x, f.y);
    ctx.restore();
  }

  ctx.restore();
}

function roundRectPath(c, x, y, w, h, r) {
  c.beginPath();
  c.moveTo(x + r, y);
  c.lineTo(x + w - r, y);
  c.quadraticCurveTo(x + w, y, x + w, y + r);
  c.lineTo(x + w, y + h - r);
  c.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  c.lineTo(x + r, y + h);
  c.quadraticCurveTo(x, y + h, x, y + h - r);
  c.lineTo(x, y + r);
  c.quadraticCurveTo(x, y, x + r, y);
  c.closePath();
}

function easeOutBack(t) {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
}

// --- Core Actions: Drop, Game Over, Restart ---
function dropAt(x, options = {}) {
  if (state.gameOver) return null;
  if (!options.force && state.cooldownMs > 0) return null;

  const tier =
    typeof options.tier === 'number' && options.tier >= 0 && options.tier < TIERS.length
      ? options.tier
      : state.currentTier;

  const dropX = clampAimX(Number.isFinite(x) ? x : state.aimX, tier);
  state.aimX = dropX;

  const ball = createBall(dropX, DROP_Y, tier, {
    vx: (Math.random() - 0.5) * 8,
    vy: 20,
    scale: 0.92,
    scaleVel: 1.8,
  });

  state.balls.push(ball);
  unlockTier(tier);
  sound.playDrop(tier);

  state.dropCount += 1;
  state.cooldownMs = DROP_COOLDOWN_MS;

  if (typeof options.tier !== 'number') {
    state.currentTier = state.nextTier;
    state.nextTier = pickRandomSpawnTier(state.dropCount + 1);
    state.aimX = clampAimX(state.aimX, state.currentTier);
    syncHud();
  }

  return ball;
}

function triggerGameOver() {
  if (state.gameOver) return;
  state.gameOver = true;
  sound.playGameOver();

  const peakSpec = TIERS[state.highestTier];
  finalScoreEl.textContent = state.score.toLocaleString('en-US');
  finalBestBadgeEl.hidden = !state.isNewBest || state.score === 0;
  finalHighestOrbEl.style.background = orbCssBackground(peakSpec);
  finalHighestNameEl.textContent = peakSpec.name;
  finalMergesEl.textContent = String(state.mergeCount);
  gameOverOverlay.hidden = false;
}

function restart() {
  state.score = 0;
  state.isNewBest = false;
  state.gameOver = false;
  state.balls = [];
  state.particles = [];
  state.rings = [];
  state.floats = [];
  state.dropCount = 0;
  state.mergeCount = 0;
  state.combo = 0;
  state.comboTimer = 0;
  state.cooldownMs = 0;
  state.dangerTimer = 0;
  state.dangerBallIds.clear();
  state.shakeTime = 0;
  state.shakeMag = 0;

  state.currentTier = pickRandomSpawnTier(0);
  state.nextTier = pickRandomSpawnTier(1);
  state.aimX = WORLD_W / 2;
  state.highestTier = state.currentTier;
  state.unlockedTiers = new Set([state.currentTier]);

  gameOverOverlay.hidden = true;
  renderLadder();
  syncHud();
}

// --- Theme & Sound Controls ---
function applyTheme(theme) {
  state.theme = theme === 'dark' ? 'dark' : 'light';
  document.documentElement.dataset.theme = state.theme;
  safeWriteStorage(STORAGE_THEME_KEY, state.theme);
  themeBtn.title = state.theme === 'dark' ? '切换浅色阳光工坊' : '切换深色木桌工坊';
}

function applyMute(muted) {
  state.muted = Boolean(muted);
  sound.muted = state.muted;
  soundBtn.textContent = state.muted ? '音效：关' : '音效：开';
  soundBtn.setAttribute('aria-pressed', String(!state.muted));
  safeWriteStorage(STORAGE_MUTE_KEY, state.muted ? '1' : '0');
}

// --- Pointer & Keyboard Input ---
function clientToWorldX(clientX) {
  const rect = canvas.getBoundingClientRect();
  if (!rect.width) return WORLD_W / 2;
  return ((clientX - rect.left) / rect.width) * WORLD_W;
}

canvas.addEventListener('pointermove', (e) => {
  if (state.gameOver) return;
  const wx = clientToWorldX(e.clientX);
  state.aimX = clampAimX(wx, state.currentTier);
});

canvas.addEventListener('pointerdown', (e) => {
  if (state.gameOver) return;
  if (e.button !== undefined && e.button !== 0 && e.pointerType === 'mouse') return;
  const wx = clientToWorldX(e.clientX);
  state.aimX = clampAimX(wx, state.currentTier);

  if (e.pointerType === 'touch') {
    state.isTouchAiming = true;
    canvas.setPointerCapture?.(e.pointerId);
  } else {
    dropAt(state.aimX);
  }
});

canvas.addEventListener('pointerup', (e) => {
  if (state.isTouchAiming && e.pointerType === 'touch') {
    state.isTouchAiming = false;
    const wx = clientToWorldX(e.clientX);
    state.aimX = clampAimX(wx, state.currentTier);
    dropAt(state.aimX);
  }
});

canvas.addEventListener('pointercancel', () => {
  state.isTouchAiming = false;
});

window.addEventListener('keydown', (e) => {
  if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;

  if (e.code === 'ArrowLeft' || e.code === 'KeyA') {
    state.keysHeld.left = true;
  } else if (e.code === 'ArrowRight' || e.code === 'KeyD') {
    state.keysHeld.right = true;
  } else if (e.code === 'Space' || e.code === 'ArrowDown' || e.code === 'Enter') {
    if (document.activeElement && document.activeElement.tagName === 'BUTTON') return;
    e.preventDefault();
    if (state.gameOver) {
      restart();
    } else {
      dropAt(state.aimX);
    }
  } else if (e.code === 'KeyM') {
    applyMute(!state.muted);
  }
});

window.addEventListener('keyup', (e) => {
  if (e.code === 'ArrowLeft' || e.code === 'KeyA') state.keysHeld.left = false;
  if (e.code === 'ArrowRight' || e.code === 'KeyD') state.keysHeld.right = false;
});

restartBtn.addEventListener('click', (e) => {
  restart();
  if (e.detail > 0) restartBtn.blur();
});
overlayRestartBtn.addEventListener('click', (e) => {
  restart();
  if (e.detail > 0) overlayRestartBtn.blur();
});
soundBtn.addEventListener('click', (e) => {
  applyMute(!state.muted);
  if (e.detail > 0) soundBtn.blur();
});
themeBtn.addEventListener('click', (e) => {
  applyTheme(state.theme === 'dark' ? 'light' : 'dark');
  if (e.detail > 0) themeBtn.blur();
});

// --- Main Loop ---
let lastFrameTime = performance.now();
let accumulator = 0;

function tick(now) {
  const frameDt = Math.min(0.05, Math.max(0, (now - lastFrameTime) / 1000));
  lastFrameTime = now;
  state.elapsed += frameDt;

  if (!state.gameOver) {
    accumulator += frameDt;
    let steps = 0;
    while (accumulator >= FIXED_DT && steps < 4) {
      stepPhysics(FIXED_DT);
      accumulator -= FIXED_DT;
      steps += 1;
    }
  }

  updateEffects(frameDt);
  renderScene();
  window.requestAnimationFrame(tick);
}

// --- Debug Hook for Automated Testing ---
window.__suikaDebug = {
  get state() {
    return {
      score: state.score,
      bestScore: state.bestScore,
      gameOver: state.gameOver,
      balls: state.balls,
      currentTier: state.currentTier,
      nextTier: state.nextTier,
      aimX: state.aimX,
      dropCount: state.dropCount,
      mergeCount: state.mergeCount,
      combo: state.combo,
      cooldownMs: state.cooldownMs,
      dangerTimer: state.dangerTimer,
      highestTier: state.highestTier,
      unlockedTiers: Array.from(state.unlockedTiers).sort((a, b) => a - b),
      theme: state.theme,
      muted: state.muted,
      tiers: TIERS,
      world: { width: WORLD_W, height: WORLD_H, dropY: DROP_Y, dangerY: DANGER_Y },
    };
  },
  dropAt,
  restart,
};

// --- Bootstrap ---
function init() {
  const savedBest = Number.parseInt(safeReadStorage(STORAGE_BEST_KEY, '0'), 10);
  state.bestScore = Number.isFinite(savedBest) && savedBest > 0 ? savedBest : 0;

  const savedTheme = safeReadStorage(STORAGE_THEME_KEY, '');
  if (savedTheme === 'dark' || savedTheme === 'light') {
    applyTheme(savedTheme);
  } else {
    applyTheme('light');
  }

  applyMute(safeReadStorage(STORAGE_MUTE_KEY, '0') === '1');
  restart();
  window.requestAnimationFrame(tick);
}

init();
