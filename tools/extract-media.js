/* 把案例 HTML 里的 base64 图片抽成真正的媒体文件：
 *   站点内： assets/projects/<slug>/<hash>.png   （页面用绝对路径 /assets/projects/...）
 *   素材站： _assets_publish/assets/projects/<slug>/... （以后推 assets 项目即可上图床）
 * 命名用内容哈希，重复执行结果稳定（幂等）。
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ROOT = path.join(__dirname, '..');
const SRC = path.join(ROOT, 'src', 'projects');
const SITE_DIR = path.join(ROOT, 'assets', 'projects');
const CDN_DIR = path.join(ROOT, '..', '_assets_publish', 'assets', 'projects');

const EXT = { png: 'png', jpeg: 'jpg', jpg: 'jpg', webp: 'webp', gif: 'gif', 'svg+xml': 'svg' };

function slugOf(f) { return f.replace(/\.html$/, '').replace(/^\d+-/, ''); }

function extract(file) {
  const p = path.join(SRC, file);
  if (!fs.existsSync(p)) return { changed: 0, bytes: 0 };
  const slug = slugOf(file);
  let html = fs.readFileSync(p, 'utf8');
  let changed = 0, bytes = 0;

  // 匹配 src="data:image/...;base64,xxx" 与 url("data:image/...")
  const re = /data:image\/(png|jpe?g|webp|gif|svg\+xml);base64,([A-Za-z0-9+/=\s]+)/gi;
  const seen = new Map();
  html = html.replace(re, (all, mime) => {
    const b64 = all.slice(all.indexOf('base64,') + 7).replace(/\s+/g, '');
    let buf;
    try { buf = Buffer.from(b64, 'base64'); } catch (e) { return all; }
    if (!buf.length) return all;
    const ext = EXT[String(mime).toLowerCase()] || 'png';
    const hash = crypto.createHash('sha1').update(buf).digest('hex').slice(0, 12);
    const name = `${hash}.${ext}`;
    if (!seen.has(name)) {
      for (const dir of [SITE_DIR, CDN_DIR]) {
        const d = path.join(dir, slug);
        fs.mkdirSync(d, { recursive: true });
        const out = path.join(d, name);
        if (!fs.existsSync(out)) fs.writeFileSync(out, buf);
      }
      seen.set(name, true);
      bytes += buf.length;
    }
    changed++;
    return `/assets/projects/${slug}/${name}`;
  });

  fs.writeFileSync(p, html, 'utf8');
  return { changed, bytes };
}

let totalFiles = 0, totalBytes = 0;
for (const f of fs.readdirSync(SRC).filter((x) => x.endsWith('.html'))) {
  const r = extract(f);
  totalFiles += r.changed;
  totalBytes += r.bytes;
  if (r.changed) console.log(`${f}: 抽出 ${r.changed} 张（新增 ${(r.bytes / 1024).toFixed(0)}KB）`);
}
console.log(`✔ base64 图片共 ${totalFiles} 处引用 → assets/projects/（新写入 ${(totalBytes / 1024 / 1024).toFixed(1)}MB），并已同步到 _assets_publish（待后续推 CDN）`);
