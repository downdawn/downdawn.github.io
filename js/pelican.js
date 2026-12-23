const BEST_KEY = 'ever_dawn_pelican_best_v2';

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function rgbMix(a, b, t) {
  return `rgb(${Math.round(lerp(a[0], b[0], t))},${Math.round(lerp(a[1], b[1], t))},${Math.round(lerp(a[2], b[2], t))})`;
}

// 零外部文件纯原生 Web Audio 海岸合成音效
function createSynth() {
  let ctx = null;
  let enabled = true;

  function ensure() {
    if (!enabled) return null;
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
    }
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    return ctx;
  }

  function beep(freqStart, freqEnd, duration, type = 'triangle', gainVal = 0.08) {
    const ac = ensure();
    if (!ac) return;
    const now = ac.currentTime;
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), now + duration);
    gain.gain.setValueAtTime(gainVal, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain);
    gain.connect(ac.destination);
    osc.start(now);
    osc.stop(now + duration);
  }

  return {
    setEnabled(val) {
      enabled = Boolean(val);
    },
    isEnabled() {
      return enabled;
    },
    jump(isDouble) {
      beep(isDouble ? 420 : 280, isDouble ? 760 : 520, 0.11, 'triangle', 0.07);
    },
    star(combo) {
      const base = 540 + Math.min(combo, 5) * 75;
      beep(base, base * 1.45, 0.12, 'sine', 0.08);
    },
    coffee() {
      beep(380, 620, 0.09, 'triangle', 0.08);
      setTimeout(() => beep(620, 920, 0.14, 'sine', 0.08), 85);
    },
    smash() {
      beep(240, 90, 0.12, 'sawtooth', 0.06);
    },
    crash() {
      beep(190, 58, 0.24, 'sawtooth', 0.09);
    }
  };
}

export function initPelicanGame() {
  const canvas = document.getElementById('pelicanCanvas');
  const ctx = canvas.getContext('2d');
  const overlay = document.getElementById('gameOverlay');
  const overlayTitle = document.getElementById('gameOverlayTitle');
  const overlayDesc = document.getElementById('gameOverlayDesc');
  const startBtn = document.getElementById('gameStartBtn');
  const exportBtn = document.getElementById('exportRunBtn');
  const scoreEl = document.getElementById('gameScore');
  const bestEl = document.getElementById('gameBest');
  const stageEl = document.getElementById('gameStageLabel');
  const soundBtn = document.getElementById('soundToggleBtn');
  const soundLabel = document.getElementById('soundLabel');

  const synth = createSynth();
  const W = 960;
  const H = 330;
  const GROUND_Y = 272;

  function resizeHiDpi() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = W * dpr;
    canvas.height = H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  resizeHiDpi();

  if (soundBtn) {
    soundBtn.addEventListener('click', () => {
      const next = !synth.isEnabled();
      synth.setEnabled(next);
      soundBtn.setAttribute('aria-pressed', String(next));
      if (soundLabel) soundLabel.textContent = next ? '音效开' : '静音';
    });
  }

  let bestScore = 0;
  try {
    bestScore = Number(localStorage.getItem(BEST_KEY) || 0);
  } catch {
    bestScore = 0;
  }
  bestEl.textContent = String(bestScore).padStart(4, '0');

  let running = false;
  let rafId = null;
  let lastTime = 0;
  let clockSec = 0;
  let score = 0;
  let speed = 355;
  let distance = 0;
  let shieldTimer = 0;
  let shakeTimer = 0;
  let spawnTimer = 0.85;
  let pickupTimer = 1.1;
  let wheelAngle = 0;
  let starsCollected = 0;
  let starCombo = 0;
  let comboExpire = 0;

  const player = {
    x: 138,
    y: GROUND_Y,
    vy: 0,
    jumpsLeft: 2
  };

  let obstacles = [];
  let pickups = [];
  let particles = [];
  let floatTexts = [];
  let afterimages = [];

  function resetRun() {
    score = 0;
    speed = 355;
    distance = 0;
    shieldTimer = 0;
    shakeTimer = 0;
    spawnTimer = 0.85;
    pickupTimer = 1.0;
    starsCollected = 0;
    starCombo = 0;
    comboExpire = 0;
    player.y = GROUND_Y;
    player.vy = 0;
    player.jumpsLeft = 2;
    obstacles = [];
    pickups = [];
    particles = [];
    floatTexts = [];
    afterimages = [];
    scoreEl.textContent = '0000';
    stageEl.textContent = '阶段：深夜环岛路';
  }

  function spawnParticles(x, y, color, count = 8) {
    for (let i = 0; i < count; i++) {
      particles.push({
        x,
        y,
        vx: -90 + Math.random() * 170,
        vy: -160 + Math.random() * 120,
        life: 0.42 + Math.random() * 0.25,
        color,
        r: 2 + Math.random() * 2.6
      });
    }
  }

  function addFloatText(x, y, text, color) {
    floatTexts.push({ x, y, text, color, life: 0.9 });
  }

  function jump() {
    if (!running) return;
    if (player.jumpsLeft > 0) {
      const isDouble = player.jumpsLeft === 1;
      player.vy = isDouble ? -495 : -560;
      player.jumpsLeft -= 1;
      synth.jump(isDouble);
      spawnParticles(player.x - 10, player.y, isDouble ? '#FDE047' : '#68C3E2', isDouble ? 10 : 7);
    }
  }

  function fastDrop() {
    if (!running) return;
    if (player.y < GROUND_Y - 6 && player.vy < 460) {
      player.vy = 620;
      spawnParticles(player.x, player.y - 22, '#9AD8EE', 5);
    }
  }

  function getDawnProgress() {
    return Math.min(1, score / 900);
  }

  function drawStarShape(x, y, outerR, innerR, rot) {
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const r = i % 2 === 0 ? outerR : innerR;
      const a = rot + (i * Math.PI) / 5 - Math.PI / 2;
      const px = x + Math.cos(a) * r;
      const py = y + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
  }

  function drawPalmTree(x, baseY, scale, alpha) {
    ctx.save();
    ctx.translate(x, baseY);
    ctx.scale(scale, scale);
    ctx.globalAlpha = alpha;
    // 弯曲树干
    ctx.strokeStyle = '#183044';
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(6, -34, -4, -68);
    ctx.stroke();
    // 棕榈叶冠
    ctx.strokeStyle = '#1D4255';
    ctx.lineWidth = 4;
    const fronds = [
      [-4, -68, -32, -62],
      [-4, -68, -24, -84],
      [-4, -68, 22, -82],
      [-4, -68, 28, -58],
      [-4, -68, 0, -90]
    ];
    for (const [x0, y0, x1, y1] of fronds) {
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.quadraticCurveTo((x0 + x1) / 2, y1 - 8, x1, y1);
      ctx.stroke();
    }
    ctx.restore();
    ctx.globalAlpha = 1;
  }

  function drawSky(t) {
    const top = rgbMix([9, 19, 32], [35, 68, 102], t);
    const mid = rgbMix([18, 38, 60], [136, 90, 78], t);
    const low = rgbMix([26, 54, 82], [234, 152, 78], t);

    const g = ctx.createLinearGradient(0, 0, 0, GROUND_Y);
    g.addColorStop(0, top);
    g.addColorStop(0.58, mid);
    g.addColorStop(1, low);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, GROUND_Y);

    if (t < 0.78) {
      ctx.fillStyle = `rgba(241, 246, 252, ${(1 - t / 0.78) * 0.8})`;
      const starCoords = [
        [90, 42], [180, 68], [310, 36], [420, 58], [540, 40],
        [680, 54], [790, 34], [890, 64]
      ];
      for (const [sx, sy] of starCoords) {
        ctx.beginPath();
        ctx.arc(sx, sy, 1.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // 破晓朝阳徐徐升起
    const sunY = lerp(255, 114, t);
    ctx.save();
    ctx.fillStyle = `rgba(248, 196, 118, ${0.15 + t * 0.22})`;
    ctx.beginPath();
    ctx.arc(760, sunY, 48, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#FFF0C2';
    ctx.beginPath();
    ctx.arc(760, sunY, 19, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // 远景海岸与灯塔（慢视差）
    const farOffset = (distance * 0.14) % 480;
    ctx.fillStyle = rgbMix([11, 25, 40], [34, 58, 82], t);
    for (let x = -farOffset; x < W + 480; x += 480) {
      ctx.beginPath();
      ctx.moveTo(x, GROUND_Y - 36);
      ctx.quadraticCurveTo(x + 120, GROUND_Y - 76, x + 240, GROUND_Y - 46);
      ctx.quadraticCurveTo(x + 360, GROUND_Y - 68, x + 480, GROUND_Y - 36);
      ctx.lineTo(x + 480, GROUND_Y);
      ctx.lineTo(x, GROUND_Y);
      ctx.fill();
      ctx.fillRect(x + 216, GROUND_Y - 82, 8, 36);
      ctx.fillStyle = '#FDE68A';
      ctx.fillRect(x + 217, GROUND_Y - 88, 6, 6);
      ctx.fillStyle = rgbMix([11, 25, 40], [34, 58, 82], t);
    }

    // 海面与柔光波纹
    ctx.fillStyle = rgbMix([15, 38, 58], [40, 96, 126], t);
    ctx.fillRect(0, GROUND_Y - 34, W, 34);
    ctx.fillStyle = `rgba(253, 230, 138, ${0.18 + t * 0.25})`;
    ctx.fillRect(724, GROUND_Y - 26, 72, 3);
    ctx.fillRect(738, GROUND_Y - 17, 44, 2.5);

    // 环岛路棕榈树剪影（中景视差）
    const palmOffset = (distance * 0.42) % 320;
    for (let x = -palmOffset; x < W + 320; x += 320) {
      drawPalmTree(x + 120, GROUND_Y, 0.85, 0.55);
      drawPalmTree(x + 260, GROUND_Y, 0.65, 0.4);
    }

    // 环岛路沥青与海岸护栏线
    ctx.fillStyle = '#132333';
    ctx.fillRect(0, GROUND_Y, W, H - GROUND_Y);
    ctx.strokeStyle = '#4DB4D7';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, GROUND_Y);
    ctx.lineTo(W, GROUND_Y);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(232, 150, 74, 0.55)';
    ctx.lineWidth = 3;
    ctx.setLineDash([22, 24]);
    ctx.lineDashOffset = (distance * 0.9) % 46;
    ctx.beginPath();
    ctx.moveTo(0, GROUND_Y + 28);
    ctx.lineTo(W, GROUND_Y + 28);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  function drawPelican(x, y, alpha = 1) {
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(x, y);
    const tilt = Math.max(-0.24, Math.min(0.24, player.vy * 0.00046));
    ctx.rotate(tilt);

    if (shieldTimer > 0 && alpha === 1) {
      ctx.strokeStyle = 'rgba(232, 150, 74, 0.9)';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(0, -34, 46, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = 'rgba(232, 150, 74, 0.1)';
      ctx.fill();
    }

    // 地面投影
    if (alpha === 1) {
      const hRatio = Math.max(0.25, 1 - (GROUND_Y - y) / 180);
      ctx.fillStyle = 'rgba(0,0,0,0.28)';
      ctx.beginPath();
      ctx.ellipse(0, GROUND_Y - y + 3, 28 * hRatio, 4 * hRatio, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // 前后公路车轮
    for (const wx of [-22, 24]) {
      ctx.save();
      ctx.translate(wx, -13);
      ctx.rotate(wheelAngle);
      ctx.strokeStyle = '#4DB4D7';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(0, 0, 13, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = '#9AD8EE';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(-13, 0);
      ctx.lineTo(13, 0);
      ctx.moveTo(0, -13);
      ctx.lineTo(0, 13);
      ctx.stroke();
      ctx.restore();
    }

    // 车架与曲柄踏板
    ctx.strokeStyle = '#E8964A';
    ctx.lineWidth = 3;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(-22, -13);
    ctx.lineTo(-2, -32);
    ctx.lineTo(18, -32);
    ctx.lineTo(24, -13);
    ctx.moveTo(-2, -32);
    ctx.lineTo(2, -13);
    ctx.stroke();

    // 动态脚踏连杆
    const pedalX = 2 + Math.cos(wheelAngle) * 7;
    const pedalY = -13 + Math.sin(wheelAngle) * 7;
    ctx.strokeStyle = '#F59E0B';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(-4, -36);
    ctx.lineTo(pedalX, pedalY);
    ctx.stroke();

    ctx.strokeStyle = '#E2E8F0';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(16, -38);
    ctx.lineTo(25, -40);
    ctx.stroke();

    // 鹈鹕身体与头
    ctx.fillStyle = '#F8FAFC';
    ctx.beginPath();
    ctx.ellipse(-6, -42, 15, 9.5, -0.1, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = '#F8FAFC';
    ctx.lineWidth = 6.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(3, -46);
    ctx.quadraticCurveTo(9, -60, 16, -58);
    ctx.stroke();

    ctx.fillStyle = '#F8FAFC';
    ctx.beginPath();
    ctx.arc(16, -59, 5.5, 0, Math.PI * 2);
    ctx.fill();

    // 酷炫小墨镜（致敬五条悟眼罩彩蛋）
    ctx.fillStyle = '#0F172A';
    ctx.fillRect(14, -61.5, 8, 3.2);

    // 标志性大长嘴与喉囊
    ctx.fillStyle = '#F59E0B';
    ctx.beginPath();
    ctx.moveTo(21, -61);
    ctx.lineTo(48, -58);
    ctx.lineTo(21, -54);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#E8964A';
    ctx.beginPath();
    ctx.moveTo(22, -57);
    ctx.quadraticCurveTo(35, -45, 45, -58);
    ctx.closePath();
    ctx.fill();

    // 翅膀扶把
    ctx.strokeStyle = '#CBD5E1';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(-2, -41);
    ctx.quadraticCurveTo(10, -43, 19, -39);
    ctx.stroke();

    ctx.restore();
    ctx.globalAlpha = 1;
  }

  function drawObstacles() {
    for (const o of obstacles) {
      ctx.save();
      ctx.translate(o.x, GROUND_Y);

      if (o.kind === '404') {
        // 环岛路红白施工路障 + 闪烁黄警示灯
        ctx.fillStyle = '#64748B';
        ctx.fillRect(4, -o.h + 14, 4, o.h - 14);
        ctx.fillRect(o.w - 8, -o.h + 14, 4, o.h - 14);
        ctx.fillStyle = '#D95D48';
        ctx.fillRect(0, -o.h + 6, o.w, 20);
        // 白色斜纹
        ctx.fillStyle = '#F8FAFC';
        ctx.beginPath();
        ctx.moveTo(7, -o.h + 6);
        ctx.lineTo(14, -o.h + 6);
        ctx.lineTo(9, -o.h + 26);
        ctx.lineTo(2, -o.h + 26);
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(26, -o.h + 6);
        ctx.lineTo(33, -o.h + 6);
        ctx.lineTo(28, -o.h + 26);
        ctx.lineTo(21, -o.h + 26);
        ctx.fill();
        // 顶部闪烁警示灯
        const blink = Math.sin(clockSec * 12) > 0;
        ctx.fillStyle = blink ? '#FDE047' : '#B45309';
        ctx.beginPath();
        ctx.arc(o.w / 2, -o.h + 2, 4.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#0F172A';
        ctx.font = '700 10px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.fillText('404', o.w / 2, -o.h + 20);
      } else if (o.kind === 'bug') {
        // 赛博机械红甲虫（腿会动）
        const legBob = Math.sin(clockSec * 18) * 3;
        ctx.strokeStyle = '#FCA5A5';
        ctx.lineWidth = 2;
        for (const lx of [8, 21, 34]) {
          ctx.beginPath();
          ctx.moveTo(lx, -10);
          ctx.lineTo(lx - 4, -2 + legBob);
          ctx.moveTo(lx, -10);
          ctx.lineTo(lx + 4, -2 - legBob);
          ctx.stroke();
        }
        ctx.fillStyle = '#DC2626';
        ctx.beginPath();
        ctx.ellipse(o.w / 2, -16, o.w / 2 - 2, 13, 0, 0, Math.PI * 2);
        ctx.fill();
        // 甲壳中线与发光眼
        ctx.strokeStyle = '#7F1D1D';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(6, -16);
        ctx.lineTo(o.w - 6, -16);
        ctx.stroke();
        ctx.fillStyle = '#FEF08A';
        ctx.beginPath();
        ctx.arc(10, -18, 2.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#FFFFFF';
        ctx.font = '700 9.5px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.fillText('BUG', o.w / 2 + 3, -13);
      } else {
        // 冒烟的周五部署过热服务器机柜
        ctx.fillStyle = '#1E293B';
        ctx.fillRect(0, -o.h, o.w, o.h);
        ctx.strokeStyle = '#E8964A';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(0.5, -o.h + 0.5, o.w - 1, o.h - 1);
        // 机架槽位与红灯
        for (let r = 0; r < 3; r++) {
          ctx.fillStyle = '#0F172A';
          ctx.fillRect(5, -o.h + 7 + r * 12, o.w - 10, 8);
          ctx.fillStyle = r === 0 && Math.sin(clockSec * 14) > 0 ? '#EF4444' : '#F59E0B';
          ctx.fillRect(o.w - 11, -o.h + 9 + r * 12, 4, 4);
        }
        // 飘散热烟
        const smokeY = -o.h - 6 - ((clockSec * 18) % 10);
        ctx.fillStyle = 'rgba(203, 213, 225, 0.45)';
        ctx.beginPath();
        ctx.arc(o.w / 2 - 3, smokeY, 5, 0, Math.PI * 2);
        ctx.arc(o.w / 2 + 5, smokeY - 5, 4, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  function drawPickups() {
    for (const p of pickups) {
      ctx.save();
      ctx.translate(p.x, p.y);
      if (p.kind === 'star') {
        // 旋转发光五角星
        ctx.fillStyle = 'rgba(253, 224, 71, 0.22)';
        ctx.beginPath();
        ctx.arc(0, 0, 17, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#FDE047';
        drawStarShape(0, 0, 13, 5.8, clockSec * 2.4);
        ctx.fill();
      } else {
        // 精致冰美式咖啡杯
        ctx.fillStyle = 'rgba(77, 180, 215, 0.2)';
        ctx.beginPath();
        ctx.arc(0, 0, 18, 0, Math.PI * 2);
        ctx.fill();
        // 吸管
        ctx.strokeStyle = '#38BDF8';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(2, -16);
        ctx.lineTo(-1, -4);
        ctx.stroke();
        // 杯身
        ctx.fillStyle = '#78350F';
        ctx.beginPath();
        ctx.moveTo(-9, -6);
        ctx.lineTo(9, -6);
        ctx.lineTo(6.5, 11);
        ctx.lineTo(-6.5, 11);
        ctx.closePath();
        ctx.fill();
        // 顶部冰沫奶盖
        ctx.fillStyle = '#F8FAFC';
        ctx.fillRect(-10, -9, 20, 4);
      }
      ctx.restore();
    }
  }

  function drawEffects() {
    for (const pt of particles) {
      ctx.fillStyle = pt.color;
      ctx.globalAlpha = Math.max(0, pt.life * 1.6);
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    for (const ft of floatTexts) {
      ctx.save();
      ctx.globalAlpha = Math.min(1, ft.life * 1.4);
      ctx.fillStyle = ft.color;
      ctx.font = '700 14px "JetBrains Mono", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(ft.text, ft.x, ft.y);
      ctx.restore();
    }
  }

  function roundRectPath(c, x, y, w, h, r) {
    c.beginPath();
    c.moveTo(x + r, y);
    c.arcTo(x + w, y, x + w, y + h, r);
    c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r);
    c.arcTo(x, y, x + w, y, r);
    c.closePath();
  }

  function buildRunCardDataUrl() {
    const out = document.createElement('canvas');
    out.width = 1200;
    out.height = 600;
    const c = out.getContext('2d');
    const g = c.createLinearGradient(0, 0, 1200, 600);
    g.addColorStop(0, '#0B1724');
    g.addColorStop(1, '#1A3048');
    c.fillStyle = g;
    roundRectPath(c, 0, 0, 1200, 600, 28);
    c.fill();

    c.strokeStyle = '#314D6B';
    c.lineWidth = 2.5;
    roundRectPath(c, 18, 18, 1164, 564, 22);
    c.stroke();

    c.fillStyle = '#E8964A';
    c.font = '700 20px "JetBrains Mono", monospace';
    c.fillText('EVER DAWN · PELICAN CYCLING SPRINT', 60, 82);

    c.fillStyle = '#F4F8FC';
    c.font = '700 50px "PingFang SC", "Microsoft YaHei", sans-serif';
    c.fillText(`破晓骑行得分 ${Math.floor(score)}`, 60, 160);

    c.fillStyle = '#9BB4CC';
    c.font = '500 23px "PingFang SC", "Microsoft YaHei", sans-serif';
    const stageText = score >= 900 ? '已冲破黑夜迎来厦门日出' : score >= 450 ? '已进入海岸晨光赛段' : '正在穿越深夜环岛路';
    c.fillText(`个人纪录：${bestScore}   ·   收获星标：${starsCollected} ★   ·   ${stageText}`, 60, 214);

    // 圆角裁切嵌入游戏实况画布
    c.save();
    roundRectPath(c, 60, 254, 1080, 256, 16);
    c.clip();
    c.drawImage(canvas, 60, 254, 1080, 256);
    c.restore();
    c.strokeStyle = '#385777';
    c.lineWidth = 2;
    roundRectPath(c, 60, 254, 1080, 256, 16);
    c.stroke();

    c.fillStyle = '#7E98B2';
    c.font = '500 19px "JetBrains Mono", monospace';
    c.fillText('never down ever dawn · downdawn.github.io', 60, 552);

    return out.toDataURL('image/png');
  }

  function exportRunPng() {
    const dataUrl = buildRunCardDataUrl();
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = `pelican-sprint-${Math.floor(score)}.png`;
    document.body.appendChild(a);
    a.click();
    a.remove();
  }

  function endRun() {
    running = false;
    cancelAnimationFrame(rafId);
    shakeTimer = 0.22;
    synth.crash();
    const finalScore = Math.floor(score);
    if (finalScore > bestScore) {
      bestScore = finalScore;
      bestEl.textContent = String(bestScore).padStart(4, '0');
      try {
        localStorage.setItem(BEST_KEY, String(bestScore));
      } catch {}
    }
    overlayTitle.textContent = finalScore >= 900 ? `冲破黑夜！得分 ${finalScore}` : `撞上障碍 · 得分 ${finalScore}`;
    overlayDesc.textContent = `本局收获 ${starsCollected} 颗 ★ Star，个人最高纪录 ${bestScore}。再来一局或导出高清战绩图。`;
    startBtn.textContent = '再来一局';
    exportBtn.hidden = false;
    overlay.hidden = false;
  }

  function step(ts) {
    const dt = Math.min(0.04, (ts - lastTime) / 1000 || 0.016);
    lastTime = ts;
    clockSec += dt;

    speed = Math.min(640, speed + dt * 9.5);
    distance += speed * dt;
    score += dt * 36;
    wheelAngle += dt * (speed / 25);
    if (shieldTimer > 0) {
      shieldTimer = Math.max(0, shieldTimer - dt);
      afterimages.push({ x: player.x, y: player.y, life: 0.2 });
    }
    if (shakeTimer > 0) shakeTimer = Math.max(0, shakeTimer - dt);
    if (comboExpire > 0) {
      comboExpire -= dt;
      if (comboExpire <= 0) starCombo = 0;
    }

    player.vy += 1560 * dt;
    player.y += player.vy * dt;
    if (player.y >= GROUND_Y) {
      player.y = GROUND_Y;
      player.vy = 0;
      player.jumpsLeft = 2;
    }

    spawnTimer -= dt;
    if (spawnTimer <= 0) {
      const kinds = [
        { kind: '404', w: 40, h: 42 },
        { kind: 'bug', w: 44, h: 30 },
        { kind: 'push', w: 38, h: 48 }
      ];
      const pick = kinds[Math.floor(Math.random() * kinds.length)];
      obstacles.push({ ...pick, x: W + 30 });
      spawnTimer = Math.max(0.7, 1.5 - (speed - 355) / 500) + Math.random() * 0.45;
    }

    pickupTimer -= dt;
    if (pickupTimer <= 0) {
      pickups.push({
        kind: Math.random() < 0.24 ? 'coffee' : 'star',
        x: W + 40,
        y: GROUND_Y - 60 - Math.random() * 78
      });
      pickupTimer = 1.45 + Math.random() * 1.3;
    }

    const px = player.x - 18;
    const pw = 42;
    const py = player.y - 54;
    const ph = 52;

    obstacles = obstacles.filter((o) => {
      o.x -= speed * dt;
      const hit =
        px < o.x + o.w - 4 &&
        px + pw > o.x + 4 &&
        py + ph > GROUND_Y - o.h + 4 &&
        py < GROUND_Y;
      if (hit) {
        if (shieldTimer > 0) {
          score += 40;
          synth.smash();
          shakeTimer = 0.1;
          spawnParticles(o.x + o.w / 2, GROUND_Y - o.h / 2, '#E8964A', 14);
          addFloatText(o.x + o.w / 2, GROUND_Y - o.h - 8, '+40 撞碎!', '#E8964A');
          return false;
        }
        endRun();
      }
      return o.x + o.w > -24;
    });

    pickups = pickups.filter((p) => {
      p.x -= speed * dt;
      const dx = p.x - player.x;
      const dy = p.y - (player.y - 34);
      if (dx * dx + dy * dy < 38 * 38) {
        if (p.kind === 'star') {
          starCombo += 1;
          comboExpire = 3.2;
          const mult = Math.min(3, starCombo);
          const pts = 25 * mult;
          score += pts;
          starsCollected += 1;
          synth.star(starCombo);
          spawnParticles(p.x, p.y, '#FDE047', 11);
          addFloatText(p.x, p.y - 14, mult > 1 ? `+${pts} ★ x${mult}` : `+${pts} ★`, '#FDE047');
        } else {
          shieldTimer = 4.8;
          synth.coffee();
          spawnParticles(p.x, p.y, '#38BDF8', 14);
          addFloatText(p.x, p.y - 16, '冰美式护盾!', '#38BDF8');
        }
        return false;
      }
      return p.x > -30;
    });

    particles = particles.filter((pt) => {
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.vy += 420 * dt;
      pt.life -= dt;
      return pt.life > 0;
    });

    floatTexts = floatTexts.filter((ft) => {
      ft.y -= 36 * dt;
      ft.life -= dt;
      return ft.life > 0;
    });

    afterimages = afterimages.filter((ai) => {
      ai.x -= speed * dt * 0.4;
      ai.life -= dt;
      return ai.life > 0;
    });

    ctx.save();
    if (shakeTimer > 0) {
      ctx.translate((Math.random() - 0.5) * 6, (Math.random() - 0.5) * 6);
    }

    const dawnT = getDawnProgress();
    drawSky(dawnT);
    drawPickups();
    drawObstacles();
    for (const ai of afterimages) {
      drawPelican(ai.x, ai.y, ai.life * 1.4);
    }
    drawPelican(player.x, player.y, 1);
    drawEffects();
    ctx.restore();

    scoreEl.textContent = String(Math.floor(score)).padStart(4, '0');
    if (shieldTimer > 0) stageEl.textContent = `状态：冰美式护盾冲刺 (${shieldTimer.toFixed(1)}s)`;
    else if (score >= 900) stageEl.textContent = '阶段：金色厦门破晓';
    else if (score >= 450) stageEl.textContent = '阶段：海面微光晨雾';
    else stageEl.textContent = '阶段：深夜环岛路';

    if (running) {
      rafId = requestAnimationFrame(step);
    }
  }

  function startRun() {
    resetRun();
    running = true;
    overlay.hidden = true;
    exportBtn.hidden = true;
    lastTime = performance.now();
    rafId = requestAnimationFrame(step);
  }

  startBtn.addEventListener('click', startRun);
  exportBtn.addEventListener('click', exportRunPng);

  canvas.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    if (running) jump();
  });

  window.addEventListener('keydown', (e) => {
    const tag = document.activeElement?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;
    if (!running) return;
    if (e.code === 'Space' || e.code === 'ArrowUp') {
      e.preventDefault();
      jump();
    } else if (e.code === 'ArrowDown') {
      e.preventDefault();
      fastDrop();
    }
  });

  // 初始静态精致预览帧（带路障、星星和鹈鹕，避免空荡）
  drawSky(0.38);
  obstacles = [{ kind: '404', w: 40, h: 42, x: 560 }, { kind: 'bug', w: 44, h: 30, x: 780 }];
  pickups = [{ kind: 'star', x: 430, y: GROUND_Y - 92 }, { kind: 'coffee', x: 670, y: GROUND_Y - 110 }];
  drawPickups();
  drawObstacles();
  drawPelican(player.x, player.y, 1);

  window.__everDawnGame = {
    exportRunCardDataUrl: () => buildRunCardDataUrl(),
    forceFinishForTest: () => {
      if (running) endRun();
    }
  };

  return {
    focusAndReady() {
      document.getElementById('pelican')?.scrollIntoView({ behavior: 'smooth' });
    }
  };
}
