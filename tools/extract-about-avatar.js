/* 从 Canva 导出里抽出“关于我”的头像，落到 assets/（构建时也会跑） */
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
const src = path.join(root, 'src', 'raw-about.html');
const s = fs.readFileSync(src, 'utf8');

const m = s.match(/<img [^>]*src="data:image\/([a-zA-Z]+);base64,([A-Za-z0-9+/=]+)"/);
if (!m) { console.error('没找到 dataURI 图片'); process.exit(1); }
const ext = m[1] === 'jpeg' ? 'jpg' : m[1];
const buf = Buffer.from(m[2], 'base64');
const out = path.join(root, 'assets', 'about-avatar.' + ext);
fs.writeFileSync(out, buf);
console.log('✔ 头像 →', path.relative(root, out), buf.length, 'bytes');
