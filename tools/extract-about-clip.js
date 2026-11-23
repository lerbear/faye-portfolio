/* 取出关于我头像的裁切路径（不是正圆） */
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
const s = fs.readFileSync(path.join(root, 'src', 'raw-about.html'), 'utf8');
const m = s.match(/<clipPath id="ce-clip-0"><path d="([^"]+)"\/><\/clipPath>/);
if (!m) { console.error('没找到 clipPath'); process.exit(1); }
const d = m[1];
console.log('len', d.length);
fs.writeFileSync(path.join(root, 'assets', 'about-clip.svg'),
  '<svg xmlns="http://www.w3.org/2000/svg" width="0" height="0" style="position:absolute">\n'
  + '<defs><clipPath id="aboutAvatarClip" clipPathUnits="userSpaceOnUse"><path d="' + d + '"/></clipPath></defs>\n</svg>\n');
console.log('✔ assets/about-clip.svg');
