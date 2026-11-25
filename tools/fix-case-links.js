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

/* 旧引用 → 真实作品 slug（依据 Notion 表里的 Content Type / Note 做的判断；
 * 表里查不到的（如 cyagen-talk-full、sfn-2025-visuals 等）保持回落 /work/ */
const MAP = {
  'ad-webinar-replay': 'humanized-tauopathy-hugo-webinar',   // AD 案例源 webinar（Notion：Webinar，HUGO-Tau 深度验证）
  'ad-whiteboard-animation': 'hugo-tau-3r-4r-ad-pathology',  // Notion 标记为 Whiteboard Animation 的 AD 主题
};

/* 已被上一轮回落成 /work/ 的链接：按按钮文字重新指准 */
const RETARGET = [
  { text: '观看回放', slug: MAP['ad-webinar-replay'] },
  { text: '观看白板动画', slug: MAP['ad-whiteboard-animation'] },
  // 行上下文写明「Cyagen Talk 完整版 / 11m·9m 切片」，库里母片只有这一部（AD/Tau 主题）
  { text: '观看完整成片', slug: 'humanized-tau-model-alzheimers' },
  { text: '11m 版', slug: 'humanized-tau-model-alzheimers' },
  { text: '9m 版', slug: 'humanized-tau-model-alzheimers' },
  // 行上下文直接引用了标题原文，库里一字不差的那条
  { text: '观看短片', slug: 'tau-isoform-humanized-mouse-model' },
];
function retargetByText(h, text, slug) {
  const re = /<a\b[^>]*href="\/work\/"[^>]*>([\s\S]{0,260}?)<\/a>/gi;
  return h.replace(re, (whole, inner) => {
    if (!inner.includes(text)) return whole;
    return whole.replace('href="/work/"', 'href="/work/' + slug + '"');
  });
}

/* 案例里的分类深链：老墙用 ?topic=…，现在的墙读 ?ctype=… */
const PARAM_FIX = [
  { from: '/work?topic=Facility+%26+SOP', to: '/work/?ctype=facility-sop' },
];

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

  for (const r of RETARGET) {
    const next = retargetByText(h, r.text, r.slug);
    if (next !== h) { fixedDead++; h = next; }
  }

  for (const x of PARAM_FIX) {
    if (h.includes(x.from)) { h = h.split(x.from).join(x.to); fixedDead++; }
  }

  if (h !== before) {
    fs.writeFileSync(p, h, 'utf8');
    fixedProjects++;
  }
}
console.log(`✔ 修正完成：${fixedProjects} 个文件被改写；死链回落 ${fixedDead} 处`);
