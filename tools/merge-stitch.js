/* Stitch 导出 → 合并：保留你改的文字，把被 Stitch 换成占位图的媒体从我们的存档里补回来。
 *
 * 用法：node tools/merge-stitch.js "<Stitch 导出的 code.html 路径>" [案例slug]
 *   - 不传 slug 时按文件名猜（含 01/02/03/05/06 的取前两位）
 *   - 输出：把合并结果写回 src/projects/<对应文件>，并打印恢复了哪几张图
 *
 * 对照规则：
 *   1. 新文件里 src 含 stitch-placeholder / labs-code/stitch 的图 → 视为丢失；
 *   2. 去旧文件里按 alt 精确匹配（忽略大小写/空白）；没有再按出现顺序对齐；
 *   3. 旧图 src 若也是占位符则跳过，并提示"参考里也没有"；
 *   4. 顺带报告：新文件比旧文件少了哪些图（Stitch 里可能整张删掉了）。
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const MAP = {
  '01': '01-content-growth.html',
  '02': '02-omnichannel-growth.html',
  '03': '03-sales-enablement.html',
  '04': null, // 暂无正文
  '05': '05-lilie-education.html',
  '06': '06-traditional-media.html',
};

const isPlaceholder = (src) => /stitch-placeholder|labs-code\/stitch/i.test(src || '');
const attr = (tag, name) => {
  const m = tag.match(new RegExp(name + '="([^"]*)"', 'i'));
  return m ? m[1] : '';
};
const imgTags = (html) => [...html.matchAll(/<img[^>]*>/gi)].map((m) => m[0]);

function pickSlug(argv2, file) {
  if (argv2 && MAP[argv2]) return argv2;
  const m = path.basename(file).match(/(0[1-6])/);
  return m ? m[1] : null;
}

function main() {
  const file = process.argv[2];
  if (!file) { console.log('用法: node tools/merge-stitch.js "<导出文件>" [01..06]'); return; }
  const slug = pickSlug(process.argv[3], file);
  const srcFile = slug && MAP[slug];
  if (!srcFile) { console.log('无法确定案例编号，请第二个参数传 01~06'); return; }

  const refPath = path.join(ROOT, 'src', 'projects', srcFile);
  let html = fs.readFileSync(file, 'utf8');
  const refHtml = fs.existsSync(refPath) ? fs.readFileSync(refPath, 'utf8') : '';

  const refImgs = imgTags(refHtml);
  const refByAlt = {};
  refImgs.forEach((t) => { const a = attr(t, 'alt').trim().toLowerCase(); if (a) refByAlt[a] = t; });

  let restored = 0, noRef = 0;
  const norm = (s) => s.trim().toLowerCase();

  // 新文件里的占位图（按出现顺序）与参考图（按出现顺序）
  const newTags = [...html.matchAll(/<img[^>]*>/gi)].map((m) => m[0]);
  const phIdx = [];
  newTags.forEach((t, i) => { if (isPlaceholder(attr(t, 'src'))) phIdx.push(i); });

  // 能一一对齐就按位置对齐（最稳）；数量不等时，多出来的再用 alt 匹配
  const align = new Array(newTags.length).fill(null);
  if (phIdx.length === refImgs.length) {
    phIdx.forEach((ni, k) => { align[ni] = refImgs[k]; });
  } else {
    const pool = [...refImgs];
    phIdx.forEach((ni) => {
      const alt = attr(newTags[ni], 'alt');
      let k = alt ? pool.findIndex((t) => norm(attr(t, 'alt')) === norm(alt)) : -1;
      if (k < 0) k = 0;                       // 没 alt：顺序取下一张
      align[ni] = pool.splice(k, 1)[0] || null;
    });
  }

  let out = '';
  let last = 0;
  let imgNo = 0;
  for (const m of html.matchAll(/<img[^>]*>/gi)) {
    out += html.slice(last, m.index);
    let tag = m[0];
    const refTag = align[imgNo++];
    if (refTag) {
      const refSrc = attr(refTag, 'src');
      if (!isPlaceholder(refSrc)) {
        restored++;
        console.log(`  恢复封面: ${attr(refTag, 'alt').slice(0, 40)} → ${refSrc.slice(0, 70)}`);
        tag = tag.replace(/src="[^"]*"/i, `src="${refSrc}"`);
      } else { noRef++; }
    }
    out += tag;
    last = m.index + m[0].length;
  }
  out += html.slice(last);
  html = out;

  // 数量差异提示
  const newCount = (html.match(/<img\b/gi) || []).length;
  const refCount = refImgs.length;
  if (newCount < refCount) console.log(`⚠️ 新文件比参考少 ${refCount - newCount} 张图（Stitch 里可能被删了），需要你确认`);

  fs.writeFileSync(refPath, html, 'utf8');
  console.log(`✔ 合并完成 → src/projects/${srcFile}（恢复 ${restored} 张${noRef ? `，${noRef} 张参考里也没有` : ''}）`);
}

main();
