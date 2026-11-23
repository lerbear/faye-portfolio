/* 1) /work 快捷链接改小写  2) 注入新版 About 覆盖层（由 build.js 负责，这里只做文案） */
const fs = require('fs');
const P = require('path').join(__dirname, '..', 'work', 'index.html');
let s = fs.readFileSync(P, 'utf8');

const pairs = [
  ['<a href="/">/Home</a>', '<a href="/">/home</a>'],
  ['<a href="/#projects">/Project</a>', '<a href="/#projects">/project</a>'],
  ['<a href="#about" data-open-about role="button">/About</a>', '<a href="#about" data-open-about role="button">/about</a>'],
];
for (const [a, b] of pairs) {
  if (!s.includes(a)) { console.error('找不到：' + a); process.exit(1); }
  s = s.replace(a, b);
}
fs.writeFileSync(P, s);
console.log('✔ work 快捷链接改为小写');
