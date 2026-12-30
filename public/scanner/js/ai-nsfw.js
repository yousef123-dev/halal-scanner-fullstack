/* ============================================================
   Deep AI nudity check (NSFWJS + TensorFlow.js)
   Detects private parts / explicit content inside frames.
   The model runs locally after a one-time download.
   ============================================================ */
const NsfwAI = (() => {
  const SCRIPT_URL = "https://cdn.jsdelivr.net/npm/nsfwjs@4.4.0/dist/browser/nsfwjs.min.js";
  const MODEL_URL = "https://cdn.jsdelivr.net/gh/infinitered/nsfwjs@v4.4.0/models/mobilenet_v2/model.json";
  const CACHE_KEY = "indexeddb://halalscan-nsfw-v1";

  let modelPromise = null;
  let state = "idle";          /* idle | loading | ready | failed */
  let lastError = "";

  function loadScript(src) {
    return new Promise((resolve, reject) => {
      const s = document.createElement("script");
      s.src = src;
      s.async = true;
      s.onload = resolve;
      s.onerror = () => reject(new Error("AI library could not be downloaded"));
      document.head.appendChild(s);
    });
  }

  function getModel(onStage) {
    if (modelPromise) return modelPromise;
    state = "loading";
    modelPromise = (async () => {
      if (!window.nsfwjs) {
        onStage?.("script");
        await loadScript(SCRIPT_URL);
      }
      if (!window.nsfwjs) throw new Error("AI library unavailable");

      onStage?.("model");
      /* try the locally cached copy first (instant after the first run) */
      try {
        const cached = await window.nsfwjs.load(CACHE_KEY);
        state = "ready";
        return cached;
      } catch { /* not cached yet */ }

      const model = await window.nsfwjs.load(MODEL_URL);
      state = "ready";
      try { await model.model.save(CACHE_KEY); } catch { /* cache is optional */ }
      return model;
    })().catch((err) => {
      state = "failed";
      lastError = err && err.message ? err.message : "AI model failed";
      modelPromise = null;
      throw err;
    });
    return modelPromise;
  }

  function read(preds, name) {
    const hit = preds.find(p => String(p.className).toLowerCase() === name);
    return hit ? hit.probability : 0;
  }

  async function classify(source) {
    const model = await getModel();
    const preds = await model.classify(source, 5);
    const result = {
      porn: read(preds, "porn"),
      hentai: read(preds, "hentai"),
      sexy: read(preds, "sexy"),
      neutral: read(preds, "neutral"),
      drawing: read(preds, "drawing")
    };
    result.explicit = Math.max(result.porn, result.hentai);
    result.suggestive = result.sexy;
    return result;
  }

  return {
    getModel,
    classify,
    get state() { return state; },
    get error() { return lastError; }
  };
})();

window.NsfwAI = NsfwAI;
