/* 生成 /Project（书签约）与各案例页 /project/<slug>/
 *
 * 架构：每个页面只内联「自己那一个」案例正文（其余按需 fetch /project/<slug>/content.html）。
 * 这样有几个好处：
 *   - 案例 HTML 里若有未闭合标签，不会污染其它案例（页面不会被搞塌）；
 *   - 页面体积可控（01/06 的内嵌图片各 1~2MB，不该让每页都背一份）；
 *   - 切换案例仍然是即时的（同源 fetch，本地/线上都快）。
 *
 * 内容源：src/projects/*.html（Tailwind 类名 → assets/project.css；小节用 class="js-sec" + id）
 * About 浮层：components/_about-snippet.html（build.js 产出，单一来源）
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const OUT = path.join(ROOT, 'project');

const PROJECTS = [
  { n: '01', slug: '01-content-growth', name: '内容增长', file: '01-content-growth.html' },
  { n: '02', slug: '02-omnichannel-growth', name: '整合营销', file: '02-omnichannel-growth.html' },
  { n: '03', slug: '03-sales-enablement', name: '销售赋能', file: '03-sales-enablement.html' },
  { n: '04', slug: '04-video-production', name: '视频创作', file: null },
  { n: '05', slug: '05-lilie-education', name: '教育长视频', file: '05-lilie-education.html' },
  { n: '06', slug: '06-traditional-media', name: '传统媒体', file: '06-traditional-media.html' },
];

/* 从源 HTML 里抽出整个 <main>（连壳一起：它自带 bg-white rounded-3xl shadow-xl） */
function fragment(file) {
  const html = fs.readFileSync(path.join(ROOT, 'src', 'projects', file), 'utf8');
  const m = html.match(/(<main[^>]*>[\s\S]*?<\/main>)/);
  if (!m) throw new Error('找不到 <main>：' + file);
  let body = m[1];
  body = body.replace(/<script[^>]*src="https:\/\/cdn\.tailwindcss\.com[^"]*"[^>]*><\/script>/g, '');
  body = body.replace(/<script>\s*tailwind\.config[\s\S]*?<\/script>/g, '');
  body = body.replace(/https:\/\/cdn\.jsdelivr\.net\/npm\/chart\.js@[^"]+/g, '/assets/vendor/chart.umd.min.js');
  // </main> 之后的内联脚本（图表初始化等）必须带上
  const tail = html.slice(html.indexOf('</main>') + '</main>'.length);
  const tailScripts = [...tail.matchAll(/<script>[\s\S]*?<\/script>/g)]
    .map((x) => x[0]).filter((s) => s.includes('Chart') || s.includes('chart'));
  if (tailScripts.length) body += '\n' + tailScripts.join('\n');
  return body.trim();
}

function placeholder(p) {
  return `<div class="pplaceholder"><p>「${p.name}」的案例正文待补。<br>`
    + `把内容放进 <code>src/projects/${p.n}-*.html</code> 即可自动出现在这里。</p></div>`;
}

/* 小节提取：标题需带 class="js-sec" 与 id */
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

const PAGE_JS = `
(function () {
  'use strict';

  var LIST = __PROJECT_LIST__;
  var BY_SLUG = {};
  LIST.forEach(function (p) { BY_SLUG[p.slug] = p; });

  var tabs = Array.prototype.slice.call(document.querySelectorAll('.ptab'));
  var panel = document.querySelector('.ppanel');
  var cache = {};

  /* ---------- 案例切换（按需加载内容） ---------- */
  function setPanelAttrs(p) {
    panel.id = 'panel-' + p.n;
    panel.dataset.n = p.n;
    panel.dataset.slug = p.slug;
    panel.setAttribute('aria-labelledby', 'tab-' + p.n);
  }

  function loadProject(slug, cb) {
    var done = function (html) {
      panel.innerHTML = html;
      setPanelAttrs(BY_SLUG[slug]);
      PTOC.refresh();
      if (cb) cb();
    };
    if (cache[slug]) { done(cache[slug]); return; }
    fetch('/project/' + slug + '/content.html', { cache: 'no-store' })
      .then(function (r) { return r.text(); })
      .then(function (t) { cache[slug] = t; done(t); })
      .catch(function () { done('<div class="pplaceholder"><p>内容加载失败，请刷新重试。</p></div>'); });
  }

  function select(n, opts) {
    opts = opts || {};
    tabs.forEach(function (t) {
      var on = t.dataset.n === n;
      t.classList.toggle('is-on', on);
      t.setAttribute('aria-selected', on ? 'true' : 'false');
    });
    var p = LIST.filter(function (x) { return x.n === n; })[0];
    if (!p) return;
    if (opts.silent && panel.dataset.slug === p.slug) return;   // 已是当前案例，仅切 UI
    if (panel.dataset.slug !== p.slug) {
      panel.dataset.slug = p.slug;       // 先标记，避免重复触发
      loadProject(p.slug);
    } else {
      setPanelAttrs(p);
      PTOC.refresh();
    }
    if (!opts.silent) {
      try { history.replaceState({}, '', '/project/' + p.slug + '/'); } catch (e) {}
    }
  }

  tabs.forEach(function (t) { t.addEventListener('click', function () { select(t.dataset.n); }); });

  var m = location.pathname.match(/\\/project\\/([a-z0-9-]+)\\//i);
  var initial = m ? BY_SLUG[m[1]] : null;
  select((initial || LIST[0]).n, { silent: true });

  /* ---------- 文章目录 ---------- */
  var PTOC = { io: null };

  function secName(text) {
    var parts = text.split('/');
    return (parts.length > 1 ? parts[parts.length - 1] : text).trim();
  }

  PTOC.refresh = function () {
    var secs = Array.prototype.slice.call(panel.querySelectorAll('.js-sec'));
    var bar = document.getElementById('ptoc');
    var sheet = document.getElementById('ptocSheet');
    var list = sheet.querySelector('.ptoc-list');
    var btn = bar.querySelector('.ptoc__btn');
    var numEl = bar.querySelector('.ptoc__num');
    var nameEl = bar.querySelector('.ptoc__name');

    // 少于两节：整条不显示
    bar.hidden = secs.length < 2;

    list.innerHTML = secs.map(function (s, i) {
      var txt = s.textContent.replace(/\\s+/g, ' ').trim();
      var num = (txt.match(/^(\\d{1,2})\\s*[.、]/) || [])[1] || String(i + 1).padStart(2, '0');
      return '<li><a class="ptoc-item" href="#' + s.id + '">'
        + '<span class="ptoc-item__num">' + num + '</span>'
        + '<span class="ptoc-item__name">' + secName(txt) + '</span></a></li>';
    }).join('');

    function setCur(i) {
      numEl.textContent = '\\u00A7' + (i + 1);
      nameEl.textContent = secName(secs[i].textContent.replace(/\\s+/g, ' ').trim());
      Array.prototype.forEach.call(list.querySelectorAll('.ptoc-item'), function (a) {
        a.classList.toggle('is-cur', a.getAttribute('href') === '#' + secs[i].id);
      });
    }
    PTOC.setCur = setCur;

    if (PTOC.io) PTOC.io.disconnect();
    if (secs.length) {
      PTOC.io = new IntersectionObserver(function (entries) {
        entries.forEach(function (en) {
          if (!en.isIntersecting) return;
          var i = secs.indexOf(en.target);
          if (i >= 0) setCur(i);
        });
      }, { rootMargin: '-45% 0px -50% 0px', threshold: 0 });
      secs.forEach(function (s) { PTOC.io.observe(s); });
      setCur(0);
    }

    // 滚过 hero 才出现工具条
    var hero = document.querySelector('.phero');
    var tick = PTOC.tick || function () {
      var past = hero ? hero.getBoundingClientRect().bottom <= 0 : window.scrollY > 320;
      bar.classList.toggle('is-on', past && !bar.hidden);
    };
    PTOC.tick = tick;
    tick();
    window.removeEventListener('scroll', tick);
    window.addEventListener('scroll', tick, { passive: true });

    // 抽屉开合
    var mask = document.getElementById('ptocMask');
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
    btn.onclick = open;
    mask.onclick = close;
    sheet.onclick = function (e) {
      var a = e.target.closest && e.target.closest('a[href^="#sec"], a[href^="#"]');
      if (!a) return;
      var el = document.getElementById(a.getAttribute('href').slice(1));
      if (!el) return;
      e.preventDefault();
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      close();
    };
    document.onkeydown = function (e) { if (e.key === 'Escape') close(); };
  };

  window.PTOC = PTOC;
  PTOC.refresh();
})();
`;

function tocBar() {
  return `  <div class="ptoc" id="ptoc" hidden>
    <button class="ptoc__btn" type="button" aria-label="文章目录" aria-expanded="false" aria-controls="ptocSheet">
      <span class="ptoc__num">&sect;1</span><span class="ptoc__name"></span>
      <svg class="ptoc__ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16"/></svg>
    </button>
  </div>
  <div class="ptoc-mask" id="ptocMask" hidden></div>
  <div class="ptoc-sheet" id="ptocSheet" role="dialog" aria-modal="true" aria-label="本文目录" hidden>
    <div class="ptoc-sheet__bar"></div>
    <p class="ptoc-sheet__title">本文目录</p>
    <ol class="ptoc-list"></ol>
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

function page(activeSlug) {
  const active = PROJECTS.find((p) => p.slug === activeSlug) || PROJECTS[0];
  const aboutPath = path.join(ROOT, 'components', '_about-snippet.html');
  const about = fs.existsSync(aboutPath) ? fs.readFileSync(aboutPath, 'utf8') : '';

  const inner = active.file ? fragment(active.file) : placeholder(active);
  const js = PAGE_JS.replace('__PROJECT_LIST__', JSON.stringify(PROJECTS));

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

${tocBar()}
  <section class="ppanel is-on" id="panel-${active.n}" role="tabpanel" data-n="${active.n}" data-slug="${active.slug}" aria-labelledby="tab-${active.n}">
${inner}
  </section>
</main>

${about}
<script>${js}</script>
</body>
</html>
`;
}

fs.mkdirSync(OUT, { recursive: true });

// 落地页（默认第一个案例）与各案例独立页
for (const p of [null, ...PROJECTS]) {
  const slug = p ? p.slug : PROJECTS[0].slug;
  const dir = p ? path.join(OUT, p.slug) : OUT;
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'index.html'), page(slug), 'utf8');
}
console.log(`✔ project/：落地页 + ${PROJECTS.length} 个案例页（/project/<slug>/）`);

// 供懒加载的正文片段
for (const p of PROJECTS) {
  const dir = path.join(OUT, p.slug);
  fs.mkdirSync(dir, { recursive: true });
  const html = p.file ? fragment(p.file) : placeholder(p);
  fs.writeFileSync(path.join(dir, 'content.html'), html, 'utf8');
}
console.log(`✔ project/<slug>/content.html × ${PROJECTS.length}（切换时按需拉取）`);
