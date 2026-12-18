export async function onRequest(context) {
  const url = new URL(context.request.url);
  const path = url.pathname.replace(/^\/api/, '');
  const target = 'https://arvan.golijoon68.workers.dev' + path + url.search;
  const resp = await fetch(target, {
    method: context.request.method,
    headers: { 'User-Agent': 'GOLIX-Proxy' }
  });
  const headers = new Headers(resp.headers);
  headers.set('Access-Control-Allow-Origin', '*');
  return new Response(resp.body, { status: resp.status, headers });
}
