/* 生成 Cloudflare Pages 部署目录。
 *
 * 只搬线上真正需要的文件：
 *   - index.html / _redirects / assets / components
 *   - work/{index.html, styles.css, layout.js, app.js, data/videos.json}
 *
 * 不搬（理由）：
 *   - work/assets、work/YouTube_Frames_Cut_All：封面板、分镜、logo、pdf、预览图
 *     在线上一律走素材站 cdn.assets.new.tg（见 work/app.js 的 ASSET_BASE），
 *     本地这份只是调试用，37MB / 1800+ 文件，传上去纯属浪费。
 *   - tools / src / serve.js / build.js / .git / .wrangler：开发期文件。
 *
 * 用法：node tools/make-deploy.js
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const OUT = path.join(ROOT, 'deploy');

const FILES = [
  'index.html',
  '_headers',    // CF Pages 边缘缓存 + 安全头 + X-Robots-Tag（私密模式）
  'robots.txt',  // 公网搜索引擎/AI 语料爬虫默认 Disallow，社交卡片与审计 agent 显式放行
  '_redirects',
  'favicon.ico',   // 浏览器无 link 时的兜底请求路径
  path.join('work', 'index.html'),
  path.join('work', 'styles.css'),
  path.join('work', 'layout.js'),
  path.join('work', 'app.js'),
  // OG 分享图：放在站点里，/work/assets/og-cover.jpg 才是真图片（否则被 /work/* 兜底成 HTML）
  path.join('work', 'assets', 'og-cover.jpg')
];

/* 不搬的目录（相对项目根）：案例正文图已改由素材站 CDN 提供（pages.dev 自带域名有限速），
 * 本地 assets/projects 仅作调试源文件，不再打进主站部署包 */
const SKIP_DIRS = new Set([path.join('assets', 'projects')]);

const DIRS = [
  'assets',
  'components',
  path.join('work', 'data'),
  'functions',
  'project'
];

function rmrf(p) {
  fs.rmSync(p, { recursive: true, force: true });
}

function copyFile(from, to) {
  if (!fs.existsSync(from)) {
    console.warn('⚠ 跳过缺失文件:', path.relative(ROOT, from));
    return;
  }
  fs.mkdirSync(path.dirname(to), { recursive: true });
  fs.copyFileSync(from, to);
}

function copyDir(from, to) {
  if (!fs.existsSync(from)) {
    console.warn('⚠ 跳过缺失目录:', path.relative(ROOT, from));
    return;
  }
  fs.mkdirSync(to, { recursive: true });
  for (const name of fs.readdirSync(from)) {
    const s = path.join(from, name);
    const d = path.join(to, name);
    if (SKIP_DIRS.has(path.relative(ROOT, s))) continue;   // 线上不再随包的目录（见 SKIP_DIRS）
    if (fs.statSync(s).isDirectory()) copyDir(s, d);
    else copyFile(s, d);
  }
}

rmrf(OUT);
fs.mkdirSync(OUT, { recursive: true });

for (const f of FILES) copyFile(path.join(ROOT, f), path.join(OUT, f));
for (const d of DIRS) copyDir(path.join(ROOT, d), path.join(OUT, d));

// 统计
let n = 0;
let bytes = 0;
(function walk(p) {
  for (const name of fs.readdirSync(p)) {
    const s = path.join(p, name);
    if (fs.statSync(s).isDirectory()) walk(s);
    else { n++; bytes += fs.statSync(s).size; }
  }
})(OUT);

console.log(`✔ deploy/  ${n} 个文件，${(bytes / 1024 / 1024).toFixed(1)} MB`);
