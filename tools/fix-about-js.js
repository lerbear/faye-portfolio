/* 按行替换 aboutJS 的开合逻辑 */
const fs = require('fs');
const P = require('path').join(__dirname, '..', 'build.js');
const lines = fs.readFileSync(P, 'utf8').split('\n');

// 定位：
//   "  var nav = document.querySelector('.nav') ..." 起，到 "  ovl.addEventListener('click', function (e) { if (e.target === ovl) close(); });"
// 这两端之间的内容整段换掉
let s = -1, e = -1;
lines.forEach(function (l, i) {
  if (s < 0 && /var nav = document\.querySelector\('\.nav'\)/.test(l)) s = i;
  if (/ovl\.addEventListener\('click', function \(e\) \{ if \(e\.target === ovl\) close\(\); \}\);/.test(l)) e = i;
});
if (s < 0 || e < 0 || e <= s) { console.error('定位失败', s, e); process.exit(1); }

const repl = [
  '  function open() {',
  '    ovl.hidden = false;',
  '    document.body.classList.add(\'about-open\');',
  '    var x = ovl.querySelector(\'[data-close]\');',
  '    if (x) x.focus && x.focus();',
  '  }',
  '  function close() {',
  '    ovl.hidden = true;',
  '    document.body.classList.remove(\'about-open\');',
  '  }',
  '',
  '  // 开启入口：导航里的 /About，以及各页手写的 [data-open-about]',
  '  document.querySelectorAll(\'[data-open-about]\').forEach(function (a) {',
  '    a.addEventListener(\'click\', function (e) { e.preventDefault(); open(); });',
  '  });',
  '',
  '  // 关闭：自己的 ✕、Esc、点击卡片以外的区域',
  '  ovl.querySelectorAll(\'[data-close]\').forEach(function (b) {',
  '    b.addEventListener(\'click\', function (e) { e.preventDefault(); close(); });',
  '  });',
  '  ovl.addEventListener(\'click\', function (e) {',
  '    if (!e.target.closest(\'.ovl__card\')) close();',
  '  });'
];

lines.splice(s, e - s + 1, repl.join('\n'));
fs.writeFileSync(P, lines.join('\n'));
console.log('✔ aboutJS 开合逻辑已替换（行 ' + (s + 1) + '–' + (e + 1) + '）');
