#!/usr/bin/env node
/** 本地预览：node serve.js [端口]，然后打开 http://127.0.0.1:8080 */
const http = require('http');
const fs = require('fs');
const path = require('path');

const root = __dirname;
const port = Number(process.argv[2] || process.env.PORT || 8080);
const types = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2', '.woff': 'font/woff', '.otf': 'font/otf', '.ttf': 'font/ttf',
  '.pdf': 'application/pdf',   // 少了它，iframe 里的 PDF 会被当成 octet-stream 直接下载
  '.ico': 'image/x-icon',
};

http.createServer((req, res) => {
  const urlPath = decodeURIComponent((req.url || '/').split('?')[0]);
  // /work 补成 /work/（SPA 路由靠目录形式才认）
  if (urlPath === '/work') {
    res.writeHead(301, { Location: '/work/' });
    return res.end();
  }
  // About 现在是「覆盖层」，不是独立页，直接落到首页并打开它
  if (urlPath === '/about' || urlPath === '/about/') {
    res.writeHead(302, { Location: '/#about' });
    return res.end();
  }
  let file = path.normalize(path.join(root, urlPath));
  if (!file.startsWith(root)) { res.writeHead(403); return res.end('forbidden'); }
  if (urlPath === '/' || fs.existsSync(file) && fs.statSync(file).isDirectory()) {
    file = path.join(file, 'index.html');
  }
  fs.readFile(file, (err, data) => {
    // SPA fallback：/work/* 、/video/* 都回退到 work/index.html（和线上 _redirects 一致）
    if (err && (urlPath === '/work' || urlPath.startsWith('/work/') || urlPath.startsWith('/video/'))) {
      file = path.join(root, 'work', 'index.html');
      return fs.readFile(file, (e2, d2) => {
        if (e2) { res.writeHead(404); return res.end('404'); }
        res.writeHead(200, { 'content-type': types['.html'], 'Cache-Control': 'no-store' });
        res.end(d2);
      });
    }
    if (err) { res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' }); return res.end('404'); }
    // 本地开发：禁用缓存，改了立刻生效
    res.writeHead(200, {
      'content-type': types[path.extname(file).toLowerCase()] || 'application/octet-stream',
      'Cache-Control': 'no-store',
    });
    res.end(data);
  });
}).listen(port, '127.0.0.1', () => console.log(`预览地址: http://127.0.0.1:${port}/`));
