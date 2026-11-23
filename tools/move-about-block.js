/* 把 About 数据块挪到模板求值之前，避免 TDZ */
const fs = require('fs');
const path = require('path');
const P = path.join(__dirname, '..', 'build.js');
let s = fs.readFileSync(P, 'utf8');

const A = '// 头像的异形裁切路径';
const B = '// 深链接 fallback';
const i = s.indexOf(A), j = s.indexOf(B);
if (i < 0 || j < 0) { console.error('定位失败'); process.exit(1); }
const block = s.slice(i, j);
s = s.slice(0, i) + s.slice(j);

// 插到 INTRO 定义之前
const anchor = '// ---- 右栏文字（手写，可随意改）----';
const k = s.indexOf(anchor);
if (k < 0) { console.error('找不到插入锚点'); process.exit(1); }
s = s.slice(0, k) + block + '\n' + s.slice(k);

fs.writeFileSync(P, s);
console.log('✔ 已前移 About 数据块');
