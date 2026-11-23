/* 一次性改造 /work：去掉左侧图标栏，把数量位换成右对齐快捷链接 */
const fs = require('fs');
const P = require('path').join(__dirname, '..', 'work', 'index.html');
let s = fs.readFileSync(P, 'utf8');

const before = s.length;
// 1) 删除整条左侧图标导航
s = s.replace(/  <!-- ── 左侧图标导航[\s\S]*?<\/aside>\n\n/, '');
if (s.length === before && s.includes('class="sidenav"')) {
  console.error('未匹配到侧栏块'); process.exit(1);
}
// 2) 数量 → 快捷链接（保留隐藏的数量节点，app.js 还在写它）
s = s.replace(
  '<div class="hero__count" id="resultCount"></div>',
  ['<nav class="hero__links" aria-label="快捷导航">',
   '          <a href="/">/home</a>',
   '          <a href="/#projects">/project</a>',
   '          <a href="/about/">/about</a>',
   '        </nav>',
   '        <span id="resultCount" hidden></span>'].join('\n')
);

fs.writeFileSync(P, s);
console.log('✔ work/index.html：去侧栏 + 加快捷链接');
