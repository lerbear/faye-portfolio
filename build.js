#!/usr/bin/env node
/**
 * 构建脚本 —— 生成「内嵌拼贴 + 手写右栏」的作品集首页。
 *
 * 用法：
 *   1. 把 Canva「下载为 HTML」得到的文件放进 src/raw-landscape.html
 *   2. node build.js
 *
 * 产出：
 *   index.html                手写页：胶囊导航 + 布局 + 右栏文字；左栏 iframe 内嵌拼贴
 *   components/collage.html   自包含拼贴组件（自己的字体/CSS/坐标），当黑盒用
 *   assets/                   图片 / 字体（按内容哈希去重）
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { execSync } = require('child_process');

const ROOT = __dirname;
const SRC = path.join(ROOT, 'src');
const COMPONENTS = path.join(ROOT, 'components');
const ASSETS = path.join(ROOT, 'assets');

const SITE = {
  title: '蔡芳瑜 · 作品集',
  description: '蔡芳瑜（Faye Cai）的作品集 —— B2B 内容营销 / 新媒体运营 / 视觉叙事。',
  bgColor: '#f7f1ea',
};

const CROP = 1080; // 从横版画布里取 x < CROP 的部分当左栏，右栏内容改手写

// 项目区：从横版导出里提取内容，重排成手写响应式布局（图归图、字归字）
const PROJECT_FILE = 'raw-project-landscape.html';
const PROJECT_W = 1920;
const PROJECT_H = 1080;

// ---- 导航（改这里）----
const ICO_GRID = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7" height="7" rx="1.6"/><rect x="14" y="3" width="7" height="7" rx="1.6"/><rect x="3" y="14" width="7" height="7" rx="1.6"/><rect x="14" y="14" width="7" height="7" rx="1.6"/></svg>';
const ICO_IMAGE = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="16" rx="2.4"/><circle cx="8.6" cy="9.4" r="1.6"/><path d="M21 16l-5.2-5.2L8.5 18"/></svg>';
const ICO_USER = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="3.6"/><path d="M4.6 20a7.4 7.4 0 0 1 14.8 0"/></svg>';

// 锚点只在首页有效；在其他页面里要指回首页的对应位置（供两处复用）
function navFor(onIndex) {
  return [
    { label: '/Project', href: '#projects' },   // 首页自己的项目区（锚点）
    { label: '/Work', href: '/work/' },        // 真实页面（作品墙）
    { label: '/About', href: '#about', overlay: true }   // 浮层，不跳转
  ];
}
const NAV = navFor(true);   // 首页

// 导航渲染片段（全站共用）：close=true 时只渲染一个 ✕，点了返回上一页
const NAV_JS = (items, close) => `
var NAV = ${JSON.stringify(close ? [{ label: '✕', close: true }] : items)};
var navBox = document.getElementById('navLinks');
NAV.forEach(function (item) {
  if (item.close) {
    var b = document.createElement('button');
    b.type = 'button';
    b.className = 'nav__close';
    b.setAttribute('aria-label', '关闭');
    b.textContent = item.label;
    navBox.appendChild(b);
    b.addEventListener('click', function () {
      if (window.history.length > 1) window.history.back();
      else window.location.href = '/';
    });
    return;
  }
  if (item.overlay) {
    var o = document.createElement('a');
    o.href = item.href || '#about';
    o.textContent = item.label;
    o.setAttribute('data-open-about', '');
    o.setAttribute('role', 'button');
    navBox.appendChild(o);
    return;
  }
  var a = document.createElement('a');
  a.href = item.href || '#';
  a.textContent = item.label;
  navBox.appendChild(a);
});
`;

// 头像的异形裁切路径（设计里不是正圆）
const AVATAR_CLIP_D = (function () {
  try {
    const s = fs.readFileSync(path.join(ROOT, 'assets', 'about-clip.svg'), 'utf8');
    return (s.match(/<path d="([^"]+)"/) || [])[1] || '';
  } catch (e) { return ''; }
})();

// ============================================================
// About —— 全站「覆盖层」：不换页面、地址不变，只是浮在当前页上
// 打开后导航右侧变成 ✕，点 ✕ / Esc / 点空白处关闭
// ============================================================
const ABOUT = {
  name: '蔡芳瑜',
  en: 'FAYE CAI',
  tagline: 'B2B 内容营销与海外视频增长',
  avatar: '/assets/about-avatar.webp',
  education: [
    '<b>华南农业大学</b>　2020.09 – 2024.06',
    '广播电视编导（本科） &amp; 法学（双学位）',
    '绩点：4.07 / 5.00（Class Rank: 7 / 86）',
    '相关课程：媒介传播学 / 新媒体运营 / 电视广告制作 / 电视摄像 / 电视采访 / 法理学 / 商法 / 民法 / 国际经济法 / 合同法 / 司法文书写作'
  ],
  jobs: [
    ['赛业生物科技 (Cyagen Biosciences)', '广州 · 2024.07 – 2025.11', '国际市场部视频运营专员', [
      '海外视频全链路制作：独立策划并制作面向全球市场的 B2B 生命科学视频，涵盖科普白板动画、产品操作教程、视频播客及活动宣发与 ZOOM / YouTube 直播统筹（OBS）。',
      'YouTube 增长与数据追踪：执行频道日常 SEO 优化，配置 UTM 追踪链接以监测渠道流量，支持商业线索获取。',
      '精准线索获取与受众转化：统筹多场全球 Webinar，吸引来自 Genentech（基因泰克）、莫斯科国立大学等顶尖机构的决策人员观看。',
      '跨团队营销与 CRM 协作：结合不同国家/地区社媒平台特性（LinkedIn / 韩国展会等），围绕业务目标制作展会视频及社媒视觉材料；负责视频渠道的 CRM 线索录入，实现视觉内容与整体营销策略的高效协同。'
    ]],
    ['Lilie IELTS', '远程兼职 · 2025.12 – 至今', '海外市场助理', [
      '视频与双语字幕精校：负责 Lilie IELTS YouTube 频道（177k订阅）的教育内容剪辑、画面视觉排版及双语字幕制作。',
      '网页内容维护：基于 WordPress 进行课程网页的内容更新。',
      '教育视频 AI 制作：把配音与剪辑抽象为底层 API 节点，通过 Agent 编排制作口播跟练视频。'
    ]],
    ['广东广播电视台', '广州 · 2023.12 – 2024.03', '新媒体实习生', [
      '参与《2024 粤港澳台青年元宵晚会》新媒体宣发短视频的脚本策划、现场拍摄与后期剪辑，以及平台运营（抖音、视频号）。'
    ]],
    ['南方都市报 · 南都大数据研究院', '广州 · 2023.11 – 2023.12', '数据新闻视频实习生', [
      '负责新闻选题的资料搜索与核查，以及数据可视化短视频制作。'
    ]]
  ],
  skills: [
    ['音视频制作', 'Premiere Pro / After Effects / Capcut / DaVinci Resolve'],
    ['设计与网页', 'Figma / Canva / AI / ID（InDesign）/ WordPress'],
    ['营销与数据', 'YouTube SEO / UTM 追踪配置 / 线索录入 / CRM 操作'],
    ['语言能力', '普通话（母语）· 客家话（母语）· 英语（流利，CET-6）· 日语（基础）'],
    ['个人兴趣', '绘画']
  ]
};

// 覆盖层样式：斜向渐变（白 85% → 透明）+ 毛玻璃面板
function aboutCSS() {
  return `
/* ===== About 覆盖层 ===== */
/* 全覆盖：铺满整个视口，四周不留空隙；自带顶栏 */
.ovl {
  position: fixed; inset: 0; z-index: 400;
  display: flex; flex-direction: column; overflow: hidden;
  /* 显隐全交给同帧的 [hidden]，不留 visibility 断档帧 */
  pointer-events: none;
}
.ovl.is-open { pointer-events: auto; }
.ovl[hidden] { display: none; }

/* 平级伪元素承载反光带 + 白雾渐变（不是玻璃层的祖先，不阻断 backdrop 采样） */
.ovl::before {
  content: ""; position: absolute; inset: -12% -22%; z-index: 0; pointer-events: none;
  background:
    linear-gradient(115deg, transparent 42%, rgba(255,255,255,.5) 50%, transparent 58%),
    linear-gradient(135deg,
      rgba(255,255,255,.75) 0%,
      rgba(255,255,255,.68) 30%,
      rgba(255,255,255,.34) 62%,
      rgba(255,255,255,.06) 100%);
  opacity: 0;
  transition: opacity .22s ease;
}
.ovl.is-open::before { opacity: 1; transition: opacity .36s cubic-bezier(.16, 1, .3, 1); }

/* 顶栏：左品牌名 + 右 ✕（右侧固定 +9px 使 ✕ 中心对准 /About 字母 o；窄屏 +4px） */
.ovl__bar {
  /* 顶栏盒子自身不设 border、不设位移、不设 opacity——与真 .nav 像素级重合，杜绝跳动 */
  flex: none; position: relative; z-index: 2;
  display: flex; align-items: center; justify-content: space-between;
  padding: 0 calc(max(48px, calc((100% - 1180px) / 2)) + 9px) 0 max(48px, calc((100% - 1180px) / 2));
  height: 68px;
}
.ovl__bar.is-scrolled { height: 56px; }
/* 毛玻璃与底部分割线放进伪元素（box-shadow 代替 1px border，不挤压净高） */
.ovl__bar::before {
  content: ""; position: absolute; inset: 0; z-index: -1; pointer-events: none;
  background: rgba(255,255,255,.5);
  box-shadow: 0 1px 0 rgba(20, 48, 31, .07);
  -webkit-backdrop-filter: blur(0px) saturate(1);
  backdrop-filter: blur(0px) saturate(1);
  opacity: 0;
  transition: opacity .2s ease, -webkit-backdrop-filter .2s ease, backdrop-filter .2s ease;
}
.ovl.is-open .ovl__bar::before {
  opacity: 1;
  -webkit-backdrop-filter: blur(20px) saturate(1.4);
  backdrop-filter: blur(20px) saturate(1.4);
  transition: opacity .32s cubic-bezier(.16, 1, .3, 1), -webkit-backdrop-filter .32s ease, backdrop-filter .32s ease;
}
/* 与 .nav__logo 完全相同的字体栈与行高，保证交棒 0.00px 重合 */
.ovl__brand {
  font-family: "Plus Jakarta Sans", "Noto Sans SC", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "PingFang SC", "Microsoft YaHei", sans-serif;
  font-size: 19px; font-weight: 700; line-height: 1.2; letter-spacing: .01em; color: #111827;
}
.ovl__brand em { font-style: italic; font-weight: 400; color: #25965D; }
.ovl__x {
  font-size: 16px; line-height: 1; color: #111827; background: none; border: 0;
  cursor: pointer; padding: 6px 10px; border-radius: 999px;
  opacity: 0;
  transition: opacity .18s ease, background .22s ease, color .22s ease, transform .28s cubic-bezier(.16, 1, .3, 1);
}
.ovl.is-open .ovl__x { opacity: 1; transition: opacity .3s cubic-bezier(.16, 1, .3, 1), background .22s ease, color .22s ease, transform .28s cubic-bezier(.16, 1, .3, 1); }
.ovl__x:hover { background: rgba(37,150,93,.14); color: #1b6e44; transform: rotate(90deg); }
.ovl__x:active { transform: rotate(90deg) scale(.9); }
.ovl__scroll {
  flex: 1; overflow-y: auto; overscroll-behavior: contain;
  padding: 34px 24px 90px;
  position: relative; z-index: 1;
}
.ovl__panel {
  position: relative; max-width: 880px; margin: 0 auto;
}
.ovl__card {
  background: rgba(255,255,255,.5);
  -webkit-backdrop-filter: blur(0px) saturate(1);
  backdrop-filter: blur(0px) saturate(1);
  border: 1px solid rgba(255,255,255,.72);
  border-radius: 28px;
  padding: 54px 56px 60px;
  box-shadow: 0 30px 80px rgba(16, 60, 38, .16);
  opacity: 0;
  transform: translateY(16px) scale(.984);
  transform-origin: 50% 12%;
  transition: opacity .2s ease, transform .22s ease, -webkit-backdrop-filter .2s ease, backdrop-filter .2s ease;
}
.ovl.is-open .ovl__card {
  opacity: 1; transform: none;
  -webkit-backdrop-filter: blur(26px) saturate(1.4);
  backdrop-filter: blur(26px) saturate(1.4);
  transition:
    opacity .36s cubic-bezier(.16, 1, .3, 1) .02s,
    transform .44s cubic-bezier(.16, 1, .3, 1) .02s,
    -webkit-backdrop-filter .34s ease .02s,
    backdrop-filter .34s ease .02s;
}
/* 卡片内部半拍微错峰：头像标题先落，履历章节晚 ~45ms 跟上 */
.ovl__avatar, .ovl__card > .ovl__title, .ovl__tagline, .ovl__sec {
  opacity: 0;
  transform: translateY(8px);
  transition: opacity .16s ease, transform .18s ease;
}
.ovl.is-open .ovl__avatar,
.ovl.is-open .ovl__card > .ovl__title,
.ovl.is-open .ovl__tagline {
  opacity: 1; transform: none;
  transition: opacity .36s cubic-bezier(.16, 1, .3, 1) .06s, transform .42s cubic-bezier(.16, 1, .3, 1) .06s;
}
.ovl.is-open .ovl__sec {
  opacity: 1; transform: none;
  transition: opacity .38s cubic-bezier(.16, 1, .3, 1) .10s, transform .44s cubic-bezier(.16, 1, .3, 1) .10s;
}
@media (prefers-reduced-motion: reduce) {
  .ovl, .ovl::before, .ovl__bar, .ovl__x, .ovl__card,
  .ovl__avatar, .ovl__card > .ovl__title, .ovl__tagline, .ovl__sec { transition: none !important; }
  .ovl__bar, .ovl__card, .ovl__avatar, .ovl__card > .ovl__title, .ovl__tagline, .ovl__sec { transform: none !important; }
}
/* 头像是异形相框（不是正圆）：形状由内联 SVG 的 clipPath 决定 */
.ovl__avatar {
  display: block; width: 132px; height: 132px;
  margin: 0 auto 22px;
  filter: drop-shadow(0 12px 26px rgba(16, 60, 38, .20));
}
.ovl__card .ovl__title {
  font-size: clamp(26px, 3vw, 36px); font-weight: 700; letter-spacing: -.02em;
  color: #111827; text-align: center; margin: 0;
}
.ovl__card .ovl__title span { display: block; font-size: .5em; font-weight: 500;
  letter-spacing: .14em; color: #6B7280; margin-top: 6px; }
.ovl__tagline { text-align: center; color: #1b6e44; font-size: clamp(14px,1.4vw,17px);
  margin: 14px 0 0; letter-spacing: .04em; }
.ovl__sec { margin-top: 40px; }
.ovl__sec > h2 {
  font-size: 12.5px; letter-spacing: .18em; text-transform: uppercase;
  color: rgba(20,48,31,.55); margin: 0 0 14px; padding-bottom: 8px;
  border-bottom: 1px solid rgba(20,48,31,.10); font-weight: 600;
}
.ovl__sec ul { list-style: none; margin: 0; padding: 0; }
.ovl__sec li { margin-bottom: 6px; color: #4B5563; font-size: 14.5px; line-height: 1.7; }
.ovl__sec li b { color: #111827; font-weight: 600; }
.ovl__exp { margin-bottom: 20px; }
.ovl__exp:last-child { margin-bottom: 0; }
.ovl__exp-head { display: flex; justify-content: space-between; align-items: baseline;
  gap: 14px; flex-wrap: wrap; }
.ovl__exp-head b { color: #111827; font-weight: 600; }
.ovl__exp-head time { color: #1b6e44; font-size: 13px; white-space: nowrap; }
.ovl__exp-role { color: #4B5563; margin: 4px 0 8px; font-size: 14.5px; }
.ovl__dots { position: relative; padding-left: 16px; margin-bottom: 7px; color: #4B5563;
  font-size: 14.5px; line-height: 1.65; }
.ovl__dots::before { content: "•"; position: absolute; left: 0; color: #25965D; }
/* 面板滚动条：细浅定制（保留“还能滚”的提示，又不突兀） */
.ovl__scroll { scrollbar-width: thin; scrollbar-color: rgba(20,48,31,.18) transparent; }
.ovl__scroll::-webkit-scrollbar { width: 6px; }
.ovl__scroll::-webkit-scrollbar-thumb { background: rgba(20,48,31,.18); border-radius: 6px; }
.ovl__scroll::-webkit-scrollbar-track { background: transparent; }

body.about-open { overflow: hidden; }   /* modal 惯例：锁背景滚动，避免透出页面滚动条 */
@media (max-width: 720px) {
  .ovl__bar { padding: 0 calc(max(22px, calc((100% - 1180px) / 2)) + 4px) 0 max(22px, calc((100% - 1180px) / 2)); height: 56px; }
  .ovl__bar.is-scrolled { height: 48px; }
  .ovl__scroll { padding: 20px 14px 70px; }
  .ovl__card { padding: 34px 22px 40px; border-radius: 22px; }
  .ovl__exp-head { flex-direction: column; gap: 2px; }
}
/* 与主导航窄屏断点对齐：721~900 区间同样收窄，保证 ✕ 与 /About 入口同轴 */
@media (min-width: 721px) and (max-width: 900px){
  .ovl__bar{padding:0 calc(max(22px,calc((100% - 1180px)/2)) + 9px) 0 max(22px,calc((100% - 1180px)/2));height:56px;}
  .ovl__bar.is-scrolled{height:48px;}
}

`;
}

function aboutBody() {
  const edu = ABOUT.education.map(function (t) { return '          <li>' + t + '</li>'; }).join('\n');
  const jobs = ABOUT.jobs.map(function (j) {
    return '        <div class="ovl__exp">\n'
      + '          <div class="ovl__exp-head"><b>' + esc(j[0]) + '</b><time>' + esc(j[1]) + '</time></div>\n'
      + '          <p class="ovl__exp-role">' + esc(j[2]) + '</p>\n'
      + '          <ul>\n' + j[3].map(function (t) { return '            <li class="ovl__dots">' + esc(t) + '</li>'; }).join('\n') + '\n          </ul>\n'
      + '        </div>';
  }).join('\n');
  const skills = ABOUT.skills.map(function (s) {
    return '          <li><b>' + esc(s[0]) + '</b>　' + esc(s[1]) + '</li>';
  }).join('\n');

  const BOX = 471.79;   // 原图坐标系尺寸，路径按这个走
  return ''
  + '<div class="ovl" id="ovlAbout" role="dialog" aria-modal="true" aria-label="关于我" hidden>\n'
  + '  <header class="ovl__bar">\n'
  + '    <span class="ovl__brand">Faye <em>Cai</em></span>\n'
  + '    <button class="ovl__x" type="button" data-close aria-label="关闭">✕</button>\n'
  + '  </header>\n'
  + '  <div class="ovl__scroll">\n'
  + '  <div class="ovl__panel">\n'
  + '    <div class="ovl__card">\n'
  + '      <svg class="ovl__avatar" viewBox="0 0 ' + BOX + ' ' + BOX + '" role="img" aria-label="蔡芳瑜">\n'
  + '        <defs><clipPath id="aboutAvatarClip" clipPathUnits="userSpaceOnUse">'
  + '<path d="' + AVATAR_CLIP_D + '"/></clipPath></defs>\n'
  + '        <image href="' + ABOUT.avatar + '" x="0" y="0" width="' + BOX + '" height="' + BOX
  + '" preserveAspectRatio="xMidYMid slice" clip-path="url(#aboutAvatarClip)"/>\n'
  + '      </svg>\n'
  + '      <h2 class="ovl__title">' + esc(ABOUT.name) + ' <span>' + esc(ABOUT.en) + '</span></h2>\n'
  + '      <p class="ovl__tagline">' + esc(ABOUT.tagline) + '</p>\n'
  + '      <section class="ovl__sec">\n        <h2>教育背景</h2>\n        <ul>\n' + edu + '\n        </ul>\n      </section>\n'
  + '      <section class="ovl__sec">\n        <h2>工作与实习经历</h2>\n' + jobs + '\n      </section>\n'
  + '      <section class="ovl__sec">\n        <h2>技能与语言</h2>\n        <ul>\n' + skills + '\n        </ul>\n      </section>\n'
  + '    </div>\n'
  + '  </div>\n'
  + '  </div>\n'
  + '</div>';
}

// 覆盖层的开关逻辑（每个页面注入一份）
function aboutJS() {
  return `
(function () {
  'use strict';
  var ovl = document.getElementById('ovlAbout');
  if (!ovl) return;
  function open() {
    clearTimeout(ovl.__hideTimer);
    ovl.hidden = false;
    document.body.classList.add('about-open', 'about-active');   // active：右侧链接随 ✕ 交叉淡入
    /* 顶栏高度跟随导航当前状态（滚动收缩时同步为 56/48） */
    var bar = ovl.querySelector('.ovl__bar');
    var nav = document.querySelector('.nav');
    if (bar && nav) bar.classList.toggle('is-scrolled', nav.classList.contains('is-scrolled'));
    /* 同步刷布局确立初始态，0 帧延迟立即起跳 */
    void ovl.offsetWidth;
    ovl.classList.add('is-open');
    var x = ovl.querySelector('[data-close]');
    if (x) x.focus && x.focus();
  }
  // #about 直链进入（尾注入口）：hash 变化即开
  window.addEventListener('hashchange', function () { if (location.hash === '#about') open(); });

  function close() {
    if (!ovl.classList.contains('is-open') && ovl.hidden) return;
    if (location.hash === '#about') history.replaceState(null, '', location.pathname + location.search);   // 幂等：已关闭不重复
    ovl.classList.remove('is-open');
    document.body.classList.remove('about-active');   // 第 0ms：右侧链接立即开始淡回
    clearTimeout(ovl.__hideTimer);
    ovl.__hideTimer = setTimeout(function () {
      if (ovl.classList.contains('is-open')) return;
      ovl.hidden = true;                            // 与下一行同一渲染帧执行，0 毫秒空窗不闪
      document.body.classList.remove('about-open'); // logo 交棒零断档
      var bar = ovl.querySelector('.ovl__bar');
      if (bar) bar.classList.remove('is-scrolled');   // 等彻底隐藏后再摘除，杜绝淡出途中跳回 68px
    }, 240);
  }

  // 开启入口：导航里的 /About，以及各页手写的 [data-open-about]
  document.querySelectorAll('[data-open-about]').forEach(function (a) {
    a.addEventListener('click', function (e) { e.preventDefault(); open(); });
  });

  // 关闭：自己的 ✕、Esc、点击卡片以外的区域
  ovl.querySelectorAll('[data-close]').forEach(function (b) {
    b.addEventListener('click', function (e) { e.preventDefault(); close(); });
  });
  ovl.addEventListener('click', function (e) {
    if (!e.target.closest('.ovl__card')) close();
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && !ovl.hidden) close();
  });

  // 支持直接带 #about 打开（例如从 /about 重定向回首页时）
  if (window.location.hash === '#about') open();
})();
`;
}

// 组装成一段，注入到页面的 </body> 前
function aboutSnippet() {
  return '\n<!-- ===== About 覆盖层（浮在当前页上，不跳转） ===== -->\n'
    + '<style>' + aboutCSS() + '</style>\n'
    + aboutBody()
    + '\n<script>' + aboutJS() + '</' + 'script>\n';
}

// 把 About 覆盖层注入 /work（幂等）
function syncWorkAbout() {
  const P = path.join(WORK, 'index.html');
  if (!fs.existsSync(P)) return;
  let s = fs.readFileSync(P, 'utf8');
  // 先拆掉旧的注入块（幂等，方便改版后重灌）
  // 双标记截取：只替换 About 覆盖层本身，其后内容（含页脚/脚本）一律保留
  const MARK = '<!-- ===== About 覆盖层（浮在当前页上，不跳转） ===== -->';
  const END_MARK = '<!-- ===== /About 覆盖层 ===== -->';
  const i = s.indexOf(MARK);
  if (i >= 0) {
    const k = s.indexOf(END_MARK, i);
    if (k >= 0) {
      s = s.slice(0, i).trimEnd() + '\n' + s.slice(k + END_MARK.length).trimStart();
    } else {
      const j = s.indexOf('</' + 'script>', i);
      if (j >= 0) s = s.slice(0, i).trimEnd() + '\n' + s.slice(j + 9).trimStart();
    }
  }
  if (!s.includes('</body>')) { console.warn('⚠ work 页没有 </body>'); return; }
  fs.writeFileSync(P, s.replace('</body>', aboutSnippet() + '\n</body>'));
  console.log('✔ work：注入 About 覆盖层');

  // 同一份片段落盘，给 /Project 页面构建时复用（源头仍只有 build.js 这一处）
  fs.writeFileSync(path.join(ROOT, 'components', '_about-snippet.html'), aboutSnippet());
  console.log('✔ components/_about-snippet.html（About 片段，供 /Project 复用）');
}


// ---- 右栏文字（手写，可随意改）----
const INTRO = {
  name: '蔡芳瑜',
  lines: [
    'B2B 内容营销 · 从流量到线索',
    '擅长内容策略、跨渠道营销执行与销售赋能',
    '3年+新媒体运营多边形战士',
    '2年+海外内容营销',
    '从策略判断到成片交付与数据复盘',
  ],
  tags: '○懂业务  ○做内容  ○带增长  ○高审美  ○强执行',
};

fs.mkdirSync(COMPONENTS, { recursive: true });
fs.mkdirSync(ASSETS, { recursive: true });

// ============ 资源去重 ============
const written = new Map();
function guessFontExt(buf) {
  const m = buf.slice(0, 4).toString('latin1');
  if (m === 'wOF2') return 'woff2';
  if (m === 'wOFF') return 'woff';
  if (m === 'OTTO') return 'otf';
  if (buf[0] === 0 && buf[1] === 1) return 'ttf';
  return 'bin';
}
function saveAsset(mime, b64) {
  const buf = Buffer.from(b64, 'base64');
  const hash = crypto.createHash('sha256').update(buf).digest('hex').slice(0, 16);
  const ext = mime.startsWith('image/') ? mime.split('/')[1].replace('svg+xml', 'svg').replace('jpeg', 'jpg') : guessFontExt(buf);
  const name = `${hash}.${ext}`;
  if (!written.has(name)) { fs.writeFileSync(path.join(ASSETS, name), buf); written.set(name, buf.length); }
  return 'assets/' + name;
}
const externalize = (html) => html.replace(/data:([^;]+);base64,([A-Za-z0-9+/=]+)/g, (m, mime, b64) => saveAsset(mime.trim(), b64));

// ============ 拼贴组件 ============
function buildCollage(page) {
  const raw = fs.readFileSync(path.join(SRC, page.file), 'utf8');
  const fontCss = (raw.match(/@font-face\s*\{[\s\S]*?\}/g) || []).join('\n  ').replace(/url\(assets\//g, 'url(../assets/');

  const start = raw.indexOf('<div class="canvas">') + '<div class="canvas">'.length;
  const end = raw.lastIndexOf('</div>', raw.indexOf('</body>'));
  let inner = raw.slice(start, end);

  inner = externalize(inner).replace(/src="assets\//g, 'src="../assets/');

  // 1) 抽出铺满画布的背景图（当页面背景用），并从拼贴里删掉，避免双层叠加
  let bgSrc = null;
  inner = inner.replace(/<img [^>]*src="([^"]+)"[^>]*style="([^"]*)"[^>]*>/g, (tag, src, style) => {
    if (bgSrc) return tag;
    const wm = /width:([\d.]+)px/.exec(style);
    const hm = /height:([\d.]+)px/.exec(style);
    if (!wm || !hm) return tag;
    if (parseFloat(wm[1]) >= page.w * 0.9 && parseFloat(hm[1]) >= page.h * 0.9) {
      bgSrc = src.replace(/^\.\.\//, '');
      return '';
    }
    return tag;
  });

  // 2) 去掉右栏（星芒图 + 中文介绍）→ 改由 index.html 手写
  const starSrc = ((inner.match(/<img [^>]*src="([^"]*0717e879a03c9a46[^"]*)"/) || [])[1] || '').replace(/^\.\.\//, '') || null;
  inner = inner.replace(/<img [^>]*0717e879a03c9a46[^>]*>/g, '');
  inner = inner.replace(/<div [^>]*data-font-hash="YACkoCjjZNk_0"[^>]*>[\s\S]*?<\/div>/g, '');
  inner = inner.replace(/<div [^>]*background-color:rgb\(255, 255, 255\)[^>]*><\/div>/g, '');
  inner = inner.replace(/<[^>]*style="[^"]*left:([\d.]+)px[^"]*"[^>]*>/g, (tag, v) => parseFloat(v) >= CROP ? '' : tag);

  // 坐标 px → %，字号/行高 px → cqw（用 (^|;) 前缀，避免 height 误伤 line-height）
  const conv = (st, prop, base, unit, digits) => st.replace(
    new RegExp('(^|;)\\s*' + prop + ':([\\d.]+)px', 'g'),
    (m, pre, v) => pre + prop + ':' + (v / base * 100).toFixed(digits) + unit
  );
  inner = inner.replace(/style="([^"]*)"/g, (m, st) => {
    let s = st;
    s = conv(s, 'left', CROP, '%', 3);
    s = conv(s, 'top', page.h, '%', 3);
    s = conv(s, 'width', CROP, '%', 3);
    s = conv(s, 'height', page.h, '%', 3);
    s = conv(s, 'font-size', CROP, 'cqw', 4);
    s = conv(s, 'line-height', CROP, 'cqw', 4);
    return 'style="' + s + '"';
  });
  inner = inner.replace(/<img(?![^>]*loading=)/g, '<img loading="lazy" decoding="async"');

  fs.writeFileSync(path.join(COMPONENTS, 'collage.html'), `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<title>拼贴</title>
<style>
  html,body{margin:0;padding:0;height:100%;overflow:hidden;background:transparent}
  .collage{position:relative;width:100%;height:100%;container-type:inline-size}
  /* 选中文字底色：与主页一致（青柠底 + 深绿字） */
  ::selection{background:#DBF8AA;color:#1b6e44}
  ::-moz-selection{background:#DBF8AA;color:#1b6e44}
  ${fontCss}
</style>
</head>
<body id="top">
<div class="collage">
${inner}
</div>
</body>
</html>
`);
  return {
    starSrc,
    // 背景图给根目录的 index.html 用，去掉 ../ 前缀
    heroBg: bgSrc || null,
  };
}

// ============ 项目区：手写响应式布局（图归图、字归字） ============
function esc(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function buildProjectSection() {
  const raw = fs.readFileSync(path.join(SRC, PROJECT_FILE), 'utf8');
  const start = raw.indexOf('<div class="canvas">') + '<div class="canvas">'.length;
  const end = raw.lastIndexOf('</div>', raw.indexOf('</body>'));
  const inner = raw.slice(start, end);

  const rectOf = (st) => ({
    l: parseFloat((/left:(-?[\d.]+)px/.exec(st) || [0, 0])[1]),
    t: parseFloat((/top:(-?[\d.]+)px/.exec(st) || [0, 0])[1]),
    w: parseFloat((/width:([\d.]+)px/.exec(st) || [0, 0])[1]),
    h: parseFloat((/height:([\d.]+)px/.exec(st) || [0, 0])[1]),
  });
  const area = (i) => i.w * i.h;

  // 图片元素（含 dataURI）
  const imgs = [...inner.matchAll(/<img [^>]*>/g)].map(m => {
    const tag = m[0];
    return {
      src: (/src="([^"]+)"/.exec(tag) || [])[1] || '',
      alt: (/alt="([^"]*)"/.exec(tag) || [])[1] || '',
      ...rectOf((/style="([^"]*)"/.exec(tag) || [])[1] || ''),
    };
  }).filter(i => i.src);

  // 文字元素
  const texts = [...inner.matchAll(/<div[^>]*data-font-hash[^>]*style="([^"]*)"[^>]*>([\s\S]*?)<\/div>/g)].map(m => ({
    fs: parseFloat((/font-size:([\d.]+)px/.exec(m[1]) || [0, 0])[1]),
    ...rectOf(m[1]),
    text: m[2].replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, '').trim(),
  })).filter(t => t.text);

  // 铺满画布的那张 = 背景图（拿去做区块底色，不当条目）
  const bgImg = imgs.find(i => i.w >= PROJECT_W * 0.9 && i.h >= PROJECT_H * 0.9) || null;
  const content = imgs.filter(i => i !== bgImg);

  // 分类：大标题（左上最大图）、星芒（右侧大图）、序号（小图）
  const byArea = [...content].sort((a, b) => area(b) - area(a));
  const title = byArea.find(i => i.t < PROJECT_H * 0.35 && i.l < PROJECT_W * 0.65) || null;
  const rest = content.filter(i => i !== title);
  let star = null;
  if (rest.length) {
    star = rest.reduce((best, i) =>
      (i.l > PROJECT_W * 0.55 && area(i) > area(best) ? i : best), rest[0]);
    if (!(star.l > PROJECT_W * 0.55)) star = null;
  }
  // 序号按「行 → 列」排，和条目标题一一对应（避免相邻坐标猜错）
  const nums = rest.filter(i => i !== star && i.w < 160)
                   .sort((a, b) => Math.round(a.t / 200) - Math.round(b.t / 200) || a.l - b.l);

  const heads = texts.filter(t => t.fs >= 30).sort((a, b) => a.t - b.t || a.l - b.l);
  const bodies = texts.filter(t => t.fs < 30);

  const items = heads.map((h, idx) => {
    const num = nums[idx] || null;
    const lines = bodies
      .filter(b => Math.abs(b.l - h.l) < 170 && b.t > h.t && b.t < h.t + 230)
      .sort((a, b) => a.t - b.t)
      .map(b => b.text);
    return { head: h.text, num, lines };
  });

  const out = ['<div class="proj">'];
  if (title) out.push('  <img class="proj__title" src="' + externalize(title.src) + '" alt="' + esc(title.alt) + '">');

  /* 04 暂时不写详情页，直接去作品墙 */
  const PROJECT_HREFS = ['/project/01-content-growth/', '/project/02-omnichannel-growth/',
    '/project/03-sales-enablement/', '/work/', '/project/05-lilie-education/', '/project/06-traditional-media/'];

  out.push('  <ol class="proj__list">');
  items.forEach((it, i) => {
    out.push('    <li>');
    out.push('      <a class="proj__item" href="' + (PROJECT_HREFS[i] || '#projects') + '">');
    if (it.num) out.push('      <img class="proj__num" src="' + externalize(it.num.src) + '" alt="">');
    out.push('      <div class="proj__body">');
    out.push('        <h3 class="proj__head">' + esc(it.head) + '</h3>');
    it.lines.forEach(l => out.push('        <p class="proj__line">' + esc(l) + '</p>'));
    out.push('      </div>');
    out.push('      </a>');
    out.push('    </li>');
  });
  out.push('  </ol>');
  if (star) out.push('  <img class="proj__star" src="' + externalize(star.src) + '" alt="">');
  out.push('</div>');
  return { html: out.join('\n'), bgSrc: bgImg ? externalize(bgImg.src) : null };
}

// ============ 手写页 ============
const INDEX = `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${SITE.title}</title>
<meta name="description" content="${SITE.description}">
<meta property="og:title" content="${SITE.title}">
<meta property="og:description" content="${SITE.description}">
<meta property="og:type" content="website">
<link rel="canonical" href="https://fangyu.cyou/">
<meta property="og:url" content="https://fangyu.cyou/">
<!-- 分享图：与作品墙共用素材站的拼贴封面（绝对地址，避免相对路径抓不到） -->
<meta property="og:image" content="https://cdn.assets.new.tg/assets/og-cover.jpg">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="936">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${SITE.title}">
<meta name="twitter:image" content="https://cdn.assets.new.tg/assets/og-cover.jpg">
<meta name="theme-color" content="${SITE.bgColor}">
<link rel="stylesheet" href="/assets/fonts/fonts.css">
<style>
  /* ============ 基础 ============ */
  * { box-sizing: border-box; margin: 0; padding: 0; }
  /* 根滚动容器：不设 height，让 html 自然高度随内容滚动；横向裁切用 clip（不产生内滚容器） */
  body {
    min-height: 100%;
    background: ${SITE.bgColor} url(__BG__) center / cover no-repeat fixed;
    color: #111827;
    font: 16px/1.6 "Plus Jakarta Sans", "Noto Sans SC", -apple-system, BlinkMacSystemFont,
          "Segoe UI", Roboto, "PingFang SC", "Microsoft YaHei", sans-serif;
    overflow-x: clip;
    -webkit-font-smoothing: antialiased;
  }
  a { color: inherit; }
  img { max-width: 100%; }

  /* 选中文字底色：与作品墙一致（青柠底 + 深绿字） */
  ::selection { background: #DBF8AA; color: #1b6e44; }
  ::-moz-selection { background: #DBF8AA; color: #1b6e44; }

  /* ============ 导航：顶部通栏（参考 code(5)：无底、左字标 + 右 DM Mono 链接） ============ */
  html { scrollbar-gutter: stable; scroll-behavior: smooth; }
  .nav { position: fixed; top: 0; left: 0; right: 0; z-index: 20;
         display: flex; justify-content: space-between; align-items: center;
         /* 内容限宽居中（同 Gemini 顶栏）：视口够宽时两侧自动撑到 1180，不够则保底 48 */
         height: 68px; padding: 0 max(48px, calc((100% - 1180px) / 2));
         transition: height .28s cubic-bezier(.22, 1, .36, 1), background .3s ease, box-shadow .3s ease; }
/* 往下滑以后：高度收缩 + 透明玻璃底（底色做淡 .46，靠更强的虚化出玻璃感） */
.nav.is-scrolled { height: 56px; background: rgba(255,255,255,.46);
-webkit-backdrop-filter: blur(26px) saturate(1.6);
backdrop-filter: blur(26px) saturate(1.6);
box-shadow: 0 1px 0 rgba(20, 48, 31, .12); }
  .nav__logo { font-size: 19px; font-weight: 700; letter-spacing: .01em;
               color: #111827; text-decoration: none;
               transition: color .25s ease; }
  .nav__logo:hover { color: #1b6e44; }
  .nav__logo em { font-style: italic; font-weight: 400; color: #25965D; }
  .nav__links { display: flex; gap: 30px; align-items: center; }

/* About 打开时：真 Logo 瞬间交棒给同坐标克隆，右侧链接与目录工具条柔和隐去不留重影 */
.nav__logo { line-height: 1.2; }
.nav__links { transition: opacity .22s ease; }
body.about-open .nav__logo { visibility: hidden; }
body.about-active .nav__links,
body.about-active .ptoc { opacity: 0; pointer-events: none; }
  /* 字体跟随本项目（作品墙）：Plus Jakarta Sans + Noto Sans SC */
  .nav__logo, .nav__links a { font-family: "Plus Jakarta Sans", "Noto Sans SC", -apple-system, BlinkMacSystemFont,
                                  "Segoe UI", Roboto, "PingFang SC", "Microsoft YaHei", sans-serif; }
  .nav__links a { font-size: 15px; line-height: 1.2; letter-spacing: .1em;
                  color: rgba(17, 24, 39, .78); text-decoration: none; position: relative;
                  transition: color .25s ease, letter-spacing .3s ease; }
  /* 下划线用伪元素画，避免 padding 把文字顶偏、破坏与左边的对齐 */
  .nav__links a::after { content: ""; position: absolute; left: 0; right: 0; bottom: -5px; height: 1px;
                         background: transparent; transition: background .25s ease; }
  .nav__links a:hover { color: #1b6e44; letter-spacing: .16em; }
  .nav__links a:hover::after { background: #25965D; }

  /* ============ Hero：左拼贴 + 右介绍 ============ */
  .hero { display: flex; align-items: center; justify-content: center;
          gap: clamp(12px, 2vw, 32px); max-width: 1360px; margin: 0 auto;
          min-height: 100vh; min-height: 100svh;
          padding: clamp(60px, 7vh, 84px) 48px clamp(20px, 3vh, 36px); }
  /* 按视口可用高度封顶，并用负左边距抵消拼贴画布左侧约 10% 的透明留白，使左右墨迹真正对称 */
  .hero__collage { flex: 0 0 auto;
                   width: min(56%, calc(100vh - 96px), 700px);
                   width: min(56%, calc(100svh - 96px), 700px);
                   margin-left: clamp(-70px, -5.4%, -44px); min-width: 0; }
  .collage-frame { position: relative; width: 100%; aspect-ratio: 1080 / 1081; overflow: hidden; }
  .collage-frame iframe { position: absolute; inset: 0; width: 100%; height: 100%; border: 0; display: block; }

  /* 右栏收缩到实际文字宽度（不再 flex:1 吞掉右侧数百像素空白），让整组真正居中、星芒也对准文字正上方 */
  .hero__intro { flex: 0 1 auto; width: max-content; max-width: min(420px, 44%); min-width: 0; padding-left: 0; }
  /* 星芒：随视口高度自适应缩放，居中在介绍文字上方 */
  .hero__intro .star { display: block; width: clamp(148px, 21vh, 210px);
                       margin: clamp(-36px, -4vh, -22px) auto clamp(6px, 1.2vh, 14px); }
  .hero__intro h1 { font-size: clamp(28px, min(2.6vw, 4.4vh), 40px); line-height: 1.22;
                    font-weight: 700; color: #111827; margin-bottom: clamp(10px, 1.5vh, 16px); }
  .hero__intro p { font-size: clamp(13.5px, min(1.1vw, 1.95vh), 17px); line-height: 1.55;
                   color: #4B5563; margin-bottom: clamp(6px, 1.1vh, 11px); }
  .hero__intro .tags { font-size: clamp(12.5px, min(1vw, 1.75vh), 15px); color: #6B7280;
                       margin-top: clamp(10px, 1.5vh, 15px); margin-bottom: 0; }
  /* 眉题 / 分隔线 / Experience 横条 */
  .hero__eyebrow { font-family: Georgia, "Times New Roman", serif; font-style: italic;
                   font-size: clamp(13.5px, 1.05vw, 15.5px); letter-spacing: .015em;
                   color: #4d3f47; margin: 0 0 clamp(6px, 1vh, 10px); }
  .hero__rule { width: 46px; height: 1px; background: rgba(20, 48, 31, .3);
                margin: clamp(8px, 1.3vh, 13px) 0 clamp(10px, 1.5vh, 16px); }
  .hero__exp { margin-top: clamp(12px, 2vh, 20px); padding-top: clamp(10px, 1.5vh, 15px);
               border-top: 1px solid rgba(20, 48, 31, .18);
               display: grid; grid-template-columns: repeat(2, minmax(0, auto));
               gap: clamp(4px, 0.8vh, 8px) 32px;
               justify-content: start; align-items: baseline;
               font-size: clamp(12px, min(1vw, 1.7vh), 14px); color: rgba(20, 48, 31, .85); }
  .hero__exp .lab { grid-column: 1 / -1; font-family: Georgia, "Times New Roman", serif; font-style: italic;
                    letter-spacing: .05em; color: #4d3f47; }

/* ============ 尾注 Colophon（位于绿底区末尾） ============ */
/* 同 Gemini 原代码：限宽居中 + flex 两端（放不下时自动换行）；分隔线随容器收窄 */
.colophon { max-width: 1180px; margin: 0 auto;
            padding: 34px 40px 54px;
            border-top: 1px solid rgba(20, 48, 31, .14);
            display: flex; justify-content: space-between; align-items: flex-end;
            gap: 24px; flex-wrap: wrap; color: #14301f; }
.colophon__quote { font-family: Georgia, "Times New Roman", serif; font-style: italic;
                  font-size: clamp(18px, 1.65vw, 23px); color: #163623; line-height: 1.35; margin-bottom: 10px; }
.colophon__links { display: flex; flex-wrap: wrap; gap: 18px; font-size: 13.5px; }
.colophon__links a { color: rgba(20, 48, 31, .76); text-decoration: none;
                     border-bottom: 1px solid rgba(20, 48, 31, .22); padding-bottom: 1px;
                     transition: color .2s ease, border-color .2s ease; }
.colophon__links a:hover { color: #1b6e44; border-bottom-color: #1b6e44; }
.colophon__meta { text-align: right; font-size: 12.5px; color: rgba(20, 48, 31, .62); line-height: 1.7; }
.colophon__meta a { color: inherit; }
.colophon__top { display: inline-block; margin-left: 12px; color: #1b6e44;
               text-decoration: none; font-weight: 600; }
.colophon__top:hover { text-decoration: underline; }
@media (max-width: 900px) {
  .colophon { padding: 28px 22px 92px; flex-direction: column; align-items: flex-start; }
  .colophon__meta { text-align: left; }
}

/* ============ 项目区 + Work 区：共用一张连续背景 ============ */
/* 两段各自 background-size:cover 时，同一张图在两段里缩放/对位不同，拼接处会露出一道“拼贴缝”。
   现在把背景提到外层容器，两段只留透明底，接缝消失。换色/换图仍只需改这一张。

   上面再叠一层「纸张纹理」：256 中性灰无缝贴图，mix-blend-mode: soft-light，
   只加触感、不动品牌色（柔光对中间调几乎不改变色相）。 */
.bgstack {
  position: relative;
  border-radius: 28px 28px 0 0;   /* hero ↔ 项目区交界的大圆角 */
  overflow: clip;
  box-shadow: 0 -6px 28px rgba(20, 48, 31, .05);
  background:
    linear-gradient(180deg, rgba(242, 245, 243, .28) 0%, rgba(236, 242, 239, .20) 100%),  /* 全段薄雾（对齐参考稿）：整体调浅绿色、交界柔和过渡 */
    #b7d5c2 url(__PROJBG__) center top / cover no-repeat;
}
.bgstack::before {
  content: "";
  position: absolute; inset: 0; z-index: 0;
  background: url("/assets/paper-texture.png") repeat;
  background-size: 120px 120px;
  mix-blend-mode: soft-light;
  pointer-events: none;
}
.bgstack > * { position: relative; z-index: 1; }
.projects, .work { background: transparent; color: #14301f; padding: 96px 48px 120px; }
/* 项目区与 Work 之间的绿色空档：桌面/窄屏统一收窄到 104px（原桌面 120+96=216px） */
.projects { padding-bottom: 52px; }
.work { padding-top: 36px; padding-bottom: 72px; }
  .work__inner { max-width: 820px; margin: 0 auto; text-align: center; }
  /* 斜体眉题（Work 区顶部，与 Selected Archive 语境） */
  .work__eyebrow { font-family: Georgia, "Times New Roman", serif; font-style: italic;
                font-size: 15.5px; letter-spacing: .04em; color: rgba(56, 43, 51, .68); margin-bottom: -8px;
                position: relative; z-index: 2; }   /* 浮于 iframe 之上：选字不被劫持 */
  /* 方案 A：绿底透上来，文件夹居中（不加卡片） */
  /* 注意：不要盖透明点击层——会挡住 iframe 里文件夹自身的 hover 展开 */
  .work__frame { display: flex; justify-content: center; padding: 0;
                 position: relative; z-index: 1; margin-top: -26px; }   /* 轻微贴近 eyebrow；eyebrow 已浮于其上，不会误触 */
  /* 常显小字（无胶囊），hover 时变绿；负边距贴向文件夹底部留白 */
  .work__hint { display: inline-block; margin-top: 12px; font-size: 12.5px; letter-spacing: .12em;
                position: relative; z-index: 2;   /* 浮于 iframe 之上，选/点不被劫持 */
                color: rgba(20, 48, 31, .55); text-decoration: none;
                transition: color .25s ease, letter-spacing .3s ease; }
  .work__hint:hover { color: #1b6e44; letter-spacing: .16em; }
  /* 比文件夹本身略大，留出它自带的内边距，避免四边被裁 */
  .work__frame iframe { display: block; width: 640px; height: 560px; border: 0; background: transparent; }
  @media (max-width: 700px) {
    /* 小屏整体缩放（除以 px 才得到无单位比例），避免横向溢出 */
    .work__frame iframe { zoom: calc((100vw - 40px) / 640px); }
  }
  .projects__head { max-width: 1240px; margin: 0 auto 44px; }
  .projects__head h2 { font-size: clamp(28px, 3vw, 44px); font-weight: 700; letter-spacing: -.03em; margin-bottom: 10px; }
  .projects__head p { color: rgba(20, 48, 31, .66); font-size: 15px; }
  .projects__list { max-width: 1240px; margin: 0 auto; display: flex; flex-direction: column; gap: 72px; }
  /* 项目条目：手写响应式（图归图、字归字） */
  .proj { position: relative; max-width: 1240px; margin: 0 auto; }
  /* 标题跟背景同基准（都按视口宽度缩放），避免宽屏下比例脱节 */
  .proj__title { display: block; width: min(35.8vw, 520px); margin: 8px 0 44px; }
  /* 列表：收缩到内容宽度再整体居中（文字仍左对齐，同自我介绍的处理） */
  .proj__list { list-style: none; margin: 0 auto; padding: 0; width: min(1100px, 100%);
                display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 40px 44px; }
/* 序号在左，标题正文在右；档案卡感：顶部细分隔线，hover 上浮 + 线/标题变绿 */
.proj__item { display: flex; align-items: flex-start; gap: 18px; text-decoration: none; color: inherit;
border-top: 1px solid rgba(20, 48, 31, .16); padding: 18px 6px 6px 0;
transition: transform .3s cubic-bezier(.2,.7,.3,1), border-color .3s ease, color .25s ease; }
.proj__item:hover { transform: translateY(-2px); border-top-color: #25965D; }
.proj__item:hover .proj__head { color: #1b6e44; }
  .proj__num { width: 34px; height: auto; flex: none; margin-top: 4px; }
  .proj__body { min-width: 0; }
  .proj__head { font-size: clamp(17px, 1.5vw, 24px); font-weight: 700; letter-spacing: -.01em;
                margin: 0 0 12px; color: #14301f; }
  .proj__line { margin: 0 0 4px; font-size: clamp(12.5px, 1.05vw, 15px); color: rgba(20, 48, 31, .72); }
  /* 星芒：右下角装饰（避开条目文字） */
  .proj__star { display: block; position: absolute; right: 0; bottom: -6%; width: 21%; max-width: 270px;
                pointer-events: none; opacity: .9; }

  /* ============ 窄屏 ============ */
  @media (max-width: 900px) {
    /* 滚动吸附（仅手机宽度生效）：吸附点=首屏顶与绿底区起点（背景变色缝）；work 不设点，长列表里不被打断 */
    html { scroll-snap-type: y proximity; }
    .hero, .bgstack { scroll-snap-align: start; }
    .nav { height: 56px; padding: 0 max(22px, calc((100% - 1180px) / 2)); }
    .nav.is-scrolled { height: 48px; }
    .nav__links { gap: 16px; }
    .nav__links a { font-size: 12.5px; letter-spacing: .08em; }
    /* 项目区窄屏：单列堆叠 */
    .proj__list { grid-template-columns: minmax(0, 1fr); gap: 30px; }
    .proj__title { width: min(62vw, 320px); margin: 4px 0 32px; }
    .proj__star { position: static; display: block; width: 44%; max-width: 240px; margin: 24px 0 0 auto; }
    .work { padding: 36px 22px 72px; }
    .work__frame { margin-top: -16px; }
    .work__hint { margin-top: 10px; }

    /* 窄屏通栏：hero 去掉左右内边距，拼贴左右顶到屏幕边 */
    .hero { flex-direction: column; align-items: stretch; gap: 30px; padding: 104px 0 40px; }
    .hero__collage { flex: none; width: 100%; margin-left: 0; }
    /* 介绍区：收缩到文字宽度再居中 → 左对齐的文字看起来也是居中的 */
    .hero__intro { padding: 0 22px; width: max-content; max-width: 92%; margin: 0 auto; text-align: left; }
    /* 星芒：固定尺寸，往上压 */
    .hero__intro .star { display: block; width: 200px; margin: -52px auto 12px; }
    .hero__intro h1, .hero__intro p { text-align: left; }
  }
/* 关于我页的关闭按钮（复用导航链接的观感） */
.nav__close { font-family: "Plus Jakarta Sans", "Noto Sans SC", -apple-system, BlinkMacSystemFont,
              "Segoe UI", Roboto, "PingFang SC", "Microsoft YaHei", sans-serif;
              font-size: 15px; line-height: 1.2; letter-spacing: .1em;
              color: rgba(17, 24, 39, .78); background: none; border: 0; padding: 0;
              cursor: pointer; transition: color .25s ease; }
.nav__close:hover { color: #1b6e44; }
</style>
<script type="application/ld+json">
{
  "@context": "https://schema.org",
  "@type": "ProfilePage",
  "url": "https://fangyu.cyou/",
  "name": "蔡芳瑜 · 作品集",
  "mainEntity": {
    "@type": "Person",
    "name": "蔡芳瑜",
    "alternateName": "Faye Cai",
    "url": "https://fangyu.cyou/",
    "image": "https://fangyu.cyou/assets/about-avatar.webp",
    "jobTitle": "B2B Content Marketing & Growth Specialist",
    "description": "B2B 内容营销 / 新媒体运营 / 视觉叙事",
    "knowsAbout": [
      "B2B Content Marketing",
      "Omnichannel Growth",
      "Sales Enablement",
      "Video Production",
      "Technical SEO"
    ]
  }
}
</script>
</head>
<body id="top">

  <header class="nav">
    <a class="nav__logo" href="#top">Faye <em>Cai</em></a>
    <nav class="nav__links" aria-label="主导航" id="navLinks"></nav>
  </header>

  <main>
  <section class="hero">
    <!-- 左：内嵌拼贴（黑盒） -->
    <section class="hero__collage" aria-label="个人拼贴">
      <div class="collage-frame">
        <iframe src="components/collage.html" title="拼贴画布" loading="lazy"></iframe>
      </div>
    </section>

    <!-- 右：手写介绍 -->
    <aside class="hero__intro">
      <img class="star" src="__STAR__" alt="">
      <p class="hero__eyebrow">Faye Cai · Portfolio</p>
      <h1>${INTRO.name}</h1>
      ${INTRO.lines.map((l, i) => '      <p>' + l + '</p>' + (i === 0 ? '\n      <div class="hero__rule"></div>' : '')).join('\n      ')}
      <p class="tags">${INTRO.tags}</p>
      <div class="hero__exp"><span class="lab">Experience</span><span>Cyagen 赛业生物</span><span>Lilie IELTS</span><span>广东广播电视台</span><span>南都大数据研究院</span></div>
    </aside>
  </section>

<!-- 项目区：往下滑到达；导航的「项目」锚到这里 -->
<div class="bgstack">
<section id="projects" class="projects">
__PROJECT__
</section>

<!-- /Work：文件夹页（自包含，iframe 内嵌） -->
<section id="work" class="work">
<div class="work__inner">
<p class="work__eyebrow">Selected Archive · 2023–2026</p>
<div class="work__frame">
<iframe src="components/_folder-frame.html" title="Work" loading="lazy" scrolling="no"></iframe>
</div>
<a class="work__hint" href="work/" target="_blank" rel="noopener">点击查看我的所有作品 ↗</a>
</div>
</section>

<!-- ============ 尾注 Colophon（置于绿底区内，与上方背景连续） ============ -->
<footer class="colophon" aria-label="页脚信息">
  <div>
    <p class="colophon__quote">Turning complex B2B ideas into stories worth watching.</p>
    <nav class="colophon__links">
      <a href="/project/">Project 案例 ↗</a>
      <a href="/work/">Work 作品集 ↗</a>
      <a href="#about" data-open-about role="button">About 完整履历</a>
    </nav>
  </div>
  <div class="colophon__meta">
    <div>© 2026 Faye Cai · 蔡芳瑜　<a class="colophon__top" href="#top">Back to top ↑</a></div>
    <div>B2B Content Marketing · Video Production · Growth</div>
  </div>
</footer>
</div>
</main>

<script>
  (function () {
    'use strict';

${NAV_JS(NAV, false)}

    // /Work：点击文件夹跳转。
    // 不用盖透明层（会挡住 iframe 里的 hover 展开），改成在 iframe 内部挂一个
    // 只监听、不拦截的 click —— hover 行为完全不受影响。
    var workFrame = document.querySelector('.work__frame iframe');
    if (workFrame) {
      workFrame.addEventListener('load', function () {
        try {
          var d = workFrame.contentDocument || workFrame.contentWindow.document;
          d.addEventListener('click', function () {
            window.open('work/', '_blank', 'noopener');
          });
        } catch (e) { /* 跨域时静默失败 */ }
      });
    }

    // 往下滑以后，导航加透明玻璃底（首屏不加）
    var navEl = document.querySelector('.nav');
    function onScroll() {
      var y = window.scrollY || document.documentElement.scrollTop;
      navEl.classList.toggle('is-scrolled', y > window.innerHeight * .5);
    }
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();

    // Back to top：平滑回顶（同 Gemini）
    var topBackLink = document.querySelector('.colophon__top');
    if (topBackLink) {
      topBackLink.addEventListener('click', function (e) {
        e.preventDefault();
        window.scrollTo({ top: 0, behavior: 'smooth' });
      });
    }
  })();
  </script>

${aboutSnippet()}
</body>
</html>
`;

// ============ 执行 ============
const { starSrc, heroBg } = buildCollage({ file: 'raw-landscape.html', w: 1920, h: 1081 });

// 把背景纹理转成灰度版，给项目区混合模式换色用（失败则退回原图）
let graySrc = heroBg;
if (heroBg) {
  try {
    const out = path.join(ASSETS, 'texture-gray.jpg');
    execSync('python "' + path.join(ROOT, 'tools', 'make-gray-texture.py') + '" "'
      + path.join(ROOT, heroBg) + '" "' + out + '"', { stdio: 'ignore' });
    graySrc = 'assets/texture-gray.jpg';
    console.log('✔ assets/texture-gray.jpg（灰度纹理）');
  } catch (e) {
    console.warn('⚠ 灰度纹理生成失败，沿用原图:', e.message);
  }
}
// /Work：文件夹页自带米色 body 背景，内嵌会变成两层。
// 生成一个「透明底 + 禁止滚动」的副本给 iframe 用（原文件保留不动）。
try {
  const rawFolder = fs.readFileSync(path.join(COMPONENTS, 'folder-work.html'), 'utf8');
  // 只隐藏滚动条，不要 overflow:hidden（会把文件夹下半截裁掉）
  const override = '<style>html,body{background:transparent!important;padding:12px 20px 16px!important}'
    + 'body{justify-content:flex-start!important}'
    + 'html{scrollbar-width:none!important}body::-webkit-scrollbar{display:none!important}</style>';
  let frameHtml = rawFolder.includes('</head>')
    ? rawFolder.replace('</head>', override + '\n</head>')
    : override + rawFolder;
  // 去掉它自带的「点击固定展开」脚本：只保留 CSS 的 :hover 展开，
  // 点击统一交给外层的跳转监听（否则会出现"点一次展开、再点一次收回"的死循环）。
  frameHtml = frameHtml.replace(/<script>[\s\S]*?<\/script>/g, '');
  fs.writeFileSync(path.join(COMPONENTS, '_folder-frame.html'), frameHtml);
  console.log('✔ components/_folder-frame.html（透明底 + 无滚动条）');
} catch (e) { console.warn('⚠ Work 组件处理失败:', e.message); }

const { html: projectSection, bgSrc: projectBg } = buildProjectSection();
console.log('✔ 项目区（手写响应式，背景: ' + (projectBg || '无') + '）');
const index = INDEX
  .replace(/__STAR__/g, starSrc || '')
  .replace(/__BG__/g, heroBg || '')
  .replace(/__GRAY__/g, graySrc || '')
  .replace(/__PROJECT__/g, projectSection)
  .replace(/__PROJBG__/g, projectBg || '');
fs.writeFileSync(path.join(ROOT, 'index.html'), index);

// ============================================================
// MPA：/ 主页 + /work/ 作品墙 + /about/
// ============================================================
const WALL = path.join(ROOT, '..', 'portfolio-wall');
const WORK = path.join(ROOT, 'work');
const WORK_URL = 'work/';   // 相对路径，避免写死域名（换域名不用改代码）
// 注：/about 已改为「覆盖层」，随每个页面注入，不再有独立目录。

// ---- /Work：把作品墙搬进来并改造子路径 ----
function buildWall() {
  fs.mkdirSync(path.join(WORK, 'data'), { recursive: true });
  fs.mkdirSync(path.join(WORK, 'assets'), { recursive: true });

  // 素材（图片/PDF 走独立图床，这里只是本地兜底用的相对模式）
  fs.cpSync(path.join(WALL, 'assets'), path.join(WORK, 'assets'), { recursive: true });

  const copy = (f, t) => fs.copyFileSync(path.join(WALL, f), path.join(WORK, t));
  copy('styles.css', 'styles.css');
  copy('layout.js', 'layout.js');
  copy('app.js', 'app.js');
  copy('cyagen-icon.png', 'cyagen-icon.png');
  copy('data/videos.json', 'data/videos.json');

  // 只拷贝「被 videos.json 引用到的」抽帧（cover / 分镜 / 精选帧），
  // 源目录有上万个文件、两百多 MB，全拷没必要；以后改数据重跑 build.js 即可。
  const wallData = JSON.parse(fs.readFileSync(path.join(WALL, 'data', 'videos.json'), 'utf8'));
  const items = wallData.videos || wallData;
  const refs = new Set();
  items.forEach(v => {
    [v.thumb, v.orgLogo, v.pdf].filter(Boolean).forEach(p => refs.add(p));
    (v.storyboard || []).forEach(s => s.img && refs.add(s.img));
    (v.highlights || []).forEach(s => s.img && refs.add(s.img));
    (v.extraFrames || []).forEach(s => (s.img || s) && refs.add(s.img || s));
  });
  let copiedFrames = 0, missedFrames = 0;
  refs.forEach(rel => {
    const from = path.join(WALL, rel);
    const to = path.join(WORK, rel);
    if (!fs.existsSync(from)) { missedFrames++; return; }
    fs.mkdirSync(path.dirname(to), { recursive: true });
    fs.copyFileSync(from, to);
    copiedFrames++;
  });
  console.log(`✔ 抽帧：拷贝 ${copiedFrames} 个${missedFrames ? `，缺失 ${missedFrames} 个` : ''}`);

  // index.html：去掉 <base href="/">；og/twitter 图改到 /work/assets/
  let wIndex = fs.readFileSync(path.join(WALL, 'index.html'), 'utf8');
  wIndex = wIndex
    .replace('<base href="/">', '')
    // 幂等：仅把「站点根相对」的 OG 图改成 /work/ 前缀（已是 /work/ 或绝对地址的跳过，防 /work/work/）
    .replace(/(og:image|twitter:image)" content="\/(?!work\/)/g, '$1" content="/work/');
  fs.writeFileSync(path.join(WORK, 'index.html'), wIndex);

  // app.js：数据路径挂到 /work/；关闭详情回到 /work/ 而不是站点根
  let wApp = fs.readFileSync(path.join(WORK, 'app.js'), 'utf8');
  const before = wApp;
  wApp = wApp
    .replace("fetch('/data/videos.json'", "fetch('/work/data/videos.json'")
    .replace("history.pushState({}, '', '/')", "history.pushState({}, '', './')");
  if (wApp === before) console.warn('⚠ app.js 未按预期替换，请检查');
  fs.writeFileSync(path.join(WORK, 'app.js'), wApp);

  console.log('✔ work/index.html、styles.css、layout.js、app.js、assets/、data/videos.json');
}

// 深链接 fallback：作品墙是 SPA，详情页路径要回退到它自己的 index.html
// 缺斜杠的路径先补上（否则 SPA 路由认不出来）；About 是覆盖层，没有独立页
fs.writeFileSync(path.join(ROOT, '_redirects'),
  '/work        /work/           301\n'
  + '/about       /#about          302\n'
  + '\n/work/*  /work/index.html  200\n/video/*  /work/index.html  200\n');

// 墙已经并入本仓库，以后【直接在 canva-portfolio/work/ 里维护】（数据 videos.json、素材、页面）。
// 默认不再从 ../portfolio-wall 反向同步，避免把你在 work/ 里的改动覆盖掉。
// 确需整体重灌一次时：node build.js --sync-wall
const SYNC_WALL = process.argv.includes('--sync-wall');
if (SYNC_WALL) {
  buildWall();
} else {
  console.log('· 跳过 portfolio-wall 同步（墙以 work/ 为准；要整体重灌请加 --sync-wall）');
}
// About 改为全站覆盖层，不再生成独立页

// /work 是墙本体，About 覆盖层直接注入它（不随 --sync-wall 走）
syncWorkAbout();

// 去重：像素相同的媒体只留一份
let dedupLog = '';
try {
  dedupLog = execSync('python "' + path.join(ROOT, 'tools', 'dedupe.py') + '" "' + ROOT + '"',
    { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
} catch (e) { dedupLog = '⚠ 去重脚本未运行: ' + (e.message || e); }
console.log(dedupLog);

const total = [...written.entries()].reduce((a, [k, v]) => a + v, 0);
console.log('✔ components/collage.html（左栏黑盒）');
console.log('✔ index.html（星芒: ' + (starSrc || '无') + '）');
console.log(`✔ assets/ ${written.size} 个文件，${(total / 1024).toFixed(0)} KB`);
