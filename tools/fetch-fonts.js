/* 自托管字体：从 Google Fonts 拉 woff2（中文用 &text= 只取用到的字），生成 assets/fonts/fonts.css
 *
 * 取字范围 = 项目页源文件 + 首页 + /work + iframe 组件 + About 浮层片段，
 * 保证站点里出现的字都在子集内（否则会掉回系统字体，造成"两页字体不一样"）。
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const FONTS_DIR = path.join(ROOT, 'assets', 'fonts');
const SOURCES = [
  path.join(ROOT, 'src', 'projects'),
  path.join(ROOT, 'components'),
];
const FILES = [
  path.join(ROOT, 'index.html'),
  path.join(ROOT, 'work', 'index.html'),
  // 界面文案很多在 JS 里（筛选器、详情面板、About 文案、导航标签）
  path.join(ROOT, 'work', 'app.js'),
  path.join(ROOT, 'work', 'layout.js'),
  path.join(ROOT, 'build.js'),
];

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Safari/537.36';

function textOf(html) {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ');
}

function collectChars() {
  const set = new Set();
  const eat = (s) => { for (const ch of s) set.add(ch); };
  for (const dir of SOURCES) {
    if (!fs.existsSync(dir)) continue;
    for (const f of fs.readdirSync(dir)) {
      if (f.endsWith('.html')) eat(textOf(fs.readFileSync(path.join(dir, f), 'utf8')));
    }
  }
  for (const f of FILES) {
    if (fs.existsSync(f)) eat(textOf(fs.readFileSync(f, 'utf8')));
  }
  return [...set].join('');
}

async function download(url, dest) {
  const buf = Buffer.from(await (await fetch(url)).arrayBuffer());
  fs.writeFileSync(dest, buf);
  return buf.length;
}

/* 把长文本切成多段请求（Google 对 &text= 有长度限制），返回该字重的所有 @font-face 块 */
async function notoFaces(weight, text, key) {
  const CHUNK = 700;
  const chunks = [];
  for (let i = 0; i < text.length; i += CHUNK) chunks.push(text.slice(i, i + CHUNK));
  const blocks = new Map();
  for (const c of chunks) {
    const url = 'https://fonts.googleapis.com/css2?family=Noto+Sans+SC:wght@' + weight
      + '&text=' + encodeURIComponent(c) + '&display=swap';
    const res = await fetch(url, { headers: { 'User-Agent': UA } });
    if (!res.ok) throw new Error('HTTP ' + res.status + ' for Noto SC ' + weight);
    const css = await res.text();
    const re = /(@font-face\s*\{[\s\S]*?\})/g;
    let m;
    while ((m = re.exec(css))) blocks.set(m[1], true);
  }
  return [...blocks.keys()];
}

async function main() {
  fs.mkdirSync(FONTS_DIR, { recursive: true });
  // 清掉旧产物，避免残留
  for (const f of fs.readdirSync(FONTS_DIR)) fs.rmSync(path.join(FONTS_DIR, f));

  const text = collectChars();
  console.log('全站文本用到的不同字符数：' + text.length);

  let cssOut = '';

  /* —— 拉丁字体：Plus Jakarta Sans / Newsreader（按标签过滤 latin / latin-ext） —— */
  const latinSpecs = [
    { key: 'plus-jakarta-sans', q: 'family=Plus+Jakarta+Sans:ital,wght@0,400;0,500;0,600;0,700;1,400', keep: ['latin', 'latin-ext'] },
    { key: 'newsreader', q: 'family=Newsreader:ital,opsz,wght@0,6..72,400;0,6..72,600;1,6..72,400', keep: ['latin', 'latin-ext'] },
  ];
  for (const s of latinSpecs) {
    const url = 'https://fonts.googleapis.com/css2?' + s.q + '&display=swap';
    const res = await fetch(url, { headers: { 'User-Agent': UA } });
    if (!res.ok) throw new Error('HTTP ' + res.status + ' ' + url);
    const css = await res.text();
    const re = /(\/\*\s*([a-z0-9-]+)\s*\*\/\s*)?(@font-face\s*\{[\s\S]*?\})/g;
    let m, kept = 0;
    while ((m = re.exec(css))) {
      const label = m[2] || 'subset';
      if (s.keep && !s.keep.includes(label)) continue;
      const u = (m[3].match(/url\((https:\/\/fonts\.gstatic\.com\/[^)]+)\)\s*format\('woff2'\)/) || [])[1];
      if (!u) continue;
      const fname = s.key + '-' + require('crypto').createHash('sha1').update(u).digest('hex').slice(0, 10) + '.woff2';
      const dest = path.join(FONTS_DIR, fname);
      if (!fs.existsSync(dest)) await download(u, dest);
      cssOut += '/* ' + label + ' */\n' + m[3].replace(u, '../fonts/' + fname) + '\n\n';
      kept++;
    }
    console.log(`${s.key}: ${kept} 个 @font-face`);
  }

  /* —— 中文：Noto Sans SC，按字重分段取字 —— */
  for (const weight of [400, 500, 700]) {
    const faces = await notoFaces(weight, text, 'noto-sans-sc');
    for (const body of faces) {
      const u = (body.match(/url\((https:\/\/fonts\.gstatic\.com\/[^)]+)\)\s*format\('woff2'\)/) || [])[1];
      if (!u) continue;
      const fname = 'noto-sans-sc-' + require('crypto').createHash('sha1').update(u).digest('hex').slice(0, 10) + '.woff2';
      const dest = path.join(FONTS_DIR, fname);
      if (!fs.existsSync(dest)) await download(u, dest);
      cssOut += '/* noto-' + weight + ' */\n' + body.replace(u, '../fonts/' + fname) + '\n\n';
    }
    console.log(`noto-sans-sc w${weight}: ${faces.length} 个 @font-face`);
  }

  fs.writeFileSync(path.join(FONTS_DIR, 'fonts.css'), cssOut, 'utf8');
  const size = fs.readdirSync(FONTS_DIR).filter((f) => f.endsWith('.woff2'))
    .reduce((a, f) => a + fs.statSync(path.join(FONTS_DIR, f)).size, 0);
  console.log(`✔ assets/fonts/fonts.css（${Math.round(cssOut.length / 1024)} KB），woff2 合计 ${Math.round(size / 1024)} KB`);
}

main().catch((e) => { console.error(e); process.exit(1); });
