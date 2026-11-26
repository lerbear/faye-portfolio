/* 把 /Project 案例页导成「单文件 HTML」：CSS/JS 全部内联，方便丢进 Stitch 这类工具里改文字。
 * 图片保持链接：CDN 的绝对地址原样保留；站内 /assets/... 改写成公开站点绝对地址（可直接打开）。
 * 用法：node tools/make-singlefile.js   → 输出 singlefile/project-<slug>.html
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const SRC = path.join(ROOT, 'project');
const OUT = path.join(ROOT, 'singlefile');
const SITE = 'https://faye-portfolio-5lw.pages.dev';

fs.mkdirSync(OUT, { recursive: true });

function inlineCss(css, fileLabel) {
  // 字体等相对路径 → 站点绝对路径（单文件里仍按链接加载）
  return css.replace(/url\(\s*['"]?\.\.\/(fonts\/[^'")]+)['"]?\s*\)/gi, (m, p) => `url(${SITE}/assets/${p})`);
}

for (const slug of fs.readdirSync(SRC)) {
  const dir = path.join(SRC, slug);
  if (!fs.statSync(dir).isDirectory()) continue;
  const file = path.join(dir, 'index.html');
  if (!fs.existsSync(file)) continue;

  let html = fs.readFileSync(file, 'utf8');
  const used = [];

  // 1) 外链样式表 → 内联 <style>
  html = html.replace(/<link[^>]*rel=["']stylesheet["'][^>]*href=["']([^"']+)["'][^>]*>\s*/gi, (whole, href) => {
    const local = path.join(ROOT, href.replace(/^\//, '').split('?')[0]);
    if (!fs.existsSync(local)) { console.log(`  ! 找不到样式 ${href}`); return whole; }
    used.push(href);
    return `<style>\n${inlineCss(fs.readFileSync(local, 'utf8'), href)}\n</style>\n`;
  });

  // 2) 外链脚本 → 内联
  html = html.replace(/<script[^>]*src=["']([^"']+)["'][^>]*><\/script>\s*/gi, (whole, src) => {
    const local = path.join(ROOT, src.replace(/^\//, '').split('?')[0]);
    if (!fs.existsSync(local)) { console.log(`  ! 找不到脚本 ${src}`); return whole; }
    used.push(src);
    return `<script>\n${fs.readFileSync(local, 'utf8')}\n</script>`;
  });

  // 3) 站内资源 → 公开绝对地址（图片等保持链接）
  html = html.split(`src="/assets/`).join(`src="${SITE}/assets/`);
  html = html.split(`href="/assets/`).join(`href="${SITE}/assets/`);

  const outFile = path.join(OUT, `project-${slug}.html`);
  fs.writeFileSync(outFile, html, 'utf8');
  console.log(`✔ project-${slug}.html  ${(fs.statSync(outFile).size / 1024).toFixed(0)}KB  内联:${used.length} 个外链`);
}

/* —— 只要中间正文（去掉 hero/书签栏/页脚等外壳）的版本 —— */
function extractPanel(html) {
  const open = html.match(/<section class="ppanel[^"]*"[^>]*>/);
  if (!open) return '';
  const start = open.index + open[0].length;
  const re = /<\/?section\b[^>]*>/gi;
  re.lastIndex = start;
  let depth = 1, m;
  while ((m = re.exec(html))) {
    depth += m[0][1] === '/' ? -1 : 1;
    if (depth === 0) return html.slice(start, m.index);
  }
  return html.slice(start);
}

for (const f of fs.readdirSync(OUT).filter((x) => /^project-.*\.html$/.test(x))) {
  const full = fs.readFileSync(path.join(OUT, f), 'utf8');
  const title = (full.match(/<title>([^<]+)<\/title>/) || [])[1] || f;
  const panel = extractPanel(full);
  if (!panel.trim()) { console.log(`- ${f} 是跳转壳，跳过正文版`); continue; }
  const styles = [...full.matchAll(/<style>[\s\S]*?<\/style>/g)].map((m) => m[0]).join('\n');
  // 外壳脚本（PAGE_JS，含 window.PTOC）不要；案例自身的脚本保留
  const scripts = [...full.matchAll(/<script>[\s\S]*?<\/script>/g)]
    .map((m) => m[0]).filter((s) => !s.includes('window.PTOC')).join('\n');

  const doc = `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title}</title>
<style>body{margin:0;background:#f3f5f4;-webkit-font-smoothing:antialiased}
.ppanel{display:block!important}</style>
${styles}
</head>
<body>
<div class="ppanel">
${panel}
</div>
${scripts}
</body>
</html>
`;
  const outFile = path.join(OUT, f.replace(/^project-/, 'content-'));
  fs.writeFileSync(outFile, doc, 'utf8');
  console.log(`✔ ${path.basename(outFile)}  ${(fs.statSync(outFile).size / 1024).toFixed(0)}KB（仅正文）`);
}
