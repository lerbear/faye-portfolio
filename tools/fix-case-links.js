/* 修正案例页里的站内链接：
 *   1. 「返回项目列表 (/projects)」→ /project/（文案同步）
 *   2. 指向不存在作品的 /work/<slug> → 暂时落到 /work/（避免点进去空白）
 * 映射表可手动补充：把某个旧 slug 指向真实存在的作品。
 */
const fs = require('fs');
const path = require('path');

const DIR = path.join(__dirname, '..', 'src', 'projects');
const vids = require(path.join(__dirname, '..', 'work', 'data', 'videos.json'));
const have = new Set(vids.map((v) => v.slug));

/* 需要时在此指定「旧引用 → 真实 slug」；未列出的死链统一回落到 /work/ */
const MAP = {};

let fixedProjects = 0, fixedDead = 0;
for (const f of fs.readdirSync(DIR).filter((x) => x.endsWith('.html'))) {
  const p = path.join(DIR, f);
  let h = fs.readFileSync(p, 'utf8');
  const before = h;

  // 1) /projects → /project/
  h = h.replace(/href="\/projects"/g, 'href="/project/"');
  h = h.replace(/\(\/projects\)/g, '(/project)');

  // 2) 死链处理
  h = h.replace(/href="\/work\/([a-z0-9-]+)"/gi, (all, slug) => {
    if (have.has(slug)) return all;
    if (MAP[slug] && have.has(MAP[slug])) return `href="/work/${MAP[slug]}"`;
    fixedDead++;
    return 'href="/work/"';
  });

  if (h !== before) {
    fs.writeFileSync(p, h, 'utf8');
    fixedProjects++;
  }
}
console.log(`✔ 修正完成：${fixedProjects} 个文件被改写；死链回落 ${fixedDead} 处`);
