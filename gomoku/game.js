const SIZE = 15;
const COLS = 'ABCDEFGHIJKLMNO';
const STARS = [
  [3, 3],
  [3, 11],
  [7, 7],
  [11, 3],
  [11, 11]
];
const DIRS = [
  [0, 1],
  [1, 0],
  [1, 1],
  [1, -1]
];

const isPoster = new URLSearchParams(location.search).get('poster') === '1';
if (isPoster) document.body.classList.add('is-poster');

// DOM 元素
const canvas = document.getElementById('boardCanvas');
const ctx = canvas.getContext('2d');
const turnBanner = document.getElementById('turnBanner');
const turnStone = document.getElementById('turnStone');
const statusTitle = document.getElementById('statusTitle');
const statusSub = document.getElementById('statusSub');
const blackWinsEl = document.getElementById('blackWins');
const whiteWinsEl = document.getElementById('whiteWins');
const moveCountEl = document.getElementById('moveCount');
const diffRow = document.getElementById('diffRow');
const sideRow = document.getElementById('sideRow');
const restartBtn = document.getElementById('restartBtn');
const undoBtn = document.getElementById('undoBtn');
const hintBtn = document.getElementById('hintBtn');
const soundBtn = document.getElementById('soundBtn');
const themeBtn = document.getElementById('themeBtn');
const showNumsToggle = document.getElementById('showNumsToggle');

// 状态
const state = {
  board: createEmptyBoard(),
  history: [], // { r, c, stone }
  turn: 1, // 1=黑 2=白
  mode: 'ai', // 'ai' | 'pvp'
  difficulty: 'normal', // 'easy' | 'normal' | 'hard'
  humanStone: 1,
  gameOver: false,
  winner: 0, // 0=none, 1=black, 2=white, 3=draw
  winLine: [],
  hoverCell: null,
  hintCell: null,
  aiThinking: false,
  soundOn: true,
  showNumbers: false,
  scores: loadScores(),
  lastAnim: null // { r, c, start }
};

let aiTimer = null;
let boardMetrics = { cssSize: 650, pad: 44, step: 40 };
let woodCacheCanvas = null;
let audioCtx = null;

function createEmptyBoard() {
  return Array.from({ length: SIZE }, () => new Uint8Array(SIZE));
}

function loadScores() {
  try {
    const raw = JSON.parse(localStorage.getItem('downdawn_gomoku_scores') || '{}');
    return { black: Number(raw.black) || 0, white: Number(raw.white) || 0 };
  } catch {
    return { black: 0, white: 0 };
  }
}

function saveScores() {
  try {
    localStorage.setItem('downdawn_gomoku_scores', JSON.stringify(state.scores));
  } catch {}
}

function coordLabel(r, c) {
  return `${COLS[c]}${SIZE - r}`;
}

// 合成实木落子声（零外部音频资源）
function playWoodClack(isWin = false) {
  if (!state.soundOn || isPoster) return;
  try {
    if (!audioCtx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      audioCtx = new AC();
    }
    if (audioCtx.state === 'suspended') audioCtx.resume();
    const now = audioCtx.currentTime;

    // 短促棋子敲木板脉冲
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(isWin ? 540 : 420, now);
    osc.frequency.exponentialRampToValueAtTime(110, now + 0.055);
    gain.gain.setValueAtTime(0.24, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.065);
    osc.connect(gain).connect(audioCtx.destination);
    osc.start(now);
    osc.stop(now + 0.07);

    // 高频云子清脆触感
    const bufLen = Math.floor(audioCtx.sampleRate * 0.025);
    const buf = audioCtx.createBuffer(1, bufLen, audioCtx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < bufLen; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufLen * 0.25));
    }
    const noise = audioCtx.createBufferSource();
    noise.buffer = buf;
    const filter = audioCtx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 1850;
    filter.Q.value = 2.2;
    const nGain = audioCtx.createGain();
    nGain.gain.setValueAtTime(0.22, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.025);
    noise.connect(filter).connect(nGain).connect(audioCtx.destination);
    noise.start(now);

    if (isWin) {
      [523.25, 659.25, 783.99].forEach((freq, i) => {
        const o = audioCtx.createOscillator();
        const g = audioCtx.createGain();
        o.type = 'sine';
        o.frequency.value = freq;
        const t = now + 0.08 + i * 0.09;
        g.gain.setValueAtTime(0.001, t);
        g.gain.linearRampToValueAtTime(0.11, t + 0.02);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.32);
        o.connect(g).connect(audioCtx.destination);
        o.start(t);
        o.stop(t + 0.34);
      });
    }
  } catch {}
}

// 预渲染高质感榧木棋盘底图，保证 60fps 交互丝滑
function buildWoodBoardCache() {
  const rect = canvas.getBoundingClientRect();
  const cssSize = Math.max(310, Math.round(rect.width || 650));
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(cssSize * dpr);
  canvas.height = Math.round(cssSize * dpr);

  const pad = Math.round(cssSize * 0.068);
  const step = (cssSize - pad * 2) / (SIZE - 1);
  boardMetrics = { cssSize, pad, step, dpr };

  const off = document.createElement('canvas');
  off.width = canvas.width;
  off.height = canvas.height;
  const g = off.getContext('2d');
  g.scale(dpr, dpr);

  const isDark = document.documentElement.dataset.theme === 'dark';

  // 榧木底色渐变
  const woodGrad = g.createLinearGradient(0, 0, cssSize, cssSize);
  if (isDark) {
    woodGrad.addColorStop(0, '#d8aa62');
    woodGrad.addColorStop(0.5, '#c79447');
    woodGrad.addColorStop(1, '#b57f34');
  } else {
    woodGrad.addColorStop(0, '#ebd093');
    woodGrad.addColorStop(0.5, '#dfb76c');
    woodGrad.addColorStop(1, '#ce9d4d');
  }
  g.fillStyle = woodGrad;
  g.fillRect(0, 0, cssSize, cssSize);

  // 自然微弯木纹（确定性伪随机，避免刷新闪烁）
  let seed = 4219;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let i = 0; i < 46; i++) {
    const y = (i / 46) * cssSize + rand() * 8;
    const amp = 1.6 + rand() * 3.2;
    const light = i % 2 === 0;
    g.beginPath();
    g.moveTo(0, y);
    g.bezierCurveTo(
      cssSize * 0.33,
      y + (rand() - 0.5) * amp * 2,
      cssSize * 0.66,
      y + (rand() - 0.5) * amp * 2,
      cssSize,
      y + (rand() - 0.5) * amp
    );
    g.strokeStyle = light ? 'rgba(255, 240, 200, 0.17)' : 'rgba(138, 90, 26, 0.14)';
    g.lineWidth = 0.8 + rand() * 1.4;
    g.stroke();
  }

  // 微妙内高光边
  g.strokeStyle = 'rgba(255, 243, 214, 0.45)';
  g.lineWidth = 2;
  g.strokeRect(1, 1, cssSize - 2, cssSize - 2);

  // 十五路墨线网格
  const end = pad + (SIZE - 1) * step;
  for (let i = 0; i < SIZE; i++) {
    const pos = Math.round(pad + i * step) + 0.5;
    const isOuter = i === 0 || i === SIZE - 1;
    g.strokeStyle = isOuter ? 'rgba(56, 36, 12, 0.88)' : 'rgba(72, 47, 18, 0.72)';
    g.lineWidth = isOuter ? 1.8 : 1;

    g.beginPath();
    g.moveTo(pad, pos);
    g.lineTo(end, pos);
    g.stroke();

    g.beginPath();
    g.moveTo(pos, pad);
    g.lineTo(pos, end);
    g.stroke();
  }

  // 天元与星位
  g.fillStyle = '#3c260d';
  const starR = Math.max(3, step * 0.095);
  for (const [r, c] of STARS) {
    g.beginPath();
    g.arc(pad + c * step, pad + r * step, starR, 0, Math.PI * 2);
    g.fill();
  }

  // 木缘刻度坐标（低对比不抢戏）
  const fontSize = Math.max(9.5, Math.min(11.5, cssSize * 0.017));
  g.font = `600 ${fontSize}px "JetBrains Mono", monospace`;
  g.fillStyle = 'rgba(84, 56, 22, 0.62)';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  for (let i = 0; i < SIZE; i++) {
    const x = pad + i * step;
    const y = pad + i * step;
    g.fillText(COLS[i], x, pad * 0.44);
    g.fillText(COLS[i], x, cssSize - pad * 0.44);
    const num = String(SIZE - i);
    g.fillText(num, pad * 0.44, y);
    g.fillText(num, cssSize - pad * 0.44, y);
  }

  woodCacheCanvas = off;
}

function drawStone(cx, cy, radius, stone, alpha = 1, scale = 1) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(cx, cy);
  ctx.scale(scale, scale);

  // 柔和棋子投影
  ctx.beginPath();
  ctx.arc(radius * 0.13, radius * 0.19, radius * 1.01, 0, Math.PI * 2);
  ctx.fillStyle = stone === 1 ? 'rgba(34, 21, 6, 0.36)' : 'rgba(34, 21, 6, 0.28)';
  ctx.fill();

  // 棋子本体渐变
  const grad = ctx.createRadialGradient(
    -radius * 0.32,
    -radius * 0.34,
    radius * 0.08,
    0,
    0,
    radius * 1.04
  );
  if (stone === 1) {
    grad.addColorStop(0, '#5a6372');
    grad.addColorStop(0.38, '#1e222a');
    grad.addColorStop(1, '#080a0d');
  } else {
    grad.addColorStop(0, '#ffffff');
    grad.addColorStop(0.68, '#f1eee7');
    grad.addColorStop(1, '#c7c1b3');
  }

  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, Math.PI * 2);
  ctx.fillStyle = grad;
  ctx.fill();

  if (stone === 2) {
    ctx.strokeStyle = 'rgba(130, 118, 96, 0.35)';
    ctx.lineWidth = 0.8;
    ctx.stroke();
  }

  // 云子/蛤碁石左上高光点
  ctx.beginPath();
  ctx.ellipse(-radius * 0.3, -radius * 0.32, radius * 0.26, radius * 0.14, -0.6, 0, Math.PI * 2);
  ctx.fillStyle = stone === 1 ? 'rgba(255, 255, 255, 0.2)' : 'rgba(255, 255, 255, 0.72)';
  ctx.fill();

  ctx.restore();
}

function render(now = performance.now()) {
  if (!woodCacheCanvas) buildWoodBoardCache();
  const { cssSize, pad, step, dpr } = boardMetrics;

  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(woodCacheCanvas, 0, 0);
  ctx.scale(dpr, dpr);

  const stoneR = step * 0.435;
  let needNextFrame = false;

  // 悬停落点预览
  if (
    !state.gameOver &&
    !state.aiThinking &&
    state.hoverCell &&
    state.board[state.hoverCell.r][state.hoverCell.c] === 0
  ) {
    const hx = pad + state.hoverCell.c * step;
    const hy = pad + state.hoverCell.r * step;
    drawStone(hx, hy, stoneR, state.turn, 0.38, 1);
  }

  // 支招提示脉冲环
  if (state.hintCell && !state.gameOver && state.board[state.hintCell.r][state.hintCell.c] === 0) {
    const hx = pad + state.hintCell.c * step;
    const hy = pad + state.hintCell.r * step;
    const pulse = 0.88 + 0.14 * Math.sin(now * 0.007);
    ctx.save();
    ctx.beginPath();
    ctx.arc(hx, hy, stoneR * 0.92 * pulse, 0, Math.PI * 2);
    ctx.strokeStyle = '#245b49';
    ctx.lineWidth = 2.4;
    ctx.setLineDash([5, 4]);
    ctx.stroke();
    ctx.restore();
    needNextFrame = true;
  }

  // 获胜五连珠金红连接线（棋子底层）
  if (state.winLine.length >= 5) {
    const sorted = [...state.winLine].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const p1 = sorted[0];
    const p2 = sorted[sorted.length - 1];
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(pad + p1[1] * step, pad + p1[0] * step);
    ctx.lineTo(pad + p2[1] * step, pad + p2[0] * step);
    ctx.strokeStyle = 'rgba(201, 59, 43, 0.78)';
    ctx.lineWidth = Math.max(5, step * 0.16);
    ctx.lineCap = 'round';
    ctx.stroke();
    ctx.restore();
  }

  const winSet = new Set(state.winLine.map(([r, c]) => `${r},${c}`));
  const moveIndexMap = new Map();
  state.history.forEach((m, idx) => moveIndexMap.set(`${m.r},${m.c}`, idx + 1));
  const lastMove = state.history[state.history.length - 1];

  // 绘制全部棋子
  for (let r = 0; r < SIZE; r++) {
    for (let c = 0; c < SIZE; c++) {
      const stone = state.board[r][c];
      if (!stone) continue;
      const cx = pad + c * step;
      const cy = pad + r * step;

      let scale = 1;
      if (state.lastAnim && state.lastAnim.r === r && state.lastAnim.c === c) {
        const t = Math.min(1, (now - state.lastAnim.start) / 140);
        if (t < 1) {
          scale = 0.82 + 0.18 * (1 - Math.pow(1 - t, 3));
          needNextFrame = true;
        } else {
          state.lastAnim = null;
        }
      }

      drawStone(cx, cy, stoneR, stone, 1, scale);

      if (winSet.has(`${r},${c}`)) {
        ctx.beginPath();
        ctx.arc(cx, cy, stoneR + 2, 0, Math.PI * 2);
        ctx.strokeStyle = '#e2a322';
        ctx.lineWidth = 2.2;
        ctx.stroke();
      }

      if (state.showNumbers) {
        const num = moveIndexMap.get(`${r},${c}`);
        ctx.font = `600 ${Math.max(9.5, Math.round(step * 0.31))}px "JetBrains Mono", monospace`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = stone === 1 ? '#f4f6f5' : '#1b201e';
        ctx.fillText(String(num), cx, cy + 0.5);
      } else if (lastMove && lastMove.r === r && lastMove.c === c) {
        // 朱红末手印记
        ctx.beginPath();
        ctx.arc(cx, cy, Math.max(3.6, stoneR * 0.25), 0, Math.PI * 2);
        ctx.fillStyle = '#d93829';
        ctx.fill();
        ctx.strokeStyle = stone === 1 ? 'rgba(255,255,255,0.75)' : '#ffffff';
        ctx.lineWidth = 1.4;
        ctx.stroke();
      }
    }
  }

  ctx.restore();
  if (needNextFrame) requestAnimationFrame(render);
}

// 胜负判定
function findWinLine(board, r, c, stone) {
  for (const [dr, dc] of DIRS) {
    const line = [[r, c]];
    for (const sign of [-1, 1]) {
      let nr = r + dr * sign;
      let nc = c + dc * sign;
      while (nr >= 0 && nr < SIZE && nc >= 0 && nc < SIZE && board[nr][nc] === stone) {
        line.push([nr, nc]);
        nr += dr * sign;
        nc += dc * sign;
      }
    }
    if (line.length >= 5) return line;
  }
  return null;
}

// ================== 纯前端智能五子棋 AI（Alpha-Beta + 棋型估值） ==================

function evalLinePattern(count, openEnds) {
  if (count >= 5) return 100000;
  if (openEnds === 0) return 0;
  if (count === 4) return openEnds === 2 ? 16000 : 2800;
  if (count === 3) return openEnds === 2 ? 2200 : 320;
  if (count === 2) return openEnds === 2 ? 280 : 45;
  return openEnds === 2 ? 20 : 5;
}

// 评估单点落子对某一方的局部战术分（用于快速排序候选点与休闲/启发模式）
function scorePoint(board, r, c, stone) {
  let total = 0;
  let liveThrees = 0;
  let rushFours = 0;

  for (const [dr, dc] of DIRS) {
    let cnt = 1;
    let open = 0;

    let nr = r + dr;
    let nc = c + dc;
    while (nr >= 0 && nr < SIZE && nc >= 0 && nc < SIZE && board[nr][nc] === stone) {
      cnt++;
      nr += dr;
      nc += dc;
    }
    if (nr >= 0 && nr < SIZE && nc >= 0 && nc < SIZE && board[nr][nc] === 0) open++;

    nr = r - dr;
    nc = c - dc;
    while (nr >= 0 && nr < SIZE && nc >= 0 && nc < SIZE && board[nr][nc] === stone) {
      cnt++;
      nr -= dr;
      nc -= dc;
    }
    if (nr >= 0 && nr < SIZE && nc >= 0 && nc < SIZE && board[nr][nc] === 0) open++;

    total += evalLinePattern(cnt, open);
    if (cnt === 3 && open === 2) liveThrees++;
    if (cnt === 4 && open >= 1) rushFours++;
  }

  if (rushFours >= 2) total += 14000;
  if (rushFours >= 1 && liveThrees >= 1) total += 11000;
  if (liveThrees >= 2) total += 7500;
  // 中心引力微调
  const centerDist = Math.abs(r - 7) + Math.abs(c - 7);
  return total + (14 - centerDist) * 1.5;
}

// 扫描全盘对某方总分
function evaluateSide(board, stone) {
  let score = 0;
  for (let r = 0; r < SIZE; r++) {
    for (let c = 0; c < SIZE; c++) {
      if (board[r][c] !== stone) continue;
      for (const [dr, dc] of DIRS) {
        const pr = r - dr;
        const pc = c - dc;
        if (pr >= 0 && pr < SIZE && pc >= 0 && pc < SIZE && board[pr][pc] === stone) continue;
        let cnt = 0;
        let nr = r;
        let nc = c;
        while (nr >= 0 && nr < SIZE && nc >= 0 && nc < SIZE && board[nr][nc] === stone) {
          cnt++;
          nr += dr;
          nc += dc;
        }
        let open = 0;
        if (pr >= 0 && pr < SIZE && pc >= 0 && pc < SIZE && board[pr][pc] === 0) open++;
        if (nr >= 0 && nr < SIZE && nc >= 0 && nc < SIZE && board[nr][nc] === 0) open++;
        score += evalLinePattern(cnt, open);
      }
    }
  }
  return score;
}

function evaluateBoard(board, aiStone) {
  const oppStone = aiStone === 1 ? 2 : 1;
  return evaluateSide(board, aiStone) - evaluateSide(board, oppStone) * 1.12;
}

function getCandidates(board, stone, limit = 14) {
  const opp = stone === 1 ? 2 : 1;
  const seen = new Uint8Array(SIZE * SIZE);
  const list = [];
  let hasAny = false;

  for (let r = 0; r < SIZE; r++) {
    for (let c = 0; c < SIZE; c++) {
      if (!board[r][c]) continue;
      hasAny = true;
      for (let dr = -2; dr <= 2; dr++) {
        for (let dc = -2; dc <= 2; dc++) {
          const nr = r + dr;
          const nc = c + dc;
          if (nr < 0 || nr >= SIZE || nc < 0 || nc >= SIZE) continue;
          if (board[nr][nc] !== 0) continue;
          const idx = nr * SIZE + nc;
          if (seen[idx]) continue;
          seen[idx] = 1;
          const atk = scorePoint(board, nr, nc, stone);
          const def = scorePoint(board, nr, nc, opp);
          list.push({ r: nr, c: nc, score: Math.max(atk, def * 0.96) + Math.min(atk, def) * 0.35, atk, def });
        }
      }
    }
  }

  if (!hasAny) return [{ r: 7, c: 7, score: 100, atk: 100, def: 0 }];
  list.sort((a, b) => b.score - a.score);
  return list.slice(0, limit);
}

function computeEasyMove(board, aiStone) {
  const oppStone = aiStone === 1 ? 2 : 1;
  const cands = getCandidates(board, aiStone, 24);
  if (cands.length === 1) return { r: cands[0].r, c: cands[0].c };

  // 自己已经四连时直接成五
  for (const m of cands) {
    if (m.atk >= 100000) return { r: m.r, c: m.c };
  }
  // 玩家已经四连时大概率会堵（保留约 20% 走神失误，避免过于铁壁）
  for (const m of cands) {
    if (m.def >= 100000 && Math.random() < 0.8) return { r: m.r, c: m.c };
  }

  // 休闲陪练：只在现有棋子紧邻 1 格内落子，凭简单感觉连子，不刻意算活三和双杀
  const near = [];
  for (let r = 0; r < SIZE; r++) {
    for (let c = 0; c < SIZE; c++) {
      if (board[r][c] !== 0) continue;
      let ownAdj = 0;
      let oppAdj = 0;
      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          if (dr === 0 && dc === 0) continue;
          const nr = r + dr;
          const nc = c + dc;
          if (nr < 0 || nr >= SIZE || nc < 0 || nc >= SIZE) continue;
          if (board[nr][nc] === aiStone) ownAdj++;
          else if (board[nr][nc] === oppStone) oppAdj++;
        }
      }
      if (ownAdj + oppAdj === 0) continue;
      const centerBonus = (14 - (Math.abs(r - 7) + Math.abs(c - 7))) * 0.6;
      const casualScore = ownAdj * 14 + oppAdj * 7 + centerBonus + Math.random() * 28;
      near.push({ r, c, casualScore });
    }
  }
  if (!near.length) return { r: cands[0].r, c: cands[0].c };
  near.sort((a, b) => b.casualScore - a.casualScore);
  const pool = near.slice(0, Math.min(5, near.length));
  const pick = pool[Math.floor(Math.random() * pool.length)];
  return { r: pick.r, c: pick.c };
}

function computeBestMove(board, aiStone, difficulty = 'normal') {
  if (difficulty === 'easy') {
    return computeEasyMove(board, aiStone);
  }

  const oppStone = aiStone === 1 ? 2 : 1;
  const cands = getCandidates(board, aiStone, difficulty === 'hard' ? 14 : 10);
  if (cands.length === 1) return { r: cands[0].r, c: cands[0].c };

  // 1. 必胜一步直接绝杀
  for (const m of cands) {
    if (m.atk >= 100000) return { r: m.r, c: m.c };
  }
  // 2. 对手一步成五必堵
  for (const m of cands) {
    if (m.def >= 100000) return { r: m.r, c: m.c };
  }
  // 3. 我方活四直接抢攻
  for (const m of cands) {
    if (m.atk >= 15000) return { r: m.r, c: m.c };
  }

  // 进阶档：单步战术估值（会堵直三与抢攻，但给玩家留出双三/冲四活三破局空间）
  if (difficulty === 'normal') {
    for (const m of cands) {
      if (m.def >= 15000) return { r: m.r, c: m.c };
    }
    if (cands.length >= 2 && cands[0].score < 6000 && Math.random() < 0.28) {
      const idx = cands.length >= 3 && Math.random() < 0.35 ? 2 : 1;
      return { r: cands[idx].r, c: cands[idx].c };
    }
    return { r: cands[0].r, c: cands[0].c };
  }

  // 大师档：4 层 Alpha-Beta 深算
  const maxDepth = 4;
  const deadline = performance.now() + 240;
  const branchCap = 10;

  function alphaBeta(depth, alpha, beta, maximizing) {
    if (depth === 0 || performance.now() > deadline) {
      return evaluateBoard(board, aiStone);
    }
    const curStone = maximizing ? aiStone : oppStone;
    const moves = getCandidates(board, curStone, branchCap);

    if (maximizing) {
      let best = -Infinity;
      for (const m of moves) {
        board[m.r][m.c] = curStone;
        let val;
        if (findWinLine(board, m.r, m.c, curStone)) {
          val = 900000 + depth * 1000;
        } else {
          val = alphaBeta(depth - 1, alpha, beta, false);
        }
        board[m.r][m.c] = 0;
        if (val > best) best = val;
        if (best > alpha) alpha = best;
        if (beta <= alpha) break;
      }
      return best;
    } else {
      let best = Infinity;
      for (const m of moves) {
        board[m.r][m.c] = curStone;
        let val;
        if (findWinLine(board, m.r, m.c, curStone)) {
          val = -900000 - depth * 1000;
        } else {
          val = alphaBeta(depth - 1, alpha, beta, true);
        }
        board[m.r][m.c] = 0;
        if (val < best) best = val;
        if (best < beta) beta = best;
        if (beta <= alpha) break;
      }
      return best;
    }
  }

  let bestMove = cands[0];
  let bestVal = -Infinity;
  let alpha = -Infinity;
  const beta = Infinity;

  for (const m of cands.slice(0, branchCap)) {
    board[m.r][m.c] = aiStone;
    const val = alphaBeta(maxDepth - 1, alpha, beta, false);
    board[m.r][m.c] = 0;
    if (val > bestVal) {
      bestVal = val;
      bestMove = m;
    }
    if (val > alpha) alpha = val;
    if (performance.now() > deadline) break;
  }

  return { r: bestMove.r, c: bestMove.c };
}

// ================== 落子与 UI 同步 ==================

function updateHUD() {
  blackWinsEl.textContent = String(state.scores.black);
  whiteWinsEl.textContent = String(state.scores.white);
  moveCountEl.textContent = String(state.history.length);
  undoBtn.disabled = state.history.length === 0 || state.aiThinking;
  hintBtn.disabled = state.gameOver || state.aiThinking;

  diffRow.hidden = state.mode !== 'ai';
  sideRow.hidden = state.mode !== 'ai';
  turnBanner.classList.toggle('is-win', state.gameOver && state.winner !== 3);

  const last = state.history[state.history.length - 1];
  const lastText = last ? `第 ${state.history.length} 手 · 末手 ${coordLabel(last.r, last.c)}` : '第 0 手 · 天元 H8 开局推荐';

  if (state.gameOver) {
    if (state.winner === 3) {
      turnStone.className = 'stone-badge black';
      statusTitle.textContent = '满盘平局，旗鼓相当';
      statusSub.textContent = `共 ${state.history.length} 手 · 点「重开一局」再战`;
    } else {
      turnStone.className = `stone-badge ${state.winner === 1 ? 'black' : 'white'}`;
      const sideName = state.winner === 1 ? '黑方' : '白方';
      if (state.mode === 'ai') {
        statusTitle.textContent = state.winner === state.humanStone ? `${sideName}五子连珠，你赢了！` : `AI 执${sideName}获胜`;
      } else {
        statusTitle.textContent = `${sideName}五子连珠获胜！`;
      }
      statusSub.textContent = lastText;
    }
    return;
  }

  turnStone.className = `stone-badge ${state.turn === 1 ? 'black' : 'white'}`;
  if (state.aiThinking) {
    statusTitle.textContent = 'AI 思考应对中…';
    statusSub.textContent = lastText;
  } else if (state.mode === 'ai') {
    const sideName = state.humanStone === 1 ? '执黑' : '执白';
    statusTitle.textContent = `轮到你${sideName}落子`;
    statusSub.textContent = lastText;
  } else {
    statusTitle.textContent = state.turn === 1 ? '轮到黑方落子' : '轮到白方落子';
    statusSub.textContent = lastText;
  }
}

function placeStone(r, c) {
  if (state.gameOver || state.board[r][c] !== 0) return false;
  const stone = state.turn;
  state.board[r][c] = stone;
  state.history.push({ r, c, stone });
  state.hintCell = null;
  state.lastAnim = { r, c, start: performance.now() };

  const winLine = findWinLine(state.board, r, c, stone);
  if (winLine) {
    state.gameOver = true;
    state.winner = stone;
    state.winLine = winLine;
    if (stone === 1) state.scores.black++;
    else state.scores.white++;
    saveScores();
    playWoodClack(true);
  } else if (state.history.length >= SIZE * SIZE) {
    state.gameOver = true;
    state.winner = 3;
    playWoodClack(false);
  } else {
    state.turn = stone === 1 ? 2 : 1;
    playWoodClack(false);
  }

  updateHUD();
  requestAnimationFrame(render);
  return true;
}

function triggerAiMoveIfNeeded() {
  if (state.gameOver || state.mode !== 'ai') return;
  const aiStone = state.humanStone === 1 ? 2 : 1;
  if (state.turn !== aiStone) return;

  state.aiThinking = true;
  updateHUD();
  clearTimeout(aiTimer);
  aiTimer = setTimeout(() => {
    const move = computeBestMove(state.board, aiStone, state.difficulty);
    state.aiThinking = false;
    if (move) placeStone(move.r, move.c);
    else updateHUD();
  }, 210);
}

function restartGame() {
  clearTimeout(aiTimer);
  state.board = createEmptyBoard();
  state.history = [];
  state.turn = 1;
  state.gameOver = false;
  state.winner = 0;
  state.winLine = [];
  state.hintCell = null;
  state.aiThinking = false;
  state.lastAnim = null;
  updateHUD();
  requestAnimationFrame(render);
  triggerAiMoveIfNeeded();
}

function undoMove() {
  if (state.aiThinking || state.history.length === 0) return;
  const steps = state.mode === 'ai' && state.history.length >= 2 && state.turn === state.humanStone ? 2 : 1;
  for (let i = 0; i < steps; i++) {
    const last = state.history.pop();
    if (!last) break;
    state.board[last.r][last.c] = 0;
    state.turn = last.stone;
  }
  state.gameOver = false;
  state.winner = 0;
  state.winLine = [];
  state.hintCell = null;
  updateHUD();
  requestAnimationFrame(render);
  // 若执白后手悔到第 0 步，重新让 AI 落天元
  if (state.mode === 'ai' && state.history.length === 0 && state.humanStone === 2) {
    triggerAiMoveIfNeeded();
  }
}

// 棋盘坐标映射
function eventToCell(e) {
  const rect = canvas.getBoundingClientRect();
  const x = e.clientX - rect.left;
  const y = e.clientY - rect.top;
  const { pad, step } = boardMetrics;
  const c = Math.round((x - pad) / step);
  const r = Math.round((y - pad) / step);
  if (r < 0 || r >= SIZE || c < 0 || c >= SIZE) return null;
  const dx = x - (pad + c * step);
  const dy = y - (pad + r * step);
  if (Math.hypot(dx, dy) > step * 0.48) return null;
  return { r, c };
}

canvas.addEventListener('pointermove', (e) => {
  if (state.gameOver || state.aiThinking) {
    if (state.hoverCell) {
      state.hoverCell = null;
      requestAnimationFrame(render);
    }
    return;
  }
  const cell = eventToCell(e);
  const changed =
    (cell?.r ?? -1) !== (state.hoverCell?.r ?? -1) ||
    (cell?.c ?? -1) !== (state.hoverCell?.c ?? -1);
  if (changed) {
    state.hoverCell = cell;
    requestAnimationFrame(render);
  }
});

canvas.addEventListener('pointerleave', () => {
  if (state.hoverCell) {
    state.hoverCell = null;
    requestAnimationFrame(render);
  }
});

canvas.addEventListener('click', (e) => {
  if (state.gameOver || state.aiThinking) return;
  if (state.mode === 'ai' && state.turn !== state.humanStone) return;
  const cell = eventToCell(e);
  if (!cell) return;
  if (placeStone(cell.r, cell.c)) {
    triggerAiMoveIfNeeded();
  }
});

// 控件事件
document.querySelectorAll('[data-mode]').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('[data-mode]').forEach((b) => b.classList.remove('is-active'));
    btn.classList.add('is-active');
    state.mode = btn.dataset.mode;
    restartGame();
  });
});

document.querySelectorAll('[data-diff]').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('[data-diff]').forEach((b) => b.classList.remove('is-active'));
    btn.classList.add('is-active');
    state.difficulty = btn.dataset.diff;
  });
});

document.querySelectorAll('[data-side]').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('[data-side]').forEach((b) => b.classList.remove('is-active'));
    btn.classList.add('is-active');
    state.humanStone = Number(btn.dataset.side);
    restartGame();
  });
});

restartBtn.addEventListener('click', restartGame);
undoBtn.addEventListener('click', undoMove);

hintBtn.addEventListener('click', () => {
  if (state.gameOver || state.aiThinking) return;
  const best = computeBestMove(state.board, state.turn, 'hard');
  state.hintCell = best;
  requestAnimationFrame(render);
});

soundBtn.addEventListener('click', () => {
  state.soundOn = !state.soundOn;
  soundBtn.textContent = state.soundOn ? '木棋音效：开' : '木棋音效：关';
  soundBtn.setAttribute('aria-pressed', String(state.soundOn));
});

showNumsToggle.addEventListener('change', () => {
  state.showNumbers = showNumsToggle.checked;
  requestAnimationFrame(render);
});

// 主题切换（记住偏好）
function applyTheme(theme) {
  document.documentElement.dataset.theme = theme;
  themeBtn.textContent = theme === 'dark' ? '☀' : '◐';
  try {
    localStorage.setItem('downdawn_gomoku_theme', theme);
  } catch {}
  woodCacheCanvas = null;
  requestAnimationFrame(render);
}

themeBtn.addEventListener('click', () => {
  const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
  applyTheme(next);
});

// 响应窗口尺寸变化
window.addEventListener('resize', () => {
  woodCacheCanvas = null;
  requestAnimationFrame(render);
});

// 初始化
const savedTheme = (() => {
  try {
    return localStorage.getItem('downdawn_gomoku_theme');
  } catch {
    return null;
  }
})();
if (savedTheme === 'dark' || savedTheme === 'light') {
  document.documentElement.dataset.theme = savedTheme;
  themeBtn.textContent = savedTheme === 'dark' ? '☀' : '◐';
}

if (isPoster) {
  // 封面模式：摆出一盘精彩的中盘对抗定式（含黑方斜三进攻与白方封堵）
  const demoMoves = [
    [7, 7, 1], [6, 8, 2], [8, 8, 1], [6, 6, 2],
    [8, 6, 1], [8, 7, 2], [9, 5, 1], [6, 7, 2],
    [6, 5, 1], [5, 7, 2], [10, 4, 1], [11, 3, 2],
    [7, 5, 1], [7, 6, 2], [7, 8, 1], [5, 6, 2],
    [9, 7, 1]
  ];
  for (const [r, c, s] of demoMoves) {
    state.board[r][c] = s;
    state.history.push({ r, c, stone: s });
  }
  state.turn = 2;
}

buildWoodBoardCache();
updateHUD();
requestAnimationFrame(render);

// 暴露给自动化测试验证
window.__gomokuDebug = { state, computeBestMove, placeStone, undoMove, restartGame };
