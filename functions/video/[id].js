/* /video/<YouTube ID>：同样回退到作品墙页面，由前端解析出对应作品 */
export async function onRequest(context) {
  const url = new URL(context.request.url);
  const m = url.pathname.match(/^\/video\/([^/?#]+)\/?$/);
  const seg = m ? m[1] : '';
  const isId = !!seg && !seg.includes('.');
  if (!isId) return context.env.ASSETS.fetch(new Request(url.toString(), context.request));

  url.pathname = '/work/';
  return context.env.ASSETS.fetch(new Request(url.toString(), context.request));
}
