/* 把 Canva“关于我”里的文字按 y 顺序导出来，方便排版 */
const fs = require('fs');
const path = require('path');
const s = fs.readFileSync(path.join(__dirname, '..', 'src', 'raw-about.html'), 'utf8');
const i = s.indexOf('<div class="canvas">');
const j = s.lastIndexOf('</div>', s.indexOf('</body>'));
const inner = s.substring(i, j);

const rows = [];
for (const m of inner.matchAll(/<div[^>]*data-font-hash[^>]*style="([^"]*)"[^>]*>([\s\S]*?)<\/div>/g)) {
  const txt = m[2].replace(/<br\s*\/?>/gi, ' ').replace(/<[^>]+>/g, '').trim();
  if (!txt) continue;
  const st = m[1];
  const t = parseFloat((/top:(-?[\d.]+)px/.exec(st) || [])[1] || 0);
  const fs2 = parseFloat((/font-size:([\d.]+)px/.exec(st) || [])[1] || 0);
  const l = parseFloat((/left:(-?[\d.]+)px/.exec(st) || [])[1] || 0);
  rows.push({ t, l, fs: fs2, txt });
}
rows.sort((a, b) => a.t - b.t || a.l - b.l);
console.log(rows.map(r => `${r.t}\t${r.fs}\t${r.txt}`).join('\n'));
