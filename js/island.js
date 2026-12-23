function lerp(a, b, t) {
  return a + (b - a) * t;
}

function hexToRgb(hex) {
  const h = hex.replace('#', '');
  return [
    parseInt(h.slice(0, 2), 16),
    parseInt(h.slice(2, 4), 16),
    parseInt(h.slice(4, 6), 16)
  ];
}

function mixHex(c1, c2, t) {
  const a = hexToRgb(c1);
  const b = hexToRgb(c2);
  return `rgb(${Math.round(lerp(a[0], b[0], t))}, ${Math.round(lerp(a[1], b[1], t))}, ${Math.round(lerp(a[2], b[2], t))})`;
}

const SKY_STOPS = [
  { h: 0, colors: ['#07101C', '#0C1B2D', '#132A43', '#1B3A59'], sea: ['#132E47', '#0A1A2B'] },
  { h: 5.5, colors: ['#101D33', '#273A58', '#80554B', '#DF8E4D'], sea: ['#25455F', '#112537'] },
  { h: 8.5, colors: ['#316991', '#5D9BC0', '#96C5DC', '#D8E8F0'], sea: ['#3B82A4', '#1D4D6B'] },
  { h: 13.5, colors: ['#296896', '#5197C2', '#8EC6E2', '#D4ECF7'], sea: ['#3A89AE', '#1C5374'] },
  { h: 18.0, colors: ['#18203B', '#48345C', '#9E565E', '#E89251'], sea: ['#2C435F', '#132436'] },
  { h: 20.5, colors: ['#091321', '#0F2237', '#183451', '#214568'], sea: ['#15314B', '#0B1B2C'] },
  { h: 24, colors: ['#07101C', '#0C1B2D', '#132A43', '#1B3A59'], sea: ['#132E47', '#0A1A2B'] }
];

function sampleSky(hour) {
  const h = ((hour % 24) + 24) % 24;
  for (let i = 0; i < SKY_STOPS.length - 1; i++) {
    const a = SKY_STOPS[i];
    const b = SKY_STOPS[i + 1];
    if (h >= a.h && h <= b.h) {
      const t = (h - a.h) / (b.h - a.h || 1);
      return {
        sky: a.colors.map((c, idx) => mixHex(c, b.colors[idx], t)),
        sea: a.sea.map((c, idx) => mixHex(c, b.sea[idx], t))
      };
    }
  }
  return { sky: SKY_STOPS[0].colors, sea: SKY_STOPS[0].sea };
}

function getPhaseName(hour) {
  if (hour >= 5 && hour < 8) return '破晓时刻';
  if (hour >= 8 && hour < 17) return '海滨白昼';
  if (hour >= 17 && hour < 19.5) return '琥珀暮色';
  return '深海星夜';
}

function formatClock(mins) {
  const m = ((Math.round(mins) % 1440) + 1440) % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
}

export function initIsland({ onPelicanClick }) {
  const host = document.getElementById('islandCanvasHost');
  const parallaxBox = document.getElementById('islandParallax');
  const timeSlider = document.getElementById('timeSlider');
  const phasePill = document.getElementById('timePhaseText');
  const clockEl = document.getElementById('xiamenClock');
  const weatherEl = document.getElementById('weatherReadout');
  const syncBtn = document.getElementById('syncXiamenBtn');
  const toastEl = document.getElementById('gojoToast');
  const weatherBtns = Array.from(document.querySelectorAll('[data-weather]'));

  let state = {
    minutes: 390,
    weather: 'clear',
    temp: 23,
    weatherLabel: '晴朗海风',
    domainActive: false,
    beamOverride: null, // null=auto, true=force on, false=force off
    lampOverride: null
  };

  host.innerHTML = `
    <svg id="islandSvg" viewBox="0 0 1120 410" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="厦门破晓岛可交互海景">
      <defs>
        <linearGradient id="islSky" x1="0" y1="0" x2="0" y2="1">
          <stop id="skyStop0" offset="0%" stop-color="#101D33"/>
          <stop id="skyStop1" offset="45%" stop-color="#273A58"/>
          <stop id="skyStop2" offset="78%" stop-color="#80554B"/>
          <stop id="skyStop3" offset="100%" stop-color="#DF8E4D"/>
        </linearGradient>
        <linearGradient id="islSea" x1="0" y1="0" x2="0" y2="1">
          <stop id="seaStop0" offset="0%" stop-color="#25455F"/>
          <stop id="seaStop1" offset="100%" stop-color="#112537"/>
        </linearGradient>
        <linearGradient id="islBeam" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stop-color="#FFE6A8" stop-opacity="0.9"/>
          <stop offset="100%" stop-color="#FFE6A8" stop-opacity="0"/>
        </linearGradient>
        <radialGradient id="domainGlow" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stop-color="#8B5CF6" stop-opacity="0.5"/>
          <stop offset="55%" stop-color="#38BDF8" stop-opacity="0.24"/>
          <stop offset="100%" stop-color="#38BDF8" stop-opacity="0"/>
        </radialGradient>
        <style>
          .isl-mono { font-family: "JetBrains Mono", ui-monospace, monospace; }
          .isl-click { cursor: pointer; }
          @keyframes islWave { 0%,100% { transform: translateX(0px); } 50% { transform: translateX(16px); } }
          @keyframes islCloud { 0%,100% { transform: translateX(0px); } 50% { transform: translateX(22px); } }
          @keyframes islPelican { 0%,100% { transform: translate(0px, 0px); } 50% { transform: translate(28px, -7px); } }
          @keyframes islRain { 0% { transform: translate(0, -14px); } 100% { transform: translate(-12px, 24px); } }
          @keyframes boatBob { 0%,100% { transform: translateY(0px); } 50% { transform: translateY(-2.5px); } }
          @keyframes rippleOut {
            0% { r: 4; opacity: 0.85; stroke-width: 2; }
            100% { r: 44; opacity: 0; stroke-width: 0.6; }
          }
          .isl-wave-a { animation: islWave 7s ease-in-out infinite; }
          .isl-wave-b { animation: islWave 9s ease-in-out infinite reverse; }
          .isl-cloud { animation: islCloud 13s ease-in-out infinite; }
          .isl-pelican { animation: islPelican 7.5s ease-in-out infinite; }
          .isl-rain { animation: islRain 0.9s linear infinite; }
          .boat-bob { animation: boatBob 3.6s ease-in-out infinite; }
          .sea-ripple { fill: none; stroke: #A5E4FA; animation: rippleOut 1.1s ease-out forwards; pointer-events: none; }
        </style>
      </defs>

      <!-- 天空 -->
      <rect width="1120" height="260" fill="url(#islSky)"/>

      <!-- 漫天星辰 -->
      <g id="islStars" opacity="0.2">
        <circle cx="110" cy="48" r="1.5" fill="#F8FAFC"/>
        <circle cx="195" cy="72" r="1.2" fill="#FDE68A"/>
        <circle cx="280" cy="36" r="1.6" fill="#F8FAFC"/>
        <circle cx="378" cy="64" r="1.1" fill="#E2E8F0"/>
        <circle cx="490" cy="42" r="1.5" fill="#FDE68A"/>
        <circle cx="620" cy="58" r="1.3" fill="#F8FAFC"/>
        <circle cx="745" cy="38" r="1.7" fill="#F8FAFC"/>
        <circle cx="850" cy="68" r="1.2" fill="#FDE68A"/>
        <circle cx="965" cy="46" r="1.5" fill="#F8FAFC"/>
        <circle cx="1040" cy="82" r="1.2" fill="#E2E8F0"/>
      </g>

      <!-- 天体层 -->
      <g id="layerFar">
        <g id="islSun" transform="translate(860, 178)">
          <circle r="56" fill="#F6B96E" opacity="0.16"/>
          <circle r="36" fill="#F8C87A" opacity="0.28"/>
          <circle r="21" fill="#FFF2CE"/>
        </g>
        <g id="islMoon" transform="translate(860, 96)" opacity="0">
          <circle r="34" fill="#E2E8F0" opacity="0.14"/>
          <path d="M 8 -18 A 18 18 0 1 0 20 12 A 14 14 0 1 1 8 -18 Z" fill="#F6E8B1"/>
        </g>

        <path d="M0 248 Q120 212 240 232 Q370 202 520 238 Q670 218 820 236 Q980 206 1120 238 L1120 260 L0 260 Z" fill="#0E2236" opacity="0.34"/>

        <g id="islClouds" class="isl-cloud" opacity="0.45">
          <path d="M168 96 h56 a13 13 0 0 0 0-26 a18 18 0 0 0-35-4 a12 12 0 0 0-21 30 z" fill="#FFFFFF"/>
          <path d="M676 74 h42 a10 10 0 0 0 0-20 a14 14 0 0 0-27-3 a9 9 0 0 0-15 23 z" fill="#FFFFFF" opacity="0.82"/>
        </g>

        <!-- 可点击彩蛋：飞过海面的鹈鹕 -->
        <g transform="translate(310, 114)">
          <g id="flyingPelican" class="isl-pelican isl-click">
            <title>点我启动「鹈鹕骑车」环岛小游戏</title>
            <rect x="-12" y="-18" width="78" height="40" fill="transparent"/>
            <path d="M0 6 Q10 -4 20 3 Q30 -4 40 4" fill="none" stroke="#F4F8FC" stroke-width="2.2" stroke-linecap="round"/>
            <path d="M38 4 L50 6 L39 9 Z" fill="#E8964A"/>
            <text x="6" y="-8" class="isl-mono" font-size="10" fill="#FDE68A" opacity="0.88">Pelican ↗</text>
          </g>
        </g>
      </g>

      <!-- 海洋（支持点击绽放水波涟漪） -->
      <rect id="seaSurface" class="isl-click" y="246" width="1120" height="164" fill="url(#islSea)"/>

      <!-- 海面朝阳倒影 -->
      <g id="sunReflect" opacity="0.35" pointer-events="none">
        <rect x="812" y="256" width="96" height="3.5" rx="2" fill="#FDE68A" class="isl-wave-a"/>
        <rect x="830" y="268" width="62" height="3" rx="1.5" fill="#FDE68A" class="isl-wave-b"/>
        <rect x="842" y="280" width="38" height="2.5" rx="1.2" fill="#FDE68A" class="isl-wave-a"/>
      </g>

      <!-- 动态水波纹容器 -->
      <g id="rippleLayer" pointer-events="none"></g>

      <!-- 海浪纹 -->
      <g stroke="#68C3E2" stroke-width="1.6" stroke-linecap="round" opacity="0.36" pointer-events="none">
        <line x1="88" y1="286" x2="180" y2="286" class="isl-wave-a"/>
        <line x1="150" y1="336" x2="245" y2="336" class="isl-wave-b"/>
        <line x1="860" y1="316" x2="972" y2="316" class="isl-wave-a"/>
        <line x1="795" y1="362" x2="890" y2="362" class="isl-wave-b"/>
      </g>

      <!-- 无下限破晓光环 -->
      <circle id="domainAura" cx="468" cy="274" r="185" fill="url(#domainGlow)" opacity="0" pointer-events="none"/>

      <!-- 中心等距破晓岛 -->
      <g id="layerNear" transform="translate(560, 294)">
        <polygon points="0,-64 198,18 0,98 -198,18" fill="#06121F" opacity="0.26"/>
        <polygon points="-182,6 0,86 0,108 -182,28" fill="#183546"/>
        <polygon points="182,6 0,86 0,108 182,28" fill="#102533"/>
        <polygon points="0,-74 182,6 0,86 -182,6" fill="#2A5B66"/>
        <polygon points="0,-68 168,6 0,78 -168,6" fill="#FFFFFF" opacity="0.06"/>

        <!-- 左侧礁石台 -->
        <polygon points="-146,16 -104,-2 -66,16 -104,34" fill="#3B5970"/>
        <polygon points="-146,16 -104,34 -104,48 -146,30" fill="#253C4F"/>
        <polygon points="-66,16 -104,34 -104,48 -66,30" fill="#1A2D3D"/>

        <!-- 右侧海滨木栈桥与摇曳帆船 -->
        <g transform="translate(126, 44)">
          <polygon points="0,0 44,20 35,25 -9,5" fill="#8D6A4E"/>
          <polygon points="0,5 35,25 35,31 0,11" fill="#5D4432"/>
          <g transform="translate(54, 16)">
            <g class="boat-bob">
              <path d="M-13,5 L13,5 L9,11 L-9,11 Z" fill="#ECF2F7"/>
              <polygon points="0,-13 0,4 12,4" fill="#E8964A"/>
              <polygon points="-1.5,-9 -1.5,4 -9,4" fill="#BDCEE0"/>
            </g>
          </g>
        </g>

        <!-- 可点击灯塔：开关扫光 -->
        <g id="lighthouseHit" class="isl-click" transform="translate(68, -32)">
          <title>点我开关海港灯塔扫光</title>
          <polygon id="lighthouseBeam" points="0,-74 280,-134 280,-44" fill="url(#islBeam)" opacity="0.34"/>
          <polygon points="0,-10 24,0 0,10 -24,0" fill="#3B5970"/>
          <polygon points="-24,0 0,10 0,20 -24,10" fill="#253C4F"/>
          <polygon points="24,0 0,10 0,20 24,10" fill="#172A39"/>
          <polygon points="-15,0 15,0 11,-64 -11,-64" fill="#ECF2F7"/>
          <polygon points="0,0 15,0 11,-64 0,-64" fill="#BDCEE0"/>
          <polygon points="-13.4,-19 13.4,-19 12.4,-33 -12.4,-33" fill="#D95D48"/>
          <polygon points="-11.6,-46 11.6,-46 11,-57 -11,-57" fill="#D95D48"/>
          <rect id="lanternGlass" x="-9.5" y="-78" width="19" height="14" rx="2" fill="#FDE68A"/>
          <polygon points="-13,-78 13,-78 0,-91" fill="#D95D48"/>
        </g>

        <!-- 可点击海岸代码小屋：开关深夜台灯 -->
        <g id="studioHit" class="isl-click" transform="translate(-34, -8)">
          <title>点我开关海岸工作室台灯</title>
          <polygon points="-46,0 0,20 0,-26 -46,-46" fill="#E3ECF5"/>
          <polygon points="0,20 44,0 44,-46 0,-26" fill="#A9BDD1"/>
          <polygon points="-52,-46 0,-22 50,-46 0,-66" fill="#2D4A66"/>
          <polygon id="win1" points="-35,-26 -14,-17 -14,-3 -35,-12" fill="#F7C96B"/>
          <polygon id="win2" points="12,-14 32,-23 32,-9 12,0" fill="#F7C96B" opacity="0.9"/>
        </g>

        <!-- 海岸松树 -->
        <g transform="translate(-108, -32)">
          <rect x="-2.5" y="2" width="5" height="14" fill="#5C4033"/>
          <polygon points="0,-24 16,5 -16,5" fill="#2F7D6D"/>
          <polygon points="0,-24 16,5 0,5" fill="#215B4F"/>
        </g>
        <g transform="translate(116, 4)">
          <rect x="-2" y="2" width="4" height="11" fill="#5C4033"/>
          <polygon points="0,-18 12,4 -12,4" fill="#2F7D6D"/>
        </g>

        <!-- 隐藏彩蛋：礁石白发黑眼罩小人 -->
        <g id="gojoEaster" class="isl-click" transform="translate(-104, 4)">
          <title>点我触发「无下限 · 破晓领域」彩蛋</title>
          <circle cx="0" cy="-12" r="22" fill="transparent"/>
          <rect x="-5.5" y="-8" width="11" height="14" rx="3" fill="#182232"/>
          <circle cx="0" cy="-15" r="7" fill="#FCE7C8"/>
          <rect x="-7.2" y="-17.2" width="14.4" height="4.2" rx="1.2" fill="#0B1220"/>
          <path d="M-8,-18 L-5.5,-28 L-1.5,-22 L1.5,-29 L4.5,-22 L8,-26.5 L6.5,-18 Z" fill="#F1F5F9"/>
        </g>
      </g>

      <!-- 海雾层 -->
      <g id="islMist" opacity="0" class="isl-cloud" pointer-events="none">
        <rect x="60" y="232" width="320" height="20" rx="10" fill="#E6F1F8" opacity="0.5"/>
        <rect x="520" y="242" width="420" height="22" rx="11" fill="#E6F1F8" opacity="0.45"/>
        <rect x="240" y="274" width="380" height="16" rx="8" fill="#E6F1F8" opacity="0.35"/>
      </g>

      <!-- 阵雨层 -->
      <g id="islRain" opacity="0" stroke="#A5D8FF" stroke-width="1.4" stroke-linecap="round" class="isl-rain" pointer-events="none">
        <line x1="120" y1="60" x2="104" y2="100"/>
        <line x1="220" y1="90" x2="204" y2="130"/>
        <line x1="340" y1="50" x2="324" y2="90"/>
        <line x1="460" y1="80" x2="444" y2="120"/>
        <line x1="590" y1="45" x2="574" y2="85"/>
        <line x1="710" y1="95" x2="694" y2="135"/>
        <line x1="830" y1="60" x2="814" y2="100"/>
        <line x1="960" y1="85" x2="944" y2="125"/>
        <line x1="1050" y1="55" x2="1034" y2="95"/>
      </g>

      <text x="26" y="34" class="isl-mono" font-size="11.5" fill="#E6F0FA" opacity="0.78" pointer-events="none">XIAMEN · 24.48°N 118.09°E</text>
    </svg>
  `;

  const svgRoot = document.getElementById('islandSvg');
  const el = {
    sky0: document.getElementById('skyStop0'),
    sky1: document.getElementById('skyStop1'),
    sky2: document.getElementById('skyStop2'),
    sky3: document.getElementById('skyStop3'),
    sea0: document.getElementById('seaStop0'),
    sea1: document.getElementById('seaStop1'),
    stars: document.getElementById('islStars'),
    sun: document.getElementById('islSun'),
    moon: document.getElementById('islMoon'),
    reflect: document.getElementById('sunReflect'),
    beam: document.getElementById('lighthouseBeam'),
    lantern: document.getElementById('lanternGlass'),
    win1: document.getElementById('win1'),
    win2: document.getElementById('win2'),
    mist: document.getElementById('islMist'),
    rain: document.getElementById('islRain'),
    clouds: document.getElementById('islClouds'),
    aura: document.getElementById('domainAura'),
    layerFar: document.getElementById('layerFar'),
    layerNear: document.getElementById('layerNear'),
    gojo: document.getElementById('gojoEaster'),
    pelican: document.getElementById('flyingPelican'),
    lighthouse: document.getElementById('lighthouseHit'),
    studio: document.getElementById('studioHit'),
    seaSurface: document.getElementById('seaSurface'),
    rippleLayer: document.getElementById('rippleLayer')
  };

  let toastTimer = null;
  function showToast(msg) {
    toastEl.hidden = false;
    toastEl.textContent = msg;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toastEl.hidden = true;
    }, 4200);
  }

  function render() {
    const hour = state.minutes / 60;
    const sampled = sampleSky(hour);
    el.sky0.setAttribute('stop-color', sampled.sky[0]);
    el.sky1.setAttribute('stop-color', sampled.sky[1]);
    el.sky2.setAttribute('stop-color', sampled.sky[2]);
    el.sky3.setAttribute('stop-color', sampled.sky[3]);
    el.sea0.setAttribute('stop-color', sampled.sea[0]);
    el.sea1.setAttribute('stop-color', sampled.sea[1]);

    const sunProgress = (hour - 5.5) / 13;
    const isDayArc = sunProgress >= -0.05 && sunProgress <= 1.05;
    if (isDayArc) {
      const clamped = Math.max(0, Math.min(1, sunProgress));
      const sx = lerp(940, 180, clamped);
      const sy = 228 - Math.sin(clamped * Math.PI) * 158;
      el.sun.setAttribute('transform', `translate(${sx.toFixed(1)}, ${sy.toFixed(1)})`);
      el.sun.setAttribute('opacity', '1');
      el.moon.setAttribute('opacity', '0');
      el.reflect.setAttribute('transform', `translate(${(sx - 860).toFixed(1)}, 0)`);
      el.reflect.setAttribute('opacity', String((0.18 + (1 - Math.abs(clamped - 0.5) * 1.4) * 0.25).toFixed(2)));
    } else {
      el.sun.setAttribute('opacity', '0');
      const nightProg = hour >= 18.5 ? (hour - 18.5) / 11 : (hour + 5.5) / 11;
      const mx = lerp(890, 260, Math.max(0, Math.min(1, nightProg)));
      const my = 152 - Math.sin(Math.max(0, Math.min(1, nightProg)) * Math.PI) * 76;
      el.moon.setAttribute('transform', `translate(${mx.toFixed(1)}, ${my.toFixed(1)})`);
      el.moon.setAttribute('opacity', '0.96');
      el.reflect.setAttribute('transform', `translate(${(mx - 860).toFixed(1)}, 0)`);
      el.reflect.setAttribute('opacity', '0.14');
    }

    const nightStrength = hour < 6 ? 1 - hour / 6 : hour > 18.5 ? Math.min(1, (hour - 18.5) / 2.2) : 0;
    el.stars.setAttribute('opacity', String((nightStrength * 0.92).toFixed(2)));

    const beamAlpha =
      state.beamOverride === true ? 0.52 : state.beamOverride === false ? 0 : 0.14 + nightStrength * 0.42;
    el.beam.setAttribute('opacity', beamAlpha.toFixed(2));
    el.lantern.setAttribute('fill', beamAlpha > 0.05 ? '#FDE68A' : '#8FA7BE');

    const autoWarm = nightStrength > 0.25 || (hour >= 5 && hour < 7.5);
    const warmWindow = state.lampOverride !== null ? state.lampOverride : autoWarm;
    const wColor = warmWindow ? '#F7C96B' : '#4DB4D7';
    el.win1.setAttribute('fill', wColor);
    el.win2.setAttribute('fill', wColor);

    el.mist.setAttribute('opacity', state.weather === 'mist' ? '0.9' : '0');
    el.rain.setAttribute('opacity', state.weather === 'rain' ? '0.78' : '0');
    el.clouds.setAttribute('opacity', state.weather === 'rain' ? '0.72' : state.weather === 'mist' ? '0.2' : '0.45');

    clockEl.textContent = formatClock(state.minutes);
    phasePill.textContent = getPhaseName(hour);
    weatherEl.textContent = `厦门 ${state.temp}°C ${state.weatherLabel}`;
  }

  timeSlider.addEventListener('input', () => {
    state.minutes = Number(timeSlider.value);
    state.beamOverride = null;
    state.lampOverride = null;
    render();
  });

  weatherBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const mode = btn.dataset.weather;
      weatherBtns.forEach((b) => b.classList.toggle('is-active', b === btn));
      if (mode === 'night') {
        state.weather = 'clear';
        state.weatherLabel = '晴朗星夜';
        state.minutes = 1320;
        timeSlider.value = String(state.minutes);
      } else {
        state.weather = mode;
        state.weatherLabel = mode === 'clear' ? '晴朗海风' : mode === 'mist' ? '海港轻雾' : '海岸阵雨';
      }
      render();
    });
  });

  async function syncXiamenNow() {
    const now = new Date();
    const utcMs = now.getTime() + now.getTimezoneOffset() * 60000;
    const xm = new Date(utcMs + 8 * 3600000);
    state.minutes = xm.getHours() * 60 + xm.getMinutes();
    timeSlider.value = String(state.minutes);
    syncBtn.textContent = '同步中...';
    try {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 4500);
      const res = await fetch(
        'https://api.open-meteo.com/v1/forecast?latitude=24.4798&longitude=118.0894&current=temperature_2m,weather_code&timezone=Asia%2FShanghai',
        { signal: ctrl.signal }
      );
      clearTimeout(timer);
      if (res.ok) {
        const data = await res.json();
        state.temp = Math.round(data?.current?.temperature_2m ?? 22);
        const code = Number(data?.current?.weather_code ?? 0);
        if (code === 45 || code === 48) {
          state.weather = 'mist';
          state.weatherLabel = '海港轻雾';
        } else if ((code >= 51 && code <= 67) || (code >= 80 && code <= 82) || code >= 95) {
          state.weather = 'rain';
          state.weatherLabel = '海岸阵雨';
        } else {
          state.weather = 'clear';
          state.weatherLabel = '晴朗海风';
        }
        weatherBtns.forEach((b) => b.classList.toggle('is-active', b.dataset.weather === state.weather));
      }
    } catch {
      // 网络受限时优雅保留本地时间
    } finally {
      syncBtn.textContent = '同步厦门此刻';
      render();
    }
  }

  syncBtn.addEventListener('click', syncXiamenNow);

  // 点击海面绽放扩散水波涟漪
  el.seaSurface.addEventListener('click', (e) => {
    const pt = svgRoot.createSVGPoint();
    pt.x = e.clientX;
    pt.y = e.clientY;
    const svgP = pt.matrixTransform(svgRoot.getScreenCTM().inverse());
    const circle = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
    circle.setAttribute('cx', svgP.x.toFixed(1));
    circle.setAttribute('cy', svgP.y.toFixed(1));
    circle.setAttribute('r', '4');
    circle.setAttribute('class', 'sea-ripple');
    el.rippleLayer.appendChild(circle);
    setTimeout(() => circle.remove(), 1150);
  });

  // 点击灯塔切换扫光
  el.lighthouse.addEventListener('click', () => {
    const currentlyOn = parseFloat(el.beam.getAttribute('opacity')) > 0.05;
    state.beamOverride = !currentlyOn;
    render();
    showToast(state.beamOverride ? '灯塔已点亮，正在为深夜写代码的船只导航。' : '灯塔光束已收起，海面回归宁静。');
  });

  // 点击代码小屋开关台灯
  el.studio.addEventListener('click', () => {
    const currentlyWarm = el.win1.getAttribute('fill') === '#F7C96B';
    state.lampOverride = !currentlyWarm;
    render();
    showToast(state.lampOverride ? '海边工作室亮灯：正在打磨新架构与逆向工具。' : '工作室熄灯休息，明天继续破晓。');
  });

  // 轻盈 3D 视差
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!reducedMotion && parallaxBox) {
    parallaxBox.addEventListener('pointermove', (e) => {
      const rect = parallaxBox.getBoundingClientRect();
      const nx = (e.clientX - rect.left) / rect.width - 0.5;
      const ny = (e.clientY - rect.top) / rect.height - 0.5;
      el.layerFar.style.transform = `translate(${(-nx * 10).toFixed(1)}px, ${(-ny * 5).toFixed(1)}px)`;
      el.layerNear.style.transform = `translate(${(560 + nx * 14).toFixed(1)}px, ${(294 + ny * 6).toFixed(1)}px)`;
    });
    parallaxBox.addEventListener('pointerleave', () => {
      el.layerFar.style.transform = '';
      el.layerNear.setAttribute('transform', 'translate(560, 294)');
      el.layerNear.style.transform = '';
    });
  }

  // 彩蛋 1：五条悟无下限破晓领域
  el.gojo.addEventListener('click', () => {
    state.domainActive = !state.domainActive;
    el.aura.setAttribute('opacity', state.domainActive ? '1' : '0');
    showToast(
      state.domainActive
        ? '领域展开 · 无下限破晓：所有线上 Bug 已被定格在半空。再点一次收起领域。'
        : '破晓领域已收起，海风恢复平静。'
    );
  });

  // 彩蛋 2：点击天际鹈鹕直跳小游戏
  el.pelican.addEventListener('click', () => {
    if (typeof onPelicanClick === 'function') onPelicanClick();
  });

  render();
  fetch('https://api.open-meteo.com/v1/forecast?latitude=24.4798&longitude=118.0894&current=temperature_2m,weather_code&timezone=Asia%2FShanghai')
    .then((r) => (r.ok ? r.json() : null))
    .then((data) => {
      if (data?.current && typeof data.current.temperature_2m === 'number') {
        state.temp = Math.round(data.current.temperature_2m);
        render();
      }
    })
    .catch(() => {});
}
