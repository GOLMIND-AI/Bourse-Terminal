/* ============================================================
   GOLIX · Iran Market Risk Intelligence Engine (IMRI v1.0)
   8-Layer Systemic Risk + Rebound Engine (IMOI) + 5-Horizon Model
   ============================================================ */
(function () {
  if (window.__GOLIX_IMRI_LOADED) return;
  window.__GOLIX_IMRI_LOADED = true;

  const LS_MACRO = 'gx_imri_macro_v1';
  const LS_HIST  = 'gx_imri_daily_v1';
  const LS_URL   = 'gx_imri_worker_v1';
  const LS_AL    = 'gx_imri_alert_v1';
  const LEADERS  = new Set(['فولاد','فملی','فارس','شپنا','شبندر','شستا','وبملت','وتجارت','خودرو','خساپا','کگل','کچاد','نوری','تاپیکو','ذوب']);
  const DEFAULT_WORKER = '/api';

  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const sig = (z) => 1 / (1 + Math.exp(-z));
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[c]));
  const fnum = (n, d = 0) => (n == null || !Number.isFinite(+n)) ? '—' : Number(n).toLocaleString('fa-IR', { maximumFractionDigits: d });
  const fpct = (n, d = 1) => (n == null || !Number.isFinite(+n)) ? '—' : (n >= 0 ? '+' : '−') + fnum(Math.abs(n), d) + '٪';
  const jget = (k, def) => { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : def; } catch { return def; } };
  const jset = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
  const todayKey = () => (typeof tehran === 'function' ? String(tehran().ymd) : new Date().toISOString().slice(0, 10).replace(/-/g, ''));

  const STATE = {
    cfg: null,
    macroOv: jget(LS_MACRO, {}),
    daily: jget(LS_HIST, []),
    global: null,
    news: null,
    lastResult: null,
    lastGlobalAt: 0,
    lastNewsAt: 0,
    busy: false,
    err: '',
  };

  function workerBase() {
    const saved = (localStorage.getItem(LS_URL) || '').trim();
    if (saved) return saved.replace(/\/+$/, '');
        const px = (typeof CFG !== 'undefined' && CFG && CFG.proxy) ? String(CFG.proxy).trim() : '';
    const gApi = (typeof window !== 'undefined' && window.GOLIX_API) ? String(window.GOLIX_API).trim() : '';
    return (px || gApi || DEFAULT_WORKER).replace(/\/+$/, '');
  }

  async function fetchJson(url, ms = 11000) {
    const ctl = new AbortController(), tm = setTimeout(() => ctl.abort(), ms);
    try {
      const r = await fetch(url, { signal: ctl.signal, cache: 'no-store' });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return await r.json();
    } finally { clearTimeout(tm); }
  }

  async function loadConfig() {
    if (STATE.cfg) return STATE.cfg;
    try {
      STATE.cfg = await fetchJson('imri-history.json?v=1', 9000);
    } catch (e) {
      STATE.err = 'فایل imri-history.json بارگذاری نشد.';
      STATE.cfg = null;
    }
    return STATE.cfg;
  }

  async function loadExternal(force) {
    const base = workerBase(), now = Date.now();
    const tasks = [];
    if (force || !STATE.global || now - STATE.lastGlobalAt > 10 * 60000) {
      tasks.push(fetchJson(base + '/global').then((d) => { if (d && d.ok) { STATE.global = d; STATE.lastGlobalAt = Date.now(); } }).catch(() => {}));
    }
    if (force || !STATE.news || now - STATE.lastNewsAt > 10 * 60000) {
      tasks.push(fetchJson(base + '/news').then((d) => { if (d && d.ok) { STATE.news = d; STATE.lastNewsAt = Date.now(); } }).catch(() => {}));
    }
    if (tasks.length) await Promise.allSettled(tasks);
  }

  function getMacro() {
    const defs = (STATE.cfg && STATE.cfg.macroDefaults) || {};
    const out = {};
    for (const k in defs) {
      const base = defs[k], ov = STATE.macroOv[k];
      out[k] = {
        ...base,
        val: (ov != null && ov.val !== '' && ov.val != null && Number.isFinite(+ov.val)) ? +ov.val : base.val,
        publishedAt: (ov && ov.publishedAt) ? ov.publishedAt : base.publishedAt,
      };
    }
    return out;
  }

  function marketSnapshot() {
    const list = (typeof ST !== 'undefined' && Array.isArray(ST)) ? ST : [];
    const mk = (typeof MK !== 'undefined' && MK) ? MK : null;
    const ir = (typeof IR !== 'undefined' && IR) ? IR : null;
    const ov = (typeof OV !== 'undefined' && OV) ? OV : null;
    const hasTse = list.length >= 15 && mk && mk.n > 0;
    const stocks = list.filter((s) => s.kind === 'stock');
    const golds  = list.filter((s) => s.kind === 'etf_gold');
    const levs   = list.filter((s) => s.kind === 'etf_lev');

    let eqAvgPct = 0, topAvgPct = 0, leaderAvg = 0, leaderNeg = 0, leaderCnt = 0;
    let sellQVal = 0, buyQVal = 0, goldNet = 0, levAvgPct = 0, powSum = 0, powCnt = 0;

    if (hasTse) {
      const avg = (arr, fn) => arr.length ? arr.reduce((a, x) => a + fn(x), 0) / arr.length : 0;
      eqAvgPct = avg(stocks, (s) => s.pct);
      const top15 = stocks.slice().sort((a, b) => b.val - a.val).slice(0, 15);
      topAvgPct = avg(top15, (s) => s.pct);
      const ldrs = stocks.filter((s) => LEADERS.has(s.sym));
      leaderCnt = ldrs.length;
      leaderAvg = avg(ldrs, (s) => s.pct);
      leaderNeg = ldrs.filter((s) => s.pct < -0.5).length;
      levAvgPct = avg(levs, (s) => s.pct);

      for (let i = 0; i < list.length; i++) {
        const s = list[i];
        if (s.sellQ && s.bs) sellQVal += (s.bs.p || s.last) * (s.bs.q || 0);
        if (s.buyQ && s.bd) buyQVal += (s.bd.p || s.last) * (s.bd.q || 0);
        if (typeof flow === 'function') {
          const f = flow(s);
          if (f) {
            if (s.kind === 'etf_gold') goldNet += f.net;
            if (s.kind === 'stock' && s.val > 3e10 && f.power > 0 && f.power < 8) { powSum += f.power; powCnt++; }
          }
        }
      }
    }
    const usdFree = ir ? (ir.usd || ir.usdt || null) : null;
    return {
      hasTse, n: hasTse ? mk.n : 0, up: hasTse ? mk.up : 0, dn: hasTse ? mk.dn : 0,
      bq: hasTse ? mk.bq : 0, sq: hasTse ? mk.sq : 0,
      netBt: hasTse ? mk.net / 1e10 : null,
      valHt: hasTse ? mk.val / 1e13 : null,
      goldNetBt: hasTse ? goldNet / 1e10 : null,
      sellQBt: hasTse ? sellQVal / 1e10 : null,
      buyQBt: hasTse ? buyQVal / 1e10 : null,
      eqAvgPct, topAvgPct, divPct: topAvgPct - eqAvgPct,
      leaderAvg, leaderNeg, leaderCnt, levAvgPct,
      avgPower: powCnt ? powSum / powCnt : null,
      usdFree, gold18: ir ? ir.gold18 : null,
      idxVal: ov && ov.bourse ? ov.bourse.indexLastValue : null,
      idxChg: ov && ov.bourse ? ov.bourse.indexChange : null,
      isDemo: !!(typeof CFG !== 'undefined' && CFG && CFG.demo),
    };
  }

  /* ---------- ۸ موتور مستقل تشخیص بحران ---------- */
  function runMacroEngine(M, snap) {
    const up = [], dn = [];
    const akhza = M.akhzaYield.val, inf = M.inflationYoy.val, m2 = M.m2GrowthYoy.val;
    const realRate = akhza - inf;
    const fxGap = (snap.usdFree && M.usdCommercial.val > 0) ? clamp(((snap.usdFree - M.usdCommercial.val) / M.usdCommercial.val) * 100, -10, 150) : null;

    let sc = 35;
    // نرخ اخزا (مهم‌ترین رقیب بورس ایران)
    const rAkhza = clamp((akhza - 24) * 3.2, -15, 34);
    sc += rAkhza;
    if (akhza >= 32) up.push('نرخ اوراق اخزا در سطح بالای ' + fnum(akhza, 1) + '٪');
    else if (akhza <= 26) dn.push('نرخ اوراق اخزا متعادل (' + fnum(akhza, 1) + '٪)');

    // نرخ بهره واقعی
    if (realRate > -2) { sc += clamp((realRate + 2) * 2.2, 0, 16); up.push('فشردگی نرخ بهره واقعی (' + fpct(realRate, 1) + ')'); }
    else if (realRate < -8) { sc -= 8; dn.push('نرخ بهره واقعی منفی حامی دارایی‌ها (' + fpct(realRate, 1) + ')'); }

    // شکاف ارز آزاد و تجاری
    if (fxGap != null) {
      if (fxGap >= 25) { sc += clamp((fxGap - 20) * 0.45, 4, 18); up.push('شکاف ارزی آزاد و تجاری (' + fnum(fxGap, 0) + '٪)'); }
      else if (fxGap <= 12) { sc -= 7; dn.push('کاهش شکاف ارزی (' + fnum(fxGap, 0) + '٪)'); }
    }

    // ناترازی انرژی و قیمت‌گذاری دستوری
    const ep = ((M.energyStress.val + M.policyStress.val) / 2 - 50) * 0.35;
    sc += ep;
    if (M.energyStress.val >= 65) up.push('فشار ناترازی انرژی صنایع (' + fnum(M.energyStress.val) + '/۱۰۰)');
    if (M.policyStress.val >= 65) up.push('ریسک قیمت‌گذاری دستوری و خوراک (' + fnum(M.policyStress.val) + '/۱۰۰)');
    if (m2 - inf > 5) { sc -= 5; dn.push('رشد نقدینگی بالاتر از تورم'); }

    return {
      key: 'macro', name: 'اقتصاد کلان ایران', available: true,
      score: Math.round(clamp(sc, 0, 100)),
      driversUp: up, driversDown: dn,
      detail: 'اخزا ' + fnum(akhza, 1) + '٪ · تورم ' + fnum(inf, 1) + '٪' + (fxGap != null ? ' · شکاف ارز ' + fnum(fxGap, 0) + '٪' : ''),
    };
  }

  function runPoliticalEngine() {
    const items = STATE.news && STATE.news.ok ? STATE.news.items : null;
    if (!items || !items.length) {
      return { key: 'political', name: 'سیاست و ژئوپلیتیک', available: false, score: null, driversUp: [], driversDown: [], detail: 'بدون داده خبری زنده (بررسی Worker)' };
    }
    const now = Date.now();
    let netImpact = 0, confUp = 0, confDn = 0, rumorCnt = 0;
    const up = [], dn = [];
    items.forEach((it) => {
      const ageH = it.publishedAt ? Math.max(0, (now - it.publishedAt) / 36e5) : 48;
      const decay = Math.exp(-ageH / 72);
      const wImp = (it.impact || 0) * decay;
      netImpact += wImp;
      if (it.reliability === 'RUMOR') rumorCnt++;
      if (it.reliability === 'CONFIRMED' && wImp >= 1.4) { confUp++; if (up.length < 2) up.push('خبر تأییدشده تنش‌زا: ' + it.title.slice(0, 62)); }
      if (it.reliability === 'CONFIRMED' && wImp <= -1.2) { confDn++; if (dn.length < 2) dn.push('خبر تأییدشده کاهنده تنش: ' + it.title.slice(0, 62)); }
    });
    // شایعه به تنهایی سقف امتیاز را محدود نگه می‌دارد
    let sc = 42 + netImpact * 6.5;
    if (confUp === 0 && sc > 64) sc = 64;
    if (confUp >= 2) up.push('هم‌زمانی ' + fnum(confUp) + ' خبر رسمی با اثر منفی در ۷۲ ساعت اخیر');
    if (confDn >= 1 && confUp === 0) dn.push('نبود تنش رسمی جدید و سیگنال مثبت سیاسی');
    return {
      key: 'political', name: 'سیاست و ژئوپلیتیک', available: true,
      score: Math.round(clamp(sc, 5, 98)),
      driversUp: up, driversDown: dn,
      meta: { confUp, confDn, rumorCnt, total: items.length },
      detail: 'تأییدشده منفی: ' + fnum(confUp) + ' · مثبت: ' + fnum(confDn) + ' · شایعه/تحلیل: ' + fnum(items.length - confUp - confDn),
    };
  }

  function runLiquidityEngine(M, snap) {
    if (!snap.hasTse) return { key: 'liquidity', name: 'نقدینگی و نقدشوندگی', available: false, score: null, driversUp: [], driversDown: [], detail: 'در انتظار داده زنده TSETMC' };
    const up = [], dn = [];
    let sc = 45;
    // خروج/ورود پول حقیقی
    if (snap.netBt != null) {
      if (snap.netBt < -300) { sc += clamp(Math.abs(snap.netBt) / 80, 6, 26); up.push('خروج پول حقیقی (' + fnum(snap.netBt, 0) + ' میلیارد)'); }
  else if (snap.netBt > 300) { sc -= clamp(snap.netBt / 90, 6, 22); dn.push('ورود پول حقیقی (+' + fnum(snap.netBt, 0) + ' میلیارد)'); }
    }
    // قفل صف فروش
    const sqRatio = snap.sq / Math.max(1, snap.n);
    if (sqRatio >= 0.12) { sc += clamp(sqRatio * 110, 8, 28); up.push('گسترش صف‌های فروش (' + fnum(snap.sq) + ' نماد)'); }
    else if (snap.bq > snap.sq * 1.6 && snap.bq >= 15) { sc -= 10; dn.push('برتری صف‌های خرید (' + fnum(snap.bq) + ' در برابر ' + fnum(snap.sq) + ')'); }

    // کوچ پول به طلا هنگام خروج از سهام
    if (snap.goldNetBt > 80 && snap.netBt < -100) { sc += 10; up.push('کوچ نقدینگی از سهام به صندوق‌های طلا (+' + fnum(snap.goldNetBt, 0) + ' میلیارد)'); }

    // ارزش بازار به نقدینگی
    const mm = M.mcapToM2.val;
    if (mm > 1.45) { sc += clamp((mm - 1.35) * 35, 5, 20); up.push('نسبت بالای ارزش بازار به نقدینگی (' + fnum(mm, 2) + ')'); }
    else if (mm < 0.85) { sc -= 8; dn.push('نسبت پایین ارزش بازار به نقدینگی (' + fnum(mm, 2) + ')'); }

    return {
      key: 'liquidity', name: 'نقدینگی و نقدشوندگی', available: true,
      score: Math.round(clamp(sc, 0, 100)),
      driversUp: up, driversDown: dn,
      detail: 'خالص حقیقی: ' + (snap.netBt >= 0 ? '+' : '') + fnum(snap.netBt, 0) + ' میلیارد · ارزش: ' + fnum(snap.valHt, 1) + ' همت · صف فروش: ' + fnum(snap.sq),
    };
  }

  function runStructureEngine(M, snap) {
    if (!snap.hasTse) return { key: 'structure', name: 'ساختار و ارزش‌گذاری بازار', available: false, score: null, driversUp: [], driversDown: [], detail: 'در انتظار داده زنده TSETMC' };
    const up = [], dn = [];
    let sc = 42;
    const negShare = snap.dn / Math.max(1, snap.n);
    if (negShare >= 0.62) { sc += clamp((negShare - 0.55) * 85, 6, 30); up.push('پهنای منفی بازار (' + fnum(negShare * 100, 0) + '٪ نمادها منفی)'); }
    else if (negShare <= 0.35) { sc -= 14; dn.push('پهنای مثبت قوی (' + fnum((1 - negShare) * 100, 0) + '٪ غیرمنفی)'); }

    // واگرایی شاخص‌سازها و هم‌وزن
    if (snap.divPct > 0.85 && snap.eqAvgPct < -0.3) {
      sc += clamp(snap.divPct * 7, 5, 16);
      up.push('واگرایی بزرگ‌ها و هم‌وزن (بزرگ‌ها ' + fpct(snap.topAvgPct) + ' / هم‌وزن ' + fpct(snap.eqAvgPct) + ')');
    }

    // وضعیت صنایع پیشرو
    if (snap.leaderCnt >= 5 && snap.leaderNeg / snap.leaderCnt >= 0.7) {
      sc += 12; up.push('ضعف هم‌زمان صنایع پیشرو (' + fnum(snap.leaderNeg) + ' از ' + fnum(snap.leaderCnt) + ' منفی)');
    } else if (snap.leaderCnt >= 5 && snap.leaderAvg > 0.9) {
      sc -= 8; dn.push('همراهی صنایع پیشرو (' + fpct(snap.leaderAvg) + ')');
    }

    // P/E بازار
    const pe = M.peMarket.val;
    if (pe >= 11) { sc += clamp((pe - 10) * 3.5, 5, 25); up.push('ارزش‌گذاری حبابی P/E بازار (' + fnum(pe, 1) + ')'); }
    else if (pe <= 6.2) { sc -= 12; dn.push('حمایت ارزش‌گذاری ارزان P/E (' + fnum(pe, 1) + ')'); }

    return {
      key: 'structure', name: 'ساختار و ارزش‌گذاری بازار', available: true,
      score: Math.round(clamp(sc, 0, 100)),
      driversUp: up, driversDown: dn,
      detail: 'منفی‌ها: ' + fnum(negShare * 100, 0) + '٪ · هم‌وزن: ' + fpct(snap.eqAvgPct) + ' · P/E: ' + fnum(pe, 1),
    };
  }

  function runSentimentEngine(snap) {
    if (!snap.hasTse) return { key: 'sentiment', name: 'سنتیمنت و رفتار سرمایه‌گذاران', available: false, score: null, driversUp: [], driversDown: [], detail: 'در انتظار داده زنده TSETMC' };
    const up = [], dn = [];
    let sc = 45;
    if (snap.avgPower != null) {
      if (snap.avgPower < 0.88) { sc += clamp((0.95 - snap.avgPower) * 75, 5, 25); up.push('ضعف قدرت خریدار کل بازار (' + fnum(snap.avgPower, 2) + ')'); }
      else if (snap.avgPower > 1.2) { sc -= clamp((snap.avgPower - 1.1) * 35, 5, 18); dn.push('قدرت خریدار حقیقی سالم (' + fnum(snap.avgPower, 2) + ')'); }
    }
    if (snap.levAvgPct <= -2.2) { sc += 14; up.push('فشار فروش سنگین در صندوق‌های اهرمی (' + fpct(snap.levAvgPct) + ')'); }
    else if (snap.levAvgPct >= 4.2) { sc += 8; up.push('هیجان و طمع افراطی در اهرمی‌ها (' + fpct(snap.levAvgPct) + ')'); }
    else if (snap.levAvgPct >= 0.8 && snap.levAvgPct < 3.5) { sc -= 7; dn.push('تقاضای متعادل در صندوق‌های اهرمی (' + fpct(snap.levAvgPct) + ')'); }

    if (snap.sq > snap.bq * 2.5 && snap.sq >= 10) { sc += 14; up.push('غلبه ترس در صف‌های بازار'); }

    return {
      key: 'sentiment', name: 'سنتیمنت و رفتار بازار', available: true,
      score: Math.round(clamp(sc, 0, 100)),
      driversUp: up, driversDown: dn,
      detail: 'قدرت خریدار: ' + fnum(snap.avgPower, 2) + ' · میانگین اهرمی‌ها: ' + fpct(snap.levAvgPct),
    };
  }

  function runGlobalEngine() {
    const g = STATE.global && STATE.global.ok ? STATE.global.metrics : null;
    if (!g) return { key: 'global', name: 'همبستگی و اقتصاد جهانی', available: false, score: null, driversUp: [], driversDown: [], detail: 'بدون داده جهانی (بررسی مسیر /global)' };
    const up = [], dn = [];
    let sc = 40;
    if (g.brent) {
      if (g.brent.chg5d <= -4 || g.brent.ma20Dist <= -5) { sc += 16; up.push('افت نفت برنت (' + fpct(g.brent.chg5d) + ' در ۵ روز)'); }
      else if (g.brent.chg5d >= 3) { sc -= 8; dn.push('رشد نفت برنت حامی پالایشی/پتروشیمی (' + fpct(g.brent.chg5d) + ')'); }
    }
    if (g.copper) {
      if (g.copper.chg5d <= -3.5) { sc += 15; up.push('افت مس جهانی و فشار بر فلزات (' + fpct(g.copper.chg5d) + ')'); }
      else if (g.copper.chg5d >= 2.5) { sc -= 8; dn.push('رشد مس جهانی (' + fpct(g.copper.chg5d) + ')'); }
    }
    if (g.dxy && g.dxy.chg5d >= 1.5) { sc += 10; up.push('تقویت شاخص دلار DXY (' + fpct(g.dxy.chg5d) + ')'); }
    if (g.vix && g.vix.price >= 22) { sc += clamp((g.vix.price - 20) * 1.8, 6, 22); up.push('جهش شاخص ترس جهانی VIX (' + fnum(g.vix.price, 1) + ')'); }
    else if (g.vix && g.vix.price <= 15) { sc -= 6; dn.push('آرامش بازارهای جهانی (VIX ' + fnum(g.vix.price, 1) + ')'); }
    if (g.us10y && g.us10y.price >= 4.6) { sc += 8; up.push('بالا بودن بازده ۱۰ساله آمریکا (' + fnum(g.us10y.price, 2) + '٪)'); }

    return {
      key: 'global', name: 'اقتصاد و کامودیتی جهانی', available: true,
      score: Math.round(clamp(sc, 0, 100)),
      driversUp: up, driversDown: dn,
      detail: 'برنت: ' + (g.brent ? '$' + g.brent.price : '—') + ' · مس: ' + (g.copper ? '$' + g.copper.price : '—') + ' · VIX: ' + (g.vix ? g.vix.price : '—'),
    };
  }

  function runAnomalyEngine(engMap, snap) {
    const hasGlobal = !!(STATE.global && STATE.global.ok && STATE.global.metrics);
    if (!snap.hasTse && !hasGlobal) {
      return { key: 'anomaly', name: 'تشخیص ناهنجاری', available: false, score: null, driversUp: [], driversDown: [], detail: 'در انتظار داده زنده بازار' };
    }
    const up = [], dn = [];
    let sc = 25, flags = 0;
    if (snap.hasTse) {
      if (snap.valHt >= 10 && snap.dn / Math.max(1, snap.n) > 0.65 && snap.netBt < -400) {
        sc += 28; flags++; up.push('ناهنجاری توزیع سنگین: ارزش بالا همراه با خروج پول و پهنای منفی');
      }
      if (snap.divPct > 1.3 && snap.eqAvgPct < -0.7) {
        sc += 20; flags++; up.push('ناهنجاری دستکاری شاخص‌سازها در برابر ریزش هم‌وزن');
      }
      if (snap.goldNetBt > 120 && snap.netBt < -250) {
        sc += 18; flags++; up.push('فرار هم‌زمان نقدینگی از سهام به پناهگاه طلا');
      }
    }
    const g = STATE.global && STATE.global.metrics;
    if (g && g.brent && g.copper && g.brent.chg5d <= -4 && g.copper.chg5d <= -3) {
      sc += 18; flags++; up.push('شوک هم‌زمان کامودیتی‌ها (نفت + مس)');
    }
    // پرش ناگهانی IMRI نسبت به حافظه روزهای قبل
    if (STATE.daily.length >= 3) {
      const prev = STATE.daily.slice(-5);
      const avgPrev = prev.reduce((a, x) => a + x.imri, 0) / prev.length;
      const curEst = Object.values(engMap).filter((e) => e.available).reduce((a, e) => a + e.score, 0) / Math.max(1, Object.values(engMap).filter((e) => e.available).length);
      if (curEst - avgPrev >= 12) { sc += 16; flags++; up.push('جهش غیرعادی ریسک نسبت به میانگین روزهای اخیر'); }
    }
    if (flags === 0) dn.push('ناهنجاری ساختاری حادی در رفتار امروز مشاهده نشد');
    return {
      key: 'anomaly', name: 'تشخیص ناهنجاری', available: true,
      score: Math.round(clamp(sc, 0, 100)),
      driversUp: up, driversDown: dn,
      detail: flags ? fnum(flags) + ' ناهنجاری فعال شناسایی شد' : 'رفتار در محدوده طبیعی',
    };
  }

  function runHistoricalEngine(M, engMap) {
    const regimes = (STATE.cfg && STATE.cfg.regimes) || [];
    if (!regimes.length) return { key: 'historical', name: 'تطبیق الگوی تاریخی', available: false, score: null, driversUp: [], driversDown: [], analogs: [], detail: 'حافظه تاریخی بارگذاری نشده' };
    const valScore = clamp((M.peMarket.val - 4) * 4.5 + (M.mcapToM2.val - 0.6) * 28, 10, 98);
    const curVec = [
  engMap.macro.score, engMap.political.score, engMap.liquidity.score,
  engMap.structure.score, engMap.sentiment.score, engMap.global.score,
  engMap.anomaly.score, valScore,
];
const validDims = curVec.filter((x) => Number.isFinite(x)).length;
if (validDims < 3) {
  return { key: 'historical', name: 'تطبیق الگوی تاریخی', available: false, score: null, driversUp: [], driversDown: [], analogs: [], detail: 'داده کافی برای تطبیق تاریخی نیست' };
}
const scored = regimes.map((rg) => {
  const v = rg.vec || [];
  const pairs = [];
  let dist2 = 0;
  for (let i = 0; i < curVec.length; i++) {
    if (!Number.isFinite(curVec[i]) || !Number.isFinite(v[i])) continue;
    pairs.push([curVec[i], v[i]]);
    dist2 += (curVec[i] - v[i]) ** 2;
  }
  const used = pairs.length || 1;
  const prox = clamp(1 - Math.sqrt(dist2 / used) / 55, 0, 1);
  let simRatio = prox;
  if (pairs.length >= 4) {
    const ma = pairs.reduce((s, p) => s + p[0], 0) / pairs.length;
    const mb = pairs.reduce((s, p) => s + p[1], 0) / pairs.length;
    let num = 0, da = 0, db = 0;
    for (const [a, b] of pairs) { num += (a - ma) * (b - mb); da += (a - ma) ** 2; db += (b - mb) ** 2; }
    if (da > 0 && db > 0) {
      const pearson = num / Math.sqrt(da * db);
      simRatio = prox * 0.70 + ((pearson + 1) / 2) * 0.30;
    }
  }
  return { ...rg, sim: Math.round(clamp(simRatio * 100, 0, 99)) };
}).sort((a, b) => b.sim - a.sim);

    const top3 = scored.slice(0, 3);
    let riskW = 0, wSum = 0;
    top3.forEach((rg) => {
      const w = rg.sim / 100;
      const baseRisk = rg.kind === 'crash' ? 88 : rg.kind === 'correction' ? 72 : rg.kind === 'stagnation' ? 62 : 22;
      riskW += baseRisk * w; wSum += w;
    });
    const sc = Math.round(clamp(wSum ? riskW / wSum : 50, 10, 95));
    const top0 = top3[0];
    const up = [], dn = [];
    if (top0) {
      if (top0.kind === 'rebound') dn.push('بالاترین شباهت ساختاری با دوره کف‌سازی: ' + top0.label + ' (' + fnum(top0.sim) + '٪)');
      else up.push('شباهت ساختاری ' + fnum(top0.sim) + '٪ با «' + top0.label + '»');
    }
    return {
      key: 'historical', name: 'تطبیق الگوی تاریخی', available: true,
      score: sc, analogs: top3, driversUp: up, driversDown: dn,
      detail: top0 ? 'نزدیک‌ترین رژیم: ' + top0.label + ' (' + fnum(top0.sim) + '٪)' : '—',
    };
  }

  /* ---------- موتور نهم مستقل: شاخص فرصت بازگشت از کف (IMOI) ---------- */
  function runReboundEngine(M, snap) {
    const checks = [];
    const add = (label, ok, val, w) => checks.push({ label, ok, val, w });
    add('کاهش فشار صف فروش (< ۸٪ بازار)', snap.hasTse && (snap.sq / Math.max(1, snap.n)) < 0.08, snap.hasTse ? fnum(snap.sq) + ' نماد' : 'بدون داده', 14);
    add('تخلیه هیجان منفی (مثبت شدن یا تعادل پهنا)', snap.hasTse && (snap.up / Math.max(1, snap.n)) >= 0.48, snap.hasTse ? fnum((snap.up / Math.max(1, snap.n)) * 100, 0) + '٪ مثبت' : 'بدون داده', 14);
    add('بهبود ورود پول حقیقی به سهام', snap.hasTse && snap.netBt > 100, snap.hasTse ? (snap.netBt >= 0 ? '+' : '') + fnum(snap.netBt, 0) + ' میلیارد' : 'بدون داده', 16);
    add('رشد قدرت خریدار حقیقی (≥ ۱٫۱۵)', snap.hasTse && snap.avgPower != null && snap.avgPower >= 1.15, fnum(snap.avgPower, 2), 12);
    add('کاهش واگرایی شاخص کل و هم‌وزن', snap.hasTse && snap.eqAvgPct >= snap.topAvgPct - 0.35 && snap.eqAvgPct > 0, snap.hasTse ? fpct(snap.eqAvgPct) : 'بدون داده', 12);
    add('بهبود وضعیت صنایع پیشرو', snap.hasTse && snap.leaderCnt >= 5 && snap.leaderAvg >= 0.5, snap.hasTse ? fpct(snap.leaderAvg) : 'بدون داده', 10);
    add('جذابیت ارزش‌گذاری بنیادی (P/E ≤ ۶٫۸)', M.peMarket.val <= 6.8, 'P/E ' + fnum(M.peMarket.val, 1), 12);
    add('کاهش فشار اوراق اخزا یا نسبت M2 پایین', M.akhzaYield.val <= 32 || M.mcapToM2.val <= 0.9, 'اخزا ' + fnum(M.akhzaYield.val, 1) + '٪', 10);

    if (!snap.hasTse) {
  return { available: false, score: null, phase: 'در انتظار داده زنده TSETMC', checks };
}
const score = Math.round(checks.reduce((a, c) => a + (c.ok ? c.w : 0), 0));
const phase = score >= 75 ? 'آغاز چرخه صعودی / فرصت قوی بازگشت' : score >= 55 ? 'نشانه‌های اولیه کف‌سازی و بهبود' : score >= 35 ? 'تخلیه نسبی ولی نیازمند تأیید پول' : 'هنوز نشانه معتبر بازگشت دیده نمی‌شود';
return { available: true, score, phase, checks };
  }

  /* ---------- تجمیع IMRI، احتمالات ۵ افق و ماشین هشدار ۴ سطحی ---------- */
  function computeAll() {
    if (!STATE.cfg) return null;
    const M = getMacro(), snap = marketSnapshot(), W = STATE.cfg.weights;
    const eMacro = runMacroEngine(M, snap);
    const ePol   = runPoliticalEngine();
    const eLiq   = runLiquidityEngine(M, snap);
    const eStr   = runStructureEngine(M, snap);
    const eSent  = runSentimentEngine(snap);
    const eGlob  = runGlobalEngine();
    const partial = { macro: eMacro, political: ePol, liquidity: eLiq, structure: eStr, sentiment: eSent, global: eGlob };
    const eAnom  = runAnomalyEngine(partial, snap);
    partial.anomaly = eAnom;
    const eHist  = runHistoricalEngine(M, partial);

    const engines = [eMacro, ePol, eLiq, eStr, eSent, eGlob, eAnom, eHist];
    let wSum = 0, weighted = 0, availCnt = 0;
    const vals = [];
    engines.forEach((e) => {
      e.weight = W[e.key] || 0.1;
      if (e.available && Number.isFinite(e.score)) {
        wSum += e.weight; weighted += e.score * e.weight; availCnt++; vals.push(e.score);
      }
    });
    const baseImri = wSum > 0 ? weighted / wSum : 50;

    // تشدید غیرخطی هم‌زمانی بحران (فقط با ≥ ۳ موتور مستقل بالای ۶۵)
    const inter = STATE.cfg.interaction || { minEngines: 3, engineThreshold: 65, maxBoost: 15, lambda: 0.45 };
    const hot = engines.filter((e) => e.available && e.score >= inter.engineThreshold);
    let boost = 0;
    if (hot.length >= inter.minEngines) {
      const avgEx = hot.reduce((a, e) => a + (e.score - inter.engineThreshold), 0) / hot.length;
      boost = Math.min(inter.maxBoost, (hot.length - inter.minEngines + 1) * 3.2 + avgEx * inter.lambda);
    }
    const imri = Math.round(clamp(baseImri + boost, 0, 100));
    const level = (STATE.cfg.levels || []).find((l) => imri <= l.max) || { code: 'ELEVATED', fa: 'ریسک قابل توجه', cls: 'gold' };

    // اطمینان مدل = کامل بودن داده (۶۵٪) + هم‌نظری موتورها (۳۵٪)
    const dataComp = availCnt / engines.length;
    const mean = vals.length ? vals.reduce((a, x) => a + x, 0) / vals.length : 50;
    const std = vals.length > 1 ? Math.sqrt(vals.reduce((a, x) => a + (x - mean) ** 2, 0) / vals.length) : 20;
    const agree = clamp(1 - std / 42, 0.25, 1);
    const confidence = Math.round(clamp((dataComp * 0.65 + agree * 0.35) * 100, 20, 96));

    // احتمالات ۵ افق زمانی با قید یکنوایی و بازه عدم قطعیت
    const horizons = [];
    let prevCorr = 0, prevCrash = 0;
    const uncHalf = Math.round(clamp((100 - confidence) * 0.22 + 4, 4, 18));
    ['7d','14d','30d','60d','90d'].forEach((hk) => {
      const h = STATE.cfg.horizons[hk];
      if (!h) return;
      let pCorr  = Math.round(clamp(sig(h.b0Corr  + h.bImriCorr  * imri) * 100, 2, 95));
      let pCrash = Math.round(clamp(sig(h.b0Crash + h.bImriCrash * imri) * 100, 1, 90));
      pCorr  = Math.max(pCorr, prevCorr);
      pCrash = Math.min(pCorr - 1, Math.max(pCrash, prevCrash));
      prevCorr = pCorr; prevCrash = pCrash;
      horizons.push({
        key: hk, days: h.days, corrDef: h.corrDef, crashDef: h.crashDef,
        pCorr, corrLo: Math.max(1, pCorr - uncHalf), corrHi: Math.min(98, pCorr + uncHalf),
        pCrash, crashLo: Math.max(1, pCrash - Math.round(uncHalf * 0.85)), crashHi: Math.min(95, pCrash + Math.round(uncHalf * 0.85)),
      });
    });

    // تفکیک عوامل افزاینده و کاهنده ریسک
    const riskUp = [], riskDown = [];
    engines.slice().sort((a, b) => (b.score || 0) - (a.score || 0)).forEach((e) => {
      (e.driversUp || []).forEach((t) => riskUp.push({ engine: e.name, score: e.score, text: t }));
    });
    engines.slice().sort((a, b) => (a.score || 100) - (b.score || 100)).forEach((e) => {
      (e.driversDown || []).forEach((t) => riskDown.push({ engine: e.name, score: e.score, text: t }));
    });

    const imoi = runReboundEngine(M, snap);

    // ماشین هشدار ۴ سطحی با شرط هم‌زمانی چند موتور مستقل
    const hi60 = engines.filter((e) => e.available && e.score >= 60);
    const hi55 = engines.filter((e) => e.available && e.score >= 55);
    const hasCoreStress = (eLiq.score >= 62 || eStr.score >= 62);
    let alLevel = 'INFO';
    if (imri >= 75 && hot.length >= 4 && hasCoreStress) alLevel = 'CRITICAL';
    else if (imri >= 60 && hi60.length >= 3) alLevel = 'WARNING';
    else if (imri >= 40 && hi55.length >= 2) alLevel = 'WATCH';

    const h30 = horizons.find((x) => x.key === '30d') || horizons[2];
    const topAnalog = (eHist.analogs && eHist.analogs[0]) || null;
    const alertObj = {
      level: alLevel,
      cls: alLevel === 'CRITICAL' ? 'short' : alLevel === 'WARNING' ? 'gold' : alLevel === 'WATCH' ? 'gold' : 'long',
      what: alLevel === 'CRITICAL'
        ? 'هم‌زمانی بحرانی چند لایه خطر — احتمال بالای ریزش یا قفل نقدشوندگی'
        : alLevel === 'WARNING'
        ? 'افزایش جدی احتمال اصلاح بازار در هفته‌های آینده'
        : alLevel === 'WATCH'
        ? 'شروع شکل‌گیری نشانه‌های تنش و افزایش مراقبت'
        : 'شرایط ریسک سیستماتیک در محدوده قابل کنترل است',
      causes: (alLevel === 'INFO' ? engines.slice(0, 2) : hi55).map((e) => e.name + ' (' + fnum(e.score) + ')').join(' · '),
      evidence: riskUp.slice(0, 3).map((x) => x.text).join(' | ') || 'شواهد بحرانی هم‌زمان ثبت نشده است.',
      analog: topAnalog ? topAnalog.label + ' (شباهت ' + fnum(topAnalog.sim) + '٪) — تفاوت کلیدی: ' + topAnalog.keyDifferences : '—',
      probTxt: h30 ? 'اصلاح ≥ ۱۰٪ در ۳۰ روز: ' + fnum(h30.pCorr) + '٪ [' + fnum(h30.corrLo) + '–' + fnum(h30.corrHi) + '٪] · ریزش ≥ ۲۰٪: ' + fnum(h30.pCrash) + '٪' : '—',
      horizon: alLevel === 'CRITICAL' ? 'فوری تا ۳۰ روز آینده' : alLevel === 'WARNING' ? '۱۴ تا ۶۰ روز آینده' : '۳۰ تا ۹۰ روز (پایش مستمر)',
      invalidation: alLevel === 'CRITICAL'
        ? 'کاهش IMRI به زیر ۶۲ همراه با ورود پول حقیقی ۳ روز متوالی و کاهش صف‌های فروش به زیر ۵٪ بازار.'
        : alLevel === 'WARNING'
        ? 'افت IMRI به زیر ۵۲ + مثبت شدن پهنای بازار (> ۵۵٪) و توقف رشد نرخ اخزا.'
        : 'پایداری IMRI زیر ۳۵ و ورود نقدینگی مستمر به سهام پیشرو.',
    };

    // ذخیره تاریخچه روزانه (بدون تکرار و بدون نشت آینده)
    const dKey = todayKey();
    if (!snap.isDemo && snap.hasTse && availCnt >= 4) {
  const rec = { day: dKey, imri, imoi: imoi.available ? imoi.score : null, idx: snap.idxVal || 0, ts: Date.now() };
      const idx = STATE.daily.findIndex((x) => x.day === dKey);
      if (idx >= 0) STATE.daily[idx] = rec; else STATE.daily.push(rec);
      if (STATE.daily.length > 180) STATE.daily = STATE.daily.slice(-180);
      jset(LS_HIST, STATE.daily);
    }

    // ارسال هشدار به زنگوله GOLIX در صورت WARNING یا CRITICAL (یک بار در روز)
    const alKey = dKey + ':' + alLevel;
    if ((alLevel === 'WARNING' || alLevel === 'CRITICAL') && localStorage.getItem(LS_AL) !== alKey && typeof alertNow === 'function') {
      localStorage.setItem(LS_AL, alKey);
      alertNow('🛡 هشدار ریسک بازار (' + alLevel + ') · IMRI ' + fnum(imri), alertObj.what + '\n' + alertObj.probTxt + '\nابطال: ' + alertObj.invalidation, alLevel === 'CRITICAL' ? 'short' : 'gold', 'bad');
    }

    const scenarios = [
      { title: 'سناریوی پایه (محتمل‌ترین)', cls: imri >= 60 ? 'gold' : 'up', body: imri >= 60 ? 'نوسان فرسایشی یا اصلاح پله‌ای تا زمان تخلیه فشار نرخ اخزا و تثبیت جریان پول.' : 'تعادل نسبی بازار با حرکت گزینشی در صنایع کم‌ریسک و کامودیتی‌محور.' },
      { title: 'سناریوی ریزشی (ماشه بحران)', cls: 'down', body: 'در صورت عبور اخزا از ۳۶٪ یا خبر تأییدشدهٔ تنش نظامی/تحریمی جدید همراه با خروج پول > ۵۰۰ م.ت، IMRI وارد محدوده بحرانی می‌شود.' },
      { title: 'سناریوی بازگشتی (ماشه صعود)', cls: 'up', body: 'توقف رشد نرخ بهره، کاهش شکاف ارز تجاری با آزاد و عبور شاخص IMOI از ۷۰ نقطهٔ شروع موج صعودی جدید خواهد بود.' },
    ];

    STATE.lastResult = {
      at: Date.now(), imri, baseImri: Math.round(baseImri), boost: Math.round(boost),
      level, confidence, engines, horizons, riskUp, riskDown, imoi,
      analogs: eHist.analogs || [], alert: alertObj, scenarios, snap, macro: M,
      dq: { availCnt, total: engines.length, tse: snap.hasTse, global: !!(STATE.global && STATE.global.ok), news: !!(STATE.news && STATE.news.ok) },
    };
    return STATE.lastResult;
  }

  /* ---------- تزریق UI و تب جدید داخل GOLIX ---------- */
  function injectUI() {
    if ($el('tp-imri')) return;
    const st = document.createElement('style');
    st.id = 'imri-css';
    st.textContent = `
      .imri-pill{display:inline-flex;align-items:center;gap:5px;padding:4px 9px;border-radius:999px;border:1px solid var(--line);background:#121d38;color:#f1f5ff;font-size:11px;font-weight:800;cursor:pointer}
      .imri-pill.up{border-color:#14805f;background:#0b2a22;color:var(--up)}
      .imri-pill.gold{border-color:#9a6b20;background:#2b200c;color:var(--gold)}
      .imri-pill.down{border-color:#8a2339;background:#2e1019;color:var(--down)}
      .imri-hero{display:grid;grid-template-columns:1fr;gap:12px}
      @media(min-width:860px){.imri-hero{grid-template-columns:1.15fr 1fr}}
      .imri-gauge{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:12px;border-radius:12px;background:#091020;border:1px solid var(--line);margin-bottom:10px}
      .imri-num{font-size:38px;font-weight:900;line-height:1;font-variant-numeric:tabular-nums}
      .imri-bar{height:8px;border-radius:999px;background:#1a2540;overflow:hidden;margin-top:5px}
      .imri-bar>i{display:block;height:100%;border-radius:999px;transition:width .35s}
      .imri-eng{display:grid;grid-template-columns:1fr;gap:8px}
      @media(min-width:740px){.imri-eng{grid-template-columns:1fr 1fr}}
      .imri-ec{padding:10px;border-radius:10px;border:1px solid var(--line);background:rgba(9,16,32,.65)}
      .imri-al{border-radius:12px;padding:12px;border:1px solid var(--line);background:#0c1428;display:grid;gap:6px;font-size:12px;line-height:1.8}
      .imri-al.short{border-color:#8a2339;background:rgba(46,16,25,.65)}
      .imri-al.gold{border-color:#9a6b20;background:rgba(43,32,12,.55)}
      .imri-al.long{border-color:#14805f;background:rgba(11,42,34,.45)}
      .imri-news{display:flex;flex-direction:column;gap:6px;max-height:280px;overflow-y:auto}
      .imri-ni{padding:8px 10px;border-radius:9px;border:1px solid var(--line);background:#091020;font-size:11.5px;line-height:1.7}
      .imri-rel{font-size:10px;font-weight:800;padding:1px 6px;border-radius:5px;margin-inline-start:5px}
      .imri-rel.CONFIRMED{background:#2e1019;color:#fb7185;border:1px solid #8a2339}
      .imri-rel.ANALYSIS{background:#17306a;color:#93c5fd;border:1px solid #3b82f6}
      .imri-rel.RUMOR{background:#2b200c;color:#fbbf6a;border:1px solid #9a6b20}
      #imriCanvas{height:185px!important}
    `;
    document.head.appendChild(st);

    // نشانگر فشرده IMRI در هدر
    const conn = document.querySelector('header .conn');
    if (conn) {
      const pill = document.createElement('button');
      pill.type = 'button'; pill.id = 'imriTopPill'; pill.className = 'imri-pill';
      pill.textContent = '🛡 IMRI: —';
      pill.addEventListener('click', () => { if (typeof showTab === 'function') showTab('imri'); });
      conn.prepend(pill);
    }

    // افزودن تب به نوار تب‌های GOLIX
    const tabs = $el('tabs');
    if (tabs) {
      const btn = document.createElement('button');
      btn.setAttribute('data-t', 'imri');
      btn.innerHTML = '<span class="ic">🛡</span><span>ریسک بازار</span>';
      const anaBtn = tabs.querySelector('[data-t="ana"]');
      if (anaBtn && anaBtn.nextSibling) tabs.insertBefore(btn, anaBtn.nextSibling);
      else tabs.appendChild(btn);
    }
    if (typeof TABS !== 'undefined' && Array.isArray(TABS) && !TABS.includes('imri')) TABS.push('imri');

    // پنل اصلی تب ریسک بازار
    const pane = document.createElement('div');
    pane.className = 'tp'; pane.id = 'tp-imri';
    pane.innerHTML = '<div class="card"><div class="sub">در حال راه‌اندازی موتور هوشمند IMRI و دریافت داده‌های کلان، جهانی و خبری...</div></div>';
    const guide = $el('tp-guide');
    if (guide && guide.parentNode) guide.parentNode.insertBefore(pane, guide);
  }

  const $el = (id) => document.getElementById(id);
  const barCol = (sc) => sc >= 75 ? '#fb7185' : sc >= 55 ? '#fbbf6a' : '#34d399';

  function drawImriChart(cv) {
    if (!cv) return;
    const rows = STATE.daily.slice(-45);
    const dpr = window.devicePixelRatio || 1, W = cv.clientWidth, H = cv.clientHeight;
    if (!W || !H) return;
    cv.width = W * dpr; cv.height = H * dpr;
    const g = cv.getContext('2d'); g.scale(dpr, dpr); g.direction = 'ltr';
    g.strokeStyle = '#1d2a44'; g.fillStyle = '#8091b3'; g.font = '10px sans-serif';
    [20, 40, 60, 75, 90].forEach((v) => {
      const y = H - 16 - (v / 100) * (H - 30);
      g.beginPath(); g.moveTo(0, y); g.lineTo(W - 32, y); g.stroke();
      g.fillText(String(v), W - 28, y + 3);
    });
    if (rows.length < 2) {
      g.fillStyle = '#9eb0d1'; g.font = '12px Vazirmatn,Tahoma,sans-serif';
      g.fillText('تاریخچه روزانه از امروز ذخیره می‌شود (' + rows.length + ' روز ثبت‌شده)', 16, H / 2);
      return;
    }
    const X = (i) => 10 + (i / (rows.length - 1)) * (W - 48);
    const Y = (v) => H - 16 - (clamp(v, 0, 100) / 100) * (H - 30);
    const plot = (key, col) => {
  g.strokeStyle = col; g.lineWidth = 2; g.beginPath();
  let started = false;
  rows.forEach((r, i) => {
    if (!Number.isFinite(r[key])) { started = false; return; }
    started ? g.lineTo(X(i), Y(r[key])) : g.moveTo(X(i), Y(r[key]));
    started = true;
  });
  g.stroke();
};
    plot('imri', '#fb7185');
    plot('imoi', '#34d399');
  }

  function buildReportText(R) {
    const h30 = R.horizons.find((x) => x.key === '30d');
    return [
      '🛡 گزارش روزانه IMRI · ترمینال GOLIX (' + todayKey() + ')',
      'شاخص ریسک بازار (IMRI): ' + R.imri + '/100 — ' + R.level.fa + ' (اطمینان مدل: ' + R.confidence + '٪)',
      'شاخص فرصت بازگشت (IMOI): ' + R.imoi.score + '/100 — ' + R.imoi.phase,
      'سطح هشدار فعال: ' + R.alert.level + ' | ' + R.alert.what,
      h30 ? 'احتمال اصلاح ≥10٪ در ۳۰ روز: ' + h30.pCorr + '٪ [' + h30.corrLo + '–' + h30.corrHi + '٪] | ریزش ≥20٪: ' + h30.pCrash + '٪' : '',
      'مهم‌ترین عوامل افزایش ریسک: ' + (R.riskUp.slice(0, 3).map((x) => x.text).join('؛ ') || 'ندارد'),
      'مهم‌ترین عوامل کاهش ریسک: ' + (R.riskDown.slice(0, 3).map((x) => x.text).join('؛ ') || 'ندارد'),
      'شرط ابطال هشدار: ' + R.alert.invalidation,
    ].filter(Boolean).join('\n');
  }

  function renderUI() {
    const R = STATE.lastResult;
    const pill = $el('imriTopPill');
   if (pill && R) {
  if (R.dq.availCnt < 4) {
    pill.className = 'imri-pill';
    pill.textContent = '🛡 IMRI — · ناقص';
  } else {
    pill.className = 'imri-pill ' + R.level.cls;
    pill.textContent = '🛡 IMRI ' + fnum(R.imri) + ' · ' + R.alert.level;
  }
}
    const pane = $el('tp-imri');
    if (!pane) return;
    if (!R) {
      pane.innerHTML = '<div class="card"><div class="chk w">⚠ ' + esc(STATE.err || 'در حال دریافت داده‌های اولیه...') + '</div></div>';
      return;
    }

    const tStr = new Date(R.at).toLocaleTimeString('fa-IR', { timeZone: 'Asia/Tehran', hour12: false });
    const dqHtml = [
      'بورس ایران: ' + (R.dq.tse ? '✅' : '⏳'),
      'بازار جهانی: ' + (R.dq.global ? '✅' : '❌'),
      'فید اخبار: ' + (R.dq.news ? '✅' : '❌'),
      'بروزرسانی: ' + tStr,
    ].join(' · ');

    const engHtml = R.engines.map((e) => {
      const sc = e.available ? e.score : null;
      return `<div class="imri-ec">
        <div class="ph" style="margin-bottom:4px"><b style="font-size:12.5px">${esc(e.name)}</b><span class="chip ${sc == null ? '' : sc >= 70 ? 'down' : sc >= 50 ? 'gold' : 'up'}">${sc == null ? 'بدون داده' : fnum(sc) + '/۱۰۰'}</span></div>
        <div class="sub" style="margin:0">${esc(e.detail)}</div>
        <div class="imri-bar"><i style="width:${sc == null ? 0 : sc}%;background:${sc == null ? '#3a4c75' : barCol(sc)}"></i></div>
      </div>`;
    }).join('');

    const hzHtml = R.horizons.map((h) => `<tr>
      <td><b>${fnum(h.days)} روز آینده</b></td>
      <td>${esc(h.corrDef)}</td>
      <td class="${h.pCorr >= 50 ? 'down' : h.pCorr >= 30 ? 'gold' : 'up'}"><b>${fnum(h.pCorr)}٪</b> <span class="sub">[${fnum(h.corrLo)}–${fnum(h.corrHi)}٪]</span></td>
      <td>${esc(h.crashDef)}</td>
      <td class="${h.pCrash >= 35 ? 'down' : h.pCrash >= 18 ? 'gold' : 'up'}"><b>${fnum(h.pCrash)}٪</b> <span class="sub">[${fnum(h.crashLo)}–${fnum(h.crashHi)}٪]</span></td>
    </tr>`).join('');

    const upHtml = R.riskUp.slice(0, 6).map((x) => `<div class="chk r">▲ <b>${esc(x.engine)}:</b> ${esc(x.text)}</div>`).join('') || '<div class="sub">عامل پرریسک قابل توجهی فعال نیست.</div>';
    const dnHtml = R.riskDown.slice(0, 6).map((x) => `<div class="chk g">▼ <b>${esc(x.engine)}:</b> ${esc(x.text)}</div>`).join('') || '<div class="sub">عامل کاهندهٔ قوی ثبت نشده است.</div>';

    const anHtml = R.analogs.map((a) => `<div class="imri-ec" style="margin-bottom:8px">
      <div class="ph" style="margin-bottom:4px"><b>${esc(a.label)} (${esc(a.period)})</b><span class="chip ${a.kind === 'rebound' ? 'up' : 'gold'}">شباهت ${fnum(a.sim)}٪</span></div>
      <div class="sub" style="margin:0">نتیجه تاریخی ۳۰ روزه: <b>${fpct(a.outcome30d, 0)}</b> · ۹۰ روزه: <b>${fpct(a.outcome90d, 0)}</b> · بیشینه افت اسمی: ${fpct(a.maxDdNominal, 0)}</div>
      <div class="chk w" style="margin-top:4px">⚠ تفاوت کلیدی با امروز: ${esc(a.keyDifferences)}</div>
    </div>`).join('');

    const rebHtml = R.imoi.checks.map((c) => `<div class="chk ${c.ok ? 'g' : ''}">${c.ok ? '✓' : '○'} ${esc(c.label)} <span class="sub">(${esc(c.val)})</span></div>`).join('');

    const gMetrics = (STATE.global && STATE.global.ok && STATE.global.metrics) ? Object.values(STATE.global.metrics).filter(Boolean) : [];
    const gHtml = gMetrics.length
      ? gMetrics.map((m) => `<div class="kv"><span>${esc(m.label)}</span><b class="${m.chg5d >= 0 ? 'up' : 'down'}">${m.price} (${fpct(m.chg5d)} ۵روزه)</b></div>`).join('')
      : '<div class="sub">داده جهانی دریافت نشد؛ آدرس Worker نسخه ۴ را در بخش تنظیمات پایین چک کن.</div>';

    const nItems = (STATE.news && STATE.news.ok && Array.isArray(STATE.news.items)) ? STATE.news.items.slice(0, 12) : [];
    const nHtml = nItems.length
      ? nItems.map((it) => {
          const pT = it.publishedAt ? new Date(it.publishedAt).toLocaleDateString('fa-IR') : 'نامشخص';
          const relFa = it.reliability === 'CONFIRMED' ? 'تأییدشده' : it.reliability === 'RUMOR' ? 'شایعه' : 'تحلیل';
          return `<div class="imri-ni">
            <div><span class="imri-rel ${esc(it.reliability)}">${relFa}</span> <b>${esc(it.source)}</b> <span class="sub">· انتشار: ${pT}</span></div>
            <div>${esc(it.title)}</div>
          </div>`;
        }).join('')
      : '<div class="sub">خبر زنده دریافت نشد (نیازمند Worker نسخه ۴).</div>';

    const scHtml = R.scenarios.map((s) => `<div class="imri-ec" style="margin-bottom:7px"><b class="${s.cls}">${esc(s.title)}</b><div class="sub">${esc(s.body)}</div></div>`).join('');
    const valRef = (STATE.cfg && STATE.cfg.validationRef) || {};

    const macroInputs = Object.entries(R.macro).map(([k, v]) =>
  `<label class="f">${esc(v.desc)} (${esc(v.unit)})<input type="number" step="0.1" data-mk="${esc(k)}" placeholder="وارد کنید" value="${v.val == null ? '' : esc(v.val)}"></label>`
).join('');

    pane.innerHTML = `
      <div class="card">
        <div class="ph">
          <h3>🛡 موتور هوشمند ریسک و ریزش بورس ایران (IMRI)</h3>
          <div style="display:flex;gap:6px;flex-wrap:wrap">
            <button type="button" id="imriRefBtn" class="btnx sm">🔄 بروزرسانی</button>
            <button type="button" id="imriCopyBtn" class="btnx sm">📋 کپی گزارش روزانه</button>
          </div>
        </div>
        <div class="imri-hero">
          <div>
            <div class="imri-gauge">
              <div>
                <div class="lbl">شاخص اختصاصی ریسک بورس (IMRI)</div>
                <div class="imri-num ${R.level.cls}">${fnum(R.imri)}<span style="font-size:14px;color:var(--mute)"> / ۱۰۰</span></div>
                <div class="sub">پایه: ${fnum(R.baseImri)} ${R.boost ? '+ تشدید هم‌زمانی: ' + fnum(R.boost) : ''}</div>
              </div>
              <div style="text-align:left">
                <span class="badge ${R.level.cls === 'down' ? 'short' : R.level.cls === 'gold' ? 'gold' : 'long'}">${esc(R.level.fa)}</span>
                <div class="sub" style="margin-top:6px">اطمینان مدل: <b>${fnum(R.confidence)}٪</b> (${fnum(R.dq.availCnt)}/${fnum(R.dq.total)} موتور)</div>
              </div>
            </div>
            <div class="sub">${dqHtml}</div>
          </div>
          <div class="imri-al ${R.alert.cls}">
            <div class="ph" style="margin:0"><b>🚨 وضعیت هشدار هوشمند</b><span class="chip ${R.alert.cls === 'short' ? 'down' : R.alert.cls === 'gold' ? 'gold' : 'up'}">${esc(R.alert.level)}</span></div>
            <div><b>۱. چه شده؟</b> ${esc(R.alert.what)}</div>
            <div><b>۲. عوامل محرک:</b> ${esc(R.alert.causes)}</div>
            <div><b>۳. شواهد تأییدکننده:</b> ${esc(R.alert.evidence)}</div>
            <div><b>۴. شباهت تاریخی:</b> ${esc(R.alert.analog)}</div>
            <div><b>۵. احتمال و افق خطر:</b> ${esc(R.alert.probTxt)} (${esc(R.alert.horizon)})</div>
            <div><b>۶. شرط ابطال هشدار:</b> ${esc(R.alert.invalidation)}</div>
          </div>
        </div>
      </div>

      <div class="card">
        <div class="ph"><h3>⏳ احتمال تخمینی اصلاح و ریزش در ۵ افق زمانی (مدل تجربی)</h3><span class="sub">با بازه عدم قطعیت و قید یکنوایی</span></div>
        <div class="tw"><table style="min-width:480px">
          <thead><tr><th>افق زمانی</th><th>تعریف اصلاح</th><th>احتمال اصلاح</th><th>تعریف ریزش</th><th>احتمال ریزش</th></tr></thead>
          <tbody>${hzHtml}</tbody>
        </table></div>
      </div>

      <div class="g2">
        <div class="card">
          <div class="ph"><h3>🔺 مهم‌ترین عوامل افزایش ریسک</h3><span class="badge short">فشار منفی</span></div>
          ${upHtml}
        </div>
        <div class="card">
          <div class="ph"><h3>🟢 مهم‌ترین عوامل کاهش ریسک</h3><span class="badge long">حمایت‌کننده</span></div>
          ${dnHtml}
        </div>
      </div>

      <div class="card">
        <div class="ph"><h3>🧩 خروجی مستقل ۸ موتور تشخیص بحران</h3><span class="sub">هر لایه جداگانه محاسبه و سپس ترکیب می‌شود</span></div>
        <div class="imri-eng">${engHtml}</div>
      </div>

      <div class="g2">
        <div class="card">
          <div class="ph"><h3>🌱 موتور مستقل تشخیص فرصت بازگشت (IMOI)</h3><span class="badge ${R.imoi.score >= 60 ? 'long' : 'neutral'}">${fnum(R.imoi.score)} / ۱۰۰</span></div>
          <div class="sig ${R.imoi.score >= 60 ? 'long' : 'neutral'}" style="font-size:13px">${esc(R.imoi.phase)}</div>
          ${rebHtml}
        </div>
        <div class="card">
          <div class="ph"><h3>📈 نمودار تاریخی IMRI (قرمز) و فرصت بازگشت (سبز)</h3><span class="sub">${fnum(STATE.daily.length)} روز ثبت‌شده</span></div>
          <canvas id="imriCanvas"></canvas>
          <div class="note">${valRef.calibrated ? ('اعتبارسنجی مرجع: Brier مدل <b>' + valRef.imriBrier30d + '</b> در برابر مبنای ساده <b>' + valRef.baseRateBrier30d + '</b> · خطای کاذب: ' + fnum(valRef.falseAlarmRate * 100) + '٪ · میانه پیش‌تازی: ' + fnum(valRef.medianLeadDays) + ' روز.') : esc(valRef.note || 'مدل تجربی/اکتشافی — هنوز بکتست آماری واقعی روی دیتای تاریخی اجرا نشده است.')}</div>
        </div>
      </div>

      <div class="g2">
        <div class="card">
          <div class="ph"><h3>🕰 مقایسه ساختاری با دوره‌های تاریخی (۱۳۸۵–۱۴۰۴)</h3><span class="sub">نه صرفاً شباهت ظاهری</span></div>
          ${anHtml}
        </div>
        <div class="card">
          <div class="ph"><h3>🧭 سناریوهای پیش‌رو</h3></div>
          ${scHtml}
        </div>
      </div>

      <div class="g2">
        <div class="card">
          <div class="ph"><h3>🌍 بازارهای جهانی و کامودیتی‌ها</h3><span class="sub">${STATE.global && STATE.global.ok ? 'زنده از Worker' : 'آفلاین'}</span></div>
          ${gHtml}
        </div>
        <div class="card">
          <div class="ph"><h3>📰 پایش اخبار سیاسی و اقتصادی (تأییدشده / تحلیل / شایعه)</h3></div>
          <div class="imri-news">${nHtml}</div>
        </div>
      </div>

      <details class="card cfg-acc" id="imriMacroAcc">
        <summary><span class="acc-r">⚙ ویرایش آمار کلان ایران و آدرس Worker جهانی</span><span class="acc-l"><span class="chip">بروزرسانی دستی</span><span class="chev">▾</span></span></summary>
        <div class="acc-bd">
          <label class="f">آدرس Worker کلودفلر برای مسیرهای /global و /news
            <input id="imriWorkerInp" dir="ltr" value="${esc(workerBase())}">
          </label>
          <div class="calc">${macroInputs}</div>
          <div class="btnrow">
            <button type="button" id="imriSaveMacro" class="btnx">💾 ذخیره و محاسبه مجدد</button>
            <button type="button" id="imriResetMacro" class="btnx warn">بازگردانی پیش‌فرض</button>
          </div>
        </div>
      </details>
    `;

    $el('imriRefBtn')?.addEventListener('click', () => runCycle(true));
    $el('imriCopyBtn')?.addEventListener('click', () => {
      const txt = buildReportText(R);
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(txt).then(() => { if (typeof toast === 'function') toast('📋 گزارش IMRI کپی شد', 'می‌توانی در تلگرام یا یادداشت پیست کنی.', 'long', true); });
      }
    });
    $el('imriSaveMacro')?.addEventListener('click', () => {
      const u = ($el('imriWorkerInp')?.value || '').trim();
      if (u) localStorage.setItem(LS_URL, u);
      const ov = { ...STATE.macroOv };
      pane.querySelectorAll('[data-mk]').forEach((inp) => {
        const v = parseFloat(inp.value);
        if (Number.isFinite(v)) ov[inp.dataset.mk] = { val: v, publishedAt: new Date().toISOString().slice(0, 10) };
      });
      STATE.macroOv = ov; jset(LS_MACRO, ov);
      runCycle(true);
    });
    $el('imriResetMacro')?.addEventListener('click', () => {
      STATE.macroOv = {}; localStorage.removeItem(LS_MACRO); localStorage.removeItem(LS_URL);
      runCycle(true);
    });
    requestAnimationFrame(() => drawImriChart($el('imriCanvas')));
  }

  async function runCycle(forceExt) {
    if (STATE.busy) return;
    STATE.busy = true;
    try {
      await loadConfig();
      await loadExternal(!!forceExt);
      computeAll();
      renderUI();
    } finally { STATE.busy = false; }
  }

  function boot() {
    injectUI();
    runCycle(true);
    // همگام‌سازی خودکار به‌محض تکمیل داده TSETMC و سپس هر ۴۵ ثانیه
    let fastTicks = 0;
    const t0 = setInterval(() => {
      fastTicks++;
      if (typeof ST !== 'undefined' && ST.length > 15) { runCycle(false); clearInterval(t0); }
      else if (fastTicks > 12) clearInterval(t0);
    }, 2500);
    setInterval(() => { if (!document.hidden) runCycle(false); }, 45000);
    window.addEventListener('resize', () => { if ($el('tp-imri')?.classList.contains('on')) drawImriChart($el('imriCanvas')); });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
