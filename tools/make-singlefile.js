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
