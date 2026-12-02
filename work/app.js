/* =============================================================
   作品墙 — Canva 模板页复刻
   -------------------------------------------------------------
   · 布局：justify rows（layout.js，与 Canva 实测对齐）
   · 卡片：缩略图 + 左下播放键 + 左上类型徽章 + 右上时长（PC hover 显示）
   · 详情：stage 高度横竖屏一致；分镜条在视频下方横向滚动，张数随时长变化
   · 图：thumb=画廊封面（自托管优先、YouTube 多尺寸兜底）；storyboard=详情分镜帧
   ============================================================= */

const Layout = window.CanvaLayout;

/* ── 权重：高权重排最前（组内按上传日期【倒序】，最新在前），未标注的保持数据原顺序，低权重洗牌后压底 ── */
const WEIGHTS = {
  'cyagen-gene-editing-brand-film': 'high',
  'psk-2025-korea-biotech-exhibition': 'high',
  'world-lupus-day-nkg-models': 'high',
  'lupus-sle-research-whiteboard': 'high',
  'ko-mice-bogo-academic-grant': 'high',
  '16k-ko-cko-sperm-repository': 'high',
  'trailblazer-grant-1m-campaign': 'high',
  'glaucoma-drug-discovery-webinar': 'high',
  'hugo-tau-3r-4r-ad-pathology': 'high',
  'diabetes-metabolic-mouse-models': 'high',
  'hugo-gt-neuroscience-models': 'high',
  'lilie-ielts-speaking-part-3-2026': 'high',
  'nod-scid-immunodeficiency-history': 'low',
  'ai-aav-capsid-design': 'low',
  'rddc-ai-rare-disease-diagnosis': 'low',
  'car-t-translational-research-nkg': 'low',
  'humanized-tau-model-alzheimers': 'low',
  'validating-hugo-tau-ad-ftd': 'low',
  'wet-amd-gene-therapy-story': 'low',
  'wet-amd-ophthalmology-brand-film': 'low'
};
function orderVideos(list) {
  const d = (v) => String(v.uploadDate || '');
  const high = list.filter((v) => WEIGHTS[v.slug] === 'high')
                   .sort((a, b) => d(b).localeCompare(d(a)));   // 最新发布在前
  const rest = list.filter((v) => !WEIGHTS[v.slug]);
  const low = list.filter((v) => WEIGHTS[v.slug] === 'low');
  for (let i = low.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [low[i], low[j]] = [low[j], low[i]];
  }
  return high.concat(rest).concat(low);
}

/* ------------------------------------------------------------
   素材基址
   · 本机调试（localhost / 127.0.0.1）：相对路径，本地服务器「本地优先 + 云端兜底」
   · 其余（线上站点、trycloudflare 隧道）：一律走云端素材站 cdn.assets.new.tg
     —— 隧道是走家里带宽中转的，素材再穿一次隧道会更慢，所以默认直连云端。
   · 想在隧道里临时看本地改动：加 ?assets=local 强制走本地。
   所有素材引用都过一次 assetUrl()，别直接拼路径。
   ------------------------------------------------------------ */
const __wantLocal = new URLSearchParams(location.search).get('assets') === 'local';
const __isLocal = location.hostname === 'localhost' || location.hostname === '127.0.0.1';
const ASSET_BASE = (__isLocal || __wantLocal) ? '' : 'https://cdn.assets.new.tg/';
const assetUrl = (p) => (!p || /^https?:\/\//.test(p) ? p : ASSET_BASE + p);

const el = {
  gallery:    document.getElementById('gallery'),
  empty:      document.getElementById('empty'),
  count:      document.getElementById('resultCount'),
  heroSub:    document.getElementById('heroSub'),
  search:     document.getElementById('searchInput'),
  searchClear:document.getElementById('searchClear'),
  filters:    document.getElementById('filters'),
  tabs:       document.querySelector('.tabs'),

  detail:     document.getElementById('detail'),
  dTitle:     document.getElementById('detailTitle'),
  dMeta:      document.getElementById('detailMeta'),
  dStats:     document.getElementById('detailStats'),
  dAvatar:    document.getElementById('detailAvatar'),
  dBy:        document.getElementById('detailBy'),
  dProduct:   document.getElementById('detailProduct'),
  dCopy:      document.getElementById('detailCopy'),
  dDesc:      document.getElementById('detailDesc'),
  dCta:       document.getElementById('detailCta'),
  detailClose:document.querySelector('.detail__close'),
  detailMain: document.getElementById('detailMain'),
  stage:      document.getElementById('stage'),
  stageZoom:  document.getElementById('stageZoom'),

  stripTrack: document.getElementById('stripTrack'),
  stripWrap:  document.querySelector('.filmstrip__stripwrap'),
  stripProgress: document.getElementById('stripProgress'),
  stripView:  document.getElementById('stripViewport'),
  stripPrev:  document.getElementById('stripPrev'),
  stripNext:  document.getElementById('stripNext'),
};

const state = {
  videos: [],
  filtered: [],
  query: '',
  channel: 'all',      // 平台：all / youtube / linkedin / wechat / douyin
  facet: { aspect: 'all', type: 'all', ctype: 'all' },
  active: null,      // 当前打开的作品
  shots: [],         // 当前作品的分镜
  activeShot: 0,
};

const CHANNEL_LABEL = { youtube: 'YouTube', linkedin: 'LinkedIn', wechat: '公众号', douyin: '抖音' };
const CHANNEL_ORDER = ['all', 'youtube', 'linkedin', 'wechat', 'douyin'];

function slugify(s) {
  return (s || '').toString().trim().toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'general';
}

/* 「内容」筛选的展示顺序：未列出的（如“其他”）排在最后，同级再按数量 */
const CTYPE_ORDER = ['shorts', 'product-showcase', 'whiteboard-animation',
  'tutorial', 'brand-video', 'webinar', 'facility-sop', 'interview'];
const CTYPE_RANK = {};
CTYPE_ORDER.forEach((k, i) => { CTYPE_RANK[k] = i; });

/* ============================================================
   工具
   ============================================================ */

function clamp(n, lo, hi) { return Math.max(lo, Math.min(hi, n)); }

/* 缩略图：只走自托管素材（线上 = cdn.assets.new.tg，本地 = 服务器兜底）。
   不再回退 i.ytimg.com——国内访问不到，还会把访客 IP 暴露给 YouTube。
   调试：?thumb=off 强制占位 */
const thumbMode = new URLSearchParams(location.search).get('thumb') || 'auto';
const THUMB_TIMEOUT = 10000;

function attachThumb(img, preferred) {
  if (thumbMode === 'off' || !preferred) { img.classList.add('is-broken'); return; }
  let settled = false;
  const timer = setTimeout(() => { done(true); }, THUMB_TIMEOUT);
  function done(broken) {
    if (settled) return;
    settled = true;
    clearTimeout(timer);
    if (broken) img.classList.add('is-broken');
  }
  img.addEventListener('error', () => done(true));
  img.addEventListener('load', () => done(false));
  img.src = preferred;
}

/* 卡片封面的懒加载自己实现（IntersectionObserver + 滚动兜底）：
   原生 loading="lazy" 在本页出现过「首屏以下始终不触发、切 tab 才恢复」的问题，不再依赖它。 */
const THUMB_ROOT_MARGIN = '1200px';
let thumbObserver = null;

function loadCardThumb(img, src, immediate) {
  if (immediate || !src || typeof IntersectionObserver === 'undefined') {
    attachThumb(img, src);
    return;
  }
  img.dataset.thumbSrc = src;
  img.removeAttribute('loading');
  if (!thumbObserver) {
    thumbObserver = new IntersectionObserver((entries) => {
      entries.forEach((en) => {
        if (!en.isIntersecting) return;
        const el = en.target;
        thumbObserver.unobserve(el);
        attachThumb(el, el.dataset.thumbSrc);
        delete el.dataset.thumbSrc;
      });
    }, { rootMargin: THUMB_ROOT_MARGIN + ' 0px', threshold: 0 });
  }
  thumbObserver.observe(img);
}

/* 兜底：滚动时把已进视口附近、却还没被 Observer 触发的封面直接加载 */
function flushVisibleThumbs() {
  const imgs = document.querySelectorAll('.card__img[data-thumb-src]');
  if (!imgs.length) return;
  const vh = window.innerHeight || 800;
  imgs.forEach((img) => {
    const r = img.getBoundingClientRect();
    if (r.bottom < -200 || r.top > vh + 600) return;
    if (thumbObserver) thumbObserver.unobserve(img);
    attachThumb(img, img.dataset.thumbSrc);
    delete img.dataset.thumbSrc;
  });
}

function formatViews(n) {
  if (!n && n !== 0) return '—';
  if (n >= 10000) return (n / 10000).toFixed(1).replace(/\.0$/, '') + '万';
  if (n >= 1000) return (n / 1000).toFixed(1).replace(/\.0$/, '') + 'k';
  return String(n);
}

function formatDate(ymd) {
  if (!ymd || ymd.length < 8) return '—';
  return `${ymd.slice(0, 4)}-${ymd.slice(4, 6)}-${ymd.slice(6, 8)}`;
}

function timecode(sec) {
  sec = Math.max(0, Math.round(sec || 0));
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  const mm = String(m).padStart(2, '0');
  const ss = String(s).padStart(2, '0');
  return h ? `${h}:${mm}:${ss}` : `${m}:${ss}`;
}

function shortTimecode(sec) {
  sec = Math.max(0, Math.round(sec || 0));
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  const ss = String(s).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`;
}

function escapeHtml(str) {
  return String(str == null ? '' : str)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

/* ============================================================
   分镜（关键帧）
   —— 张数不再固定：按视频实际时长推算
   ============================================================ */

function shotCount(v) {
  const dur = Number(v.duration) || 0;
  if (v.aspect === '9:16') return clamp(Math.round(dur / 8) || 3, 3, 12);
  return clamp(Math.round(dur / 40) || 4, 4, 16);
}

function buildStoryboard(v) {
  // 非视频作品：封面板 + 额外帧 + 高光帧，依次展示（否则不显示分镜）
  if (v.channel && v.channel !== 'youtube') {
    const list = [];
    if (v.thumb) list.push({ t: 0, img: v.thumb, aspect: v.aspect, label: '预览' });
    if (Array.isArray(v.extraFrames)) {
      v.extraFrames.forEach((img, i) => list.push({ t: i + 1, img, aspect: v.aspect, label: '预览' }));
    }
    if (Array.isArray(v.highlights)) {
      v.highlights.forEach((h, i) => list.push({ t: h.t == null ? i + 1 : h.t, img: h.img, aspect: v.aspect, label: '高光', hero: !!h.hero }));
    }
    return list;
  }

  let shots;
  // 精选帧（人工高光）优先；其次本地分镜帧；否则按时长均分
  if (Array.isArray(v.highlights) && v.highlights.length) {
    shots = v.highlights.map((h) => ({
      t: h.t, img: h.img, aspect: v.aspect, label: '', hero: !!h.hero,
    }));
  } else if (Array.isArray(v.storyboard) && v.storyboard.length) {
    shots = v.storyboard.slice();
  } else {
    const n = shotCount(v);
    const dur = Number(v.duration) || n * 40;
    const step = dur / n;
    shots = Array.from({ length: n }, (_, i) => ({
      t: Math.round(i * step),
      aspect: v.aspect,
      label: `第 ${i + 1} 段`,
    }));
  }

  // 封面作为第 0 帧（分辨率更高），点它 = 回 0 秒；URL 约定不带 t 即此帧
  if (v.thumb) shots.unshift({ t: 0, img: v.thumb, aspect: v.aspect, label: '封面', hero: true });
  return shots;
}

/* ============================================================
   筛选器
   ============================================================ */

function facetDefs() {
  const byType = { all: 0, long: 0, short: 0, post: 0, article: 0 };
  const byTopic = {};
  const byAspect = { all: 0, '16:9': 0, '9:16': 0 };

  for (const v of state.videos) {
    byType.all++;
    byType[v.type] = (byType[v.type] || 0) + 1;
    byAspect.all++;
    byAspect[v.aspect] = (byAspect[v.aspect] || 0) + 1;
    const t = (v.contentType || '').split(' - ')[0] || '其他';
    const key = slugify(t);
    if (!byTopic[key]) byTopic[key] = { count: 0, label: t };
    byTopic[key].count++;
  }

  return [
    {
      key: 'channel', label: 'All',
      options: [
        { value: 'all', label: 'All', count: state.videos.length },
        ...CHANNEL_ORDER.slice(1).map((k) => ({
          value: k,
          label: CHANNEL_LABEL[k],
          count: state.videos.filter((v) => (v.channel || 'youtube') === k).length,
        })),
      ],
    },
    {
      key: 'type', label: '类型',
      options: [
        { value: 'all', label: '全部', count: byType.all },
        { value: 'long', label: '长视频', count: byType.long || 0 },
        { value: 'short', label: '短视频', count: byType.short || 0 },
        { value: 'post', label: '社媒图', count: byType.post || 0 },
        { value: 'article', label: '图文', count: byType.article || 0 },
      ],
    },
    {
      key: 'ctype', label: '内容',
      options: [
        { value: 'all', label: '全部', count: state.videos.length },
        ...Object.entries(byTopic)
          .sort((a, b) => ((CTYPE_RANK[a[0]] ?? 99) - (CTYPE_RANK[b[0]] ?? 99)) || b[1].count - a[1].count)
          .map(([key, x]) => ({ value: key, label: x.label, count: x.count })),
      ],
    },
  ];
}

function buildFilters() {
  el.filters.innerHTML = '';
  for (const def of facetDefs()) {
    const chip = document.createElement('button');
    chip.className = 'chip';
    chip.type = 'button';
    chip.dataset.facet = def.key;
    chip.setAttribute('aria-expanded', 'false');
    chip.innerHTML = `
      <span class="chip__text">${escapeHtml(def.label)}</span>
      <svg class="chip__caret" viewBox="0 0 24 24" aria-hidden="true">
        <path d="M6 9l6 6 6-6" fill="none" stroke="currentColor" stroke-width="2"
              stroke-linecap="round" stroke-linejoin="round"/>
      </svg>`;

    const menu = document.createElement('div');
    menu.className = 'dropdown';
    menu.hidden = true;
    menu.innerHTML = def.options.map((o) => `
      <button class="dropdown__option" type="button" data-value="${escapeHtml(o.value)}">
        <span>${escapeHtml(o.label)}</span>
      </button>`).join('');

    chip.appendChild(menu);
    el.filters.appendChild(chip);

    function openMenu(forHover) {
      clearTimeout(menu.__hideTimer);
      closeAllMenus(menu);
      menu.hidden = false;
      chip.classList.add('is-open');
      chip.setAttribute('aria-expanded', 'true');
      // 点击且视口过低 → 居中弹窗 + 遮罩；
      // hover 预览一律不走遮罩：否则整屏 backdrop 会盖住 chip、瞬间把指针“抢走”触发 mouseleave → 菜单自我关闭
      if (window.innerHeight < 520 && !forHover) {
        menu.classList.add('is-modal');
        ensureBackdrop();
      } else {
        menu.classList.remove('is-modal');
        placeDropdown(chip, menu);
      }
      void menu.offsetWidth;          // 唤醒入场过渡，避免 0ms 硬弹
      menu.classList.add('is-open');
    }

    chip.addEventListener('click', (e) => {
      if (e.target.closest('.dropdown__option')) return;
      if (!menu.classList.contains('is-open')) { openMenu(false); return; }
      closeAllMenus();
    });

    // 鼠标设备：hover 即展开；菜单与芯片间有 6px 间隙，移出后延迟片刻再收（跨过间隙不误关）
    if (window.matchMedia('(hover: hover) and (pointer: fine)').matches) {
      let hideTimer = null;
      const cancelHide = () => { clearTimeout(hideTimer); };
      const scheduleHide = () => {
        cancelHide();
        hideTimer = setTimeout(() => { closeAllMenus(); }, 180);   // 同时拆掉可能存在的 modal 遮罩
      };
      chip.addEventListener('mouseenter', () => { if (!menu.classList.contains('is-open')) openMenu(true); });
      chip.addEventListener('mouseleave', scheduleHide);
      menu.addEventListener('mouseenter', cancelHide);
      menu.addEventListener('mouseleave', scheduleHide);
    }

    menu.addEventListener('click', (e) => {
      const opt = e.target.closest('.dropdown__option');
      if (!opt) return;
      if (def.key === 'channel') {
        state.channel = opt.dataset.value;
        // 同步顶部 tab 高亮
        const idx = Math.max(0, CHANNEL_ORDER.indexOf(state.channel));
        [...el.tabs.querySelectorAll('.tab')].forEach((t, i) => {
          const on = i === idx;
          t.classList.toggle('is-active', on);
          t.setAttribute('aria-selected', on ? 'true' : 'false');
        });
      } else {
        state.facet[def.key] = opt.dataset.value;
      }
      closeAllMenus();
      syncChips();
      applyFilter();
      syncUrl();
    });
  }
  syncChips();
}

function closeAllMenus(exceptMenu) {
  const b = document.querySelector('.dropdown-backdrop');
  if (b && !exceptMenu) {
    b.classList.remove('is-open');
    clearTimeout(b.__hideTimer);
    b.__hideTimer = setTimeout(() => b.remove(), 200);
  }
  el.filters.querySelectorAll('.dropdown').forEach((d) => {
    if (d === exceptMenu) return;
    d.classList.remove('is-open');
    clearTimeout(d.__hideTimer);
    d.__hideTimer = setTimeout(() => {
      if (!d.classList.contains('is-open')) { d.hidden = true; d.classList.remove('is-modal'); }
    }, 180);
  });
  el.filters.querySelectorAll('.chip').forEach((c) => {
    if (exceptMenu && c.contains(exceptMenu)) return;
    c.classList.remove('is-open');
    c.setAttribute('aria-expanded', 'false');
  });
}

const mobileQuery = window.matchMedia('(max-width: 720px)');

/* 居中弹窗的遮罩层 */
function ensureBackdrop() {
  let b = document.querySelector('.dropdown-backdrop');
  if (!b) {
    b = document.createElement('div');
    b.className = 'dropdown-backdrop';
    b.addEventListener('click', () => closeAllMenus());
    document.body.appendChild(b);
  }
  clearTimeout(b.__hideTimer);
  void b.offsetWidth;
  b.classList.add('is-open');
}

/* 窄屏下 .filters 横向滚动会裁剪 absolute 子菜单 → 改 fixed，按芯片位置就近摆放（不飞天）；高度过低时走 is-modal 居中弹窗 */
function placeDropdown(chip, menu) {
  if (menu.classList.contains('is-modal')) return;
  if (!mobileQuery.matches) {
    menu.style.cssText = '';
    return;
  }
  const r = chip.getBoundingClientRect();
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const mw = Math.max(176, Math.min(220, vw - 24));
  const contentH = menu.scrollHeight || 240;
  const mh = Math.max(120, Math.min(contentH, 260, vh - 24));
  const left = Math.max(12, Math.min(r.left, vw - mw - 12));
  let top = r.bottom + 6;
  if (top + mh > vh - 12) {
    const above = r.top - 6 - mh;
    top = above >= 12 ? above : Math.max(12, vh - mh - 12);
  }
  Object.assign(menu.style, {
    position: 'fixed',
    left: `${left}px`,
    top: `${top}px`,
    width: `${mw}px`,
    maxHeight: `${mh}px`,
    zIndex: '200',
  });
}

function syncChips() {
  const defs = facetDefs();
  el.filters.querySelectorAll('.chip').forEach((chip) => {
    const key = chip.dataset.facet;
    const def = defs.find((d) => d.key === key);
    const cur = key === 'channel' ? state.channel : state.facet[key];
    const opt = def.options.find((o) => o.value === cur);
    chip.querySelector('.chip__text').textContent =
      cur === 'all' ? def.label : opt ? opt.label : def.label;
    chip.classList.toggle('is-set', cur !== 'all');
    chip.querySelectorAll('.dropdown__option').forEach((o) => {
      o.classList.toggle('is-active', o.dataset.value === cur);
    });
  });
}

/* ============================================================
   过滤 + 渲染
   ============================================================ */

function matches(v) {
  const f = state.facet;
  if (state.channel !== 'all' && (v.channel || 'youtube') !== state.channel) return false;
  if (f.type !== 'all' && v.type !== f.type) return false;
  if (f.ctype !== 'all' && slugify((v.contentType || '').split(' - ')[0] || '其他') !== f.ctype) return false;
  if (state.query) {
    const hay = `${v.title} ${v.description} ${v.product} ${v.contentType}`.toLowerCase();
    if (!hay.includes(state.query)) return false;
  }
  return true;
}

function applyFilter() {
  state.filtered = state.videos.filter(matches);
  el.count.textContent = '';
  el.empty.hidden = state.filtered.length > 0;
  renderGallery();
}

/* URL 同步：筛选/搜索写入查询参数（replaceState，不产生历史） */
function syncUrl() {
  const p = new URLSearchParams();
  if (state.channel !== 'all') p.set('channel', state.channel);
  const f = state.facet;
  if (f.type !== 'all') p.set('type', f.type);
  if (f.ctype !== 'all') p.set('ctype', f.ctype);
  if (state.query) p.set('q', state.query);
  const qs = p.toString();
  const base = location.pathname === '/' ? '/' : location.pathname;
  try { history.replaceState({}, '', base + (qs ? '?' + qs : '')); } catch {}
}

function readUrl() {
  const p = new URLSearchParams(location.search);
  state.channel = p.get('channel') || 'all';
  state.facet.type = p.get('type') || 'all';
  state.facet.ctype = p.get('ctype') || 'all';
  state.query = p.get('q') || '';
  el.search.value = state.query;
  el.searchClear.hidden = !state.query;
  const idx = Math.max(0, CHANNEL_ORDER.indexOf(state.channel));
  [...el.tabs.querySelectorAll('.tab')].forEach((t, i) => {
    const on = i === idx;
    t.classList.toggle('is-active', on);
    t.setAttribute('aria-selected', on ? 'true' : 'false');
  });
}

function renderGallery() {
  const W = el.gallery.clientWidth || window.innerWidth - 80;
  const params = Layout.paramsFor(window.innerWidth);

  const items = state.filtered.map((v) => ({
    v,
    ratio: Layout.ASPECT_RATIO[v.aspect] ?? 16 / 9,
  }));

  const rows = Layout.layoutRows(items.map((i) => i.ratio), W, params);

  el.gallery.innerHTML = '';
  const frag = document.createDocumentFragment();
  let cursor = 0;
  const vh = window.innerHeight || 800;
  let topAcc = 0;   // 行顶部累计高度：首屏附近的行直接加载，更靠下的交给懒加载

  for (const row of rows) {
    const rowEl = document.createElement('div');
    // 行高被上限夹住时这一行填不满容器，居中比左对齐好看
    rowEl.className = row.filled ? 'row' : 'row is-partial';
    rowEl.style.height = `${row.height}px`;
    const eager = topAcc < vh * 1.5;

    row.ratios.forEach((ratio, i) => {
      const item = items[cursor++];
      rowEl.appendChild(buildCard(item.v, row.widths[i], row.height, eager));
    });

    frag.appendChild(rowEl);
    topAcc += row.height + params.gap;
  }
  el.gallery.appendChild(frag);
  // 布局稳定后补一次兜底加载（防 Observer 未触发）
  setTimeout(flushVisibleThumbs, 250);
}

function buildCard(v, width, height, eager) {
  const card = document.createElement('a');
  card.className = 'card';
  card.href = v.slug ? `/work/${v.slug}` : `/video/${v.id}`;
  card.style.width = `${width}px`;
  card.style.height = `${height}px`;
  card.tabIndex = 0;
  card.setAttribute('role', 'link');
  card.setAttribute('aria-label', `打开 ${v.title}`);
  card.dataset.id = v.id;
  card.dataset.aspect = v.aspect;

  const vertical = v.aspect === '9:16';

  // 兜底层先入 DOM，缩略图盖在上面；图挂了就把 img 隐藏，兜底层露出来
  const fb = document.createElement('div');
  fb.className = 'card__fallback';
  fb.innerHTML = `<span>${escapeHtml(
    (v.contentType || '').split(' - ')[0]
  )}</span>`;
  card.appendChild(fb);

  const media = document.createElement('div');
  media.className = 'card__media' + (vertical ? ' card__media--vertical' : '');
  const img = document.createElement('img');
  img.className = 'card__img';
  img.alt = '';
  img.decoding = 'async';
  loadCardThumb(img, v.thumb, !!eager);
  media.appendChild(img);

  // 悬停预览层：封面始终不动，精选帧叠在上面淡入淡出
  const hover = document.createElement('img');
  hover.className = 'card__hover';
  hover.alt = '';
  hover.loading = 'lazy';
  hover.decoding = 'async';
  media.appendChild(hover);
  card.appendChild(media);

  // 左下：播放键（Canva 同位置）
  const play = document.createElement('span');
  play.className = 'card__play';
  play.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">
    <path d="M8 5.5v13l11-6.5z" fill="currentColor"/></svg>`;
  card.appendChild(play);

  // 左上徽章：YouTube 显示题材/内容类型；其他平台显示平台名；竖屏不显示（窄，避免遮挡，只留时长）
  const ctype = (v.contentType || '').split(' - ')[0];
  const chLabel = CHANNEL_LABEL[v.channel];
  const isYT = !v.channel || v.channel === 'youtube';
  const badgeText = vertical ? '' : (isYT ? (ctype || '') : (chLabel || ''));
  if (badgeText) {
    const badge = document.createElement('span');
    badge.className = 'card__badge';
    badge.textContent = badgeText;
    card.appendChild(badge);
  }

  // 右上：时长
  const time = document.createElement('span');
  time.className = 'card__time';
  time.textContent = v.durationText || timecode(v.duration);
  card.appendChild(time);

  // 悬停预览：有精选帧就轮播这些帧（国内观众不依赖 YouTube）
  card.addEventListener('mouseenter', () => startHoverPreview(card, v));
  card.addEventListener('mouseleave', () => stopHoverPreview(card));

  card.addEventListener('click', (e) => { e.preventDefault(); openDetail(v); });   // Ctrl/中键/右键菜单由浏览器走 href
  card.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openDetail(v); }
  });

  return card;
}

/* 卡片悬停轮播：只切换叠在上层的预览图，封面不动 → 离开瞬时恢复 */
const hoverTimers = new Map();
function startHoverPreview(card, v) {
  // 有人工精选帧用精选帧，没有则用机械帧（storyboard）——所有作品都能 hover
  const shots = (Array.isArray(v.highlights) && v.highlights.length) ? v.highlights : v.storyboard;
  if (!shots || shots.length < 2) return;
  const hover = card.querySelector('.card__hover');
  if (!hover) return;
  shots.forEach((h) => { const p = new Image(); p.src = h.img; });
// 首帧是封面/近封面，hover 从第 1 帧开始，立刻有变化
let i = shots.length > 1 ? 1 : 0;
  hover.src = shots[i].img;
  hover.classList.add('is-on');
  const timer = setInterval(() => {
    i = (i + 1) % shots.length;
    hover.src = shots[i].img;
  }, 700);
  hoverTimers.set(card, { timer });
}

function stopHoverPreview(card) {
  const rec = hoverTimers.get(card);
  if (!rec) return;
  clearInterval(rec.timer);
  const hover = card.querySelector('.card__hover');
  if (hover) hover.classList.remove('is-on');
  hoverTimers.delete(card);
}

/* ============================================================
   详情层
   ============================================================ */

function youtubeEmbedUrl(v, t = 0) {
  const id = v.id ||
    (v.url.match(/[?&]v=([\w-]+)/) || v.url.match(/\/shorts\/([\w-]+)/) || [])[1];
  if (!id) return '';
  // YouTube 的 start 只认整数秒，storyboard 里的 t 常是小数（如 19.61），不取整会被忽略 → 永远从头播
  const sec = Math.round(Number(t) || 0);
  const p = new URLSearchParams();
  if (sec > 0) p.set('start', String(sec));
  p.set('rel', '0');
  p.set('enablejsapi', '1');   // 允许用 postMessage 发 seekTo，切分镜时不重载 iframe
  return `https://www.youtube.com/embed/${id}?${p.toString()}`;
}

function youtubeWatchUrl(v, t = 0) {
  try {
    const u = new URL(v.url);
    const sec = Math.round(Number(t) || 0);
    if (sec > 0) u.searchParams.set('t', `${sec}s`);
    return u.toString();
  } catch { return v.url; }
}

/* 清空舞台与播放器状态：打开新作品 / 关闭详情都走这里。
   目的：任何时刻只存在一个 YouTube 播放器，避免出现「上一个还在后台播、新的又起一个」的双音频。 */
function resetStage() {
  if (ytPlayer) { try { ytPlayer.destroy(); } catch {} ytPlayer = null; }
  el.stage.innerHTML = '';
  stageFrame = null;
  currentVideoId = null;
  stageReady = false;
  pendingSeek = null;
  stagePlaying = false;
  clearTimeout(offlineTimer); offlineTimer = null;
  clearTimeout(reconnectTimer); reconnectTimer = null;
  stopProgressWatch();
  stageOffline = false;
  offlineUI = false;
  reconnectAttempts = 0;
  ytInitToken++;   // 让还卡在 loadYT 里的旧回调失效，防止并发建出第二个播放器
  document.querySelector('.detail__offline')?.remove();
}

function openDetail(v) {
  clearTimeout(el.detail.__hideTimer);
  resetStage();
  state.active = v;
  state.shots = buildStoryboard(v);
  state.activeShot = null;   // 进入不选中任何帧；点击后才高亮

  el.dTitle.textContent = v.title;

  // meta：YouTube 显示类型/尺寸；其他平台显示平台/画幅
  const isYT = !v.channel || v.channel === 'youtube';
  const typeWord = (v.contentType || 'Video').split(' - ')[0];
  const dims = v.aspect === '9:16' ? '1080 × 1920 px' : '1920 × 1080 px';
  if (isYT) {
    el.dMeta.textContent = `${typeWord} (${v.aspect}) · ${dims}`;
    el.dStats.textContent = (v.views || 0) >= 1000
      ? `${formatViews(v.views)} 次观看${(formatDate(v.uploadDate) !== '—') ? ' · ' + formatDate(v.uploadDate) : ''}`
      : formatDate(v.uploadDate);
  } else {
    el.dMeta.textContent = `${CHANNEL_LABEL[v.channel] || v.sourceTab || '作品'} · ${v.aspect || ''}`;
    el.dStats.textContent = (v.views || 0) >= 1000
      ? `${formatViews(v.views)} 次观看${(formatDate(v.uploadDate) !== '—') ? ' · ' + formatDate(v.uploadDate) : ''}`
      : (v.durationText || '');
  }
  el.dProduct.textContent = v.product || v.sourceTab || '';
  // 机构署名：有机构 logo/名则用，否则 Cyagen
  const orgName = v.org || 'Cyagen';
  el.dAvatar.src = v.orgLogo || assetUrl('cyagen-icon.png');
  el.dAvatar.alt = orgName;
  el.dBy.textContent = orgName;

  // 主按钮：YouTube 保持「在 YouTube 打开」；其他平台一律显示「访问原链接」（链接未补时占位）
  if (isYT) {
    el.dCta.href = `https://www.youtube.com/watch?v=${v.id}`;
    el.dCta.innerHTML = '在 YouTube 打开';
    el.dCta.title = '';
    el.dCta.style.display = '';
  } else {
    el.dCta.textContent = '访问原链接';
    el.dCta.href = v.url || '#';
    el.dCta.title = v.url ? '' : '暂无原链接';
    el.dCta.style.display = '';
  }

  el.dDesc.textContent = v.description || v.note || '暂无简介。';

  // 地址栏同步为 /work/<slug>（真实路径，可分享、可被搜索引擎抓取）
  try {
    const url = '/work/' + encodeURIComponent(v.slug || v.id);
    if (location.pathname !== url) history.pushState({ id: v.id }, '', url);
  } catch (e) { /* file:// 等环境静默失败 */ }

  // 先显示面板再渲染：hidden 状态下量不到宽度，左右箭头会算错
  el.detail.hidden = false;

  // 清掉可能还在跑的卡片悬停轮播
  for (const [card] of hoverTimers) stopHoverPreview(card);

  updateStageHeight();
  renderFilmstrip();
  // 直达链接可带 ?t=80s：打开后从该时间点开始
  let startT = 0;
  try {
    const p = new URLSearchParams(location.search).get('t');
    if (p) startT = Math.max(0, Math.round(Number(String(p).replace(/s$/i, '')) || 0));
  } catch {}
  renderStage(startT > 0 ? startT : null);
  // 非视频作品：高度按视口−分镜条算出（含窄屏），避免 flex/grid 高度循环依赖
  if (v.channel && v.channel !== 'youtube') updateEmbedHeight();
  requestAnimationFrame(() => { updateStripNav(); updateStripProgress(); });

  document.body.style.overflow = 'hidden';
  void el.detail.offsetWidth;
  el.detail.classList.add('is-open');
  el.detailClose.focus({ preventScroll: true });
}

// 关闭详情
function closeDetail(back) {
  if (el.detail.hidden || !el.detail.classList.contains('is-open')) return;
  if (ytPlayer && ytPlayer.pauseVideo) { try { ytPlayer.pauseVideo(); } catch {} }   // 声音立即停，画面随面板柔顺淡出
  el.detail.classList.remove('is-open');
  clearTimeout(el.detail.__hideTimer);
  el.detail.__hideTimer = setTimeout(() => {
    if (el.detail.classList.contains('is-open')) return;
    resetStage();
    el.detail.hidden = true;
    document.body.style.overflow = '';
    state.active = null;
    state.shots = [];
    state.activeShot = null;
    // 放大态不持久化：关闭即恢复缩小
    el.detail.classList.remove('detail--zoomed', 'detail--playing', 'detail--vertical');
    el.stripTrack.innerHTML = '';
    // 不再记录来源、也不自动跳回：从 project 新标签页过来时，关闭就留在作品墙
    // （若仍有 history 记录则退回列表）
    try {
      if (location.pathname !== '/') history.pushState({}, '', './');
    } catch (e) { /* 忽略 */ }
  }, 210);
}

/* 从地址栏路径找作品：/work/<slug> 或 /video/<id> */
function routeFromPath() {
  let m = location.pathname.match(/^\/work\/([^/]+)/);
  if (m) {
    const key = decodeURIComponent(m[1]);
    return state.videos.find((v) => v.slug === key || v.id === key) || null;
  }
  m = location.pathname.match(/^\/video\/([^/]+)/);
  if (m) {
    return state.videos.find((v) => v.id === decodeURIComponent(m[1])) || null;
  }
  return null;
}

/* —— 分镜条：视频下方。高度统一，宽度按各自画幅比例 —— */
/* 帧链接：/work/<slug>?t=秒（首帧不带 t） */
function frameUrl(v, t) {
  const base = v.slug ? `/work/${encodeURIComponent(v.slug)}` : `/video/${encodeURIComponent(v.id)}`;
  const sec = Math.round(Number(t) || 0);
  return sec > 0 ? `${base}?t=${sec}` : base;
}

/* embed 高度：与 YouTube 同思路，用【宽度】基准（不随高度变），下限 280 上限 540 */
function updateEmbedHeight() {
  const h = Math.round(Math.max(280, Math.min(540, window.innerWidth * 0.52)));
  el.detail.style.setProperty('--embed-h', h + 'px');
}
function renderFilmstrip() {
  const v = state.active;
  el.stripTrack.innerHTML = '';
  // 无分镜（非视频作品）→ 整条分镜栏隐藏，不留空块
  const fs = el.stripView.closest('.filmstrip');
  if (fs) fs.style.display = state.shots.length === 0 ? 'none' : '';

  // 这一条视频的分镜画幅 = 该视频的画幅；16:9 的框宽，9:16 的框窄，但高度一律相同
  const ar = v.aspect === '9:16' ? 9 / 16 : 16 / 9;
  // 图文/网页型作品没有真实时间轴，帧上的时间码直接不显示
  const isVideo = !v.channel || v.channel === 'youtube';

  state.shots.forEach((shot, i) => {
    const btn = document.createElement('a');
    btn.className = 'shot' + (i === state.activeShot ? ' is-active' : '');
    btn.dataset.index = String(i);
    btn.setAttribute('aria-label', `第 ${i + 1} 段，${shortTimecode(shot.t)}`);
    btn.href = frameUrl(v, shot.t);   // 帧链接：/work/<slug>?t=秒（首帧不带 t）

    // 干净的图 + 悬停/选中时才浮出的时间码（对齐 Canva）
    btn.innerHTML = `
<span class="shot__frame" style="aspect-ratio:${ar}">
<img class="shot__thumb" alt="" loading="lazy" decoding="async">
<span class="shot__time"${isVideo ? '' : ' style="display:none"'}>${shortTimecode(shot.t)}</span>
</span>`;

    const img = btn.querySelector('.shot__thumb');
    attachThumb(img, shot.img || '');

    btn.addEventListener('click', (e) => { e.preventDefault(); selectShot(i, true); btn.blur(); });
    el.stripTrack.appendChild(btn);
  });

  el.stripView.scrollLeft = 0;
  updateStripNav();
  updateStripProgress();
}

function selectShot(i, scrollIntoView) {
  state.activeShot = i;
  const shot = state.shots[i];
  if (!shot) return;

  el.stripTrack.querySelectorAll('.shot').forEach((s) => {
    s.classList.toggle('is-active', Number(s.dataset.index) === i);
  });

  // 图片/网页型作品：点封面帧回网页，点其余帧看大图；pdf 保持不动
  const v0 = state.active;
  if (v0 && v0.channel && v0.channel !== 'youtube') {
    if (i === 0 && v0.embed) {
      renderNonVideoStage(v0, 'embed');
    } else if (!v0.pdf) {
      renderNonVideoStage(v0, 'image', shot.img);
    }
    if (scrollIntoView) {
      const node = el.stripTrack.querySelector(`.shot[data-index="${i}"]`);
      if (node) node.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
    }
    return;
  }

  renderStage();
  if (!offlineUI) watchProgressAfterSeek();   // 点帧后观察进度：152 这类错误页 seek 无效、进度不动

  // URL 带上时间点（?t=秒），便于分享引用到具体关键帧
  try {
    const t = Math.round(shot.t);
    const base = location.pathname;
    const sp = new URLSearchParams();
    if (t > 0) sp.set('t', String(t));
    if (DEBUG_YT) sp.set('debug', 'yt');   // 别把调试开关弄丢
    if (YT_ORIGIN !== location.origin) sp.set('ytorigin', YT_ORIGIN);
    const qs = sp.toString();
    history.replaceState({}, '', base + (qs ? '?' + qs : ''));
  } catch {}

  const v = state.active;
  if (!v.channel || v.channel === 'youtube') el.dCta.href = youtubeWatchUrl(v, shot.t);

  if (scrollIntoView) {
    const node = el.stripTrack.querySelector(`.shot[data-index="${i}"]`);
    if (node) {
      const left = node.offsetLeft - el.stripView.clientWidth / 2 + node.offsetWidth / 2;
      el.stripView.scrollTo({ left: Math.max(0, left), behavior: 'smooth' });
    }
  }
}

function updateStripNav() {
  const max = el.stripView.scrollWidth - el.stripView.clientWidth;
  const atStart = el.stripView.scrollLeft <= 1;
  const atEnd = el.stripView.scrollLeft >= max - 1;

  // 两端常显：滚到头的那一侧藏起来（避免压住第一/最后一格）；中间由 CSS 控制 hover 才显
  el.stripPrev.hidden = max <= 1 || atStart;
  el.stripNext.hidden = max <= 1 || atEnd;
  el.stripPrev.disabled = atStart;
  el.stripNext.disabled = atEnd;
  el.stripWrap.classList.toggle('at-start', max > 1 && atStart);
  el.stripWrap.classList.toggle('at-end', max > 1 && atEnd);
}

/* 分镜条滚动进度条：只在滑动时淡入（is-scrolling），停手 500ms 后淡出 */
let stripScrollTimer = null;
function onStripScroll() {
  updateStripNav();
  updateStripProgress();
  el.stripWrap.classList.add('is-scrolling');
  clearTimeout(stripScrollTimer);
  stripScrollTimer = setTimeout(() => el.stripWrap.classList.remove('is-scrolling'), 500);
}

function updateStripProgress() {
  const thumb = el.stripProgress;
  if (!thumb) return;
  const view = el.stripView;
  const track = thumb.parentElement;
  const trackW = track.clientWidth || 1;
  const thumbW = Math.max(28, Math.round((view.clientWidth / view.scrollWidth) * trackW));
  const max = view.scrollWidth - view.clientWidth;
  const ratio = max > 0 ? view.scrollLeft / max : 0;
  thumb.style.width = thumbW + 'px';
  thumb.style.transform = `translateX(${Math.round(ratio * (trackW - thumbW))}px)`;
}

/* 横竖屏共用同一高度：stage 高度取「列宽能容纳的 16:9 高」与「视口 60%」的较小值，
   竖屏视频在同一高度内居中，详情页高度不再随画幅变化 */
function updateStageHeight() {
  const w = el.detailMain.clientWidth || window.innerWidth - 48;
  if (!w) return;
  const h = Math.round(Math.min((w * 9) / 16, window.innerHeight * 0.6));
  el.detail.style.setProperty('--stage-h', `${h}px`);
}

/* 复用同一个 .stage__player / iframe / 占位层。
   首次打开：建 iframe 并带 start；之后切分镜：用 YouTube seekTo 原地跳转。
   不能靠改 src —— 那会整页重载，视频跳回片头。 */
let stageFrame = null;      // 当前播放器的 iframe（YT.Player 创建，用于显隐）
let ytPlayer = null;        // YT.Player 实例
let currentVideoId = null;
let ytApiPromise = null;    // iframe_api 加载 promise（只加载一次）
let stageReady = false;
let pendingSeek = null;
let stagePlaying = false;
let ytInitToken = 0;     // 初始化令牌：防止并发建出两个播放器

/* 调试模式（仅在网址带 ?debug=yt 时生效，访客不受影响）：
   不套离线兑底，并把 YouTube 播放器的事件直接打在页面上，方便截图定位到底卡在哪一步。 */
const DEBUG_YT = new URLSearchParams(location.search).get('debug') === 'yt';
/* 本地调试专用：允许临时指定播放器的 origin（默认当前域名）。
   怀疑“127.0.0.1 被 YouTube 拒播”时，可用 ?ytorigin=<真实域名> 试。 */
const YT_ORIGIN = new URLSearchParams(location.search).get('ytorigin') || location.origin;
function ytDebug(msg) {
  if (!DEBUG_YT) return;
  let bar = document.getElementById('ytDebug');
  if (!bar) {
    bar = document.createElement('div');
    bar.id = 'ytDebug';
    bar.style.cssText = 'position:fixed;left:8px;bottom:8px;z-index:9999;background:rgba(0,0,0,.85);color:#7CFC9A;font:12px/1.6 monospace;padding:8px 10px;max-width:92vw;white-space:pre-wrap;border-radius:6px';
    document.body.appendChild(bar);
  }
  bar.textContent += '\n' + msg;
}

/* YouTube 不可用（断网/被墙）→ 停在关键帧 + 提示条 + 自动重连 */
let stageOffline = false;
let ytAvailable = null;      // null 未探测 / true 通 / false 不通；全局缓存，切换作品不重测
let offlineUI = false;       // 离线 UI（提示条+帧画面）是否显示中
let offlineTimer = null;
let reconnectTimer = null;
let reconnectAttempts = 0;
const RECONNECT_DELAYS = [5000, 10000, 20000, 30000, 30000];

/* 空格 = 播放/暂停（YT.Player API） */
function togglePlay() {
  if (!ytPlayer) return;
  try { stagePlaying ? ytPlayer.pauseVideo() : ytPlayer.playVideo(); } catch {}
}

function seekStage(sec) {
  sec = Math.round(Number(sec) || 0);
  if (ytPlayer && stageReady) { try { ytPlayer.seekTo(sec, true); } catch {} return; }
  pendingSeek = sec;   // 就绪后再跳
}

/* 点击关键帧后的进度探测（152 兼底）：seek 后 10 秒内若从未播放且进度/缓冲无任何推进，
   判定不可播 → 切精选帧。只要播过或缓冲有增长就立即放行（慢网不误伤）。 */
let progressWatch = null;
function watchProgressAfterSeek() {
  if (progressWatch || !ytPlayer) return;
  const start = Date.now();
  let sawPlay = false;
  const t0 = ytCurTime(), f0 = ytLoadedFrac();
  progressWatch = setInterval(() => {
    let st = -99;
    try { st = ytPlayer.getPlayerState(); } catch {}
    if (st === 1) sawPlay = true;
    const t1 = ytCurTime(), f1 = ytLoadedFrac();
    if (t1 > t0 + 0.4 || f1 > f0 + 0.001) { stopProgressWatch(); return; }   // 有推进：正常
    if (Date.now() - start > 10000) {
      stopProgressWatch();
      ytDebug('seek 后 10s 无进度（sawPlay=' + sawPlay + '）');
      if (!sawPlay && !stageOffline && !DEBUG_YT) goStageOffline(false);
    }
  }, 800);
}
function stopProgressWatch() {
  clearInterval(progressWatch);
  progressWatch = null;
}
function ytCurTime() {
  try { return ytPlayer && ytPlayer.getCurrentTime ? ytPlayer.getCurrentTime() : -1; } catch { return -1; }
}
function ytLoadedFrac() {
  try { return ytPlayer && ytPlayer.getVideoLoadedFraction ? ytPlayer.getVideoLoadedFraction() : -1; } catch { return -1; }
}

/* 非视频作品的舞台：mode='embed' 显示原网页 / pdf（默认），mode='image' 显示某一张帧大图 */
function renderNonVideoStage(v, mode, imgSrc) {
  const player = el.stage.querySelector('.stage__player');
  const ph = player && player.querySelector('.stage__ph');
  if (!player || !ph) return;
  el.detail.classList.remove('detail--vertical');
  el.detail.classList.add('detail--embed');
  player.className = 'stage__player';
  if (mode === 'image') {
    ph.innerHTML = imgSrc ? `<img src="${escapeHtml(imgSrc)}" alt="">` : '暂无预览';
  } else if (v.pdf) {
    ph.innerHTML = `<iframe src="${escapeHtml(v.pdf)}" title="文章 PDF" loading="lazy"></iframe>`;
  } else if (v.embed) {
    ph.innerHTML = `<iframe src="${escapeHtml(v.embed)}" title="原文页面" loading="lazy" allowfullscreen></iframe>`;
  } else {
    ph.innerHTML = v.thumb ? `<img src="${escapeHtml(v.thumb)}" alt="">` : '暂无预览';
  }
  ph.hidden = false;
  if (stageFrame) stageFrame.hidden = true;
}

function renderStage(forcedT) {
  const v = state.active;
  if (!v) return;
  const shot = state.shots[state.activeShot];
  const t = forcedT != null ? forcedT : (shot ? shot.t : 0);
  const src = youtubeEmbedUrl(v, t);
  const vertical = v.aspect === '9:16';
  // 竖屏时给详情层打标记：移动端据此隐藏时间戳、显示放大按钮
  el.detail.classList.toggle('detail--vertical', vertical);

  let player = el.stage.querySelector('.stage__player');
  if (!player) {
    player = document.createElement('div');
    el.stage.appendChild(player);
  }
  player.className = 'stage__player' + (vertical ? ' stage__player--vertical' : '');

  let ph = player.querySelector('.stage__ph');
  if (!ph) {
    ph = document.createElement('div');
    ph.className = 'stage__ph';
    ph.textContent = '无法生成播放链接';
    player.appendChild(ph);
  }

  if (!src) {
    ph.hidden = false;
    if (stageFrame) stageFrame.hidden = true;
    return;
  }

  // 非视频作品：默认显示原网页 / pdf；帧条上的封面帧也可切回这里
  if (v.channel && v.channel !== 'youtube') {
    renderNonVideoStage(v, 'embed');
    return;
  }
  el.detail.classList.remove('detail--embed');

  ph.hidden = true;
  if (!DEBUG_YT && (offlineUI || ytAvailable === false)) { enterOffline(); return; }   // 切换作品也走离线（调试模式下不介入）

  if (!ytPlayer) {
    const v = state.active;
    const t0 = t;
    const token = ++ytInitToken;   // 旧回调若已失效就不许再建播放器
    ytDebug('开始加载 iframe_api… id=' + v.id + ' | origin=' + YT_ORIGIN);
    loadYT().then((ok) => {
      if (token !== ytInitToken || !state.active || state.active !== v) return;
      ytDebug('loadYT ok=' + ok + ' | iframe数=' + el.stage.querySelectorAll('iframe').length);
      if (!ok) {
        if (DEBUG_YT) { ytDebug('API 未加载成功 → 调试模式下不做离线降级，舞台保持现状'); return; }
        goStageOffline(true); return;   // API 加载失败 = 网络问题
      }
      initYTPlayer(v, t0);
    });
    return;
  }

  // 复用同一个播放器：换视频用 loadVideoById，不重载
  if (currentVideoId !== v.id) {
    currentVideoId = v.id;
    try { ytPlayer.loadVideoById(v.id); } catch {}
    pendingSeek = t;
  } else if (stageReady) {
    seekStage(t);
  } else {
    pendingSeek = t;
  }
}

/* ── 官方 YT.Player（自动完成握手，能拿 onError / onReady / 元数据） ── */

function loadYT(timeout = 4000) {
  if (window.YT && window.YT.Player) return Promise.resolve(true);
  if (ytApiPromise) return ytApiPromise;
  ytApiPromise = new Promise((resolve) => {
    const prev = window.onYouTubeIframeAPIReady;
    const timer = setTimeout(() => { window.onYouTubeIframeAPIReady = prev; resolve(false); }, timeout);
    window.onYouTubeIframeAPIReady = () => {
      clearTimeout(timer);
      window.onYouTubeIframeAPIReady = prev;
      resolve(true);
    };
    const s = document.createElement('script');
    s.src = 'https://www.youtube.com/iframe_api';
    s.onerror = () => { clearTimeout(timer); window.onYouTubeIframeAPIReady = prev; resolve(false); };
    document.head.appendChild(s);
  });
  return ytApiPromise;
}

function initYTPlayer(v, t) {
  const player = el.stage.querySelector('.stage__player');
  if (!player) return;
  // 兜底：若已有残留播放器/iframe，先清掉，保证同时只有一个
  if (ytPlayer) { try { ytPlayer.destroy(); } catch {} ytPlayer = null; }
  player.querySelectorAll(':scope > div').forEach((n) => {
    if (!n.classList.contains('stage__ph') && !n.classList.contains('stage__shots')) n.remove();
  });
  const holder = document.createElement('div');
  player.appendChild(holder);
  ytPlayer = new YT.Player(holder, {
    videoId: v.id,
    playerVars: { rel: 0, enablejsapi: 1, origin: YT_ORIGIN },
    events: {
      onReady: () => {
        stageReady = true;
        stageFrame = ytPlayer && ytPlayer.getIframe ? ytPlayer.getIframe() : null;
        currentVideoId = v.id;
        ytDebug('onReady | iframe数=' + el.stage.querySelectorAll('iframe').length);
        clearTimeout(offlineTimer); offlineTimer = null;
        // 默认相信能播（第一顺位）；不加元数据探针，避免误判
        if (pendingSeek != null) { const s = pendingSeek; pendingSeek = null; seekStage(s); }
        else if (t > 0) seekStage(t);
      },
      onStateChange: (e) => {
        stagePlaying = e.data === 1;
        el.detail.classList.toggle('detail--playing', stagePlaying);
        ytDebug('state=' + e.data);
        if (e.data === 1 || e.data === 2) markStageOnline();
      },
      onError: (e) => {
        ytDebug('onError data=' + JSON.stringify(e && e.data));
        if (DEBUG_YT) return;   // 调试模式：只报告，不盖离线画面
        goStageOffline(false);   // 100/101/150：视频级错误，不重连
      },
    },
  });
}

/* ── YouTube 不可用兜底（最小干预） ───────────────────────
   默认相信能播。只在以下情况介入：
   ① 网络探测失败（generate_204）→ 离线 + 自动重连；
   ② YT 明确报错 onError（100/101/150）→ 离线；
   ③ 用户点关键帧后进度不动 → 降级离线。
   降级后停在选中帧（未选则停封面），不轮播；ytAvailable 缓存网络结论。 */

/* 不再做 generate_204 网络探测：它会误报（能播嵌入视频的网络也可能访问不了 www.youtube.com）。
   是否不可用只信真实信号：① iframe_api 脚本加载失败；② 播放器 onError；③ 点帧后进度卡死。 */

function markStageOnline() {
  clearTimeout(offlineTimer);
  offlineTimer = null;
  ytAvailable = true;
  exitStageOffline();   // 通了就清 UI
}

function goStageOffline(netProblem = true) {
  if (stageOffline || !state.active) return;
  ytAvailable = false;   // 判定不可用后缓存，切换作品秒开离线 UI
  // 预加载精选帧，切帧不空档
  const v = state.active;
  const list = (Array.isArray(v.highlights) && v.highlights.length) ? v.highlights : v.storyboard;
  (list || []).forEach((s) => { const im = new Image(); im.src = s.img; });
  enterOffline(netProblem);
}

/* 进入/刷新离线态：仅网络问题启动自动重连；视频级错误只留手动「重试」 */
function enterOffline(netProblem = true) {
  const first = !stageOffline;
  stageOffline = true;
  stageReady = false;
  // 隐藏播放器前先暂停：避免它躲在离线画面后面继续放声音
  try { if (ytPlayer && ytPlayer.pauseVideo) ytPlayer.pauseVideo(); } catch {}
  buildStageOfflineUI();
  showOfflineFrame();
  if (first && netProblem) scheduleReconnect();
}

/* 离线画面：停在你点的帧；没选过则停封面（第 0 帧）。不轮播。 */
function showOfflineFrame() {
  const shot = state.activeShot != null ? state.shots[state.activeShot] : state.shots[0];
  showStageShot(shot);
}

function exitStageOffline() {
  stageOffline = false;
  offlineUI = false;
  reconnectAttempts = 0;
  clearTimeout(reconnectTimer);
  reconnectTimer = null;
  const player = el.stage.querySelector('.stage__player');
  if (player) player.querySelector('.stage__shots')?.remove();
  document.querySelector('.detail__offline')?.remove();
  if (stageFrame) stageFrame.hidden = false;
}

function buildStageOfflineUI() {
  const player = el.stage.querySelector('.stage__player');
  if (!player) return;
  if (stageFrame) stageFrame.hidden = true;

  let shots = player.querySelector('.stage__shots');
  if (!shots) {
    shots = document.createElement('div');
    shots.className = 'stage__shots';
    const img = document.createElement('img');
    img.alt = '';
    shots.appendChild(img);
    player.appendChild(shots);
  }
  shots.hidden = false;

  // 全宽提示条：固定在详情面板底部，不随内容滚动
  const inner = document.querySelector('.detail__inner');
  if (inner && !inner.querySelector('.detail__offline')) {
    const bar = document.createElement('div');
    bar.className = 'detail__offline';
    bar.innerHTML = '<span>YouTube 暂不可播放</span>' +
      '<button type="button" aria-label="重试" title="重试">' +
      '<svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true">' +
      '<path d="M20 12a8 8 0 1 1-2.34-5.66M20 4v4h-4" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>' +
      '</svg></button>';
    bar.querySelector('button').addEventListener('click', retryStage);
    inner.appendChild(bar);
  }
  offlineUI = true;
}

function showStageShot(shot) {
  const img = el.stage.querySelector('.stage__shots img');
  if (img && shot) img.src = shot.img;
}

/* 自动重连：5s→10s→20s→30s→30s，最多 5 次后停手，只留手动重试。
   页面在后台时跳过本轮，不空转；不会无限循环。 */
function scheduleReconnect() {
  clearTimeout(reconnectTimer);
  reconnectTimer = null;
  if (reconnectAttempts >= RECONNECT_DELAYS.length) return;
  const delay = RECONNECT_DELAYS[reconnectAttempts++];
  reconnectTimer = setTimeout(() => {
    if (!stageOffline) return;
    if (document.hidden) { scheduleReconnect(); return; }
    retryStage();
  }, delay);
}

function retryStage() {
  if (!state.active) return;
  clearTimeout(reconnectTimer);
  reconnectTimer = null;
  reconnectAttempts = 0;
  ytAvailable = null;
  // 进入“尝试中”：保留提示条与画面，不黑不闪
  stageOffline = false;
  if (stageFrame) stageFrame.hidden = true;
  const t = Math.round(state.shots[state.activeShot]?.t || 0);
  if (ytPlayer) { try { ytPlayer.destroy(); } catch {} ytPlayer = null; }
  stageFrame = null; stageReady = false; pendingSeek = null; currentVideoId = null;
  const player = el.stage.querySelector('.stage__player');
  if (player) {
    player.querySelectorAll(':scope > div').forEach((n) => {
      if (!n.classList.contains('stage__ph') && !n.classList.contains('stage__shots')) n.remove();
    });
  }
  loadYT().then((ok) => {
    if (!state.active) return;
    if (!ok) { goStageOffline(true); return; }
    initYTPlayer(state.active, t);
  });
}

/* ============================================================
   事件
   ============================================================ */

/* 焦点陷阱：详情打开时 Tab/Shift+Tab 在面板内循环，不跑到背后的页面 */
function trapTab(e) {
  const panel = el.detail.querySelector('.detail__panel');
  if (!panel) return;
  const focusables = [...panel.querySelectorAll(
    'a[href], button:not([disabled]), iframe, [tabindex]:not([tabindex="-1"])'
  )].filter((n) => n.offsetParent !== null || n === document.activeElement);
  if (!focusables.length) { e.preventDefault(); el.detailClose.focus(); return; }
  const first = focusables[0];
  const last = focusables[focusables.length - 1];
  if (e.shiftKey && document.activeElement === first) {
    e.preventDefault();
    last.focus();
  } else if (!e.shiftKey && document.activeElement === last) {
    e.preventDefault();
    first.focus();
  }
}

function bind() {
  // 页面滚动时收起筛选菜单，避免 fixed 菜单留在原地错位
  window.addEventListener('scroll', () => closeAllMenus(), { passive: true });
  // 窗口尺寸变化：重算 embed 高度
  window.addEventListener('resize', () => {
    const v = state.active;
    if (v && v.channel && v.channel !== 'youtube' && !el.detail.hidden) updateEmbedHeight();
  });

  // 搜索
  let timer;
  el.search.addEventListener('input', () => {
    clearTimeout(timer);
    el.searchClear.hidden = !el.search.value;
    timer = setTimeout(() => {
      state.query = el.search.value.trim().toLowerCase();
      applyFilter();
      syncUrl();
    }, 300);
  });
  el.searchClear.addEventListener('click', () => {
    el.search.value = '';
    el.searchClear.hidden = true;
    state.query = '';
    applyFilter();
    syncUrl();
  });

  // 标签页 → 平台筛选（channel）
  el.tabs.addEventListener('click', (e) => {
    const tab = e.target.closest('.tab');
    if (!tab) return;
    el.tabs.querySelectorAll('.tab').forEach((t) => {
      const on = t === tab;
      t.classList.toggle('is-active', on);
      t.setAttribute('aria-selected', on ? 'true' : 'false');
    });
    const idx = [...el.tabs.querySelectorAll('.tab')].indexOf(tab);
    state.channel = CHANNEL_ORDER[idx] || 'all';
    syncChips();
    applyFilter();
    syncUrl();
  });

  // 封面懒加载兜底：滚动时把进入视口附近的封面直接加载（180ms 节流）
  let thumbScrollTimer = null;
  window.addEventListener('scroll', () => {
    if (thumbScrollTimer) return;
    thumbScrollTimer = setTimeout(() => { thumbScrollTimer = null; flushVisibleThumbs(); }, 180);
  }, { passive: true });

  // 窄屏 tab 支持：滚轮横向滚动 + 鼠标拖拽（超出宽度时生效）
  el.tabs.addEventListener('wheel', (e) => {
    if (el.tabs.scrollWidth <= el.tabs.clientWidth) return;
    if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) { e.preventDefault(); el.tabs.scrollLeft += e.deltaY; }
  }, { passive: false });

  let tabDrag = null, tabMoved = false;
  el.tabs.addEventListener('pointerdown', (e) => {
    if (el.tabs.scrollWidth <= el.tabs.clientWidth) return;
    tabDrag = { x: e.clientX, left: el.tabs.scrollLeft };
    tabMoved = false;
  });
  window.addEventListener('pointermove', (e) => {
    if (!tabDrag) return;
    const dx = e.clientX - tabDrag.x;
    if (Math.abs(dx) > 4) tabMoved = true;
    el.tabs.scrollLeft = tabDrag.left - dx;
  });
  window.addEventListener('pointerup', () => { tabDrag = null; });
  el.tabs.addEventListener('click', (e) => {
    if (tabMoved) { e.preventDefault(); e.stopPropagation(); tabMoved = false; }
  }, true);

  // 关闭详情
  el.detail.addEventListener('click', (e) => {
    if (e.target.closest('[data-close]')) closeDetail();
  });

  // 复制链接：复制当前作品页地址（/work/<slug>），而不是 YouTube 链接
  el.dCopy.addEventListener('click', async () => {
    const url = location.origin + '/work/' + encodeURIComponent(state.active ? (state.active.slug || state.active.id) : '');
    if (!state.active) return;
    try {
      await navigator.clipboard.writeText(url);
      el.dCopy.classList.add('is-done');
      setTimeout(() => el.dCopy.classList.remove('is-done'), 1200);
    } catch { /* 剪贴板不可用时忽略 */ }
  });

  // 分镜条左右滚动
el.stripPrev.addEventListener('click', () => scrollStrip(-1));
el.stripNext.addEventListener('click', () => scrollStrip(1));

// 竖屏放大/缩小：同一按钮切换；仅移动端有样式（桌面隐藏）
el.stageZoom.addEventListener('click', () => {
const zoomed = el.detail.classList.toggle('detail--zoomed');
el.stageZoom.setAttribute('aria-label', zoomed ? '缩小' : '放大');
});
  el.stripView.addEventListener('scroll', onStripScroll, { passive: true });

  // 键盘
  document.addEventListener('keydown', (e) => {
    if (el.detail.hidden) return;
    if (e.key === 'Escape') { closeDetail(); return; }
    if (e.key === 'Tab') { trapTab(e); return; }
    if (e.key === ' ' || e.code === 'Space') { e.preventDefault(); togglePlay(); return; }
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      const cur = state.activeShot == null ? -1 : state.activeShot;
      selectShot(Math.min(cur + 1, state.shots.length - 1), true);
    }
    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      const cur = state.activeShot == null ? 0 : state.activeShot;
      selectShot(Math.max(cur - 1, 0), true);
    }
  });

  // YouTube 播放器状态回报（enablejsapi）：只有真正播放/暂停（1/2）才恢复；
  // 其余消息（onReady/initialDelivery 等）在已判离线时不恢复，避免露出 152 错误页。
  window.addEventListener('message', (e) => {
    if (e.origin !== 'https://www.youtube.com') return;
    let info;
    try { info = JSON.parse(e.data); } catch { return; }
    if (info && info.event === 'onStateChange') {
      stagePlaying = info.data === 1;
      // 竖屏放大按钮只在播放时出现
      el.detail.classList.toggle('detail--playing', stagePlaying);
      if (info.data === 1 || info.data === 2) markStageOnline();
    }
  });

  // 浏览器前进/后退：路径回到首页就关详情，路径是作品就打开
window.addEventListener('popstate', () => {
const v = routeFromPath();
if (v) openDetail(v);
else if (!el.detail.hidden) closeDetail(false);   // 浏览器自己的前进/后退：只关详情，不跳走
});

  // 窗口尺寸变化 → 重排
  let rt;
  window.addEventListener('resize', () => {
    clearTimeout(rt);
    rt = setTimeout(() => {
      renderGallery();
      updateStripNav();
      updateStripProgress();
      updateStageHeight();
    }, 160);
  });

  document.addEventListener('click', (e) => {
    if (!e.target.closest('.chip')) closeAllMenus();
  });

// 窄屏下拉是 fixed 定位：页面 / 筛选条滚动时菜单不跟着走，直接收起。
// 但面板自身 overflow 滚动也会冒到 window 的捕获监听 → 需排除，否则面板一滑就消失。
window.addEventListener('scroll', (e) => {
if (e.target && e.target.closest && e.target.closest('.dropdown')) return;
closeAllMenus();
}, { passive: true, capture: true });
  window.addEventListener('resize', closeAllMenus);
  if (mobileQuery.addEventListener) mobileQuery.addEventListener('change', closeAllMenus);
}

function scrollStrip(dir) {
  const step = Math.max(160, el.stripView.clientWidth * 0.8);
  el.stripView.scrollBy({ left: dir * step, behavior: 'smooth' });
}

/* ============================================================
   启动
   ============================================================ */

(async function init() {
  try {
    const res = await fetch('/work/data/videos.json', { cache: 'no-store' });
    const all = await res.json();
    // 统一给本地素材路径加基址（线上=云端，本地=相对路径，由服务器兜底）
    for (const v of all) {
      v.thumb = assetUrl(v.thumb);
      // 频道头像：本地用站点根相对（避开 /work/<slug> 下的相对解析），线上走素材站 CDN
      if (v.orgLogo) v.orgLogo = /^https?:/.test(v.orgLogo) ? v.orgLogo
        : ((__isLocal || __wantLocal) ? '/' : 'https://cdn.assets.new.tg/') + String(v.orgLogo).replace(/^\/+/, '');
      if (v.pdf) v.pdf = assetUrl(v.pdf);
      if (Array.isArray(v.storyboard)) v.storyboard.forEach((s) => { s.img = assetUrl(s.img); });
      if (Array.isArray(v.highlights)) v.highlights.forEach((h) => { h.img = assetUrl(h.img); });
      if (Array.isArray(v.extraFrames)) v.extraFrames = v.extraFrames.map(assetUrl);
    }
    // 私有作品不进列表（也不能通过 /work/<slug> 直达）；再按权重排序
    state.videos = orderVideos(all.filter((v) => v.status !== 'private'));
  } catch (err) {
    el.gallery.innerHTML = `<p class="empty">数据加载失败：${escapeHtml(err.message)}</p>`;
    return;
  }

  if (el.heroSub) el.heroSub.textContent = `· Fangyu(Faye) Cai · 作品展示墙`;

  readUrl();       // 先从 URL 恢复筛选状态，再建胶囊
  buildFilters();
  bind();
  applyFilter();

  // 直达链接：/work/<slug> → 自动打开对应作品
  const routed = routeFromPath();
  if (routed) openDetail(routed);

  /* 回到顶部：往上翻（往回朝顶部）时出现；往下翻、到顶部、详情层或 About 打开时消失。
     消失不立即生效——满足消失条件后再停留 2 秒（期间又重新往上翻则取消隐藏）。 */
  (function () {
    const btn = document.getElementById('toTop');
    if (!btn) return;
    let lastY = window.scrollY || 0;
    let hideTimer = null;

    function setOn(v) {
      btn.classList.toggle('is-on', v);
      btn.setAttribute('aria-hidden', v ? 'false' : 'true');
    }

    function update() {
      const y = window.scrollY || 0;
      const towardTop = y < lastY - 2;   // 页面在往顶部走（手指下滑）
      lastY = y;
      const farEnough = y > Math.max(360, window.innerHeight * 0.6);
      const covered = !el.detail.hidden || document.body.classList.contains('about-open');
      const on = towardTop && farEnough && !covered;

      if (on) {
        if (hideTimer) { clearTimeout(hideTimer); hideTimer = null; }
        setOn(true);
      } else if (!farEnough) {
        // 已经回到顶部：立刻收起，不留那 2 秒
        if (hideTimer) { clearTimeout(hideTimer); hideTimer = null; }
        setOn(false);
      } else if (btn.classList.contains('is-on')) {
        // 每次「不满足出现条件」的事件都刷新倒计时：停手 2 秒后才消失，中途再上滑就取消
        if (hideTimer) clearTimeout(hideTimer);
        hideTimer = setTimeout(function () {
          hideTimer = null;
          setOn(false);
        }, 2000);
      }
    }

    // 直接同步更新：不套 requestAnimationFrame，避免页面不可见时 rAF 停摆导致按钮状态卡住
    window.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update);

    btn.addEventListener('click', () => {
      // 点了就立刻收起来（消失条件里的「停 2 秒」只作用于滚动触发，不拖住点击反馈）
      if (hideTimer) { clearTimeout(hideTimer); hideTimer = null; }
      setOn(false);
      try { window.scrollTo({ top: 0, behavior: 'smooth' }); }
      catch (e) { window.scrollTo(0, 0); }
    });
  })();
})();
