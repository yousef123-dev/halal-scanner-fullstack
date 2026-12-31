/* ============================================================
   Product web-search fallback API
   Used when a barcode has no ingredient list in Open Food Facts.
   Tries: (1) Open Food Facts search by product name,
          (2) Bing web search,
          (3) ingredient text extracted from top result pages.
   Always returns JSON (200) with whatever was found, so the
   front-end can fall back to Google/AI links gracefully.
   ============================================================ */

const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36";

function decodeEntities(s) {
  return String(s || "")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&#(\d+);/g, (_, n) => {
      try { return String.fromCharCode(+n); } catch { return " "; }
    })
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => {
      try { return String.fromCharCode(parseInt(n, 16)); } catch { return " "; }
    });
}

function stripTags(html) {
  return decodeEntities(
    String(html || "")
      .replace(/<script[\s\S]*?<\/script>/gi, " ")
      .replace(/<style[\s\S]*?<\/style>/gi, " ")
      .replace(/<svg[\s\S]*?<\/svg>/gi, " ")
      .replace(/<[^>]+>/g, " ")
  ).replace(/\s+/g, " ").trim();
}

function norm(s) {
  return String(s || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

function normTokens(s) {
  return norm(s).split(" ").filter(w => w.length > 2);
}

async function fetchText(url, ms = 6000, extraHeaders = {}) {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), ms);
  try {
    return await fetch(url, {
      signal: ctl.signal,
      redirect: "follow",
      headers: {
        "User-Agent": UA,
        Accept: "text/html,application/json;q=0.9,*/*;q=0.5",
        ...extraHeaders,
      },
    });
  } finally {
    clearTimeout(t);
  }
}

async function fetchJson(url, ms = 7000) {
  const res = await fetchText(url, ms, { Accept: "application/json" });
  if (!res.ok) throw new Error("http " + res.status);
  return res.json();
}

function offIng(p) {
  const d = p.ingredients_text_en || p.ingredients_text || p.ingredients_text_ja || "";
  if (String(d).trim()) return String(d).trim();
  if (Array.isArray(p.ingredients)) {
    const n = p.ingredients.map(i => i && (i.text || i.id)).filter(Boolean);
    if (n.length) return n.join(", ");
  }
  return "";
}

async function offByBarcodeFetch(barcode) {
  if (!barcode) return null;
  const url =
    "https://world.openfoodfacts.org/api/v2/product/" +
    encodeURIComponent(barcode) +
    ".json?fields=code,product_name,product_name_en,brands,image_front_small_url,ingredients_text,ingredients_text_en,ingredients_text_ja,ingredients,labels_tags";
  try {
    const data = await fetchJson(url, 7000);
    if (!data || data.status !== 1 || !data.product) return null;
    const p = data.product;
    return {
      code: p.code || barcode,
      name: p.product_name_en || p.product_name || "",
      brand: p.brands || "",
      image: p.image_front_small_url || "",
      ingredients: offIng(p),
      url: "https://world.openfoodfacts.org/product/" + (p.code || barcode),
    };
  } catch {
    return null;
  }
}

/* Free AI judge (Pollinations, no API key) — last backend step.
   Returns "halal" | "haram" | null. */
async function aiJudge({ barcode, name, brand, ingredients }) {
  const product = [brand, name].filter(Boolean).join(" ").trim();
  const prompt =
    `You are a halal food checker. Product: "${product || "unknown product"}" barcode ${barcode || "unknown"}. ` +
    `Ingredients: ${ingredients ? String(ingredients).slice(0, 1500) : "(unknown - use your knowledge of this exact product)"}. ` +
    `Rule: pork, alcohol, or pork gelatin = HARAM. Beef/cow gelatin and fish gelatin = HALAL. ` +
    `No pork, no alcohol, no pork gelatin = HALAL. ` +
    `Reply with exactly one line: VERDICT: HALAL or VERDICT: HARAM, then one short sentence why.`;
  const url = "https://text.pollinations.ai/" + encodeURIComponent(prompt) + "?model=openai";
  try {
    const res = await fetchText(url, 15000, { Accept: "text/plain" });
    if (!res.ok) return null;
    const txt = (await res.text()).slice(0, 600);
    const m = txt.match(/VERDICT:\s*(HALAL|HARAM)/i);
    if (!m) return null;
    return { verdict: m[1].toLowerCase(), text: txt.trim() };
  } catch {
    return null;
  }
}

async function offSearchByName(name, brand) {
  const terms = [brand, name].filter(Boolean).join(" ").trim();
  if (!terms) return null;
  const url =
    "https://world.openfoodfacts.org/cgi/search.pl?search_terms=" +
    encodeURIComponent(terms) +
    "&json=1&page_size=6";
  let data;
  try {
    data = await fetchJson(url, 7000);
  } catch {
    return null;
  }
  const products = data.products || data.hits || [];
  const nameTokens = new Set(normTokens(name));
  const brandNorm = norm(brand);
  const nameNorm = norm(name);
  let best = null;
  let bestScore = -1;
  for (const p of products || []) {
    if (!offIng(p)) continue;
    const pn = norm(p.product_name_en || p.product_name);
    let score = 0;
    for (const t of nameTokens) if (pn.includes(t)) score += 2;
    if (brandNorm && norm(p.brands).includes(brandNorm)) score += 2;
    if (pn && nameNorm && (pn.includes(nameNorm) || nameNorm.includes(pn))) score += 5;
    if (score > bestScore) {
      bestScore = score;
      best = p;
    }
  }
  /* Never borrow another product's ingredients: require a real name match. */
  if (!best || bestScore < 4) return null;
  return {
    code: best.code || "",
    name: best.product_name || best.product_name_en || "",
    ingredients: offIng(best),
    url: "https://world.openfoodfacts.org/product/" + (best.code || ""),
  };
}

function decodeBingHref(href) {
  try {
    const m = href.match(/[?&]u=a1([^&]+)/);
    if (m) {
      let b64 = m[1].replace(/-/g, "+").replace(/_/g, "/");
      while (b64.length % 4) b64 += "=";
      const out = Buffer.from(b64, "base64").toString("utf8");
      if (/^https?:\/\//.test(out)) return out;
    }
  } catch { /* fall through */ }
  return href;
}

function parseBing(html, ctx) {
  const results = [];
  const seen = new Set();
  const blocks = String(html || "").match(/<li class="b_algo"[\s\S]*?<\/li>/gi) || [];
  const nameToks = normTokens(ctx.name);
  for (const b of blocks) {
    const am = b.match(/<a[^>]+href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/i);
    if (!am) continue;
    const url = decodeBingHref(decodeEntities(am[1]));
    const title = stripTags(am[2]);
    const pm = b.match(/<p[^>]*>([\s\S]*?)<\/p>/i);
    const snippet = pm ? stripTags(pm[1]) : "";
    if (!/^https?:\/\//.test(url)) continue;
    let host = "";
    try { host = new URL(url).hostname; } catch { continue; }
    if (/bing\.com|microsoft\.com|msn\.com/.test(host)) continue;
    const hay = (title + " " + snippet + " " + url).toLowerCase();
    const hasBarcode = !!(ctx.barcode && ctx.barcode.length >= 12 && hay.includes(ctx.barcode));
    const nameHits = nameToks.filter(t => hay.includes(t)).length;
    if (!hasBarcode && nameHits === 0) continue;
    let score = (hasBarcode ? 5 : 0) + nameHits * 2;
    if (ctx.brand && hay.includes(String(ctx.brand).toLowerCase())) score += 1;
    if (seen.has(url)) continue;
    seen.add(url);
    results.push({ title: title || host, url, snippet, source: "Bing", score });
  }
  results.sort((a, b2) => b2.score - a.score);
  return results.slice(0, 6).map(({ score, ...r }) => r);
}

async function bingSearch(query, ctx) {
  const url = "https://www.bing.com/search?q=" + encodeURIComponent(query) + "&count=8";
  try {
    const res = await fetchText(url, 6000);
    if (!res.ok) return [];
    const html = await res.text();
    return parseBing(html, ctx);
  } catch {
    return [];
  }
}

function isPublicUrl(u) {
  try {
    const x = new URL(u);
    if (!/^https?:$/.test(x.protocol)) return false;
    const h = x.hostname.toLowerCase();
    if (!h || h === "localhost" || h.endsWith(".local")) return false;
    if (h.includes(":")) return false; // block IP-literal / IPv6 hosts
    if (/^\d+\.\d+\.\d+\.\d+$/.test(h)) {
      const p = h.split(".").map(Number);
      if (p[0] === 127 || p[0] === 10 || p[0] === 0) return false;
      if (p[0] === 192 && p[1] === 168) return false;
      if (p[0] === 172 && p[1] >= 16 && p[1] <= 31) return false;
      if (p[0] === 169 && p[1] === 254) return false;
    }
    return true;
  } catch {
    return false;
  }
}

async function extractIngredientsFromPage(url) {
  if (!isPublicUrl(url)) return "";
  try {
    const res = await fetchText(url, 6000);
    if (!res.ok) return "";
    if (!isPublicUrl(res.url || url)) return "";
    const ct = res.headers.get("content-type") || "";
    if (!/html|text/.test(ct)) return "";
    const len = +(res.headers.get("content-length") || 0);
    if (len > 2000000) return "";
    const buf = await res.arrayBuffer();
    const ctLower = ct.toLowerCase();
    let enc = "utf-8";
    if (ctLower.includes("euc-jp")) enc = "euc-jp";
    else if (ctLower.includes("shift_jis") || ctLower.includes("shift-jis")) enc = "shift_jis";
    else if (ctLower.includes("iso-2022-jp")) enc = "iso-2022-jp";
    let html;
    try {
      html = new TextDecoder(enc).decode(buf);
    } catch {
      html = new TextDecoder("utf-8").decode(buf);
    }
    const text = stripTags(html).slice(0, 400000);
    const markers = [/原材料名/, /原材料\s*[:：]/, /ingredients?\s*[:：]/i, /成分\s*[:：]/];
    for (const re of markers) {
      const m = text.match(re);
      if (!m) continue;
      const chunk = text.slice(m.index, m.index + 1600).trim();
      if (/[,、]/.test(chunk) && /(protein|whey|cocoa|lecithin|sugar|milk|soy|oil|flavour|flavor|ホエイ|カカオ|大豆|乳|レシチン|砂糖|油)/i.test(chunk)) {
        return chunk;
      }
    }
    return "";
  } catch {
    return "";
  }
}

/* Rakuten (Japan) product pages often list 原材料 (ingredients) and are
   readable server-side, unlike Amazon which blocks bots. */
async function rakutenProductUrls(term) {
  if (!term) return [];
  const url = "https://search.rakuten.co.jp/search/mall/" + encodeURIComponent(term) + "/";
  try {
    const res = await fetchText(url, 6000);
    if (!res.ok) return [];
    const html = await res.text();
    const urls = [];
    const seen = new Set();
    const re = /href="(https?:\/\/item\.rakuten\.co\.jp\/[^"]+?)"/g;
    let m;
    while ((m = re.exec(html)) && urls.length < 4) {
      const u = decodeEntities(m[1]).split("?")[0];
      if (seen.has(u)) continue;
      seen.add(u);
      urls.push(u);
    }
    return urls;
  } catch {
    return [];
  }
}

export default async function handler(req, res) {
  if (req.method !== "GET") {
    res.status(405).json({ ok: false, error: "GET only" });
    return;
  }
  const barcode = String(req.query.barcode || "").replace(/[^\d]/g, "");
  const name = String(req.query.name || "").slice(0, 140).trim();
  const brand = String(req.query.brand || "").slice(0, 80).trim();
  if (barcode && (barcode.length < 8 || barcode.length > 14)) {
    res.status(400).json({ ok: false, error: "Invalid barcode" });
    return;
  }
  if (!barcode && !name) {
    res.status(400).json({ ok: false, error: "barcode or name required" });
    return;
  }

  res.setHeader("Cache-Control", "public, s-maxage=3600, stale-while-revalidate=86400");
  const started = Date.now();

  const core = [brand, name].filter(Boolean).join(" ").trim() || barcode;
  const queries = [];
  if (barcode) queries.push(barcode + " ingredients");
  queries.push(core + " ingredients halal");
  queries.push(core + " 原材料");
  if (barcode) queries.push(barcode + " 原材料");
  queries.push("site:item.rakuten.co.jp " + core);
  const uniqQueries = [...new Set(queries)];
  const ctx = { barcode, name, brand };

  const [offByName, bingResults, rakUrls, offBarcode] = await Promise.all([
    offSearchByName(name || core, brand).catch(() => null),
    Promise.allSettled(uniqQueries.map(q => bingSearch(q, ctx))).then(settled => {
      const out = [];
      const seen = new Set();
      for (const s of settled) {
        if (s.status !== "fulfilled") continue;
        for (const r of s.value) {
          if (seen.has(r.url)) continue;
          seen.add(r.url);
          out.push(r);
        }
      }
      return out.slice(0, 6);
    }),
    rakutenProductUrls(barcode || core).catch(() => []),
    offByBarcodeFetch(barcode).catch(() => null),
  ]);
  const offByBarcode = offBarcode || null;

  /* Start the free AI judge now (in parallel with page extraction) when no
     ingredient list is known yet, so it never gets skipped by the clock. */
  const knownIngredientsEarly = (offByBarcode && offByBarcode.ingredients) || (offByName && offByName.ingredients) || "";
  const knownNameEarly = name || (offByBarcode && offByBarcode.name) || (offByName && offByName.name) || "";
  const aiPromise = !knownIngredientsEarly
    ? aiJudge({ barcode, name: knownNameEarly, brand, ingredients: "" }).catch(() => null)
    : Promise.resolve(null);

  let ingredientText = "";
  let ingredientSourceUrl = "";
  if (!offByName) {
    const nameToks2 = normTokens(name);
    const strong = (bingResults || []).filter(r => {
      const hay = (r.title + " " + r.snippet + " " + r.url).toLowerCase();
      if (barcode && barcode.length >= 12 && hay.includes(barcode)) return true;
      const hits = nameToks2.filter(t => hay.includes(t)).length;
      if (hits >= 2) return true;
      return hits >= 1 && brand && hay.includes(String(brand).toLowerCase());
    });
    for (const r of strong.slice(0, 3)) {
      if (Date.now() - started > 14000) break;
      const txt = await extractIngredientsFromPage(r.url);
      if (txt) {
        ingredientText = txt;
        ingredientSourceUrl = r.url;
        break;
      }
    }
  }

  /* Still nothing? Keep searching: Japanese retailer pages (Rakuten). */
  if (!offByName && !ingredientText && Date.now() - started < 16000) {
    for (const u of (rakUrls || []).slice(0, 3)) {
      if (Date.now() - started > 16000) break;
      const txt = await extractIngredientsFromPage(u);
      if (txt) {
        ingredientText = txt;
        ingredientSourceUrl = u;
        break;
      }
    }
  }

  /* Last backend step: free AI judge (already running in parallel). */
  let ai = null;
  const knownIngredients = (offByBarcode && offByBarcode.ingredients) || (offByName && offByName.ingredients) || ingredientText || "";
  if (!knownIngredients) {
    ai = await aiPromise;
  }

  /* Merge Rakuten product links (barcode match first) with web results. */
  const rakResults = (rakUrls || []).map(u => ({
    title: "Rakuten product page",
    url: u,
    snippet: "Open the product page and look for 原材料 (ingredients).",
    source: "Rakuten",
  }));
  rakResults.sort((a, b2) =>
    ((b2.url.includes(barcode) ? 1 : 0) - (a.url.includes(barcode) ? 1 : 0)));
  const mergedResults = [];
  const seenUrls = new Set();
  for (const r of [...rakResults, ...(bingResults || [])]) {
    if (seenUrls.has(r.url)) continue;
    seenUrls.add(r.url);
    mergedResults.push(r);
  }

  res.status(200).json({
    ok: true,
    barcode,
    name,
    brand,
    offByName: offByName || null,
    offByBarcode,
    aiVerdict: ai ? ai.verdict : null,
    aiText: ai ? ai.text : "",
    ingredientText,
    ingredientSourceUrl,
    results: mergedResults.slice(0, 6),
    queries: uniqQueries,
    searchedAt: new Date().toISOString(),
  });
}
