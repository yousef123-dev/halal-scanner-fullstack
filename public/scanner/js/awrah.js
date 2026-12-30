/* ============================================================
   Awrah / skin-exposure analysis
   Runs 100% on-device (canvas pixel analysis, no uploads).
   ============================================================ */
const AwrahScan = (() => {
  const THRESH = {
    relaxed: { torso: 0.38, lower: 0.42 },
    balanced: { torso: 0.28, lower: 0.32 },
    strict: { torso: 0.20, lower: 0.24 }
  };

  function isSkinPixel(r, g, b) {
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    /* YCbCr skin chrominance — works across many skin tones */
    const cb = 128 - 0.168736 * r - 0.331264 * g + 0.5 * b;
    const cr = 128 + 0.5 * r - 0.418688 * g - 0.081312 * b;
    const ycc = cb >= 76 && cb <= 128 && cr >= 132 && cr <= 174;
    /* RGB guard against beige walls, wood and sand */
    const rgb = r > 70 && g > 34 && b > 14 && (max - min) > 12 && r > g && g >= b * 0.85;
    return ycc && rgb;
  }

  function regionRatio(data, w, h, x0, x1, y0, y1) {
    const px0 = Math.floor(x0 * w), px1 = Math.ceil(x1 * w);
    const py0 = Math.floor(y0 * h), py1 = Math.ceil(y1 * h);
    let total = 0, skin = 0;
    for (let y = py0; y < py1; y++) {
      for (let x = px0; x < px1; x++) {
        const i = (y * w + x) * 4;
        total++;
        if (isSkinPixel(data[i], data[i + 1], data[i + 2])) skin++;
      }
    }
    return total ? skin / total : 0;
  }

  function fromSource(source, maxWidth = 192) {
    const w = source.videoWidth || source.naturalWidth || source.width || 0;
    const h = source.videoHeight || source.naturalHeight || source.height || 0;
    if (!w || !h) throw new Error("Empty frame");
    const scale = Math.min(1, maxWidth / Math.max(w, h));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(2, Math.round(w * scale));
    canvas.height = Math.max(2, Math.round(h * scale));
    canvas.getContext("2d", { willReadFrequently: true })
      .drawImage(source, 0, 0, canvas.width, canvas.height);
    return canvas;
  }

  function analyzeCanvas(canvas, sensitivity = "balanced") {
    const w = canvas.width, h = canvas.height;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    const img = ctx.getImageData(0, 0, w, h);
    const d = img.data;
    const t = THRESH[sensitivity] || THRESH.balanced;

    /* chest / stomach and lower body — the head is deliberately excluded */
    const torso = regionRatio(d, w, h, 0.30, 0.70, 0.36, 0.68);
    const lower = regionRatio(d, w, h, 0.30, 0.70, 0.68, 0.96);
    const whole = regionRatio(d, w, h, 0, 1, 0, 1);

    const torsoScore = Math.min(1.25, torso / t.torso) / 1.25;
    const lowerScore = Math.min(1.25, lower / t.lower) / 1.25;
    const score = Math.round((torsoScore * 0.55 + lowerScore * 0.45) * 100) / 100;
    const level = score >= 0.8 ? "high" : score >= 0.48 ? "medium" : "low";

    return { score, level, torso, lower, whole };
  }

  function makeThumb(canvas, maxWidth = 150) {
    const scale = Math.min(1, maxWidth / canvas.width);
    const c = document.createElement("canvas");
    c.width = Math.round(canvas.width * scale);
    c.height = Math.round(canvas.height * scale);
    c.getContext("2d").drawImage(canvas, 0, 0, c.width, c.height);
    return c.toDataURL("image/jpeg", 0.62);
  }

  function seek(video, time) {
    return new Promise((resolve) => {
      let done = false;
      const finish = () => {
        if (done) return;
        done = true;
        video.removeEventListener("seeked", finish);
        resolve();
      };
      video.addEventListener("seeked", finish);
      setTimeout(finish, 1800);
      const max = Math.max(0, (isFinite(video.duration) ? video.duration : 0) - 0.06);
      video.currentTime = Math.min(Math.max(0, time), max);
    });
  }

  async function resolveDuration(video) {
    if (isFinite(video.duration) && video.duration > 0) return video.duration;
    /* Chrome reports Infinity for some WebM files until you seek past the end */
    await new Promise((resolve) => {
      let done = false;
      const finish = () => {
        if (done) return;
        done = true;
        video.removeEventListener("durationchange", finish);
        resolve();
      };
      video.addEventListener("durationchange", finish);
      setTimeout(finish, 1600);
      try { video.currentTime = 1e101; } catch { finish(); }
    });
    return isFinite(video.duration) && video.duration > 0 ? video.duration : 0;
  }

  async function sampleWhilePlaying(video, frames, sensitivity, onProgress) {
    const results = [];
    try { video.currentTime = 0; } catch { }
    try { await video.play(); } catch { }
    for (let i = 0; i < frames; i++) {
      await new Promise(res => setTimeout(res, 380));
      if (video.ended || video.paused) break;
      const canvas = fromSource(video, 192);
      const r = analyzeCanvas(canvas, sensitivity);
      r.time = video.currentTime || i * 0.38;
      r.thumb = makeThumb(canvas);
      results.push(r);
      onProgress((i + 1) / frames, r);
    }
    try { video.pause(); } catch { }
    if (!results.length) throw new Error("This video could not be read by your browser.");
    return results;
  }

  async function scanVideoFile(file, opts = {}) {
    const sensitivity = opts.sensitivity || "balanced";
    const frames = opts.frames || 16;
    const onProgress = opts.onProgress || (() => { });
    const classifyFrame = typeof opts.classify === "function" ? opts.classify : null;
    const video = document.createElement("video");
    video.muted = true;
    video.playsInline = true;
    video.preload = "auto";
    const url = URL.createObjectURL(file);
    video.src = url;

    try {
      await new Promise((resolve, reject) => {
        const ok = () => resolve();
        video.addEventListener("loadeddata", ok, { once: true });
        video.addEventListener("error", () => reject(new Error("This video format can't be read by your browser.")), { once: true });
        setTimeout(() => reject(new Error("Timed out loading the video.")), 20000);
        video.load();
      });

      const duration = await resolveDuration(video);

      let results = [];
      let effectiveDuration = duration;

      if (duration > 0) {
        for (let i = 1; i <= frames; i++) {
          const time = duration * (i / (frames + 1));
          await seek(video, time);
          const canvas = fromSource(video, 192);
          const r = analyzeCanvas(canvas, sensitivity);
          r.time = time;
          r.thumb = makeThumb(canvas);
          if (classifyFrame) {
            try { r.ai = await classifyFrame(canvas); } catch { /* skin check still counts */ }
          }
          results.push(r);
          onProgress(i / frames, r);
          await new Promise(res => setTimeout(res, 0));
        }
      } else {
        const sampled = await sampleWhilePlaying(video, frames, sensitivity, onProgress);
        if (classifyFrame) {
          for (const r of sampled) {
            /* frames are already gone; re-run AI on the stored thumbnail */
            if (!r.thumb) continue;
            try {
              const img = new Image();
              img.src = r.thumb;
              await new Promise((res) => { img.onload = res; img.onerror = res; });
              r.ai = await classifyFrame(img);
            } catch { }
          }
        }
        results = sampled;
        effectiveDuration = video.duration || results.length * 0.38;
      }

      return { kind: "video", duration: effectiveDuration, results, sensitivity, aggregate: aggregate(results) };
    } finally {
      URL.revokeObjectURL(url);
      video.removeAttribute("src");
      try { video.load(); } catch { }
    }
  }

  async function scanImageFile(file, sensitivity = "balanced", classify = null) {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.src = url;
    try {
      await new Promise((resolve, reject) => {
        img.onload = resolve;
        img.onerror = () => reject(new Error("This image can't be read."));
      });
      const canvas = fromSource(img, 220);
      const r = analyzeCanvas(canvas, sensitivity);
      r.time = 0;
      r.thumb = makeThumb(canvas, 220);
      if (typeof classify === "function") {
        try { r.ai = await classify(canvas); } catch { }
      }
      return { kind: "image", results: [r], sensitivity, aggregate: aggregate([r]) };
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  function aggregate(results) {
    const scores = results.map(r => r.score).sort((a, b) => b - a);
    const top = scores.slice(0, Math.min(3, scores.length));
    const topAvg = top.reduce((a, b) => a + b, 0) / top.length;
    const high = results.filter(r => r.level === "high").length;
    const medium = results.filter(r => r.level === "medium").length;

    /* AI nudity results, when the deep check ran */
    const aiResults = results.filter(r => r.ai);
    const aiChecked = aiResults.length;
    const aiExplicit = aiResults.filter(r => r.ai.explicit >= 0.55).length;
    const aiSexy = aiResults.filter(r => r.ai.explicit < 0.55 && r.ai.sexy >= 0.60).length;
    const aiPeak = aiResults.reduce((m, r) => Math.max(m, r.ai.explicit, r.ai.sexy), 0);

    let verdict;
    if (aiExplicit > 0) verdict = "haram";
    else if (topAvg >= 0.85 || high >= Math.max(2, Math.ceil(results.length * 0.12))) verdict = "haram";
    else if (topAvg >= 0.48 || high >= 1) verdict = "doubtful";
    else verdict = "halal";

    if (verdict !== "haram" && aiSexy >= Math.max(1, Math.ceil(aiChecked * 0.2))) verdict = "doubtful";

    return {
      verdict, topAvg, high, medium, peak: scores[0] || 0, count: results.length,
      ai: { checked: aiChecked, explicit: aiExplicit, sexy: aiSexy, peak: aiPeak }
    };
  }

  return { analyzeCanvas, fromSource, scanVideoFile, scanImageFile, aggregate, THRESH };
})();

window.AwrahScan = AwrahScan;
