/**
 * 叠了个栈 · 码农三消（真可解）
 * 纯前端零依赖实现：精确遮挡判定、可解反向构造、7 格自动归类卡槽、经典三道具与 Web Audio 合成音效。
 */

const BOARD_W = 740;
const BOARD_H = 440;
const TILE_W = 62;
const TILE_H = 72;
const CELL_DX = 66;
const CELL_DY = 78;
const OVERLAP_THRESHOLD = 6;
const LAYER_LIFT_Y = 1.5;
const DOCK_CAPACITY = 7;
const DOCK_SLOT_STEP = 68; // 62px 宽 + 6px 间距

const STORAGE_THEME_KEY = 'sheep-dev-theme';
const STORAGE_CLEARED_KEY = 'sheep-dev-cleared-levels';

const TILE_TYPES = [
  { id: 'coffee',     icon: '☕', label: '咖啡', tint: '#F6E8D8', tintDark: 'rgba(217, 165, 114, 0.22)' },
  { id: 'bug',        icon: '🐛', label: 'Bug',  tint: '#E7F3D8', tintDark: 'rgba(148, 204, 108, 0.22)' },
  { id: 'fish',       icon: '🐟', label: '摸鱼', tint: '#DCEFF8', tintDark: 'rgba(104, 184, 224, 0.22)' },
  { id: 'code',       icon: '💻', label: '代码', tint: '#E4E8FA', tintDark: 'rgba(132, 152, 232, 0.22)' },
  { id: 'rocket',     icon: '🚀', label: '发版', tint: '#FCE4DE', tintDark: 'rgba(232, 134, 114, 0.22)' },
  { id: 'whale',      icon: '🐳', label: '容器', tint: '#D8F1F6', tintDark: 'rgba(92, 196, 214, 0.22)' },
  { id: 'fire',       icon: '🔥', label: '热修', tint: '#FDE6D4', tintDark: 'rgba(240, 146, 86, 0.24)' },
  { id: 'bolt',       icon: '⚡', label: '提速', tint: '#FDF4D2', tintDark: 'rgba(234, 202, 88, 0.24)' },
  { id: 'pizza',      icon: '🍕', label: '宵夜', tint: '#FBE8D6', tintDark: 'rgba(228, 158, 96, 0.22)' },
  { id: 'ai',         icon: '🧠', label: 'AI',   tint: '#F3E3F7', tintDark: 'rgba(198, 132, 220, 0.22)' },
  { id: 'clover',     icon: '🌿', label: '绿格', tint: '#DCF2E1', tintDark: 'rgba(108, 198, 134, 0.22)' },
  { id: 'headphones', icon: '🎧', label: '降噪', tint: '#E4EAF0', tintDark: 'rgba(148, 174, 196, 0.22)' },
];

const TILE_TYPE_MAP = Object.fromEntries(TILE_TYPES.map((t) => [t.id, t]));

const LEVEL_CONFIGS = {
  1: {
    id: 1,
    name: '第 1 关 · 热身摸鱼',
    meta: '18 张牌 · 3 种图案 · 2 层叠牌',
    totalTiles: 18,
    typeCount: 3,
    dockBudget: 3,
    hasSideStacks: false,
    buildSlots: buildLevel1Slots,
  },
  2: {
    id: 2,
    name: '第 2 关 · 正式加班',
    meta: '72 张牌 · 8 种图案 · 6 层叠牌 + 左右盲盒',
    totalTiles: 72,
    typeCount: 8,
    dockBudget: 4,
    hasSideStacks: true,
    buildSlots: buildLevel2Slots,
  },
  3: {
    id: 3,
    name: '第 3 关 · 终极发版',
    meta: '99 张牌 · 11 种图案 · 7 层金字塔 + 左右盲盒',
    totalTiles: 99,
    typeCount: 11,
    dockBudget: 5,
    hasSideStacks: true,
    buildSlots: buildLevel3Slots,
  },
};

/* ==================== 关卡坐标构造 ==================== */

function gridCoordToPx(col, row, layer) {
  const cx = BOARD_W / 2 - TILE_W / 2;
  const cy = BOARD_H / 2 - TILE_H / 2 + 4;
  return {
    x: Math.round(cx + col * CELL_DX),
    y: Math.round(cy + row * CELL_DY - layer * LAYER_LIFT_Y),
  };
}

function addGridLayer(slots, coords, layer) {
  for (const [col, row] of coords) {
    const { x, y } = gridCoordToPx(col, row, layer);
    slots.push({ x, y, layer, zone: 'board' });
  }
}

function addSideStacks(slots, countPerSide, stepX) {
  const stackY = Math.round(BOARD_H / 2 - TILE_H / 2 + 2);
  const leftBaseX = 28;
  const rightBaseX = BOARD_W - 28 - TILE_W;

  for (let i = 0; i < countPerSide; i++) {
    slots.push({
      x: Math.round(leftBaseX + i * stepX),
      y: stackY,
      layer: i,
      zone: 'left',
    });
    slots.push({
      x: Math.round(rightBaseX - i * stepX),
      y: stackY,
      layer: i,
      zone: 'right',
    });
  }
}

/** 第 1 关：18 张，2 层半错位（底层 4×3=12 + 顶层 3×2=6） */
function buildLevel1Slots() {
  const slots = [];
  const l0 = [];
  for (const r of [-1, 0, 1]) {
    for (const c of [-1.5, -0.5, 0.5, 1.5]) l0.push([c, r]);
  }
  const l1 = [];
  for (const r of [-0.5, 0.5]) {
    for (const c of [-1, 0, 1]) l1.push([c, r]);
  }
  addGridLayer(slots, l0, 0);
  addGridLayer(slots, l1, 1);
  return slots;
}

/** 第 2 关：72 张 = 6 层中心蝶形叠牌（60） + 左右盲盒各 6 张（12） */
function buildLevel2Slots() {
  const slots = [];

  // Layer 0 (21 张): 5×5 去除四边中点，保留四角开局可直接点击
  const l0 = [];
  const skipL0 = new Set(['0,-2', '0,2', '-2,0', '2,0']);
  for (const r of [-2, -1, 0, 1, 2]) {
    for (const c of [-2, -1, 0, 1, 2]) {
      if (!skipL0.has(`${c},${r}`)) l0.push([c, r]);
    }
  }

  // Layer 1 (12 张): 4×4 半错位去四角
  const l1 = [];
  const skipL1 = new Set(['-1.5,-1.5', '1.5,-1.5', '-1.5,1.5', '1.5,1.5']);
  for (const r of [-1.5, -0.5, 0.5, 1.5]) {
    for (const c of [-1.5, -0.5, 0.5, 1.5]) {
      if (!skipL1.has(`${c},${r}`)) l1.push([c, r]);
    }
  }

  // Layer 2 (9 张): 3×3 实心层
  const l2 = [];
  for (const r of [-1, 0, 1]) {
    for (const c of [-1, 0, 1]) l2.push([c, r]);
  }

  // Layer 3 (9 张): 半错位加厚中层（3×3 交错压叠）
  const l3 = [
    [-1, -1], [0, -1], [1, -1],
    [-1, 0],  [0, 0],  [1, 0],
    [-1, 1],  [0, 1],  [1, 1],
  ];

  // Layer 4 (4 张): 2×2 半错位
  const l4 = [
    [-0.5, -0.5], [0.5, -0.5],
    [-0.5, 0.5],  [0.5, 0.5],
  ];

  // Layer 5 (5 张): X 形顶冠
  const l5 = [
    [-1, -1], [1, -1],
    [0, 0],
    [-1, 1],  [1, 1],
  ];

  addGridLayer(slots, l0, 0);
  addGridLayer(slots, l1, 1);
  addGridLayer(slots, l2, 2);
  addGridLayer(slots, l3, 3);
  addGridLayer(slots, l4, 4);
  addGridLayer(slots, l5, 5);
  addSideStacks(slots, 6, 7);
  return slots;
}

/** 第 3 关：99 张 = 7 层金字塔叠牌（81） + 左右盲盒各 9 张（18） */
function buildLevel3Slots() {
  const slots = [];

  // Layer 0 (25 张): 完整 5×5，四角 (±2,±2) 开局即露出
  const l0 = [];
  for (const r of [-2, -1, 0, 1, 2]) {
    for (const c of [-2, -1, 0, 1, 2]) l0.push([c, r]);
  }

  // Layer 1 (12 张): 4×4 半错位去四角
  const l1 = [];
  const skipHalf = new Set(['-1.5,-1.5', '1.5,-1.5', '-1.5,1.5', '1.5,1.5']);
  for (const r of [-1.5, -0.5, 0.5, 1.5]) {
    for (const c of [-1.5, -0.5, 0.5, 1.5]) {
      if (!skipHalf.has(`${c},${r}`)) l1.push([c, r]);
    }
  }

  // Layer 2 (13 张): 3×3 + 四个外凸棱点
  const l2 = [[0, -2], [0, 2], [-2, 0], [2, 0]];
  for (const r of [-1, 0, 1]) {
    for (const c of [-1, 0, 1]) l2.push([c, r]);
  }

  // Layer 3 (12 张): 4×4 半错位去四角
  const l3 = l1.slice();

  // Layer 4 (9 张): 3×3
  const l4 = [];
  for (const r of [-1, 0, 1]) {
    for (const c of [-1, 0, 1]) l4.push([c, r]);
  }

  // Layer 5 (4 张): 2×2 半错位
  const l5 = [
    [-0.5, -0.5], [0.5, -0.5],
    [-0.5, 0.5],  [0.5, 0.5],
  ];

  // Layer 6 (6 张): 顶层双排对称冠
  const l6 = [
    [-1, -1], [0, -1], [1, -1],
    [-1, 1],  [0, 1],  [1, 1],
  ];

  addGridLayer(slots, l0, 0);
  addGridLayer(slots, l1, 1);
  addGridLayer(slots, l2, 2);
  addGridLayer(slots, l3, 3);
  addGridLayer(slots, l4, 4);
  addGridLayer(slots, l5, 5);
  addGridLayer(slots, l6, 6);
  addSideStacks(slots, 9, 5.5);
  return slots;
}

/* ==================== 遮挡判定与真可解生成 ==================== */

function rectsOverlap(a, b) {
  const ox = Math.min(a.x + TILE_W, b.x + TILE_W) - Math.max(a.x, b.x);
  if (ox <= OVERLAP_THRESHOLD) return false;
  const oy = Math.min(a.y + TILE_H, b.y + TILE_H) - Math.max(a.y, b.y);
  return oy > OVERLAP_THRESHOLD;
}

function isSlotCoveredByAny(target, candidates) {
  for (let i = 0; i < candidates.length; i++) {
    const other = candidates[i];
    if (other === target) continue;
    if (other.layer > target.layer && rectsOverlap(target, other)) {
      return true;
    }
  }
  return false;
}

function shuffleInPlace(arr) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/**
 * 100% 真可解构造器：
 * 通过模拟玩家从顶到底合法点牌的过程分配图案，
 * 保证每局都存在一条在不超过 dockBudget+1 个槽位内通关的真实路径（甚至无需任何道具），
 * 同时适度交错不同图案，保留真实博弈与策略感。
 */
function generateSolvableTiles(levelCfg) {
  const rawSlots = levelCfg.buildSlots();
  if (rawSlots.length !== levelCfg.totalTiles || rawSlots.length % 3 !== 0) {
    throw new Error(`关卡 ${levelCfg.id} 牌数配置异常: ${rawSlots.length}`);
  }

  // 挑选本关图案种类（第 1/2 关固定取代表性前 N 种，第 3 关随机从 12 种取 11 种保证所有图标都亮相）
  let chosenTypes;
  if (levelCfg.id === 1) {
    chosenTypes = ['coffee', 'fish', 'code'];
  } else if (levelCfg.id === 2) {
    chosenTypes = TILE_TYPES.slice(0, 7).map((t) => t.id);
  } else {
    chosenTypes = shuffleInPlace(TILE_TYPES.map((t) => t.id)).slice(0, levelCfg.typeCount);
  }

  const totalTriples = rawSlots.length / 3;
  const baseTriplesPerType = Math.floor(totalTriples / chosenTypes.length);
  const extraTriples = totalTriples % chosenTypes.length;
  const triplePool = [];
  chosenTypes.forEach((typeId, idx) => {
    const count = baseTriplesPerType + (idx < extraTriples ? 1 : 0);
    for (let k = 0; k < count; k++) triplePool.push(typeId);
  });
  shuffleInPlace(triplePool);

  // 为所有槽位建立索引对象
  const remaining = rawSlots.map((slot, idx) => ({
    idx,
    x: slot.x,
    y: slot.y,
    layer: slot.layer,
    zone: slot.zone,
  }));

  const assignedTypes = new Array(rawSlots.length);
  const inDock = new Map(); // typeId -> 1 | 2
  let inDockTotal = 0;
  let lastAssignedType = null;

  while (remaining.length > 0) {
    // 找出当前所有无遮挡槽位
    const uncovered = remaining.filter((slot) => !isSlotCoveredByAny(slot, remaining));

    // 加权抽取一个露出槽位：略微偏爱更高层，让牌局逐层剥开更自然
    let totalWeight = 0;
    const weights = uncovered.map((slot) => {
      const w = 1 + slot.layer * 0.45 + (slot.zone === 'board' ? 0.5 : 0.35);
      totalWeight += w;
      return w;
    });
    let roll = Math.random() * totalWeight;
    let pickedSlot = uncovered[uncovered.length - 1];
    for (let i = 0; i < uncovered.length; i++) {
      roll -= weights[i];
      if (roll <= 0) {
        pickedSlot = uncovered[i];
        break;
      }
    }

    // 决定给该槽位分配哪种图案，确保虚拟卡槽永远不溢出
    const pairsInDock = [];
    const singlesInDock = [];
    for (const [typeId, cnt] of inDock.entries()) {
      if (cnt === 2) pairsInDock.push(typeId);
      else if (cnt === 1) singlesInDock.push(typeId);
    }

    let chosenType = null;
    const budget = levelCfg.dockBudget;

    if (inDockTotal >= budget) {
      // 接近安全上限：优先凑齐已有 2 张的消除，释放 2 格空间
      if (pairsInDock.length > 0) {
        chosenType = pairsInDock[Math.floor(Math.random() * pairsInDock.length)];
      } else {
        chosenType = singlesInDock[Math.floor(Math.random() * singlesInDock.length)];
      }
    } else if (triplePool.length === 0) {
      // 新三元组已用尽，仅从虚拟卡槽已有图案中补齐
      const active = [...pairsInDock, ...singlesInDock];
      chosenType = active[Math.floor(Math.random() * active.length)];
    } else {
      // 在开启新图案、配对与凑三之间平衡，避免过于单调也避免死局
      const r = Math.random();
      if (pairsInDock.length > 0 && r < 0.36) {
        chosenType = pairsInDock[Math.floor(Math.random() * pairsInDock.length)];
      } else if (singlesInDock.length > 0 && r < 0.62) {
        const altSingles = singlesInDock.filter((t) => t !== lastAssignedType);
        const pool = altSingles.length > 0 ? altSingles : singlesInDock;
        chosenType = pool[Math.floor(Math.random() * pool.length)];
      } else {
        // 尽量开启一个未在虚拟卡槽中的新三元组
        let pickIdx = triplePool.findIndex((t) => !inDock.has(t) && t !== lastAssignedType);
        if (pickIdx === -1) pickIdx = triplePool.findIndex((t) => !inDock.has(t));
        if (pickIdx !== -1) {
          chosenType = triplePool.splice(pickIdx, 1)[0];
        } else {
          // 当前所有剩余三元组都已在卡槽中，直接推进一个已有图案
          const active = [...pairsInDock, ...singlesInDock];
          chosenType = active[Math.floor(Math.random() * active.length)];
        }
      }
    }

    assignedTypes[pickedSlot.idx] = chosenType;
    lastAssignedType = chosenType;

    const nextCount = (inDock.get(chosenType) || 0) + 1;
    if (nextCount === 3) {
      inDock.delete(chosenType);
      inDockTotal -= 2;
    } else {
      inDock.set(chosenType, nextCount);
      inDockTotal += 1;
    }

    const remIndex = remaining.indexOf(pickedSlot);
    remaining.splice(remIndex, 1);
  }

  return rawSlots.map((slot, id) => ({
    id,
    typeId: assignedTypes[id],
    x: slot.x,
    y: slot.y,
    layer: slot.layer,
    zone: slot.zone,
    location: 'board', // 'board' | 'dock' | 'tray' | 'cleared'
  }));
}

/* ==================== Web Audio 合成音效 ==================== */

class SoundSynth {
  constructor() {
    this.enabled = true;
    this.ctx = null;
  }

  ensureContext() {
    if (!this.enabled) return null;
    if (!this.ctx && typeof window !== 'undefined') {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) this.ctx = new AudioCtx();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  tone(freq, duration, { type = 'triangle', gain = 0.14, delay = 0, slideTo = null } = {}) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const amp = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (slideTo) {
      osc.frequency.exponentialRampToValueAtTime(slideTo, now + duration);
    }
    amp.gain.setValueAtTime(0.0001, now);
    amp.gain.exponentialRampToValueAtTime(gain, now + 0.01);
    amp.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(amp);
    amp.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  playPick() {
    this.tone(430, 0.055, { type: 'triangle', gain: 0.14, slideTo: 270 });
    this.tone(860, 0.025, { type: 'sine', gain: 0.05, slideTo: 620 });
  }

  playUndo() {
    this.tone(360, 0.075, { type: 'triangle', gain: 0.12, slideTo: 220 });
  }

  playMoveOut() {
    [392, 466, 523].forEach((f, idx) => {
      this.tone(f, 0.07, { type: 'triangle', gain: 0.11, delay: idx * 0.045 });
    });
  }

  playShuffle() {
    [320, 410, 360, 480, 540].forEach((f, idx) => {
      this.tone(f, 0.045, { type: 'triangle', gain: 0.09, delay: idx * 0.036 });
    });
  }

  playMatch() {
    // 明亮清脆的三和弦木琴消音
    [523.25, 659.25, 783.99].forEach((f, idx) => {
      this.tone(f, 0.18, { type: 'sine', gain: 0.15, delay: idx * 0.05 });
      this.tone(f * 2, 0.09, { type: 'triangle', gain: 0.04, delay: idx * 0.05 });
    });
  }

  playWin() {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((f, idx) => {
      this.tone(f, idx === 3 ? 0.42 : 0.18, { type: 'triangle', gain: 0.15, delay: idx * 0.09 });
      this.tone(f * 1.5, 0.14, { type: 'sine', gain: 0.04, delay: idx * 0.09 });
    });
  }

  playLose() {
    this.tone(280, 0.15, { type: 'triangle', gain: 0.14, slideTo: 230 });
    this.tone(220, 0.24, { type: 'triangle', gain: 0.14, delay: 0.14, slideTo: 165 });
  }
}

/* ==================== 游戏状态与核心逻辑 ==================== */

const sound = new SoundSynth();

const state = {
  level: 1,
  status: 'playing', // 'playing' | 'won' | 'lost'
  tiles: [],
  dock: [], // tileId[]，最多 7 个
  tray: [], // tileId[]，暂存区
  history: [], // { tileId, fromLocation: 'board'|'tray' }[]
  tools: {
    moveOut: 1,
    undo: 1,
    shuffle: 1,
  },
  revived: false,
  moves: 0,
  clearedCount: 0,
  startedAt: 0,
  clearedLevels: loadClearedLevels(),
};

const els = {
  levelPills: document.getElementById('levelPills'),
  remainingCount: document.getElementById('remainingCount'),
  soundBtn: document.getElementById('soundBtn'),
  themeBtn: document.getElementById('themeBtn'),
  levelTitle: document.getElementById('levelTitle'),
  levelMeta: document.getElementById('levelMeta'),
  boardViewport: document.getElementById('boardViewport'),
  boardStage: document.getElementById('boardStage'),
  boardTiles: document.getElementById('boardTiles'),
  leftStackHint: document.getElementById('leftStackHint'),
  rightStackHint: document.getElementById('rightStackHint'),
  leftStackCount: document.getElementById('leftStackCount'),
  rightStackCount: document.getElementById('rightStackCount'),
  trayShelf: document.getElementById('trayShelf'),
  trayTiles: document.getElementById('trayTiles'),
  dockWood: document.getElementById('dockWood'),
  dockTiles: document.getElementById('dockTiles'),
  dockFxLayer: document.getElementById('dockFxLayer'),
  dockBadge: document.getElementById('dockBadge'),
  toolMoveOut: document.getElementById('toolMoveOut'),
  toolUndo: document.getElementById('toolUndo'),
  toolShuffle: document.getElementById('toolShuffle'),
  countMoveOut: document.getElementById('countMoveOut'),
  countUndo: document.getElementById('countUndo'),
  countShuffle: document.getElementById('countShuffle'),
  restartBtn: document.getElementById('restartBtn'),
  fxOverlay: document.getElementById('fxOverlay'),
  modalBackdrop: document.getElementById('modalBackdrop'),
  modalEmblem: document.getElementById('modalEmblem'),
  modalTitle: document.getElementById('modalTitle'),
  modalDesc: document.getElementById('modalDesc'),
  metricTime: document.getElementById('metricTime'),
  metricMoves: document.getElementById('metricMoves'),
  metricCleared: document.getElementById('metricCleared'),
  modalActions: document.getElementById('modalActions'),
  toast: document.getElementById('toast'),
};

const boardTileNodes = new Map(); // tileId -> HTMLElement
const dockTileNodes = new Map();  // tileId -> HTMLElement
let toastTimer = null;
let modalTimer = null;

function loadClearedLevels() {
  try {
    const raw = localStorage.getItem(STORAGE_CLEARED_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveClearedLevel(levelId) {
  if (!state.clearedLevels.includes(levelId)) {
    state.clearedLevels.push(levelId);
    try {
      localStorage.setItem(STORAGE_CLEARED_KEY, JSON.stringify(state.clearedLevels));
    } catch {
      // 忽略隐私模式写入异常
    }
  }
}

function getTileById(tileId) {
  return state.tiles[tileId] || null;
}

function isTileCovered(tile) {
  if (!tile || tile.location !== 'board') return false;
  for (let i = 0; i < state.tiles.length; i++) {
    const other = state.tiles[i];
    if (other.location !== 'board' || other.id === tile.id) continue;
    if (other.layer > tile.layer && rectsOverlap(tile, other)) {
      return true;
    }
  }
  return false;
}

function createTileElement(tile) {
  const meta = TILE_TYPE_MAP[tile.typeId];
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'tile';
  btn.dataset.tileId = String(tile.id);
  btn.dataset.type = tile.typeId;
  btn.style.setProperty('--tile-tint', meta.tint);
  btn.style.setProperty('--tile-tint-dark', meta.tintDark);
  btn.setAttribute('aria-label', `${meta.label}牌`);
  btn.innerHTML =
    `<span class="tile-aura"><span class="tile-icon">${meta.icon}</span></span>` +
    `<span class="tile-label">${meta.label}</span>`;
  return btn;
}

function updateTileNodeAppearance(node, typeId) {
  const meta = TILE_TYPE_MAP[typeId];
  node.dataset.type = typeId;
  node.style.setProperty('--tile-tint', meta.tint);
  node.style.setProperty('--tile-tint-dark', meta.tintDark);
  node.setAttribute('aria-label', `${meta.label}牌`);
  const iconEl = node.querySelector('.tile-icon');
  const labelEl = node.querySelector('.tile-label');
  if (iconEl) iconEl.textContent = meta.icon;
  if (labelEl) labelEl.textContent = meta.label;
}

/* ==================== 关卡初始化与渲染 ==================== */

function startLevel(levelNum) {
  const cfg = LEVEL_CONFIGS[levelNum] || LEVEL_CONFIGS[1];
  clearTimeout(modalTimer);
  hideModal();

  state.level = cfg.id;
  state.status = 'playing';
  state.tiles = generateSolvableTiles(cfg);
  state.dock = [];
  state.tray = [];
  state.history = [];
  state.tools = { moveOut: 1, undo: 1, shuffle: 1 };
  state.revived = false;
  state.moves = 0;
  state.clearedCount = 0;
  state.startedAt = Date.now();

  els.levelTitle.textContent = cfg.name;
  els.levelMeta.textContent = cfg.meta;
  els.leftStackHint.hidden = !cfg.hasSideStacks;
  els.rightStackHint.hidden = !cfg.hasSideStacks;

  // 清空旧 DOM
  boardTileNodes.clear();
  dockTileNodes.clear();
  els.boardTiles.innerHTML = '';
  els.dockTiles.innerHTML = '';
  els.dockFxLayer.innerHTML = '';
  els.trayTiles.innerHTML = '';
  els.fxOverlay.innerHTML = '';

  // 按层渲染牌面 DOM
  const sorted = state.tiles.slice().sort((a, b) => a.layer - b.layer || a.y - b.y || a.x - b.x);
  const frag = document.createDocumentFragment();
  for (const tile of sorted) {
    const node = createTileElement(tile);
    node.style.left = `${tile.x}px`;
    node.style.top = `${tile.y}px`;
    node.style.zIndex = String(10 + tile.layer * 20 + (tile.zone === 'board' ? 1 : 0));
    node.addEventListener('click', () => handleTileClick(tile.id));
    boardTileNodes.set(tile.id, node);
    frag.appendChild(node);
  }
  els.boardTiles.appendChild(frag);

  renderAll();
  fitBoardScale();
  return getDebugSnapshot();
}

function renderAll() {
  renderLevelPills();
  renderBoardOcclusion();
  renderTray();
  renderDock();
  renderStatsAndTools();
}

function renderLevelPills() {
  const pills = els.levelPills.querySelectorAll('.level-pill');
  pills.forEach((pill) => {
    const lv = Number(pill.dataset.level);
    pill.classList.toggle('is-active', lv === state.level);
    pill.classList.toggle('is-cleared', state.clearedLevels.includes(lv));
  });
}

function renderBoardOcclusion() {
  let leftCount = 0;
  let rightCount = 0;

  for (const tile of state.tiles) {
    const node = boardTileNodes.get(tile.id);
    if (!node) continue;
    if (tile.location !== 'board') {
      node.style.display = 'none';
      continue;
    }

    node.style.display = 'flex';
    const covered = isTileCovered(tile);
    node.classList.toggle('is-covered', covered);
    node.dataset.covered = covered ? 'true' : 'false';
    node.tabIndex = covered ? -1 : 0;

    if (tile.zone === 'left') leftCount += 1;
    if (tile.zone === 'right') rightCount += 1;
  }

  els.leftStackCount.textContent = String(leftCount);
  els.rightStackCount.textContent = String(rightCount);
}

function renderTray() {
  els.trayShelf.classList.toggle('has-tiles', state.tray.length > 0);
  els.trayTiles.innerHTML = '';
  const frag = document.createDocumentFragment();
  for (const tileId of state.tray) {
    const tile = getTileById(tileId);
    if (!tile) continue;
    const node = createTileElement(tile);
    node.addEventListener('click', () => handleTileClick(tile.id));
    frag.appendChild(node);
  }
  els.trayTiles.appendChild(frag);
}

function renderDock() {
  const activeSet = new Set(state.dock);

  // 移除不再在卡槽中的 DOM 节点
  for (const [tileId, node] of dockTileNodes.entries()) {
    if (!activeSet.has(tileId)) {
      node.remove();
      dockTileNodes.delete(tileId);
    }
  }

  // 新增或平滑平移卡槽中的牌
  state.dock.forEach((tileId, slotIdx) => {
    const tile = getTileById(tileId);
    if (!tile) return;
    let node = dockTileNodes.get(tileId);
    const targetX = slotIdx * DOCK_SLOT_STEP;
    if (!node) {
      node = createTileElement(tile);
      node.style.transform = `translateX(${targetX}px)`;
      els.dockTiles.appendChild(node);
      dockTileNodes.set(tileId, node);
    } else {
      node.style.transform = `translateX(${targetX}px)`;
    }
  });

  const count = state.dock.length;
  els.dockBadge.textContent = `${count} / ${DOCK_CAPACITY}`;
  els.dockBadge.classList.toggle('is-danger', count >= 6);
  els.dockWood.classList.toggle('is-warning', count === 5);
  els.dockWood.classList.toggle('is-danger', count >= 6);
}

function renderStatsAndTools() {
  const remaining = state.tiles.length - state.clearedCount;
  els.remainingCount.textContent = String(remaining);

  const playing = state.status === 'playing';
  const boardRemain = state.tiles.filter((t) => t.location === 'board').length;

  els.countMoveOut.textContent = state.tools.moveOut > 0 ? String(state.tools.moveOut) : '已用';
  els.countUndo.textContent = state.tools.undo > 0 ? String(state.tools.undo) : '已用';
  els.countShuffle.textContent = state.tools.shuffle > 0 ? String(state.tools.shuffle) : '已用';

  els.toolMoveOut.disabled = !playing || state.tools.moveOut <= 0 || state.dock.length === 0;
  els.toolUndo.disabled = !playing || state.tools.undo <= 0 || state.history.length === 0;
  els.toolShuffle.disabled = !playing || state.tools.shuffle <= 0 || boardRemain < 2;
}

/* ==================== 飞行与三消粒子特效 ==================== */

function getDockSlotRect(slotIdx) {
  const dockRect = els.dockTiles.getBoundingClientRect();
  return {
    left: dockRect.left + slotIdx * DOCK_SLOT_STEP,
    top: dockRect.top,
    width: TILE_W,
    height: 67,
  };
}

function animateTileFlight(tile, fromRect, toRect) {
  if (!fromRect || !toRect || fromRect.width === 0 || toRect.width === 0) return;
  const ghost = createTileElement(tile);
  ghost.classList.add('flying-tile');
  ghost.style.width = `${fromRect.width}px`;
  ghost.style.height = `${fromRect.height}px`;
  ghost.style.transform = `translate3d(${fromRect.left}px, ${fromRect.top}px, 0)`;
  els.fxOverlay.appendChild(ghost);

  const scaleX = toRect.width / fromRect.width;
  const scaleY = toRect.height / fromRect.height;
  const dx = toRect.left - fromRect.left;
  const dy = toRect.top - fromRect.top;

  const anim = ghost.animate(
    [
      { transform: `translate3d(${fromRect.left}px, ${fromRect.top}px, 0) scale(1)` },
      { transform: `translate3d(${fromRect.left + dx * 0.5}px, ${fromRect.top + dy * 0.5 - 24}px, 0) scale(${(1 + scaleX) * 0.52})` },
      { transform: `translate3d(${toRect.left}px, ${toRect.top}px, 0) scale(${scaleX}, ${scaleY})` },
    ],
    { duration: 185, easing: 'cubic-bezier(0.22, 1, 0.36, 1)', fill: 'forwards' }
  );
  anim.onfinish = () => ghost.remove();
}

function playMatchCelebration(matchedTiles, startSlotIdx) {
  const dockRect = els.dockTiles.getBoundingClientRect();

  // 三个匹配槽位依次弹出高亮并消散
  matchedTiles.forEach((tile, offset) => {
    const slotX = (startSlotIdx + offset) * DOCK_SLOT_STEP;
    const wrap = document.createElement('div');
    wrap.className = 'match-ghost';
    wrap.style.setProperty('--slot-x', `${slotX}px`);
    wrap.appendChild(createTileElement(tile));
    els.dockFxLayer.appendChild(wrap);
    setTimeout(() => wrap.remove(), 330);
  });

  // 居中绽放清脆光环与星点粒子
  const centerX = dockRect.left + (startSlotIdx + 1) * DOCK_SLOT_STEP + TILE_W / 2;
  const centerY = dockRect.top + 32;

  const ring = document.createElement('div');
  ring.className = 'fx-ring';
  ring.style.left = `${centerX}px`;
  ring.style.top = `${centerY}px`;
  els.fxOverlay.appendChild(ring);
  setTimeout(() => ring.remove(), 400);

  const colors = ['#59b86c', '#f4c64e', '#ff8e5c', '#6ec1e4', '#fff6d1'];
  for (let i = 0; i < 14; i++) {
    const dot = document.createElement('div');
    dot.className = 'fx-particle';
    dot.style.left = `${centerX}px`;
    dot.style.top = `${centerY}px`;
    dot.style.background = colors[i % colors.length];
    els.fxOverlay.appendChild(dot);

    const angle = (Math.PI * 2 * i) / 14 + (Math.random() - 0.5) * 0.3;
    const dist = 34 + Math.random() * 44;
    const tx = Math.cos(angle) * dist;
    const ty = Math.sin(angle) * dist - 14;

    const anim = dot.animate(
      [
        { transform: 'translate(-50%, -50%) scale(1.1)', opacity: 1 },
        { transform: `translate(calc(-50% + ${tx}px), calc(-50% + ${ty}px)) scale(0.2)`, opacity: 0 },
      ],
      { duration: 420 + Math.random() * 140, easing: 'cubic-bezier(0.16, 1, 0.3, 1)', fill: 'forwards' }
    );
    anim.onfinish = () => dot.remove();
  }
}

/* ==================== 核心选牌与消除 ==================== */

function handleTileClick(tileId) {
  pickTile(tileId);
}

function pickTile(tileIdOrObj) {
  const tileId = typeof tileIdOrObj === 'object' && tileIdOrObj !== null ? tileIdOrObj.id : Number(tileIdOrObj);
  const tile = getTileById(tileId);

  if (state.status !== 'playing') {
    return { ok: false, reason: 'not_playing', status: state.status };
  }
  if (!tile) {
    return { ok: false, reason: 'not_found', status: state.status };
  }
  if (tile.location !== 'board' && tile.location !== 'tray') {
    return { ok: false, reason: 'invalid_location', status: state.status };
  }
  if (tile.location === 'board' && isTileCovered(tile)) {
    return { ok: false, reason: 'covered', status: state.status };
  }
  if (state.dock.length >= DOCK_CAPACITY) {
    return { ok: false, reason: 'dock_full', status: state.status };
  }

  // 记录来源坐标用于飞入动画
  const fromLocation = tile.location;
  let fromRect = null;
  if (fromLocation === 'board') {
    const srcNode = boardTileNodes.get(tile.id);
    if (srcNode) fromRect = srcNode.getBoundingClientRect();
  } else if (fromLocation === 'tray') {
    const srcNode = els.trayTiles.querySelector(`[data-tile-id="${tile.id}"]`);
    if (srcNode) fromRect = srcNode.getBoundingClientRect();
    const trayIdx = state.tray.indexOf(tile.id);
    if (trayIdx !== -1) state.tray.splice(trayIdx, 1);
  }

  // 计算卡槽自动归类插入位置（紧挨同图案最后一张）
  let insertIdx = state.dock.length;
  for (let i = state.dock.length - 1; i >= 0; i--) {
    const existing = getTileById(state.dock[i]);
    if (existing && existing.typeId === tile.typeId) {
      insertIdx = i + 1;
      break;
    }
  }

  tile.location = 'dock';
  state.dock.splice(insertIdx, 0, tile.id);
  state.history.push({ tileId: tile.id, fromLocation });
  state.moves += 1;

  // 检查是否凑齐三连
  const sameIndices = [];
  for (let i = 0; i < state.dock.length; i++) {
    if (getTileById(state.dock[i]).typeId === tile.typeId) {
      sameIndices.push(i);
    }
  }

  let matched = false;
  if (sameIndices.length >= 3) {
    matched = true;
    const startSlot = sameIndices[0];
    const matchedIds = state.dock.splice(startSlot, 3);
    const matchedSet = new Set(matchedIds);
    const matchedTiles = matchedIds.map((id) => {
      const t = getTileById(id);
      t.location = 'cleared';
      return t;
    });
    state.history = state.history.filter((entry) => !matchedSet.has(entry.tileId));
    state.clearedCount += 3;

    renderAll();
    sound.playMatch();
    playMatchCelebration(matchedTiles, startSlot);

    if (state.clearedCount >= state.tiles.length) {
      state.status = 'won';
      saveClearedLevel(state.level);
      renderAll();
      sound.playWin();
      modalTimer = setTimeout(() => showWinModal(), 360);
    }
  } else {
    const targetRect = getDockSlotRect(insertIdx);
    renderAll();
    sound.playPick();

    // 飞入动画期间短暂隐藏落点真牌，落地后无缝显示
    const landedNode = dockTileNodes.get(tile.id);
    if (landedNode && fromRect && fromRect.width > 0) {
      landedNode.style.opacity = '0';
      animateTileFlight(tile, fromRect, targetRect);
      setTimeout(() => {
        if (landedNode.isConnected) landedNode.style.opacity = '1';
      }, 175);
    }

    if (state.dock.length >= DOCK_CAPACITY) {
      state.status = 'lost';
      renderStatsAndTools();
      sound.playLose();
      modalTimer = setTimeout(() => showLoseModal(), 280);
    }
  }

  return { ok: true, matched, status: state.status };
}

/* ==================== 三大经典道具 ==================== */

function useTool(rawName) {
  const alias = {
    moveOut: 'moveOut',
    move: 'moveOut',
    out: 'moveOut',
    undo: 'undo',
    shuffle: 'shuffle',
  };
  const toolName = alias[rawName];
  if (!toolName) return { ok: false, reason: 'unknown_tool' };
  if (state.status !== 'playing') return { ok: false, reason: 'not_playing' };
  if (state.tools[toolName] <= 0) return { ok: false, reason: 'no_charges' };

  if (toolName === 'moveOut') {
    if (state.dock.length === 0) return { ok: false, reason: 'dock_empty' };
    const count = Math.min(3, state.dock.length);
    const movedIds = state.dock.splice(0, count);
    const movedSet = new Set(movedIds);
    for (const id of movedIds) {
      const tile = getTileById(id);
      tile.location = 'tray';
      state.tray.push(id);
    }
    state.history = state.history.filter((entry) => !movedSet.has(entry.tileId));
    state.tools.moveOut -= 1;
    sound.playMoveOut();
    renderAll();
    showToast(`已将前 ${count} 张牌移入暂存区`);
    return { ok: true, moved: count };
  }

  if (toolName === 'undo') {
    if (state.history.length === 0) return { ok: false, reason: 'nothing_to_undo' };
    const last = state.history.pop();
    const dockIdx = state.dock.indexOf(last.tileId);
    if (dockIdx === -1) return { ok: false, reason: 'tile_not_in_dock' };

    state.dock.splice(dockIdx, 1);
    const tile = getTileById(last.tileId);
    if (last.fromLocation === 'tray') {
      tile.location = 'tray';
      state.tray.push(tile.id);
    } else {
      tile.location = 'board';
    }
    state.tools.undo -= 1;
    sound.playUndo();
    renderAll();
    showToast('已撤回上一步选牌');
    return { ok: true, tileId: tile.id };
  }

  if (toolName === 'shuffle') {
    const boardTiles = state.tiles.filter((t) => t.location === 'board');
    if (boardTiles.length < 2) return { ok: false, reason: 'too_few_tiles' };

    const originalTypes = boardTiles.map((t) => t.typeId);
    const distinctCount = new Set(originalTypes).size;
    const nextTypes = originalTypes.slice();

    for (let attempt = 0; attempt < 6; attempt++) {
      shuffleInPlace(nextTypes);
      if (distinctCount < 2 || nextTypes.some((t, i) => t !== originalTypes[i])) {
        break;
      }
    }

    boardTiles.forEach((tile, i) => {
      tile.typeId = nextTypes[i];
      const node = boardTileNodes.get(tile.id);
      if (node) {
        updateTileNodeAppearance(node, tile.typeId);
        node.classList.remove('is-shuffling');
        void node.offsetWidth;
        node.classList.add('is-shuffling');
      }
    });

    state.tools.shuffle -= 1;
    sound.playShuffle();
    renderStatsAndTools();
    showToast('已重新洗匀牌桌剩余牌面');
    return { ok: true, shuffled: boardTiles.length };
  }

  return { ok: false, reason: 'unhandled' };
}

function reviveCurrentGame() {
  if (state.status !== 'lost' || state.revived || state.dock.length === 0) return;
  hideModal();
  const count = Math.min(3, state.dock.length);
  const movedIds = state.dock.splice(0, count);
  const movedSet = new Set(movedIds);
  for (const id of movedIds) {
    const tile = getTileById(id);
    tile.location = 'tray';
    state.tray.push(id);
  }
  state.history = state.history.filter((entry) => !movedSet.has(entry.tileId));
  state.revived = true;
  state.status = 'playing';
  sound.playMoveOut();
  renderAll();
  showToast('复活成功！已腾出 3 个卡槽');
}

/* ==================== 弹窗与提示 ==================== */

function formatElapsed(ms) {
  const sec = Math.max(1, Math.round(ms / 1000));
  const m = String(Math.floor(sec / 60)).padStart(2, '0');
  const s = String(sec % 60).padStart(2, '0');
  return `${m}:${s}`;
}

function updateModalMetrics() {
  els.metricTime.textContent = formatElapsed(Date.now() - state.startedAt);
  els.metricMoves.textContent = String(state.moves);
  els.metricCleared.textContent = `${Math.floor(state.clearedCount / 3)} 组`;
}

function showWinModal() {
  updateModalMetrics();
  const isFinal = state.level >= 3;
  els.modalEmblem.textContent = isFinal ? '🏆' : '🎉';
  els.modalTitle.textContent = isFinal ? '全部通关！准时下班' : `第 ${state.level} 关通关`;
  els.modalDesc.textContent = isFinal
    ? '三关全部打通，发版稳如磐石，咖啡和摸鱼都属于你。'
    : state.level === 1
      ? '热身完成，手感已热！准备好进入正式加班了吗？'
      : '漂亮！连左右盲盒都清得干干净净，只剩终极发版关了。';

  els.modalActions.innerHTML = '';
  if (!isFinal) {
    const nextBtn = document.createElement('button');
    nextBtn.type = 'button';
    nextBtn.className = 'modal-btn primary';
    nextBtn.textContent = `进入第 ${state.level + 1} 关`;
    nextBtn.addEventListener('click', () => startLevel(state.level + 1));
    els.modalActions.appendChild(nextBtn);
  }

  const replayBtn = document.createElement('button');
  replayBtn.type = 'button';
  replayBtn.className = isFinal ? 'modal-btn primary' : 'modal-btn';
  replayBtn.textContent = isFinal ? '再挑战一次第 3 关' : '再玩一次本关';
  replayBtn.addEventListener('click', () => startLevel(state.level));
  els.modalActions.appendChild(replayBtn);

  if (isFinal) {
    const backBtn = document.createElement('button');
    backBtn.type = 'button';
    backBtn.className = 'modal-btn';
    backBtn.textContent = '回到第 1 关热身';
    backBtn.addEventListener('click', () => startLevel(1));
    els.modalActions.appendChild(backBtn);
  }

  els.modalBackdrop.hidden = false;
}

function showLoseModal() {
  updateModalMetrics();
  els.modalEmblem.textContent = '🐑';
  els.modalTitle.textContent = '卡槽满啦';
  els.modalDesc.textContent = state.revived
    ? '7 个卡槽已经塞满，差一点就消掉了，换个顺序再来一局！'
    : '7 个卡槽已经塞满，可以直接复活移出 3 张牌继续，或重开本关。';

  els.modalActions.innerHTML = '';

  if (!state.revived) {
    const reviveBtn = document.createElement('button');
    reviveBtn.type = 'button';
    reviveBtn.className = 'modal-btn primary';
    reviveBtn.textContent = '原地复活（移出 3 张）';
    reviveBtn.addEventListener('click', reviveCurrentGame);
    els.modalActions.appendChild(reviveBtn);
  }

  const retryBtn = document.createElement('button');
  retryBtn.type = 'button';
  retryBtn.className = state.revived ? 'modal-btn primary' : 'modal-btn';
  retryBtn.textContent = '再来一局';
  retryBtn.addEventListener('click', () => startLevel(state.level));
  els.modalActions.appendChild(retryBtn);

  els.modalBackdrop.hidden = false;
}

function hideModal() {
  els.modalBackdrop.hidden = true;
}

function showToast(msg) {
  els.toast.textContent = msg;
  els.toast.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    els.toast.hidden = true;
  }, 1900);
}

/* ==================== 主题、缩放与事件绑定 ==================== */

function initTheme() {
  let saved = null;
  try {
    saved = localStorage.getItem(STORAGE_THEME_KEY);
  } catch {
    saved = null;
  }
  const initial = saved === 'dark' ? 'dark' : 'light';
  applyTheme(initial, false);
}

function applyTheme(theme, persist = true) {
  document.documentElement.dataset.theme = theme;
  els.themeBtn.setAttribute('aria-pressed', String(theme === 'dark'));
  if (persist) {
    try {
      localStorage.setItem(STORAGE_THEME_KEY, theme);
    } catch {
      // 忽略异常
    }
  }
}

function fitBoardScale() {
  const rect = els.boardViewport.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) return;
  const scaleX = (rect.width - 8) / BOARD_W;
  const scaleY = (rect.height - 4) / BOARD_H;
  const scale = Math.max(0.5, Math.min(scaleX, scaleY, 1.24));
  els.boardStage.style.transform = `scale(${scale.toFixed(4)})`;
}

function bindEvents() {
  els.levelPills.addEventListener('click', (e) => {
    const btn = e.target.closest('.level-pill');
    if (!btn) return;
    const lv = Number(btn.dataset.level);
    if (LEVEL_CONFIGS[lv]) startLevel(lv);
  });

  els.soundBtn.addEventListener('click', () => {
    sound.enabled = !sound.enabled;
    els.soundBtn.textContent = sound.enabled ? '🔊' : '🔇';
    els.soundBtn.setAttribute('aria-pressed', String(sound.enabled));
    if (sound.enabled) sound.playPick();
  });

  els.themeBtn.addEventListener('click', () => {
    const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
    applyTheme(next, true);
  });

  els.toolMoveOut.addEventListener('click', () => useTool('moveOut'));
  els.toolUndo.addEventListener('click', () => useTool('undo'));
  els.toolShuffle.addEventListener('click', () => useTool('shuffle'));
  els.restartBtn.addEventListener('click', () => startLevel(state.level));

  if (typeof ResizeObserver !== 'undefined') {
    const observer = new ResizeObserver(() => fitBoardScale());
    observer.observe(els.boardViewport);
  }
  window.addEventListener('resize', fitBoardScale);
}

/* ==================== 自动化测试调试桥 ==================== */

function getDebugSnapshot() {
  return {
    level: state.level,
    status: state.status,
    moves: state.moves,
    clearedCount: state.clearedCount,
    remainingCount: state.tiles.length - state.clearedCount,
    revived: state.revived,
    dock: state.dock.slice(),
    tray: state.tray.slice(),
    tools: { ...state.tools },
    tiles: state.tiles.map((t) => ({
      ...t,
      covered: isTileCovered(t),
    })),
  };
}

if (typeof window !== 'undefined') {
  window.__sheepDebug = {
    get state() {
      return getDebugSnapshot();
    },
    startLevel: (lv) => startLevel(lv),
    pickTile: (id) => pickTile(id),
    useTool: (name) => useTool(name),
  };
}

/* ==================== 启动 ==================== */

initTheme();
bindEvents();
startLevel(1);
