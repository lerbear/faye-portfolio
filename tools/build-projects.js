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

${panels(active.n)}
</main>

${about}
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
