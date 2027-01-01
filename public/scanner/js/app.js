/* ============================================================
   Halal Scanner — app logic
   Camera barcode scanning, ingredient analysis, video screening
   ============================================================ */
"use strict";

/* ---------- tiny helpers ---------- */
const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
const esc = (s) => String(s == null ? "" : s)
  .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
  .replace(/"/g, "&quot;").replace(/'/g, "&#39;");

function toast(msg) {
  let el = $("#toast");
  if (!el) {
    el = document.createElement("div");
    el.id = "toast";
    document.body.appendChild(el);
  }
  el.textContent = msg;
  el.classList.add("show");
  clearTimeout(el._t);
  el._t = setTimeout(() => el.classList.remove("show"), 2600);
}

function timeAgo(ts) {
  const d = Math.floor((Date.now() - ts) / 1000);
  if (d < 60) return "just now";
  if (d < 3600) return Math.floor(d / 60) + "m ago";
  if (d < 86400) return Math.floor(d / 3600) + "h ago";
  return new Date(ts).toLocaleDateString();
}

/* ---------- AI preference ---------- */
const AI_KEY = "halalscan.ai.v1";
function deepAiEnabled() {
  const cb = $("#deepAi");
  if (cb) return cb.checked;
  try { return localStorage.getItem(AI_KEY) !== "0"; } catch { return true; }
}

/* ============================================================
   Product analysis
   ============================================================ */
const VERDICT_COPY = {
  halal: {
    label: "Halal",
    short: "No haram ingredients in this list",
    desc: "The ingredient list contains none of the haram or doubtful ingredients in our database. This is not a guarantee — always look for a recognised halal certification logo on the pack."
  },
  doubtful: {
    label: "Doubtful",
    short: "Mashbooh — check the certificate",
    desc: "Some ingredients may be haram depending on their source. Look for a halal certificate or contact the manufacturer before eating."
  },
  haram: {
    label: "Haram",
    short: "Contains haram ingredients",
    desc: "One or more clearly haram ingredients were found. Avoid this product."
  },
  unknown: {
    label: "Unknown",
    short: "No ingredients found",
    desc: "I am thinking to see if it is halal. I am searching the web for its ingredients — you can also use the search steps below, or paste the ingredients from the pack."
  }
};

const STATUS_RANK = { haram: 0, doubtful: 1, halal: 2 };

/* Plain-language verdict shown as a big banner, for people who don't know the words halal/haram. */
const PLAIN_FOOD = {
  halal: { emoji: "✅", title: "GOOD TO EAT", sub: "Halal — you can eat it" },
  doubtful: { emoji: "⚠️", title: "CHECK FIRST", sub: "Mashbooh — it may not be halal" },
  haram: { emoji: "🚫", title: "BAD TO EAT", sub: "Haram — do not eat it" },
  unknown: { emoji: "❓", title: "CAN'T TELL YET", sub: "I am thinking to see if it is halal…" }
};

function analyzeIngredients(text) {
  const src = String(text || "");
  const lower = src.toLowerCase();
  const hits = [];
  const seen = new Set();

  /* E-numbers: E471, e-471, E 471a ... */
  const eRe = /(?:^|[^a-z0-9])e\s?-?\s?(\d{3,4}[a-z]?)(?![a-z0-9])/gi;
  let m;
  while ((m = eRe.exec(lower))) {
    const code = "E" + m[1].toLowerCase();
    const info = ENUM_MAP[code];
    if (!info) continue;
    const key = info.key;
    if (seen.has(key)) continue;
    seen.add(key);
    hits.push({ kind: "E", code: info.code, name: info.name, status: info.status, note: info.note });
  }

  /* keyword rules */
  for (const rule of INGREDIENT_RULES) {
    if (seen.has(rule.key)) continue;
    /* Specific gelatin source (pork/beef/fish) beats the generic gelatin rule. */
    if ((rule.key === "gelatin" || rule.key === "ja-gelatin") && (seen.has("beef-gelatin") || seen.has("fish-gelatin") || seen.has("pork-gelatin"))) continue;
    const mm = src.match(rule.re);
    if (!mm) continue;
    seen.add(rule.key);
    hits.push({ kind: "word", code: "", name: rule.label, status: rule.status, note: rule.note });
  }

  const hasHalalLabel = /(^|[^a-z])halal([^a-z]|$)|حلال/i.test(src);

  /* A multi-item ingredient list with no alcohol, pork or (pork) gelatin
     flags is treated as halal. Pack/certification check still advised. */
  const looksLikeList = (src.match(/[,、;]/g) || []).length >= 2;

  let verdict = "unknown";
  if (hits.some(h => h.status === "haram")) verdict = "haram";
  else if (hits.some(h => h.status === "doubtful")) verdict = "doubtful";
  else if (hits.length || hasHalalLabel || looksLikeList) verdict = "halal";
  /* The word "halal" in a retrieved page chunk must not erase a
     doubtful ingredient (e.g. 香料 flavouring in milk tea): that made
     the same product flip between DOUBTFUL and HALAL depending on
     which page the ingredients came from. Same rule as simple mode. */

  hits.sort((a, b) => STATUS_RANK[a.status] - STATUS_RANK[b.status]);
  return { verdict, hits, hasHalalLabel, text: src };
}

/* ============================================================
   Recent scans
   ============================================================ */
const STORE_KEY = "halalscan.recent.v1";
function getRecent() {
  try { return JSON.parse(localStorage.getItem(STORE_KEY) || "[]"); }
  catch { return []; }
}
function saveRecent(item) {
  const list = getRecent().filter(x => x.barcode !== item.barcode);
  list.unshift(item);
  try { localStorage.setItem(STORE_KEY, JSON.stringify(list.slice(0, 24))); } catch { }
  renderRecent();
}
function renderRecent() {
  const box = $("#recentList");
  if (!box) return;
  const list = getRecent();
  if (!list.length) {
    box.innerHTML = `<p class="empty-note">No scans yet. Point the camera at a barcode to start.</p>`;
    return;
  }
  box.innerHTML = list.slice(0, 8).map(item => `
    <button class="recent-item" data-barcode="${esc(item.barcode)}">
      <span class="dot ${esc(item.verdict)}"></span>
      <span class="ri-main">
        <span class="ri-name">${esc(item.name)}</span>
        <span class="ri-sub">${esc(item.barcode)} · ${timeAgo(item.ts)}</span>
      </span>
      <span class="ri-verdict ${esc(item.verdict)}">${esc(item.verdictLabel)}</span>
    </button>`).join("");
}

/* ============================================================
   Product lookup
   ============================================================ */
let lookupSeq = 0;

function offIngredientsText(p) {
  const direct = p.ingredients_text_en || p.ingredients_text || p.ingredients_text_ja || p.ingredients_text_fr || p.ingredients_text_de || p.ingredients_text_ar || Object.entries(p).find(([k,v]) => k.startsWith("ingredients_text") && String(v||"").trim())?.[1] || "";
  if (String(direct).trim()) return String(direct).trim();
  /* Some products only have the structured ingredients array. */
  if (Array.isArray(p.ingredients)) {
    const names = p.ingredients.map(i => i && (i.text || i.id)).filter(Boolean);
    if (names.length) return names.join(", ");
  }
  return "";
}

async function lookupBarcode(rawCode, opts = {}) {
  const code = String(rawCode || "").replace(/[^\d]/g, "");
  if (!code) { toast("Enter a barcode number first"); return; }
  const seq = ++lookupSeq;

  const slot = $("#scanResult");
  slot.innerHTML = `<div class="loading-card"><span class="spinner"></span> Looking up barcode <b>${esc(code)}</b>…</div>`;
  slot.scrollIntoView({ behavior: "smooth", block: "nearest" });

  const demo = DEMO_PRODUCTS[code] || null;
  let product = null;
  let source = "";

  if (navigator.onLine) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 9000);
      const url = `https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(code)}.json` +
        `?fields=product_name,product_name_en,brands,image_front_small_url,ingredients_text,ingredients_text_en,ingredients_text_ja,ingredients_text_fr,ingredients_text_de,ingredients_text_ar,ingredients,allergens,labels_tags,code,manufacturing_places`;
      const res = await fetch(url, { signal: controller.signal });
      clearTimeout(timer);
      const data = await res.json();
      if (data && data.status === 1 && data.product) {
        const p = data.product;
        const offName = p.product_name_en || p.product_name || "";
        const normName = (s) => String(s || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
        const demoMatches = demo && offName && (normName(offName).includes(normName(demo.name).split(" ")[0]) || normName(demo.name).includes(normName(offName).split(" ")[0]));
        product = {
          name: offName || (demo && demo.name) || "Unknown product",
          brand: p.brands || (demo && demo.brand) || "",
          image: p.image_front_small_url || "",
          ingredients: offIngredientsText(p) || (demoMatches ? demo.ingredients : "") || "",
          labels: p.labels_tags || []
        };
        source = "Open Food Facts";
      }
    } catch (e) { /* offline / timeout -> fall through */ }
  }

  if (!product && demo) {
    product = { name: demo.name, brand: demo.brand, image: demo.image, ingredients: demo.ingredients, labels: [] };
    source = "Built-in demo database";
  }

  if (!product) {
    renderNotFound(code);
    enhanceUnknownProduct({ barcode: code, name: "", brand: "", image: "" }, seq, opts.photo || null);
    return;
  }

  const analysis = analyzeIngredients(product.ingredients);
  const full = { barcode: code, source, ...product };
  renderProductResult(full, analysis, opts.photo || null);

  saveRecent({
    barcode: code,
    name: product.name,
    verdict: analysis.verdict,
    verdictLabel: VERDICT_COPY[analysis.verdict].label,
    ts: Date.now()
  });

  /* No ingredient list? Don't stop there — search the web automatically. */
  if (analysis.verdict === "unknown") {
    enhanceUnknownProduct(full, seq, opts.photo || null);
  }
}

function renderNotFound(code) {
  const p = { barcode: code, name: "", brand: "" };
  $("#scanResult").innerHTML = `
    <article class="verdict-card unknown">
      <div class="vc-top">
        <div class="vc-media">🔎</div>
        <div class="vc-head">
          <span class="badge unknown">Not found</span>
          <h3>No product data for ${esc(code)}</h3>
          <p class="muted" data-thinking>This barcode isn't in the database (or you're offline). 🤔 I am thinking to see if it is halal — searching the web for it now.</p>
        </div>
      </div>
      <p class="vc-summary">You can still check it: use the automatic web search below, open Google / AI search, or paste the ingredient list from the pack.</p>
      ${fallbackSearchHTML(p)}
      <div class="vc-actions">
        <button class="btn primary" data-act="focus-ingredients">Open ingredient checker</button>
        <a class="btn ghost" href="https://world.openfoodfacts.org/product/${esc(code)}" target="_blank" rel="noopener">Open Food Facts page</a>
      </div>
      <p class="vc-source">Barcode ${esc(code)} not in Open Food Facts yet.</p>
    </article>`;
}

function hitRow(h) {
  return `<li class="hit ${esc(h.status)}">
      <span class="hit-dot"></span>
      <span class="hit-main">
        <span class="hit-name">${h.code ? `<b class="code">${esc(h.code)}</b> ` : ""}${esc(h.name)}</span>
        <span class="hit-note">${esc(h.note || "")}</span>
      </span>
      <span class="hit-status ${esc(h.status)}">${h.status === "doubtful" ? "?" : h.status === "halal" ? "✓" : "✕"}</span>
    </li>`;
}

/* ---------- Web-search fallback when the database doesn't know a product ---------- */
function productSearchLinks(p) {
  const namePart = [p.brand, p.name].filter(x => x && x !== "Unknown product").join(" ").trim();
  const code = String(p.barcode || "");
  const qName = namePart || code;
  const aiPrompt = `Is "${qName}" (barcode ${code}) halal to eat? List its full ingredients, and flag any pork, gelatin, alcohol, carmine, or doubtful E-numbers. Give a plain GOOD TO EAT / CHECK FIRST / BAD TO EAT verdict.`;
  return {
    googleIngredients: "https://www.google.com/search?q=" + encodeURIComponent(qName + " " + code + " ingredients"),
    googleHalal: "https://www.google.com/search?q=" + encodeURIComponent(qName + " halal certificate ingredients"),
    googleAiMode: "https://www.google.com/search?q=" + encodeURIComponent(aiPrompt) + "&udm=50",
    bing: "https://www.bing.com/search?q=" + encodeURIComponent(qName + " " + code + " ingredients"),
    duck: "https://duckduckgo.com/?q=" + encodeURIComponent(qName + " " + code + " ingredients"),
    amazon: "https://www.amazon.co.jp/s?k=" + encodeURIComponent(code || qName),
    rakuten: "https://search.rakuten.co.jp/search/mall/" + encodeURIComponent(code || qName) + "/",
    chatgpt: "https://chatgpt.com/?q=" + encodeURIComponent(aiPrompt),
    claude: "https://claude.ai/new?q=" + encodeURIComponent(aiPrompt),
    gemini: "https://gemini.google.com/app",
    perplexity: "https://www.perplexity.ai/search?q=" + encodeURIComponent(aiPrompt),
    huggingface: "https://huggingface.co/search/full-text?q=" + encodeURIComponent(qName + " " + code + " ingredients"),
    youtube: "https://www.youtube.com/results?search_query=" + encodeURIComponent(qName + " " + code + " ingredients halal review"),
    aiPrompt
  };
}

function webSearchButtonsHTML(p) {
  const l = productSearchLinks(p);
  return `<div class="cascade">
    <p class="cascade-title">🔎 Step 1–2 done automatically: database → backend web search.<br>Still not found? Go step by step:</p>
    <div class="block-title" style="margin-top:10px">Step 3 · Google</div>
    <div class="web-search-grid">
      <a class="btn ghost web-btn" href="${l.googleIngredients}" target="_blank" rel="noopener">🔍 Google: ingredients</a>
      <a class="btn ghost web-btn" href="${l.googleHalal}" target="_blank" rel="noopener">🕌 Google: halal?</a>
    </div>
    <div class="block-title">Step 4 · Google AI Mode</div>
    <div class="web-search-grid">
      <a class="btn ghost web-btn" href="${l.googleAiMode}" target="_blank" rel="noopener">✨ Google AI Mode</a>
    </div>
    <div class="block-title">Step 5 · ChatGPT</div>
    <div class="web-search-grid">
      <a class="btn ghost web-btn" href="${l.chatgpt}" target="_blank" rel="noopener">🤖 ChatGPT (question filled)</a>
    </div>
    <div class="block-title">Step 6 · OpenCode (ask me)</div>
    <p class="tiny web-note">Copy the question below and paste it into OpenCode — like you asked me here.</p>
    <div class="ai-prompt-box">
      <textarea id="aiPromptText" readonly rows="3">${esc(l.aiPrompt)}</textarea>
      <button type="button" class="btn ghost web-btn" data-act="copy-ai-prompt">📋 Copy question for OpenCode / any AI</button>
    </div>
    <div class="block-title">Step 7 · Claude</div>
    <div class="web-search-grid">
      <a class="btn ghost web-btn" href="${l.claude}" target="_blank" rel="noopener">🤖 Claude (question filled)</a>
    </div>
    <div class="block-title">Step 8 · Gemini</div>
    <div class="web-search-grid">
      <a class="btn ghost web-btn" href="${l.gemini}" target="_blank" rel="noopener">🤖 Gemini — paste the question above</a>
    </div>
    <div class="block-title">Step 9 · Muse</div>
    <p class="tiny web-note">Muse runs in OpenCode. Copy the question above and paste it to Muse there — like asking me here.</p>
    <div class="web-search-grid">
      <button type="button" class="btn ghost web-btn" data-act="copy-ai-prompt">📋 Copy question for Muse / OpenCode</button>
    </div>
    <div class="block-title">Step 10 · Hugging Face &amp; other AIs</div>
    <div class="web-search-grid">
      <a class="btn ghost web-btn" href="${l.huggingface}" target="_blank" rel="noopener">🤗 Hugging Face search</a>
      <a class="btn ghost web-btn" href="${l.perplexity}" target="_blank" rel="noopener">🤖 Perplexity AI</a>
    </div>
    <div class="block-title">Stores (barcode)</div>
    <div class="web-search-grid">
      <a class="btn ghost web-btn" href="${l.amazon}" target="_blank" rel="noopener">🛒 Amazon (barcode)</a>
      <a class="btn ghost web-btn" href="${l.rakuten}" target="_blank" rel="noopener">🛍️ Rakuten (barcode)</a>
      <a class="btn ghost web-btn" href="${l.bing}" target="_blank" rel="noopener">Bing search</a>
      <a class="btn ghost web-btn" href="${l.duck}" target="_blank" rel="noopener">DuckDuckGo</a>
    </div>
    <div class="block-title">Still nothing? Try another browser</div>
    <p class="tiny web-note">Open the Google link above in <b>Opera</b>, <b>Firefox</b> or <b>Microsoft Edge</b> — your phone chooses the browser, so install it first if needed.</p>
    <div class="web-search-grid">
      <a class="btn ghost web-btn" href="https://www.opera.com/" target="_blank" rel="noopener">🌐 Opera</a>
      <a class="btn ghost web-btn" href="https://www.firefox.com/" target="_blank" rel="noopener">🦊 Firefox</a>
      <a class="btn ghost web-btn" href="https://www.microsoft.com/en-us/edge" target="_blank" rel="noopener">🪟 Microsoft Edge</a>
    </div>
    <div class="block-title">Last step · YouTube</div>
    <p class="tiny web-note">If everything above doesn’t know it, watch a review of this exact product on YouTube and check its ingredients / halal status there.</p>
    <div class="web-search-grid">
      <a class="btn ghost web-btn" href="${l.youtube}" target="_blank" rel="noopener">▶️ YouTube: this product</a>
    </div>
  </div>`;
}

function pasteIngredientsHTML(p) {
  return `<details class="ingredients-box paste-box">
    <summary>📋 Found the ingredients on Google or on the pack? Paste them and check instantly</summary>
    <textarea id="pasteIngredients" rows="4" placeholder="Paste the ingredient list here… e.g. Whey protein isolate, cocoa powder, sunflower lecithin, sucralose…"></textarea>
    <div class="vc-actions" style="margin-top:10px">
      <button class="btn primary" data-act="check-paste" data-code="${esc(p.barcode || "")}" data-pname="${esc(p.name || "")}">Check these ingredients</button>
    </div>
    <div id="pasteResult"></div>
  </details>`;
}

function fallbackSearchHTML(p) {
  return `
    <div class="clean-box warn" data-thinking>🤔 I am thinking to see if it is halal. The backend is searching the web for its ingredients now — you can also tap Google / AI below, or paste the ingredients from the pack.</div>
    <div class="block-title">🔍 Search the web for this product</div>
    ${webSearchButtonsHTML(p)}
    <div id="webSearchSlot" data-barcode="${esc(p.barcode || "")}">
      <div class="loading-card web-loading"><span class="spinner"></span> 🤔 I am thinking to see if it is halal…</div>
    </div>
    ${pasteIngredientsHTML(p)}`;
}

function webResultsHTML(data) {
  const list = (data && data.results) || [];
  if (!list.length) {
    return `<p class="tiny web-note">No web results were found automatically. Tap “Google: ingredients” above, or paste the ingredients from the pack below.</p>`;
  }
  return `<div class="block-title" style="margin-top:14px">🌐 Web results for this product</div>
  <ul class="web-results">${list.slice(0, 5).map(r => {
    let host = "";
    try { host = new URL(r.url).hostname; } catch { /* ignore */ }
    return `<li><a href="${esc(r.url)}" target="_blank" rel="noopener">${esc(r.title || r.url)}</a>${r.snippet ? `<p>${esc(r.snippet)}</p>` : ""}<small>${esc(host)}</small></li>`;
  }).join("")}</ul>
  <p class="tiny web-note">Open a result and copy its ingredient list into the box below — the checker will judge it instantly.</p>`;
}

function finishThinking(message) {
  $$("[data-thinking]").forEach(el => { el.textContent = message; });
}

async function enhanceUnknownProduct(p, seq, photo) {
  const slot = $("#webSearchSlot");
  if (!slot) return;
  const finishedMsg = "Search finished — no ingredients found yet. Check the pack, tap Google / AI below, or paste the ingredients from the pack.";
  try {
    const qs = new URLSearchParams({ barcode: p.barcode || "", name: p.name || "", brand: p.brand || "" }).toString();
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 25000);
    let res;
    try {
      res = await fetch("/api/product-search?" + qs, { headers: { Accept: "application/json" }, signal: controller.signal });
    } finally { clearTimeout(timer); }
    if (!res.ok) throw new Error("search api " + res.status);
    const data = await res.json();
    if (seq !== lookupSeq || !$("#webSearchSlot")) return;

    const found = (data.offByBarcode && data.offByBarcode.ingredients) || (data.offByName && data.offByName.ingredients) || data.ingredientText || "";
    if (String(found).trim()) {
      const analysis = analyzeIngredients(found);
      const merged = {
        ...p,
        name: p.name && p.name !== "Unknown product" ? p.name : ((data.offByBarcode && data.offByBarcode.name) || (data.offByName && data.offByName.name) || p.name || "Unknown product"),
        brand: p.brand || (data.offByBarcode && data.offByBarcode.brand) || "",
        ingredients: String(found).trim(),
        source: data.offByBarcode && data.offByBarcode.ingredients ? "Web search — Open Food Facts (by barcode)" : data.offByName && data.offByName.ingredients ? "Web search — Open Food Facts (by name)" : "Web search — product page",
        webFound: true,
        webSourceUrl: data.ingredientSourceUrl || (data.offByBarcode && data.offByBarcode.url) || (data.offByName && data.offByName.url) || ""
      };
      renderProductResult(merged, analysis, photo || null);
      saveRecent({ barcode: merged.barcode, name: merged.name, verdict: analysis.verdict, verdictLabel: VERDICT_COPY[analysis.verdict].label, ts: Date.now() });
      toast("Ingredients found on the web — please verify on the pack");
      return;
    }
    finishThinking(finishedMsg);
    const aiBox = data.aiVerdict ? `<div class="clean-box warn">🤖 AI guess — check the pack: <b>${esc(String(data.aiVerdict).toUpperCase())}</b>${data.aiText ? " — " + esc(data.aiText) : ""}</div>` : "";
    $("#webSearchSlot").innerHTML = aiBox + webResultsHTML(data);
  } catch (e) {
    const s2 = $("#webSearchSlot");
    if (s2 && seq === lookupSeq) {
      finishThinking(finishedMsg);
      s2.innerHTML = `<p class="tiny web-note">Automatic web search finished without an answer. Use the Google / AI buttons above — they search for you — or paste the ingredients from the pack below.</p>`;
    }
  }
}

function renderProductResult(p, analysis, photo = null) {
  const copy = VERDICT_COPY[analysis.verdict];
  const plain = PLAIN_FOOD[analysis.verdict];
  const hits = analysis.hits.filter(h => h.status !== "halal");
  const good = analysis.hits.filter(h => h.status === "halal");
  const img = photo
    ? `<img class="snap-photo" src="${photo}" alt="Photo you took">`
    : p.image ? `<img src="${esc(p.image)}" alt="" loading="lazy">` : "🥫";

  $("#scanResult").innerHTML = `
    <article class="verdict-card ${analysis.verdict}">
      <div class="vc-top">
        <div class="vc-media">${img}</div>
        <div class="vc-head">
          <span class="badge ${analysis.verdict}">${copy.label}</span>
          <h3>${esc(p.name)}</h3>
          <p class="muted">${esc(p.brand || "Unknown brand")} · ${esc(p.barcode)}</p>
        </div>
      </div>

      <div class="plain-verdict ${analysis.verdict}">
        <span class="pv-emoji">${plain.emoji}</span>
        <span class="pv-copy"><b>${plain.title}</b><small ${analysis.verdict === "unknown" && !p.webFound ? "data-thinking" : ""}>${plain.sub}</small></span>
      </div>

      <p class="vc-summary" ${analysis.verdict === "unknown" && !p.webFound ? "data-thinking" : ""}><strong>${esc(copy.short)}.</strong> ${esc(copy.desc)}</p>

      ${p.webFound ? `<div class="clean-box warn">🔎 These ingredients were found by web search${p.webSourceUrl ? ` (<a href="${esc(p.webSourceUrl)}" target="_blank" rel="noopener" style="color:inherit;text-decoration:underline">source</a>)` : ""}. Always verify them against the label on the pack.</div>` : ""}

      ${analysis.verdict === "unknown" ? (
        p.webFound
          ? `${pasteIngredientsHTML(p)}`
          : fallbackSearchHTML(p)
      ) : hits.length ? `
        <div class="block-title">Flagged ingredients</div>
        <ul class="hit-list">${hits.map(hitRow).join("")}</ul>` :
        `<div class="clean-box">✓ No haram or doubtful ingredients in this list.</div>`}

      ${good.length ? `
        <div class="block-title">Confirmed halal</div>
        <ul class="hit-list">${good.map(hitRow).join("")}</ul>` : ""}

      ${p.ingredients ? `
        <details class="ingredients-box">
          <summary>Ingredient list used for the check</summary>
          <p>${esc(p.ingredients)}</p>
        </details>` : ""}

      <div class="vc-actions">
        <button class="btn primary" data-act="scan-again">Scan again</button>
        <a class="btn ghost" href="https://world.openfoodfacts.org/product/${esc(p.barcode)}" target="_blank" rel="noopener">Open product page</a>
      </div>
      <p class="vc-source">Source: ${esc(p.source)}${analysis.verdict === "halal" ? " · Always confirm with the halal logo on the pack" : ""}</p>
    </article>`;
}

/* ============================================================
   Camera / barcode scanning
   ============================================================ */
const cam = {
  stream: null,
  detector: null,
  raf: 0,
  canvas: null,
  ctx: null,
  scanning: false,
  lastCode: "",
  lastCodeAt: 0,
  zxingLoading: null,
  zxingReader: null
};

function loadScript(src) {
  return new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = src;
    s.async = true;
    s.onload = resolve;
    s.onerror = reject;
    document.head.appendChild(s);
  });
}

/* ZXing reads real product barcodes (EAN-13, EAN-8, UPC, Code-128…)
   on browsers without the native BarcodeDetector, e.g. iPhone Safari. */
async function ensureZXing() {
  if (window.ZXing) return true;
  if (!cam.zxingLoading) {
    cam.zxingLoading = loadScript("https://cdn.jsdelivr.net/npm/@zxing/library@0.21.3/umd/index.min.js")
      .then(() => !!window.ZXing)
      .catch(() => false);
  }
  return cam.zxingLoading;
}

function zxingDecodeCanvas(canvas) {
  const Z = window.ZXing;
  if (!Z || !canvas || !canvas.width) return null;
  try {
    if (!cam.zxingReader) cam.zxingReader = new Z.BrowserMultiFormatReader();
    const luminance = new Z.HTMLCanvasElementLuminanceSource(canvas);
    const bitmap = new Z.BinaryBitmap(new Z.HybridBinarizer(luminance));
    const res = cam.zxingReader.decodeBitmap(bitmap);
    return res && res.getText ? res.getText() : null;
  } catch {
    return null; /* nothing found in this frame */
  }
}

function cameraSupported() {
  return !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia);
}

async function startCamera() {
  const video = $("#cam");
  const empty = $("#camEmpty");
  const hud = $("#camHud");
  const card = $("#cameraCard");

  if (cam.stream || cam.scanning) return; /* already running */

  if (!cameraSupported()) {
    empty.innerHTML = `
      <div class="cam-icon">🔒</div>
      <p><b>Camera isn't available here</b></p>
      <p class="tiny">Open the app on localhost or HTTPS in Chrome/Edge/Safari, or type the barcode below.</p>`;
    return;
  }

  empty.innerHTML = `<div class="cam-icon"><span class="spinner big"></span></div><p>Starting camera…</p>`;

  try {
    cam.stream = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: {
        facingMode: { ideal: "environment" },
        width: { ideal: 1280 },
        height: { ideal: 720 }
      }
    });
  } catch (err) {
    const msg = err && err.name === "NotAllowedError"
      ? "Camera permission was blocked. Allow camera access in your browser settings, then try again."
      : "Could not start the camera. Close other apps using it and try again.";
    empty.innerHTML = `
      <div class="cam-icon">📷</div>
      <p><b>Camera unavailable</b></p>
      <p class="tiny">${esc(msg)}</p>
      <button class="btn primary" id="btnRetryCam">Try again</button>
      <p class="tiny">No camera? Type the barcode or ingredients below — everything still works.</p>`;
    $("#btnRetryCam")?.addEventListener("click", startCamera);
    return;
  }

  video.srcObject = cam.stream;
  try { await video.play(); } catch { }
  card.classList.add("live");
  empty.hidden = true;
  hud.hidden = false;

  /* native barcode detector when available */
  cam.detector = null;
  if ("BarcodeDetector" in window) {
    try {
      const supported = await window.BarcodeDetector.getSupportedFormats?.();
      const formats = ["ean_13", "ean_8", "upc_a", "upc_e", "code_128", "code_39", "itf", "codabar"]
        .filter(f => !supported || supported.includes(f));
      cam.detector = new window.BarcodeDetector({ formats });
    } catch { cam.detector = null; }
  }

  /* fallback decoder (works on iPhone Safari etc.) */
  if (!cam.detector) {
    toast("Preparing scanner…");
    const ok = await ensureZXing();
    if (!ok) toast("Auto-scan not supported — type the barcode below");
  }

  if (!cam.canvas) {
    cam.canvas = document.createElement("canvas");
    cam.ctx = cam.canvas.getContext("2d", { willReadFrequently: true });
  }

  cam.scanning = true;
  let lastTick = 0;
  const tick = async (ts) => {
    if (!cam.scanning) return;
    cam.raf = requestAnimationFrame(tick);
    if (ts - lastTick < 220) return;
    lastTick = ts;
    if (!video.videoWidth) return;

    let code = null;
    if (cam.detector) {
      try {
        const found = await cam.detector.detect(video);
        if (found.length) code = found[0].rawValue;
      } catch { }
    } else if (window.ZXing) {
      try {
        const w = video.videoWidth, h = video.videoHeight;
        const scale = Math.min(1, 900 / Math.max(w, h));
        const cw = Math.round(w * scale), ch = Math.round(h * scale);
        if (cam.canvas.width !== cw) { cam.canvas.width = cw; cam.canvas.height = ch; }
        cam.ctx.drawImage(video, 0, 0, cw, ch);
        code = zxingDecodeCanvas(cam.canvas);
      } catch { }
    }

    if (code && /^\d{6,14}$/.test(code)) onBarcode(code);
  };
  cam.raf = requestAnimationFrame(tick);
}

function stopCamera() {
  const wasLive = !!cam.stream || cam.scanning;
  cam.scanning = false;
  cancelAnimationFrame(cam.raf);
  if (cam.stream) {
    cam.stream.getTracks().forEach(t => t.stop());
    cam.stream = null;
  }
  const video = $("#cam");
  if (video) video.srcObject = null;
  $("#cameraCard")?.classList.remove("live");
  if (!wasLive) return;
  const empty = $("#camEmpty");
  if (empty) {
    empty.hidden = false;
    empty.innerHTML = `
      <div class="cam-icon">📷</div>
      <p>Camera is off</p>
      <button class="btn primary" id="btnStartCam">Start camera</button>
      <p class="tiny">Then tap <b>Take photo</b> to check a product. Works on phones, tablets, laptops and desktops.</p>`;
    $("#btnStartCam")?.addEventListener("click", startCamera);
  }
  const hud = $("#camHud");
  if (hud) hud.hidden = true;
}

/* Take a still photo of whatever the camera is pointed at,
   read the barcode from it, and give a plain good/bad answer. */
function captureFrame() {
  const video = $("#cam");
  if (!video || !video.videoWidth) return null;
  const scale = Math.min(1, 1600 / Math.max(video.videoWidth, video.videoHeight));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(video.videoWidth * scale);
  canvas.height = Math.round(video.videoHeight * scale);
  canvas.getContext("2d").drawImage(video, 0, 0, canvas.width, canvas.height);
  return canvas;
}

async function detectBarcode(source) {
  if (cam.detector) {
    try {
      const found = await cam.detector.detect(source);
      if (found.length && found[0].rawValue) return found[0].rawValue;
    } catch { }
  }

  /* ZXing fallback for iPhone / Safari and native-detector failures */
  try {
    if (!window.ZXing) await ensureZXing();
    if (!window.ZXing) return null;
    const w = source.videoWidth || source.width;
    const h = source.videoHeight || source.height;
    if (!w || !h) return null;
    const scale = Math.min(1, 1100 / Math.max(w, h));
    const cw = Math.round(w * scale);
    const ch = Math.round(h * scale);
    const c = document.createElement("canvas");
    c.width = cw;
    c.height = ch;
    c.getContext("2d", { willReadFrequently: true }).drawImage(source, 0, 0, cw, ch);
    return zxingDecodeCanvas(c);
  } catch {
    return null;
  }
}

async function capturePhoto() {
  const video = $("#cam");
  if (!video || !video.videoWidth) { toast("Camera is not ready yet"); return; }

  const snap = $("#btnSnap");
  if (snap) { snap.disabled = true; snap.textContent = "Reading photo…"; }
  beep();

  try {
    const canvas = captureFrame();
    if (!canvas) { toast("Could not take the photo — try again"); return; }
    const photo = canvas.toDataURL("image/jpeg", 0.86);
    const code = await detectBarcode(canvas);

    if (code && /^\d{6,14}$/.test(code)) {
      stopCamera();
      lookupBarcode(code, { photo });
      return;
    }

    /* no barcode in the photo */
    $("#scanResult").innerHTML = `
      <article class="verdict-card unknown">
        <div class="vc-top">
          <div class="vc-media"><img class="snap-photo" src="${photo}" alt="Photo you took"></div>
          <div class="vc-head">
            <span class="badge unknown">No barcode</span>
            <h3>No barcode found in the photo</h3>
            <p class="muted">Move closer, fill the frame with the barcode and keep the phone steady.</p>
          </div>
        </div>
        <p class="vc-summary">Try another photo, or type the barcode / ingredient list below. A photo of the ingredients panel can't be read automatically yet — type those words in the checker.</p>
        <div class="vc-actions">
          <button class="btn primary" data-act="retake">📸 Take another photo</button>
          <button class="btn ghost" data-act="focus-ingredients">Check ingredients instead</button>
        </div>
      </article>`;
    $("#scanResult").scrollIntoView({ behavior: "smooth", block: "nearest" });
  } finally {
    if (snap) { snap.disabled = false; snap.textContent = "📸 Take photo"; }
  }
}

function onBarcode(code) {
  const now = Date.now();
  if (code === cam.lastCode && now - cam.lastCodeAt < 2500) return;
  cam.lastCode = code;
  cam.lastCodeAt = now;

  beep();
  if (navigator.vibrate) navigator.vibrate(60);
  stopCamera();
  lookupBarcode(code);
}

function beep() {
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ctx = new AC();
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = "sine";
    o.frequency.value = 880;
    g.gain.setValueAtTime(0.12, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.18);
    o.connect(g).connect(ctx.destination);
    o.start();
    o.stop(ctx.currentTime + 0.2);
    setTimeout(() => ctx.close(), 400);
  } catch { }
}

/* ============================================================
   Video screening
   ============================================================ */
function parseYouTubeId(url) {
  if (!url) return "";
  const patterns = [
    /(?:youtube\.com\/watch\?(?:.*&)?v=)([A-Za-z0-9_-]{11})/,
    /(?:youtu\.be\/)([A-Za-z0-9_-]{11})/,
    /(?:youtube\.com\/shorts\/)([A-Za-z0-9_-]{11})/,
    /(?:youtube\.com\/embed\/)([A-Za-z0-9_-]{11})/,
    /(?:youtube\.com\/live\/)([A-Za-z0-9_-]{11})/
  ];
  for (const re of patterns) {
    const m = url.match(re);
    if (m) return m[1];
  }
  return "";
}

function wildcardRe(word) {
  const escaped = word.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\s+/g, "\\s+");
  return new RegExp(`(^|[^a-z])${escaped}([^a-z]|$)`, "i");
}

function isNegated(text, word) {
  const w = word.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\s+/g, "\\s+");
  const before = new RegExp(`(?:\\bno|\\bwithout|\\bzero|\\bfree\\s+of|\\bnon[-\\s]?)\\s+${w}`, "i");
  const after = new RegExp(`${w}[\\s-]?free`, "i");
  return before.test(text) || after.test(text);
}

function scoreVideo(raw) {
  const text = " " + String(raw || "").toLowerCase().replace(/[_\-]+/g, " ").replace(/\s+/g, " ") + " ";
  const signals = [];
  let score = 0;

  for (const rule of VIDEO_RULES) {
    const found = rule.words.find(w => wildcardRe(w).test(text) && !isNegated(text, w));
    if (found) {
      let weight = rule.weight;
      /* an actual music video / lyric video is a stronger signal */
      if (rule.key === "music" && /music\s*video|official\s*video|lyric\s*video|dance\s*video/.test(text)) weight = 3;
      signals.push({ key: rule.key, label: rule.label, word: found, weight });
      score += weight;
    }
  }

  const safe = VIDEO_SAFE.filter(w => wildcardRe(w).test(text));
  const penalty = Math.min(3, safe.length * 0.5);
  const educational = /(\bharam\b|\bforbidden\b|dangers?\s+of|why\s+is|ruling\s+on|warning\s+about|documentary\s+about|effects?\s+of)/i.test(text) ? 1.5 : 0;
  const finalScore = Math.max(0, score - penalty - educational);

  let verdict;
  if (signals.length === 0) verdict = "halal";
  else if (finalScore >= 3) verdict = "haram";
  else verdict = "doubtful";

  return { verdict, score, finalScore, signals, safe };
}

async function screenVideo() {
  const url = $("#videoUrl").value.trim();
  const extra = $("#videoText").value.trim();
  if (!url && !extra) { toast("Paste a video link or some text first"); return; }

  const id = parseYouTubeId(url);
  let metaTitle = "";
  let metaAuthor = "";

  const out = $("#videoResult");
  out.innerHTML = `<div class="loading-card"><span class="spinner"></span> Screening the video automatically…</div>`;
  const setStage = (msg) => {
    const lc = out.querySelector(".loading-card");
    if (lc) lc.innerHTML = `<span class="spinner"></span> ${esc(msg)}`;
  };

  if (id && navigator.onLine) {
    setStage("Fetching video info…");
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 8000);
      const res = await fetch(
        `https://www.youtube.com/oembed?url=${encodeURIComponent("https://www.youtube.com/watch?v=" + id)}&format=json`,
        { signal: controller.signal }
      );
      clearTimeout(timer);
      if (res.ok) {
        const j = await res.json();
        metaTitle = j.title || "";
        metaAuthor = j.author_name || "";
      }
    } catch { /* continue with whatever text we have */ }
  }

  const haystack = [url, metaTitle, metaAuthor, extra].filter(Boolean).join(" ");
  const result = scoreVideo(haystack);
  const thumbScan = id
    ? await checkYouTubeThumb(id, (stage) => {
      setStage(stage === "ai"
        ? "Running the AI private-parts check on the thumbnail (first load can take ~15 s)…"
        : "Screening the video automatically…");
    })
    : null;

  if (thumbScan && thumbScan.ai && thumbScan.ai.explicit >= 0.55) result.verdict = "haram";
  else if (thumbScan && thumbScan.ai && thumbScan.ai.sexy >= 0.6 && result.verdict === "halal") result.verdict = "doubtful";
  else if (thumbScan && thumbScan.level === "high" && result.verdict === "halal") result.verdict = "doubtful";

  const copy = {
    halal: { label: "No haram signals", desc: "No haram signals were detected in the title, description or tags. This is an automated text check — it cannot watch the actual footage, so always use your own judgement for the video content." },
    doubtful: { label: "Needs review", desc: "Some content signals were detected. Check before opening, or choose a clearly Islamic channel instead. The check is automatic and based on the video text, not on a human reviewer." },
    haram: { label: "Haram — blocked", desc: "Strong haram content was detected, so the app does not give you a link to open this video." }
  }[result.verdict];

  const plainVideo = {
    halal: { emoji: "✅", title: "LOOKS OK TO WATCH", sub: "No haram signals found" },
    doubtful: { emoji: "⚠️", title: "CHECK BEFORE OPENING", sub: "Some haram signals were found" },
    haram: { emoji: "🚫", title: "BAD VIDEO — DON'T OPEN", sub: "Haram content detected" }
  }[result.verdict];

  if (thumbScan && thumbScan.ai && thumbScan.ai.explicit >= 0.55) {
    copy.label = "Private parts detected — blocked";
    copy.desc = `The AI found explicit nudity / private parts in the video thumbnail (${Math.round(thumbScan.ai.explicit * 100)}% confidence). This is a bad video — the link is hidden so you don't open it. A thumbnail is only one frame; use the awrah check on a saved file for the whole video.`;
  } else if (thumbScan && thumbScan.ai && thumbScan.ai.sexy >= 0.6) {
    copy.desc = "The AI flagged the thumbnail as sexually suggestive. Check the real frames before opening, or choose another video.";
  } else if (thumbScan && thumbScan.level === "high" && result.signals.length === 0) {
    copy.desc = "The text contains no haram keywords, but the thumbnail shows high skin exposure. Check the real frames (or use the awrah check below) before opening.";
  }

  const thumb = id ? `https://i.ytimg.com/vi/${id}/hqdefault.jpg` : "";

  out.innerHTML = `
    <article class="verdict-card ${result.verdict}">
      <div class="vc-top">
        <div class="vc-media">${thumb ? `<img src="${esc(thumb)}" alt="" loading="lazy" onerror="this.parentNode.textContent='🎬'">` : "🎬"}</div>
        <div class="vc-head">
          <span class="badge ${result.verdict}">${copy.label}</span>
          <h3>${esc(metaTitle || (url ? "Video link checked" : "Video text checked"))}</h3>
          <p class="muted">${esc(metaAuthor || (id ? "YouTube" : "Pasted text"))}</p>
        </div>
      </div>

      <div class="plain-verdict ${result.verdict}">
        <span class="pv-emoji">${plainVideo.emoji}</span>
        <span class="pv-copy"><b>${plainVideo.title}</b><small>${plainVideo.sub}</small></span>
      </div>

      <p class="vc-summary">${esc(copy.desc)}</p>

      ${result.signals.length ? `
        <div class="block-title">Signals detected (${result.signals.length})</div>
        <div class="chip-wrap">
          ${result.signals.map(s => `<span class="chip bad">${esc(s.label)} · “${esc(s.word)}”</span>`).join("")}
        </div>` : `
        <div class="clean-box">✓ No haram keywords in the title / description.</div>`}

      ${result.safe.length ? `
        <div class="block-title">Islamic / safe signals</div>
        <div class="chip-wrap">
          ${result.safe.slice(0, 10).map(s => `<span class="chip good">${esc(s)}</span>`).join("")}
        </div>` : ""}

      ${thumbScan ? `
        <div class="block-title">Thumbnail skin check</div>
        <div class="meter ${thumbScan.level}"><div class="meter-fill" style="width:${Math.round(Math.min(1, thumbScan.score) * 100)}%"></div></div>
        <p class="tiny">Estimated exposure in the thumbnail: <b>${thumbScan.level === "high" ? "high" : thumbScan.level === "medium" ? "moderate" : "low"}</b>
        (${Math.round(thumbScan.torso * 100)}% skin tones in the torso area). A thumbnail is only one frame — use the awrah check below on the real video.</p>` : ""}

      ${thumbScan && thumbScan.ai ? `
        <div class="block-title">AI private-parts check (thumbnail)</div>
        <div class="ai-verdict ${thumbScan.ai.explicit >= 0.55 ? "bad" : thumbScan.ai.sexy >= 0.6 ? "warn" : "good"}">
          ${thumbScan.ai.explicit >= 0.55
            ? `🚫 Explicit nudity detected · ${Math.round(thumbScan.ai.explicit * 100)}% confidence`
            : thumbScan.ai.sexy >= 0.6
              ? `⚠️ Sexually suggestive · ${Math.round(thumbScan.ai.sexy * 100)}%`
              : `✓ No private parts / nudity detected`}
        </div>` : ""}

      <div class="vc-actions">
        <button class="btn primary" data-act="screen-again">Check another</button>
        ${id && result.verdict !== "haram"
      ? `<a class="btn ghost" href="https://www.youtube.com/watch?v=${esc(id)}" target="_blank" rel="noopener">Open on YouTube</a>`
      : id && result.verdict === "haram"
        ? `<span class="blocked-pill">🔒 Link hidden — this video is haram</span>`
        : ""}
      </div>
      <p class="vc-source">Automatic keyword + visual screening · ${result.finalScore.toFixed(1)} risk points · No human reviewer</p>
    </article>`;
}

/* ============================================================
   Awrah / skin-exposure check (video or photo file)
   ============================================================ */
async function checkYouTubeThumb(id, onStage) {
  if (!id || !navigator.onLine || !window.AwrahScan) return null;
  const url = `https://i.ytimg.com/vi/${id}/hqdefault.jpg`;
  try {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.src = url;
    await new Promise((resolve, reject) => {
      img.onload = resolve;
      img.onerror = () => reject(new Error("thumbnail"));
      setTimeout(() => reject(new Error("timeout")), 8000);
    });
    const canvas = AwrahScan.fromSource(img, 200);
    const analysis = AwrahScan.analyzeCanvas(canvas, $("#awrahSensitivity")?.value || "balanced");

    if (deepAiEnabled() && window.NsfwAI) {
      try {
        onStage?.("ai");
        analysis.ai = await NsfwAI.classify(canvas);
      } catch {
        analysis.aiError = true;
      }
    }
    return analysis;
  } catch {
    return null;
  }
}

function awrahSensitivity() {
  return $("#awrahSensitivity")?.value || "balanced";
}

function fmtTime(sec) {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return m + ":" + String(s).padStart(2, "0");
}

let awrahBusy = false;

async function handleVideoFile(file) {
  if (!file || awrahBusy) return;
  const isVideo = /^video\//.test(file.type) || /\.(mp4|webm|mov|m4v|ogv)$/i.test(file.name);
  const isImage = /^image\//.test(file.type) || /\.(jpe?g|png|webp|gif|bmp)$/i.test(file.name);
  if (!isVideo && !isImage) { toast("Choose a video or image file"); return; }

  awrahBusy = true;
  const out = $("#frameResult");
  const prog = $("#scanProgress");
  const bar = $("#scanBar");
  const label = $("#scanLabel");
  const nameEl = $("#fileName");

  out.innerHTML = "";
  prog.hidden = false;
  bar.style.width = "0%";
  label.textContent = isImage ? "Analysing photo…" : "Reading video…";
  nameEl.hidden = false;
  nameEl.textContent = "📄 " + file.name;

  try {
    let data;
    let aiReady = false;

    if (deepAiEnabled() && window.NsfwAI) {
      label.textContent = "Starting the AI private-parts detector…";
      try {
        await NsfwAI.getModel((stage) => {
          label.textContent = stage === "script"
            ? "Downloading the AI detector (one time)…"
            : "Loading AI model (first run can take ~15 s)…";
        });
        aiReady = true;
      } catch {
        toast("AI model could not load — the skin check will still run");
      }
    }

    const FRAMES = 16;
    const classify = aiReady ? (canvas) => NsfwAI.classify(canvas) : null;
    const aiLabel = aiReady ? "AI checking frame " : "Analysing frame ";

    if (isVideo) {
      data = await AwrahScan.scanVideoFile(file, {
        sensitivity: awrahSensitivity(),
        frames: FRAMES,
        classify,
        onProgress: (p) => {
          bar.style.width = Math.round(p * 100) + "%";
          label.textContent = `${aiLabel}${Math.max(1, Math.round(p * FRAMES))}/${FRAMES}…`;
        }
      });
    } else {
      label.textContent = aiReady ? "AI checking the photo…" : "Analysing photo…";
      data = await AwrahScan.scanImageFile(file, awrahSensitivity(), classify);
      bar.style.width = "100%";
    }

    data.aiEnabled = aiReady;
    label.textContent = "Check complete";
    renderAwrahResult(data, file);
  } catch (err) {
    out.innerHTML = `
      <article class="verdict-card unknown">
        <div class="vc-top">
          <div class="vc-media">⚠️</div>
          <div class="vc-head">
            <span class="badge unknown">Couldn't scan</span>
            <h3>This file could not be analysed</h3>
            <p class="muted">${esc(err && err.message ? err.message : "Unknown error")}</p>
          </div>
        </div>
        <p class="vc-summary">Try an MP4 video or a JPG/PNG photo. On iPhone, videos recorded as HEVC sometimes need to be exported as MP4 first.</p>
      </article>`;
    label.textContent = "Failed";
  } finally {
    awrahBusy = false;
    setTimeout(() => { prog.hidden = true; }, 1200);
  }
}

/* ============================================================
   Quick image check: "is this picture haram to look at?"
   ============================================================ */
let imageBusy = false;

async function handleImageCheck(file) {
  if (!file || imageBusy) return;
  const isImage = /^image\//.test(file.type) || /\.(jpe?g|png|webp|gif|bmp|heic|heif)$/i.test(file.name);
  if (!isImage) { toast("Choose an image file"); return; }

  imageBusy = true;
  const out = $("#imageResult");
  const prog = $("#imageProgress");
  const bar = $("#imageBar");
  const label = $("#imageLabel");
  const nameEl = $("#imageName");

  out.innerHTML = "";
  prog.hidden = false;
  bar.style.width = "0%";
  label.textContent = "Reading the image…";
  nameEl.hidden = false;
  nameEl.textContent = "📄 " + file.name;

  try {
    let aiReady = false;
    if (deepAiEnabled() && window.NsfwAI) {
      label.textContent = "Starting the AI private-parts detector…";
      try {
        await NsfwAI.getModel((stage) => {
          label.textContent = stage === "script"
            ? "Downloading the AI detector (one time)…"
            : "Loading AI model (first run can take ~15 s)…";
        });
        aiReady = true;
      } catch {
        toast("AI model could not load — the skin check will still run");
      }
    }

    label.textContent = aiReady ? "AI checking the image…" : "Analysing the image…";
    const data = await AwrahScan.scanImageFile(
      file,
      awrahSensitivity(),
      aiReady ? (canvas) => NsfwAI.classify(canvas) : null
    );
    data.aiEnabled = aiReady;
    bar.style.width = "100%";
    label.textContent = "Check complete";
    renderImageCheck(data, file);
  } catch (err) {
    out.innerHTML = `
      <article class="verdict-card unknown">
        <div class="vc-top">
          <div class="vc-media">⚠️</div>
          <div class="vc-head">
            <span class="badge unknown">Couldn't check</span>
            <h3>This image could not be analysed</h3>
            <p class="muted">${esc(err && err.message ? err.message : "Unknown error")}</p>
          </div>
        </div>
        <p class="vc-summary">Try a JPG, PNG or WebP image. On iPhone, HEIC photos sometimes need to be exported as JPG first.</p>
      </article>`;
    label.textContent = "Failed";
  } finally {
    imageBusy = false;
    setTimeout(() => { prog.hidden = true; }, 1200);
  }
}

function renderImageCheck(data, file) {
  const agg = data.aggregate;
  const r = data.results[0];
  const ai = agg.ai || { checked: 0, explicit: 0, sexy: 0, peak: 0 };
  const aiRan = ai.checked > 0;
  const explicit = ai.explicit > 0;

  let cls, emoji, title, sub, note;
  if (explicit || agg.verdict === "haram") {
    cls = "haram";
    emoji = "🚫";
    title = "BAD IMAGE — HARAM TO LOOK";
    sub = explicit ? "Private parts / nudity were detected" : "High skin exposure in the awrah areas";
    note = explicit
      ? `The AI found explicit nudity / private parts (${Math.round(ai.peak * 100)}% peak confidence). Do not look at this image.`
      : "The skin check found high exposure in the torso / lower body. This is likely haram to look at.";
  } else if (agg.verdict === "doubtful") {
    cls = "doubtful";
    emoji = "⚠️";
    title = "CHECK FIRST — MAY BE HARAM";
    sub = "Some skin exposure or suggestive content was found";
    note = "The image shows noticeable skin exposure or was flagged as suggestive. Avoid it if you are not sure.";
  } else {
    cls = "halal";
    emoji = "✅";
    title = "OK IMAGE — NO EXPOSURE FOUND";
    sub = "No private parts or high skin exposure detected";
    note = "This checks modesty (awrah) only. It does not judge other haram content (magic, idols, mockery of Islam, etc.).";
  }

  const pct = Math.round(Math.min(1, agg.topAvg) * 100);

  $("#imageResult").innerHTML = `
    <article class="verdict-card ${cls}">
      <div class="vc-top">
        <div class="vc-media"><img src="${r.thumb}" alt=""></div>
        <div class="vc-head">
          <span class="badge ${cls}">${cls === "halal" ? "No exposure" : cls === "doubtful" ? "Doubtful" : "Haram"}</span>
          <h3>Image check result</h3>
          <p class="muted">${esc(file.name)}</p>
        </div>
      </div>

      <div class="plain-verdict ${cls}">
        <span class="pv-emoji">${emoji}</span>
        <span class="pv-copy"><b>${title}</b><small>${sub}</small></span>
      </div>

      <p class="vc-summary">${esc(note)}</p>

      <div class="block-title">AI private-parts check</div>
      ${aiRan ? `
        <div class="ai-verdict ${explicit ? "bad" : ai.sexy ? "warn" : "good"}">
          ${explicit
            ? `🚫 Explicit nudity / private parts detected · ${Math.round(ai.peak * 100)}%`
            : ai.sexy
              ? `⚠️ Suggestive · ${Math.round(ai.sexy * 100)}%`
              : `✓ No private parts or nudity detected`}
        </div>
        <p class="tiny">Deep AI model (NSFWJS, runs on your device) · ${Math.round(ai.peak * 100)}% peak confidence</p>
      ` : `<p class="tiny">The AI check was off or couldn't load — this answer uses the skin-exposure check only.</p>`}

      <div class="block-title">Skin-exposure estimate</div>
      <div class="meter ${cls === "haram" ? "high" : cls === "doubtful" ? "medium" : "low"}">
        <div class="meter-fill" style="width:${pct}%"></div>
      </div>
      <div class="stat-row">
        <span><b>${pct}%</b> peak skin risk</span>
        <span><b>${aiRan ? ai.explicit : "—"}</b> explicit found</span>
        <span><b>1</b> checked</span>
      </div>

      <div class="vc-actions">
        <button class="btn primary" data-act="image-again">Check another image</button>
      </div>
      <p class="vc-source">On-device image scan · ${data.aiEnabled ? "AI + skin check" : "skin check only"} · nothing uploaded</p>
    </article>`;
  $("#imageResult").scrollIntoView({ behavior: "smooth", block: "nearest" });
}

function renderAwrahResult(data, file) {
  const agg = data.aggregate;
  const ai = agg.ai || { checked: 0, explicit: 0, sexy: 0, peak: 0 };
  const aiRan = ai.checked > 0;
  const explicit = ai.explicit > 0;
  const isVideo = data.kind === "video";

  const copy = {
    halal: { label: "No exposure detected", desc: "No strong skin exposure was detected in the checked frames. This does not make the whole video halal — music, speech and other scenes still matter." },
    doubtful: { label: "Needs review", desc: "Some frames show significant skin exposure in the torso / lower-body area. Open the flagged frames and judge for yourself before watching." },
    haram: { label: "Likely immodest — avoid", desc: "Multiple frames show high skin exposure in the awrah areas. This is likely haram to watch. Review the flagged frames to confirm." }
  }[agg.verdict];

  let title = "Awrah check result";
  let desc = copy.desc;
  const plain = explicit
    ? { emoji: "🚫", title: "BAD VIDEO — DON'T OPEN", sub: "Private parts were seen in the checked frames" }
    : {
      halal: { emoji: "✅", title: "NO EXPOSURE FOUND", sub: "No private parts or high skin exposure seen" },
      doubtful: { emoji: "⚠️", title: "CHECK BEFORE WATCHING", sub: "Some skin exposure was found" },
      haram: { emoji: "🚫", title: "BAD VIDEO — DON'T OPEN", sub: "High skin exposure in the awrah areas" }
    }[agg.verdict];

  if (explicit) {
    title = "Private parts detected — haram";
    copy.label = "Haram — private parts";
    desc = `The AI detected explicit nudity / exposed private parts in ${ai.explicit} of ${ai.checked} checked frame${ai.checked === 1 ? "" : "s"}. This is haram to watch.${isVideo ? " Open the flagged frames if you want to confirm." : ""}`;
  } else if (aiRan && ai.sexy > 0) {
    desc += ` The AI also flagged ${ai.sexy} frame${ai.sexy === 1 ? "" : "s"} as sexually suggestive, although no explicit nudity was detected.`;
  }

  const flagged = data.results
    .filter(f => f.level !== "low" || (f.ai && (f.ai.explicit >= 0.5 || f.ai.sexy >= 0.65)))
    .sort((a, b) => {
      const av = a.ai ? Math.max(a.ai.explicit, a.ai.sexy) : 0;
      const bv = b.ai ? Math.max(b.ai.explicit, b.ai.sexy) : 0;
      return bv - av || b.score - a.score;
    });
  const shown = flagged.slice(0, 6);
  const pct = Math.round(Math.min(1, agg.topAvg) * 100);
  const meta = isVideo
    ? `${data.results.length} frames from a ${fmtTime(data.duration)} video`
    : "1 photo analysed";

  $("#frameResult").innerHTML = `
    <article class="verdict-card ${agg.verdict}">
      <div class="vc-top">
        <div class="vc-media">${agg.verdict === "halal" ? "✅" : agg.verdict === "doubtful" ? "⚠️" : "🚫"}</div>
        <div class="vc-head">
          <span class="badge ${agg.verdict}">${esc(copy.label)}</span>
          <h3>${esc(title)}</h3>
          <p class="muted">${esc(meta)}</p>
        </div>
      </div>

      <div class="plain-verdict ${agg.verdict}">
        <span class="pv-emoji">${plain.emoji}</span>
        <span class="pv-copy"><b>${plain.title}</b><small>${plain.sub}</small></span>
      </div>

      <p class="vc-summary">${esc(desc)}</p>

      ${aiRan ? `
        <div class="block-title">AI private-parts check</div>
        <div class="ai-verdict ${ai.explicit ? "bad" : ai.sexy ? "warn" : "good"}">
          ${ai.explicit
      ? `🚫 ${ai.explicit} frame${ai.explicit === 1 ? "" : "s"} with explicit nudity / private parts`
      : ai.sexy
        ? `⚠️ ${ai.sexy} sexually suggestive frame${ai.sexy === 1 ? "" : "s"} — no explicit nudity`
        : `✓ No private parts or nudity detected`}
        </div>
        <p class="tiny">Deep AI model (NSFWJS, runs on your device) · ${ai.checked} frame${ai.checked === 1 ? "" : "s"} checked · ${Math.round(ai.peak * 100)}% peak confidence</p>
      ` : `
        <div class="block-title">AI private-parts check</div>
        <p class="tiny">The AI check was off or couldn't load — this result uses the skin-exposure check only.</p>
      `}

      <div class="block-title">Skin-exposure estimate</div>
      <div class="meter ${agg.verdict === "haram" ? "high" : agg.verdict === "doubtful" ? "medium" : "low"}">
        <div class="meter-fill" style="width:${pct}%"></div>
      </div>
      <div class="stat-row">
        <span><b>${pct}%</b> peak skin risk</span>
        <span><b>${flagged.length}</b> flagged frame${flagged.length === 1 ? "" : "s"}</span>
        <span><b>${agg.count}</b> checked</span>
      </div>

      ${shown.length ? `
        <details class="frame-details">
          <summary>Show flagged frames (${shown.length})</summary>
          <div class="frames-gallery">
            ${shown.map(f => `
              <figure>
                <img src="${f.thumb}" alt="">
                <figcaption>${isVideo ? fmtTime(f.time) : "Photo"} · ${Math.round(f.score * 100)}%${f.ai && f.ai.explicit >= 0.5 ? " · AI" : ""}</figcaption>
              </figure>`).join("")}
          </div>
        </details>` : `<div class="clean-box">✓ Every checked frame looked low-exposure.</div>`}

      <div class="vc-actions">
        <button class="btn primary" data-act="awrah-again">Check another file</button>
      </div>
      <p class="vc-source">On-device scan · ${esc(file.name)} · sensitivity: ${esc(data.sensitivity)} · ${data.aiEnabled ? "AI + skin check" : "skin check only"} · nothing uploaded</p>
    </article>`;
}

/* ============================================================
   Ingredient checker
   ============================================================ */
function runIngredientCheck() {
  const text = $("#ingredientText").value.trim();
  if (!text) { toast("Paste or type the ingredients first"); return; }
  const analysis = analyzeIngredients(text);
  const copy = VERDICT_COPY[analysis.verdict];
  const plain = PLAIN_FOOD[analysis.verdict];
  const hits = analysis.hits.filter(h => h.status !== "halal");
  const good = analysis.hits.filter(h => h.status === "halal");

  $("#ingredientResult").innerHTML = `
    <article class="verdict-card ${analysis.verdict}">
      <div class="vc-top">
        <div class="vc-media">🧪</div>
        <div class="vc-head">
          <span class="badge ${analysis.verdict}">${copy.label}</span>
          <h3>Ingredient check</h3>
          <p class="muted">${analysis.hits.length} match${analysis.hits.length === 1 ? "" : "es"} found</p>
        </div>
      </div>
      <div class="plain-verdict ${analysis.verdict}">
        <span class="pv-emoji">${plain.emoji}</span>
        <span class="pv-copy"><b>${plain.title}</b><small>${plain.sub}</small></span>
      </div>
      <p class="vc-summary"><strong>${esc(copy.short)}.</strong> ${esc(copy.desc)}</p>
      ${hits.length ? `<div class="block-title">Flagged</div><ul class="hit-list">${hits.map(hitRow).join("")}</ul>` : analysis.verdict === "unknown" ? `<div class="clean-box warn">No known haram, doubtful or halal ingredients were recognised in this text. Read the full pack label, or check certification.</div>` : `<div class="clean-box">✓ Nothing haram or doubtful in this list.</div>`}
      ${good.length ? `<div class="block-title">Halal markers</div><ul class="hit-list">${good.map(hitRow).join("")}</ul>` : ""}
      <p class="vc-source">Text analysis only — “natural flavour” and unlisted ingredients can still hide animal sources.</p>
    </article>`;
  $("#ingredientResult").scrollIntoView({ behavior: "smooth", block: "nearest" });
}

/* ============================================================
   E-number dictionary
   ============================================================ */
const dict = { filter: "all", q: "" };

function renderDictionary() {
  const box = $("#dictList");
  if (!box) return;
  const q = dict.q.trim().toLowerCase();
  let rows = E_TABLE.filter(([code, name, status]) => {
    if (dict.filter !== "all" && status !== dict.filter) return false;
    if (!q) return true;
    return code.toLowerCase().includes(q) || name.toLowerCase().includes(q);
  });

  const counts = { all: E_TABLE.length, halal: 0, doubtful: 0, haram: 0 };
  E_TABLE.forEach(([, , s]) => counts[s]++);
  $$("#dictFilters .chip-filter").forEach(btn => {
    const f = btn.dataset.filter;
    btn.classList.toggle("active", f === dict.filter);
    btn.textContent = `${f === "all" ? "All" : f[0].toUpperCase() + f.slice(1)} (${counts[f]})`;
  });

  if (!rows.length) {
    box.innerHTML = `<p class="empty-note">No E-numbers match “${esc(dict.q)}”.</p>`;
    return;
  }

  box.innerHTML = rows.map(([code, name, status, note]) => `
    <div class="dict-row">
      <span class="dict-code">${esc(code)}</span>
      <span class="dict-main">
        <span class="dict-name">${esc(name)}</span>
        <span class="dict-note">${esc(note)}</span>
      </span>
      <span class="pill ${status}">${status === "doubtful" ? "Doubtful" : status === "halal" ? "Halal" : "Haram"}</span>
    </div>`).join("");
}

/* ============================================================
   Library
   ============================================================ */
function renderLibrary() {
  const box = $("#libraryGrid");
  if (!box) return;
  box.innerHTML = LIBRARY.map(cat => `
    <a class="lib-card" href="https://www.youtube.com/results?search_query=${encodeURIComponent(cat.q)}" target="_blank" rel="noopener">
      <span class="lib-icon">${cat.icon}</span>
      <span class="lib-title">${esc(cat.title)}</span>
      <span class="lib-desc">${esc(cat.desc)}</span>
      <span class="lib-go">Watch on YouTube →</span>
    </a>`).join("");
}

/* ============================================================
   Tabs & wiring
   ============================================================ */
function switchView(name) {
  $$(".view").forEach(v => v.classList.toggle("active", v.id === "view-" + name));
  $$(".tab-btn").forEach(b => b.classList.toggle("active", b.dataset.view === name));
  if (name !== "scan") stopCamera();
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function initTabs() {
  $$(".tab-btn").forEach(btn => btn.addEventListener("click", () => switchView(btn.dataset.view)));
}

function initNetworkPill() {
  const pill = $("#netPill");
  const update = () => {
    pill.textContent = navigator.onLine ? "Online" : "Offline";
    pill.classList.toggle("off", !navigator.onLine);
    pill.title = navigator.onLine
      ? "Online: product lookup and YouTube info enabled"
      : "Offline: built-in database and ingredient check still work";
  };
  window.addEventListener("online", update);
  window.addEventListener("offline", update);
  update();
}

function initPanels() {
  $$(".panel-toggle").forEach(btn => {
    btn.addEventListener("click", () => {
      const panel = btn.closest(".panel");
      panel.classList.toggle("open");
      const body = $("#" + btn.dataset.target);
      if (body) body.hidden = !panel.classList.contains("open");
    });
  });
}

function initDemoChips() {
  const box = $("#demoChips");
  if (!box) return;
  const demos = [
    ["5449000000996", "Cola"],
    ["3017620422003", "Nutella"],
    ["7622300336738", "Oreo"],
    ["5000159461122", "Snickers"]
  ];
  box.innerHTML = `<span class="chip-label">Try:</span>` + demos.map(([code, label]) =>
    `<button class="chip demo" data-demo="${code}">${label}</button>`).join("");
}

function initIngredientSamples() {
  const box = $("#ingredientSamples");
  if (!box) return;
  const samples = [
    ["Pork gelatin", "Sugar, glucose syrup, pork gelatin, citric acid, colour (E120)"],
    ["Doubtful", "Wheat flour, palm oil, emulsifier (E471), natural flavouring, salt"],
    ["Halal", "Chickpeas, olive oil, tahini, lemon juice, salt, halal certified"]
  ];
  box.innerHTML = samples.map(([label, text], i) =>
    `<button class="chip demo" data-sample="${i}">${label}</button>`).join("");
  box.addEventListener("click", (e) => {
    const b = e.target.closest("[data-sample]");
    if (!b) return;
    $("#ingredientText").value = samples[+b.dataset.sample][1];
  });
}

function onGlobalClick(e) {
  const demo = e.target.closest("[data-demo]");
  if (demo) {
    $("#barcodeInput").value = demo.dataset.demo;
    lookupBarcode(demo.dataset.demo);
    return;
  }
  const recent = e.target.closest("[data-barcode]");
  if (recent) {
    $("#barcodeInput").value = recent.dataset.barcode;
    lookupBarcode(recent.dataset.barcode);
    return;
  }
  const act = e.target.closest("[data-act]");
  if (!act) return;
  const a = act.dataset.act;
  if (a === "scan-again") { $("#scanResult").innerHTML = ""; startCamera(); }
  if (a === "retake") { $("#scanResult").innerHTML = ""; startCamera(); }
  if (a === "screen-again") { $("#videoResult").innerHTML = ""; $("#videoUrl").value = ""; $("#videoText").value = ""; }
  if (a === "focus-ingredients") {
    const panel = $("#ingredientPanel");
    panel.classList.add("open");
    $("#ingredientBody").hidden = false;
    panel.scrollIntoView({ behavior: "smooth", block: "center" });
    $("#ingredientText").focus();
  }
  if (a === "awrah-again") {
    $("#videoFile").value = "";
    $("#fileName").hidden = true;
    $("#frameResult").innerHTML = "";
    $("#frameCheckCard").scrollIntoView({ behavior: "smooth", block: "start" });
  }
  if (a === "image-again") {
    $("#imageFile").value = "";
    $("#imageName").hidden = true;
    $("#imageResult").innerHTML = "";
    $("#imageCheckCard").scrollIntoView({ behavior: "smooth", block: "start" });
  }
  if (a === "check-paste") {
    const ta = $("#pasteIngredients");
    const out = $("#pasteResult");
    const text = ta ? ta.value.trim() : "";
    if (!text) { toast("Paste the ingredients first"); return; }
    const analysis = analyzeIngredients(text);
    const pCopy = VERDICT_COPY[analysis.verdict];
    const pPlain = PLAIN_FOOD[analysis.verdict];
    const pHits = analysis.hits.filter(h => h.status !== "halal");
    if (out) {
      out.innerHTML = `
        <div class="plain-verdict ${analysis.verdict}" style="margin-top:14px">
          <span class="pv-emoji">${pPlain.emoji}</span>
          <span class="pv-copy"><b>${pPlain.title}</b><small>${pPlain.sub}</small></span>
        </div>
        <p class="vc-summary" style="margin-top:10px"><strong>${esc(pCopy.short)}.</strong> ${esc(pCopy.desc)}</p>
        ${pHits.length ? `<div class="block-title">Flagged ingredients</div><ul class="hit-list">${pHits.map(hitRow).join("")}</ul>` : analysis.verdict === "unknown" ? `<div class="clean-box warn">No known haram, doubtful or halal ingredients were recognised. Read the full pack label, or check certification.</div>` : `<div class="clean-box">✓ Nothing haram or doubtful in this list.</div>`}`;
    }
    const pCode = act.dataset.code || "";
    const pName = act.dataset.pname || "Unknown product";
    if (pCode) {
      saveRecent({ barcode: pCode, name: pName, verdict: analysis.verdict, verdictLabel: pCopy.label, ts: Date.now() });
      const inp = $("#barcodeInput");
      if (inp && !inp.value) inp.value = pCode;
    }
    toast("Ingredients checked");
  }
  if (a === "copy-ai-prompt") {
    const ta = $("#aiPromptText");
    const text = ta ? ta.value : "";
    if (!text) { toast("No question to copy"); return; }
    const done = () => toast("Question copied — paste it in Muse / OpenCode / ChatGPT / Claude / Gemini");
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done).catch(() => {
        if (ta) { ta.select(); try { document.execCommand("copy"); } catch { /* ignore */ } }
        done();
      });
    } else if (ta) {
      ta.select();
      try { document.execCommand("copy"); } catch { /* ignore */ }
      done();
    }
  }
}

function init() {
  initTabs();
  initNetworkPill();
  initPanels();
  initDemoChips();
  initIngredientSamples();
  renderRecent();
  renderDictionary();
  renderLibrary();

  $("#btnStartCam")?.addEventListener("click", startCamera);
  document.addEventListener("click", (e) => {
    if (e.target.closest("#btnStopCam")) stopCamera();
    if (e.target.closest("#btnSnap")) capturePhoto();
  });
  $("#btnBarcodeGo")?.addEventListener("click", () => lookupBarcode($("#barcodeInput").value));
  $("#barcodeInput")?.addEventListener("keydown", (e) => {
    if (e.key === "Enter") lookupBarcode($("#barcodeInput").value);
  });
  $("#btnIngredientCheck")?.addEventListener("click", runIngredientCheck);
  $("#btnScreenVideo")?.addEventListener("click", screenVideo);

  /* AI private-parts check preference */
  const aiCb = $("#deepAi");
  if (aiCb) {
    try { aiCb.checked = localStorage.getItem(AI_KEY) !== "0"; } catch { }
    aiCb.addEventListener("change", () => {
      try { localStorage.setItem(AI_KEY, aiCb.checked ? "1" : "0"); } catch { }
      toast(aiCb.checked ? "AI private-parts check is on" : "AI off — skin-exposure check only");
    });
  }

  /* quick image check */
  $("#imageFile")?.addEventListener("change", (e) => {
    const f = e.target.files && e.target.files[0];
    if (f) handleImageCheck(f);
  });
  const imgDrop = $("#imageDrop");
  if (imgDrop) {
    ["dragenter", "dragover"].forEach(ev => imgDrop.addEventListener(ev, (e) => {
      e.preventDefault();
      imgDrop.classList.add("over");
    }));
    ["dragleave", "dragend", "drop"].forEach(ev => imgDrop.addEventListener(ev, (e) => {
      e.preventDefault();
      imgDrop.classList.remove("over");
    }));
    imgDrop.addEventListener("drop", (e) => {
      const f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
      if (f) handleImageCheck(f);
    });
  }

  /* video awrah check */
  $("#videoFile")?.addEventListener("change", (e) => {
    const f = e.target.files && e.target.files[0];
    if (f) handleVideoFile(f);
  });
  const drop = $("#fileDrop");
  if (drop) {
    ["dragenter", "dragover"].forEach(ev => drop.addEventListener(ev, (e) => {
      e.preventDefault();
      drop.classList.add("over");
    }));
    ["dragleave", "dragend", "drop"].forEach(ev => drop.addEventListener(ev, (e) => {
      e.preventDefault();
      drop.classList.remove("over");
    }));
    drop.addEventListener("drop", (e) => {
      const f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
      if (f) handleVideoFile(f);
    });
  }
  $("#btnOpenYt")?.addEventListener("click", () => {
    const id = parseYouTubeId($("#videoUrl").value);
    const q = $("#videoUrl").value.trim() || $("#videoText").value.trim();
    const url = id ? `https://www.youtube.com/watch?v=${id}`
      : q ? `https://www.youtube.com/results?search_query=${encodeURIComponent(q)}`
        : "https://www.youtube.com";
    window.open(url, "_blank", "noopener");
  });
  $("#btnClearRecent")?.addEventListener("click", () => {
    localStorage.removeItem(STORE_KEY);
    renderRecent();
  });
  $("#dictSearch")?.addEventListener("input", (e) => {
    dict.q = e.target.value;
    renderDictionary();
  });
  $("#dictFilters")?.addEventListener("click", (e) => {
    const b = e.target.closest("[data-filter]");
    if (!b) return;
    dict.filter = b.dataset.filter;
    renderDictionary();
  });
  document.addEventListener("click", onGlobalClick);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) stopCamera();
  });

  if ("serviceWorker" in navigator && location.protocol.startsWith("http")) {
    navigator.serviceWorker.register("sw.js").catch(() => { });
  }
}

document.addEventListener("DOMContentLoaded", init);
