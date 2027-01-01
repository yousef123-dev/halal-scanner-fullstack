/* ============================================================
   Product web-search fallback API
   Used when a barcode has no ingredient list in Open Food Facts.
   Steps (all hidden from the user):
     1. Open Food Facts barcode lookup
     2. Open Food Facts search by product name (and by the name found
        from the barcode when the barcode record has no ingredients)
     3. Web search (Bing + DuckDuckGo) and ingredient extraction from
        product pages (English, French, Spanish, Japanese, ...)
     4. Free AI judge (Pollinations, no API key) as last resort
   Always responds with JSON quickly so the UI never hangs.
   ============================================================ */

export const config = { maxDuration: 30 };

const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36";

/* Work budget for one request (ms from start). Keeps the function well
   inside Vercel limits and the frontend timeout. */
const WEB_BUDGET_MS = 8500;
const AI_BUDGET_MS = 10500;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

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

async function fetchText(url, ms = 5000, extraHeaders = {}) {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), ms);
  try {
    return await fetch(url, {
      signal: ctl.signal,
      redirect: "follow",
      headers: {
        "User-Agent": UA,
        Accept: "text/html,application/json;q=0.9,*/*;q=0.5",
        "Accept-Language": "en-US,en;q=0.9,fr;q=0.8,es;q=0.7,ja;q=0.6",
        ...extraHeaders,
      },
    });
  } finally {
    clearTimeout(t);
  }
}

async function fetchJson(url, ms = 5000) {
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
    const data = await fetchJson(url, 4500);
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
   Returns { verdict: "halal"|"haram"|"doubtful"|"unknown", text } | null. */
async function aiJudge({ barcode, name, brand, ingredients }) {
  const product = [brand, name].filter(Boolean).join(" ").trim();
  const prompt =
    `You are a halal food checker. Product: "${product || "unknown product"}" barcode ${barcode || "unknown"}. ` +
    `Ingredients: ${ingredients ? String(ingredients).slice(0, 1500) : "(unknown - use your knowledge of this exact product)"}. ` +
    `Rule: pork, alcohol, carmine, or pork gelatin = HARAM. Beef/cow gelatin and fish gelatin = HALAL. ` +
    `Unspecified flavouring (including Japanese 香料), unspecified gelatin, vanilla extract, ` +
    `mono/diglycerides (E471), glycerol, rennet, shortening, or other doubtful-source additives = DOUBTFUL, never HALAL. ` +
    `Only answer HALAL when no haram and no doubtful ingredient is present. ` +
    `If you truly have no idea what this product is, answer UNKNOWN. ` +
    `Reply with exactly one line: VERDICT: HALAL or VERDICT: HARAM or VERDICT: DOUBTFUL or VERDICT: UNKNOWN, then one short sentence why.`;

  const parse = (raw) => {
    let txt = String(raw || "");
    try {
      const j = JSON.parse(txt);
      const c = j && j.choices && j.choices[0] && j.choices[0].message && j.choices[0].message.content;
      if (c) txt = c;
    } catch { /* plain text */ }
    txt = txt.slice(0, 800);
    const m = txt.match(/VERDICT:\s*(HALAL|HARAM|DOUBTFUL|UNKNOWN)/i);
    if (!m) return null;
    return { verdict: m[1].toLowerCase(), text: txt.trim() };
  };

  /* 1) OpenAI-compatible POST on Pollinations (free anonymous route). */
  try {
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), 6500);
    const res = await fetch("https://text.pollinations.ai/openai", {
      method: "POST",
      signal: ctl.signal,
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({
        model: "openai-fast",
        messages: [{ role: "user", content: prompt }],
        max_tokens: 80,
        temperature: 0,
      }),
    });
    clearTimeout(timer);
    if (res.ok) {
      const out = parse(await res.text());
      if (out) return out;
    }
  } catch { /* try fallback */ }

  /* 2) Plain GET fallback. */
  try {
    const url = "https://text.pollinations.ai/" + encodeURIComponent(prompt) + "?model=openai-fast";
    const res = await fetchText(url, 4500, { Accept: "text/plain" });
    if (!res.ok) return null;
    return parse(await res.text());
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
    data = await fetchJson(url, 4500);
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
    if (seen.has(url)) continue;
    seen.add(url);
    results.push({ title: title || host, url, snippet, source: "Bing" });
  }
  return results.slice(0, 8);
}

async function bingSearch(query, ctx) {
  const url = "https://www.bing.com/search?q=" + encodeURIComponent(query) + "&count=8";
  try {
    const res = await fetchText(url, 4500);
    if (!res.ok) return [];
    const html = await res.text();
    return parseBing(html, ctx);
  } catch {
    return [];
  }
}

function decodeDdgHref(href) {
  try {
    if (href.startsWith("//")) href = "https:" + href;
    const u = new URL(href, "https://duckduckgo.com");
    const target = u.searchParams.get("uddg");
    if (target) return decodeURIComponent(target);
    return u.toString();
  } catch {
    return href;
  }
}

function parseDdg(html, ctx) {
  const results = [];
  const seen = new Set();
  const text = String(html || "");
  const re = /<a[^>]+class="[^"]*result__a[^"]*"[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi;
  let m;
  while ((m = re.exec(text))) {
    const url = decodeDdgHref(decodeEntities(m[1]));
    if (!/^https?:\/\//.test(url)) continue;
    let host = "";
    try { host = new URL(url).hostname; } catch { continue; }
    if (/duckduckgo\.com/.test(host)) continue;
    const title = stripTags(m[2]);
    const tail = text.slice(m.index, m.index + 2500);
    const sm = tail.match(/class="[^"]*result__snippet[^"]*"[^>]*>([\s\S]*?)<\/(?:a|div)>/i);
    const snippet = sm ? stripTags(sm[1]) : "";
    if (seen.has(url)) continue;
    seen.add(url);
    results.push({ title: title || host, url, snippet, source: "DuckDuckGo" });
    if (results.length >= 8) break;
  }
  return results;
}

async function ddgSearch(query, ctx) {
  const url = "https://html.duckduckgo.com/html/?q=" + encodeURIComponent(query);
  try {
    const res = await fetchText(url, 4500);
    if (!res.ok) return [];
    const html = await res.text();
    return parseDdg(html, ctx);
  } catch {
    return [];
  }
}

/* Yahoo Japan search: returns real product/retailer pages (great for
   Japanese and international products, often with 原材料 lists). */
function parseYahooJp(html) {
  const results = [];
  const seen = new Set();
  const text = String(html || "");
  const re = /<a[^>]+href="(https?:\/\/[^"]+)"[^>]*class="[^"]*sw-Card__titleInner[^"]*"[^>]*>([\s\S]*?)<\/a>/gi;
  let m;
  while ((m = re.exec(text)) && results.length < 10) {
    const url = decodeEntities(m[1]);
    if (!/^https?:\/\//.test(url)) continue;
    let host = "";
    try { host = new URL(url).hostname; } catch { continue; }
    if (/yahoo\.co\.jp|yimg\.com|google\.|facebook\.|twitter\.|x\.com$/i.test(host)) continue;
    if (seen.has(url)) continue;
    seen.add(url);
    const title = stripTags(m[2]);
    const tail = text.slice(m.index, m.index + 2600);
    const dm = tail.match(/class="[^"]*(?:sw-Card__description|sw-Card__summary|Algo__summary)[^"]*"[^>]*>([\s\S]*?)<\/(?:p|div|span)>/i);
    const snippet = dm ? stripTags(dm[1]) : "";
    results.push({ title: title || host, url, snippet, source: "Yahoo" });
  }
  return results;
}

async function yahooJpSearch(query) {
  const url = "https://search.yahoo.co.jp/search?p=" + encodeURIComponent(query);
  try {
    const res = await fetchText(url, 4500);
    if (!res.ok) return [];
    const html = await res.text();
    return parseYahooJp(html);
  } catch {
    return [];
  }
}

/* One web search query: Yahoo Japan first, then Bing, then DuckDuckGo. */
async function searchWeb(query, ctx) {
  const yahoo = await yahooJpSearch(query);
  if (yahoo.length) return yahoo;
  const bing = await bingSearch(query, ctx);
  if (bing.length) return bing;
  return ddgSearch(query, ctx);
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

const ING_MARKER_SRC =
  "(?:^|[\\s>|])(?:ingredients?|ingr[eé]dients?|ingredientes|ingredienti|zutaten|состав|المكونات|原材料名?|成分)\\s*[:：\\-–]?";
const ING_KEYWORDS =
  /protein|whey|cocoa|cacao|lecithin|sugar|milk|soy|oil|flour|flavour|flavor|acid|salt|water|glucose|starch|emulsifier|colour|color|preservative|gelatin|vanilla|砂糖|小麦|植物油脂|食塩|乳|レシチン|カカオ|ホエイ|大豆|香料|ゼラチン|卵|イースト/gi;

function looksLikeIngredients(chunk) {
  if (!chunk || chunk.length < 12) return false;
  /* Ingredient lists are comma/、-separated, not sentences or marketing copy. */
  if (/^[.,;:•\-–]/.test(chunk)) return false;
  const head = chunk.slice(0, 240);
  const kw = (head.match(ING_KEYWORDS) || []).length;
  const seps = (head.match(/[,、;]/g) || []).length;
  const isCjk = /[\u3040-\u30ff\u4e00-\u9fff]/.test(head);
  if (isCjk) return seps >= 2 && kw >= 2;
  if (/[.!?]/.test(head)) return false;
  return seps >= 2 && kw >= 2;
}

async function extractIngredientsFromPage(url, ms = 4000) {
  if (!isPublicUrl(url)) return "";
  try {
    const res = await fetchText(url, ms);
    if (!res.ok) return "";
    if (!isPublicUrl(res.url || url)) return "";
    const ct = res.headers.get("content-type") || "";
    if (!/html|text/.test(ct)) return "";
    const len = +(res.headers.get("content-length") || 0);
    if (len > 2500000) return "";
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
    const text = stripTags(html).slice(0, 500000);
    const markerRe = new RegExp(ING_MARKER_SRC, "gi");
    let m;
    while ((m = markerRe.exec(text))) {
      const start = m.index + m[0].length;
      let chunk = text.slice(start, start + 1800).trim();
      const stop = chunk.search(
        /(?:[•●■]|Directions|Suggested Use|Caution|Country of Origin|Storage|Best before|Allergen|栄養成分|内容量|保存方法|Nutrition Facts|Typical values|Nährwerte|Información nutricional)/i
      );
      if (stop > 20) chunk = chunk.slice(0, stop).trim();
      if (looksLikeIngredients(chunk)) return chunk;
      if (markerRe.lastIndex <= m.index) markerRe.lastIndex++;
    }
    return "";
  } catch {
    return "";
  }
}

/* Pick the most complete ingredient list from the candidate pages.
   First-page-wins made the verdict depend on network timing: a
   partial list (e.g. milk tea without its 香料 flavouring) could
   return HALAL one scan and the full list DOUBTFUL the next.
   Candidates run in parallel under the same per-page timeout, so
   waiting for all of them stays inside the existing time budget.
   Longest list wins; ties keep the higher-ranked candidate. */
async function mostCompleteIngredients(promises) {
  const settled = await Promise.allSettled(promises);
  let best = { text: "", url: "" };
  for (const s of settled) {
    if (s.status !== "fulfilled") continue;
    const v = s.value;
    if (v && v.text && v.text.length > best.text.length) best = v;
  }
  return best;
}

/* Rakuten (Japan) product pages often list 原材料 (ingredients) and are
   readable server-side, unlike Amazon which blocks bots. */
async function rakutenProductUrls(term) {
  if (!term) return [];
  const url = "https://search.rakuten.co.jp/search/mall/" + encodeURIComponent(term) + "/";
  try {
    const res = await fetchText(url, 4000);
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

function buildQueries(barcode, name, brand) {
  const nm = [brand, name].filter(Boolean).join(" ").trim();
  const q = [];
  if (barcode) q.push(barcode + " ingredients");
  if (barcode) q.push(barcode + " 原材料");
  if (nm) q.push(nm + " ingredients");
  if (nm) q.push(nm + " 原材料");
  if (barcode && !nm) q.push(barcode);
  if (!barcode && nm) q.push(nm);
  return [...new Set(q)].slice(0, 4);
}

const BAD_HOSTS = /youtube\.com|youtu\.be|facebook\.com|instagram\.com|twitter\.com|x\.com|pinterest\.|tiktok\.com|linkedin\.com|reddit\.com|wikipedia\.org|wikimedia\.org|yahoo\.co\.jp|yimg\.com|google\.|zhihu\.com|baidu\.com|amazon\.[a-z.]+\/gp\/video/i;

function rankCandidate(r, barcode, nameToks, brandNorm) {
  const hay = (r.title + " " + r.snippet + " " + r.url).toLowerCase();
  let score = 0;
  if (barcode && hay.includes(barcode)) score += 5;
  for (const t of nameToks) if (hay.includes(t)) score += 2;
  if (brandNorm && hay.includes(brandNorm)) score += 2;
  if (/ingredient|ingr[eé]dient|ingrediente|zutaten|原材料|成分|nutrition|product/i.test(hay)) score += 1;
  if (/\.(pdf|jpg|jpeg|png|webp|zip|mp4)(\?|$)/i.test(r.url)) score -= 5;
  return score;
}

export default async function handler(req, res) {
  if (req.method !== "GET") {
    res.status(405).json({ ok: false, error: "GET only" });
    return;
  }
  const barcode = String(req.query.barcode || "").replace(/[^\d]/g, "");
  const qName = String(req.query.name || "").slice(0, 140).trim();
  const qBrand = String(req.query.brand || "").slice(0, 80).trim();
  if (barcode && (barcode.length < 8 || barcode.length > 14)) {
    res.status(400).json({ ok: false, error: "Invalid barcode" });
    return;
  }
  if (!barcode && !qName) {
    res.status(400).json({ ok: false, error: "barcode or name required" });
    return;
  }

  const started = Date.now();

  try {
    /* ---------- Stage 1: local databases (fast, parallel) ---------- */
    const [offBarcodeRes, offByNameInitial] = await Promise.all([
      barcode ? offByBarcodeFetch(barcode).catch(() => null) : Promise.resolve(null),
      (qName || qBrand) ? offSearchByName(qName || qBrand, qBrand).catch(() => null) : Promise.resolve(null),
    ]);
    const offByBarcode = offBarcodeRes || null;
    let offByName = offByNameInitial || null;

    const ingOf = () =>
      (offByBarcode && offByBarcode.ingredients) ||
      (offByName && offByName.ingredients) ||
      "";

    /* ---------- Stage 1b: OFF name search using the barcode's name ---------- */
    let searchName = qName || (offByBarcode && offByBarcode.name) || (offByName && offByName.name) || "";
    let searchBrand = qBrand || (offByBarcode && offByBarcode.brand) || "";
    if (!ingOf() && searchName && !offByName && Date.now() - started < 5000) {
      const found = await offSearchByName(searchName, searchBrand).catch(() => null);
      if (found && found.ingredients) offByName = found;
    }

    /* ---------- AI judge starts now, in parallel with web extraction ---------- */
    const aiPromise = ingOf()
      ? Promise.resolve(null)
      : aiJudge({ barcode, name: searchName, brand: searchBrand, ingredients: "" }).catch(() => null);

    let ingredientText = "";
    let ingredientSourceUrl = "";
    let webResults = [];

    if (!ingOf()) {
      /* ---------- Stage 2: web search (queries from barcode + product name) ---------- */
      const queries = buildQueries(barcode, searchName, searchBrand);
      const ctx = { barcode, name: searchName, brand: searchBrand };
      const webCtx = searchName ? ctx : { ...ctx, name: "" };
      const [settledWeb, rakUrls] = await Promise.all([
        Promise.allSettled(queries.map(q => searchWeb(q, webCtx))),
        rakutenProductUrls(barcode || [searchBrand, searchName].filter(Boolean).join(" ").trim()).catch(() => []),
      ]);

      const merged = [];
      const seenUrls = new Set();
      const add = (r) => {
        if (!r || !r.url || seenUrls.has(r.url)) return;
        seenUrls.add(r.url);
        merged.push(r);
      };
      for (const s of settledWeb) {
        if (s.status !== "fulfilled") continue;
        for (const r of s.value) add(r);
      }
      const rakResults = (rakUrls || []).map(u => ({
        title: "Rakuten product page",
        url: u,
        snippet: "Open the product page and look for 原材料 (ingredients).",
        source: "Rakuten",
      }));
      for (const r of rakResults) add(r);
      webResults = merged;

      /* ---------- Stage 3: fetch product pages in parallel, most complete list wins ---------- */
      if (Date.now() - started < WEB_BUDGET_MS) {
        const nameToks = normTokens(searchName);
        const brandNorm = norm(searchBrand);
        const candidates = merged
          .filter(r => !BAD_HOSTS.test(r.url))
          .map(r => ({ r, score: rankCandidate(r, barcode, nameToks, brandNorm) }))
          .filter(x => {
            if (x.score > 0) return true;
            /* No name known (barcode-only scan): keep top search results. */
            return !nameToks.length && barcode;
          })
          .sort((a, b2) => b2.score - a.score)
          .slice(0, 4)
          .map(x => x.r);

        if (candidates.length) {
          const ms = Math.max(1500, Math.min(3600, WEB_BUDGET_MS - (Date.now() - started)));
          const winner = await mostCompleteIngredients(
            candidates.map(r =>
              extractIngredientsFromPage(r.url, ms)
                .then(text => ({ text, url: r.url }))
                .catch(() => ({ text: "", url: r.url }))
            )
          );
          if (winner && winner.text) {
            ingredientText = winner.text;
            ingredientSourceUrl = winner.url;
          }
        }
      }
    }

    /* ---------- Stage 4: wait for the AI judge only if still needed ---------- */
    let ai = null;
    const knownIngredients =
      (offByBarcode && offByBarcode.ingredients) ||
      (offByName && offByName.ingredients) ||
      ingredientText ||
      "";
    if (!knownIngredients) {
      const waitMs = Math.max(1200, Math.min(9000, AI_BUDGET_MS - (Date.now() - started)));
      ai = await Promise.race([
        aiPromise,
        sleep(waitMs).then(() => null),
      ]);
    }

    const results = webResults.slice(0, 6);
    /* Cache good answers longer; retry missing/transient failures soon. */
    if (knownIngredients) {
      res.setHeader("Cache-Control", "public, s-maxage=86400, stale-while-revalidate=604800");
    } else if (ai && (ai.verdict === "halal" || ai.verdict === "haram" || ai.verdict === "doubtful")) {
      res.setHeader("Cache-Control", "public, s-maxage=3600, stale-while-revalidate=86400");
    } else {
      res.setHeader("Cache-Control", "public, s-maxage=60, stale-while-revalidate=300");
    }
    res.status(200).json({
      ok: true,
      barcode,
      name: qName,
      brand: qBrand,
      offByName: offByName || null,
      offByBarcode,
      aiVerdict: ai ? ai.verdict : null,
      aiText: ai ? ai.text : "",
      ingredientText,
      ingredientSourceUrl,
      results,
      queries: buildQueries(barcode, searchName, searchBrand),
      searchedAt: new Date().toISOString(),
    });
  } catch (e) {
    /* Never hang the UI: return a valid empty payload so the client can fall back. */
    res.setHeader("Cache-Control", "no-store");
    res.status(200).json({
      ok: false,
      error: "search failed",
      barcode,
      name: qName,
      brand: qBrand,
      offByName: null,
      offByBarcode: null,
      aiVerdict: null,
      aiText: "",
      ingredientText: "",
      ingredientSourceUrl: "",
      results: [],
      queries: [],
      searchedAt: new Date().toISOString(),
    });
  }
}
