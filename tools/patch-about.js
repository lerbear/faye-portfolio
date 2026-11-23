/* 用设计稿内容重写 /about/ 页（覆盖层风格） */
const fs = require('fs');
const P = require('path').join(__dirname, '..', 'build.js');
let s = fs.readFileSync(P, 'utf8');

const START = '// ---- /About：占位页';
const END = '// 深链接 fallback';
const i = s.indexOf(START), j = s.indexOf(END);
if (i < 0 || j < 0) { console.error('定位失败'); process.exit(1); }

const block = `// ---- /About：覆盖层风格（斜向渐变 + 毛玻璃），导航为 ✕ 关闭 ----
function buildAbout() {
  fs.mkdirSync(ABOUT, { recursive: true });
  const css = (INDEX.match(/<style>([\\s\\S]*?)<\\/style>/) || [])[1] || '';

  const jobs = [
    ['赛业生物科技 (Cyagen Biosciences)', '广州 · 2024.07 – 2025.11', '国际市场部视频运营专员', [
      '海外视频全链路制作：独立策划并制作面向全球市场的 B2B 生命科学视频，涵盖科普白板动画、产品操作教程、视频播客及活动宣发与 ZOOM / YouTube 直播统筹。',
      'YouTube 增长与数据追踪：执行频道日常 SEO 优化，配置 UTM 追踪链接以监测渠道流量，支持商业线索获取。',
      '精准线索获取与受众转化：统筹多场全球 Webinar，吸引来自 Genentech（基因泰克）、莫斯科国立大学等顶尖机构的决策人员观看；通过视觉节奏优化，使 46 分钟的网络研讨会实现 51.6% 的平均完播度，有效建立学术信任并沉淀高价值线索。',
      '跨团队营销与 CRM 协作：结合不同国家/地区社媒平台特性（LinkedIn / 韩国展会等），围绕业务目标制作展会视频及社媒视觉材料；负责视频渠道的 CRM 线索录入，实现视觉内容与整体营销策略的高效协同。'
    ]],
    ['Lilie IELTS', '远程兼职 · 2025.12 – 至今', '自由职业视频与网页内容维护', [
      '视频与双语字幕精校：负责长视频教育内容剪辑、画面视觉排版及双语字幕制作。',
      '网页内容维护：基于 WordPress 进行课程网页的内容更新。'
    ]],
    ['广东广播电视台 · 教育频道', '广州 · 2023.12 – 2024.03', '新媒体实习生', [
      '参与《2024 粤港澳台青年元宵晚会》新媒体宣发短视频的脚本策划、现场拍摄与后期剪辑，以及平台运营（抖音、视频号）。'
    ]],
    ['南方都市报 · 南都大数据研究院', '广州 · 2023.11 – 2023.12', '数据新闻视频实习生', [
      '负责新闻选题的资料搜索与核查，以及数据可视化短视频制作。'
    ]]
  ];

  const jobHtml = jobs.map(function (j) {
    return '        <div class="exp">\\n'
      + '          <div class="exp__head"><b>' + esc(j[0]) + '</b><time>' + esc(j[1]) + '</time></div>\\n'
      + '          <p class="exp__role">' + esc(j[2]) + '</p>\\n'
      + '          <ul class="exp__list">\\n'
      + j[3].map(function (t) { return '            <li>' + esc(t) + '</li>'; }).join('\\n')
      + '\\n          </ul>\\n        </div>';
  }).join('\\n');

  const html = \`<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>\${esc(SITE.title)} · About</title>
<meta name="description" content="\${esc(SITE.description)}">
<meta name="theme-color" content="\${SITE.bgColor}">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Noto+Sans+SC:wght@400;500;600;700&family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap" rel="stylesheet">
<style>\${css}

/* ===== About：覆盖层观感 ===== */
/* 斜向渐变：白（85%）→ 透明，压在站点纸纹之上 */
.about {
  position: relative;
  min-height: 100vh;
  padding: 148px 24px 110px;
  background: linear-gradient(135deg,
              rgba(255,255,255,.85) 0%,
              rgba(255,255,255,.62) 34%,
              rgba(255,255,255,.26) 66%,
              rgba(255,255,255,0) 100%);
  overflow: hidden;
}
.about::before {           /* 斜向光带，增加一点“玻璃反光” */
  content: "";
  position: absolute; inset: -12% -22%;
  pointer-events: none;
  background: linear-gradient(115deg,
              transparent 42%, rgba(255,255,255,.5) 50%, transparent 58%);
}
/* 毛玻璃面板 */
.about__panel {
  position: relative;
  max-width: 880px;
  margin: 0 auto;
  padding: 54px 56px 60px;
  border-radius: 28px;
  background: rgba(255,255,255,.52);
  -webkit-backdrop-filter: blur(26px) saturate(1.4);
  backdrop-filter: blur(26px) saturate(1.4);
  border: 1px solid rgba(255,255,255,.72);
  box-shadow: 0 30px 80px rgba(16, 60, 38, .16);
}
.about__avatar {
  width: 118px; height: 118px; border-radius: 50%;
  object-fit: cover; display: block; margin: 0 auto 22px;
  border: 3px solid rgba(255,255,255,.9);
  box-shadow: 0 12px 30px rgba(16, 60, 38, .18);
}
.about__panel h1 {
  font-size: clamp(26px, 3vw, 36px); font-weight: 700; letter-spacing: -.02em;
  color: #111827; text-align: center; margin: 0;
}
.about__panel h1 span { display: block; font-size: .5em; font-weight: 500;
  letter-spacing: .14em; color: #6B7280; margin-top: 6px; }
.about__tagline { text-align: center; color: #1b6e44; font-size: clamp(14px,1.4vw,17px);
  margin: 14px 0 0; letter-spacing: .04em; }
.about__sec { margin-top: 40px; }
.about__sec h2 {
  font-size: 12.5px; letter-spacing: .18em; text-transform: uppercase;
  color: rgba(20,48,31,.55); margin: 0 0 14px; padding-bottom: 8px;
  border-bottom: 1px solid rgba(20,48,31,.10); font-weight: 600;
}
.about__sec ul { list-style: none; margin: 0; padding: 0; }
.education li { margin-bottom: 6px; color: #374151; }
.education b { color: #111827; }
.exp { margin-bottom: 20px; }
.exp:last-child { margin-bottom: 0; }
.exp__head { display: flex; justify-content: space-between; align-items: baseline;
  gap: 14px; flex-wrap: wrap; }
.exp__head b { color: #111827; font-weight: 600; }
.exp__head time { color: #1b6e44; font-size: 13px; white-space: nowrap; }
.exp__role { color: #4B5563; margin: 4px 0 8px; font-size: 14.5px; }
.exp__list li { position: relative; padding-left: 16px; margin-bottom: 7px;
  color: #4B5563; font-size: 14.5px; line-height: 1.65; }
.exp__list li::before { content: "•"; position: absolute; left: 0; color: #25965D; }
.skills li { color: #4B5563; margin-bottom: 6px; font-size: 14.5px; }
.skills b { color: #111827; font-weight: 600; }
@media (max-width: 720px) {
  .about { padding: 118px 18px 80px; }
  .about__panel { padding: 34px 22px 40px; border-radius: 22px; }
  .exp__head { flex-direction: column; gap: 2px; }
}
</style>
</head>
<body>
  <header class="nav">
    <a class="nav__logo" href="/">Faye <em>Cai</em></a>
    <nav class="nav__links" id="navLinks" aria-label="主导航"></nav>
  </header>

  <main class="about">
    <div class="about__panel">
      <img class="about__avatar" src="assets/about-avatar.webp" alt="蔡芳瑜">
      <h1>蔡芳瑜 <span>FAYE CAI</span></h1>
      <p class="about__tagline">B2B 内容营销与海外视频增长</p>

      <section class="about__sec education">
        <h2>教育背景</h2>
        <ul>
          <li><b>华南农业大学</b>　2020.09 – 2024.06</li>
          <li>广播电视编导学士 &amp; 法学双学位</li>
          <li>绩点：4.07 / 5.00（专业排名：7 / 86，均分 90+）</li>
          <li>相关课程：媒介传播学 / 新媒体运营 / 电视广告制作 / 电视摄像 / 电视采访 / 法理学 / 商法 / 民法 / 国际经济法 / 合同法 / 司法文书写作</li>
        </ul>
      </section>

      <section class="about__sec">
        <h2>工作与实习经历</h2>
\${jobHtml}
      </section>

      <section class="about__sec skills">
        <h2>技能与语言</h2>
        <ul>
          <li><b>音视频制作</b>　Premiere Pro / After Effects / Capcut / DaVinci Resolve</li>
          <li><b>设计与网页</b>　Figma / Canva / WordPress（Gutenberg、Kadence Blocks）/ HTML · CSS · JS</li>
          <li><b>营销与数据</b>　YouTube SEO / Google Search Console · Analytics / UTM 追踪配置 / 线索录入 / CRM 操作</li>
          <li><b>语言能力</b>　普通话（母语）· 客家话（母语）· 英语（流利，CET-6）· 日语（基础）</li>
          <li><b>个人兴趣</b>　绘画</li>
        </ul>
      </section>
    </div>
  </main>
<script>
\${NAV_JS([], true)}
</script>
</body>
</html>
\`;
  fs.writeFileSync(path.join(ABOUT, 'index.html'), html);
  console.log('✔ about/index.html（覆盖层风格，含 ✕ 关闭）');
}

`;

s = s.slice(0, i) + block + '\n' + s.slice(j);
fs.writeFileSync(P, s);
console.log('✔ build.js：/about 已重写');
