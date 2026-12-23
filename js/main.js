// EVER DAWN — Real-Time WebGL GLSL Solar Eclipse over Obsidian Ocean
// Film-grade Obsidian-Teal Shadows × Molten Gold Corona × Procedural Ocean Glitter

const VERT_SRC = `
attribute vec2 aPos;
void main() {
  gl_Position = vec4(aPos, 0.0, 1.0);
}
`;

const FRAG_SRC = `
precision highp float;

uniform vec2 uResolution;
uniform float uTime;
uniform float uLoop;       // >= 0.0 triggers seamless 2*PI periodic loop for WebP capture
uniform vec2 uMouse;       // normalized [-1, 1]
uniform float uIgnite;     // 0..1 when holding pointer
uniform float uElevation;  // -0.22..0.32 controlled by scroll

#define PI 3.14159265359

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  float a = hash21(i);
  float b = hash21(i + vec2(1.0, 0.0));
  float c = hash21(i + vec2(0.0, 1.0));
  float d = hash21(i + vec2(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

float fbm(vec2 p) {
  float v = 0.0;
  float amp = 0.5;
  mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
  for (int i = 0; i < 5; i++) {
    v += amp * noise(p);
    p = rot * p * 2.04 + vec2(17.1, 31.7);
    amp *= 0.5;
  }
  return v;
}

vec2 flowOffset(float speed) {
  if (uLoop >= 0.0) {
    float a = uLoop * 2.0 * PI;
    return vec2(cos(a), sin(a)) * (0.38 * speed);
  }
  return vec2(uTime * 0.13 * speed, uTime * 0.055 * speed);
}

float phaseVal(float mult) {
  if (uLoop >= 0.0) {
    return uLoop * 2.0 * PI * mult;
  }
  return uTime * mult;
}

// Render deep obsidian-indigo sky & molten gold solar eclipse
vec3 renderSky(vec2 p, vec2 sunPos, float ignite, float suppressDisk) {
  // Cold obsidian-teal deep atmosphere (cinematic contrast against molten gold)
  vec3 col = mix(vec3(0.008, 0.013, 0.022), vec3(0.003, 0.005, 0.009), smoothstep(0.0, 0.65, p.y));

  // Distant horizon dawn band — tight, disciplined, never muddy
  float horizonBand = exp(-abs(p.y + 0.01) * (8.5 - ignite * 2.2));
  float horizWidth = exp(-pow((p.x - sunPos.x) * 1.05, 2.0));
  vec3 dawnWarm = mix(vec3(0.55, 0.21, 0.08), vec3(0.95, 0.58, 0.24), ignite * 0.6 + 0.4);
  col += dawnWarm * horizonBand * (0.14 + 0.42 * horizWidth) * (1.0 + ignite * 0.65);

  // Faint deep-space teal rim haze at extreme edges
  col += vec3(0.014, 0.032, 0.052) * exp(-max(p.y, 0.0) * 3.8);

  // Fine sparse stars in upper cold vault
  vec2 starUv = p * 58.0;
  vec2 sid = floor(starUv);
  vec2 sf = fract(starUv) - 0.5;
  float sr = hash21(sid);
  if (sr > 0.988 && p.y > 0.06) {
    float twinkle = 0.6 + 0.4 * sin(phaseVal(1.0) + sr * 90.0);
    float starMask = smoothstep(0.20, 0.02, length(sf)) * smoothstep(0.06, 0.45, p.y);
    col += vec3(0.84, 0.91, 1.0) * starMask * twinkle * 0.48;
  }

  vec2 d = p - sunPos;
  float dist = length(d);
  float angle = atan(d.y, d.x);

  // Refined eclipse radius leaving generous cinema headroom
  float sunR = 0.188 - ignite * 0.010;

  // Domain-warped plasma corona
  vec2 warpFlow = flowOffset(1.0);
  vec2 radialDir = d / max(dist, 0.0001);
  vec2 cUv = radialDir * 2.1 + vec2(dist * 3.0, 0.0) + warpFlow;
  float w1 = fbm(cUv);
  float w2 = fbm(cUv * 1.95 - warpFlow * 1.45 + vec2(w1 * 1.5));

  float rays = 0.5 + 0.5 * sin(angle * 8.0 + w1 * 4.5 + phaseVal(1.0) * 0.5);
  float raysFine = 0.5 + 0.5 * cos(angle * 17.0 - w2 * 5.2 - phaseVal(1.0));
  float streamer = mix(rays, raysFine, 0.48);

  // Concentrated volumetric corona (tighter falloff preserves rich dark surround)
  float outerFalloff = exp(-max(dist - sunR, 0.0) * (7.4 - ignite * 2.2));
  float coronaShape = outerFalloff * (0.48 + 0.78 * w2 * (0.55 + 0.6 * streamer));
  vec3 coronaInner = vec3(1.0, 0.93, 0.78);
  vec3 coronaMid = vec3(0.92, 0.48, 0.15);
  vec3 coronaOuter = vec3(0.28, 0.08, 0.04);

  vec3 coronaCol = mix(coronaOuter, coronaMid, smoothstep(0.06, 0.52, outerFalloff));
  coronaCol = mix(coronaCol, coronaInner, smoothstep(0.52, 0.96, outerFalloff));
  col += coronaCol * coronaShape * (1.15 + ignite * 0.85);

  // Razor-sharp molten platinum eclipse ring
  float rimDist = abs(dist - sunR);
  float rim = exp(-rimDist * (115.0 - ignite * 28.0));

  // Asymmetric "first dawn" diamond ring flare on upper-right arc
  float flareAngle = 0.66 - uMouse.x * 0.30;
  float angDelta = atan(sin(angle - flareAngle), cos(angle - flareAngle));
  float diamond = exp(-angDelta * angDelta * 7.5) * exp(-rimDist * 38.0);
  float anamorphic = exp(-abs(d.y - sin(flareAngle) * sunR) * 85.0) * exp(-abs(d.x - cos(flareAngle) * sunR) * 2.8);

  col += vec3(1.0, 0.96, 0.88) * rim * (1.35 + ignite * 0.95);
  col += vec3(1.0, 0.88, 0.66) * diamond * (1.25 + ignite * 1.15);
  col += vec3(0.98, 0.75, 0.46) * anamorphic * (0.26 + ignite * 0.45);

  // Absolute Obsidian Core (softened in ocean reflection so it never becomes a harsh black blob)
  float diskMask = smoothstep(sunR + 0.003, sunR - 0.005, dist) * (1.0 - suppressDisk);
  vec3 obsidianCore = vec3(0.006, 0.007, 0.010);
  col = mix(col, obsidianCore, diskMask);

  return col;
}

void main() {
  vec2 fragCoord = gl_FragCoord.xy;
  vec2 uv = (fragCoord - 0.5 * uResolution) / min(uResolution.x, uResolution.y);

  vec2 camShift = uMouse * vec2(0.042, 0.022);
  float horizonY = -0.09 + camShift.y * 0.30;
  vec2 sunPos = vec2(camShift.x * 0.48, horizonY + 0.30 + uElevation * 0.18);

  vec3 col;
  if (uv.y >= horizonY) {
    vec2 skyP = vec2(uv.x, uv.y - horizonY);
    vec2 localSun = vec2(sunPos.x, sunPos.y - horizonY);
    col = renderSky(skyP, localSun, uIgnite, 0.0);
  } else {
    // Procedural Physically-Inspired Obsidian Ocean (GGX-like micro-wave glitter, zero reflection ring artifacts)
    float depthY = max(horizonY - uv.y, 0.0018);
    float z = 0.20 / depthY;
    vec2 wp = vec2(uv.x * z * 1.4, z * 1.85);
    float ph = phaseVal(1.0);

    // Multi-scale realistic ocean swell + capillary ripples
    float swell = sin(wp.y * 2.8 - ph * 1.0 + fbm(wp * 0.45) * 3.4);
    float chop = fbm(wp * 1.25 + vec2(0.0, -ph * 0.24)) - 0.5;
    float micro = fbm(wp * 3.8 - vec2(ph * 0.14, ph * 0.42)) - 0.5;
    float slope = swell * 0.35 + chop * 1.15 + micro * 0.72;

    // Deep obsidian-navy ocean base darkening smoothly into foreground
    vec3 abyssNear = vec3(0.004, 0.007, 0.013);
    vec3 abyssFar = vec3(0.016, 0.022, 0.032);
    col = mix(abyssFar, abyssNear, smoothstep(0.0, 0.48, depthY));

    // Broad warm atmospheric bounce on water near the horizon
    float dx = uv.x - sunPos.x;
    float broadGlow = exp(-dx * dx * 1.6) * exp(-depthY * 5.2);
    col += vec3(0.62, 0.28, 0.10) * broadGlow * (0.48 + uIgnite * 0.42) * (0.75 + 0.55 * clamp(slope + 0.5, 0.0, 1.0));

    // Tapered liquid-gold solar reflection path across ocean waves
    float pathSpread = mix(3.4, 1.35, smoothstep(0.0, 0.45, depthY));
    float sunPath = exp(-pow(dx * pathSpread + slope * 0.18, 2.0));
    float waveBand = smoothstep(-0.08, 0.62, slope);
    float depthFade = smoothstep(0.0, 0.015, depthY) * exp(-depthY * 2.35);
    col += mix(vec3(0.88, 0.45, 0.15), vec3(1.0, 0.84, 0.54), waveBand) * sunPath * waveBand * depthFade * (1.05 + uIgnite * 0.85);

    // Sharp sparkling platinum-gold crests catching the eclipse rim light
    float crestNoise = 0.5 + 0.5 * sin(wp.y * 13.5 - ph * 2.0 + chop * 9.0 + micro * 5.0);
    float sparkle = smoothstep(0.76, 0.99, crestNoise) * exp(-pow(dx * (4.2 - uIgnite * 0.9), 2.0)) * depthFade;
    col += vec3(1.0, 0.92, 0.74) * sparkle * (1.25 + uIgnite * 0.95);

    // Subtle dark silhouette calm trough right under the eclipse core
    float coreShadow = exp(-pow(dx * 5.8, 2.0)) * smoothstep(0.03, 0.14, depthY) * exp(-depthY * 4.5);
    col *= (1.0 - coreShadow * 0.28);

    // Razor luminous atmospheric horizon line
    float seam = exp(-depthY * 105.0);
    col += vec3(1.0, 0.72, 0.40) * seam * (0.24 + 0.42 * exp(-dx * dx * 1.4));
  }

  // Deep optical vignette framing the center
  vec2 vUv = fragCoord / uResolution - 0.5;
  float vig = 1.0 - dot(vUv, vUv) * 1.15;
  col *= clamp(vig, 0.18, 1.0);

  // Filmic ACES tone mapping
  col = (col * (2.51 * col + 0.03)) / (col * (2.43 * col + 0.59) + 0.14);
  col = pow(clamp(col, 0.0, 1.0), vec3(0.95));

  // Fine 35mm film grain (eliminates dark gradient banding)
  float grain = (hash21(fragCoord + fract(uTime) * 173.0) - 0.5) * 0.020;
  col = clamp(col + grain, 0.0, 1.0);

  gl_FragColor = vec4(col, 1.0);
}
`;

// Ambient Cinema Drone Synthesizer (Web Audio, zero external files)
function createDawnAudio() {
  let ctx = null;
  let master = null;
  let filter = null;
  let running = false;

  function init() {
    if (ctx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0.0001;

    filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 240;
    filter.Q.value = 1.4;

    filter.connect(master);
    master.connect(ctx.destination);

    const freqs = [65.41, 98.0, 146.83];
    freqs.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = idx === 0 ? 'sine' : 'triangle';
      osc.frequency.value = f;
      g.gain.value = idx === 0 ? 0.22 : idx === 1 ? 0.11 : 0.05;
      osc.connect(g);
      g.connect(filter);
      osc.start();
    });

    const bufSize = ctx.sampleRate * 3;
    const buf = ctx.createBuffer(1, bufSize, ctx.sampleRate);
    const data = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < bufSize; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.02 * white) / 1.02;
      data[i] = last * 1.8;
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buf;
    noise.loop = true;
    const ng = ctx.createGain();
    ng.gain.value = 0.05;
    noise.connect(ng);
    ng.connect(filter);
    noise.start();
  }

  return {
    toggle() {
      init();
      if (!ctx) return false;
      if (ctx.state === 'suspended') ctx.resume();
      running = !running;
      const now = ctx.currentTime;
      master.gain.cancelScheduledValues(now);
      master.gain.setTargetAtTime(running ? 0.35 : 0.0001, now, 0.45);
      return running;
    },
    modulate(ignite) {
      if (!ctx || !running || !filter) return;
      const now = ctx.currentTime;
      filter.frequency.setTargetAtTime(220 + ignite * 660, now, 0.18);
    }
  };
}

function compileShader(gl, type, src) {
  const s = gl.createShader(type);
  gl.shaderSource(s, src);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
    throw new Error(gl.getShaderInfoLog(s) || 'Shader compile error');
  }
  return s;
}

function initFallback2D(canvas) {
  const ctx = canvas.getContext('2d');
  let t = 0;
  function draw() {
    const w = canvas.width;
    const h = canvas.height;
    const hy = h * 0.59;
    const sx = w * 0.5;
    const sy = hy - h * 0.24;

    const bg = ctx.createRadialGradient(sx, sy, 20, sx, sy, Math.max(w, h) * 0.65);
    bg.addColorStop(0, '#2e1609');
    bg.addColorStop(0.42, '#070a10');
    bg.addColorStop(1, '#020305');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    const r = Math.min(w, h) * 0.185;
    const glow = ctx.createRadialGradient(sx, sy, r * 0.92, sx, sy, r * 1.9);
    glow.addColorStop(0, 'rgba(255,244,220,0.95)');
    glow.addColorStop(0.24, 'rgba(232,146,58,0.52)');
    glow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(sx, sy, r * 1.9, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#040507';
    ctx.beginPath();
    ctx.arc(sx, sy, r, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = 'rgba(4,7,12,0.92)';
    ctx.fillRect(0, hy, w, h - hy);

    for (let i = 0; i < 24; i++) {
      const y = hy + i * ((h - hy) / 24);
      const rw = (r * 2.0) * (1 - i / 28) * (0.85 + 0.15 * Math.sin(t * 2 + i));
      ctx.fillStyle = `rgba(240,164,82,${(0.22 * (1 - i / 26)).toFixed(3)})`;
      ctx.fillRect(sx - rw / 2, y, rw, 1.8);
    }
    t += 0.02;
    requestAnimationFrame(draw);
  }
  draw();
}

function boot() {
  const params = new URLSearchParams(window.location.search);
  const captureMode = params.get('capture') === '1';
  if (captureMode) {
    document.body.classList.add('is-capture');
  }

  const canvas = document.getElementById('glCanvas');
  const audioBtn = document.getElementById('audioToggle');
  const audioText = document.getElementById('audioText');
  const hintEl = document.getElementById('interactHint');
  const audio = createDawnAudio();

  audioBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    const on = audio.toggle();
    audioBtn.setAttribute('aria-pressed', String(on));
    audioText.textContent = on ? 'AUDIO · ON' : 'AUDIO · OFF';
  });

  const gl = canvas.getContext('webgl', {
    antialias: false,
    alpha: false,
    preserveDrawingBuffer: captureMode
  });

  function resize() {
    const dpr = captureMode ? 1 : Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.max(1, Math.floor(window.innerWidth * dpr));
    canvas.height = Math.max(1, Math.floor(window.innerHeight * dpr));
    if (gl) gl.viewport(0, 0, canvas.width, canvas.height);
  }
  resize();
  window.addEventListener('resize', resize);

  if (!gl) {
    initFallback2D(canvas);
    return;
  }

  const prog = gl.createProgram();
  gl.attachShader(prog, compileShader(gl, gl.VERTEX_SHADER, VERT_SRC));
  gl.attachShader(prog, compileShader(gl, gl.FRAGMENT_SHADER, FRAG_SRC));
  gl.linkProgram(prog);
  gl.useProgram(prog);

  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(prog, 'aPos');
  gl.enableVertexAttribArray(loc);
  gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

  const uRes = gl.getUniformLocation(prog, 'uResolution');
  const uTime = gl.getUniformLocation(prog, 'uTime');
  const uLoop = gl.getUniformLocation(prog, 'uLoop');
  const uMouse = gl.getUniformLocation(prog, 'uMouse');
  const uIgnite = gl.getUniformLocation(prog, 'uIgnite');
  const uElevation = gl.getUniformLocation(prog, 'uElevation');

  const st = {
    tx: 0,
    ty: 0,
    mx: 0,
    my: 0,
    pressing: false,
    ignite: 0,
    targetElev: 0,
    elev: 0,
    interacted: false
  };

  function markInteracted() {
    if (!st.interacted && hintEl) {
      st.interacted = true;
      hintEl.classList.add('is-faded');
    }
  }

  window.addEventListener('pointermove', (e) => {
    st.tx = (e.clientX / window.innerWidth) * 2 - 1;
    st.ty = -((e.clientY / window.innerHeight) * 2 - 1);
  });

  canvas.addEventListener('pointerdown', () => {
    st.pressing = true;
    markInteracted();
  });

  window.addEventListener('pointerup', () => {
    st.pressing = false;
  });

  window.addEventListener(
    'wheel',
    (e) => {
      st.targetElev = Math.max(-0.22, Math.min(0.30, st.targetElev - e.deltaY * 0.00035));
      markInteracted();
    },
    { passive: true }
  );

  function renderFrame({ timeSec, loopPhase = -1, igniteVal = st.ignite }) {
    gl.uniform2f(uRes, canvas.width, canvas.height);
    gl.uniform1f(uTime, timeSec);
    gl.uniform1f(uLoop, loopPhase);
    gl.uniform2f(uMouse, st.mx, st.my);
    gl.uniform1f(uIgnite, igniteVal);
    gl.uniform1f(uElevation, st.elev);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  window.__renderCaptureFrame = (phase01) => {
    const pulse = 0.12 + 0.16 * (0.5 - 0.5 * Math.cos(phase01 * Math.PI * 2));
    st.mx = Math.sin(phase01 * Math.PI * 2) * 0.14;
    st.my = Math.cos(phase01 * Math.PI * 2) * 0.05;
    st.elev = 0.0;
    renderFrame({ timeSec: phase01 * 3.0, loopPhase: phase01, igniteVal: pulse });
  };

  if (captureMode) {
    window.__renderCaptureFrame(0);
    return;
  }

  const start = performance.now();
  function tick(now) {
    const t = (now - start) / 1000;
    st.mx += (st.tx - st.mx) * 0.055;
    st.my += (st.ty - st.my) * 0.055;
    st.elev += (st.targetElev - st.elev) * 0.08;
    const targetIgnite = st.pressing ? 1.0 : 0.0;
    st.ignite += (targetIgnite - st.ignite) * (st.pressing ? 0.06 : 0.035);
    audio.modulate(st.ignite);
    renderFrame({ timeSec: t, loopPhase: -1, igniteVal: st.ignite });
    requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);
}

boot();
