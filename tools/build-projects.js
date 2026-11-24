/* 生成 /Project（书签约）与各案例详情页 /project/<slug>/
 * 内容源：src/projects/*.html（Tailwind 类名，构建时已被编译进 assets/project.css）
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

/* 从源 HTML 里抽出 <main> 正文，去掉 Tailwind CDN/config，Chart.js 换本地 */
function fragment(file) {
  const html = fs.readFileSync(path.join(ROOT, 'src', 'projects', file), 'utf8');
  const m = html.match(/<main[^>]*>([\s\S]*?)<\/main>/);
  if (!m) throw new Error('找不到 <main>：' + file);
  let body = m[1];
  body = body.replace(/<script[^>]*src="https:\/\/cdn\.tailwindcss\.com[^"]*"[^>]*><\/script>/g, '');
  body = body.replace(/<script>\s*tailwind\.config[\s\S]*?<\/script>/g, '');
  body = body.replace(/https:\/\/cdn\.jsdelivr\.net\/npm\/chart\.js@[^"]+/g, '/assets/vendor/chart.umd.min.js');
  return body.trim();
}

function tabs(activeSlug) {
  return PROJECTS.map((p) => {
    const on = p.slug === activeSlug ? ' is-on' : '';
    const sel = p.slug === activeSlug ? 'true' : 'false';
    return `    <button class="ptab${on}" id="tab-${p.n}" role="tab" aria-selected="${sel}" aria-controls="panel-${p.n}" data-n="${p.n}" data-slug="${p.slug}" type="button">
      <span class="ptab__num">${p.n}</span><span class="ptab__name">${p.name}</span>
    </button>`;
  }).join('\n');
}

function panels(activeN) {
  return PROJECTS.map((p) => {
    const inner = p.file
      ? fragment(p.file)
      : `<div class="pplaceholder"><p>「${p.name}」的案例正文待补。<br>结构已就位，把内容放进 <code>src/projects/${p.n}-*.html</code> 即可自动出现在这里。</p></div>`;
    const on = p.n === activeN ? ' is-on' : '';
    return `    <article class="ppanel${on}" id="panel-${p.n}" role="tabpanel" data-n="${p.n}" aria-labelledby="tab-${p.n}">
${inner}
    </article>`;
  }).join('\n\n');
}

const SHELL_CSS = `
<link rel="stylesheet" href="/assets/fonts/fonts.css">
<link rel="stylesheet" href="/assets/project.css">
<style>
/* ===== /Project 外壳 ===== */
.ppage{background:#f3f5f4;color:#111827;font-family:"Plus Jakarta Sans","Noto Sans SC",system-ui,sans-serif;-webkit-font-smoothing:antialiased}
.ptop{display:flex;align-items:center;justify-content:space-between;padding:20px 40px;border-bottom:1px solid rgba(17,24,39,.07)}
.ptop__logo{font-size:19px;font-weight:700;text-decoration:none;color:#111827}.ptop__logo em{font-style:italic;font-weight:400;color:#25965D}
.ptop__links{display:flex;gap:22px;font-size:13px;letter-spacing:.06em}.ptop__links a{color:rgba(17,24,39,.7);text-decoration:none}
.ptop__links a:hover{color:#1b6e44}
.phero{padding:88px 40px 26px}
.phero__title{font-size:clamp(46px,7vw,86px);line-height:1;font-weight:600;letter-spacing:-.03em;color:#14301f;margin:0 0 26px}
.phero__links{display:flex;gap:22px;font-size:14px}.phero__links a{color:#14301f;text-decoration:none;opacity:.75}.phero__links a:hover{opacity:1}
.ptabs{display:flex;align-items:baseline;gap:6px;padding:14px 40px 0;border-top:1px solid rgba(20,48,31,.08);flex-wrap:wrap}
.ptab{display:inline-flex;align-items:baseline;gap:.45em;background:none;border:0;cursor:pointer;padding:14px 18px 18px;font:inherit;color:#14301f;position:relative}
.ptab__num{font-size:clamp(28px,4.4vw,44px);font-weight:600;line-height:1;letter-spacing:-.02em}
.ptab__name{max-width:0;opacity:0;overflow:hidden;white-space:nowrap;font-size:15px;color:#1b6e44;transition:max-width .38s ease,opacity .28s ease}
.ptab:hover .ptab__name,.ptab.is-on .ptab__name{max-width:9em;opacity:1}
.ptab.is-on::after{content:"";position:absolute;left:14px;right:14px;bottom:8px;height:2px;background:#25965D;border-radius:2px}
.ppanels{padding:34px 40px 90px;max-width:1100px;margin:0 auto}
.ppanel{display:none}.ppanel.is-on{display:block}
.ppanel > main{margin:0 auto}
.pplaceholder{padding:70px 24px;text-align:center;color:#4B5563;background:#fff;border:1px dashed #cbd5e1;border-radius:20px;font-size:15px;line-height:1.9}
@media (max-width:720px){.ptop{padding:16px 18px}.ptop__links{gap:14px;font-size:12px}.phero{padding:56px 20px 18px}.ptabs{padding:10px 12px 0;gap:2px}.ptab{padding:10px 12px 14px}.ppanels{padding:24px 14px 70px}}
</style>`;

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
  const about = fs.existsSync(path.join(ROOT, 'components', '_about-snippet.html'))
    ? fs.readFileSync(path.join(ROOT, 'components', '_about-snippet.html'), 'utf8')
    : '';
  return `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${active.name} · Project · 蔡芳瑜</title>
<meta name="description" content="赛业生物项目案例：${PROJECTS.map((p) => p.name).join(' / ')}">
${SHELL_CSS}
</head>
<body class="ppage">

<header class="ptop">
  <a class="ptop__logo" href="/">Faye <em>Cai</em></a>
  <nav class="ptop__links" aria-label="导航">
    <a href="/">/home</a><a href="/project/">/project</a><a href="/work/">/work</a><a href="#about" data-open-about role="button">/about</a>
  </nav>
</header>

<main>
  <section class="phero">
    <h1 class="phero__title">/Project</h1>
    <nav class="phero__links" aria-label="快捷导航">
      <a href="/">/home</a>
      <a href="/work/">/work</a>
      <a href="#about" data-open-about role="button">/about</a>
    </nav>
  </section>

  <nav class="ptabs" role="tablist" aria-label="项目书签">
${tabs(active.slug)}
  </nav>

  <section class="ppanels">
${panels(active.n)}
  </section>
</main>

${about}
<script>${JS}</script>
</body>
</html>
`;
}

fs.mkdirSync(OUT, { recursive: true });
// 落地页 /project/：书签默认展开第一个
fs.writeFileSync(path.join(OUT, 'index.html'), page(PROJECTS[0].slug), 'utf8');
for (const p of PROJECTS) {
  const dir = path.join(OUT, p.slug);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'index.html'), page(p.slug), 'utf8');
}
console.log(`✔ project/：落地页 + ${PROJECTS.length} 个案例页（/project/<slug>/）`);
