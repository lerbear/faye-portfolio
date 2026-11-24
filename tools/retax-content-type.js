/* 一次性把本地 videos.json 的 Content Type 收敛成规范枚举（消灭 Video - * 兜底与同义词） */
const fs = require('fs');
const path = require('path');

const file = path.join(__dirname, '..', 'work', 'data', 'videos.json');
const vids = JSON.parse(fs.readFileSync(file, 'utf8'));

const CANON = ['Interview', 'Shorts', 'Product Showcase', 'Webinar', 'Brand Video',
  'Facility & SOP', 'Tutorial', 'Whiteboard Animation'];

// 规则：按前缀归类；例外：按 slug 指定
const RULES = [
  [/^Cyagen Talk$/, 'Interview'],
  [/^Q&A Series$/, 'Interview'],
  [/^Shorts - /, 'Shorts'],
  [/^Video - Clip$/, 'Interview'],
  [/^Video - (Brand Story|Disease Awareness|CSR|Partnership)$/, 'Brand Video'],
  [/^Video - Facility Tour$/, 'Facility & SOP'],
  [/^Video - (Webinar Clip|Teaser)$/, 'Webinar'],
  [/^Video - (Data Highlight|Promo Clip|Service Promo)$/, 'Product Showcase'],
];
const OVERRIDE = {
  'rddc-ai-genetic-disease-risk': 'Tutorial',        // RDDC 教程
  'rare-disease-data-center-rddc': 'Product Showcase',
  'douyin-gba-youth-gala-jianying': 'Shorts',       // 抖音短晚会
};

const changes = [];
for (const x of vids) {
  const from = x.contentType || '(空)';
  if (CANON.includes(from)) continue;
  let to = OVERRIDE[x.slug] || null;
  if (!to) {
    for (const [re, target] of RULES) { if (re.test(from)) { to = target; break; } }
  }
  if (!to) continue;   // 留空的文章/社媒图不动
  changes.push({ slug: x.slug, from, to });
  x.contentType = to;
}

fs.writeFileSync(file, JSON.stringify(vids, null, 2) + '\n', 'utf8');

console.log('共调整 ' + changes.length + ' 条：');
changes.forEach((c) => console.log('  ' + c.from.padEnd(24) + ' -> ' + c.to.padEnd(18) + c.slug));

const dist = {};
vids.forEach((x) => { const k = x.contentType || '(空)'; dist[k] = (dist[k] || 0) + 1; });
console.log('\n收敛后分布：');
Object.entries(dist).sort((a, b) => b[1] - a[1]).forEach(([k, n]) => console.log(String(n).padStart(4) + '  ' + k));
console.log('总数 ' + vids.length);
