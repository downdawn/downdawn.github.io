import * as THREE from 'three';

const SAVE_KEY = 'downdawn_pelican3d_v1';
const LANES = [-2.15, 0, 2.15];

const WARDROBE_ITEMS = [
  { id: 'sailor', name: '⚓ 水手小帽', req: 0 },
  { id: 'shades', name: '🕶️ 冲浪墨镜', req: 10 },
  { id: 'scarf', name: '🧣 海岸围巾', req: 25 },
  { id: 'crown', name: '👑 栈道王冠', req: 50 }
];

function loadProgress() {
  try {
    const raw = JSON.parse(localStorage.getItem(SAVE_KEY) || '{}');
    return {
      bestScore: Number(raw.bestScore || 0),
      totalFish: Number(raw.totalFish || 0),
      equipped: Array.isArray(raw.equipped) ? raw.equipped : ['sailor']
    };
  } catch {
    return { bestScore: 0, totalFish: 0, equipped: ['sailor'] };
  }
}

function saveProgress(p) {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(p));
  } catch {}
}

// 零外部文件轻快海滨合成音效
function createAudio() {
  let ctx = null;
  let enabled = true;

  function ensure() {
    if (!enabled) return null;
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
    }
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    return ctx;
  }

  function tone(f1, f2, dur, type = 'triangle', vol = 0.08, delay = 0) {
    const ac = ensure();
    if (!ac) return;
    const t0 = ac.currentTime + delay;
    const osc = ac.createOscillator();
    const g = ac.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(f1, t0);
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, f2), t0 + dur);
    g.gain.setValueAtTime(vol, t0);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(g);
    g.connect(ac.destination);
    osc.start(t0);
    osc.stop(t0 + dur);
  }

  return {
    isEnabled: () => enabled,
    setEnabled(v) { enabled = Boolean(v); },
    bell() {
      tone(1560, 1560, 0.22, 'sine', 0.09, 0);
      tone(2090, 2090, 0.28, 'sine', 0.07, 0.07);
    },
    jump() {
      tone(300, 620, 0.14, 'triangle', 0.08);
    },
    fish(isGold) {
      tone(isGold ? 660 : 520, isGold ? 1180 : 840, 0.12, 'sine', 0.09);
      if (isGold) tone(880, 1520, 0.16, 'sine', 0.08, 0.08);
    },
    crash() {
      tone(210, 65, 0.28, 'sawtooth', 0.09);
    },
    unlock() {
      tone(523, 523, 0.1, 'triangle', 0.08, 0);
      tone(659, 659, 0.1, 'triangle', 0.08, 0.09);
      tone(784, 1046, 0.2, 'sine', 0.09, 0.18);
    }
  };
}

// 程序化木栈道纹理（零外部贴图，永不断链）
function createBoardwalkTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');

  ctx.fillStyle = '#8b5e3c';
  ctx.fillRect(0, 0, 512, 512);

  const plankH = 32;
  for (let y = 0; y < 512; y += plankH) {
    const shade = ((y * 17) % 24) - 12;
    ctx.fillStyle = `rgb(${136 + shade}, ${93 + Math.round(shade * 0.7)}, ${60 + Math.round(shade * 0.5)})`;
    ctx.fillRect(0, y + 1, 512, plankH - 2);

    // 细腻木纹
    ctx.strokeStyle = 'rgba(65, 38, 18, 0.18)';
    ctx.lineWidth = 1.2;
    for (let k = 0; k < 5; k++) {
      ctx.beginPath();
      const gy = y + 5 + k * 5.5;
      ctx.moveTo(0, gy);
      ctx.bezierCurveTo(170, gy + ((k % 2) ? 2 : -2), 340, gy - ((k % 2) ? 2 : -2), 512, gy);
      ctx.stroke();
    }

    // 板缝
    ctx.fillStyle = '#4e311c';
    ctx.fillRect(0, y, 512, 2);

    // 钉子孔
    ctx.fillStyle = '#3b2415';
    for (const nx of [28, 178, 334, 484]) {
      ctx.beginPath();
      ctx.arc(nx, y + 8, 2.2, 0, Math.PI * 2);
      ctx.arc(nx, y + plankH - 8, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 14);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// 两段式 2-Bone 逆向运动学（YZ 平面精准锁定脚踏板）
function alignLimb(mesh, pA, pB) {
  const dir = new THREE.Vector3().subVectors(pB, pA);
  const len = dir.length();
  mesh.position.copy(pA).addScaledVector(dir, 0.5);
  mesh.scale.set(1, len, 1);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
}

function solveKneeYZ(hip, foot, L1, L2) {
  const dy = foot.y - hip.y;
  const dz = foot.z - hip.z;
  const dist = Math.min(L1 + L2 - 0.01, Math.max(0.05, Math.hypot(dy, dz)));
  const a = (L1 * L1 + dist * dist - L2 * L2) / (2 * dist);
  const h = Math.sqrt(Math.max(0, L1 * L1 - a * a));
  const midY = hip.y + (a * dy) / dist;
  const midZ = hip.z + (a * dz) / dist;
  // 膝盖向车头方向(-Z)与下方自然弯折
  const perpY = -dz / dist;
  const perpZ = dy / dist;
  const sign = perpZ < 0 ? 1 : -1;
  return new THREE.Vector3((hip.x + foot.x) * 0.5, midY + h * perpY * sign, midZ + h * perpZ * sign);
}

// 建造完整 3D 沙滩巡航车 + 逆向运动学美洲白鹈鹕
function buildPelicanCyclist() {
  const root = new THREE.Group();
  const bikeTilt = new THREE.Group();
  root.add(bikeTilt);

  const frameMat = new THREE.MeshStandardMaterial({ color: 0x3b82c4, roughness: 0.32, metalness: 0.45 });
  const chromeMat = new THREE.MeshStandardMaterial({ color: 0xe6edf5, roughness: 0.2, metalness: 0.85 });
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x22262b, roughness: 0.85 });
  const whiteWallMat = new THREE.MeshStandardMaterial({ color: 0xf4efe6, roughness: 0.65 });
  const leatherMat = new THREE.MeshStandardMaterial({ color: 0x7a4424, roughness: 0.72 });
  const basketMat = new THREE.MeshStandardMaterial({ color: 0xc59356, roughness: 0.82 });

  // 建造辐条轮子
  function makeWheel() {
    const g = new THREE.Group();
    const tire = new THREE.Mesh(new THREE.TorusGeometry(0.44, 0.055, 12, 32), tireMat);
    tire.rotation.y = Math.PI / 2;
    tire.castShadow = true;
    g.add(tire);

    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.385, 0.022, 10, 32), whiteWallMat);
    rim.rotation.y = Math.PI / 2;
    g.add(rim);

    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.14, 12), chromeMat);
    hub.rotation.z = Math.PI / 2;
    g.add(hub);

    for (let i = 0; i < 8; i++) {
      const sp = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.76, 6), chromeMat);
      sp.rotation.x = (i * Math.PI) / 8;
      g.add(sp);
    }
    return g;
  }

  const rearWheel = makeWheel();
  rearWheel.position.set(0, 0.44, 0.72);
  bikeTilt.add(rearWheel);

  // 前叉与车把转向组
  const steerGroup = new THREE.Group();
  steerGroup.position.set(0, 0.88, -0.52);
  bikeTilt.add(steerGroup);

  const frontWheel = makeWheel();
  frontWheel.position.set(0, -0.44, -0.2);
  steerGroup.add(frontWheel);

  // 辅助管件函数
  function makeTube(p1, p2, radius, mat) {
    const v1 = new THREE.Vector3(...p1);
    const v2 = new THREE.Vector3(...p2);
    const dir = new THREE.Vector3().subVectors(v2, v1);
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, dir.length(), 10), mat);
    mesh.position.copy(v1).addScaledVector(dir, 0.5);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    mesh.castShadow = true;
    return mesh;
  }

  // 主车架三角管
  const bb = [0, 0.44, 0.08]; // Bottom bracket
  const seatTop = [0, 0.96, 0.25];
  const headTop = [0, 0.96, -0.48];
  const headBot = [0, 0.78, -0.55];
  const rearAxleL = [-0.07, 0.44, 0.72];
  const rearAxleR = [0.07, 0.44, 0.72];

  bikeTilt.add(
    makeTube(bb, seatTop, 0.03, frameMat),
    makeTube(bb, headBot, 0.032, frameMat),
    makeTube(seatTop, headTop, 0.028, frameMat),
    makeTube(headBot, headTop, 0.036, frameMat),
    makeTube(bb, rearAxleL, 0.02, frameMat),
    makeTube(bb, rearAxleR, 0.02, frameMat),
    makeTube(seatTop, rearAxleL, 0.018, frameMat),
    makeTube(seatTop, rearAxleR, 0.018, frameMat)
  );

  // 前叉、海鸥弯把、车铃、车灯、木头鱼筐
  steerGroup.add(
    makeTube([-0.06, -0.44, -0.2], [-0.04, 0.02, -0.02], 0.022, frameMat),
    makeTube([0.06, -0.44, -0.2], [0.04, 0.02, -0.02], 0.022, frameMat),
    makeTube([0, 0.02, -0.02], [0, 0.3, 0.03], 0.024, chromeMat),
    makeTube([-0.34, 0.3, 0.08], [0, 0.3, 0.02], 0.02, chromeMat),
    makeTube([0.34, 0.3, 0.08], [0, 0.3, 0.02], 0.02, chromeMat),
    makeTube([-0.34, 0.3, 0.08], [-0.42, 0.28, 0.2], 0.025, leatherMat),
    makeTube([0.34, 0.3, 0.08], [0.42, 0.28, 0.2], 0.025, leatherMat)
  );

  // 车铃与暖光前灯
  const bell = new THREE.Mesh(new THREE.SphereGeometry(0.04, 12, 8), new THREE.MeshStandardMaterial({ color: 0xf59e0b, metalness: 0.7, roughness: 0.2 }));
  bell.position.set(0.22, 0.34, 0.05);
  steerGroup.add(bell);

  const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.065, 0.11, 12), chromeMat);
  lamp.rotation.x = Math.PI / 2;
  lamp.position.set(0, 0.08, -0.14);
  steerGroup.add(lamp);

  // 车头木头鱼筐
  const basketGroup = new THREE.Group();
  basketGroup.position.set(0, 0.14, -0.22);
  const basketBox = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.26, 0.32), basketMat);
  basketBox.castShadow = true;
  basketGroup.add(basketBox);
  const basketInner = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.22, 0.26), new THREE.MeshStandardMaterial({ color: 0x6b4423, roughness: 0.9 }));
  basketInner.position.y = 0.03;
  basketGroup.add(basketInner);
  steerGroup.add(basketGroup);

  // 筐里已抓到的小鱼展示槽
  const basketFishMeshes = [];
  for (let i = 0; i < 6; i++) {
    const fm = new THREE.Mesh(
      new THREE.ConeGeometry(0.045, 0.18, 6),
      new THREE.MeshStandardMaterial({ color: i % 2 === 0 ? 0x93c5fd : 0xfbbf24, metalness: 0.4, roughness: 0.3 })
    );
    fm.position.set(-0.14 + (i % 3) * 0.14, 0.17, -0.04 + Math.floor(i / 3) * 0.09);
    fm.rotation.z = (i % 2 ? 0.35 : -0.35);
    fm.visible = false;
    basketGroup.add(fm);
    basketFishMeshes.push(fm);
  }

  // 复古皮车座
  const saddle = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.07, 0.32), leatherMat);
  saddle.position.set(0, 1.0, 0.26);
  saddle.castShadow = true;
  bikeTilt.add(saddle);

  // 44 齿牙盘与旋转脚踏板
  const crankGroup = new THREE.Group();
  crankGroup.position.set(0, 0.44, 0.08);
  bikeTilt.add(crankGroup);

  const chainring = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.025, 20), chromeMat);
  chainring.rotation.z = Math.PI / 2;
  chainring.position.x = 0.08;
  crankGroup.add(chainring);

  const crankR = 0.19;
  const armL = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.03, crankR), chromeMat);
  armL.position.set(-0.12, 0, crankR * 0.5);
  crankGroup.add(armL);
  const armR = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.03, crankR), chromeMat);
  armR.position.set(0.12, 0, -crankR * 0.5);
  crankGroup.add(armR);

  const pedalGeo = new THREE.BoxGeometry(0.12, 0.025, 0.08);
  const pedalL = new THREE.Mesh(pedalGeo, tireMat);
  pedalL.position.set(-0.18, 0, crankR);
  crankGroup.add(pedalL);
  const pedalR = new THREE.Mesh(pedalGeo, tireMat);
  pedalR.position.set(0.18, 0, -crankR);
  crankGroup.add(pedalR);

  // === 真 3D 美洲白鹈鹕 ===
  const featherWhite = new THREE.MeshStandardMaterial({ color: 0xfbfaf7, roughness: 0.72 });
  const featherTip = new THREE.MeshStandardMaterial({ color: 0x1e242b, roughness: 0.78 });
  const beakMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.45 });
  const pouchMat = new THREE.MeshStandardMaterial({ color: 0xfbbf24, roughness: 0.55 });
  const footMat = new THREE.MeshStandardMaterial({ color: 0xea7a26, roughness: 0.6 });

  const pelicanGroup = new THREE.Group();
  pelicanGroup.position.set(0, 1.04, 0.24);
  bikeTilt.add(pelicanGroup);

  // 圆润身躯 + 尾羽
  const torso = new THREE.Mesh(new THREE.SphereGeometry(0.28, 18, 16), featherWhite);
  torso.scale.set(0.92, 1.05, 1.28);
  torso.position.set(0, 0.2, 0.02);
  torso.castShadow = true;
  pelicanGroup.add(torso);

  const tail = new THREE.Mesh(new THREE.ConeGeometry(0.15, 0.34, 8), featherTip);
  tail.rotation.x = Math.PI * 0.62;
  tail.position.set(0, 0.16, 0.42);
  pelicanGroup.add(tail);

  // 左右翅膀（向车把优雅伸出，带黑色翼尖）
  function makeWing(side) {
    const wg = new THREE.Group();
    wg.position.set(side * 0.23, 0.26, -0.05);
    const upper = new THREE.Mesh(new THREE.SphereGeometry(0.15, 12, 10), featherWhite);
    upper.scale.set(0.48, 0.72, 1.65);
    upper.position.set(side * 0.06, -0.03, -0.18);
    upper.rotation.y = -side * 0.24;
    upper.castShadow = true;
    wg.add(upper);

    const tip = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.12, 0.26), featherTip);
    tip.position.set(side * 0.14, -0.08, -0.44);
    tip.rotation.y = -side * 0.18;
    wg.add(tip);
    return wg;
  }
  const wingL = makeWing(-1);
  const wingR = makeWing(1);
  pelicanGroup.add(wingL, wingR);

  // 优雅 S 形弯曲长脖（CatmullRomCurve3）
  const neckCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.38, -0.18),
    new THREE.Vector3(0, 0.56, -0.08),
    new THREE.Vector3(0, 0.76, -0.18),
    new THREE.Vector3(0, 0.88, -0.25)
  ]);
  const neck = new THREE.Mesh(new THREE.TubeGeometry(neckCurve, 16, 0.085, 12, false), featherWhite);
  neck.castShadow = true;
  pelicanGroup.add(neck);

  // 头部与大长嘴喉囊
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.9, -0.26);
  pelicanGroup.add(headGroup);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.135, 16, 14), featherWhite);
  head.scale.set(0.95, 0.95, 1.15);
  head.castShadow = true;
  headGroup.add(head);

  // 双眼
  const eyeGeo = new THREE.SphereGeometry(0.026, 10, 8);
  const eyeMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.1 });
  const eyeL = new THREE.Mesh(eyeGeo, eyeMat);
  eyeL.position.set(-0.105, 0.035, -0.055);
  const eyeR = new THREE.Mesh(eyeGeo, eyeMat);
  eyeR.position.set(0.105, 0.035, -0.055);
  headGroup.add(eyeL, eyeR);

  // 标志性橘黄长喙 + 鼓囊囊喉囊
  const upperBeak = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.052, 0.54), beakMat);
  upperBeak.position.set(0, 0.01, -0.35);
  upperBeak.castShadow = true;
  headGroup.add(upperBeak);

  const pouch = new THREE.Mesh(new THREE.SphereGeometry(0.125, 14, 12), pouchMat);
  pouch.scale.set(0.46, 0.72, 1.95);
  pouch.position.set(0, -0.075, -0.31);
  pouch.castShadow = true;
  headGroup.add(pouch);

  // === 4 件可穿戴 3D 装扮 ===
  // 1. 水手小帽
  const hatSailor = new THREE.Group();
  hatSailor.position.set(0, 0.13, 0.01);
  const hatCrown = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.09, 0.09, 16), featherWhite);
  const hatBand = new THREE.Mesh(new THREE.CylinderGeometry(0.096, 0.096, 0.025, 16), new THREE.MeshStandardMaterial({ color: 0x1d4ed8 }));
  hatBand.position.y = -0.032;
  hatSailor.add(hatCrown, hatBand);
  headGroup.add(hatSailor);

  // 2. 冲浪黑墨镜
  const shades = new THREE.Group();
  shades.position.set(0, 0.035, -0.125);
  const lensMat = new THREE.MeshStandardMaterial({ color: 0x090d16, metalness: 0.7, roughness: 0.1 });
  const lensL = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.055, 0.02), lensMat);
  lensL.position.x = -0.068;
  const lensR = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.055, 0.02), lensMat);
  lensR.position.x = 0.068;
  const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.016, 0.02), chromeMat);
  shades.add(lensL, lensR, bridge);
  shades.visible = false;
  headGroup.add(shades);

  // 3. 海岸彩虹围巾
  const scarf = new THREE.Group();
  scarf.position.set(0, 0.56, -0.11);
  const scarfRing = new THREE.Mesh(new THREE.TorusGeometry(0.115, 0.038, 10, 20), new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.7 }));
  scarfRing.rotation.x = Math.PI / 2;
  const scarfTail1 = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.02, 0.34), new THREE.MeshStandardMaterial({ color: 0xf59e0b }));
  scarfTail1.position.set(0.05, -0.03, 0.22);
  scarfTail1.rotation.x = 0.2;
  const scarfTail2 = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.02, 0.28), new THREE.MeshStandardMaterial({ color: 0x38bdf8 }));
  scarfTail2.position.set(-0.04, -0.04, 0.2);
  scarfTail2.rotation.x = 0.25;
  scarf.add(scarfRing, scarfTail1, scarfTail2);
  scarf.visible = false;
  pelicanGroup.add(scarf);

  // 4. 栈道王冠
  const crown = new THREE.Group();
  crown.position.set(0, 0.145, 0.0);
  const goldMat = new THREE.MeshStandardMaterial({ color: 0xfbbf24, metalness: 0.85, roughness: 0.2 });
  const cBase = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.085, 0.07, 12), goldMat);
  crown.add(cBase);
  for (let i = 0; i < 5; i++) {
    const a = (i * Math.PI * 2) / 5;
    const spike = new THREE.Mesh(new THREE.ConeGeometry(0.026, 0.075, 5), goldMat);
    spike.position.set(Math.cos(a) * 0.082, 0.06, Math.sin(a) * 0.082);
    crown.add(spike);
  }
  crown.visible = false;
  headGroup.add(crown);

  const accessories = { sailor: hatSailor, shades, scarf, crown };

  // === 真 2-Bone IK 双腿（每帧锁定旋转脚踏板） ===
  const thighGeo = new THREE.CylinderGeometry(0.034, 0.026, 1, 8);
  const shinGeo = new THREE.CylinderGeometry(0.024, 0.02, 1, 8);
  const webFootGeo = new THREE.BoxGeometry(0.12, 0.024, 0.16);

  const legs = [-1, 1].map((side) => {
    const thigh = new THREE.Mesh(thighGeo, footMat);
    const shin = new THREE.Mesh(shinGeo, footMat);
    const webFoot = new THREE.Mesh(webFootGeo, footMat);
    thigh.castShadow = true;
    shin.castShadow = true;
    bikeTilt.add(thigh, shin, webFoot);
    return { side, thigh, shin, webFoot };
  });

  function updatePedaling(crankAngle, t, gulpAmount, steerVal) {
    crankGroup.rotation.x = crankAngle;
    rearWheel.rotation.x = -crankAngle * 1.45;
    frontWheel.rotation.x = -crankAngle * 1.45;
    // 脚踏板保持水平
    pedalL.rotation.x = -crankAngle;
    pedalR.rotation.x = -crankAngle;

    // 实时解算左右腿 2-Bone IK
    for (const leg of legs) {
      const a = leg.side < 0 ? crankAngle : crankAngle + Math.PI;
      const hip = new THREE.Vector3(leg.side * 0.15, 0.96, 0.22);
      const foot = new THREE.Vector3(
        leg.side * 0.18,
        0.44 - Math.sin(a) * crankR + 0.02,
        0.08 + Math.cos(a) * crankR
      );
      const knee = solveKneeYZ(hip, foot, 0.36, 0.38);
      alignLimb(leg.thigh, hip, knee);
      alignLimb(leg.shin, knee, foot);
      leg.webFoot.position.set(foot.x, foot.y, foot.z - 0.03);
    }

    // 头部微动 + 吃鱼喉囊鼓胀 + 围巾迎风飘动 + 车把微转
    steerGroup.rotation.y = -steerVal * 0.22;
    headGroup.rotation.x = Math.sin(t * 5.2) * 0.05 - gulpAmount * 0.22;
    headGroup.rotation.y = -steerVal * 0.24;
    pouch.scale.set(0.46 + gulpAmount * 0.28, 0.72 + gulpAmount * 0.38, 1.95 + gulpAmount * 0.15);
    wingL.rotation.z = Math.sin(t * 6) * 0.04;
    wingR.rotation.z = -Math.sin(t * 6) * 0.04;
    if (scarf.visible) {
      scarfTail1.rotation.y = Math.sin(t * 10) * 0.18;
      scarfTail2.rotation.y = Math.cos(t * 9) * 0.2;
    }
  }

  return {
    root,
    bikeTilt,
    accessories,
    basketFishMeshes,
    updatePedaling
  };
}

function boot() {
  const host = document.getElementById('sceneHost');
  const distEl = document.getElementById('distVal');
  const fishEl = document.getElementById('fishVal');
  const bestEl = document.getElementById('bestVal');
  const menuOverlay = document.getElementById('menuOverlay');
  const menuTitle = document.getElementById('menuTitle');
  const menuDesc = document.getElementById('menuDesc');
  const playBtn = document.getElementById('playBtn');
  const camBtn = document.getElementById('camBtn');
  const bellBtn = document.getElementById('bellBtn');
  const soundBtn = document.getElementById('soundBtn');
  const wardrobeBtn = document.getElementById('wardrobeBtn');
  const wardrobePanel = document.getElementById('wardrobePanel');
  const closeWardrobe = document.getElementById('closeWardrobe');
  const wardrobeList = document.getElementById('wardrobeList');
  const totalFishLabel = document.getElementById('totalFishLabel');
  const toastBanner = document.getElementById('toastBanner');
  const touchBar = document.getElementById('touchBar');
  const btnLeft = document.getElementById('btnLeft');
  const btnJump = document.getElementById('btnJump');
  const btnRight = document.getElementById('btnRight');

  const audio = createAudio();
  const progress = loadProgress();
  bestEl.textContent = String(progress.bestScore);

  let toastTimer = null;
  function showToast(msg) {
    toastBanner.hidden = false;
    toastBanner.textContent = msg;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { toastBanner.hidden = true; }, 2600);
  }

  // === Three.js 场景初始化 ===
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x9bd7f2);
  scene.fog = new THREE.Fog(0xb9e3f7, 36, 118);

  const camera = new THREE.PerspectiveCamera(48, window.innerWidth / window.innerHeight, 0.1, 220);
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
  host.appendChild(renderer.domElement);

  // 温暖阳光海滨光照
  const hemi = new THREE.HemisphereLight(0xdff4ff, 0xe8c99b, 1.05);
  scene.add(hemi);

  const sun = new THREE.DirectionalLight(0xfff4d8, 1.85);
  sun.position.set(16, 28, 14);
  sun.castShadow = true;
  sun.shadow.mapSize.width = 1024;
  sun.shadow.mapSize.height = 1024;
  sun.shadow.camera.near = 2;
  sun.shadow.camera.far = 75;
  sun.shadow.camera.left = -16;
  sun.shadow.camera.right = 16;
  sun.shadow.camera.top = 24;
  sun.shadow.camera.bottom = -20;
  scene.add(sun);

  // 远处太阳光盘与蓬松白云
  const sunDisc = new THREE.Mesh(
    new THREE.SphereGeometry(4.5, 16, 16),
    new THREE.MeshBasicMaterial({ color: 0xfff8dc })
  );
  sunDisc.position.set(36, 30, -95);
  scene.add(sunDisc);

  const clouds = [];
  const cloudMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95 });
  for (let i = 0; i < 8; i++) {
    const cg = new THREE.Group();
    for (let k = 0; k < 3; k++) {
      const puff = new THREE.Mesh(new THREE.SphereGeometry(2.2 + (k === 1 ? 1 : 0), 10, 8), cloudMat);
      puff.position.set((k - 1) * 2.1, k === 1 ? 0.6 : 0, 0);
      puff.scale.set(1.2, 0.65, 0.85);
      cg.add(puff);
    }
    cg.position.set(-28 + (i * 11) % 66, 17 + (i % 3) * 3.5, -18 - i * 13);
    scene.add(cg);
    clouds.push(cg);
  }

  // 木质海滨栈道
  const woodTex = createBoardwalkTexture();
  const deckGeo = new THREE.BoxGeometry(8.0, 0.35, 140);
  const deckMat = new THREE.MeshStandardMaterial({ map: woodTex, roughness: 0.84 });
  const deck = new THREE.Mesh(deckGeo, deckMat);
  deck.position.set(0, -0.175, -52);
  deck.receiveShadow = true;
  scene.add(deck);

  // 金色沙滩（精准限定在 x ∈ [-48, 12.6]，绝不延伸到大海底部穿模）
  const sand = new THREE.Mesh(
    new THREE.PlaneGeometry(60.6, 180),
    new THREE.MeshStandardMaterial({ color: 0xeed4a3, roughness: 0.95 })
  );
  sand.rotation.x = -Math.PI / 2;
  sand.position.set(-17.7, -1.08, -55);
  sand.receiveShadow = true;
  scene.add(sand);

  // 实时波动湛蓝海面（从海岸线 x=12.4 一路铺向右侧天际）
  const oceanGeo = new THREE.PlaneGeometry(118, 180, 28, 40);
  oceanGeo.rotateX(-Math.PI / 2);
  const oceanPos = oceanGeo.attributes.position;
  const oceanBaseY = new Float32Array(oceanPos.count);
  for (let i = 0; i < oceanPos.count; i++) oceanBaseY[i] = oceanPos.getY(i);
  const oceanMat = new THREE.MeshStandardMaterial({
    color: 0x1889b5,
    roughness: 0.24,
    metalness: 0.14,
    flatShading: true
  });
  const ocean = new THREE.Mesh(oceanGeo, oceanMat);
  ocean.position.set(71.4, -1.02, -55);
  scene.add(ocean);

  // 拍岸白浪条
  const foam = new THREE.Mesh(
    new THREE.PlaneGeometry(2.6, 180),
    new THREE.MeshBasicMaterial({ color: 0xf4fbff, transparent: true, opacity: 0.78 })
  );
  foam.rotation.x = -Math.PI / 2;
  foam.position.set(12.5, -0.98, -55);
  scene.add(foam);

  // 栈道两侧循环装饰物：护栏木桩、海滨路灯、摇曳棕榈树、沙滩伞
  const scrollerItems = [];
  const postMat = new THREE.MeshStandardMaterial({ color: 0x6c4529, roughness: 0.9 });
  const ropeMat = new THREE.MeshStandardMaterial({ color: 0xd6ba8a, roughness: 0.95 });
  const lampPostMat = new THREE.MeshStandardMaterial({ color: 0x1e2d3d, metalness: 0.6, roughness: 0.35 });
  const bulbMat = new THREE.MeshBasicMaterial({ color: 0xfff3c4 });
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x7c5334, roughness: 0.9 });
  const leafMat = new THREE.MeshStandardMaterial({ color: 0x2f8f5b, roughness: 0.7 });

  function makePalm() {
    const g = new THREE.Group();
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.28, 4.8, 8), trunkMat);
    trunk.position.y = 2.4;
    trunk.rotation.z = -0.1;
    trunk.castShadow = true;
    g.add(trunk);
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI * 2) / 6;
      const leaf = new THREE.Mesh(new THREE.ConeGeometry(0.45, 2.5, 5), leafMat);
      leaf.position.set(0.25 + Math.cos(a) * 1.1, 4.75, Math.sin(a) * 1.1);
      leaf.rotation.z = -Math.PI * 0.42;
      leaf.rotation.y = -a;
      leaf.castShadow = true;
      g.add(leaf);
    }
    return g;
  }

  for (let i = 0; i < 18; i++) {
    const seg = new THREE.Group();
    const z = 12 - i * 7.5;
    seg.position.z = z;

    // 左右木桩
    for (const sx of [-3.95, 3.95]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 1.05, 8), postMat);
      post.position.set(sx, 0.5, 0);
      post.castShadow = true;
      seg.add(post);

      const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 7.5, 6), ropeMat);
      rail.rotation.x = Math.PI / 2;
      rail.position.set(sx, 0.8, -3.75);
      seg.add(rail);
    }

    // 隔段放路灯与棕榈树
    if (i % 2 === 0) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.1, 4.4, 8), lampPostMat);
      pole.position.set(-4.35, 2.2, 0);
      pole.castShadow = true;
      const globe = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 8), bulbMat);
      globe.position.set(-4.05, 4.35, 0);
      seg.add(pole, globe);
    } else {
      const palm = makePalm();
      palm.position.set(-6.0, -0.9, 0);
      seg.add(palm);
    }

    // 沙滩上的彩色遮阳伞
    if (i % 3 === 1) {
      const uGroup = new THREE.Group();
      uGroup.position.set(8.2, -1.0, 0);
      const uPole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.4, 6), postMat);
      uPole.position.y = 1.2;
      const uTop = new THREE.Mesh(
        new THREE.ConeGeometry(1.75, 0.65, 8),
        new THREE.MeshStandardMaterial({ color: i % 2 === 0 ? 0xf97316 : 0x0ea5e9, roughness: 0.7 })
      );
      uTop.position.y = 2.45;
      uTop.castShadow = true;
      uGroup.add(uPole, uTop);
      seg.add(uGroup);
    }

    scene.add(seg);
    scrollerItems.push(seg);
  }

  // 主角：3D 鹈鹕骑手
  const cyclist = buildPelicanCyclist();
  scene.add(cyclist.root);

  function applyWardrobeVisuals() {
    for (const item of WARDROBE_ITEMS) {
      if (cyclist.accessories[item.id]) {
        cyclist.accessories[item.id].visible = progress.equipped.includes(item.id);
      }
    }
  }

  function renderWardrobeUI() {
    totalFishLabel.textContent = `累计 ${progress.totalFish} 🐟`;
    wardrobeList.innerHTML = '';
    for (const item of WARDROBE_ITEMS) {
      const unlocked = progress.totalFish >= item.req;
      const eq = progress.equipped.includes(item.id);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `wardrobe-item ${eq ? 'is-equipped' : ''} ${!unlocked ? 'is-locked' : ''}`;
      btn.innerHTML = `<span>${item.name}</span><small>${!unlocked ? `需累计 ${item.req} 🐟` : eq ? '已穿戴' : '点击穿戴'}</small>`;
      btn.addEventListener('click', () => {
        if (!unlocked) {
          showToast(`再吃 ${item.req - progress.totalFish} 条鱼即可解锁 ${item.name}`);
          return;
        }
        if (eq) {
          progress.equipped = progress.equipped.filter((x) => x !== item.id);
        } else {
          progress.equipped.push(item.id);
        }
        saveProgress(progress);
        applyWardrobeVisuals();
        renderWardrobeUI();
      });
      wardrobeList.appendChild(btn);
    }
  }
  applyWardrobeVisuals();
  renderWardrobeUI();

  // === 动态障碍物与小鱼工厂 ===
  const activeEntities = [];
  const crabMat = new THREE.MeshStandardMaterial({ color: 0xe11d48, roughness: 0.45 });
  const coneMat = new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.6 });
  const crateMat = new THREE.MeshStandardMaterial({ color: 0xa16207, roughness: 0.85 });
  const silverFishMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, metalness: 0.55, roughness: 0.2 });
  const goldFishMat = new THREE.MeshStandardMaterial({ color: 0xfbbf24, metalness: 0.75, roughness: 0.15 });

  function spawnFish(laneIdx, zPos, isGold) {
    const g = new THREE.Group();
    const mat = isGold ? goldFishMat : silverFishMat;
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 10), mat);
    body.scale.set(0.55, 0.72, 1.45);
    body.castShadow = true;
    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.24, 4), mat);
    tail.rotation.x = Math.PI / 2;
    tail.position.z = 0.36;
    g.add(body, tail);

    // 地面接取光环（对标 Pelican Ride 的清爽引导环）
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.45, 0.6, 24),
      new THREE.MeshBasicMaterial({ color: isGold ? 0xfbbf24 : 0x38bdf8, side: THREE.DoubleSide })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = -0.62;
    g.add(ring);

    g.position.set(LANES[laneIdx], 0.65, zPos);
    scene.add(g);
    activeEntities.push({ kind: 'fish', isGold, lane: laneIdx, mesh: g });
  }

  function spawnObstacle(laneIdx, zPos) {
    const r = Math.random();
    const g = new THREE.Group();
    let kind = 'crab';
    if (r < 0.4) {
      // 精致大红螃蟹（带 6 条腿、竖眼珠和双钳）
      kind = 'crab';
      const shell = new THREE.Mesh(new THREE.SphereGeometry(0.36, 12, 10), crabMat);
      shell.scale.set(1.3, 0.52, 0.88);
      shell.position.y = 0.24;
      shell.castShadow = true;
      g.add(shell);
      const eyeW = new THREE.MeshStandardMaterial({ color: 0xffffff });
      const eyeB = new THREE.MeshStandardMaterial({ color: 0x111827 });
      for (const sx of [-0.16, 0.16]) {
        const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.16, 6), crabMat);
        stalk.position.set(sx, 0.42, -0.18);
        const eb = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), eyeW);
        eb.position.set(sx, 0.5, -0.18);
        const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.028, 6, 6), eyeB);
        pupil.position.set(sx, 0.5, -0.22);
        g.add(stalk, eb, pupil);
      }
      for (const sx of [-0.46, 0.46]) {
        const claw = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 8), crabMat);
        claw.scale.set(1.15, 0.8, 1.3);
        claw.position.set(sx, 0.36, -0.34);
        g.add(claw);
        for (const lz of [-0.14, 0, 0.14]) {
          const leg = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.045, 0.05), crabMat);
          leg.position.set(sx * 1.1, 0.12, lz);
          leg.rotation.z = sx > 0 ? -0.45 : 0.45;
          g.add(leg);
        }
      }
    } else if (r < 0.72) {
      // 栈道维修红白路障
      kind = 'barrier';
      const legL = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.72, 0.1), postMat);
      legL.position.set(-0.62, 0.36, 0);
      const legR = legL.clone();
      legR.position.x = 0.62;
      const bar = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.28, 0.14), coneMat);
      bar.position.y = 0.58;
      bar.castShadow = true;
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.29, 0.15), new THREE.MeshStandardMaterial({ color: 0xffffff }));
      stripe.position.y = 0.58;
      g.add(legL, legR, bar, stripe);
    } else {
      // 散落木货箱
      kind = 'crate';
      const box = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.85, 1.1), crateMat);
      box.position.y = 0.425;
      box.castShadow = true;
      g.add(box);
    }

    g.position.set(LANES[laneIdx], 0, zPos);
    scene.add(g);
    activeEntities.push({ kind: 'obstacle', sub: kind, lane: laneIdx, mesh: g, scared: false });
  }

  // === 核心游戏状态 ===
  let playing = false;
  let camMode = 0; // 0 = 追尾, 1 = 45°斜侧电影特写
  let laneIndex = 1;
  let curX = 0;
  let posY = 0;
  let velY = 0;
  let distance = 0;
  let runFish = 0;
  let speed = 15;
  let crankAngle = 0;
  let gulpAmount = 0;
  let spawnAcc = 0;
  let totalTime = 0;

  function clearEntities() {
    while (activeEntities.length) {
      const e = activeEntities.pop();
      scene.remove(e.mesh);
    }
  }

  function updateBasketVisual() {
    const shown = Math.min(cyclist.basketFishMeshes.length, runFish);
    cyclist.basketFishMeshes.forEach((m, idx) => {
      m.visible = idx < shown;
    });
  }

  function startGame() {
    clearEntities();
    playing = true;
    laneIndex = 1;
    curX = 0;
    posY = 0;
    velY = 0;
    distance = 0;
    runFish = 0;
    speed = 16;
    spawnAcc = 0;
    distEl.textContent = '0m';
    fishEl.textContent = '0';
    updateBasketVisual();
    menuOverlay.hidden = true;
    wardrobePanel.hidden = true;
    touchBar.hidden = false;
    // 预生成几条前方的鱼与障碍，开局立刻有目标
    spawnFish(1, -24, false);
    spawnFish(2, -36, true);
    spawnObstacle(0, -44);
  }

  function endGame() {
    playing = false;
    audio.crash();
    touchBar.hidden = true;
    const score = Math.floor(distance) + runFish * 15;
    if (score > progress.bestScore) {
      progress.bestScore = score;
      bestEl.textContent = String(progress.bestScore);
      saveProgress(progress);
    }
    menuTitle.textContent = `骑行结束 · ${Math.floor(distance)}m`;
    menuDesc.textContent = `本局吃掉 ${runFish} 条鱼，综合得分 ${score}（个人纪录 ${progress.bestScore}）。累计已收集 ${progress.totalFish} 条鱼，可点右上角「装扮」给鹈鹕换装！`;
    playBtn.textContent = '再骑一趟';
    menuOverlay.hidden = false;
  }

  function moveLane(delta) {
    if (!playing) return;
    laneIndex = Math.max(0, Math.min(2, laneIndex + delta));
  }

  function triggerJump() {
    if (!playing) return;
    if (posY <= 0.02) {
      velY = 10.6;
      audio.jump();
    }
  }

  function ringBell() {
    audio.bell();
    gulpAmount = 0.7;
    // 按铃可以吓跑前方近处横行的螃蟹！
    let scaredAny = false;
    for (const e of activeEntities) {
      if (e.kind === 'obstacle' && e.sub === 'crab' && e.mesh.position.z < 1 && e.mesh.position.z > -18) {
        e.scared = true;
        scaredAny = true;
      }
    }
    if (scaredAny) showToast('叮当！把前面的大螃蟹吓跑了 🦀');
  }

  // 事件绑定
  playBtn.addEventListener('click', startGame);
  bellBtn.addEventListener('click', ringBell);
  camBtn.addEventListener('click', () => {
    camMode = (camMode + 1) % 2;
    camBtn.textContent = camMode === 0 ? '视角：追尾' : '视角：特写';
  });
  soundBtn.addEventListener('click', () => {
    const next = !audio.isEnabled();
    audio.setEnabled(next);
    soundBtn.setAttribute('aria-pressed', String(next));
    soundBtn.textContent = next ? '音效开' : '静音';
  });
  wardrobeBtn.addEventListener('click', () => {
    wardrobePanel.hidden = !wardrobePanel.hidden;
    renderWardrobeUI();
  });
  closeWardrobe.addEventListener('click', () => { wardrobePanel.hidden = true; });
  btnLeft.addEventListener('pointerdown', () => moveLane(-1));
  btnRight.addEventListener('pointerdown', () => moveLane(1));
  btnJump.addEventListener('pointerdown', triggerJump);

  window.addEventListener('keydown', (e) => {
    if (e.code === 'ArrowLeft' || e.code === 'KeyA') moveLane(-1);
    else if (e.code === 'ArrowRight' || e.code === 'KeyD') moveLane(1);
    else if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW') {
      if (playing) { e.preventDefault(); triggerJump(); }
    } else if (e.code === 'KeyB') {
      ringBell();
    } else if (e.code === 'KeyC') {
      camMode = (camMode + 1) % 2;
      camBtn.textContent = camMode === 0 ? '视角：追尾' : '视角：特写';
    }
  });

  window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  });

  // 供本地真机验收脚本调用（零隐私风险）
  window.__pelican3D = {
    start: startGame,
    setCamMode: (m) => {
      camMode = m;
      camBtn.textContent = camMode === 0 ? '视角：追尾' : '视角：特写';
    },
    jump: triggerJump,
    moveLane,
    ringBell,
    state: () => ({ playing, distance: Math.floor(distance), runFish, camMode })
  };

  const params = new URLSearchParams(window.location.search);
  const posterMode = params.get('poster') === '1';
  if (posterMode) {
    document.body.classList.add('is-poster');
    runFish = 5;
    updateBasketVisual();
  }

  // === 主循环 60fps ===
  let prevTs = performance.now();
  function animate(now) {
    requestAnimationFrame(animate);
    const dt = Math.min(0.05, (now - prevTs) / 1000 || 0.016);
    prevTs = now;
    totalTime += dt;

    const activeSpeed = playing ? speed : 8.5;
    if (playing) {
      speed = Math.min(30, speed + dt * 0.28);
      distance += speed * dt;
      distEl.textContent = `${Math.floor(distance)}m`;
    }

    // 滚动木栈道纹理 & 路侧景物
    woodTex.offset.y -= activeSpeed * dt * 0.1;
    for (const seg of scrollerItems) {
      seg.position.z += activeSpeed * dt;
      if (seg.position.z > 16) seg.position.z -= 18 * 7.5;
    }

    // 云朵缓漂 + 实时顶点波浪
    for (const c of clouds) {
      c.position.x -= dt * 0.35;
      if (c.position.x < -38) c.position.x = 46;
    }
    for (let i = 0; i < oceanPos.count; i++) {
      const ox = oceanPos.getX(i);
      const oz = oceanPos.getZ(i);
      oceanPos.setY(i, oceanBaseY[i] + Math.sin(oz * 0.24 + totalTime * 2.4) * 0.22 + Math.cos(ox * 0.18 + totalTime * 1.7) * 0.14);
    }
    oceanPos.needsUpdate = true;
    foam.position.x = 12.8 + Math.sin(totalTime * 2.2) * 0.65;

    // 鹈鹕变道、倾斜、跳跃物理
    const targetX = LANES[laneIndex];
    const dx = targetX - curX;
    curX += dx * Math.min(1, dt * 11);

    if (posY > 0 || velY > 0) {
      velY -= 28 * dt;
      posY += velY * dt;
      if (posY < 0) { posY = 0; velY = 0; }
    }

    cyclist.root.position.set(curX, posY, 0);
    // 转向时自然倾侧，跳跃时微微翘头（Wheelie！）
    cyclist.bikeTilt.rotation.z = -dx * 0.14;
    cyclist.bikeTilt.rotation.x = posY > 0.05 ? Math.min(0.32, velY * 0.03) : 0;

    crankAngle += activeSpeed * dt * 0.58;
    gulpAmount = Math.max(0, gulpAmount - dt * 2.4);
    cyclist.updatePedaling(crankAngle, totalTime, gulpAmount, dx * 0.55);

    // 游玩状态下刷鱼、刷障碍、碰撞判定
    if (playing) {
      spawnAcc += speed * dt;
      if (spawnAcc > 14.5) {
        spawnAcc = 0;
        const obsLane = Math.floor(Math.random() * 3);
        spawnObstacle(obsLane, -78);

        // 260m 之后偶发双道障碍（始终保留 1 条安全通道）并在安全道刷金鱼或三连鱼奖励
        if (distance > 260 && Math.random() < 0.36) {
          const secondObsLane = (obsLane + 1 + Math.floor(Math.random() * 2)) % 3;
          const safeLane = 3 - obsLane - secondObsLane;
          spawnObstacle(secondObsLane, -78);
          if (Math.random() < 0.45) {
            spawnFish(safeLane, -75, false);
            spawnFish(safeLane, -79.5, true);
            spawnFish(safeLane, -84, false);
          } else {
            spawnFish(safeLane, -78, true);
          }
        } else {
          const fishLane = (obsLane + 1 + Math.floor(Math.random() * 2)) % 3;
          spawnFish(fishLane, -78 - Math.random() * 6, Math.random() < 0.22);
        }
      }

      for (let i = activeEntities.length - 1; i >= 0; i--) {
        const e = activeEntities[i];
        e.mesh.position.z += speed * dt;
        if (e.kind === 'fish') {
          e.mesh.rotation.y += dt * 2.6;
          e.mesh.position.y = 0.68 + Math.sin(totalTime * 4 + i) * 0.12;
          if (Math.abs(e.mesh.position.z) < 1.15 && Math.abs(e.mesh.position.x - curX) < 1.05 && posY < 1.6) {
            const pts = e.isGold ? 3 : 1;
            const prevTotal = progress.totalFish;
            runFish += pts;
            progress.totalFish += pts;
            saveProgress(progress);
            fishEl.textContent = String(runFish);
            gulpAmount = 1.0;
            audio.fish(e.isGold);
            updateBasketVisual();

            // 检查是否解锁新装扮
            for (const item of WARDROBE_ITEMS) {
              if (item.req > 0 && prevTotal < item.req && progress.totalFish >= item.req) {
                audio.unlock();
                if (!progress.equipped.includes(item.id)) {
                  progress.equipped.push(item.id);
                  saveProgress(progress);
                  applyWardrobeVisuals();
                }
                showToast(`🎉 解锁并戴上新装扮：${item.name}！`);
              }
            }
            scene.remove(e.mesh);
            activeEntities.splice(i, 1);
            continue;
          }
        } else {
          if (e.scared) {
            e.mesh.position.x += dt * 11;
          } else if (Math.abs(e.mesh.position.z) < 0.92 && Math.abs(e.mesh.position.x - curX) < 0.92 && posY < 0.72) {
            endGame();
            break;
          }
        }

        if (e.mesh.position.z > 10) {
          scene.remove(e.mesh);
          activeEntities.splice(i, 1);
        }
      }
    }

    // 丝滑电影机位追踪
    const targetCamPos = new THREE.Vector3();
    const targetLook = new THREE.Vector3();
    if (posterMode) {
      // 海报拍摄机位：经典海滨斜侧特写（鹈鹕骑车 + 鱼筐满载 + 木栈道 + 碧海蓝天）
      camera.position.set(-2.95, 1.85, 2.35);
      camera.lookAt(0.25, 1.05, -1.6);
      renderer.render(scene, camera);
      return;
    }

    if (!playing) {
      // 开局展示态：让鹈鹕落在画面右侧三分之一处，绝不被左侧卡片遮挡！
      targetCamPos.set(-3.1 + Math.sin(totalTime * 0.4) * 0.25, 2.05, 2.6);
      targetLook.set(-1.35, 1.0, -1.1);
    } else if (camMode === 0) {
      // 经典畅快追尾视角
      targetCamPos.set(curX * 0.55, 3.6 + posY * 0.25, 6.2);
      targetLook.set(curX * 0.35, 1.15, -10);
    } else {
      // 电影侧方特写视角（近距离看 IK 踩脚踏！）
      targetCamPos.set(curX - 3.6, 2.05 + posY * 0.2, 2.3);
      targetLook.set(curX + 0.4, 1.0, -3.2);
    }

    camera.position.lerp(targetCamPos, Math.min(1, dt * 6));
    camera.lookAt(targetLook);

    renderer.render(scene, camera);
  }

  requestAnimationFrame(animate);
}

boot();
