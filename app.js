(function () {
  "use strict";
  const STORE_KEY = "freehand-circle-stats-v1";
  const DIFFS = { normal: { label: "Normal", pen: 190, showCenter: true, blindInk: false }, hard: { label: "Hard", pen: 260, showCenter: false, blindInk: false }, extreme: { label: "Extreme", pen: 320, showCenter: false, blindInk: true } };
  const canvas = document.getElementById("stage");
  const ctx = canvas.getContext("2d");
  const statusEl = document.getElementById("status");
  const resultBox = document.getElementById("result-box");
  const GRADES = [["S", 95], ["A", 85], ["B", 70], ["C", 55], ["D", 40], ["F", 0]];
  const gradeOf = (s) => (GRADES.find((g) => s >= g[1]) || ["F"])[0];

  let shapeMode = "circle", difficulty = "normal", pts = [], drawing = false, lastResult = null;

  function loadStats() {
    try { return JSON.parse(localStorage.getItem(STORE_KEY)) || { played: 0, total: 0, best: 0, streak: 0 }; }
    catch (_) { return { played: 0, total: 0, best: 0, streak: 0 }; }
  }
  function saveStats(st) {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(st)); } catch (_) {}
    document.getElementById("st-played").textContent = String(st.played);
    document.getElementById("st-best").textContent = st.played ? `${st.best.toFixed(1)}%` : "-";
    document.getElementById("st-avg").textContent = st.played ? `${(st.total / st.played).toFixed(1)}%` : "-";
    document.getElementById("st-streak").textContent = String(st.streak);
  }
  function getPt(e) {
    const r = canvas.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * canvas.width, y: ((e.clientY - r.top) / r.height) * canvas.height };
  }
  function drawBase(guide) {
    const cx = canvas.width / 2, cy = canvas.height / 2;
    ctx.fillStyle = "#091220"; ctx.fillRect(0, 0, canvas.width, canvas.height);
    if (guide) {
      ctx.strokeStyle = "rgba(52,211,153,0.48)"; ctx.lineWidth = 2.5; ctx.setLineDash([6, 6]);
      if (shapeMode === "square") ctx.strokeRect(guide.cx - guide.rx, guide.cy - guide.ry, guide.rx * 2, guide.ry * 2);
      else { ctx.beginPath(); ctx.ellipse(guide.cx, guide.cy, guide.rx, guide.ry, 0, 0, Math.PI * 2); ctx.stroke(); }
      ctx.setLineDash([]);
    }
    if (DIFFS[difficulty].showCenter) {
      ctx.fillStyle = "#fbbf24"; ctx.beginPath(); ctx.arc(cx, cy, 5, 0, Math.PI * 2); ctx.fill();
    }
  }
  function scoreLoop() {
    if (pts.length < 18) { statusEl.textContent = "Draw a fuller closed loop."; return; }
    const cx = pts.reduce((a, p) => a + p.x, 0) / pts.length;
    const cy = pts.reduce((a, p) => a + p.y, 0) / pts.length;
    let relRmse = 0, rx = 100, ry = 100;
    if (shapeMode === "circle") {
      const radii = pts.map((p) => Math.hypot(p.x - cx, p.y - cy));
      const meanR = radii.reduce((a, b) => a + b, 0) / radii.length;
      if (meanR < 28) { statusEl.textContent = "Draw a larger circle."; return; }
      relRmse = Math.sqrt(radii.reduce((a, r) => a + (r - meanR) ** 2, 0) / radii.length) / meanR;
      rx = ry = meanR;
    } else if (shapeMode === "oval") {
      const dxs = pts.map((p) => Math.abs(p.x - cx)), dys = pts.map((p) => Math.abs(p.y - cy));
      rx = Math.max(30, dxs.reduce((a, b) => a + b, 0) / dxs.length * 1.57);
      ry = Math.max(20, dys.reduce((a, b) => a + b, 0) / dys.length * 1.57);
      const ratioPenalty = Math.abs(rx / ry - 1.65) * 0.14;
      const errs = pts.map((p) => Math.abs(Math.hypot((p.x - cx) / rx, (p.y - cy) / ry) - 1));
      relRmse = Math.sqrt(errs.reduce((a, v) => a + v * v, 0) / errs.length) + ratioPenalty;
    } else {
      const hw = Math.max(28, Math.max(...pts.map((p) => Math.abs(p.x - cx))));
      const hh = Math.max(28, Math.max(...pts.map((p) => Math.abs(p.y - cy))));
      const s = (hw + hh) / 2; rx = ry = s;
      const errs = pts.map((p) => Math.abs(Math.max(Math.abs(p.x - cx), Math.abs(p.y - cy)) - s) / s);
      relRmse = Math.sqrt(errs.reduce((a, v) => a + v * v, 0) / errs.length);
    }
    const gap = Math.hypot(pts[0].x - pts[pts.length - 1].x, pts[0].y - pts[pts.length - 1].y) / Math.max(rx, ry);
    let span = 0;
    for (let i = 1; i < pts.length; i++) {
      let d = Math.atan2(pts[i].y - cy, pts[i].x - cx) - Math.atan2(pts[i - 1].y - cy, pts[i - 1].x - cx);
      if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; span += d;
    }
    const coverage = Math.min(1, Math.abs(span) / (Math.PI * 2));
    if (coverage < 0.72) { statusEl.textContent = "Close your loop all the way around!"; return; }
    const raw = Math.max(0, 100 - relRmse * DIFFS[difficulty].pen - Math.min(1, gap) * 18 - (1 - coverage) * 40);
    const score = Number(raw.toFixed(1)), grade = gradeOf(score);
    lastResult = { score, grade, mode: `${shapeMode} · ${DIFFS[difficulty].label}` };
    drawBase({ cx, cy, rx, ry });
    ctx.strokeStyle = score >= 90 ? "#34d399" : score >= 75 ? "#38bdf8" : "#fb7185";
    ctx.lineWidth = 4.5; ctx.lineCap = "round"; ctx.lineJoin = "round";
    ctx.beginPath(); pts.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y))); ctx.stroke();
    resultBox.innerHTML = `Score <strong>${score.toFixed(1)}% (${grade})</strong><br>Shape: ${shapeMode} &middot; Gap: ${Math.round(gap * 100)}% &middot; Coverage: ${Math.round(coverage * 100)}%`;
    resultBox.classList.remove("hidden");
    statusEl.textContent = score >= 90 ? "Compass-grade trace!" : "Green dashed guide shows the best-fit shape.";
    const st = loadStats(); st.played += 1; st.total += score; st.best = Math.max(st.best, score); st.streak = score >= 80 ? st.streak + 1 : 0; saveStats(st);
  }

  canvas.addEventListener("pointerdown", (e) => { drawing = true; pts = [getPt(e)]; canvas.setPointerCapture(e.pointerId); resultBox.classList.add("hidden"); drawBase(null); });
  canvas.addEventListener("pointermove", (e) => {
    if (!drawing) return;
    const p = getPt(e), prev = pts[pts.length - 1]; pts.push(p);
    if (!DIFFS[difficulty].blindInk) {
      ctx.strokeStyle = "#38bdf8"; ctx.lineWidth = 4; ctx.lineCap = "round";
      ctx.beginPath(); ctx.moveTo(prev.x, prev.y); ctx.lineTo(p.x, p.y); ctx.stroke();
    }
  });
  canvas.addEventListener("pointerup", () => { if (!drawing) return; drawing = false; scoreLoop(); });
  document.querySelectorAll(".diff-btn").forEach((btn) => btn.addEventListener("click", () => {
    difficulty = btn.dataset.diff;
    document.querySelectorAll(".diff-btn").forEach((b) => { b.classList.toggle("active", b === btn); b.setAttribute("aria-pressed", String(b === btn)); });
    drawBase(null);
    statusEl.textContent = DIFFS[difficulty].blindInk ? "Extreme: ink is invisible until you lift your finger!" : `Draw one continuous ${shapeMode}.`;
  }));
  document.querySelectorAll(".ratio-btn").forEach((btn) => btn.addEventListener("click", () => {
    shapeMode = btn.dataset.shape;
    document.querySelectorAll(".ratio-btn").forEach((b) => { b.classList.toggle("active", b === btn); b.setAttribute("aria-pressed", String(b === btn)); });
    drawBase(null);
    statusEl.textContent = `Draw one smooth ${shapeMode}${shapeMode === "oval" ? " (wide 1.6:1)" : ""}.`;
  }));
  document.getElementById("btn-clear").addEventListener("click", () => { pts = []; drawBase(null); resultBox.classList.add("hidden"); });
  document.getElementById("btn-share").addEventListener("click", () => {
    const txt = lastResult
      ? `Freehand Circle (${lastResult.mode}) — ${lastResult.score.toFixed(1)}% (${lastResult.grade})\nhttps://rabsum.github.io/freehand-circle/`
      : `Freehand Circle — Loop precision test\nhttps://rabsum.github.io/freehand-circle/`;
    navigator.clipboard?.writeText(txt).then(() => { statusEl.textContent = "Result copied to clipboard!"; }, () => {});
  });

  saveStats(loadStats()); drawBase(null);
})();
