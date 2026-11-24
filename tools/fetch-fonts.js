/* 自托管字体：从 Google Fonts 拉 woff2（中文用 &text= 只取用到的字），生成 assets/fonts/fonts.css */
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const FONTS_DIR = path.join(ROOT, 'assets', 'fonts');
const SOURCES = [path.join(ROOT, 'src', 'projects')];

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Safari/537.36';

function collectChars() {
  const set = new Set();
  for (const dir of SOURCES) {
    if (!fs.existsSync(dir)) continue;
    for (const f of fs.readdirSync(dir)) {
      if (!f.endsWith('.html')) continue;
      const html = fs.readFileSync(path.join(dir, f), 'utf8')
        .replace(/<script[\s\S]*?<\/script>/gi, ' ')
        .replace(/<style[\s\S]*?<\/style>/gi, ' ')
        .replace(/<[^>]+>/g, ' ');
      for (const ch of html) set.add(ch);
    }
  }
  return [...set].join('');
}

async function download(url, dest) {
  const buf = Buffer.from(await (await fetch(url)).arrayBuffer());
  fs.writeFileSync(dest, buf);
  return buf.length;
}

async function main() {
  fs.mkdirSync(FONTS_DIR, { recursive: true });
  const text = collectChars();
  console.log('项目页用到的不同字符数：' + text.length);

  const specs = [
    { key: 'plus-jakarta-sans', q: 'family=Plus+Jakarta+Sans:ital,wght@0,400;0,500;0,600;0,700;1,400', keep: ['latin', 'latin-ext'] },
    { key: 'newsreader', q: 'family=Newsreader:ital,opsz,wght@0,6..72,400;0,6..72,600;1,6..72,400', keep: ['latin', 'latin-ext'] },
    { key: 'noto-sans-sc', q: 'family=Noto+Sans+SC:wght@400;500;700&text=' + encodeURIComponent(text), keep: null },
  ];

  let cssOut = '';
  for (const s of specs) {
    const url = 'https://fonts.googleapis.com/css2?' + s.q + '&display=swap';
    const res = await fetch(url, { headers: { 'User-Agent': UA } });
    if (!res.ok) throw new Error('HTTP ' + res.status + ' ' + url);
    const css = await res.text();

    const blocks = [];
    const re = /(\/\*\s*([a-z0-9-]+)\s*\*\/\s*)?(@font-face\s*\{[\s\S]*?\})/g;
    let m;
    while ((m = re.exec(css))) blocks.push({ label: m[2] || 'subset', body: m[3] });

    let kept = 0;
    for (const b of blocks) {
      if (s.keep && !s.keep.includes(b.label)) continue;
      const u = (b.body.match(/url\((https:\/\/fonts\.gstatic\.com\/[^)]+)\)\s*format\('woff2'\)/) || [])[1];
      if (!u) continue;
      const fname = s.key + '-' + require('crypto').createHash('sha1').update(u).digest('hex').slice(0, 10) + '.woff2';
      const dest = path.join(FONTS_DIR, fname);
      if (!fs.existsSync(dest)) await download(u, dest);
      cssOut += '/* ' + b.label + ' */\n'
        + b.body.replace(u, '../fonts/' + fname) + '\n\n';
      kept++;
    }

    const size = fs.readdirSync(FONTS_DIR)
      .filter((f) => f.startsWith(s.key))
      .reduce((a, f) => a + fs.statSync(path.join(FONTS_DIR, f)).size, 0);
    console.log(`${s.key}: 保留 ${kept} 个 @font-face（共 ${blocks.length} 块，标签=${[...new Set(blocks.map(b=>b.label))].join(',')}），本地共 ${(size / 1024).toFixed(0)} KB`);
  }

  fs.writeFileSync(path.join(FONTS_DIR, 'fonts.css'), cssOut, 'utf8');
  console.log('已写出 assets/fonts/fonts.css（' + Math.round(cssOut.length / 1024) + ' KB）');
}

main().catch((e) => { console.error(e); process.exit(1); });
