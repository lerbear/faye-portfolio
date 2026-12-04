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
const { parse, serialize } = require('parse5');

const ROOT = path.join(__dirname, '..');
const OUT = path.join(ROOT, 'project');

const PROJECTS = [
  { n: '01', slug: '01-content-growth', name: '内容增长', file: '01-content-growth.html',
    desc: '内容增长案例（蔡芳瑜）：从公域广泛触达到高意向潜客转化，涵盖 YouTube 频道增长、爆款短视频切片与长尾 SEO 内容矩阵。' },
  { n: '02', slug: '02-omnichannel-growth', name: '整合营销', file: '02-omnichannel-growth.html',
    desc: '整合营销案例（蔡芳瑜）：以 Webinar 为核心引擎的全渠道增长闭环，打通活动策划、多触点分发与线索孵化。' },
  { n: '03', slug: '03-sales-enablement', name: '销售赋能', file: '03-sales-enablement.html',
    desc: '销售赋能案例（蔡芳瑜）：点击之后的信任构建与客户引导（Onboarding），打造高转化销售物料与产品实操指南。' },
  { n: '04', slug: '04-video-production', name: '视频创作', file: null, href: '/work/' },
  { n: '05', slug: '05-lilie-education', name: '教育长视频', file: '05-lilie-education.html',
    desc: '教育长视频与 AI 工作流案例（蔡芳瑜）：Lilie 雅思教育长视频剪辑、双语字幕精校、Agent 自动化口播流水线与 WordPress 官网发布。' },
  { n: '06', slug: '06-traditional-media', name: '传统媒体', file: '06-traditional-media.html',
    desc: '传统媒体与公众号主笔案例（蔡芳瑜）：深度图文报道、公众号爆款内容策划与高阅读完成率视觉排版。' },
];

/* 从源 HTML 里抽出文章本体：parse5 解析后取第一个 <main>（自带 bg-white rounded-3xl shadow-xl），
 * 再补上 main 之外的内联图表脚本。相比正则截取，能避开案例里未闭合/嵌套标签造成的错位与“乱码”。 */
function fragment(file) {
  const html = fs.readFileSync(path.join(ROOT, 'src', 'projects', file), 'utf8');
  const ast = parse(html);

  let article = null;
  (function walk(node) {
    if (article || !node.childNodes) return;
    for (const c of node.childNodes) {
      if (c.tagName === 'main') { article = c; break; }
      walk(c);
      if (article) break;
    }
  })(ast);
  if (!article) throw new Error('找不到 <main>：' + file);

  // main 之外的东西：这份案例自带的 <style>（演示区样式往往写在 head 里）+ 内联脚本
  const extraStyles = [];
  const tailScripts = [];
  const wrap = (n) => serialize({ nodeName: '#document-fragment', attrs: [], childNodes: [n] });
  (function collect(node) {
    if (!node || !node.childNodes) return;
    for (const c of node.childNodes) {
      if (c === article) continue;
      if (c.tagName === 'link') {
        /* 案例专属字体样式表透传（如 Project 05 的 Kaushan/Playfair/Source Serif/DM Sans），其余字体一律剥离 */
        const attrs = Object.fromEntries((c.attrs || []).map(a => [a.name, a.value]));
        if (attrs.rel === 'stylesheet' && attrs.href && /fonts\.googleapis\.com/.test(attrs.href)
            && /(Kaushan|Playfair|Source\+Serif|DM\+Sans)/.test(attrs.href)) {
          extraStyles.push(wrap(c));
        }
      } else if (c.tagName === 'style') {
        const s = wrap(c);
        if (s.trim()) extraStyles.push(s);
      } else if (c.tagName === 'script') {
        if ((c.attrs || []).some(a => a.name === 'src')) continue; // 只跳过带 src 的外链脚本，保留正文含 src= 的内联脚本
        const s = wrap(c);
        if (/tailwind\.config/i.test(s)) continue;    // CDN 时代的配置不需要了
        if (!s.trim()) continue;
        tailScripts.push(s);
      } else collect(c);
    }
  })(ast);

  let body = serialize({ nodeName: '#document-fragment', attrs: [], childNodes: [article] });
  body = body.replace(/<script[^>]*src="https:\/\/cdn\.tailwindcss\.com[^"]*"[^>]*><\/script>/g, '');
  body = body.replace(/https:\/\/cdn\.jsdelivr\.net\/npm\/chart\.js@[^"]+/g, '/assets/vendor/chart.umd.min.js');
  const extras = extraStyles.concat(tailScripts);
  if (extras.length) body += '\n' + extras.join('\n');
  // 案例正文图：站内 /assets/projects/... → 素材站 CDN（主站 pages.dev 自带域名有限速，媒体统一走 cdn.assets.new.tg；
  // 本地调试时由页面里的 localizeImages() 自动回退到本地文件）
  body = body.replace(/src="\/assets\/projects\//g, 'src="https://cdn.assets.new.tg/assets/projects/');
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

/* 作品墙封面图（用于链接悬停气泡）：slug -> CDN 绝对地址 */
const VID = require(path.join(ROOT, 'work', 'data', 'videos.json'));
const COVER = {};
for (const v of VID) {
  if (v.slug && v.thumb) COVER[v.slug] = 'https://cdn.assets.new.tg/' + String(v.thumb).replace(/^\//, '');
}

/* 给指向作品墙的纯文字链接挂上封面气泡（图片不处理，且可用 data-no-preview 关闭） */
function decorateLinks(html) {
  return html.replace(/<a\b[^>]*href="\/work\/([a-z0-9-]+)"[^>]*>([\s\S]*?)<\/a>/gi, (whole, slug, inner) => {
    if (/data-no-preview/.test(whole) || !COVER[slug]) return whole;
    if (/<img\b/i.test(inner)) return whole;   // 里面已是图片，不再套预览
    const img = '<span class="wpb"><img src="' + COVER[slug] + '" alt="" loading="lazy"></span>';
    return whole.replace(/<\/a>$/i, img + '</a>');
  });
}

function tocOf(p) {
  if (!p.file) return [];
  const f = path.join(ROOT, 'src', 'projects', p.file);
  if (!fs.existsSync(f)) return [];
  const secs = sectionsOf(fs.readFileSync(f, 'utf8'));
  return secs.length >= 2 ? secs : [];
}

/* 封面气泡的样式：仅在「真的有鼠标」的设备上启用（避免手机上的 sticky hover） */
const BUBBLE_CSS = `
/* ── 链接指向作品墙时：hover 显示该作品的封面预览 ── */
.wpb { display: none; }
@media (hover: hover) and (pointer: fine) {
  .ppanel a { position: relative; }
  .wpb {
    display: block;               /* 必须显式打开：默认是 display:none */
    position: absolute;
    left: 50%;
    bottom: calc(100% + 12px);
    transform: translateX(-50%) translateY(6px);
    width: 220px;
    width: clamp(220px, 22vw, 340px);
    max-width: 80vw;
    aspect-ratio: 16 / 9;
    height: auto;
    border-radius: 12px;
    overflow: hidden;
    background: #fff;
    box-shadow: 0 12px 32px rgba(0, 0, 0, .16);
    opacity: 0;
    pointer-events: none;
    transition: opacity .2s ease, transform .2s ease;
    z-index: 60;
  }
  .wpb img { width: 100%; height: 100%; object-fit: cover; display: block; }
  .ppanel a:hover > .wpb,
  .ppanel a:focus-visible > .wpb { opacity: 1; transform: translateX(-50%) translateY(0); }
}
`;

const BUBBLE_JS = `
/* 气泡贴边修正：链接靠近页面左右边缘时，把气泡推回安全区（position:fixed） */
(function () {
  function clampAll() {
    Array.prototype.forEach.call(document.querySelectorAll('.ppanel a[href^="/work/"]'), function (a) {
      if (a.dataset.wpbBound) return;
      var b = a.querySelector(':scope > .wpb');
      if (!b) return;
      a.dataset.wpbBound = '1';
      a.addEventListener('mouseenter', function () {
        var r = a.getBoundingClientRect();
        var w = b.offsetWidth || 280;
        var h = b.offsetHeight || 160;
        var left = Math.max(12, Math.min(r.left + r.width / 2 - w / 2, window.innerWidth - w - 12));
        var top = r.top - h - 12;
        if (top < 12) top = r.bottom + 12;   // 上方没地方就翻到下方
        b.style.position = 'fixed';
        b.style.transform = 'none';          // 关键：清掉 CSS 里的 translateX(-50%)，否则会左移半宽、顶出屏幕
        b.style.left = left + 'px';
        b.style.top = top + 'px';
      });
    });
  }
  window.__bindWorkBubbles = clampAll;
  clampAll();
})();
`;

const TOC_CSS = `
/* ── 文章目录工具条 + 底部抽屉 ── */
.ptoc { position: fixed; left: 0; right: 0; top: 0; z-index: 20; height: 46px;
  display: flex; align-items: center; padding: 0 max(22px, calc((100% - 1180px) / 2));
  background: rgba(243,245,244,.78); -webkit-backdrop-filter: blur(14px); backdrop-filter: blur(14px);
  border-bottom: 1px solid var(--line);
  opacity: 0; transform: translateY(-100%); pointer-events: none;
  transition: opacity .28s cubic-bezier(.16, 1, .3, 1), transform .32s cubic-bezier(.16, 1, .3, 1); }
.ptoc[hidden] { display: none; }
.ptoc.is-on { opacity: 1; transform: none; pointer-events: auto; }
.ptoc__btn { display: flex; align-items: center; gap: 10px; width: 100%; min-width: 0;
  font-size: 13.5px; color: var(--ink); }
.ptoc__num { font-family: var(--font-serif); font-style: italic; color: var(--brand-deep); flex: none; }
.ptoc__name { overflow: hidden; white-space: nowrap; text-overflow: ellipsis;
  min-width: 0;   /* flex 子项默认 min-width:auto 会让长章节名无法收缩、画出容器与面板标题叠字 */
  color: var(--ink-2); }
.ptoc__ico { margin-left: auto; flex: none; width: 22px; height: 22px; color: var(--brand-deep); }
.ptoc-mask { position: fixed; inset: 0; z-index: 290; background: transparent;
  opacity: 0; pointer-events: none; transition: opacity .24s ease; }
.ptoc-mask.is-open { opacity: 1; pointer-events: auto; }
/* 目录面板：同一 DOM，两种形态
   PC(>900)：锚在工具条右端下方的浮层（☰ 正下方，零对角线）
   移动(≤900)：右侧全高抽屉（右缘左滑拉开） */
.ptoc-sheet { position: fixed; z-index: 300; display: flex; flex-direction: column;
  /* 磨砂白雾：半透明白 + 纯模糊（无边框、无玻璃高光） */
  background: rgba(255,255,255,.72);
  -webkit-backdrop-filter: blur(18px); backdrop-filter: blur(18px);
  box-shadow: var(--shadow-pop);
  /* 退场 200ms 干脆收起；进场走 380ms 气垫阻尼 */
  transition: transform .2s ease, opacity .18s ease; }
@media (min-width: 901px) {
  .ptoc-sheet { top: 52px; right: max(22px, calc((100% - 1180px) / 2));
    width: 320px; max-height: min(60vh, 520px);
    border-radius: 14px;
    transform-origin: top right;
    opacity: 0; transform: translateY(-8px) scale(.98); pointer-events: none; }
  .ptoc-sheet.is-open {
    opacity: 1; transform: none; pointer-events: auto;
    transition: transform .38s cubic-bezier(.16, 1, .3, 1), opacity .28s cubic-bezier(.16, 1, .3, 1);
  }
}
@media (max-width: 900px) {
  /* 右侧抽屉从顶升起，遮住工具条右半；抽屉第一行=「本文目录」（与工具条同高），右侧 ✕ 由工具条图标变身而来 */
  .ptoc-sheet { top: 0; right: 0; bottom: 0; height: 100%;
    width: min(78vw, 340px);
    border-radius: 18px 0 0 0;
    transform: translateX(102%); }
  .ptoc-sheet.is-open { transform: none; }
}
/* 面板层级高于工具条（300>20）：移动端抽屉直接盖住工具条右半（☰ 区域），
   「本文目录」不再被毛玻璃压灰；工具条通栏毛玻璃保持完整不断开 */
/* 打开态：章节名最长不超过抽屉左缘（小屏保底 96px），避免与标题打架 */
.ptoc.is-top .ptoc__name { max-width: clamp(96px, calc(100% - min(78vw, 340px) - 116px), 100%); }
/* 抽屉内关闭按钮（移动端显示；PC 端用工具条上的 ✕） */
.ptoc-sheet__x { margin-left: auto; width: 30px; height: 30px; flex: none;
  display: none; align-items: center; justify-content: center;
  background: none; border: 0; cursor: pointer; color: var(--ink-2); border-radius: 8px; }
.ptoc-sheet__x:hover { background: var(--surface-2); color: var(--ink); }
.ptoc-sheet__x svg { width: 18px; height: 18px; }
@media (max-width: 900px) { .ptoc-sheet__x { display: inline-flex; } }
.ptoc__btn path { transition: transform .28s cubic-bezier(.16, 1, .3, 1), opacity .18s ease;
  transform-box: fill-box; transform-origin: center; }
.ptoc__btn.is-open path:nth-of-type(1) { transform: translateY(5px) rotate(45deg); }
.ptoc__btn.is-open path:nth-of-type(2) { opacity: 0; }
.ptoc__btn.is-open path:nth-of-type(3) { transform: translateY(-5px) rotate(-45deg); }
.ptoc-sheet__bar { display: none; }   /* 两形态都不用拖动条（PC 无、移动用边框+位置表意） */
/* 「本文目录」标题行与工具条同高（46px），字号不变，形成连续顶栏 */
.ptoc-sheet__title { height: 46px; flex: none; margin: 0; padding: 0 22px;
  display: flex; align-items: center;
  font-size: 12.5px; letter-spacing: .14em; color: var(--ink-3); }
.ptoc-list { list-style: none; margin: 0; padding: 0 12px 18px; overflow-y: auto;
  scrollbar-width: thin; scrollbar-color: rgba(20,48,31,.18) transparent; }
.ptoc-list::-webkit-scrollbar { width: 6px; }
.ptoc-list::-webkit-scrollbar-thumb { background: rgba(20,48,31,.18); border-radius: 6px; }
.ptoc-list::-webkit-scrollbar-track { background: transparent; }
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

  /* ---------- 素材基址：本地优先 + 云端兜底 ----------
     本机（localhost / 127.0.0.1）或 ?assets=local：把 cdn.assets.new.tg 绝对地址
     改写成同源相对路径，走本地服务器；本地缺该文件时自动回退云端。
     与 /work/ 的 assetUrl 同一语义。所有案例正文/气泡封面都过这里。 */
  var __wantLocal = new URLSearchParams(location.search).get('assets') === 'local';
  var __isLocal = location.hostname === 'localhost' || location.hostname === '127.0.0.1';
  var CDN_BASE = 'https://cdn.assets.new.tg/';
  function localizeImages(root) {
    if (!__isLocal && !__wantLocal) return;
    Array.prototype.forEach.call(root.querySelectorAll('img'), function (img) {
      var cdn = img.getAttribute('data-cdn');
      if (!cdn) {
        if (!/^https:\\/\\/cdn\\.assets\\.new\\.tg\\//.test(img.src || '')) return;
        cdn = img.src;
        img.setAttribute('data-cdn', cdn);
      }
      var p2 = cdn.slice(CDN_BASE.length);
      // 本地路径：YouTube_Frames_Cut_All 在 work/ 子目录；assets/projects 等与站点根一致
      var localSrc = (p2.indexOf('YouTube_Frames_Cut_All/') === 0 ? '/work/' : '/') + p2;
      if (img.getAttribute('src') !== localSrc) img.setAttribute('src', localSrc);
      if (!img.__cdnBound) {
        img.__cdnBound = true;
        img.addEventListener('error', function () {
          // 本地缺文件 → 回退云端；已是 CDN 地址就不再动（防循环）
          var cur = img.getAttribute('src') || '';
          if (cur.indexOf(CDN_BASE) === -1) img.setAttribute('src', cdn);
        });
      }
    });
  }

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
      localizeImages(panel);
      externalizeLinks(panel);
      setPanelAttrs(BY_SLUG[slug]);
      // innerHTML 注入的 <script> 不会自动执行 → 重建节点；
      // 另外这些初始化常包在 DOMContentLoaded 里，而页面早已加载完，需要补发事件
      Array.prototype.forEach.call(panel.querySelectorAll('script'), function (old) {
        var s = document.createElement('script');
        Array.prototype.forEach.call(old.attributes, function (a) { s.setAttribute(a.name, a.value); });
        s.textContent = old.textContent;
        old.replaceWith(s);
      });
      // 等浏览器算完布局（否则画布还是 0×0，图表初始化会静默失败）
      setTimeout(function () {
        document.dispatchEvent(new Event('DOMContentLoaded', { bubbles: true }));
        window.dispatchEvent(new Event('load'));
        // 图表实例此时刚建好，再计算宽图表波峰的对焦位置（避免同步阶段拿到旧布局）
        requestAnimationFrame(focusWideChart);
      }, 100);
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
    // 指定了外链的案例（如 04）：弹确认窗，由用户决定去留
    if (p.href) { if (!opts.silent) openExtModal(p.href); return; }
    if (opts.silent && panel.dataset.slug === p.slug) return;   // 已是当前案例，仅切 UI
    if (panel.dataset.slug !== p.slug) {
      panel.dataset.slug = p.slug;       // 先标记，避免重复触发
      loadProject(p.slug);
    } else {
      setPanelAttrs(p);
      PTOC.refresh();
    }
    if (!opts.silent && !opts.fromPop) {
      var targetUrl = '/project/' + p.slug + '/';
      try { if (location.pathname !== targetUrl) history.pushState({ n: p.n, slug: p.slug }, '', targetUrl); } catch (e) {}
    }
  }

  // 浏览器前进/后退：按 URL 同步当前案例（popstate 不回写历史）
  window.addEventListener('popstate', function () {
    var seg = location.pathname.split('/');
    var bySlug = (seg[1] === 'project' && seg[2]) ? BY_SLUG[seg[2]] : null;
    var target = bySlug || LIST[0];
    if (target && !target.href) select(target.n, { fromPop: true });
  });

  /* ---------- 外链案例确认弹窗（玻璃拟态） ----------
     04「视频创作」点击时不直接跳 /work/：先提示可以去作品墙，也可以留在 Project 继续逛。 */
  var extMask = null, extUrl = '', extLastFocus = null;
  function closeExtModal() {
    if (!extMask) return;
    extMask.classList.remove('is-open');
    if (extLastFocus && extLastFocus.focus) extLastFocus.focus();
  }

  /* ---------- 图片放大（lightbox）----------
     Project 系页面通用：事件委托，任何 .zoomable 点击放大；
     被 <a> 包住的图不参与（点击留给跳转），避免打架。 */
  var lbMask = null;
  function closeLightbox() {
    if (!lbMask) return;
    lbMask.classList.remove('is-open');
  }
  function openLightbox(img) {
    if (!lbMask) {
      lbMask = document.createElement('div');
      lbMask.className = 'lb-mask';
      lbMask.setAttribute('role', 'dialog');
      lbMask.setAttribute('aria-modal', 'true');
      lbMask.innerHTML = '<div class="lb-card">'
        + '<button type="button" class="lb-close" aria-label="关闭大图">✕</button>'
        + '<img class="lb-img" alt="">'
        + '<div class="lb-caption"></div>'
        + '</div>';
      document.body.appendChild(lbMask);
      lbMask.addEventListener('click', function (e) {
        if (e.target === lbMask || e.target.classList.contains('lb-close')) closeLightbox();
      });
    }
    var big = lbMask.querySelector('.lb-img');
    big.src = img.getAttribute('data-full') || img.currentSrc || img.src;
    big.alt = img.alt || '';
    lbMask.querySelector('.lb-caption').textContent = img.alt || '';
    void lbMask.offsetWidth;                 // 触发 reflow，让过渡生效
    lbMask.classList.add('is-open');
  }
  document.addEventListener('click', function (e) {
    var t = e.target;
    if (!t || !t.classList || !t.classList.contains('zoomable')) return;
    if (t.closest && t.closest('a')) return;   // 本身是跳转图：不放大
    e.preventDefault();
    openLightbox(t);
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && lbMask && lbMask.classList.contains('is-open')) closeLightbox();
  });

  /* project 页跳 work 一律新标签页（原页不被“带走”，同时去掉 work 的来源追踪配合） */
  function externalizeLinks(root) {
    Array.prototype.forEach.call(root.querySelectorAll('a[href^="/work/"]'), function (a) {
      a.setAttribute('target', '_blank');
      a.setAttribute('rel', 'noopener');
    });
  }

  /* 底部「返回项目列表 (/project)」：SPA 化，不再整页刷新。
     点击后切回落地页默认案例、URL 同步为 /project/（replaceState，与 tab 切换一致）、平滑回顶 */
  document.addEventListener('click', function (e) {
    var a = e.target && e.target.closest ? e.target.closest('a[href="/project/"]') : null;
    if (!a || !panel.contains(a)) return;   // 只管案例正文内那个 CTA，hero/导航里的同名链接不受影响
    e.preventDefault();
    select(LIST[0].n);
    try { history.replaceState({}, '', '/project/'); } catch (err) {}
    // 切换会引起面板高度突变，等布局稳定后再回顶；用瞬时滚动确保生效（smooth 会被切换时序打断）
    setTimeout(function () { window.scrollTo(0, 0); }, 180);
  });
  function openExtModal(url) {
    extUrl = url;
    if (!extMask) {
      extMask = document.createElement('div');
      extMask.className = 'ext-mask';
      extMask.setAttribute('role', 'dialog');
      extMask.setAttribute('aria-modal', 'true');
      extMask.innerHTML = '<div class="ext-card">'
        + '<h3 class="ext-title">要去作品墙看看吗？</h3>'
        + '<p class="ext-desc">「视频创作」的完整片单都在 <b>/work/</b> 作品墙；<br>也可以留在 Project，继续看其它案例。</p>'
        + '<div class="ext-actions">'
        + '<button type="button" class="ext-btn ext-primary" data-ext="go">去作品墙 →</button>'
        + '<button type="button" class="ext-btn ext-ghost" data-ext="stay">再逛逛</button>'
        + '</div></div>';
      document.body.appendChild(extMask);
      extMask.addEventListener('click', function (e) {
        var act = e.target && e.target.getAttribute ? e.target.getAttribute('data-ext') : null;
        if (act === 'go') { closeExtModal(); window.open(extUrl, '_blank', 'noopener'); }
        else if (e.target === extMask || act === 'stay') closeExtModal();
      });
    }
    extLastFocus = document.activeElement;
    void extMask.offsetWidth;                  // 触发 reflow，让过渡动画生效
    extMask.classList.add('is-open');
    var goBtn = extMask.querySelector('[data-ext="go"]');
    if (goBtn) { setTimeout(function () { goBtn.focus(); }, 80); }   // 等卡片可见后再聚焦（过渡起始阶段 focus 会被拒）
  }
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && extMask && extMask.classList.contains('is-open')) closeExtModal();
  });

  tabs.forEach(function (t) {
    t.addEventListener('click', function (e) {
      var ext = t.getAttribute('data-external');
      if (ext) { e.preventDefault(); openExtModal(ext); return; }
      select(t.dataset.n);
    });
  });

  var seg0 = location.pathname.split('/');
  var initial = (seg0[1] === 'project' && seg0[2]) ? BY_SLUG[seg0[2]] : null;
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
      clearTimeout(sheet.__hideTimer);
      clearTimeout(mask.__hideTimer);
      /* PC 端不用 mask 拦截层：hover 悬停时它会劫持指针下的元素、
         导致 mouseleave 误触发 → 面板“一闪一闪”；点外面关闭交给全局 click 监听 */
      if (!mqPC.matches) mask.hidden = false;
      sheet.hidden = false;
      void sheet.offsetWidth;   // 同步刷布局，唤醒入场过渡（否则 0ms 硬弹）
      if (!mqPC.matches) mask.classList.add('is-open');
      sheet.classList.add('is-open');
      btn.classList.add('is-open');   // PC 端：工具条 ☰→✕（移动端抽屉自带 ✕）
      bar.classList.add('is-top');    // 样式钩子：限制章节名宽度
      btn.setAttribute('aria-expanded', 'true');
    }
    function close() {
      if (!mqPC.matches) {
        mask.classList.remove('is-open');
        clearTimeout(mask.__hideTimer);
        mask.__hideTimer = setTimeout(function () { if (!mask.classList.contains('is-open')) mask.hidden = true; }, 220);
      }
      sheet.classList.remove('is-open');
      btn.classList.remove('is-open'); bar.classList.remove('is-top');
      btn.setAttribute('aria-expanded', 'false');
      clearTimeout(sheet.__hideTimer);
      sheet.__hideTimer = setTimeout(function () { if (!sheet.classList.contains('is-open')) sheet.hidden = true; }, 220);
    }
    // 抽屉内关闭按钮（幂等赋值，不重复绑定）
    var sheetX = sheet.querySelector('.ptoc-sheet__x');
    if (sheetX) sheetX.onclick = close;
    // ☰：开 / 关切换
    btn.onclick = function () {
      if (sheet.classList.contains('is-open')) close(); else open();
    };
    mask.onclick = close;
    // PC 悬停即开（仅 >900px 且设备支持 hover）：靠近工具条停留 300ms 自动展开；
    // 鼠标在工具条/面板内保持打开，移出热区自动收起（只绑一次）
    if (!PTOC.__hoverBound) {
      PTOC.__hoverBound = true;
      var mqPC = window.matchMedia('(min-width: 901px)');
      var leaveTimer = null;
      function cancelAutoClose() { clearTimeout(leaveTimer); }
      function scheduleAutoClose(ms) {
        clearTimeout(leaveTimer);
        leaveTimer = setTimeout(function () { close(); }, ms || 280);
      }
      bar.addEventListener('mouseenter', function () {
        if (!mqPC.matches) return;
        cancelAutoClose();
        if (!sheet.classList.contains('is-open')) open();   // 即碰即开，无延迟
      });
      bar.addEventListener('mouseleave', function () {
        if (!mqPC.matches) return;
        scheduleAutoClose(160);          // 短宽限：穿越工具条与面板之间的接缝
      });
      sheet.addEventListener('mouseenter', function () { if (mqPC.matches) cancelAutoClose(); });
      sheet.addEventListener('mouseleave', function () { if (mqPC.matches) scheduleAutoClose(280); });
    }
    // PC 浮层形态：点击面板与工具条以外的区域即关（只绑一次）
    if (!PTOC.__outBound) {
      PTOC.__outBound = true;
      document.addEventListener('click', function (e) {
        if (!sheet.classList.contains('is-open')) return;
        if (bar.contains(e.target) || sheet.contains(e.target)) return;
        if (window.matchMedia('(min-width: 901px)').matches) close();
      });
    }
    // 移动端抽屉形态：屏幕右缘 24px 热区内左滑拉开；打开后右推关闭（只绑一次）
    if (!PTOC.__gestureBound) {
      PTOC.__gestureBound = true;
      var mqDrawer = window.matchMedia('(max-width: 900px)');
      var tx0 = null, ty0 = null, tracking = false, wasOpen = false;
      document.addEventListener('touchstart', function (e) {
        if (!mqDrawer.matches) return;
        var t = e.changedTouches[0];
        wasOpen = sheet.classList.contains('is-open');
        /* 热区内移且放宽：右缘内侧 6~60px 竖带（避开系统边缘返回手势），全高可用 */
        var hot = t.clientX >= window.innerWidth - 60 && t.clientX <= window.innerWidth - 6;
        if (wasOpen || hot) {
          tracking = true; tx0 = t.clientX; ty0 = t.clientY;
        }
      }, { passive: true });
      document.addEventListener('touchmove', function (e) {
        if (!tracking || !mqDrawer.matches) return;
        var t = e.changedTouches[0];
        var dx = t.clientX - tx0, dy = t.clientY - ty0;
        if (!wasOpen && Math.abs(dy) > 48) { tracking = false; return; }   // 垂直滚动优先
        if (!wasOpen && dx <= -48) { tracking = false; open(); }
        else if (wasOpen && dx >= 70) { tracking = false; close(); }
      }, { passive: true });
      document.addEventListener('touchend', function () { tracking = false; }, { passive: true });
    }
    sheet.onclick = function (e) {
      var a = e.target.closest && e.target.closest('a[href^="#sec"], a[href^="#"]');
      if (!a) return;
      var el = document.getElementById(a.getAttribute('href').slice(1));
      if (!el) return;
      e.preventDefault();
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      /* PC hover 模式：点章节后不关面板，方便连续跳读（移出热区自动收起）；移动端维持点完即关 */
      if (!mqPC.matches) close();
    };
    // Esc 关闭：改用 addEventListener（不再覆盖 document.onkeydown），且仅目录抽屉真开着时才响应
    PTOC.closeSheet = close;
    if (!PTOC.__escBound) {
      PTOC.__escBound = true;
      document.addEventListener('keydown', function (e) {
        var s = document.getElementById('ptocSheet');
        if (e.key === 'Escape' && s && s.classList.contains('is-open')) {
          if (PTOC.closeSheet) PTOC.closeSheet();
        }
      });
    }
    if (window.__bindWorkBubbles) window.__bindWorkBubbles();   // 新内容里的 /work/ 链接重新绑定气泡
  };

  /* ---------- 宽图表（.chart-scroll）自动对焦到波峰，避免窄屏只看到平段 ---------- */
  function focusWideChart() {
    var sc = panel.querySelector('.chart-scroll');   // 只在当前案例面板内查找，避免误选其它面板
    if (!sc) return;
    var cv = sc.querySelector('canvas');
    var ch = cv && window.Chart && window.Chart.getChart(cv);
    if (!ch || !ch.scales || !ch.scales.x) return;
    var px = ch.scales.x.getPixelForValue(7);          // 「预热波峰」那个点
    sc.scrollLeft = Math.max(0, px - sc.clientWidth / 2);
  }
  setTimeout(focusWideChart, 400);
  window.addEventListener('load', focusWideChart);
  window.addEventListener('resize', function () {
    clearTimeout(window.__fwc);
    window.__fwc = setTimeout(focusWideChart, 160);
  });

  window.PTOC = PTOC;
  PTOC.refresh();

  // 首屏已内联的案例正文 + About 浮层（若含素材图）同样过一遍本地优先
  localizeImages(document);
  externalizeLinks(document);
})();
`;

function tocBar() {
  return `  <div class="ptoc" id="ptoc" hidden>
    <button class="ptoc__btn" type="button" aria-label="文章目录" aria-expanded="false" aria-controls="ptocSheet">
      <span class="ptoc__num">&sect;1</span><span class="ptoc__name"></span>
      <svg class="ptoc__ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M4 7h16"/><path d="M4 12h16"/><path d="M4 17h16"/></svg>
    </button>
  </div>
  <div class="ptoc-mask" id="ptocMask" hidden></div>
  <div class="ptoc-sheet" id="ptocSheet" role="dialog" aria-modal="true" aria-label="本文目录" hidden>
    <div class="ptoc-sheet__bar"></div>
    <div class="ptoc-sheet__title"><span>目录</span>
      <button class="ptoc-sheet__x" type="button" aria-label="关闭目录">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>
      </button>
    </div>
    <ol class="ptoc-list"></ol>
  </div>`;
}

function tabs(activeSlug) {
  return PROJECTS.map((p) => {
    const on = p.slug === activeSlug ? ' is-on' : '';
    // 04 这类只给跳转、没有详情页的：渲染成链接而不是按钮
    if (p.href) {
      return `      <a class="ptab${on}" id="tab-${p.n}" data-n="${p.n}" data-slug="${p.slug}" data-external="${p.href}" href="${p.href}">
        <span class="ptab__num">${p.n}</span><span class="ptab__name">　${p.name}</span>
      </a>`;
    }
    const sel = p.slug === activeSlug ? 'true' : 'false';
    return `      <button class="ptab${on}" id="tab-${p.n}" role="tab" aria-selected="${sel}" aria-controls="panel-${p.n}" data-n="${p.n}" data-slug="${p.slug}" type="button">
        <span class="ptab__num">${p.n}</span><span class="ptab__name">　${p.name}</span>
      </button>`;
  }).join('\n');
}

function redirectPage(p) {
  return `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="refresh" content="0; url=${p.href}">
<title>${p.name} · Project</title>
</head>
<body style="font-family:system-ui;padding:40px;color:#111827;background:#f3f5f4">
<p style="margin:0">这篇暂时不单独展开，直接去作品墙：<a href="${p.href}" style="color:#1b6e44">/work/</a></p>
<script>location.replace('${p.href}');</script>
</body>
</html>
`;
}

function page(activeSlug) {
  const active = PROJECTS.find((p) => p.slug === activeSlug) || PROJECTS[0];
  // 只给了外链、没内容可写的案例（如 04）：整页自动跳走
  if (active.href && !active.file) return redirectPage(active);
  // Canonical：落地页渲染的就是 01，与 /project/01-content-growth/ 同内容 → 统一指向该 URL，避免权重分散
  const canonical = `https://fangyu.cyou/project/${active.slug}/`;
  const aboutPath = path.join(ROOT, 'components', '_about-snippet.html');
  const about = fs.existsSync(aboutPath) ? fs.readFileSync(aboutPath, 'utf8') : '';

  const inner = active.file ? decorateLinks(fragment(active.file)) : placeholder(active);
  const js = PAGE_JS.replace('__PROJECT_LIST__', JSON.stringify(PROJECTS));

  return `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${active.name} · Project · 蔡芳瑜</title>
<meta name="description" content="${active.desc || ('项目案例：' + PROJECTS.map((p) => p.name).join(' / '))}">
<link rel="canonical" href="${canonical}">
<meta property="og:url" content="${canonical}">
<!-- OG / Twitter 分享图：与站点其它页统一用素材站拼贴封面（绝对地址，避免相对路径抓不到） -->
<meta property="og:title" content="${active.name} · Project · 蔡芳瑜">
<meta property="og:description" content="${active.desc || ('项目案例：' + PROJECTS.map((p) => p.name).join(' / '))}">
<meta property="og:type" content="website">
<meta property="og:image" content="https://cdn.assets.new.tg/assets/og-cover.jpg">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="936">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${active.name} · Project · 蔡芳瑜">
<meta name="twitter:image" content="https://cdn.assets.new.tg/assets/og-cover.jpg">
<link rel="icon" type="image/png" href="/assets/favicon.png">
<link rel="shortcut icon" href="/favicon.ico">
<link rel="stylesheet" href="/assets/fonts/fonts.css">
<link rel="stylesheet" href="/assets/site-base.css">
<link rel="stylesheet" href="/assets/project.css">
<link rel="stylesheet" href="/assets/project-page.css">
<style>${TOC_CSS}${BUBBLE_CSS}</style>
<script src="/assets/vendor/chart.umd.min.js"></script>
<script type="application/ld+json">
{
  "@context": "https://schema.org",
  "@type": "CreativeWork",
  "name": "${active.name} · Project · 蔡芳瑜",
  "description": "${active.desc || ('项目案例：' + PROJECTS.map((p) => p.name).join(' / '))}",
  "url": "${canonical}",
  "author": {
    "@type": "Person",
    "name": "蔡芳瑜",
    "alternateName": "Faye Cai",
    "url": "https://fangyu.cyou/"
  }
}
</script>
</head>
<body class="ppage">

<header class="nav nav--static">
  <a class="nav__logo" href="/">Faye <em>Cai</em></a>
  <nav class="nav__links" aria-label="主导航">
    <a href="/project/">/Project</a>
    <a href="/work/">/Work</a>
    <a href="#about" data-open-about role="button">/About</a>
  </nav>
</header>

<main class="pwrap">
  <header class="phero">
    <div class="phero__title">/Project</div>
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
<script>${BUBBLE_JS}</script>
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
  const html = p.file ? decorateLinks(fragment(p.file)) : placeholder(p);
  fs.writeFileSync(path.join(dir, 'content.html'), html, 'utf8');
}
console.log(`✔ project/<slug>/content.html × ${PROJECTS.length}（切换时按需拉取）`);
