/* 生成 Stitch 友好版：直接用案例源文件（Tailwind CDN + Chart.js CDN + Google Fonts，结构干净），
 * 只把图片改写成公开绝对地址。规避编译后 CSS（@layer/oklch/@property）和内联 Chart.js 带来的解析问题。
 * 用法：node tools/make-stitch.js  → singlefile/stitch-<slug>.html
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const SRC = path.join(ROOT, 'src', 'projects');
const OUT = path.join(ROOT, 'singlefile');
const SITE = 'https://faye-portfolio-5lw.pages.dev';

const MAP = {
  '01-content-growth': '01-content-growth.html',
  '02-omnichannel-growth': '02-omnichannel-growth.html',
  '03-sales-enablement': '03-sales-enablement.html',
  '05-lilie-education': '05-lilie-education.html',
  '06-traditional-media': '06-traditional-media.html',
};

fs.mkdirSync(OUT, { recursive: true });

for (const [slug, file] of Object.entries(MAP)) {
  const p = path.join(SRC, file);
  if (!fs.existsSync(p)) { console.log('- 缺少源文件 ' + file); continue; }
  let html = fs.readFileSync(p, 'utf8');

  // 站内资源 → 公开绝对地址
  html = html.split('src="/assets/').join(`src="${SITE}/assets/`);
  html = html.split('href="/assets/').join(`href="${SITE}/assets/`);
  // 本地预览用的相对路径也统一
  html = html.split('src="assets/').join(`src="${SITE}/assets/`);

  const outFile = path.join(OUT, `stitch-${slug}.html`);
  fs.writeFileSync(outFile, html, 'utf8');
  const imgs = (html.match(/<img\b/g) || []).length;
  const cdn = [...html.matchAll(/<script[^>]*src=["']([^"']+)["']/g)].map((m) => m[1]);
  console.log(`✔ stitch-${slug}.html  ${(fs.statSync(outFile).size / 1024).toFixed(0)}KB  图片${imgs}张  CDN脚本:${cdn.length}`);
}
console.log('\n提示：这些版本不含本站外壳（无页头页脚/目录栏），就是正文本身；Tailwind/Chart.js/字体都走 CDN 链接。');
