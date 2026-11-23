/* 一批小改动：work 去掉副标题、快捷链接小写；app.js 不再依赖 heroSub */
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');

// 1) work/index.html：删掉副标题；快捷链接改小写
let w = fs.readFileSync(path.join(ROOT, 'work', 'index.html'), 'utf8');
w = w.replace(/          <p class="hero__sub" id="heroSub">[^<]*<\/p>\n/, '');
w = w.split('/Home</a>').join('/home</a>');
w = w.split('/Project</a>').join('/project</a>');
w = w.split('/About</a>').join('/about</a>');
if (w.includes('id="heroSub"')) { console.error('副标题没删掉'); process.exit(1); }
if (/\/Home|\/Project|\/About/.test(w)) { console.error('快捷链接还有大写'); process.exit(1); }
fs.writeFileSync(path.join(ROOT, 'work', 'index.html'), w);
console.log('✔ work：去副标题 + 快捷链接小写');

// 2) work/app.js：heroSub 改成可选
let a = fs.readFileSync(path.join(ROOT, 'work', 'app.js'), 'utf8');
const before = '  el.heroSub.textContent = `· Fangyu(Faye) Cai · 作品展示墙`;';
const after = '  if (el.heroSub) el.heroSub.textContent = `· Fangyu(Faye) Cai · 作品展示墙`;';
if (!a.includes(before)) { console.error('app.js 目标行没找到'); process.exit(1); }
a = a.split(before).join(after);
if (!a.includes('if (el.heroSub)')) { console.error('app.js 没改到'); process.exit(1); }
fs.writeFileSync(path.join(ROOT, 'work', 'app.js'), a);
console.log('✔ app.js：heroSub 改为可选');

// 3) portfolio-wall 同步一份（防止以后 --sync-wall 回灌）
for (const f of ['index.html', 'app.js']) {
  const src = path.join(ROOT, 'work', f);
  const dst = path.join(ROOT, '..', 'portfolio-wall', f);
  if (fs.existsSync(dst)) { fs.copyFileSync(src, dst); console.log('· 同步 portfolio-wall/' + f); }
}
