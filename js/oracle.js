const CACHE_PREFIX = 'ever_dawn_oracle_v2_';
const CACHE_TTL_MS = 60 * 60 * 1000;

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function escapeXml(str) {
  return escapeHtml(str);
}

function formatNum(n) {
  const num = Number(n) || 0;
  if (num >= 1000) return `${(num / 1000).toFixed(1).replace(/\.0$/, '')}k`;
  return String(num);
}

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function hashString(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

// 4 位真实开发者离线完整快照：0 请求秒试，限流时无感降级
export const OFFLINE_SNAPSHOTS = {
  downdawn: {
    source: '内置真实快照',
    user: {
      login: 'downdawn',
      name: 'Dylan',
      bio: 'never down ever dawn',
      location: 'Xiamen, China',
      public_repos: 60,
      followers: 68,
      created_at: '2018-06-14T00:00:00Z'
    },
    repos: [
      { name: 'fastapi-best-architecture', stargazers_count: 2649, fork: false, language: 'Python', pushed_at: '2026-12-15T00:00:00Z', description: 'Enterprise-grade FastAPI backend architecture' },
      { name: 'JSreverse', stargazers_count: 338, fork: false, language: 'JavaScript', pushed_at: '2026-03-17T00:00:00Z', description: 'js逆向和爬虫' },
      { name: 'Similarity', stargazers_count: 40, fork: false, language: 'Python', pushed_at: '2025-11-10T00:00:00Z', description: '文本相似度算法' },
      { name: 'goba-slim', stargazers_count: 1, fork: false, language: 'Go', pushed_at: '2026-10-11T00:00:00Z', description: 'Go backend toolkit' }
    ]
  },
  antfu: {
    source: '内置真实快照',
    user: {
      login: 'antfu',
      name: 'Anthony Fu',
      bio: 'A ship in harbor is safe, but that is not what ships are built for.',
      location: 'Paris, France',
      public_repos: 310,
      followers: 34500,
      created_at: '2015-03-04T00:00:00Z'
    },
    repos: [
      { name: 'vitesse', stargazers_count: 9500, fork: false, language: 'Vue', pushed_at: '2026-12-02T00:00:00Z', description: 'Opinionated Vite Starter Template' },
      { name: 'ni', stargazers_count: 7400, fork: false, language: 'TypeScript', pushed_at: '2026-11-28T00:00:00Z', description: 'Use the right package manager' },
      { name: 'icones', stargazers_count: 7200, fork: false, language: 'TypeScript', pushed_at: '2026-12-12T00:00:00Z', description: 'Icon Explorer with Instant searching' },
      { name: 'eslint-config', stargazers_count: 4600, fork: false, language: 'TypeScript', pushed_at: '2026-12-15T00:00:00Z', description: 'Anthony flat ESLint config' }
    ]
  },
  yyx990803: {
    source: '内置真实快照',
    user: {
      login: 'yyx990803',
      name: 'Evan You',
      bio: 'Creator of Vue.js & Vite',
      location: 'Singapore',
      public_repos: 215,
      followers: 102000,
      created_at: '2010-11-28T00:00:00Z'
    },
    repos: [
      { name: 'vue', stargazers_count: 208000, fork: false, language: 'TypeScript', pushed_at: '2026-12-19T00:00:00Z', description: 'Progressive JavaScript framework' },
      { name: 'vite', stargazers_count: 72000, fork: false, language: 'TypeScript', pushed_at: '2026-12-20T00:00:00Z', description: 'Next generation frontend tooling' },
      { name: 'rolldown', stargazers_count: 11200, fork: false, language: 'Rust', pushed_at: '2026-12-21T00:00:00Z', description: 'Fast Rust bundler for JavaScript' }
    ]
  },
  torvalds: {
    source: '内置真实快照',
    user: {
      login: 'torvalds',
      name: 'Linus Torvalds',
      bio: 'Creator of Linux and Git',
      location: 'Portland, OR',
      public_repos: 8,
      followers: 235000,
      created_at: '2011-09-03T00:00:00Z'
    },
    repos: [
      { name: 'linux', stargazers_count: 192000, fork: false, language: 'C', pushed_at: '2026-12-22T00:00:00Z', description: 'Linux kernel source tree' },
      { name: 'uemacs', stargazers_count: 1500, fork: false, language: 'C', pushed_at: '2026-09-14T00:00:00Z', description: 'Random version of microemacs' },
      { name: 'test-tlb', stargazers_count: 820, fork: false, language: 'C', pushed_at: '2025-10-01T00:00:00Z', description: 'TLB timing benchmark' }
    ]
  }
};

// 8 卦象与代码命格推演表（每条名片金句严格控制在两行完整收尾，绝无省略号截断）
const HEXAGRAMS = [
  {
    char: '离',
    name: '离火卦',
    elem: '火 · 洞察',
    luck: '上上签',
    archetype: '破壁执灯人',
    poem1: '一眼看穿层层迷雾，专治棘手难题。',
    poem2: '黑夜写就破晓之刃，出手自带锋芒。',
    suit: '拆解复杂系统、直击核心瓶颈',
    avoid: '沉迷无关细节、过度包装需求'
  },
  {
    char: '震',
    name: '震雷卦',
    elem: '雷 · 造物',
    luck: '大吉',
    archetype: '全栈拓荒者',
    poem1: '前后端通吃不设限，脑洞当天落地。',
    poem2: '雷厉风行先把原型跑通，迭代出奇迹。',
    suit: '从零搭原型、当天上线可玩版本',
    avoid: '在技术选型上犹豫超过半小时'
  },
  {
    char: '乾',
    name: '乾天卦',
    elem: '金 · 架构',
    luck: '上上签',
    archetype: '工业基建师',
    poem1: '骨子里自带系统秩序，一出手即标准。',
    poem2: '把繁杂工程理成清流，让同行放心复用。',
    suit: '打磨通用架构、开源核心框架',
    avoid: '临时妥协写出不可维护补丁'
  },
  {
    char: '坎',
    name: '坎水卦',
    elem: '水 · 演进',
    luck: '中上签',
    archetype: '深海潜行者',
    poem1: '静水深流不喧哗，关键时刻稳住全局。',
    poem2: '于性能与边界处见真章，越难越从容。',
    suit: '打磨性能与边界、静心读源码',
    avoid: '周五傍晚强推未测分支上线'
  },
  {
    char: '巽',
    name: '巽风卦',
    elem: '风 · 流动',
    luck: '吉',
    archetype: '工具链炼金师',
    poem1: '厌恶一切重复手工，万物皆可自动化。',
    poem2: '把趁手小工具做成利器，省下万千工时。',
    suit: '写自动化脚本、打通 AI 工作流',
    avoid: '重复手工做同一件机械活三次'
  },
  {
    char: '艮',
    name: '艮山卦',
    elem: '土 · 笃定',
    luck: '中上签',
    archetype: '稳健守城人',
    poem1: '任凭技术风口轮转，脚下根基纹丝不动。',
    poem2: '代码像磐石一样耐跑，上线即能安心睡。',
    suit: '清理历史技术债、补齐关键测试',
    avoid: '盲目追捧三天就换代的新框架'
  },
  {
    char: '兑',
    name: '兑泽卦',
    elem: '泽 · 交互',
    luck: '大吉',
    archetype: '体验雕刻家',
    poem1: '对像素与手感有洁癖，拒绝凑合半成品。',
    poem2: '一行代码藏巧思，总能让人眼前一亮。',
    suit: '打磨视觉细节、做让人尖叫的 Demo',
    avoid: '用千篇一律的默认组件凑数'
  },
  {
    char: '坤',
    name: '坤地卦',
    elem: '地 · 厚载',
    luck: '吉',
    archetype: '长期主义匠人',
    poem1: '日拱一卒功不唐捐，时间是最强复利。',
    poem2: '厚积薄发沉淀真作品，愈久愈显分量。',
    suit: '持续写文档与沉淀开源生态',
    avoid: '急于求成忽略底层数据质量'
  }
];

const SKINS = {
  dawn: {
    label: '破晓金',
    bg1: '#0D1B2A',
    bg2: '#1B2D44',
    border: '#324B68',
    panel: '#14263B',
    panelBorder: '#2A4360',
    title: '#F4F7FB',
    body: '#B8CADC',
    muted: '#7E97B0',
    accent: '#E8964A',
    sea: '#4DB4D7',
    sealBg: '#B84A39',
    sealText: '#FFF8F0',
    radarGrid: 'rgba(184, 202, 220, 0.22)',
    radarFill: 'rgba(232, 150, 74, 0.28)',
    radarStroke: '#E8964A'
  },
  night: {
    label: '深海暗',
    bg1: '#09111B',
    bg2: '#102033',
    border: '#223850',
    panel: '#0E1C2D',
    panelBorder: '#21374F',
    title: '#EDF4FA',
    body: '#9FB6CC',
    muted: '#6E88A1',
    accent: '#57C4E5',
    sea: '#9B8CFF',
    sealBg: '#274E72',
    sealText: '#E8F6FF',
    radarGrid: 'rgba(159, 182, 204, 0.2)',
    radarFill: 'rgba(87, 196, 229, 0.25)',
    radarStroke: '#57C4E5'
  },
  salt: {
    label: '海盐亮',
    bg1: '#F7FAFD',
    bg2: '#EBF2F8',
    border: '#CBD9E6',
    panel: '#FFFFFF',
    panelBorder: '#D5E2EE',
    title: '#102336',
    body: '#3C546B',
    muted: '#667E94',
    accent: '#CD7322',
    sea: '#1E7FA3',
    sealBg: '#C74B37',
    sealText: '#FFFFFF',
    radarGrid: 'rgba(16, 35, 54, 0.14)',
    radarFill: 'rgba(205, 115, 34, 0.2)',
    radarStroke: '#CD7322'
  }
};

export function analyzeDeveloper(profile) {
  const user = profile.user || {};
  const repos = Array.isArray(profile.repos) ? profile.repos : [];
  const login = String(user.login || 'developer');
  const displayName = String(user.name || login);

  const owned = repos.filter((r) => !r.fork);
  const totalCount = Math.max(repos.length, 1);
  const originality = clamp(Math.round((owned.length / totalCount) * 100), 25, 100);

  let totalStars = 0;
  let topRepo = null;
  const langCounts = new Map();
  let recentActive = 0;
  const nowMs = Date.now();

  for (const r of owned) {
    const st = Number(r.stargazers_count || 0);
    totalStars += st;
    if (!topRepo || st > Number(topRepo.stargazers_count || 0)) {
      topRepo = r;
    }
    if (r.language) {
      langCounts.set(r.language, (langCounts.get(r.language) || 0) + 1);
    }
    if (r.pushed_at) {
      const days = (nowMs - new Date(r.pushed_at).getTime()) / 86400000;
      if (days <= 180) recentActive += 1;
    }
  }

  const langs = Array.from(langCounts.entries())
    .sort((a, b) => b[1] - a[1])
    .map(([lang]) => lang);
  const mainLang = langs[0] || 'Polyglot';

  const influence = clamp(
    Math.round(Math.log10(totalStars + Number(user.followers || 0) * 1.5 + 10) * 23),
    24,
    99
  );
  const activity = clamp(Math.round(35 + Math.min(recentActive, 10) * 6.4), 28, 99);
  const breadth = clamp(Math.round(32 + Math.min(langs.length, 7) * 9.5), 30, 98);
  const topLangShare = langs.length > 0 ? (langCounts.get(langs[0]) || 1) / Math.max(owned.length, 1) : 0.5;
  const focus = clamp(Math.round(45 + topLangShare * 50), 40, 98);

  const combinedText = `${user.bio || ''} ${owned.slice(0, 6).map((r) => `${r.name} ${r.description || ''}`).join(' ')}`.toLowerCase();
  let hexIdx;
  if (/reverse|scrape|security|crack|hook/.test(combinedText)) hexIdx = 0;
  else if (/kernel|linux|rust|compiler|architecture|framework|fastapi/.test(combinedText)) hexIdx = 2;
  else if (/vue|react|ui|design|css|vite|icon/.test(combinedText)) hexIdx = 6;
  else if (/ai|agent|llm|bot|cli|tool|sdk/.test(combinedText)) hexIdx = 4;
  else if (langs.length >= 4) hexIdx = 1;
  else hexIdx = hashString(login.toLowerCase()) % HEXAGRAMS.length;

  const hex = HEXAGRAMS[hexIdx];
  const isSpecialDawn = login.toLowerCase() === 'downdawn';

  const topRepoName = topRepo ? topRepo.name : `${login} 开源仓库`;
  const topRepoStars = topRepo ? Number(topRepo.stargazers_count || 0) : 0;

  const cardPoem1 = isSpecialDawn ? '一手 FastAPI 工程架构，一手 JS 逆向锋刃。' : hex.poem1;
  const cardPoem2 = isSpecialDawn ? '厦门海岸写代码，永不沉沦、永远破晓。' : hex.poem2;

  const verdict = isSpecialDawn
    ? `兼具后端架构与前端逆向双绝活：一手打磨企业级 FastAPI 工程架构，一手凭 JSreverse（338+ ★）稳坐实战口碑。破晓卦象当令，正是把好工具推向更广阔舞台的好时机。`
    : `以 ${mainLang} 为主力武器，原创仓纯度 ${originality}%，代表作 ${topRepoName}${topRepoStars > 0 ? `（${formatNum(topRepoStars)} ★）` : ''} 凝聚了鲜明的技术辨识度。属于典型的「${hex.archetype}」，出手务实、自带秩序感。`;

  return {
    login,
    displayName,
    location: user.location || 'GitHub Orbit',
    followers: Number(user.followers || 0),
    publicRepos: Number(user.public_repos || repos.length),
    totalStars,
    originality,
    mainLang,
    langs: langs.slice(0, 4),
    topRepoName,
    topRepoStars,
    hex,
    isSpecialDawn,
    cardPoem1,
    cardPoem2,
    verdict,
    source: profile.source || 'GitHub 实时公开数据',
    dims: [
      { key: '原创力', val: originality },
      { key: '影响力', val: influence },
      { key: '活跃度', val: activity },
      { key: '广度', val: breadth },
      { key: '专注度', val: focus }
    ]
  };
}

function buildRadarPoints(dims, cx, cy, maxR) {
  return dims.map((d, i) => {
    const angle = -Math.PI / 2 + (i * Math.PI * 2) / dims.length;
    const r = (d.val / 100) * maxR;
    return {
      x: cx + Math.cos(angle) * r,
      y: cy + Math.sin(angle) * r,
      lx: cx + Math.cos(angle) * (maxR + 24),
      ly: cy + Math.sin(angle) * (maxR + 22),
      label: d.key,
      val: d.val
    };
  });
}

// 生成 100% 纯原生无外链 SVG 名片（0 省略号截断，可直接贴进 README）
export function buildFortuneSvg(result, skinKey = 'dawn') {
  const s = SKINS[skinKey] || SKINS.dawn;
  const cx = 623;
  const cy = 236;
  const maxR = 72;

  const gridRings = [0.35, 0.68, 1]
    .map((ratio) => {
      const pts = result.dims
        .map((_, i) => {
          const a = -Math.PI / 2 + (i * Math.PI * 2) / result.dims.length;
          return `${(cx + Math.cos(a) * maxR * ratio).toFixed(1)},${(cy + Math.sin(a) * maxR * ratio).toFixed(1)}`;
        })
        .join(' ');
      return `<polygon points="${pts}" fill="none" stroke="${s.radarGrid}" stroke-width="1"/>`;
    })
    .join('');

  const spokes = result.dims
    .map((_, i) => {
      const a = -Math.PI / 2 + (i * Math.PI * 2) / result.dims.length;
      return `<line x1="${cx}" y1="${cy}" x2="${(cx + Math.cos(a) * maxR).toFixed(1)}" y2="${(cy + Math.sin(a) * maxR).toFixed(1)}" stroke="${s.radarGrid}" stroke-width="1"/>`;
    })
    .join('');

  const pts = buildRadarPoints(result.dims, cx, cy, maxR);
  const poly = pts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
  const dots = pts
    .map((p) => `<circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="3.6" fill="${s.radarStroke}"/>`)
    .join('');
  const labels = pts
    .map(
      (p) =>
        `<text x="${p.lx.toFixed(1)}" y="${(p.ly + 4).toFixed(1)}" text-anchor="middle" class="sans" font-size="11.5" font-weight="600" fill="${s.body}">${escapeXml(p.label)}</text>`
    )
    .join('');

  const specialTag = result.isSpecialDawn
    ? `<rect x="266" y="34" width="112" height="24" rx="12" fill="${s.accent}" opacity="0.2"/><text x="322" y="50" text-anchor="middle" class="sans" font-size="11" font-weight="700" fill="${s.accent}">无下限破晓者</text>`
    : '';

  return `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="460" viewBox="0 0 800 460" role="img" aria-label="GitHub Code Fortune for ${escapeXml(result.login)}">
  <defs>
    <linearGradient id="fBg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="${s.bg1}"/>
      <stop offset="100%" stop-color="${s.bg2}"/>
    </linearGradient>
    <style>
      .sans { font-family: -apple-system, BlinkMacSystemFont, "PingFang SC", "Segoe UI", "Microsoft YaHei", sans-serif; }
      .mono { font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace; }
    </style>
  </defs>

  <rect x="1" y="1" width="798" height="458" rx="20" fill="url(#fBg)" stroke="${s.border}" stroke-width="1.5"/>

  <g transform="translate(32, 32)">
    <circle cx="34" cy="34" r="33" fill="${s.panel}" stroke="${s.accent}" stroke-width="1.6"/>
    <circle cx="34" cy="34" r="27" fill="none" stroke="${s.accent}" stroke-width="1" stroke-dasharray="4 3" opacity="0.7"/>
    <text x="34" y="43" text-anchor="middle" class="sans" font-size="26" font-weight="700" fill="${s.accent}">${escapeXml(result.hex.char)}</text>

    <text x="84" y="26" class="sans" font-size="23" font-weight="700" fill="${s.title}">${escapeXml(result.displayName.slice(0, 18))}</text>
    <text x="84" y="48" class="mono" font-size="13" fill="${s.sea}">@${escapeXml(result.login)}</text>
    <text x="84" y="66" class="sans" font-size="11.5" fill="${s.muted}">${escapeXml(result.hex.name)} · ${escapeXml(result.hex.elem)} · ${escapeXml(result.hex.archetype)}</text>
  </g>
  ${specialTag}

  <rect x="698" y="34" width="68" height="28" rx="6" fill="${s.sealBg}"/>
  <text x="732" y="52.5" text-anchor="middle" class="sans" font-size="13" font-weight="700" fill="${s.sealText}">${escapeXml(result.hex.luck)}</text>

  <g transform="translate(32, 126)">
    <rect x="0" y="0" width="424" height="84" rx="12" fill="${s.panel}" stroke="${s.panelBorder}" stroke-width="1"/>
    <text x="16" y="25" class="sans" font-size="12" font-weight="700" fill="${s.accent}">命盘签文</text>
    <text x="16" y="48" class="sans" font-size="13" fill="${s.title}">${escapeXml(result.cardPoem1)}</text>
    <text x="16" y="69" class="sans" font-size="13" fill="${s.body}">${escapeXml(result.cardPoem2)}</text>

    <rect x="0" y="98" width="206" height="62" rx="10" fill="${s.panel}" stroke="${s.panelBorder}" stroke-width="1"/>
    <text x="14" y="120" class="sans" font-size="11.5" font-weight="700" fill="${s.accent}">今日代码宜</text>
    <text x="14" y="143" class="sans" font-size="12" fill="${s.body}">${escapeXml(result.hex.suit)}</text>

    <rect x="218" y="98" width="206" height="62" rx="10" fill="${s.panel}" stroke="${s.panelBorder}" stroke-width="1"/>
    <text x="232" y="120" class="sans" font-size="11.5" font-weight="700" fill="${s.sea}">今日代码忌</text>
    <text x="232" y="143" class="sans" font-size="12" fill="${s.body}">${escapeXml(result.hex.avoid)}</text>

    <g transform="translate(0, 178)">
      <rect x="0" y="0" width="98" height="62" rx="10" fill="${s.panel}" stroke="${s.panelBorder}" stroke-width="1"/>
      <text x="12" y="26" class="mono" font-size="17" font-weight="700" fill="${s.title}">${escapeXml(formatNum(result.totalStars))}</text>
      <text x="12" y="46" class="sans" font-size="11" fill="${s.muted}">星标总计</text>

      <rect x="108" y="0" width="98" height="62" rx="10" fill="${s.panel}" stroke="${s.panelBorder}" stroke-width="1"/>
      <text x="120" y="26" class="mono" font-size="17" font-weight="700" fill="${s.title}">${escapeXml(formatNum(result.publicRepos))}</text>
      <text x="120" y="46" class="sans" font-size="11" fill="${s.muted}">公开仓库</text>

      <rect x="216" y="0" width="98" height="62" rx="10" fill="${s.panel}" stroke="${s.panelBorder}" stroke-width="1"/>
      <text x="228" y="26" class="mono" font-size="17" font-weight="700" fill="${s.accent}">${result.originality}%</text>
      <text x="228" y="46" class="sans" font-size="11" fill="${s.muted}">原创纯度</text>

      <rect x="324" y="0" width="100" height="62" rx="10" fill="${s.panel}" stroke="${s.panelBorder}" stroke-width="1"/>
      <text x="336" y="26" class="mono" font-size="14" font-weight="700" fill="${s.sea}">${escapeXml(result.mainLang.slice(0, 10))}</text>
      <text x="336" y="46" class="sans" font-size="11" fill="${s.muted}">本命语言</text>
    </g>
  </g>

  <g>
    <rect x="480" y="96" width="286" height="270" rx="14" fill="${s.panel}" stroke="${s.panelBorder}" stroke-width="1"/>
    <text x="498" y="121" class="sans" font-size="12" font-weight="700" fill="${s.muted}">五维代码能量</text>
    <text x="752" y="121" text-anchor="end" class="mono" font-size="10.5" fill="${s.sea}">${escapeXml(result.topRepoName.slice(0, 26))}</text>
    ${gridRings}
    ${spokes}
    <polygon points="${poly}" fill="${s.radarFill}" stroke="${s.radarStroke}" stroke-width="2"/>
    ${dots}
    ${labels}
  </g>

  <line x1="32" y1="406" x2="768" y2="406" stroke="${s.panelBorder}" stroke-width="1"/>
  <text x="32" y="432" class="sans" font-size="11.5" fill="${s.muted}">代表作：${escapeXml(result.topRepoName.slice(0, 28))} · 常用栈：${escapeXml((result.langs.join(' / ') || 'Full-Stack').slice(0, 32))}</text>
  <text x="768" y="432" text-anchor="end" class="mono" font-size="11.5" fill="${s.muted}">ever dawn · downdawn.github.io</text>
</svg>`;
}

export function renderSvgToPngDataUrl(svgString) {
  return new Promise((resolve, reject) => {
    const blob = new Blob([svgString], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = 1600;
        canvas.height = 920;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, 1600, 920);
        URL.revokeObjectURL(url);
        resolve(canvas.toDataURL('image/png'));
      } catch (err) {
        URL.revokeObjectURL(url);
        reject(err);
      }
    };
    img.onerror = (e) => {
      URL.revokeObjectURL(url);
      reject(e);
    };
    img.src = url;
  });
}

function triggerDownloadDataUrl(dataUrl, filename) {
  const a = document.createElement('a');
  a.href = dataUrl;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
}

function downloadTextFile(content, filename, mime) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export function initOracle() {
  const form = document.getElementById('oracleForm');
  const input = document.getElementById('usernameInput');
  const analyzeBtn = document.getElementById('analyzeBtn');
  const rateEl = document.getElementById('rateIndicator');
  const noticeEl = document.getElementById('oracleNotice');
  const svgHost = document.getElementById('fortuneSvgHost');
  const detailHost = document.getElementById('oracleDetailHost');
  const sourceBadge = document.getElementById('dataSourceBadge');
  const feedbackEl = document.getElementById('exportFeedback');
  const skinBtns = Array.from(document.querySelectorAll('[data-skin]'));
  const presetBtns = Array.from(document.querySelectorAll('[data-preset]'));
  const toggleTokenBtn = document.getElementById('toggleTokenBtn');
  const tokenDrawer = document.getElementById('tokenDrawer');
  const patInput = document.getElementById('patInput');
  const clearTokenBtn = document.getElementById('clearTokenBtn');
  const dlPngBtn = document.getElementById('downloadPngBtn');
  const dlSvgBtn = document.getElementById('downloadSvgBtn');
  const copyShareBtn = document.getElementById('copyShareBtn');

  let currentSkin = 'dawn';
  let currentResult = null;
  let currentSvg = '';

  function showNotice(msg) {
    if (!msg) {
      noticeEl.hidden = true;
      noticeEl.textContent = '';
      return;
    }
    noticeEl.hidden = false;
    noticeEl.textContent = msg;
  }

  function showFeedback(msg) {
    feedbackEl.textContent = msg;
    setTimeout(() => {
      if (feedbackEl.textContent === msg) feedbackEl.textContent = '';
    }, 3500);
  }

  function renderResult(result) {
    currentResult = result;
    currentSvg = buildFortuneSvg(result, currentSkin);
    svgHost.innerHTML = currentSvg;
    sourceBadge.textContent = result.source;

    const dimsHtml = result.dims
      .map(
        (d) => `
        <div class="dim-row">
          <span>${escapeHtml(d.key)}</span>
          <div class="dim-track"><div class="dim-fill" style="width:${d.val}%"></div></div>
          <span class="mono">${d.val}</span>
        </div>`
      )
      .join('');

    const safeLogin = escapeHtml(result.login);
    detailHost.innerHTML = `
      <div class="detail-header">
        <span class="detail-gua">${escapeHtml(result.hex.char)} · ${escapeHtml(result.hex.archetype)}</span>
        <span class="detail-luck">${escapeHtml(result.hex.luck)}</span>
      </div>
      <p class="detail-verdict">${escapeHtml(result.verdict)}</p>
      <div class="yiji-grid">
        <div class="yiji-box">
          <strong>今日代码宜</strong>
          <span>${escapeHtml(result.hex.suit)}</span>
        </div>
        <div class="yiji-box avoid">
          <strong>今日代码忌</strong>
          <span>${escapeHtml(result.hex.avoid)}</span>
        </div>
      </div>
      <div class="dim-bars">${dimsHtml}</div>
      <div class="embed-snippet">
        下载原生 SVG 存入你的 GitHub 主页仓库后，贴入这一行即可永久零外链展示：
        <code>![${safeLogin} Code Fortune](./ever-dawn-${safeLogin}.svg)</code>
      </div>
    `;
  }

  function readCache(username) {
    try {
      const raw = localStorage.getItem(CACHE_PREFIX + username.toLowerCase());
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (Date.now() - parsed.ts > CACHE_TTL_MS) return null;
      return parsed.data;
    } catch {
      return null;
    }
  }

  function writeCache(username, data) {
    try {
      localStorage.setItem(CACHE_PREFIX + username.toLowerCase(), JSON.stringify({ ts: Date.now(), data }));
    } catch {}
  }

  async function fetchLiveProfile(username) {
    const clean = username.trim().replace(/^@/, '');
    if (!/^[a-zA-Z0-9-]{1,39}$/.test(clean)) {
      throw new Error('请输入合法的 GitHub 用户名（仅含字母、数字与短横线）。');
    }

    const cached = readCache(clean);
    if (cached) {
      return { ...cached, source: '本地缓存（0 请求）' };
    }

    const headers = { Accept: 'application/vnd.github+json' };
    const pat = patInput.value.trim();
    if (pat) headers.Authorization = `Bearer ${pat}`;

    const [uRes, rRes] = await Promise.all([
      fetch(`https://api.github.com/users/${encodeURIComponent(clean)}`, { headers }),
      fetch(`https://api.github.com/users/${encodeURIComponent(clean)}/repos?per_page=100&sort=pushed`, { headers })
    ]);

    const rem = uRes.headers.get('x-ratelimit-remaining');
    const lim = uRes.headers.get('x-ratelimit-limit');
    if (rem !== null && lim !== null) {
      rateEl.textContent = `API ${rem}/${lim}`;
    }

    if (uRes.status === 404) {
      throw new Error(`未找到 GitHub 用户 @${clean}，请检查拼写。`);
    }
    if (uRes.status === 403 || uRes.status === 429 || rRes.status === 403 || rRes.status === 429) {
      const err = new Error('GitHub 匿名公开配额已达上限');
      err.isRateLimit = true;
      throw err;
    }
    if (!uRes.ok) {
      throw new Error(`拉取 GitHub 数据失败（HTTP ${uRes.status}）`);
    }

    const user = await uRes.json();
    const repos = rRes.ok ? await rRes.json() : [];
    const payload = { user, repos, source: 'GitHub 实时公开数据' };
    writeCache(clean, payload);
    return payload;
  }

  async function runQuery(rawUsername, { preferOffline = false } = {}) {
    const clean = String(rawUsername || '').trim().replace(/^@/, '') || 'downdawn';
    input.value = clean;
    showNotice('');

    const key = clean.toLowerCase();
    if (preferOffline && OFFLINE_SNAPSHOTS[key]) {
      renderResult(analyzeDeveloper(OFFLINE_SNAPSHOTS[key]));
      return;
    }

    analyzeBtn.disabled = true;
    analyzeBtn.textContent = '推演中...';
    try {
      const profile = await fetchLiveProfile(clean);
      renderResult(analyzeDeveloper(profile));
    } catch (err) {
      if (err.isRateLimit) {
        tokenDrawer.hidden = false;
        if (OFFLINE_SNAPSHOTS[key]) {
          showNotice('当前 IP 的 GitHub 匿名配额已用完，已自动切入该账号内置真实快照；如需测其他账号，可在上方填入只读密钥。');
          renderResult(analyzeDeveloper(OFFLINE_SNAPSHOTS[key]));
        } else {
          showNotice('当前 IP 的 GitHub 匿名接口已限流（每小时 60 次）。你可以点击上方 4 个真实档案秒测，或临时填入个人只读密钥继续查询。');
        }
      } else if (OFFLINE_SNAPSHOTS[key]) {
        showNotice(`网络受限，已无缝切入 @${clean} 的内置真实快照。`);
        renderResult(analyzeDeveloper(OFFLINE_SNAPSHOTS[key]));
      } else {
        showNotice(err.message || '查询失败，请稍后重试或先体验预设真实档案。');
      }
    } finally {
      analyzeBtn.disabled = false;
      analyzeBtn.textContent = '起卦生成名片';
    }
  }

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    runQuery(input.value, { preferOffline: false });
  });

  presetBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      runQuery(btn.dataset.preset, { preferOffline: true });
    });
  });

  skinBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      currentSkin = btn.dataset.skin;
      skinBtns.forEach((b) => b.classList.toggle('is-active', b === btn));
      if (currentResult) renderResult(currentResult);
    });
  });

  toggleTokenBtn.addEventListener('click', () => {
    tokenDrawer.hidden = !tokenDrawer.hidden;
  });

  clearTokenBtn.addEventListener('click', () => {
    patInput.value = '';
    showFeedback('已清空本地内存中的密钥。');
  });

  dlPngBtn.addEventListener('click', async () => {
    if (!currentResult || !currentSvg) return;
    try {
      const dataUrl = await renderSvgToPngDataUrl(currentSvg);
      triggerDownloadDataUrl(dataUrl, `ever-dawn-${currentResult.login}-${currentSkin}.png`);
      showFeedback('已导出 2x 高清 PNG（1600×920），可直接发群、朋友圈或 X。');
    } catch {
      showFeedback('PNG 导出失败，请先尝试下载原生 SVG。');
    }
  });

  dlSvgBtn.addEventListener('click', () => {
    if (!currentResult || !currentSvg) return;
    downloadTextFile(currentSvg, `ever-dawn-${currentResult.login}.svg`, 'image/svg+xml;charset=utf-8');
    showFeedback('已下载纯原生无外链 SVG，可直接提交进你自己的 GitHub 主页仓库。');
  });

  copyShareBtn.addEventListener('click', async () => {
    if (!currentResult) return;
    const shareUrl = `${window.location.origin}${window.location.pathname}?u=${encodeURIComponent(currentResult.login)}&skin=${encodeURIComponent(currentSkin)}#oracle`;
    try {
      await navigator.clipboard.writeText(shareUrl);
      showFeedback(`分享链接已复制：?u=${currentResult.login}&skin=${currentSkin}`);
    } catch {
      showFeedback(`可手动复制链接：${shareUrl}`);
    }
  });

  // 供测试脚本导出校验（不暴露任何隐私）
  window.__everDawnOracle = {
    exportCurrentPng: () => renderSvgToPngDataUrl(currentSvg),
    getCurrentSvg: () => currentSvg
  };

  const params = new URLSearchParams(window.location.search);
  const urlUser = params.get('u');
  const urlSkin = params.get('skin');
  if (urlSkin && SKINS[urlSkin]) {
    currentSkin = urlSkin;
    skinBtns.forEach((b) => b.classList.toggle('is-active', b.dataset.skin === currentSkin));
  }
  if (urlUser) {
    const hasOffline = Boolean(OFFLINE_SNAPSHOTS[urlUser.toLowerCase()]);
    runQuery(urlUser, { preferOffline: hasOffline });
  } else {
    runQuery('downdawn', { preferOffline: true });
  }
}
