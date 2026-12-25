(function () {
  'use strict';

  /* ==========================================================================
     Constants & Difficulty Presets
     ========================================================================== */
  const DIFFICULTIES = {
    beginner: {
      key: 'beginner',
      label: '初级',
      cols: 9,
      rows: 9,
      mines: 10,
      maxCell: 54
    },
    intermediate: {
      key: 'intermediate',
      label: '中级',
      cols: 16,
      rows: 16,
      mines: 40,
      maxCell: 46
    },
    expert: {
      key: 'expert',
      label: '专家',
      cols: 24,
      rows: 16,
      mines: 75,
      maxCell: 44
    }
  };

  const DIFF_ALIAS = {
    beginner: 'beginner',
    intermediate: 'intermediate',
    expert: 'expert',
    '初级': 'beginner',
    '中级': 'intermediate',
    '专家': 'expert'
  };

  const STORAGE_KEYS = {
    best: 'mines_best_v1',
    sound: 'mines_sound_v1',
    theme: 'mines_theme_v1'
  };

  const DIRS = [
    [-1, -1], [-1, 0], [-1, 1],
    [0, -1],           [0, 1],
    [1, -1],  [1, 0],  [1, 1]
  ];

  /* Crisp Geometric Inline SVGs for Board Cells & Result Badge */
  const SVG_FLAG =
    '<svg class="cell-svg" viewBox="0 0 24 24" fill="none" aria-hidden="true">' +
      '<path d="M8.2 4.2v15.2" stroke="var(--flag-pole)" stroke-width="2.2" stroke-linecap="round"/>' +
      '<path d="M9.3 4.5L20 9.1 9.3 13.8Z" fill="var(--flag-red)"/>' +
      '<rect x="5.2" y="18.6" width="10.4" height="2.4" rx="1.2" fill="var(--flag-pole)"/>' +
    '</svg>';

  const SVG_MINE =
    '<svg class="cell-svg" viewBox="0 0 24 24" fill="none" aria-hidden="true">' +
      '<path class="mine-spike" d="M12 2.8v3.4M12 17.8v3.4M2.8 12h3.4M17.8 12h3.4M5.5 5.5l2.4 2.4M16.1 16.1l2.4 2.4M18.5 5.5l-2.4 2.4M7.9 16.1l-2.4 2.4" stroke="var(--mine-ink)" stroke-width="2.1" stroke-linecap="round"/>' +
      '<circle class="mine-body" cx="12" cy="12" r="5.6" fill="var(--mine-ink)"/>' +
      '<circle class="mine-sheen" cx="10.1" cy="10.1" r="1.45" fill="var(--mine-sheen)"/>' +
    '</svg>';

  const SVG_WRONG_FLAG =
    '<svg class="cell-svg" viewBox="0 0 24 24" fill="none" aria-hidden="true">' +
      '<g opacity="0.45">' +
        '<path d="M8.2 4.2v15.2" stroke="var(--flag-pole)" stroke-width="2.2" stroke-linecap="round"/>' +
        '<path d="M9.3 4.5L20 9.1 9.3 13.8Z" fill="var(--flag-red)"/>' +
        '<rect x="5.2" y="18.6" width="10.4" height="2.4" rx="1.2" fill="var(--flag-pole)"/>' +
      '</g>' +
      '<path d="M5 5l14 14M19 5L5 19" stroke="var(--flag-red)" stroke-width="2.4" stroke-linecap="round"/>' +
    '</svg>';

  const SVG_WIN_BADGE =
    '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" aria-hidden="true">' +
      '<path d="M5.5 12.6l4.3 4.3 8.8-9.2" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>' +
    '</svg>';

  const SVG_LOSS_BADGE =
    '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" aria-hidden="true">' +
      '<path d="M12 3.5v3M12 17.5v3M3.5 12h3M17.5 12h3M6 6l2.1 2.1M15.9 15.9L18 18M18 6l-2.1 2.1M8.1 15.9L6 18" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>' +
      '<circle cx="12" cy="12" r="5" fill="currentColor"/>' +
    '</svg>';

  /* ==========================================================================
     Web Audio Procedural Tactile Synth Engine
     ========================================================================== */
  class SoundEngine {
    constructor(enabled) {
      this.enabled = enabled;
      this.ctx = null;
    }

    ensureContext() {
      if (!this.enabled) return null;
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      if (!this.ctx) {
        try {
          this.ctx = new AudioCtx();
        } catch (_) {
          return null;
        }
      }
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    }

    playReveal() {
      const ctx = this.ensureContext();
      if (!ctx) return;
      const now = ctx.currentTime;

      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(520, now);
      osc.frequency.exponentialRampToValueAtTime(240, now + 0.038);

      gain.gain.setValueAtTime(0.085, now);
      gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.042);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.045);
    }

    playCascade(count) {
      const ctx = this.ensureContext();
      if (!ctx) return;
      const now = ctx.currentTime;
      const notes = [523.25, 659.25, 783.99, 987.77, 1174.66];
      const steps = Math.min(notes.length, count >= 24 ? 5 : count >= 12 ? 4 : 3);

      for (let i = 0; i < steps; i++) {
        const t = now + i * 0.026;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(notes[i], t);

        gain.gain.setValueAtTime(0.0001, t);
        gain.gain.linearRampToValueAtTime(0.055 - i * 0.005, t + 0.008);
        gain.gain.exponentialRampToValueAtTime(0.0008, t + 0.14);

        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(t);
        osc.stop(t + 0.15);
      }
    }

    playFlag(placed) {
      const ctx = this.ensureContext();
      if (!ctx) return;
      const now = ctx.currentTime;

      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      if (placed) {
        osc.frequency.setValueAtTime(620, now);
        osc.frequency.exponentialRampToValueAtTime(920, now + 0.045);
      } else {
        osc.frequency.setValueAtTime(560, now);
        osc.frequency.exponentialRampToValueAtTime(360, now + 0.045);
      }

      gain.gain.setValueAtTime(0.07, now);
      gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.055);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.06);
    }

    playChordTap() {
      const ctx = this.ensureContext();
      if (!ctx) return;
      const now = ctx.currentTime;

      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(290, now);
      osc.frequency.exponentialRampToValueAtTime(190, now + 0.028);

      gain.gain.setValueAtTime(0.045, now);
      gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.032);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.036);
    }

    playHint() {
      const ctx = this.ensureContext();
      if (!ctx) return;
      const now = ctx.currentTime;
      const freqs = [783.99, 1046.5];

      freqs.forEach((f, idx) => {
        const t = now + idx * 0.06;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(f, t);

        gain.gain.setValueAtTime(0.0001, t);
        gain.gain.linearRampToValueAtTime(0.06, t + 0.01);
        gain.gain.exponentialRampToValueAtTime(0.0008, t + 0.18);

        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(t);
        osc.stop(t + 0.19);
      });
    }

    playWin() {
      const ctx = this.ensureContext();
      if (!ctx) return;
      const now = ctx.currentTime;
      const chord = [523.25, 659.25, 783.99, 987.77, 1046.5];

      chord.forEach((f, idx) => {
        const t = now + idx * 0.065;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(f, t);

        gain.gain.setValueAtTime(0.0001, t);
        gain.gain.linearRampToValueAtTime(0.075, t + 0.012);
        gain.gain.exponentialRampToValueAtTime(0.0008, t + 0.42);

        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(t);
        osc.stop(t + 0.44);
      });
    }

    playMine() {
      const ctx = this.ensureContext();
      if (!ctx) return;
      const now = ctx.currentTime;

      // Muted low-frequency mechanical thud
      const osc = ctx.createOscillator();
      const oscGain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(145, now);
      osc.frequency.exponentialRampToValueAtTime(38, now + 0.24);

      oscGain.gain.setValueAtTime(0.19, now);
      oscGain.gain.exponentialRampToValueAtTime(0.001, now + 0.27);

      osc.connect(oscGain);
      oscGain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.28);

      // Damped filtered noise impact
      const bufSize = Math.floor(ctx.sampleRate * 0.16);
      const buffer = ctx.createBuffer(1, bufSize, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < bufSize; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufSize * 0.28));
      }

      const noise = ctx.createBufferSource();
      noise.buffer = buffer;

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(360, now);

      const nGain = ctx.createGain();
      nGain.gain.setValueAtTime(0.14, now);
      nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);

      noise.connect(filter);
      filter.connect(nGain);
      nGain.connect(ctx.destination);
      noise.start(now);
    }
  }

  /* ==========================================================================
     Storage Helpers
     ========================================================================== */
  function loadBestTimes() {
    const fallback = { beginner: null, intermediate: null, expert: null };
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.best);
      if (!raw) return fallback;
      const parsed = JSON.parse(raw);
      return {
        beginner: typeof parsed.beginner === 'number' && parsed.beginner > 0 ? parsed.beginner : null,
        intermediate: typeof parsed.intermediate === 'number' && parsed.intermediate > 0 ? parsed.intermediate : null,
        expert: typeof parsed.expert === 'number' && parsed.expert > 0 ? parsed.expert : null
      };
    } catch (_) {
      return fallback;
    }
  }

  function saveBestTimes(bestTimes) {
    try {
      localStorage.setItem(STORAGE_KEYS.best, JSON.stringify(bestTimes));
    } catch (_) {}
  }

  function loadSoundSetting() {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.sound);
      return raw === null ? true : raw !== 'false';
    } catch (_) {
      return true;
    }
  }

  function loadThemeSetting() {
    const current = document.documentElement.getAttribute('data-theme');
    if (current === 'dark' || current === 'light') return current;
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.theme);
      return raw === 'dark' ? 'dark' : 'light';
    } catch (_) {
      return 'light';
    }
  }

  function formatClock(ms) {
    if (ms === null || ms === undefined || ms < 0) return '--:--';
    const totalSec = Math.min(5999, Math.floor(ms / 1000));
    const min = Math.floor(totalSec / 60);
    const sec = totalSec % 60;
    return String(min).padStart(2, '0') + ':' + String(sec).padStart(2, '0');
  }

  function formatPrecise(ms) {
    if (ms === null || ms === undefined) return '--:--';
    if (ms < 60000) {
      return (ms / 1000).toFixed(1) + 's';
    }
    return formatClock(ms);
  }

  function formatMines(n) {
    if (n < 0) {
      return '-' + String(Math.min(99, Math.abs(n))).padStart(2, '0');
    }
    return String(Math.min(999, n)).padStart(3, '0');
  }

  /* ==========================================================================
     DOM References
     ========================================================================== */
  const dom = {
    stage: document.getElementById('stage'),
    boardCase: document.getElementById('boardCase'),
    boardWell: document.getElementById('boardWell'),
    boardGrid: document.getElementById('boardGrid'),
    diffSwitch: document.getElementById('diffSwitch'),
    minesVal: document.getElementById('minesVal'),
    timerVal: document.getElementById('timerVal'),
    bestVal: document.getElementById('bestVal'),
    flagModeBtn: document.getElementById('flagModeBtn'),
    hintBtn: document.getElementById('hintBtn'),
    restartBtn: document.getElementById('restartBtn'),
    soundBtn: document.getElementById('soundBtn'),
    soundLabel: document.getElementById('soundLabel'),
    themeBtn: document.getElementById('themeBtn'),
    statusDot: document.getElementById('statusDot'),
    statusText: document.getElementById('statusText'),
    trayMeta: document.getElementById('trayMeta'),
    resultOverlay: document.getElementById('resultOverlay'),
    resultBadge: document.getElementById('resultBadge'),
    resultTitle: document.getElementById('resultTitle'),
    resultSub: document.getElementById('resultSub'),
    resTime: document.getElementById('resTime'),
    resBest: document.getElementById('resBest'),
    resHints: document.getElementById('resHints'),
    playAgainBtn: document.getElementById('playAgainBtn'),
    inspectBoardBtn: document.getElementById('inspectBoardBtn')
  };

  /* ==========================================================================
     Game State
     ========================================================================== */
  const state = {
    difficulty: 'intermediate',
    rows: DIFFICULTIES.intermediate.rows,
    cols: DIFFICULTIES.intermediate.cols,
    mines: DIFFICULTIES.intermediate.mines,
    safeTotal: DIFFICULTIES.intermediate.rows * DIFFICULTIES.intermediate.cols - DIFFICULTIES.intermediate.mines,
    status: 'ready', // 'ready' | 'playing' | 'won' | 'lost'
    minesPlaced: false,
    flagMode: false,
    flagsPlaced: 0,
    minesRemaining: DIFFICULTIES.intermediate.mines,
    revealedCount: 0,
    elapsedMs: 0,
    hintsUsed: 0,
    soundEnabled: loadSoundSetting(),
    theme: loadThemeSetting(),
    bestTimes: loadBestTimes(),
    board: []
  };

  const sound = new SoundEngine(state.soundEnabled);

  let cellEls = [];
  let timerId = null;
  let startPerfMs = 0;
  let activeHint = null; // { r, c, kind, timer }
  let chordPreviewEls = [];
  let chordFlashTimer = null;

  /* ==========================================================================
     Board Creation & Layout Sizing
     ========================================================================== */
  function inBounds(r, c) {
    return r >= 0 && r < state.rows && c >= 0 && c < state.cols;
  }

  function getNeighbors(r, c) {
    const list = [];
    for (let i = 0; i < DIRS.length; i++) {
      const nr = r + DIRS[i][0];
      const nc = c + DIRS[i][1];
      if (inBounds(nr, nc)) {
        list.push(state.board[nr][nc]);
      }
    }
    return list;
  }

  function createEmptyBoard(rows, cols) {
    const grid = [];
    for (let r = 0; r < rows; r++) {
      const row = [];
      for (let c = 0; c < cols; c++) {
        row.push({
          r,
          c,
          isMine: false,
          adjMines: 0,
          revealed: false,
          flagged: false,
          exploded: false,
          wrongFlag: false
        });
      }
      grid.push(row);
    }
    return grid;
  }

  function updateBoardMetrics() {
    const preset = DIFFICULTIES[state.difficulty];
    const stageW = dom.stage.clientWidth || window.innerWidth;
    const stageH = dom.stage.clientHeight || (window.innerHeight - 54);

    // Reserve padding for stage, board-case bezel, board-well padding, and tray-footer
    const stageStyle = window.getComputedStyle(dom.stage);
    const padX = parseFloat(stageStyle.paddingLeft) + parseFloat(stageStyle.paddingRight);
    const padY = parseFloat(stageStyle.paddingTop) + parseFloat(stageStyle.paddingBottom);

    const caseChromeX = 24 + 14 + 4; // case padding (24) + well padding (14) + borders (4)
    const caseChromeY = 22 + 14 + 35 + 4; // case padding (22) + well padding (14) + footer (35) + borders (4)

    const availW = Math.max(220, stageW - padX - caseChromeX);
    const availH = Math.max(220, stageH - padY - caseChromeY);

    let gap = 3;
    let sizeW = Math.floor((availW - (state.cols - 1) * gap) / state.cols);
    let sizeH = Math.floor((availH - (state.rows - 1) * gap) / state.rows);
    let cellSize = Math.min(preset.maxCell, sizeW, sizeH);

    if (cellSize < 30) {
      gap = 2;
      sizeW = Math.floor((availW - (state.cols - 1) * gap) / state.cols);
      sizeH = Math.floor((availH - (state.rows - 1) * gap) / state.rows);
      cellSize = Math.min(preset.maxCell, sizeW, sizeH);
    }

    cellSize = Math.max(18, cellSize);

    document.documentElement.style.setProperty('--cell-size', cellSize + 'px');
    document.documentElement.style.setProperty('--cell-gap', gap + 'px');
    dom.boardGrid.style.gridTemplateColumns = 'repeat(' + state.cols + ', var(--cell-size))';
  }

  function buildBoardDOM() {
    dom.boardGrid.innerHTML = '';
    cellEls = [];
    const frag = document.createDocumentFragment();

    for (let r = 0; r < state.rows; r++) {
      const rowEls = [];
      for (let c = 0; c < state.cols; c++) {
        const el = document.createElement('button');
        el.type = 'button';
        el.className = 'cell is-closed';
        el.dataset.r = String(r);
        el.dataset.c = String(c);
        el.setAttribute('role', 'gridcell');
        el.setAttribute('aria-label', '第 ' + (r + 1) + ' 行第 ' + (c + 1) + ' 列，未翻开');
        frag.appendChild(el);
        rowEls.push(el);
      }
      cellEls.push(rowEls);
    }

    dom.boardGrid.appendChild(frag);
    updateBoardMetrics();
  }

  /* ==========================================================================
     Guaranteed Safe-Start Mine Generation
     ========================================================================== */
  function placeMines(safeR, safeC) {
    const candidates = [];

    for (let r = 0; r < state.rows; r++) {
      for (let c = 0; c < state.cols; c++) {
        const inSafeZone = Math.abs(r - safeR) <= 1 && Math.abs(c - safeC) <= 1;
        if (inSafeZone) {
          // Clear any pre-start flags inside the 3x3 guaranteed safe opening
          if (state.board[r][c].flagged) {
            state.board[r][c].flagged = false;
            state.flagsPlaced = Math.max(0, state.flagsPlaced - 1);
            renderCell(r, c);
          }
          continue;
        }
        candidates.push([r, c]);
      }
    }

    // Fisher-Yates partial shuffle for exact uniform placement
    const mineCount = Math.min(state.mines, candidates.length);
    for (let i = 0; i < mineCount; i++) {
      const j = i + Math.floor(Math.random() * (candidates.length - i));
      const tmp = candidates[i];
      candidates[i] = candidates[j];
      candidates[j] = tmp;

      const [mr, mc] = candidates[i];
      state.board[mr][mc].isMine = true;
    }

    // Compute adjacent mine numbers
    for (let r = 0; r < state.rows; r++) {
      for (let c = 0; c < state.cols; c++) {
        const cell = state.board[r][c];
        if (cell.isMine) {
          cell.adjMines = -1;
          continue;
        }
        let count = 0;
        for (let d = 0; d < DIRS.length; d++) {
          const nr = r + DIRS[d][0];
          const nc = c + DIRS[d][1];
          if (inBounds(nr, nc) && state.board[nr][nc].isMine) {
            count++;
          }
        }
        cell.adjMines = count;
      }
    }

    state.minesPlaced = true;
    syncCounters();
  }

  /* ==========================================================================
     Rendering & HUD Sync
     ========================================================================== */
  function renderCell(r, c, revealDelayMs) {
    const cell = state.board[r][c];
    const el = cellEls[r] && cellEls[r][c];
    if (!el) return;

    const isHintCell = activeHint && activeHint.r === r && activeHint.c === c;
    el.className = 'cell';
    el.style.removeProperty('--reveal-delay');

    if (cell.wrongFlag) {
      el.classList.add('is-wrong-flag');
      el.innerHTML = SVG_WRONG_FLAG;
      el.setAttribute('aria-label', '误标旗子');
      return;
    }

    if (cell.exploded) {
      el.classList.add('is-exploded');
      el.innerHTML = SVG_MINE;
      el.setAttribute('aria-label', '触发的地雷');
      return;
    }

    if (!cell.revealed) {
      el.classList.add('is-closed');
      if (cell.flagged) {
        el.classList.add('is-flagged');
        el.innerHTML = SVG_FLAG;
        el.setAttribute('aria-label', '第 ' + (r + 1) + ' 行第 ' + (c + 1) + ' 列，已插旗');
      } else {
        el.textContent = '';
        el.setAttribute('aria-label', '第 ' + (r + 1) + ' 行第 ' + (c + 1) + ' 列，未翻开');
      }
      if (isHintCell) {
        el.classList.add('is-hint');
      }
      return;
    }

    // Revealed cell
    if (cell.isMine) {
      el.classList.add('is-mine-shown');
      el.innerHTML = SVG_MINE;
      el.setAttribute('aria-label', '地雷');
      return;
    }

    el.classList.add('is-open');
    if (typeof revealDelayMs === 'number') {
      el.classList.add('is-just-opened');
      el.style.setProperty('--reveal-delay', revealDelayMs + 'ms');
    }

    if (cell.adjMines > 0) {
      el.classList.add('has-num', 'n-' + cell.adjMines);
      el.textContent = String(cell.adjMines);
      el.setAttribute('aria-label', '周围有 ' + cell.adjMines + ' 颗地雷');
    } else {
      el.textContent = '';
      el.setAttribute('aria-label', '安全空格');
    }
  }

  function syncCounters() {
    state.minesRemaining = state.mines - state.flagsPlaced;
    dom.minesVal.textContent = formatMines(state.minesRemaining);
    dom.timerVal.textContent = formatClock(state.elapsedMs);
    const best = state.bestTimes[state.difficulty];
    dom.bestVal.textContent = formatClock(best);
  }

  function setStatus(text, tone) {
    dom.statusText.textContent = text;
    dom.statusDot.className = 'status-dot' + (tone ? ' is-' + tone : '');
  }

  function syncToolbarState() {
    // Difficulty segmented buttons
    const buttons = dom.diffSwitch.querySelectorAll('.seg-btn');
    buttons.forEach((btn) => {
      const active = btn.dataset.diff === state.difficulty;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', String(active));
    });

    // Flag mode toggle
    dom.flagModeBtn.classList.toggle('is-active', state.flagMode);
    dom.flagModeBtn.setAttribute('aria-pressed', String(state.flagMode));

    // Sound toggle
    dom.soundBtn.classList.toggle('is-muted', !state.soundEnabled);
    dom.soundBtn.setAttribute('aria-pressed', String(state.soundEnabled));
    dom.soundLabel.textContent = state.soundEnabled ? '音效' : '静音';

    // Board meta label
    const preset = DIFFICULTIES[state.difficulty];
    dom.trayMeta.textContent = preset.label + ' ' + preset.cols + '×' + preset.rows + ' · ' + preset.mines + ' 雷';
  }

  /* ==========================================================================
     Timer Management
     ========================================================================== */
  function startTimer() {
    stopTimer();
    startPerfMs = performance.now();
    state.elapsedMs = 0;
    dom.timerVal.textContent = formatClock(0);
    timerId = window.setInterval(() => {
      if (state.status !== 'playing') {
        stopTimer();
        return;
      }
      state.elapsedMs = Math.max(0, Math.floor(performance.now() - startPerfMs));
      dom.timerVal.textContent = formatClock(state.elapsedMs);
    }, 100);
  }

  function stopTimer() {
    if (timerId !== null) {
      window.clearInterval(timerId);
      timerId = null;
    }
    if (state.status === 'playing' && startPerfMs > 0) {
      state.elapsedMs = Math.max(0, Math.floor(performance.now() - startPerfMs));
    }
  }

  /* ==========================================================================
     Hint Highlight Helpers
     ========================================================================== */
  function clearHint() {
    if (!activeHint) return;
    if (activeHint.timer) {
      window.clearTimeout(activeHint.timer);
    }
    const { r, c } = activeHint;
    activeHint = null;
    if (inBounds(r, c)) {
      const el = cellEls[r] && cellEls[r][c];
      if (el) el.classList.remove('is-hint');
    }
  }

  function setHintHighlight(r, c, kind, message) {
    clearHint();
    const timer = window.setTimeout(() => {
      clearHint();
    }, 3400);
    activeHint = { r, c, kind, timer };
    const el = cellEls[r] && cellEls[r][c];
    if (el) {
      el.classList.add('is-hint');
    }
    setStatus(message, 'hint');
  }

  /* ==========================================================================
     Logical Deduction Engine for Safe Hint
     ========================================================================== */
  function computeSafeHint() {
    if (state.status === 'won' || state.status === 'lost') return null;

    if (state.status === 'ready') {
      return {
        r: Math.floor(state.rows / 2),
        c: Math.floor(state.cols / 2),
        kind: 'opening'
      };
    }

    const total = state.rows * state.cols;
    const keyOf = (r, c) => r * state.cols + c;
    const rcOf = (k) => [Math.floor(k / state.cols), k % state.cols];

    const deducedMines = new Set();
    const deducedSafe = new Set();

    // Collect revealed numbered frontier clues
    const clues = [];
    for (let r = 0; r < state.rows; r++) {
      for (let c = 0; c < state.cols; c++) {
        const cell = state.board[r][c];
        if (!cell.revealed || cell.adjMines <= 0) continue;
        const neighbors = getNeighbors(r, c);
        const unrev = neighbors.filter((n) => !n.revealed);
        if (unrev.length > 0) {
          clues.push({ r, c, val: cell.adjMines, unrevKeys: unrev.map((n) => keyOf(n.r, n.c)) });
        }
      }
    }

    // Iterative constraint propagation (Single-cell + Subset / Coupled-pair rules)
    let changed = true;
    let iter = 0;
    while (changed && iter < 24) {
      changed = false;
      iter++;

      const activeEqs = [];

      for (let i = 0; i < clues.length; i++) {
        const clue = clues[i];
        let knownM = 0;
        const unknown = [];
        for (let j = 0; j < clue.unrevKeys.length; j++) {
          const k = clue.unrevKeys[j];
          if (deducedMines.has(k)) {
            knownM++;
          } else if (!deducedSafe.has(k)) {
            unknown.push(k);
          }
        }
        if (unknown.length === 0) continue;

        const rem = clue.val - knownM;
        if (rem === 0) {
          for (let j = 0; j < unknown.length; j++) {
            if (!deducedSafe.has(unknown[j])) {
              deducedSafe.add(unknown[j]);
              changed = true;
            }
          }
        } else if (rem === unknown.length) {
          for (let j = 0; j < unknown.length; j++) {
            if (!deducedMines.has(unknown[j])) {
              deducedMines.add(unknown[j]);
              changed = true;
            }
          }
        } else if (rem > 0 && rem < unknown.length) {
          activeEqs.push({ r: clue.r, c: clue.c, rem, set: new Set(unknown), list: unknown });
        }
      }

      // Coupled-pair / Subset deduction (handles 1-2, 1-2-1, overlapping walls)
      for (let i = 0; i < activeEqs.length; i++) {
        const A = activeEqs[i];
        for (let j = i + 1; j < activeEqs.length; j++) {
          const B = activeEqs[j];
          if (Math.abs(A.r - B.r) > 2 || Math.abs(A.c - B.c) > 2) continue;

          const onlyA = [];
          const onlyB = [];
          for (let x = 0; x < A.list.length; x++) {
            if (!B.set.has(A.list[x])) onlyA.push(A.list[x]);
          }
          for (let y = 0; y < B.list.length; y++) {
            if (!A.set.has(B.list[y])) onlyB.push(B.list[y]);
          }

          if (onlyA.length === 0 && onlyB.length === 0) continue;

          if (A.rem - B.rem === onlyA.length) {
            // Every cell in onlyA must be a mine; every cell in onlyB must be safe
            for (let x = 0; x < onlyA.length; x++) {
              if (!deducedMines.has(onlyA[x])) {
                deducedMines.add(onlyA[x]);
                changed = true;
              }
            }
            for (let y = 0; y < onlyB.length; y++) {
              if (!deducedSafe.has(onlyB[y])) {
                deducedSafe.add(onlyB[y]);
                changed = true;
              }
            }
          } else if (B.rem - A.rem === onlyB.length) {
            for (let y = 0; y < onlyB.length; y++) {
              if (!deducedMines.has(onlyB[y])) {
                deducedMines.add(onlyB[y]);
                changed = true;
              }
            }
            for (let x = 0; x < onlyA.length; x++) {
              if (!deducedSafe.has(onlyA[x])) {
                deducedSafe.add(onlyA[x]);
                changed = true;
              }
            }
          }
        }
      }
    }

    // 1. Prefer an unflagged logically deduced safe cell (lowest adjMines first for satisfying reveal)
    const safeLogical = [];
    const wrongFlaggedLogical = [];
    deducedSafe.forEach((k) => {
      if (k < 0 || k >= total) return;
      const [r, c] = rcOf(k);
      const cell = state.board[r][c];
      if (cell.revealed || cell.isMine) return;
      if (cell.flagged) {
        wrongFlaggedLogical.push(cell);
      } else {
        safeLogical.push(cell);
      }
    });

    if (safeLogical.length > 0) {
      safeLogical.sort((a, b) => a.adjMines - b.adjMines);
      return { r: safeLogical[0].r, c: safeLogical[0].c, kind: 'logical' };
    }

    if (wrongFlaggedLogical.length > 0) {
      return { r: wrongFlaggedLogical[0].r, c: wrongFlaggedLogical[0].c, kind: 'wrong_flag' };
    }

    // 2. Check if the player placed a wrong flag somewhere on the frontier blocking progress
    for (let r = 0; r < state.rows; r++) {
      for (let c = 0; c < state.cols; c++) {
        const cell = state.board[r][c];
        if (!cell.revealed && cell.flagged && !cell.isMine) {
          const nearRevealed = getNeighbors(r, c).some((n) => n.revealed);
          if (nearRevealed) {
            return { r, c, kind: 'wrong_flag' };
          }
        }
      }
    }

    // 3. Fallback when stuck in a non-deterministic deadlock: pick a guaranteed safe frontier cell
    const frontierSafe = [];
    const anySafe = [];
    for (let r = 0; r < state.rows; r++) {
      for (let c = 0; c < state.cols; c++) {
        const cell = state.board[r][c];
        if (cell.revealed || cell.isMine || cell.flagged) continue;
        anySafe.push(cell);
        if (getNeighbors(r, c).some((n) => n.revealed)) {
          frontierSafe.push(cell);
        }
      }
    }

    const pool = frontierSafe.length > 0 ? frontierSafe : anySafe;
    if (pool.length > 0) {
      pool.sort((a, b) => a.adjMines - b.adjMines);
      return { r: pool[0].r, c: pool[0].c, kind: 'deadlock' };
    }

    return null;
  }

  function triggerSafeHint() {
    if (state.status === 'won' || state.status === 'lost') return null;

    // Second click on Hint while the same hint is active -> automatically execute the safe move!
    if (activeHint) {
      const { r, c, kind } = activeHint;
      clearHint();
      if (kind === 'wrong_flag') {
        if (state.board[r][c].flagged) {
          toggleFlag(r, c);
        }
        setStatus('已移除误标旗子，该格为安全格', 'playing');
        return { action: 'unflagged', r, c };
      }
      revealCell(r, c);
      return { action: 'revealed', r, c };
    }

    const hint = computeSafeHint();
    if (!hint) return null;

    if (hint.kind !== 'opening') {
      state.hintsUsed++;
    }
    sound.playHint();

    let msg = '提示：绿框格由周边数字推导安全（再点提示可直接翻开）';
    if (hint.kind === 'opening') {
      msg = '首击任意格皆必开安全区，已为你标出居中起手位';
    } else if (hint.kind === 'wrong_flag') {
      msg = '提示：绿框处的旗子标错了，它其实是安全格（再点提示可撤销）';
    } else if (hint.kind === 'deadlock') {
      msg = '提示：当前需猜雷，已为你标出一处安全格（再点提示可直接翻开）';
    }

    setHintHighlight(hint.r, hint.c, hint.kind, msg);
    return hint;
  }

  /* ==========================================================================
     Core Gameplay: Reveal, Flood-Fill, Chord, Flag, Win & Loss
     ========================================================================== */
  function revealBatchBFS(seeds) {
    const queue = [];
    let head = 0;
    const newlyOpened = [];

    for (let i = 0; i < seeds.length; i++) {
      const [sr, sc] = seeds[i];
      const cell = state.board[sr][sc];
      if (cell.revealed || cell.flagged || cell.isMine) continue;
      cell.revealed = true;
      state.revealedCount++;
      queue.push([sr, sc, 0]);
      newlyOpened.push({ r: sr, c: sc, dist: 0 });
    }

    while (head < queue.length) {
      const [r, c, dist] = queue[head++];
      const cell = state.board[r][c];
      if (cell.adjMines !== 0) continue;

      for (let d = 0; d < DIRS.length; d++) {
        const nr = r + DIRS[d][0];
        const nc = c + DIRS[d][1];
        if (!inBounds(nr, nc)) continue;
        const nb = state.board[nr][nc];
        if (nb.revealed || nb.flagged || nb.isMine) continue;
        nb.revealed = true;
        state.revealedCount++;
        const nextDist = dist + 1;
        queue.push([nr, nc, nextDist]);
        newlyOpened.push({ r: nr, c: nc, dist: nextDist });
      }
    }

    for (let i = 0; i < newlyOpened.length; i++) {
      const item = newlyOpened[i];
      const delay = newlyOpened.length > 1 ? Math.min(item.dist * 14, 150) : 0;
      renderCell(item.r, item.c, delay);
    }

    return newlyOpened.length;
  }

  function showResultCard(won, isNewBest) {
    dom.resultBadge.className = 'result-badge ' + (won ? 'is-win' : 'is-loss');
    dom.resultBadge.innerHTML = won ? SVG_WIN_BADGE : SVG_LOSS_BADGE;

    if (won) {
      dom.resultTitle.textContent = isNewBest ? '刷新难度最佳纪录！' : '全图排雷完成';
      dom.resultSub.textContent =
        DIFFICULTIES[state.difficulty].label + '模式全部 ' + state.mines + ' 颗地雷已安全隔离';
    } else {
      dom.resultTitle.textContent = '踩到地雷了';
      dom.resultSub.textContent = '可点击“查看棋盘”复盘地雷与误标旗子位置';
    }

    dom.resTime.textContent = formatPrecise(state.elapsedMs);
    const best = state.bestTimes[state.difficulty];
    dom.resBest.textContent = best !== null ? formatPrecise(best) : '--:--';
    dom.resHints.textContent = state.hintsUsed + ' 次';
    dom.resultOverlay.hidden = false;
  }

  function hideResultCard() {
    dom.resultOverlay.hidden = true;
  }

  function winGame() {
    stopTimer();
    state.status = 'won';
    clearHint();
    clearChordPreview();

    // Auto-flag all remaining unflagged mines for crisp finish
    for (let r = 0; r < state.rows; r++) {
      for (let c = 0; c < state.cols; c++) {
        const cell = state.board[r][c];
        if (cell.isMine && !cell.flagged) {
          cell.flagged = true;
          state.flagsPlaced++;
          renderCell(r, c);
        }
      }
    }

    const prevBest = state.bestTimes[state.difficulty];
    const isNewBest = prevBest === null || state.elapsedMs < prevBest;
    if (isNewBest) {
      state.bestTimes[state.difficulty] = Math.max(100, state.elapsedMs);
      saveBestTimes(state.bestTimes);
    }

    syncCounters();
    sound.playWin();
    setStatus(
      isNewBest
        ? '排雷成功！新纪录 ' + formatPrecise(state.elapsedMs)
        : '排雷成功！用时 ' + formatPrecise(state.elapsedMs),
      'won'
    );
    showResultCard(true, isNewBest);
  }

  function loseGame(explodedCells) {
    stopTimer();
    state.status = 'lost';
    clearHint();
    clearChordPreview();

    for (let i = 0; i < explodedCells.length; i++) {
      const cell = explodedCells[i];
      cell.exploded = true;
      cell.revealed = true;
      renderCell(cell.r, cell.c);
    }

    for (let r = 0; r < state.rows; r++) {
      for (let c = 0; c < state.cols; c++) {
        const cell = state.board[r][c];
        if (cell.exploded) continue;
        if (cell.isMine && !cell.flagged) {
          cell.revealed = true;
          renderCell(r, c);
        } else if (!cell.isMine && cell.flagged) {
          cell.wrongFlag = true;
          renderCell(r, c);
        }
      }
    }

    syncCounters();
    sound.playMine();

    // Subtle tactile impact shake on board housing
    dom.boardCase.classList.remove('is-shaken');
    void dom.boardCase.offsetWidth;
    dom.boardCase.classList.add('is-shaken');

    setStatus('踩到地雷了 · 红叉为误标旗子，按 R 或点“重开”再来一局', 'lost');
    showResultCard(false, false);
  }

  function updateProgressStatus() {
    if (state.status !== 'playing') return;
    const leftSafe = state.safeTotal - state.revealedCount;
    setStatus(
      '已排开 ' + state.revealedCount + ' / ' + state.safeTotal + ' 处安全格 · 还剩 ' + leftSafe + ' 格',
      'playing'
    );
  }

  function revealCell(r, c) {
    if (!inBounds(r, c)) return { ok: false, reason: 'out_of_bounds' };
    if (state.status === 'won' || state.status === 'lost') {
      return { ok: false, reason: 'game_over' };
    }

    const cell = state.board[r][c];

    // Clicking an already revealed numbered cell performs chord reveal!
    if (cell.revealed) {
      if (cell.adjMines > 0) {
        return chordCell(r, c);
      }
      return { ok: false, reason: 'already_revealed' };
    }

    if (cell.flagged) {
      return { ok: false, reason: 'flagged' };
    }

    clearHint();

    // First click: guaranteed safe 3x3 opening!
    if (!state.minesPlaced) {
      placeMines(r, c);
      state.status = 'playing';
      startTimer();
    }

    if (cell.isMine) {
      loseGame([cell]);
      return { ok: true, outcome: 'lost' };
    }

    const openedCount = revealBatchBFS([[r, c]]);
    if (state.revealedCount >= state.safeTotal) {
      winGame();
      return { ok: true, outcome: 'won', openedCount };
    }

    if (openedCount >= 5) {
      sound.playCascade(openedCount);
    } else {
      sound.playReveal();
    }

    updateProgressStatus();
    return { ok: true, outcome: 'playing', openedCount };
  }

  function chordCell(r, c) {
    if (!inBounds(r, c)) return { ok: false, reason: 'out_of_bounds' };
    if (state.status !== 'playing') return { ok: false, reason: 'not_playing' };

    const cell = state.board[r][c];
    if (!cell.revealed || cell.adjMines <= 0) {
      return { ok: false, reason: 'not_numbered' };
    }

    const neighbors = getNeighbors(r, c);
    let flaggedCount = 0;
    const unflaggedClosed = [];

    for (let i = 0; i < neighbors.length; i++) {
      const nb = neighbors[i];
      if (nb.flagged) {
        flaggedCount++;
      } else if (!nb.revealed) {
        unflaggedClosed.push(nb);
      }
    }

    if (unflaggedClosed.length === 0) {
      return { ok: false, reason: 'no_closed_neighbors' };
    }

    if (flaggedCount !== cell.adjMines) {
      flashChordNeighbors(unflaggedClosed);
      sound.playChordTap();
      return { ok: false, reason: 'flags_mismatch' };
    }

    clearHint();

    // Check if any unflagged neighbor is actually a mine (due to player misflagging)
    const hitMines = unflaggedClosed.filter((nb) => nb.isMine);
    if (hitMines.length > 0) {
      loseGame(hitMines);
      return { ok: true, outcome: 'lost', chord: true };
    }

    const seeds = unflaggedClosed.map((nb) => [nb.r, nb.c]);
    const openedCount = revealBatchBFS(seeds);

    if (state.revealedCount >= state.safeTotal) {
      winGame();
      return { ok: true, outcome: 'won', chord: true, openedCount };
    }

    if (openedCount >= 5) {
      sound.playCascade(openedCount);
    } else {
      sound.playReveal();
    }

    updateProgressStatus();
    return { ok: true, outcome: 'playing', chord: true, openedCount };
  }

  function toggleFlag(r, c) {
    if (!inBounds(r, c)) return { ok: false, reason: 'out_of_bounds' };
    if (state.status === 'won' || state.status === 'lost') {
      return { ok: false, reason: 'game_over' };
    }

    const cell = state.board[r][c];
    if (cell.revealed) return { ok: false, reason: 'already_revealed' };

    if (activeHint && activeHint.r === r && activeHint.c === c) {
      clearHint();
    }

    cell.flagged = !cell.flagged;
    state.flagsPlaced += cell.flagged ? 1 : -1;
    renderCell(r, c);
    syncCounters();
    sound.playFlag(cell.flagged);

    return { ok: true, flagged: cell.flagged };
  }

  /* ==========================================================================
     Chord Press Visual Feedback
     ========================================================================== */
  function clearChordPreview() {
    if (chordFlashTimer) {
      window.clearTimeout(chordFlashTimer);
      chordFlashTimer = null;
    }
    for (let i = 0; i < chordPreviewEls.length; i++) {
      chordPreviewEls[i].classList.remove('is-chord-preview');
    }
    chordPreviewEls = [];
  }

  function showChordPreview(r, c) {
    clearChordPreview();
    if (state.status !== 'playing') return;
    const cell = state.board[r][c];
    if (!cell.revealed || cell.adjMines <= 0) return;

    const neighbors = getNeighbors(r, c);
    for (let i = 0; i < neighbors.length; i++) {
      const nb = neighbors[i];
      if (!nb.revealed && !nb.flagged) {
        const el = cellEls[nb.r] && cellEls[nb.r][nb.c];
        if (el) {
          el.classList.add('is-chord-preview');
          chordPreviewEls.push(el);
        }
      }
    }
  }

  function flashChordNeighbors(cells) {
    clearChordPreview();
    for (let i = 0; i < cells.length; i++) {
      const el = cellEls[cells[i].r] && cellEls[cells[i].r][cells[i].c];
      if (el) {
        el.classList.add('is-chord-preview');
        chordPreviewEls.push(el);
      }
    }
    chordFlashTimer = window.setTimeout(() => {
      clearChordPreview();
    }, 170);
  }

  /* ==========================================================================
     Game Lifecycle: Restart, Difficulty, Settings
     ========================================================================== */
  function restart() {
    stopTimer();
    clearHint();
    clearChordPreview();
    hideResultCard();
    dom.boardCase.classList.remove('is-shaken');

    const preset = DIFFICULTIES[state.difficulty];
    state.rows = preset.rows;
    state.cols = preset.cols;
    state.mines = preset.mines;
    state.safeTotal = preset.rows * preset.cols - preset.mines;
    state.status = 'ready';
    state.minesPlaced = false;
    state.flagsPlaced = 0;
    state.minesRemaining = preset.mines;
    state.revealedCount = 0;
    state.elapsedMs = 0;
    state.hintsUsed = 0;
    state.board = createEmptyBoard(preset.rows, preset.cols);

    buildBoardDOM();
    syncToolbarState();
    syncCounters();
    setStatus('首击必开大片安全区 · 右键插旗 · 点击已翻开数字快速扫周边', '');
  }

  function setDifficulty(diff) {
    const key = DIFF_ALIAS[diff];
    if (!key || !DIFFICULTIES[key]) return false;
    state.difficulty = key;
    restart();
    return true;
  }

  function toggleFlagMode(force) {
    state.flagMode = typeof force === 'boolean' ? force : !state.flagMode;
    syncToolbarState();
    if (state.status === 'ready' || state.status === 'playing') {
      setStatus(
        state.flagMode
          ? '插旗模式已开启：左键点击直接插旗或拔旗（右键同样可用）'
          : '已切回排雷模式：左键翻开格子，右键插旗',
        state.status === 'playing' ? 'playing' : ''
      );
    }
  }

  function toggleSound() {
    state.soundEnabled = !state.soundEnabled;
    sound.enabled = state.soundEnabled;
    try {
      localStorage.setItem(STORAGE_KEYS.sound, String(state.soundEnabled));
    } catch (_) {}
    syncToolbarState();
    if (state.soundEnabled) {
      sound.playFlag(true);
    }
  }

  function toggleTheme() {
    state.theme = state.theme === 'dark' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', state.theme);
    try {
      localStorage.setItem(STORAGE_KEYS.theme, state.theme);
    } catch (_) {}
  }

  /* ==========================================================================
     Event Listeners (Delegated Board Input + Controls + Keyboard)
     ========================================================================== */
  function getCellCoordsFromEvent(e) {
    const target = e.target.closest('.cell');
    if (!target || !dom.boardGrid.contains(target)) return null;
    const r = Number(target.dataset.r);
    const c = Number(target.dataset.c);
    if (!Number.isInteger(r) || !Number.isInteger(c)) return null;
    return { r, c, target };
  }

  dom.boardGrid.addEventListener('contextmenu', (e) => {
    e.preventDefault();
    const hit = getCellCoordsFromEvent(e);
    if (!hit) return;
    toggleFlag(hit.r, hit.c);
  });

  // Prevent middle-click autoscroll on the board
  dom.boardGrid.addEventListener('mousedown', (e) => {
    if (e.button === 1) {
      e.preventDefault();
    }
  });

  dom.boardGrid.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 && e.button !== 1) return;
    const hit = getCellCoordsFromEvent(e);
    if (!hit) return;
    const cell = state.board[hit.r][hit.c];
    if (cell.revealed && cell.adjMines > 0) {
      showChordPreview(hit.r, hit.c);
    }
  });

  dom.boardGrid.addEventListener('pointerup', (e) => {
    if (e.button === 1) {
      const hit = getCellCoordsFromEvent(e);
      clearChordPreview();
      if (hit) {
        chordCell(hit.r, hit.c);
      }
      return;
    }
    clearChordPreview();
  });

  dom.boardGrid.addEventListener('pointercancel', clearChordPreview);
  window.addEventListener('pointerup', clearChordPreview);

  dom.boardGrid.addEventListener('click', (e) => {
    const hit = getCellCoordsFromEvent(e);
    if (!hit) return;
    const cell = state.board[hit.r][hit.c];

    if (cell.revealed) {
      if (cell.adjMines > 0) {
        chordCell(hit.r, hit.c);
      }
      return;
    }

    if (state.flagMode) {
      toggleFlag(hit.r, hit.c);
    } else {
      revealCell(hit.r, hit.c);
    }
  });

  // Topbar controls
  dom.diffSwitch.addEventListener('click', (e) => {
    const btn = e.target.closest('.seg-btn');
    if (!btn || !btn.dataset.diff) return;
    setDifficulty(btn.dataset.diff);
  });

  dom.flagModeBtn.addEventListener('click', () => toggleFlagMode());
  dom.hintBtn.addEventListener('click', () => triggerSafeHint());
  dom.restartBtn.addEventListener('click', () => restart());
  dom.soundBtn.addEventListener('click', () => toggleSound());
  dom.themeBtn.addEventListener('click', () => toggleTheme());
  dom.playAgainBtn.addEventListener('click', () => restart());
  dom.inspectBoardBtn.addEventListener('click', () => hideResultCard());

  // Keyboard shortcuts
  window.addEventListener('keydown', (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const tag = document.activeElement && document.activeElement.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;

    const key = e.key.toLowerCase();
    if (key === 'f') {
      e.preventDefault();
      toggleFlagMode();
    } else if (key === 'h') {
      e.preventDefault();
      triggerSafeHint();
    } else if (key === 'r') {
      e.preventDefault();
      restart();
    } else if (key === 'm') {
      e.preventDefault();
      toggleSound();
    } else if (key === 't') {
      e.preventDefault();
      toggleTheme();
    } else if (key === '1') {
      setDifficulty('beginner');
    } else if (key === '2') {
      setDifficulty('intermediate');
    } else if (key === '3') {
      setDifficulty('expert');
    } else if (key === 'escape' && !dom.resultOverlay.hidden) {
      hideResultCard();
    }
  });

  // Responsive dynamic cell sizing
  if (typeof ResizeObserver !== 'undefined') {
    const ro = new ResizeObserver(() => updateBoardMetrics());
    ro.observe(dom.stage);
  }
  window.addEventListener('resize', updateBoardMetrics);

  /* ==========================================================================
     Debug / Automated Testing API
     ========================================================================== */
  window.__minesDebug = {
    get state() {
      return state;
    },
    revealCell,
    toggleFlag,
    chordCell,
    hint: triggerSafeHint,
    restart,
    setDifficulty
  };

  /* ==========================================================================
     Initial Boot
     ========================================================================== */
  document.documentElement.setAttribute('data-theme', state.theme);
  restart();
})();
