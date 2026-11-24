/* 给案例源文件的小节标题补锚点（幂等）
 * 规则：<h2>、文本以 “01.”/“1、” 之类编号开头 → 追加 class="js-sec" 与 id="sec-<slug>-<编号>"
 * 目录由 tools/build-projects.js 自动提取这些 .js-sec。
 */
const fs = require('fs');
const path = require('path');

const DIR = path.join(__dirname, '..', 'src', 'projects');
const files = process.argv.slice(2).filter(Boolean);
const targets = files.length ? files : fs.readdirSync(DIR).filter((f) => f.endsWith('.html'));
const slugOf = (f) => f.replace(/\.html$/, '').replace(/^\d+-/, '');

for (const f of targets) {
  const p = path.join(DIR, f);
  if (!fs.existsSync(p)) { console.log('跳过（不存在）' + f); continue; }
  const slug = slugOf(f);
  let html = fs.readFileSync(p, 'utf8');
  let n = 0;

  html = html.replace(/<h2\b([^>]*)>([\s\S]*?)<\/h2>/g, (whole, attrs, inner) => {
    if (/\bjs-sec\b/.test(attrs) || /\bid="/.test(attrs)) return whole;
    const text = inner.replace(/<[^>]+>/g, ' ').replace(/&[a-z]+;/g, ' ').replace(/\s+/g, ' ').trim();
    const num = (text.match(/^(\d{1,2})\s*[.、]/) || [])[1];
    if (!num) return whole;
    const attrs2 = /\bclass="/.test(attrs)
      ? attrs.replace(/class="([^"]*)"/, (m, c) => `class="${c} js-sec"`)
      : attrs + ' class="js-sec"';
    n++;
    return `<h2${attrs2} id="sec-${slug}-${num}">${inner}</h2>`;
  });

  fs.writeFileSync(p, html, 'utf8');
  console.log(`${f}: 新增 ${n} 个锚点`);
}
