/* /work/<slug>、/work/<slug>/?t=秒 等深链：
   直接把请求交给静态的 work/index.html（页面加载后按 slug 自动打开对应作品）。
   Cloudflare Pages 的 _redirects 里 splat 改写在本项目不生效，所以用 Function 兜底路由。

   注意：只有「单段路径」才接管；/work/ 本身、以及
   /work/data/*、/work/assets/*、/work/*.css|js 这些真实静态资源必须放行，
   否则 JSON/JS 会被改写成页面 HTML，整面墙都渲染不出来。 */
export async function onRequest(context) {
  const url = new URL(context.request.url);
  const m = url.pathname.match(/^\/work\/([^/?#]+)\/?$/);
  const seg = m ? m[1] : '';
  // 只有像 slug 的单段路径才接管；/work/ 本身、/work/data|assets/*、*.css|js|png… 都放行
  const isSlug = !!seg && !seg.includes('.') && seg !== 'data' && seg !== 'assets';

  if (!isSlug) return context.env.ASSETS.fetch(new Request(url.toString(), context.request));

  // 目标是目录形式（/work/）：写 /work/index.html 会被 Pages 的清洁链接规则 308 跳走
  url.pathname = '/work/';
  return context.env.ASSETS.fetch(new Request(url.toString(), context.request));
}
