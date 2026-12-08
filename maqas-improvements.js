/* Maqas adaptive editing patch v1.1
   Adds shot-length selection based on detected scene boundaries and makes the
   optional ONNX classifier failure explicit instead of silently doing nothing.
*/
(function () {
  'use strict';

  const maqasOriginalLabelScenes = labelScenes;
  let maqasModelNoticeShown = false;

  async function labelScenes() {
    if (busy) return;
    const model = await loadScene();
    if (!model) {
      if (!maqasModelNoticeShown) {
        maqasModelNoticeShown = true;
        const notes = document.querySelector('#notes');
        if (notes) notes.insertAdjacentHTML('beforeend',
          '<li>التعرّف الدلالي على نوع المشهد غير مفعّل: ملف النموذج غير مرفق بهذه النسخة. يستمر المحرك بالتحليل البصري والصوتي الأساسي، ولا يدّعي استخدام نموذج ذكاء اصطناعي غير موجود.</li>');
      }
      msg('تحليل المشاهد الأساسي جاهز؛ نموذج تصنيف المشاهد غير مرفق بهذه النسخة.');
      return;
    }
    return maqasOriginalLabelScenes();
  }

  // Re-plan with variable shot durations, bounded by the selected style.
  function plan() {
    const key = sty === 'auto' ? rec.k : sty;
    const S = STY[key];
    const reel = mode === 'reel';
    const n = M.length;
    if (!n || !S) {
      msg('لم أجد إطارات كافية لإنشاء خطة مونتاج.');
      return;
    }

    const fv = i => [M[i], A[i], Q[i], C[i], P[i], SP[i]];
    const sc = M.map((_, i) => S.w.reduce((sum, w, k) =>
      sum + (w + taste[k] * 0.5) * fv(i)[k], 0));
    const target = reel ? Math.min(30, D * 0.9) : Math.min(180, Math.max(20, D * 0.5), D * 0.9);
    const minSec = Math.max(0.5, (S.len && S.len[0]) || 1);
    const maxSec = Math.max(minSec, (S.len && S.len[1]) || minSec + 1);
    const minFrames = Math.max(1, Math.floor(minSec / step));
    const maxFrames = Math.max(minFrames, Math.ceil(maxSec / step));
    const midFrames = Math.max(minFrames, Math.round((minFrames + maxFrames) / 2));
    const lengths = [...new Set([minFrames, midFrames, maxFrames])];
    const cand = [];

    for (let i = 0; i < n; i++) {
      for (const len of lengths) {
        if (i + len > n) continue;
        const start = i * step;
        const end = Math.min(D, start + len * step);
        cand.push({ i, len, score: mean(sc.slice(i, i + len)), start, end });
      }
    }
    cand.sort((a, b) => b.score - a.score);

    const used = new Uint8Array(n);
    let tot = 0;
    const picks = [];
    for (const c of cand) {
      if (tot >= target) break;
      let s = snapT(c.start, cuts, 0.45);
      let e = Math.min(D, s + c.len * step);

      let nearest = null;
      for (const cut of cuts) {
        if (cut < s + minSec || cut > Math.min(D, s + maxSec)) continue;
        if (nearest === null || Math.abs(cut - e) < Math.abs(nearest - e)) nearest = cut;
      }
      if (nearest !== null && Math.abs(nearest - e) <= Math.max(0.35, step * 2)) e = nearest;

      if ((key === 'fast' || key === 'hud' || key === 'glitch') && ons.length) {
        s = snapT(s, ons, 0.25);
        const beatEnd = snapT(e, ons, 0.25);
        if (beatEnd > s + minSec * 0.65) e = beatEnd;
      }
      e = Math.min(D, Math.max(s + Math.min(minSec, D - s), Math.min(e, s + maxSec)));
      if (e - s < 0.45 || ban.some(b => s < b[1] && e > b[0])) continue;

      const first = Math.max(0, Math.floor(s / step));
      const last = Math.min(n, Math.ceil(e / step));
      let blocked = false;
      for (let j = Math.max(0, first - 1); j < Math.min(n, last + 1); j++) {
        if (used[j]) { blocked = true; break; }
      }
      if (blocked) continue;

      const mid = Math.min(n - 1, Math.max(0, Math.floor(((s + e) / 2) / step)));
      if (tot > target * 0.5 && picks.some(p => l1(p.sg, F.sig[mid]) < 0.1)) continue;
      for (let j = first; j < last; j++) used[j] = 1;

      const fm = [M, A, Q, C, P, SP].map(a => mean(a.slice(first, Math.max(first + 1, last))));
      const parts = S.w.map((w, k) => w * fm[k]);
      picks.push({ s, e, sc: c.score, fv: fm, sg: F.sig[mid], why: WHY[parts.indexOf(Math.max(...parts))] });
      tot += e - s;
    }

    picks.sort((a, b) => a.s - b.s);
    arc(picks, reel);
    edl = picks.map(p => ({ ...p, hook: p.role === 'هوك' }));
    edl.key = key;
    edl.tot = picks.reduce((sum, p) => sum + p.e - p.s, 0);
    show(S, key, sc, reel);
    if (picks.length) {
      $('#notes').insertAdjacentHTML('beforeend',
        '<li>تم تحديد مدة كل لقطة بصورة متغيرة ضمن نطاق الأسلوب، مع تقريب نهايات بعض اللقطات إلى حدود المشاهد المكتشفة بدلاً من فرض طول ثابت على جميع اللقطات.</li>');
    } else {
      msg('لم أتمكن من اختيار لقطات مناسبة؛ جرّب فيديو أطول أو أسلوباً آخر.');
    }
  }

  async function saveOut(blob, name) {
    if (!blob || !blob.size) {
      msg('فشل التصدير: ملف الفيديو الناتج فارغ.');
      return;
    }
    try {
      const C = window.Capacitor;
      if (C && C.isNativePlatform && C.isNativePlatform()) {
        const b64 = await new Promise((resolve, reject) => {
          const fr = new FileReader();
          fr.onload = () => resolve(String(fr.result).split(',')[1]);
          fr.onerror = reject;
          fr.readAsDataURL(blob);
        });
        const fs = plug('Filesystem');
        const share = plug('Share');
        if (!fs || !share) throw new Error('إضافة الحفظ أو المشاركة غير متاحة');
        const saved = await fs.writeFile({ path: name, data: b64, directory: 'CACHE' });
        await share.share({ title: name, files: [saved.uri] });
        return;
      }
    } catch (err) {
      msg('تعذر الحفظ المباشر؛ سأحاول تنزيل الملف بالطريقة العادية.');
    }
    try {
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = name;
      a.style.display = 'none';
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    } catch (err) {
      msg('اكتمل إنشاء الفيديو لكن تعذر تنزيله: ' + (err && err.message || err));
    }
  }

  window.labelScenes = labelScenes;
  window.plan = plan;
  window.saveOut = saveOut;
})();
