// ============================================================
// GOLIX · Worker پراکسی بورس + موتور داده جهانی و اخبار IMRI (نسخه ۴)
// مسیرها: /mw /clients /hist /bestlimits /overview /iran /global /news /diag /ping
// ============================================================
const JSON_HOSTS = ['https://cdn.tsetmc.com/api', 'https://cdn2.tsetmc.com/api', 'https://cdn4.tsetmc.com/api'];
const LEGACY_HOSTS = ['https://old.tsetmc.com', 'http://old.tsetmc.com', 'https://www.tsetmc.com'];
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
};
const MW_QS_BL =
  'market=0&industrialGroup=&paperTypes%5B0%5D=1&paperTypes%5B1%5D=2&paperTypes%5B2%5D=3&paperTypes%5B3%5D=4' +
  '&paperTypes%5B4%5D=5&paperTypes%5B5%5D=6&paperTypes%5B6%5D=7&paperTypes%5B7%5D=8&paperTypes%5B8%5D=9' +
  '&showTraded=false&withBestLimits=true&hEven=0&RefID=0';
const MW_QS_NOBL = MW_QS_BL.replace('withBestLimits=true', 'withBestLimits=false');
const HDR = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
  Accept: 'application/json, text/plain, */*',
  'Accept-Language': 'fa-IR,fa;q=0.9,en-US;q=0.8,en;q=0.7',
  Referer: 'https://main.tsetmc.com/',
  Origin: 'https://main.tsetmc.com',
};

const ONL = new Map();
let LAST_MW = null, LAST_CL = null, GLOBAL_CACHE = null, NEWS_CACHE = null, IRAN_CACHE = null;
const HIST_CACHE = new Map();

const json = (o, status = 200, ttl = 5) =>
  new Response(JSON.stringify(o), {
    status,
    headers: { ...CORS, 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'public, max-age=' + ttl },
  });

const rowsOf = (d) => (d && (d.marketwatch || d.marketWatch)) || (Array.isArray(d) ? d : []);
const clOf = (d) => (d && (d.clientTypeAllDto || d.clientType || d.clientTypeAll)) || (Array.isArray(d) ? d : []);
const isBlocked = (txt) => !txt || /مسدود|دسترسی شما|General Error|<!doctype|<html/i.test(txt.slice(0, 400));

async function fetchText(url, ttl, timeoutMs = 9500, headers = HDR) {
  const ctl = new AbortController();
  const tm = setTimeout(() => ctl.abort(), timeoutMs);
  try {
    const r = await fetch(url, { headers, signal: ctl.signal, cf: { cacheTtl: ttl, cacheEverything: ttl > 0 } });
    return { ok: r.ok, status: r.status, txt: await r.text() };
  } finally {
    clearTimeout(tm);
  }
}

async function upJson(path, ttl, log, check) {
  let last = new Error('بدون پاسخ از سرور بورس');
  for (const base of JSON_HOSTS) {
    const host = new URL(base).host;
    try {
      const { ok, status, txt } = await fetchText(base + path, ttl);
      if (log) log.push({ host, path: path.split('?')[0], status, len: txt.length });
      if (!ok) throw new Error('HTTP ' + status);
      if (isBlocked(txt)) throw new Error('پاسخ مسدودسازی یا غیر JSON از TSETMC');
      const d = JSON.parse(txt);
      if (check && !check(d)) throw new Error('پاسخ خالی یا فاقد ردیف');
      return { d, host };
    } catch (e) {
      last = e;
      if (log) log.push({ host, error: String((e && e.message) || e) });
    }
  }
  throw last;
}

function parseLegacyMW(txt) {
  const parts = String(txt || '').split('@');
  if (parts.length < 3) return null;
  const marketwatch = [];
  for (const row of parts[2].split(';')) {
    const f = row.split(',');
    if (f.length < 20) continue;
    const insCode = f[0].trim();
    if (!/^\d{6,}$/.test(insCode)) continue;
    marketwatch.push({
      insCode, isin: f[1] || '', lVal18AFC: (f[2] || '').trim(), lVal30: (f[3] || '').trim(),
      hEven: +f[4] || 0, priceFirst: +f[5] || 0, pClosing: +f[6] || 0, pDrCotVal: +f[7] || 0,
      zTotTran: +f[8] || 0, qTotTran5J: +f[9] || 0, qTotCap: +f[10] || 0, priceMin: +f[11] || 0,
      priceMax: +f[12] || 0, priceYesterday: +f[13] || 0, eps: +f[14] || 0, bVol: +f[15] || 0,
      cSecVal: (f[18] || '').trim(), psGelStaMax: +f[19] || 0, psGelStaMin: +f[20] || 0, zTitad: +f[21] || 0, flow: +f[22] || 0,
    });
  }
  const bestLimits = [];
  if (parts[3]) {
    for (const row of parts[3].split(';')) {
      const f = row.split(',');
      if (f.length < 8) continue;
      bestLimits.push({
        insCode: f[0].trim(), number: +f[1] || 0, zOrdMeOf: +f[2] || 0, zOrdMeDem: +f[3] || 0,
        pMeDem: +f[4] || 0, pMeOf: +f[5] || 0, qTitMeDem: +f[6] || 0, qTitMeOf: +f[7] || 0,
      });
    }
  }
  return marketwatch.length ? { marketwatch, bestLimits, source: 'legacy-init' } : null;
}

function parseLegacyCL(txt) {
  const clientTypeAllDto = [];
  for (const row of String(txt || '').split(';')) {
    const f = row.split(',');
    if (f.length < 9) continue;
    const insCode = f[0].trim();
    if (!/^\d{6,}$/.test(insCode)) continue;
    clientTypeAllDto.push({
      insCode, buy_CountI: +f[1] || 0, buy_CountN: +f[2] || 0, buy_I_Volume: +f[3] || 0, buy_N_Volume: +f[4] || 0,
      sell_CountI: +f[5] || 0, sell_CountN: +f[6] || 0, sell_I_Volume: +f[7] || 0, sell_N_Volume: +f[8] || 0,
    });
  }
  return clientTypeAllDto.length ? { clientTypeAllDto, source: 'legacy-cl' } : null;
}

function parseLegacyHist(txt) {
  const closingPriceDaily = [];
  for (const row of String(txt || '').split(';')) {
    const f = row.split(',');
    if (f.length < 6) continue;
    const dEven = +f[0] || 0;
    if (dEven < 20000101) continue;
    closingPriceDaily.push({
      dEven, priceMax: +f[1] || 0, priceMin: +f[2] || 0, priceFirst: +f[3] || 0,
      pClosing: +f[4] || 0, qTotTran5J: +f[5] || 0, pDrCotVal: +f[6] || +f[4] || 0,
    });
  }
  return closingPriceDaily.length ? { closingPriceDaily, source: 'legacy-hist' } : null;
}

async function upLegacy(path, parser, ttl, log) {
  let last = new Error('پاسخی از سرور کلاسیک TSETMC دریافت نشد');
  for (const base of LEGACY_HOSTS) {
    const host = new URL(base).host;
    try {
      const { ok, status, txt } = await fetchText(base + path, ttl, 11000);
      if (log) log.push({ host: host + ' (legacy)', status, len: txt.length });
      if (!ok || isBlocked(txt)) throw new Error('HTTP ' + status);
      const parsed = parser(txt);
      if (!parsed) throw new Error('ساختار خالی');
      return { d: parsed, host };
    } catch (e) {
      last = e;
      if (log) log.push({ host: host + ' (legacy)', error: String((e && e.message) || e) });
    }
  }
  throw last;
}

async function getMarketWatch(qs, log) {
  try { return await upJson('/ClosingPrice/GetMarketWatch?' + (qs || MW_QS_BL), 4, log, (x) => rowsOf(x).length > 50); }
  catch (e1) {
    try { return await upLegacy('/tsev2/data/MarketWatchInit.aspx?h=0&r=0', parseLegacyMW, 4, log); }
    catch (e2) { return await upJson('/ClosingPrice/GetMarketWatch?' + MW_QS_NOBL, 4, log, (x) => rowsOf(x).length > 50); }
  }
}

async function getClients(log) {
  try { return await upJson('/ClientType/GetClientTypeAll', 10, log, (x) => clOf(x).length > 20); }
  catch (e) { return await upLegacy('/tsev2/data/ClientTypeAll.aspx', parseLegacyCL, 10, log); }
}

async function getHistory(code, n, log) {
  const key = code + ':' + n, cached = HIST_CACHE.get(key);
  if (cached && Date.now() - cached.t < 15 * 60000) return { d: cached.d, host: 'cache' };
  let res;
  try {
    res = await upJson('/ClosingPrice/GetClosingPriceDailyList/' + code + '/' + n, 600, log, (x) => {
      const a = x && (x.closingPriceDaily || x.closingPriceDailyList);
      return Array.isArray(a) && a.length > 0;
    });
  } catch (e) {
    res = await upLegacy('/tsev2/chart/data/Financial.aspx?i=' + code + '&t=ph&a=1', parseLegacyHist, 600, log);
  }
  if (HIST_CACHE.size > 320) HIST_CACHE.delete(HIST_CACHE.keys().next().value);
  HIST_CACHE.set(key, { t: Date.now(), d: res.d });
  return res;
}

/* ---------- IMRI: داده‌های جهانی (نفت، طلا، مس، DXY، اوراق ۱۰ساله آمریکا، S&P، VIX) ---------- */
const GLOBAL_SYMS = [
  { key: 'brent', sym: 'BZ=F', label: 'نفت برنت' },
  { key: 'gold', sym: 'GC=F', label: 'انس طلا' },
  { key: 'copper', sym: 'HG=F', label: 'مس جهانی' },
  { key: 'dxy', sym: 'DX-Y.NYB', label: 'شاخص دلار (DXY)' },
  { key: 'us10y', sym: '^TNX', label: 'اوراق ۱۰ساله آمریکا' },
  { key: 'spx', sym: '^GSPC', label: 'S&P 500' },
  { key: 'vix', sym: '^VIX', label: 'شاخص ترس (VIX)' },
];

async function fetchYahoo(item) {
  const u = 'https://query1.finance.yahoo.com/v8/finance/chart/' + encodeURIComponent(item.sym) + '?range=1mo&interval=1d';
  const { ok, txt } = await fetchText(u, 600, 7500, { 'User-Agent': HDR['User-Agent'], Accept: 'application/json' });
  if (!ok) throw new Error('yahoo ' + item.key);
  const j = JSON.parse(txt);
  const res = j && j.chart && j.chart.result && j.chart.result[0];
  const closes = ((res && res.indicators && res.indicators.quote && res.indicators.quote[0] && res.indicators.quote[0].close) || []).filter((x) => Number.isFinite(x));
  if (closes.length < 2) throw new Error('empty ' + item.key);
  const last = closes[closes.length - 1], prev = closes[closes.length - 2];
  const p5 = closes[Math.max(0, closes.length - 6)];
  const ma20 = closes.slice(-20).reduce((s, x) => s + x, 0) / Math.min(20, closes.length);
  return {
    key: item.key, label: item.label, price: +last.toFixed(3),
    chg1d: +(((last / prev) - 1) * 100).toFixed(2),
    chg5d: +(((last / p5) - 1) * 100).toFixed(2),
    ma20Dist: +(((last / ma20) - 1) * 100).toFixed(2),
    ts: (res.meta && res.meta.regularMarketTime ? res.meta.regularMarketTime * 1000 : Date.now()),
  };
}

async function getGlobal() {
  if (GLOBAL_CACHE && Date.now() - GLOBAL_CACHE.t < 15 * 60000) return GLOBAL_CACHE.d;
  const settled = await Promise.allSettled(GLOBAL_SYMS.map(fetchYahoo));
  const metrics = {};
  let okCount = 0;
  settled.forEach((r, i) => {
    const k = GLOBAL_SYMS[i].key;
    if (r.status === 'fulfilled') { metrics[k] = r.value; okCount++; }
    else metrics[k] = null;
  });
  const d = { ok: okCount > 0, updatedAt: Date.now(), dq: { okCount, total: GLOBAL_SYMS.length, source: 'Yahoo Finance' }, metrics };
  if (okCount > 0) GLOBAL_CACHE = { t: Date.now(), d };
  return d;
}

/* ---------- IMRI: جمع‌آوری و طبقه‌بندی ساختاریافته اخبار سیاسی و اقتصادی ---------- */
const NEWS_FEEDS = [
  { id: 'gn_intl', lang: 'en', url: 'https://news.google.com/rss/search?q=(Iran+sanctions+OR+Iran+Israel+OR+Iran+oil+OR+Iran+nuclear+talks)+when:7d&hl=en-US&gl=US&ceid=US:en' },
  { id: 'gn_fa_macro', lang: 'fa', url: 'https://news.google.com/rss/search?q=(%D8%A8%D9%88%D8%B1%D8%B3+%D8%AA%D9%87%D8%B1%D8%A7%D9%86+OR+%D9%86%D8%B1%D8%AE+%D8%A8%D9%87%D8%B1%D9%87+OR+%D8%A7%D8%AE%D8%B2%D8%A7+OR+%D8%AE%D9%88%D8%B1%D8%A7%DA%A9+%D9%BE%D8%AA%D8%B1%D9%88%D8%B4%DB%8C%D9%85%DB%8C+OR+%D8%AA%D8%AD%D8%B1%DB%8C%D9%85)+when:7d&hl=fa&gl=IR&ceid=IR:fa' },
  { id: 'gn_fa_geo', lang: 'fa', url: 'https://news.google.com/rss/search?q=(%D9%85%D8%B0%D8%A7%DA%A9%D8%B1%D8%A7%D8%AA+%D8%A7%DB%8C%D8%B1%D8%A7%D9%86+%D8%A2%D9%85%D8%B1%DB%8C%DA%A9%D8%A7+OR+%D8%A7%DB%8C%D8%B1%D8%A7%D9%86+%D8%A7%D8%B3%D8%B1%D8%A7%D8%A6%DB%8C%D9%84+OR+%D8%B5%D8%A7%D8%AF%D8%B1%D8%A7%D8%AA+%D9%86%D9%81%D8%AA+%D8%A7%DB%8C%D8%B1%D8%A7%D9%86)+when:7d&hl=fa&gl=IR&ceid=IR:fa' },
];
const TRUSTED_SRC = /reuters|associated press|ap news|bloomberg|financial times|wall street journal|bbc|al jazeera|دنیای اقتصاد|اکوایران|ایرنا|ایسنا|تسنیم|فارس|مهر|سنا|کدال/i;
const RUMOR_RE = /شایعه|گمانه‌زنی|احتمالاً|شنیده|منبع آگاه|rumor|reportedly|may consider|could|speculat|alleged/i;
const ANALYSIS_RE = /تحلیل|بررسی|کارشناس|چشم‌انداز|سناریو|opinion|analysis|editorial|outlook|forecast/i;
const RISK_UP_RE = /تحریم جدید|تشدید تحریم|حمله|درگیری|موشک|تنش|اسنپ‌بک|جنگ|افزایش نرخ بهره|گواهی سپرده|افزایش نرخ خوراک|قطع گاز|قطع برق|قیمت‌گذاری دستوری|sanction|strike|attack|escalat|snapback|military|war|tariff|ban|embargo/i;
const RISK_DN_RE = /توافق|آتش‌بس|کاهش تنش|رفع تحریم|مذاکره مثبت|کاهش نرخ بهره|حمایت از بورس|حذف قیمت‌گذاری|deal|ceasefire|de-escalat|easing|talks progress|relief|truce/i;

const cleanXml = (s) =>
  String(s || '')
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/<[^>]+>/g, '')
    .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'")
    .trim();

function classifyNews(title, src) {
  const txt = title + ' ' + src;
  let topic = 'macro_policy';
  if (/israel|اسرائیل|حمله|موشک|درگیری|جنگ|ceasefire|strike|attack/i.test(txt)) topic = 'israel_tension';
  else if (/sanction|تحریم|اسنپ‌بک|snapback|نفت|oil|embargo/i.test(txt)) topic = 'sanctions_oil';
  else if (/talks|مذاکر|nuclear|هسته‌ای|توافق|deal|آمریکا|us /i.test(txt)) topic = 'us_talks';
  let reliability = 'ANALYSIS';
  if (RUMOR_RE.test(title)) reliability = 'RUMOR';
  else if (ANALYSIS_RE.test(title)) reliability = 'ANALYSIS';
  else if (TRUSTED_SRC.test(src)) reliability = 'CONFIRMED';
  let impact = 0;
  if (RISK_UP_RE.test(title)) impact += /حمله|جنگ|اسنپ‌بک|strike|attack|war|snapback|افزایش نرخ بهره|خوراک/i.test(title) ? 4 : 2.5;
  if (RISK_DN_RE.test(title)) impact -= /توافق|آتش‌بس|ceasefire|deal|رفع تحریم/i.test(title) ? 3.5 : 2;
  const relW = reliability === 'CONFIRMED' ? 1 : reliability === 'ANALYSIS' ? 0.45 : 0.15;
  return { topic, reliability, impact: +(impact * relW).toFixed(2) };
}

function parseRss(xml, feedId) {
  const out = [], ingestedAt = Date.now();
  const items = String(xml || '').match(/<item[\s\S]*?<\/item>/gi) || [];
  for (const it of items.slice(0, 18)) {
    const title = cleanXml((it.match(/<title>([\s\S]*?)<\/title>/i) || [])[1]);
    if (!title) continue;
    const link = cleanXml((it.match(/<link>([\s\S]*?)<\/link>/i) || [])[1]);
    const pubRaw = cleanXml((it.match(/<pubDate>([\s\S]*?)<\/pubDate>/i) || [])[1]);
    const src = cleanXml((it.match(/<source[^>]*>([\s\S]*?)<\/source>/i) || [])[1]) || feedId;
    const parsedTs = Date.parse(pubRaw);
    const publishedAt = Number.isFinite(parsedTs) ? parsedTs : null;
    const meta = classifyNews(title, src);
    out.push({ title, source: src, link, publishedAt, ingestedAt, ...meta });
  }
  return out;
}

async function getNews() {
  if (NEWS_CACHE && Date.now() - NEWS_CACHE.t < 15 * 60000) return NEWS_CACHE.d;
  const settled = await Promise.allSettled(
    NEWS_FEEDS.map(async (f) => {
      const { ok, txt } = await fetchText(f.url, 600, 8000, { 'User-Agent': HDR['User-Agent'], Accept: 'application/rss+xml, text/xml' });
      if (!ok) throw new Error('rss ' + f.id);
      return parseRss(txt, f.id);
    })
  );
  const seen = new Set(), items = [];
  let feedsOk = 0;
  settled.forEach((r) => {
    if (r.status === 'fulfilled') {
      feedsOk++;
      for (const it of r.value) {
        const k = it.title.toLowerCase().slice(0, 55);
        if (!seen.has(k)) { seen.add(k); items.push(it); }
      }
    }
  });
  items.sort((a, b) => (b.publishedAt || 0) - (a.publishedAt || 0));
  const d = { ok: feedsOk > 0, updatedAt: Date.now(), dq: { feedsOk, total: NEWS_FEEDS.length }, items: items.slice(0, 35) };
  if (feedsOk > 0) NEWS_CACHE = { t: Date.now(), d };
  return d;
}

/* ---------- نرخ ارز و طلای ایران (/iran) ---------- */
async function getIran() {
  if (IRAN_CACHE && Date.now() - IRAN_CACHE.t < 60000) return IRAN_CACHE.d;
  const out = { ok: false, updatedAt: Date.now(), usdt: null, usd: null, gold18: null, src: [] };
  const [nb, tg] = await Promise.allSettled([
    fetchText('https://apiv2.nobitex.ir/v3/orderbook/USDTIRT', 30, 4000, { Accept: 'application/json' }),
    Promise.any(['call5', 'call4'].map((h) =>
      fetchText('https://' + h + '.tgju.org/ajax.json', 30, 3500, { 'User-Agent': HDR['User-Agent'] }).then((r) => {
        if (!r.ok) throw 0;
        return JSON.parse(r.txt);
      })
    )),
  ]);
  if (nb.status === 'fulfilled' && nb.value.ok) {
    try {
      const j = JSON.parse(nb.value.txt);
      const p = Number(j.lastTradePrice || 0);
      if (p > 1e5) { out.usdt = Math.round(p / 10); out.src.push('nobitex'); }
    } catch {}
  }
  if (tg.status === 'fulfilled' && tg.value && tg.value.current) {
    const cur = tg.value.current;
    const pn = (x) => Number(String((x && x.p) || '').replace(/,/g, '')) || 0;
    const u = pn(cur.price_dollar_rl), g = pn(cur.geram18);
    if (u > 1e5) { out.usd = Math.round(u / 10); out.src.push('tgju'); }
    if (g > 1e6) out.gold18 = Math.round(g / 10);
  }
  out.ok = !!(out.usdt || out.usd || out.gold18);
  if (out.ok) IRAN_CACHE = { t: Date.now(), d: out };
  return out;
}

export default {
  async fetch(req, env) {
    if (req.method === 'OPTIONS') return new Response(null, { headers: CORS });
    const u = new URL(req.url), p = u.pathname;

    // مسیرهای جهانی و خبر همیشه مستقیم از کلودفلر (خارج از تحریم و فیلتر) اجرا می‌شوند
    try {
      if (p === '/global') return json(await getGlobal(), 200, 300);
      if (p === '/news') return json(await getNews(), 200, 300);
      if (p === '/ping') {
        const id = String(u.searchParams.get('id') || '').slice(0, 40), now = Date.now();
        if (id) ONL.set(id, now);
        for (const [k, t] of ONL) if (now - t > 150000) ONL.delete(k);
        return json({ n: ONL.size }, 200, 0);
      }

      const relay = env && env.IR_RELAY ? String(env.IR_RELAY).replace(/\/+$/, '') : '';
      if (relay) {
        const rr = await fetch(relay + p + u.search, { headers: { Accept: 'application/json' } });
        return new Response(rr.body, {
          status: rr.status,
          headers: { ...CORS, 'Content-Type': rr.headers.get('content-type') || 'application/json; charset=utf-8' },
        });
      }

      if (p === '/iran') return json(await getIran(), 200, 45);
      if (p === '/mw') {
        try { const { d } = await getMarketWatch(u.searchParams.get('qs'), null); LAST_MW = { t: Date.now(), d }; return json(d, 200, 4); }
        catch (e) { if (LAST_MW && Date.now() - LAST_MW.t < 15 * 60000) return json(LAST_MW.d, 200, 2); throw e; }
      }
      if (p === '/clients') {
        try { const { d } = await getClients(null); LAST_CL = { t: Date.now(), d }; return json(d, 200, 10); }
        catch (e) { if (LAST_CL && Date.now() - LAST_CL.t < 15 * 60000) return json(LAST_CL.d, 200, 5); throw e; }
      }
      if (p === '/hist') {
        const code = (u.searchParams.get('code') || '').replace(/\D/g, '');
        if (!code) return json({ error: 'code لازم است' }, 400);
        const n = Math.min(parseInt(u.searchParams.get('n') || '160', 10) || 160, 400);
        return json((await getHistory(code, n, null)).d, 200, 600);
      }
      if (p === '/bestlimits') {
        const code = (u.searchParams.get('code') || '').replace(/\D/g, '');
        if (!code) return json({ error: 'code لازم است' }, 400);
        return json((await upJson('/BestLimits/' + code, 3, null, null)).d, 200, 3);
      }
      if (p === '/overview') return json((await upJson('/MarketData/GetMarketOverview/1', 15, null, null)).d, 200, 15);
      if (p === '/diag') {
        const log = [];
        let mwRes = null, clCount = 0;
        try { mwRes = await getMarketWatch(null, log); }
        catch (e) { return json({ ok: false, attempts: log, error: String((e && e.message) || e) }, 200, 0); }
        try { clCount = clOf((await getClients(null)).d).length; } catch {}
        const d = mwRes.d, rows = rowsOf(d);
        return json({ ok: rows.length > 0, host: mwRes.host, source: d.source || 'json-api', attempts: log, rows: rows.length, clients: clCount, bestLimits: (d.bestLimits || []).length }, 200, 0);
      }
      return json({ ok: true, version: 4, routes: ['/mw', '/clients', '/hist', '/bestlimits', '/overview', '/iran', '/global', '/news', '/diag', '/ping'] });
    } catch (e) {
      return json({ error: String((e && e.message) || e) }, 502, 0);
    }
  },
};
