/* 生成 /Project（书签约）与各案例详情页 /project/<slug>/
 * 外壳视觉对齐作品墙 /work：同款 hero（衬线斜体绿标题）、快捷链接、chip 书签栏；
 * 正文装进大圆角白卡。内容源：src/projects/*.html（Tailwind 类名 → assets/project.css）
 * About 浮层：components/_about-snippet.html（build.js 产出，单一来源）
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const OUT = path.join(ROOT, 'project');

const PROJECTS = [
  { n: '01', slug: '01-content-growth', name: '内容增长', file: null },
  { n: '02', slug: '02-omnichannel-growth', name: '整合营销', file: '02-ad-model-growth.html' },
  { n: '03', slug: '03-sales-enablement', name: '销售赋能', file: null },
  { n: '04', slug: '04-video-production', name: '视频创作', file: null },
  { n: '05', slug: '05-lilie-education', name: '教育长视频', file: null },
  { n: '06', slug: '06-traditional-media', name: '传统媒体', file: null },
];

/* 从源 HTML 里抽出整个 <main>（连壳一起：它自带 bg-white rounded-3xl shadow-xl）；
   去掉 Tailwind CDN/config；Chart.js 用本地文件。
   注意：</main> 之后还有图表初始化脚本（源文件把它们放在 main 外），必须一起带上。 */
function fragment(file) {
  const html = fs.readFileSync(path.join(ROOT, 'src', 'projects', file), 'utf8');
  const m = html.match(/(<main[^>]*>[\s\S]*?<\/main>)/);
  if (!m) throw new Error('找不到 <main>：' + file);
  let body = m[1];
  body = body.replace(/<script[^>]*src="https:\/\/cdn\.tailwindcss\.com[^"]*"[^>]*><\/script>/g, '');
  body = body.replace(/<script>\s*tailwind\.config[\s\S]*?<\/script>/g, '');
  body = body.replace(/https:\/\/cdn\.jsdelivr\.net\/npm\/chart\.js@[^"]+/g, '/assets/vendor/chart.umd.min.js');

  // 收集 </main> 之后的内联脚本（图表初始化）
  const tail = html.slice((html.indexOf('</main>') + '</main>'.length));
  const tailScripts = [...tail.matchAll(/<script>[\s\S]*?<\/script>/g)].map((x) => x[0]).filter((s) => s.includes('Chart') || s.includes('chart'));
  if (tailScripts.length) body += '\n' + tailScripts.join('\n');

  return body.trim();
}

/* 从案例源文件里抽「小节」：标题需带 class="js-sec" 与 id */
function sectionsOf(html) {
  const out = [];
  const re = /<h[1-6]\b[^>]*\bjs-sec\b[^>]*>[\s\S]*?<\/h[1-6]>/g;
  let m;
  while ((m = re.exec(html))) {
    const tag = m[0];
    const id = (tag.match(/\bid="([^"]+)"/) || [])[1];
    const inner = tag.replace(/^<h[1-6][^>]*>/, '').replace(/<\/h[1-6]>$/, '');
    const text = inner.replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&')
      .replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
    if (!id || !text) continue;
    const parts = text.split('/');
    const name = (parts.length > 1 ? parts[parts.length - 1] : text).trim();
    const num = (text.match(/^\s*(\d{1,2})\s*[.、]/) || [])[1]
      || String(out.length + 1).padStart(2, '0');
    out.push({ id, num, name });
  }
  return out;
}

/* 该案例的目录（至少两节才显示） */
function tocOf(p) {
  if (!p.file) return [];
  const f = path.join(ROOT, 'src', 'projects', p.file);
  if (!fs.existsSync(f)) return [];
  const secs = sectionsOf(fs.readFileSync(f, 'utf8'));
  return secs.length >= 2 ? secs : [];
}

const TOC_CSS = `
/* ── 文章目录工具条 + 底部抽屉 ── */
.ptoc { position: sticky; top: 0; z-index: 20; height: 46px; margin: 0 -18px;
  display: flex; align-items: center; padding: 0 18px;
  background: rgba(243,245,244,.78); -webkit-backdrop-filter: blur(14px); backdrop-filter: blur(14px);
  border-bottom: 1px solid var(--line);
  opacity: 0; transform: translateY(-8px); pointer-events: none;
  transition: opacity .22s ease, transform .22s ease; }
.ptoc.is-on { opacity: 1; transform: none; pointer-events: auto; }
.ptoc__btn { display: flex; align-items: center; gap: 10px; width: 100%; min-width: 0;
  font-size: 13.5px; color: var(--ink); }
.ptoc__num { font-family: var(--font-serif); font-style: italic; color: var(--brand-deep); flex: none; }
.ptoc__name { overflow: hidden; white-space: nowrap; text-overflow: ellipsis; color: var(--ink-2); }
.ptoc__ico { margin-left: auto; flex: none; width: 22px; height: 22px; color: var(--brand-deep); }
.ptoc-mask { position: fixed; inset: 0; z-index: 290; background: rgba(15,16,21,.42);
  opacity: 0; pointer-events: none; transition: opacity .24s ease; }
.ptoc-mask.is-open { opacity: 1; pointer-events: auto; }
.ptoc-sheet { position: fixed; left: 0; right: 0; bottom: 0; z-index: 300;
  max-height: 58vh; display: flex; flex-direction: column;
  background: #fff; border-radius: 18px 18px 0 0; box-shadow: var(--shadow-pop);
  transform: translateY(102%); transition: transform .28s cubic-bezier(.2,.7,.3,1); }
.ptoc-sheet.is-open { transform: none; }
.ptoc-sheet__bar { width: 40px; height: 4px; border-radius: 4px; background: #e5e7eb;
  margin: 10px auto 4px; flex: none; }
.ptoc-sheet__title { margin: 4px 0 8px; padding: 0 22px; font-size: 12.5px;
  letter-spacing: .14em; color: var(--ink-3); }
.ptoc-list { list-style: none; margin: 0; padding: 0 12px 18px; overflow-y: auto; }
.ptoc-item { display: flex; align-items: baseline; gap: 12px; padding: 13px 12px;
  border-radius: 10px; text-decoration: none; color: var(--ink); }
.ptoc-item:hover { background: var(--surface-2); }
.ptoc-item.is-cur { background: var(--brand-lime); color: var(--brand-deep); }
.ptoc-item__num { font-family: var(--font-serif); font-style: italic; font-size: 17px; flex: none; }
.ptoc-item__name { font-size: 15px; }
.js-sec { scroll-margin-top: 58px; }
`;

const TOC_JS = `
(function () {
  'use strict';
  var bar = document.getElementById('ptoc');
  if (!bar) return;
  var secs = Array.prototype.slice.call(document.querySelectorAll('.ppanel.is-on .js-sec'));
  if (!secs.length) return;
  var numEl = bar.querySelector('.ptoc__num');
  var nameEl = bar.querySelector('.ptoc__name');
  var mask = document.getElementById('ptocMask');
  var sheet = document.getElementById('ptocSheet');
  var btn = bar.querySelector('.ptoc__btn');
  var names = JSON.parse(bar.getAttribute('data-secs') || '[]');

  /* 滚过 hero 才出现 */
  var hero = document.querySelector('.phero');
  function tick() {
    var past = hero ? hero.getBoundingClientRect().bottom <= 0 : window.scrollY > 320;
    bar.classList.toggle('is-on', past);
  }
  tick();
  window.addEventListener('scroll', tick, { passive: true });

  function setCur(i) {
    numEl.textContent = '\\u00A7' + (i + 1);
    nameEl.textContent = names[i] || '';
    Array.prototype.forEach.call(sheet.querySelectorAll('.ptoc-item'), function (a) {
      a.classList.toggle('is-cur', a.getAttribute('href') === '#' + secs[i].id);
    });
  }

  var io = new IntersectionObserver(function (entries) {
    entries.forEach(function (en) {
      if (!en.isIntersecting) return;
      var i = secs.indexOf(en.target);
      if (i >= 0) setCur(i);
    });
  }, { rootMargin: '-45% 0px -50% 0px', threshold: 0 });
  secs.forEach(function (s) { io.observe(s); });
  setCur(0);

  function open() {
    mask.hidden = false; sheet.hidden = false;
    mask.classList.add('is-open'); sheet.classList.add('is-open');
    document.body.style.overflow = 'hidden';
    btn.setAttribute('aria-expanded', 'true');
  }
  function close() {
    mask.classList.remove('is-open'); sheet.classList.remove('is-open');
    document.body.style.overflow = '';
    btn.setAttribute('aria-expanded', 'false');
    setTimeout(function () { mask.hidden = true; sheet.hidden = true; }, 280);
  }
  btn.addEventListener('click', open);
  mask.addEventListener('click', close);
  sheet.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('a[href^="#sec"]');
    if (!a) return;
    e.preventDefault();
    var el = document.getElementById(a.getAttribute('href').slice(1));
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    close();
  });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') close(); });
})();
`;

function tocBar(secs) {
  const items = secs.map((s) => `        <a class="ptoc-item" href="#${s.id}"><span class="ptoc-item__num">${s.num}</span><span class="ptoc-item__name">${s.name}</span></a>`).join('\n');
  return `  <div class="ptoc" id="ptoc" data-secs="${JSON.stringify(secs.map((s) => s.name)).replace(/"/g, '&quot;')}">
    <button class="ptoc__btn" type="button" aria-label="文章目录" aria-expanded="false" aria-controls="ptocSheet">
      <span class="ptoc__num">§1</span><span class="ptoc__name">${secs[0].name}</span>
      <svg class="ptoc__ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16"/></svg>
    </button>
  </div>
  <div class="ptoc-mask" id="ptocMask" hidden></div>
  <div class="ptoc-sheet" id="ptocSheet" role="dialog" aria-modal="true" aria-label="本文目录" hidden>
    <div class="ptoc-sheet__bar"></div>
    <p class="ptoc-sheet__title">本文目录</p>
    <ol class="ptoc-list">
${items}
    </ol>
  </div>`;
}

function tabs(activeSlug) {
  return PROJECTS.map((p) => {
    const on = p.slug === activeSlug ? ' is-on' : '';
    const sel = p.slug === activeSlug ? 'true' : 'false';
    return `      <button class="ptab${on}" id="tab-${p.n}" role="tab" aria-selected="${sel}" aria-controls="panel-${p.n}" data-n="${p.n}" data-slug="${p.slug}" type="button">
        <span class="ptab__num">${p.n}</span><span class="ptab__name">　${p.name}</span>
      </button>`;
  }).join('\n');
}

function panels(activeN) {
  return PROJECTS.map((p) => {
    const inner = p.file
      ? fragment(p.file)
      : `<div class="pplaceholder"><p>「${p.name}」的案例正文待补。<br>把内容放进 <code>src/projects/${p.n}-*.html</code> 即可自动出现在这里。</p></div>`;
    const on = p.n === activeN ? ' is-on' : '';
    return `    <section class="ppanel${on}" id="panel-${p.n}" role="tabpanel" data-n="${p.n}" aria-labelledby="tab-${p.n}">
${inner}
    </section>`;
  }).join('\n\n');
}

const JS = `
(function () {
  'use strict';
  var tabs = Array.prototype.slice.call(document.querySelectorAll('.ptab'));
  var panels = {};
  tabs.forEach(function (t) { panels[t.dataset.n] = document.querySelector('.ppanel[data-n="' + t.dataset.n + '"]'); });

  function select(n, silent) {
    tabs.forEach(function (t) {
      var on = t.dataset.n === n;
      t.classList.toggle('is-on', on);
      t.setAttribute('aria-selected', on ? 'true' : 'false');
    });
    Object.keys(panels).forEach(function (k) { panels[k].classList.toggle('is-on', k === n); });
    if (silent) return;
    var slug = (document.querySelector('.ptab[data-n="' + n + '"]') || {}).dataset.slug;
    if (slug) { try { history.replaceState({}, '', '/project/' + slug + '/'); } catch (e) {} }
  }

  tabs.forEach(function (t) { t.addEventListener('click', function () { select(t.dataset.n); }); });

  // 直达链接：/project/<slug>/ 打开时选中对应书签
  var m = location.pathname.match(/\\/project\\/([a-z0-9-]+)\\//i);
  var n = null;
  if (m) { var t = tabs.filter(function (x) { return x.dataset.slug === m[1]; })[0]; if (t) n = t.dataset.n; }
  if (!n) { var q = new URLSearchParams(location.search).get('n'); if (q) n = q; }
  select(n || tabs[0].dataset.n, true);
})();`;

function page(activeSlug) {
  const active = PROJECTS.find((p) => p.slug === activeSlug) || PROJECTS[0];
  const aboutPath = path.join(ROOT, 'components', '_about-snippet.html');
  const about = fs.existsSync(aboutPath) ? fs.readFileSync(aboutPath, 'utf8') : '';
  const secs = tocOf(active);
  const toc = secs.length ? tocBar(secs) : '';

  return `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${active.name} · Project · 蔡芳瑜</title>
<meta name="description" content="项目案例：${PROJECTS.map((p) => p.name).join(' / ')}">
<link rel="stylesheet" href="/assets/fonts/fonts.css">
<link rel="stylesheet" href="/assets/site-base.css">
<link rel="stylesheet" href="/assets/project.css">
<link rel="stylesheet" href="/assets/project-page.css">
<style>${TOC_CSS}</style>
<script src="/assets/vendor/chart.umd.min.js"></script>
</head>
<body class="ppage">

<main class="pwrap">
  <header class="phero">
    <h1 class="phero__title">/Project</h1>
    <nav class="phero__links" aria-label="快捷导航">
      <a href="/">/home</a>
      <a href="/work/">/work</a>
      <a href="#about" data-open-about role="button">/about</a>
    </nav>
    <nav class="ptabs" role="tablist" aria-label="项目书签">
${tabs(active.slug)}
    </nav>
  </header>

${toc}
${panels(active.n)}
</main>

${about}
<script>${TOC_JS}</script>
<script>${JS}</script>
</body>
</html>
`;
}

fs.mkdirSync(OUT, { recursive: true });
fs.writeFileSync(path.join(OUT, 'index.html'), page(PROJECTS[0].slug), 'utf8');
for (const p of PROJECTS) {
  const dir = path.join(OUT, p.slug);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'index.html'), page(p.slug), 'utf8');
}
console.log(`✔ project/：落地页 + ${PROJECTS.length} 个案例页（/project/<slug>/）`);
