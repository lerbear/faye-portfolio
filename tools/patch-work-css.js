/* 清掉 /work 的侧栏样式，并加上快捷链接样式 */
const fs = require('fs');
const P = require('path').join(__dirname, '..', 'work', 'styles.css');
let css = fs.readFileSync(P, 'utf8');

// 1) 删掉所有含 .sidenav 的规则块
const before = css.length;
css = css.split('}').filter(block => !/\.sidenav/.test(block)).join('}');
if (css.length === before) console.warn('⚠ 没匹配到 .sidenav 规则');

// 2) app 不再是 flex 容器
css = css.replace('.app { display: flex; min-height: 100vh; }',
                  '.app { display: block; min-height: 100vh; }');

// 3) 追加快捷链接样式（沿用首页导航的视觉：字距 + 下划线 hover）
css += `
/* ── 标题右侧的快捷链接（普通文档流，滚动即消失） ── */
.hero__links {
  display: flex;
  align-items: center;
  gap: 26px;
  padding-bottom: 12px;
}
.hero__links a {
  font-family: "Plus Jakarta Sans", "Noto Sans SC", -apple-system, BlinkMacSystemFont,
               "Segoe UI", Roboto, "PingFang SC", "Microsoft YaHei", sans-serif;
  font-size: 15px;
  line-height: 1.2;
  letter-spacing: .1em;
  color: rgba(17, 24, 39, .72);
  text-decoration: none;
  position: relative;
  transition: color .25s ease, letter-spacing .3s ease;
}
.hero__links a::after {
  content: "";
  position: absolute; left: 0; right: 0; bottom: -5px; height: 1px;
  background: transparent;
  transition: background .25s ease;
}
.hero__links a:hover { color: #1b6e44; letter-spacing: .16em; }
.hero__links a:hover::after { background: #25965D; }

@media (max-width: 720px) {
  .hero__links { gap: 16px; padding-bottom: 6px; }
  .hero__links a { font-size: 12.5px; letter-spacing: .08em; }
}
`;
fs.writeFileSync(P, css);
console.log('✔ work/styles.css：去侧栏 + 加快捷链接');
