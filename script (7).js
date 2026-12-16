'use strict';
/* ============================================================
   ОБЩИЕ УТИЛИТЫ
============================================================ */
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const TAU = Math.PI * 2, PI = Math.PI;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const ease = t => t * t * (3 - 2 * t);
const rad = d => d * PI / 180;
const COL = {
  rbc: '#ef4444', rbcL: '#fca5a5', alb: '#a78bfa', water: '#38bdf8', salt: '#f59e0b', glu: '#10b981',
  k: '#c084fc', urea: '#f472b6', acid: '#2dd4bf', art: '#ef4444', vein: '#3b82f6', veinD: '#1d4ed8',
  lymph: '#6ee7b7', nerve: '#fbbf24', gold: '#f5c04a', pale: '#e2e8f0'
};
function rng(seed) {
  let a = seed % 2147483647; if (a <= 0) a += 2147483646;
  return () => { a = a * 16807 % 2147483647; return (a - 1) / 2147483646; };
}
/* Катмулл–Ром → массив плавных точек */
function crSample(pts, seg = 16, closed = false) {
  const n = pts.length, out = [];
  if (n < 2) return pts.slice();
  const g = i => pts[closed ? ((i % n) + n) % n : clamp(i, 0, n - 1)];
  const spans = closed ? n : n - 1;
  for (let i = 0; i < spans; i++) {
    const p0 = g(i - 1), p1 = g(i), p2 = g(i + 1), p3 = g(i + 2);
    for (let j = 0; j < seg; j++) {
      const t = j / seg, t2 = t * t, t3 = t2 * t;
      out.push([
        0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
        0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3)
      ]);
    }
  }
  if (!closed) out.push(pts[n - 1].slice());
  return out;
}
function tracePath(ctx, pts, closed = false) {
  if (!pts.length) return;
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  if (closed) ctx.closePath();
}
/* Плавный органический контур по опорным точкам */
function smooth(ctx, pts, closed = false, seg = 14) {
  ctx.beginPath(); tracePath(ctx, crSample(pts, seg, closed), closed);
}
/* Кривая с измерением длины — для частиц */
function makeCurve(pts, closed = false, seg = 20) {
  const s = crSample(pts, seg, closed);
  const cum = [0]; let len = 0;
  for (let i = 1; i < s.length; i++) { len += Math.hypot(s[i][0] - s[i - 1][0], s[i][1] - s[i - 1][1]); cum.push(len); }
  return {
    pts: s, cum, len, closed,
    at(u) {
      if (this.closed) u = ((u % 1) + 1) % 1; else u = clamp(u, 0, 1);
      const d = u * this.len; let lo = 0, hi = this.cum.length - 1;
      while (hi - lo > 1) { const m = (lo + hi) >> 1; if (this.cum[m] <= d) lo = m; else hi = m; }
      const t = (d - this.cum[lo]) / Math.max(1e-6, this.cum[hi] - this.cum[lo]);
      const a = this.pts[lo], b = this.pts[hi];
      return [lerp(a[0], b[0], t), lerp(a[1], b[1], t)];
    },
    stroke(ctx, w, color, alpha = 1) {
      ctx.save(); ctx.globalAlpha *= alpha; ctx.beginPath(); tracePath(ctx, this.pts); ctx.strokeStyle = color; ctx.lineWidth = w; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.stroke(); ctx.restore();
    }
  };
}
function tube(ctx, curve, w, color, o = {}) {
  ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.beginPath(); tracePath(ctx, curve.pts);
  ctx.strokeStyle = color; ctx.lineWidth = w; ctx.globalAlpha *= (o.alpha ?? 1); ctx.stroke();
  if (o.hi) { // блик по центру сосуда
    ctx.beginPath(); tracePath(ctx, curve.pts); ctx.strokeStyle = o.hi; ctx.lineWidth = Math.max(1, w * 0.28); ctx.globalAlpha *= 0.55; ctx.stroke();
  }
  ctx.restore();
}
function rrect(ctx, x, y, w, h, r) {
  r = Math.min(r, h / 2, w / 2);
  ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}
function txt(ctx, s, x, y, o = {}) {
  ctx.save();
  const size = o.size || 13;
  ctx.font = `${o.w || 600} ${size}px system-ui,'Segoe UI',sans-serif`;
  ctx.fillStyle = o.color || '#e2e8f0'; ctx.textAlign = o.align || 'left'; ctx.textBaseline = o.base || 'middle';
  ctx.globalAlpha *= (o.alpha ?? 1);
  if (o.shadow === true) { ctx.shadowColor = 'rgba(2,6,23,.9)'; ctx.shadowBlur = 6; ctx.fillText(s, x, y); }
  else {
    /* без shadowBlur: дешёвая тёмная обводка вместо тени */
    ctx.lineJoin = 'round'; ctx.lineWidth = Math.max(2.2, size * .24); ctx.strokeStyle = 'rgba(3,8,18,.62)';
    ctx.strokeText(s, x, y); ctx.fillText(s, x, y);
  }
  ctx.restore();
}
function pill(ctx, s, x, y, o = {}) {
  ctx.save();
  const size = o.size || 12.5;
  ctx.font = `${o.w || 650} ${size}px system-ui,'Segoe UI',sans-serif`;
  const w = ctx.measureText(s).width + 16, h = size + 11;
  let rx = x; if (o.align === 'center') rx = x - w / 2; else if (o.align === 'right') rx = x - w;
  ctx.fillStyle = o.bg || 'rgba(8,13,26,.80)'; ctx.strokeStyle = o.bd || 'rgba(148,163,184,.32)'; ctx.lineWidth = 1;
  rrect(ctx, rx, y - h / 2, w, h, h / 2); ctx.fill(); ctx.stroke();
  ctx.fillStyle = o.color || '#e2e8f0'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.fillText(s, rx + 8, y + 0.5); ctx.restore();
  return { x: rx, y: y - h / 2, w, h };
}
function leader(ctx, x1, y1, x2, y2, color = 'rgba(203,213,225,.55)') {
  ctx.save(); ctx.strokeStyle = color; ctx.lineWidth = 1.1; ctx.setLineDash([3, 3]);
  ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke(); ctx.setLineDash([]);
  ctx.beginPath(); ctx.arc(x1, y1, 2.6, 0, TAU); ctx.fillStyle = color; ctx.fill(); ctx.restore();
}
function glow(ctx, x, y, r, color, blur = 8, alpha = 1) {
  /* без shadowBlur: двойной полупрозрачный круг (дешёвое свечение для частиц) */
  ctx.save();
  const a = ctx.globalAlpha * alpha; ctx.fillStyle = color;
  ctx.globalAlpha = a * .26; ctx.beginPath(); ctx.arc(x, y, r * 2.15, 0, TAU); ctx.fill();
  ctx.globalAlpha = a; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
  ctx.restore();
}
function ellipsePath(ctx, x, y, rx, ry, rot = 0) { ctx.beginPath(); ctx.ellipse(x, y, Math.max(0.1, rx), Math.max(0.1, ry), rot, 0, TAU); }
/* Проверка попадания точки в полигон */
function inPoly(x, y, pts) {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const xi = pts[i][0], yi = pts[i][1], xj = pts[j][0], yj = pts[j][1];
    if (((yi > y) !== (yj > y)) && (x < (xj - xi) * (y - yi) / (yj - yi) + xi)) inside = !inside;
  }
  return inside;
}
function distToCurve(x, y, curve) {
  let best = 1e9;
  for (let i = 0; i < curve.pts.length; i += 2) { const p = curve.pts[i], d = Math.hypot(p[0] - x, p[1] - y); if (d < best) best = d; }
  return best;
}
/* Динамическая частица на кривой */
function particle(curve, u) { return curve.at(u); }

/* ============================================================
   МЕНЕДЖЕР СЦЕН
============================================================ */
const scenes = [];
function fitView(sc) {
  const c = sc.canvas, ctx = sc.ctx;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const cw = Math.max(10, c.clientWidth), ch = Math.max(10, c.clientHeight);
  const w = Math.round(cw * dpr), h = Math.round(ch * dpr);
  if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, cw, ch);
  const s = Math.min(cw / sc.W, ch / sc.H);
  return { s, ox: (cw - sc.W * s) / 2, oy: (ch - sc.H * s) / 2, cw, ch };
}
function addScene(sc) {
  sc.canvas = document.getElementById(sc.id);
  sc.ctx = sc.canvas.getContext('2d');
  sc.zoom = 1; sc.px = 0; sc.py = 0;
  sc.v = { s: 1, ox: 0, oy: 0 };
  sc.vis = true;
  /* рисуем только canvas в видимой области (IntersectionObserver) */
  if ('IntersectionObserver' in window) {
    sc._io = new IntersectionObserver(es => { for (const e of es) sc.vis = e.isIntersecting; }, { rootMargin: '60px' });
    sc._io.observe(sc.canvas);
  }
  sc.invalidate = function () { sc._bgKey = null; };
  sc.render = function (t, dt) {
    const v = fitView(sc);
    sc.v = v;
    const ctx = sc.ctx;
    ctx.save();
    ctx.translate(v.ox, v.oy); ctx.scale(v.s, v.s);
    /* статичная графика — один раз в offscreen-кэш; в цикле только drawImage + анимация */
    if (sc.paint) {
      const key = sc.cacheKey ? String(sc.cacheKey()) : '';
      if (!sc._bg || sc._bgKey !== key) {
        const K = sc.cacheScale || 1.5;
        if (!sc._bg) sc._bg = document.createElement('canvas');
        const cw = Math.round(sc.W * K), ch = Math.round(sc.H * K);
        if (sc._bg.width !== cw || sc._bg.height !== ch) { sc._bg.width = cw; sc._bg.height = ch; }
        const bc = sc._bg.getContext('2d');
        bc.setTransform(1, 0, 0, 1, 0, 0); bc.clearRect(0, 0, cw, ch);
        bc.setTransform(K, 0, 0, K, 0, 0);
        try { sc.paint(bc); } catch (e) { console.error('Кэш сцены ' + sc.id + ':', e); }
        sc._bgKey = key;
      }
      ctx.drawImage(sc._bg, 0, 0, sc.W, sc.H);
    }
    if (sc.draw) sc.draw(ctx, t, dt, v);
    ctx.restore();
  };
  sc.toVirtual = function (e) {
    const r = sc.canvas.getBoundingClientRect(), v = sc.v;
    return [(e.clientX - r.left - v.ox) / v.s, (e.clientY - r.top - v.oy) / v.s];
  };
  scenes.push(sc);
  if (sc.init) sc.init();
  return sc;
}
let _last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - _last) / 1000); _last = now;
  const t = now / 1000;
  for (const sc of scenes) {
    if (sc.vis === false) continue;
    if (sc.canvas.offsetParent === null || sc.canvas.clientWidth === 0) continue;
    if (sc.isModal && !document.getElementById('modal').classList.contains('open')) continue;
    try { sc.render(t, dt); }
    catch (err) { if (!sc._err) { sc._err = true; console.error('Сцена ' + sc.id + ':', err); } }
  }
  requestAnimationFrame(frame);
}

/* Подсказка */
const tipEl = $('#tip');
function showTip(title, text, cx, cy) {
  tipEl.innerHTML = `<b>${title}</b><span>${text}</span>`;
  tipEl.classList.add('show');
  const r = tipEl.getBoundingClientRect();
  let x = cx + 16, y = cy + 16;
  if (x + r.width > innerWidth - 10) x = cx - r.width - 14;
  if (y + r.height > innerHeight - 10) y = cy - r.height - 14;
  tipEl.style.left = Math.max(8, x) + 'px'; tipEl.style.top = Math.max(8, y) + 'px';
}
function hideTip() { tipEl.classList.remove('show'); }
/* Привязка hover-зон к сцене: zones = [{name, desc, test(x,y)->bool}] */
function bindHover(sc, getZones) {
  const cv = sc.canvas;
  cv.addEventListener('pointermove', e => {
    if (sc.drag) return;
    const [x, y] = sc.toVirtual(e);
    const z = getZones().find(z => z.test(x, y));
    if (z) { showTip(z.name, z.desc, e.clientX, e.clientY); cv.style.cursor = z.click ? 'pointer' : 'default'; if (sc.onHover) sc.onHover(z); }
    else { hideTip(); cv.style.cursor = sc.pannable ? 'grab' : 'default'; }
  });
  cv.addEventListener('pointerleave', () => { hideTip(); if (sc.onHover) sc.onHover(null); });
}

/* ============================================================
   ВКЛАДКИ
============================================================ */
$$('#tabs .tabbtn').forEach(b => b.addEventListener('click', () => {
  $$('#tabs .tabbtn').forEach(x => x.classList.toggle('on', x === b));
  $$('.tab-panel').forEach(p => p.classList.toggle('on', p.id === 'tab-' + b.dataset.tab));
  const hs = $('#hdrStatus');
  if (hs) hs.innerHTML = `<span class="dot"></span> Canvas 2D · 60 fps · Шаг ${b.dataset.tab} из 5`;
  hideTip();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}));

/* ============================================================
   СЦЕНА 1. АНАТОМИЯ ПОЧКИ (главная модель)
============================================================ */
const ANAT = (() => {
  const W = 1200, H = 720, KC = [622, 382], HC = [585, 388];
  const KID = [[612,156],[678,174],[724,226],[746,300],[748,378],[736,454],[704,522],[658,574],[604,600],[552,586],[524,552],[506,522],[498,502],[526,482],[542,448],[544,408],[540,368],[528,332],[508,314],[497,296],[496,252],[510,206],[552,168]];
  const ADR = [[516,172],[532,128],[560,98],[600,82],[644,88],[678,110],[694,140],[690,156],[668,160],[644,152],[614,158],[584,162],[552,164],[528,176]];
  const ANG = [-145,-118,-90,-62,-34,-6,22,50,78,106,134];
  const HB = [94,188], HA = [46,92];
  const SEG = [
    { n: 'Верхний сегмент', c: '#f472b6', a: [0,1,2] },
    { n: 'Верхний передний', c: '#38bdf8', a: [3,4,5] },
    { n: 'Нижний передний', c: '#fbbf24', a: [6,7] },
    { n: 'Нижний сегмент', c: '#34d399', a: [8,9,10] }
  ];
  const layers = { capsule:true, adrenal:true, parenchyma:true, arteries:true, veins:true, lymph:true, nerves:true, collect:true, flow:true, segments:false, accessory:false, brodel:false };
  const polar = (a, k) => [KC[0] + Math.cos(rad(a)) * HB[0] * k, KC[1] + Math.sin(rad(a)) * HB[1] * k];

  const sc = addScene({
    id: 'cAnatomy', W, H, pannable: true,
    init() { this.build(); },
    build() {
      const rnd = rng(20261215);
      this.kidC = makeCurve(KID, true, 14);
      this.adrC = makeCurve(ADR, true, 14);
      /* --- пирамиды --- */
      this.pys = ANG.map((a, i) => {
        const d = 13.2;
        const apex = [KC[0] + Math.cos(rad(a)) * HA[0], KC[1] + Math.sin(rad(a)) * HA[1] + 4];
        const pts = [apex, polar(a - d * .45, .80), polar(a - d, 1), polar(a - d * .5, 1.065), polar(a, 1.075), polar(a + d * .5, 1.065), polar(a + d, 1), polar(a + d * .45, .80)];
        const curve = makeCurve(pts, true, 10);
        const stri = [];
        for (let s = -4; s <= 4; s++) {
          const aa = a + s * d * .2;
          const base = polar(aa, 1.04);
          const near = [lerp(apex[0], base[0], .16), lerp(apex[1], base[1], .16)];
          stri.push(makeCurve([near, polar(aa, .68), base], false, 6));
        }
        const innerArc = [];
        for (let s = -1; s <= 1.001; s += .25) {
          const b = polar(a + s * d, 1.06);
          const k = .37 + .05 * (1 - s * s);
          innerArc.push([lerp(apex[0], b[0], k), lerp(apex[1], b[1], k)]);
        }
        const seg = i <= 2 ? 0 : i <= 5 ? 1 : i <= 7 ? 2 : 3;
        return { a, i, apex, pts, curve, stri, innerArc: makeCurve(innerArc, false, 8), seg };
      });
      /* --- почечные тельца в коре --- */
      this.corp = [];
      for (let i = 0; i < 9000 && this.corp.length < 330; i++) {
        const x = 478 + rnd() * 286, y = 140 + rnd() * 480;
        if (!inPoly(x, y, this.kidC.pts)) continue;
        if (distToCurve(x, y, this.kidC) < 11) continue;
        let bad = false;
        for (const p of this.pys) if (inPoly(x, y, p.curve.pts)) { bad = true; break; }
        if (bad) continue;
        if (((x - HC[0]) / 76) ** 2 + ((y - HC[1]) / 102) ** 2 < 1) continue;
        if (x < 548 && y > 318 && y < 492) continue;
        this.corp.push([x, y, 1.0 + rnd() * 1.1, rnd()]);
      }
      /* --- мозговые лучи Ферейна --- */
      this.rays = [];
      for (const p of this.pys) {
        for (let j = -4; j <= 4; j++) {
          const aa = p.a + j * 3.2;
          let outer = polar(aa, 1.20);
          if (!inPoly(outer[0], outer[1], this.kidC.pts)) outer = polar(aa, 1.135);
          if (!inPoly(outer[0], outer[1], this.kidC.pts)) continue;
          this.rays.push(makeCurve([polar(aa, 1.10), polar(aa, 1.155), outer], false, 6));
        }
      }
      /* --- сосуды --- */
      this.artMain = makeCurve([[64,304],[150,304],[250,320],[350,348],[440,376],[500,390]], false, 14);
      this.veinMain = makeCurve([[58,340],[150,344],[262,354],[362,370],[446,380],[506,386]], false, 14);
      this.gaps = ANG.slice(0, -1).map((a, i) => (a + ANG[i + 1]) / 2);
      this.interlobar = this.gaps.map(g => makeCurve([polar(g, .56), polar(g, .80), polar(g, 1.02)], false, 10));
      this.arcs = ANG.map(a => makeCurve([polar(a - 13, 1.03), polar(a, 1.04), polar(a + 13, 1.03)], false, 8));
      this.cortArt = [];
      for (const g of this.gaps) for (const s of [-4, 0, 4]) {
        const aa = g + s * 2.6;
        const p1 = polar(aa, 1.045), p2 = polar(aa + s * .35, 1.10), p3 = polar(aa + s * .6, 1.15);
        if (inPoly(p3[0], p3[1], this.kidC.pts)) this.cortArt.push(makeCurve([p1, p2, p3], false, 5));
      }
      this.veinArcs = ANG.map(a => makeCurve([polar(a - 12, 1.0), polar(a, 1.012), polar(a + 12, 1.0)], false, 8));
      this.veinInter = this.gaps.map(g => makeCurve([polar(g + 1.6, .58), polar(g + 1.6, .80), polar(g + 1.6, 1.0)], false, 10));
      this.veinHil = [
        makeCurve([[506,386],[468,362],[430,338],[392,322]], false, 10),
        makeCurve([[508,388],[470,404],[430,420],[388,432]], false, 10)
      ];
      this.artExtra = [
        makeCurve([[64,252],[160,240],[280,224],[400,214],[492,204],[546,196]], false, 12),
        makeCurve([[64,566],[180,566],[300,562],[420,556],[470,548],[486,520]], false, 12)
      ];
      /* --- лимфатика --- */
      this.lymph = [
        makeCurve([[502,392],[420,352],[330,300],[240,250],[160,214]], false, 12),
        makeCurve([[500,394],[410,372],[300,346],[200,318],[112,296]], false, 12),
        makeCurve([[502,398],[420,404],[320,416],[220,430],[118,446]], false, 12),
        makeCurve([[504,402],[430,436],[350,470],[262,500],[176,524]], false, 12),
        makeCurve([[506,396],[482,454],[444,512],[398,556],[352,588]], false, 12),
        makeCurve([[736,268],[690,306],[640,338],[586,364],[520,386]], false, 12),
        makeCurve([[742,420],[700,404],[654,398],[606,392],[524,390]], false, 12),
        makeCurve([polar(-70, 1.155), polar(-25, 1.185), polar(25, 1.165), polar(70, 1.14)], false, 8)
      ];
      /* --- нервы --- */
      const wiggle = (base, amp, freq, phase, steps = 26) => {
        const pts = [];
        for (let i = 0; i <= steps; i++) {
          const u = i / steps, p = base.at(u), q = base.at(Math.min(1, u + .02));
          const dx = q[0] - p[0], dy = q[1] - p[1], l = Math.hypot(dx, dy) || 1;
          const s = Math.sin(u * freq + phase) * amp * Math.sin(u * PI) ** .4;
          pts.push([p[0] - dy / l * s, p[1] + dx / l * s]);
        }
        return makeCurve(pts, false, 6);
      };
      this.nerves = [
        makeCurve([[66,436],[160,428],[262,412],[356,400],[440,394],[498,392]], false, 12),
        makeCurve([[66,470],[170,452],[280,430],[380,404],[462,392],[504,390]], false, 12),
        wiggle(this.artMain, 7, 20, .4), wiggle(this.artMain, 6, 17, 2.4), wiggle(this.artMain, 6, 23, 4.2),
        wiggle(this.veinMain, 6, 19, 1.2),
        wiggle(makeCurve([[506,388],[548,430],[596,470],[648,486]], false, 10), 8, 13, .6),
        wiggle(makeCurve([[506,386],[540,330],[580,284],[622,246]], false, 10), 8, 13, 2.2),
        wiggle(makeCurve([[480,560],[492,610],[512,660],[536,700]], false, 10), 5, 16, 1.0)
      ];
      /* --- чашечки, лоханка, мочеточник --- */
      this.calices = this.pys.map(p => {
        const hub = [lerp(584, p.apex[0], .22), lerp(392, p.apex[1], .22)];
        const mid = [lerp(hub[0], p.apex[0], .58) + (p.apex[0] - 622) * .08, lerp(hub[1], p.apex[1], .58) + (p.apex[1] - 382) * .07];
        return { p, hub, curve: makeCurve([hub, mid, p.apex], false, 10) };
      });
      this.pelvis = [[600,340],[618,362],[620,398],[604,430],[580,438],[552,424],[540,398],[550,368],[572,346]];
      this.ureter = makeCurve([[540,398],[508,406],[484,452],[474,540],[486,612],[512,672],[534,712]], false, 16);
      this.pelvisPts = crSample(this.pelvis, 10, true);
      /* --- статика для кэша: строма, поры, бифуркация, складки, линия Брёделя --- */
      { const rS = rng(7); this.stroma = [];
        for (let i = 0; i < 160; i++) {
          const x = 490 + rS() * 260, y = 160 + rS() * 440, rr2 = 1 + rS() * 3.4, light = rS() > .5, al = rS();
          if (!inPoly(x, y, this.kidC.pts)) continue;
          this.stroma.push([x, y, rr2, light, al]);
        } }
      for (const p of this.pys) {
        const rp = rng(p.i * 31 + 5); p.cribr = [];
        for (let j = 0; j < 9; j++) p.cribr.push([(rp() - .5) * 13, (rp() - .5) * 13]);
      }
      this.artBif = [makeCurve([[494,389],[520,372],[545,350],[556,330]], false, 8), makeCurve([[496,391],[524,404],[552,420],[566,436]], false, 8)];
      this.adrFolds = [
        [[530,160],[552,126],[592,100],[634,96]], [[560,160],[584,130],[620,112],[660,112]],
        [[596,158],[622,132],[658,122],[684,134]], [[524,150],[546,144],[570,148]], [[664,98],[682,118],[688,142]]
      ].map(f => makeCurve(f, false, 12));
      this.brodelC = makeCurve(Array.from({ length: 14 }, (_, i) => { const a = -82 + i * 12; return [KC[0] + Math.cos(rad(a)) * 128 * .74 + 22, KC[1] + Math.sin(rad(a)) * 204]; }), false, 10);
      /* --- потоки частиц --- */
      this.flows = [];
      const addF = (curve, color, o = {}) => this.flows.push({ curve, color, n: o.n || 5, speed: o.speed || .07, r: o.r || 3.2, off: rnd(), layer: o.layer || 'arteries' });
      addF(this.artMain, COL.rbc, { n: 7, speed: .10 });
      for (const c of this.interlobar) addF(c, COL.rbc, { n: 3, speed: .11 });
      for (const c of this.arcs) addF(c, COL.rbc, { n: 2, speed: .10 });
      addF(this.veinMain, '#60a5fa', { n: 6, speed: .08, layer: 'veins', r: 2.8 });
      for (const c of this.veinArcs) addF(c, '#60a5fa', { n: 1, speed: .07, layer: 'veins', r: 2.4 });
      this.flows.push({ curve: this.lymph[0], color: COL.lymph, n: 3, speed: .05, r: 2.4, off: rnd(), layer: 'lymph' });
      this.flows.push({ curve: this.lymph[2], color: COL.lymph, n: 3, speed: .05, r: 2.4, off: rnd(), layer: 'lymph' });
      this.flows.push({ curve: this.lymph[3], color: COL.lymph, n: 3, speed: .05, r: 2.4, off: rnd(), layer: 'lymph' });
      this.flows.push({ curve: this.ureter, color: '#fde68a', n: 6, speed: .055, r: 3.4, off: rnd(), layer: 'collect' });
      /* --- метки врезок --- */
      this.hotA = [polar(-42, 1.14)[0], polar(-42, 1.14)[1]];
      this.hotB = [polar(50, .86)[0], polar(50, .86)[1]];
      this.adrCut = [[616,84],[642,82],[672,99],[695,123],[701,150],[688,160],[656,150],[620,157]];
      this.adrCutC = makeCurve(this.adrCut, true, 8);
      /* --- подписи --- */
      this.labels = [
        { t: 'Надпочечник', px: 240, py: 86, tx: 552, ty: 116, layer: 'adrenal', col: '#fde68a' },
        { t: 'Фиброзная капсула (отслоена)', px: 862, py: 118, tx: 744, ty: 146, layer: 'capsule' },
        { t: 'Субкапсулярные капилляры', px: 862, py: 154, tx: 760, ty: 178, layer: 'capsule' },
        { t: 'Корковое вещество (pars convoluta)', px: 862, py: 222, tx: 737, ty: 258, layer: 'parenchyma' },
        { t: 'Мозговые лучи Ферейна', px: 862, py: 260, tx: 716, ty: 292, layer: 'parenchyma' },
        { t: 'Пирамида: наружная зона', px: 862, py: 430, tx: 716, ty: 452, layer: 'parenchyma' },
        { t: 'Сосочек → малая чашечка', px: 862, py: 586, tx: 662, ty: 478, layer: 'collect' },
        { t: 'Столб Бертена', px: 862, py: 636, tx: 582, ty: 540, layer: 'parenchyma' },
        { t: 'Почечная артерия', px: 56, py: 262, tx: 300, ty: 330, layer: 'arteries', col: '#fca5a5' },
        { t: 'Почечная вена', px: 56, py: 408, tx: 356, ty: 370, layer: 'veins', col: '#93c5fd' },
        { t: 'Лимфатические коллекторы', px: 56, py: 472, tx: 220, ty: 432, layer: 'lymph', col: '#6ee7b7' },
        { t: 'Почечное сплетение', px: 56, py: 530, tx: 340, ty: 402, layer: 'nerves', col: '#fde68a' },
        { t: 'Лоханка (pelvis renalis)', px: 300, py: 496, tx: 560, ty: 424, layer: 'collect' },
        { t: 'Мочеточник (ureter)', px: 330, py: 602, tx: 488, ty: 606, layer: 'collect' }
      ];
      /* --- зоны для курсора --- */
      const pyZones = this.pys.map(p => ({
        name: 'Почечная пирамида (medulla renis)',
        desc: p.seg === 3 ? 'Пирамида нижнего сегмента. Наружная зона: наружная полоска — прямые сегменты проксимальных и дистальных канальцев; внутренняя полоска — тонкие нисходящие и толстые восходящие колена. Внутренняя зона светлее и заканчивается сосочком.'
          : 'Пирамида мозгового вещества: полоски чередуют прямые канальцы, тонкие колена петли Генле и пучки vasa recta. Основание обращено к коре, верхушка — сосочек — в малую чашечку.',
        test: (x, y) => inPoly(x, y, p.curve.pts)
      }));
      this.zones = [
        { name: 'Врезка A · Почечное тельце', desc: 'Кликните, чтобы открыть ультраструктуру клубочка: подоциты, ГБМ, мезангий, полюсы.', test: (x, y) => Math.hypot(x - this.hotA[0], y - this.hotA[1]) < 20, click: () => openInset(1) },
        { name: 'Врезка B · Сегменты канальца', desc: 'Кликните, чтобы открыть цитофизиологию канальца: S1–S3, петля Генле, дистальный каналец, собирательная трубка.', test: (x, y) => Math.hypot(x - this.hotB[0], y - this.hotB[1]) < 20, click: () => openInset(2) },
        { name: 'Надпочечник (glandula suprarenalis)', desc: 'Лежит на верхнем полюсе. Срез: фиброзная капсула, золотистая кора (glomerulosa, fasciculata, reticularis), тёмное мозговое вещество, центральная вена.', test: (x, y) => layers.adrenal && inPoly(x, y, this.adrC.pts) },
        { name: 'Почечная артерия (a. renalis)', desc: 'Отходит от аорты на уровне L1–L2. У ворот делится на переднюю и заднюю ветви; кровь несёт эритроциты (алый) и белки (фиолетовый).', test: (x, y) => layers.arteries && distToCurve(x, y, this.artMain) < 12 },
        { name: 'Междолевая артерия', desc: 'Идёт в почечном столбе Бертена между пирамидами к мозговому веществу, затем переходит в дуговую артерию.', test: (x, y) => layers.arteries && this.interlobar.some(c => distToCurve(x, y, c) < 9) },
        { name: 'Дуговая артерия', desc: 'Арка на границе коры и мозгового вещества. От неё отходят междольковые артерии в кору.', test: (x, y) => layers.arteries && this.arcs.some(c => distToCurve(x, y, c) < 8) },
        { name: 'Добавочная почечная артерия', desc: 'Встречается у 25–30 % людей. Нижнеполюсная артерия может сдавливать мочеточник и вызывать гидронефроз.', test: (x, y) => layers.accessory && this.artExtra.some(c => distToCurve(x, y, c) < 10) },
        { name: 'Почечная вена (v. renalis)', desc: 'Лоханка лежит сзади, вена — впереди (порядок спереди назад: В-А-М). Справа вена короткая (2–3 см), слева длинная (7–8 см).', test: (x, y) => layers.veins && distToCurve(x, y, this.veinMain) < 11 },
        { name: 'Дуговые вены', desc: 'Повторяют ход дуговых артерий на границе коры и мозга, собирают кровь из корковых капилляров в междолевые вены.', test: (x, y) => layers.veins && this.veinArcs.some(c => distToCurve(x, y, c) < 7) },
        { name: 'Лимфатический коллектор', desc: 'Идёт параллельно артериям к воротам. У ворот 4–6 коллекторов несут лимфу в латерокавальные, прекавальные, ретрокавальные (справа) или парааортальные (слева) узлы.', test: (x, y) => layers.lymph && this.lymph.some(c => distToCurve(x, y, c) < 8) },
        { name: 'Волокна почечного сплетения', desc: 'Симпатические эфференты (Th10–L1) и афференты лоханки и капсулы. Вокруг капсулы и лоханки формируют чувствительное сплетение.', test: (x, y) => layers.nerves && this.nerves.some(c => distToCurve(x, y, c) < 8) },
        { name: 'Почечная лоханка (pelvis renalis)', desc: 'Фуникулярная полость: 2–3 большие чашечки сливаются в лоханку, которая у ворот переходит в мочеточник.', test: (x, y) => layers.collect && inPoly(x, y, this.pelvisPts) },
        { name: 'Малая чашечка и свод (fornix)', desc: 'Охватывает сосочек. В своде — m. levator fornicis (расширяет в диастолу) и m. sphincter fornicis (предотвращает пиелоренальный рефлюкс в систолу); клетки-пейсмекеры дают 2–6 импульсов в минуту.', test: (x, y) => layers.collect && this.calices.some(c => Math.hypot(x - c.p.apex[0], y - c.p.apex[1]) < 16) },
        { name: 'Мочеточник (ureter)', desc: 'Перистальтика 2–3 см/с. Три физиологических сужения: лоханочно-мочеточниковый сегмент, перекрёст с подвздошными сосудами, косое интрамуральное впадение в пузырь (антирефлюксный клапан).', test: (x, y) => layers.collect && distToCurve(x, y, this.ureter) < 16 },
        { name: 'Фиброзная капсула (capsula fibrosa)', desc: 'Коллаген I и III типов, эластические волокна, немного гладких миоцитов. Легко снимается со здоровой паренхимы, но связана с субкапсулярным капиллярным сплетением.', test: (x, y) => layers.capsule && distToCurve(x, y, this.kidC) < 9 },
        { name: 'Корковое вещество (cortex renis)', desc: '4–7 мм. Pars convoluta — почечные тельца и извитые канальцы; pars radiata — мозговые лучи Ферейна. Гранулярный вид создают почечные тельца.', test: (x, y) => layers.parenchyma && inPoly(x, y, this.kidC.pts) },
        ...pyZones
      ];
      /* --- события --- */
      const cv = this.canvas;
      cv.addEventListener('wheel', e => {
        if (cv.offsetParent === null) return;
        e.preventDefault();
        const r = cv.getBoundingClientRect(), v = this.v;
        const cx = (e.clientX - r.left - v.ox) / v.s, cy = (e.clientY - r.top - v.oy) / v.s;
        const x = (cx - W / 2 - this.px) / this.zoom + W / 2;
        const y = (cy - H / 2 - this.py) / this.zoom + H / 2;
        const nz = clamp(this.zoom * (e.deltaY < 0 ? 1.14 : 1 / 1.14), 1, 4.5);
        this.px = cx - W / 2 - (x - W / 2) * nz;
        this.py = cy - H / 2 - (y - H / 2) * nz;
        this.zoom = nz;
        this.clampPan();
      }, { passive: false });
      let start = null;
      cv.addEventListener('pointerdown', e => {
        cv.setPointerCapture(e.pointerId);
        start = { x: e.clientX, y: e.clientY, px: this.px, py: this.py, moved: false };
        this.drag = true; cv.style.cursor = 'grabbing';
      });
      cv.addEventListener('pointermove', e => {
        if (!start) return;
        const dx = (e.clientX - start.x) / this.v.s, dy = (e.clientY - start.y) / this.v.s;
        if (Math.hypot(e.clientX - start.x, e.clientY - start.y) > 4) start.moved = true;
        if (this.zoom > 1) { this.px = start.px + dx; this.py = start.py + dy; this.clampPan(); }
      });
      const endDrag = e => {
        if (!start) return;
        if (!start.moved) {
          const [x, y] = this.toVirtual(e);
          const z = this.zones.find(z => z.test(x, y));
          if (z && z.click) z.click();
        }
        start = null; this.drag = false; cv.style.cursor = 'grab';
      };
      cv.addEventListener('pointerup', endDrag);
      cv.addEventListener('pointercancel', () => { start = null; this.drag = false; });
      /* --- панель управления слоями --- */
      $$('#anatChips .chip').forEach(b => b.addEventListener('click', () => {
        const k = b.dataset.l; layers[k] = !layers[k]; b.classList.toggle('on', layers[k]);
      }));
      const rst = $('#btnAnatReset');
      if (rst) rst.addEventListener('click', () => { this.zoom = 1; this.px = 0; this.py = 0; });
      const bi1 = $('#btnInset1'), bi2 = $('#btnInset2');
      if (bi1) bi1.addEventListener('click', () => openInset(1));
      if (bi2) bi2.addEventListener('click', () => openInset(2));
      bindHover(this, () => this.zones);
      this.onHover = z => {
        const T = $('#infoTitle'), D = $('#infoDesc');
        if (z) { T.textContent = z.name; D.textContent = z.desc; }
      };
    },
    clampPan() {
      const mx = (this.zoom - 1) * W / 2, my = (this.zoom - 1) * H / 2;
      this.px = clamp(this.px || 0, -mx, mx); this.py = clamp(this.py || 0, -my, my);
    },
    toCanvas(vx, vy) {
      return [(vx - W / 2) * this.zoom + W / 2 + this.px, (vy - H / 2) * this.zoom + H / 2 + this.py];
    },
    toVirtual(e) {
      const r = this.canvas.getBoundingClientRect(), v = this.v;
      const cx = (e.clientX - r.left - v.ox) / v.s, cy = (e.clientY - r.top - v.oy) / v.s;
      return [(cx - W / 2 - this.px) / this.zoom + W / 2, (cy - H / 2 - this.py) / this.zoom + H / 2];
    },
    draw(ctx, t, dt, v) {
      if (this.zoom <= 1.001) { this.zoom = 1; this.px = 0; this.py = 0; }
      this.clampPan();
      /* статика — в offscreen-кэш; перерисовка только при смене слоёв */
      const key = [layers.parenchyma, layers.capsule, layers.collect, layers.veins, layers.arteries, layers.segments, layers.lymph, layers.nerves, layers.adrenal, layers.accessory, layers.brodel].map(x => x ? 1 : 0).join('');
      if (!this._cache || this._ck !== key) {
        const K = 2, cv = this._cache || (this._cache = document.createElement('canvas'));
        cv.width = W * K; cv.height = H * K;
        const bc = cv.getContext('2d'); bc.setTransform(K, 0, 0, K, 0, 0);
        try { this.paintStatic(bc, layers); } catch (e) { console.error('Кэш cAnatomy:', e); }
        this._ck = key;
      }
      ctx.save();
      ctx.translate(W / 2 + this.px, H / 2 + this.py); ctx.scale(this.zoom, this.zoom); ctx.translate(-W / 2, -H / 2);
      ctx.drawImage(this._cache, 0, 0, W, H);
      /* ===== ЧАСТИЦЫ ПОТОКА (анимация) ===== */
      if (layers.flow) {
        for (const f of this.flows) {
          if (!layers[f.layer]) continue;
          ctx.save(); ctx.globalCompositeOperation = 'lighter';
          for (let i = 0; i < f.n; i++) {
            const u = (t * f.speed + f.off + i / f.n) % 1;
            const p = f.curve.at(u);
            if (f.layer === 'arteries' || f.layer === 'veins') glow(ctx, p[0], p[1], f.r, f.color, 9, .95);
            else { ctx.beginPath(); ctx.arc(p[0], p[1], f.r, 0, TAU); ctx.fillStyle = f.color; ctx.globalAlpha = .9; ctx.fill(); ctx.globalAlpha = 1; }
          }
          ctx.restore();
        }
      }
      /* ===== МЕТКИ ВРЕЗОК (пульс, без shadowBlur) ===== */
      const pulse = (Math.sin(t * 3.2) + 1) / 2;
      for (const [pos, lab] of [[this.hotA, 'A'], [this.hotB, 'B']]) {
        ctx.save();
        ctx.beginPath(); ctx.arc(pos[0], pos[1], 15 + pulse * 8, 0, TAU); ctx.strokeStyle = `rgba(244,114,182,${.75 - pulse * .55})`; ctx.lineWidth = 2; ctx.stroke();
        ctx.beginPath(); ctx.arc(pos[0], pos[1], 22, 0, TAU); ctx.fillStyle = 'rgba(244,114,182,.20)'; ctx.fill();
        ctx.beginPath(); ctx.arc(pos[0], pos[1], 15, 0, TAU); ctx.fillStyle = 'rgba(244,114,182,.92)'; ctx.fill();
        txt(ctx, lab, pos[0], pos[1] + .5, { align: 'center', color: '#1b0a16', size: 14, w: 800, shadow: false });
        ctx.restore();
      }
      ctx.restore();
    },
    paintStatic(ctx, layers) {
      /* фон */
      const bg = ctx.createRadialGradient(640, 330, 40, 640, 360, 560);
      bg.addColorStop(0, 'rgba(56,189,248,.07)'); bg.addColorStop(.6, 'rgba(30,41,59,.10)'); bg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = bg; ctx.fillRect(-200, -200, W + 400, H + 400);
      /* тень */
      ctx.save(); ctx.translate(626, 648); ctx.scale(1, .2);
      const sg = ctx.createRadialGradient(0, 0, 10, 0, 0, 200); sg.addColorStop(0, 'rgba(2,6,23,.65)'); sg.addColorStop(1, 'rgba(2,6,23,0)');
      ctx.fillStyle = sg; ctx.beginPath(); ctx.arc(0, 0, 200, 0, TAU); ctx.fill(); ctx.restore();

      /* ===== ПАРЕНХИМА ===== */
      if (layers.parenchyma) {
        smooth(ctx, KID, true, 14);
        const kg = ctx.createRadialGradient(560, 388, 30, 626, 388, 235);
        kg.addColorStop(0, '#74303b'); kg.addColorStop(.5, '#a04a4c'); kg.addColorStop(.84, '#bd6058'); kg.addColorStop(1, '#6e2832');
        ctx.fillStyle = kg; ctx.fill();
        /* 3D объёмный блик и край */
        ctx.save(); smooth(ctx, KID, true, 14); ctx.clip();
        const rim = ctx.createLinearGradient(500, 160, 748, 590);
        rim.addColorStop(0, 'rgba(255,230,220,.22)'); rim.addColorStop(.35, 'rgba(255,230,220,0)'); rim.addColorStop(1, 'rgba(15,6,12,.38)');
        ctx.fillStyle = rim; ctx.fillRect(460, 130, 320, 500);
        ctx.restore();
        smooth(ctx, KID, true, 14); ctx.strokeStyle = 'rgba(255,214,204,.28)'; ctx.lineWidth = 2; ctx.stroke();
        /* строма-текстура (точки готовы заранее) */
        for (const s of this.stroma) {
          ctx.fillStyle = `rgba(${s[3] ? '255,190,170' : '90,30,40'},${.05 + s[4] * .08})`;
          ctx.beginPath(); ctx.arc(s[0], s[1], s[2], 0, TAU); ctx.fill();
        }
        /* мозговые лучи */
        ctx.save(); ctx.lineCap = 'round';
        for (const r of this.rays) r.stroke(ctx, 2.2, 'rgba(255,208,190,.20)');
        ctx.restore();
        /* почечные тельца */
        for (const c of this.corp) {
          ctx.beginPath(); ctx.arc(c[0], c[1], c[2] + .9, 0, TAU); ctx.fillStyle = 'rgba(255,196,184,.13)'; ctx.fill();
          ctx.beginPath(); ctx.arc(c[0], c[1], c[2], 0, TAU); ctx.fillStyle = 'rgba(255,186,170,.62)'; ctx.fill();
          ctx.beginPath(); ctx.arc(c[0] - c[2] * .25, c[1] - c[2] * .25, c[2] * .42, 0, TAU); ctx.fillStyle = 'rgba(255,232,222,.6)'; ctx.fill();
        }
        /* синус */
        ctx.save(); ellipsePath(ctx, HC[0], HC[1], 60, 86, .06);
        const sg2 = ctx.createRadialGradient(HC[0], HC[1], 8, HC[0], HC[1], 90); sg2.addColorStop(0, '#2a141c'); sg2.addColorStop(1, '#44232a'); ctx.fillStyle = sg2; ctx.fill(); ctx.restore();
        /* пирамиды */
        for (const p of this.pys) {
          const b = polar(p.a, 1.07);
          const g = ctx.createLinearGradient(p.apex[0], p.apex[1], b[0], b[1]);
          g.addColorStop(0, '#f6d6c6'); g.addColorStop(.28, '#efc2b0'); g.addColorStop(.36, '#d38d7e'); g.addColorStop(.7, '#c77c70'); g.addColorStop(1, '#b8645c');
          smooth(ctx, p.pts, true, 10); ctx.fillStyle = g; ctx.fill();
          ctx.save(); smooth(ctx, p.pts, true, 10); ctx.clip();
          for (const s of p.stri) s.stroke(ctx, 1.3, 'rgba(96,32,38,.26)');
          const ig = ctx.createRadialGradient(p.apex[0], p.apex[1], 2, p.apex[0], p.apex[1], 46);
          ig.addColorStop(0, 'rgba(255,226,210,.55)'); ig.addColorStop(1, 'rgba(255,226,210,0)');
          ctx.fillStyle = ig; ctx.beginPath(); ctx.arc(p.apex[0], p.apex[1], 46, 0, TAU); ctx.fill();
          ctx.restore();
          p.innerArc.stroke(ctx, 1.5, 'rgba(255,236,226,.42)');
          /* area cribrosa */
          for (const d of p.cribr) {
            ctx.beginPath(); ctx.arc(p.apex[0] + d[0], p.apex[1] + d[1], 1.1, 0, TAU); ctx.fillStyle = 'rgba(70,24,30,.55)'; ctx.fill();
          }
        }
        /* сегменты */
        if (layers.segments) {
          ctx.save();
          for (const p of this.pys) {
            const s = SEG[p.seg];
            smooth(ctx, p.pts, true, 10); ctx.fillStyle = s.c; ctx.globalAlpha = .30; ctx.fill();
          }
          ctx.globalAlpha = 1;
          smooth(ctx, this.pelvis, true, 12); ctx.fillStyle = 'rgba(167,139,250,.35)'; ctx.fill();
          ctx.restore();
          pill(ctx, 'Задний сегмент (позади лоханки)', 862, 500, { color: '#ddd6fe', size: 11.5 });
        }
      }

      /* ===== КАПСУЛА И ДОЛЬЧАТОСТЬ ===== */
      if (layers.capsule) {
        /* субкапсулярное сплетение */
        ctx.save(); smooth(ctx, KID, true, 14); ctx.clip();
        ctx.lineCap = 'round';
        for (let i = 0; i < 22; i++) {
          const a = -70 + i * 3.3;
          const p0 = [KC[0] + Math.cos(rad(a)) * 122, KC[1] + Math.sin(rad(a)) * 196];
          const p1 = [KC[0] + Math.cos(rad(a + 1.5)) * 112, KC[1] + Math.sin(rad(a + 1.5)) * 186];
          ctx.beginPath(); ctx.moveTo(p0[0], p0[1]); ctx.lineTo(p1[0], p1[1]);
          ctx.strokeStyle = 'rgba(255,120,110,.36)'; ctx.lineWidth = 1.2; ctx.stroke();
        }
        ctx.restore();
        /* оболочка */
        smooth(ctx, KID, true, 14); ctx.strokeStyle = 'rgba(190,225,255,.16)'; ctx.lineWidth = 10; ctx.stroke();
        smooth(ctx, KID, true, 14); ctx.strokeStyle = 'rgba(214,238,255,.62)'; ctx.lineWidth = 2; ctx.stroke();
        smooth(ctx, KID, true, 14); ctx.strokeStyle = 'rgba(255,255,255,.28)'; ctx.lineWidth = .9; ctx.stroke();
        /* дольчатость (бугристость) */
        ctx.save(); ctx.strokeStyle = 'rgba(220,240,255,.30)'; ctx.lineWidth = 1.4;
        for (const [x, y, rx, ry, rot] of [[742, 312, 12, 22, .1], [738, 398, 12, 24, -.05], [716, 482, 13, 22, -.5], [690, 214, 14, 18, -.9]]) {
          ellipsePath(ctx, x, y, rx, ry, rot); ctx.stroke();
        }
        ctx.restore();
        /* отслоённый лоскут у верхнего полюса */
        const flap = [[656, 166], [700, 166], [742, 144], [770, 124], [762, 164], [740, 198], [712, 216], [688, 190], [666, 180]];
        smooth(ctx, flap, true, 12);
        const fg = ctx.createLinearGradient(660, 130, 760, 210);
        fg.addColorStop(0, 'rgba(214,240,255,.34)'); fg.addColorStop(.5, 'rgba(160,210,250,.16)'); fg.addColorStop(1, 'rgba(120,180,240,.26)');
        ctx.fillStyle = fg; ctx.fill();
        ctx.strokeStyle = 'rgba(214,240,255,.75)'; ctx.lineWidth = 1.6; ctx.stroke();
        ctx.beginPath(); ctx.moveTo(668, 168); ctx.bezierCurveTo(706, 160, 734, 140, 752, 132);
        ctx.strokeStyle = 'rgba(255,255,255,.45)'; ctx.lineWidth = 1.2; ctx.stroke();
      }

      /* ===== ЧАШЕЧКИ, ЛОХАНКА, МОЧЕТОЧНИК ===== */
      if (layers.collect) {
        /* мочеточник */
        tube(ctx, this.ureter, 15, 'rgba(60,30,36,.9)');
        tube(ctx, this.ureter, 12, '#e2c3a8', { hi: 'rgba(255,240,225,.5)' });
        /* лоханка */
        smooth(ctx, this.pelvis, true, 12);
        const pg = ctx.createLinearGradient(520, 340, 640, 450); pg.addColorStop(0, '#d8b394'); pg.addColorStop(.5, '#efd4ba'); pg.addColorStop(1, '#c79c80');
        ctx.fillStyle = pg; ctx.fill(); ctx.strokeStyle = 'rgba(70,38,40,.65)'; ctx.lineWidth = 1.6; ctx.stroke();
        /* малые чашечки */
        for (const c of this.calices) {
          tube(ctx, c.curve, 11, 'rgba(40,20,26,.85)');
          tube(ctx, c.curve, 8.5, '#d8bca2', { hi: 'rgba(255,238,222,.45)' });
          const ax = c.p.apex[0], ay = c.p.apex[1];
          ellipsePath(ctx, ax, ay, 10, 11.5); ctx.fillStyle = '#dcc2a8'; ctx.fill(); ctx.strokeStyle = 'rgba(70,38,40,.55)'; ctx.lineWidth = 1.3; ctx.stroke();
          ellipsePath(ctx, ax, ay, 6, 7); ctx.fillStyle = 'rgba(58,24,30,.8)'; ctx.fill();
        }
      }

      /* ===== ВЕНЫ ===== */
      if (layers.veins) {
        for (const c of this.veinInter) tube(ctx, c, 3.6, 'rgba(30,64,175,.85)');
        for (const c of this.veinArcs) { tube(ctx, c, 4.2, 'rgba(30,64,175,.9)'); tube(ctx, c, 1.2, 'rgba(147,197,253,.5)'); }
        for (const c of this.veinHil) tube(ctx, c, 9, 'rgba(30,64,175,.9)');
        tube(ctx, this.veinMain, 17, 'rgba(23,52,150,.95)', { hi: 'rgba(147,197,253,.55)' });
        tube(ctx, this.veinMain, 3.5, 'rgba(191,219,254,.35)');
      }

      /* ===== АРТЕРИИ ===== */
      if (layers.arteries) {
        for (const c of this.cortArt) tube(ctx, c, 2.2, 'rgba(239,68,68,.75)');
        for (const c of this.interlobar) {
          const p = c.pts[Math.floor(c.pts.length * .55)];
          let col = '#dc2626';
          if (layers.segments) {
            const a = Math.atan2((p[1] - KC[1]) / HB[1], (p[0] - KC[0]) / HB[0]) * 180 / PI;
            col = SEG[this.closestSeg(a)].c;
          }
          tube(ctx, c, 5.6, col, { hi: 'rgba(254,202,202,.5)' });
        }
        for (const c of this.arcs) tube(ctx, c, 5, layers.segments ? '#f87171' : '#ef4444', { hi: 'rgba(254,202,202,.55)' });
        tube(ctx, this.artMain, 16, '#dc2626', { hi: 'rgba(254,202,202,.55)' });
        /* бифуркация у ворот */
        tube(ctx, this.artBif[0], 10, '#dc2626');
        tube(ctx, this.artBif[1], 10, '#dc2626');
      }
      /* добавочные артерии */
      if (layers.accessory) {
        for (const c of this.artExtra) {
          tube(ctx, c, 8.5, '#e11d48', { hi: 'rgba(253,164,175,.5)' });
        }
        const p = this.artExtra[1].at(.94);
        ctx.beginPath(); ctx.arc(p[0], p[1], 8, 0, TAU); ctx.strokeStyle = 'rgba(251,113,133,.8)'; ctx.lineWidth = 2; ctx.setLineDash([3, 4]); ctx.stroke(); ctx.setLineDash([]);
        pill(ctx, 'Добавочная нижнеполюсная артерия сдавливает мочеточник', 56, 610, { size: 11.5, color: '#fda4af' });
      }

      /* ===== ЛИМФАТИКА ===== */
      if (layers.lymph) {
        ctx.save(); ctx.lineCap = 'round';
        for (const c of this.lymph) {
          c.stroke(ctx, 2.6, 'rgba(110,231,183,.22)');
          c.stroke(ctx, 1.5, 'rgba(167,243,208,.88)');
          for (let i = 0; i < 6; i++) {
            const p = c.at((i + .5) / 6);
            ctx.beginPath(); ctx.arc(p[0], p[1], 2.1, 0, TAU); ctx.fillStyle = 'rgba(167,243,208,.75)'; ctx.fill();
          }
        }
        for (let i = 0; i < 5; i++) {
          const p = this.lymph[5].at((i + .5) / 5);
          ctx.beginPath(); ctx.arc(p[0], p[1], 1.8, 0, TAU); ctx.fillStyle = 'rgba(167,243,208,.6)'; ctx.fill();
        }
        ctx.restore();
      }

      /* ===== НЕРВЫ ===== */
      if (layers.nerves) {
        ctx.save(); ctx.lineCap = 'round';
        for (const c of this.nerves) {
          c.stroke(ctx, 2.6, 'rgba(251,191,36,.24)');
          c.stroke(ctx, 1.4, 'rgba(253,224,71,.85)');
          for (let i = 1; i < 5; i++) {
            const p = c.at(i / 5);
            ctx.beginPath(); ctx.arc(p[0], p[1], 1.9, 0, TAU); ctx.fillStyle = 'rgba(253,224,71,.9)'; ctx.fill();
          }
        }
        ctx.restore();
      }

      /* ===== ПИРАМИДЫ ПОВЕРХ (для читаемости при включённом сегментировании) ===== */

      /* ===== НАДПОЧЕЧНИК ===== */
      if (layers.adrenal) {
        ctx.save();
        smooth(ctx, ADR, true, 14);
        const ag = ctx.createLinearGradient(520, 90, 690, 170);
        ag.addColorStop(0, '#f9d36a'); ag.addColorStop(.45, '#eeb23e'); ag.addColorStop(.8, '#c8862a'); ag.addColorStop(1, '#9a6220');
        ctx.fillStyle = ag; ctx.fill();
        ctx.strokeStyle = 'rgba(120,72,16,.7)'; ctx.lineWidth = 1.6; ctx.stroke();
        /* глубокие складки и борозды */
        ctx.save(); smooth(ctx, ADR, true, 14); ctx.clip();
        for (const c of this.adrFolds) {
          c.stroke(ctx, 5, 'rgba(150,92,20,.35)');
          c.stroke(ctx, 1.8, 'rgba(255,236,170,.55)');
        }
        ctx.restore();
        /* разрез */
        smooth(ctx, this.adrCut, true, 10);
        const cg = ctx.createLinearGradient(700, 88, 606, 160);
        cg.addColorStop(0, '#ffe08a'); cg.addColorStop(.2, '#f6c14c'); cg.addColorStop(.58, '#e2a13a'); cg.addColorStop(.72, '#b96a34'); cg.addColorStop(.86, '#7c2f28'); cg.addColorStop(1, '#5a1d22');
        ctx.fillStyle = cg; ctx.fill();
        ctx.save(); smooth(ctx, this.adrCut, true, 10); ctx.clip();
        for (let i = 0; i < 16; i++) {
          const x = 600 + i * 7;
          ctx.beginPath(); ctx.moveTo(x, 82); ctx.quadraticCurveTo(x - 10, 122, x - 26, 164);
          ctx.strokeStyle = 'rgba(140,78,10,.30)'; ctx.lineWidth = 1.1; ctx.stroke();
        }
        for (let i = 0; i < 4; i++) {
          ctx.beginPath(); ctx.ellipse(634 - i * 3, 142, 34 - i * 5, 22 - i * 3, -.3, 0, TAU);
          ctx.strokeStyle = 'rgba(255,225,150,.16)'; ctx.lineWidth = 1.2; ctx.stroke();
        }
        ellipsePath(ctx, 634, 136, 11, 7, -.2); ctx.fillStyle = '#3b82f6'; ctx.fill(); ctx.strokeStyle = '#bfdbfe'; ctx.lineWidth = 1.2; ctx.stroke();
        ctx.restore();
        smooth(ctx, this.adrCut, true, 10); ctx.strokeStyle = 'rgba(255,236,190,.7)'; ctx.lineWidth = 1.4; ctx.stroke();
        ctx.restore();
      }

      /* ===== ЛИНИЯ БРЁДЕЛЯ ===== */
      if (layers.brodel) {
        const c = this.brodelC;
        ctx.save(); ctx.setLineDash([9, 7]); c.stroke(ctx, 3.4, 'rgba(2,6,23,.7)'); c.stroke(ctx, 1.8, 'rgba(226,232,240,.92)'); ctx.restore();
        pill(ctx, 'Линия Брёделя — бессосудистая зона нефротомии', 790, 676, { size: 12, color: '#f1f5f9' });
        leader(ctx, 896, 664, 726, 500, 'rgba(226,232,240,.6)');
      }

      /* ===== ПОДПИСИ ===== */
      ctx.save(); ctx.globalAlpha = .96;
      for (const L of this.labels) {
        if (L.layer === 'collect' && !layers.collect) continue;
        if (L.layer !== 'collect' && L.layer !== 'parenchyma' && !layers[L.layer]) continue;
        if (L.layer === 'parenchyma' && !layers.parenchyma) continue;
        const right = L.px > 800;
        const r = pill(ctx, L.t, L.px, L.py, { align: 'left', color: L.col || '#e2e8f0', size: 12.5 });
        leader(ctx, right ? r.x - 4 : r.x + r.w + 4, L.py, L.tx, L.ty);
      }
      ctx.restore();
    },
    closestSeg(a) {
      let best = 0, bd = 1e9;
      const center = [-90, -34, 4, 92];
      for (let i = 0; i < 4; i++) {
        let d = Math.abs(a - center[i]); d = Math.min(d, 360 - d);
        if (d < bd) { bd = d; best = i; }
      }
      return best;
    }
  });
  return { sc, layers };
})();

/* ============================================================
   СЦЕНА 2. ЗАБРЮШИННАЯ ТОПОГРАФИЯ
============================================================ */
const TOPO = (() => {
  const W = 900, H = 620;
  const st = { view: 'back', layers: { fascia: true, muscles: true, nerves: true, projection: true } };
  const BEAN = [[62,-110],[92,-92],[108,-50],[112,0],[106,52],[88,92],[58,110],[26,104],[8,88],[-2,72],[2,54],[16,46],[26,28],[27,4],[24,-20],[14,-34],[-2,-42],[-10,-56],[-12,-84],[2,-102],[34,-112]];
  const bean = (cx, cy, sx, sy, flip) => BEAN.map(([x, y]) => [cx + x * sx * flip, cy + y * sy]);
  const KL = bean(304, 302, .62, .62, -1);   // левая почка (вид сзади — слева)
  const KR = bean(596, 334, .62, .62, 1);    // правая почка — ниже
  const FL = bean(304, 302, .80, .80, -1);
  const FR = bean(596, 334, .80, .80, 1);
  const curveL = makeCurve(KL, true, 10), curveR = makeCurve(KR, true, 10);
  const fasciaL = makeCurve(FL, true, 10), fasciaR = makeCurve(FR, true, 10);
  const fLpts = crSample(FL, 10, true), fRpts = crSample(FR, 10, true);
  const nerves = [
    { n: 'n. subcostalis', l: [[428,252],[360,300],[270,356],[152,400]], r: [[472,252],[540,300],[630,356],[772,404]] },
    { n: 'n. iliohypogastricus', l: [[432,318],[360,370],[260,424],[140,464]], r: [[468,318],[540,370],[640,424],[782,464]] },
    { n: 'n. ilioinguinalis', l: [[434,380],[362,436],[268,490],[150,528]], r: [[466,380],[540,436],[640,490],[778,528]] }
  ].map(o => ({ n: o.n, l: makeCurve(o.l, false, 12), r: makeCurve(o.r, false, 12) }));
  const psoas = [[426,214],[474,214],[492,330],[506,450],[520,610],[380,610],[394,450],[408,330]];
  const ql = [[246,302],[406,286],[430,296],[430,470],[250,462],[236,382]];
  const tr = [[74,312],[238,330],[238,462],[74,486]];
  const mir = pts => pts.map(([x, y]) => [W - x, y]);
  const projB = [[396,282], [504,282]];
  const projF = [[366,356], [534,356]];
  const diaphragm = makeCurve([[140,204],[236,150],[340,122],[450,114],[560,122],[664,150],[760,204]], false, 14);
  const ribL = makeCurve([[430,238],[380,262],[318,294],[254,330]], false, 12);
  const ribR = makeCurve([[470,238],[520,262],[582,294],[646,330]], false, 12);
  const hilArtL = makeCurve([[450,296],[404,298],[356,302]], false, 8);
  const hilVeinL = makeCurve([[450,308],[408,310],[360,314]], false, 8);
  const hilArtR = makeCurve([[450,326],[520,330],[562,336],[598,346]], false, 8);
  const hilVeinR = makeCurve([[450,338],[520,344],[564,350],[598,358]], false, 8);
  const zones = [
    { name: 'Левая почка', desc: 'Обычно длиннее и тяжелее правой, лежит выше: верхний полюс — на уровне Th12. Забрюшинно, на мышечном ложе.', test: (x, y) => inPoly(x, y, curveL.pts) },
    { name: 'Правая почка', desc: 'Лежит на 1–1,5 см ниже левой из-за печени. Её верхний полюс — на уровне нижнего края XI — верхнего края XII грудного позвонка.', test: (x, y) => inPoly(x, y, curveR.pts) },
    { name: 'Фасция Герота (fascia renalis)', desc: 'Окутывает почку и паранефрон (жировую капсулу). Внизу листки не срастаются — при быстром похудении жировая подушка исчезает и возникает нефроптоз.', test: (x, y) => st.layers.fascia && (inPoly(x, y, fLpts) || inPoly(x, y, fRpts)) },
    { name: 'Паранефрон (жировая капсула)', desc: 'Жировая клетчатка между фиброзной капсулой почки и фасцией Герота. Вместе с фасцией — фиксирующий аппарат почки.', test: (x, y) => st.layers.fascia && (inPoly(x, y, fLpts) || inPoly(x, y, fRpts)) },
    { name: 'Поясничная мышца (m. psoas major)', desc: 'Медиальная часть мышечного ложа. По ней же спускаются нервы поясничного сплетения.', test: (x, y) => inPoly(x, y, psoas) },
    { name: 'Квадратная мышца поясницы (m. quadratus lumborum)', desc: 'Средняя часть мышечного ложа между XII ребром, поперечными отростками и гребнем подвздошной кости.', test: (x, y) => inPoly(x, y, ql) || inPoly(x, y, mir(ql)) },
    { name: 'Апоневроз поперечной мышцы (m. transversus abdominis)', desc: 'Латеральная часть мышечного ложа почки.', test: (x, y) => inPoly(x, y, tr) || inPoly(x, y, mir(tr)) },
    { name: 'Поясничная часть диафрагмы', desc: 'К ней прилежит верхняя треть почки; отделяет её от рёберно-диафрагмального синуса плевры.', test: (x, y) => Math.abs(y - (204 - Math.sin((x - 140) / 620 * PI) * 90)) < 16 && x > 150 && x < 760 },
    { name: 'Nervus subcostalis', desc: 'Верхний из трёх нервов поясничного сплетения, идущих между задней поверхностью почки и мышцами.', test: (x, y) => st.layers.nerves && nerves.some(n => distToCurve(x, y, n.l) < 8 || distToCurve(x, y, n.r) < 8) },
    { name: 'Nervus iliohypogastricus', desc: 'Средний нерв, проходит косо вниз и латерально.', test: (x, y) => st.layers.nerves && distToCurve(x, y, nerves[1].l) < 8 || st.layers.nerves && distToCurve(x, y, nerves[1].r) < 8 },
    { name: 'Nervus ilioinguinalis', desc: 'Нижний нерв поясничного сплетения; идёт к паховому каналу, раздражение даёт иррадиацию боли в пах.', test: (x, y) => st.layers.nerves && distToCurve(x, y, nerves[2].l) < 8 || st.layers.nerves && distToCurve(x, y, nerves[2].r) < 8 },
    { name: 'Точка Симпсона (угол Гринфельта)', desc: 'Задняя проекция ворот: пояснично-рёберный угол между XII ребром и m. erector spinae. Здесь проверяют симптом Пастернацкого.', test: (x, y) => st.layers.projection && st.view === 'back' && projB.some(p => Math.hypot(x - p[0], y - p[1]) < 22) },
    { name: 'Проекция ворот спереди', desc: 'У конца хряща IX ребра — пересечение наружного края прямой мышцы живота с рёберной дугой.', test: (x, y) => st.layers.projection && st.view === 'front' && projF.some(p => Math.hypot(x - p[0], y - p[1]) < 22) }
  ];
  const sc = addScene({
    id: 'cTopo', W, H,
    init() { bindHover(this, () => zones); },
    cacheKey() { const l = st.layers; return st.view + [l.fascia, l.muscles, l.nerves, l.projection].map(x => x ? 1 : 0).join(''); },
    paint(ctx) {
      /* фон */
      const g = ctx.createRadialGradient(450, 310, 40, 450, 310, 480);
      g.addColorStop(0, 'rgba(56,189,248,.06)'); g.addColorStop(1, 'rgba(0,0,0,0)'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      /* силуэт туловища */
      smooth(ctx, [[100,30],[240,20],[450,16],[660,20],[800,30],[838,110],[834,300],[808,520],[780,614],[120,614],[92,520],[64,300],[62,110]], true, 12);
      ctx.fillStyle = 'rgba(30,41,59,.35)'; ctx.fill(); ctx.strokeStyle = 'rgba(148,163,184,.16)'; ctx.lineWidth = 1.5; ctx.stroke();
      /* диафрагма */
      tube(ctx, diaphragm, 11, 'rgba(249,168,212,.14)');
      tube(ctx, diaphragm, 6, 'rgba(249,168,212,.42)', { hi: 'rgba(255,220,240,.5)' });
      /* позвоночник */
      const vY = [226, 272, 320, 368, 416, 464, 512];
      txt(ctx, 'Позвоночник', 450, 196, { align: 'center', size: 11, color: '#94a3b8' });
      for (let i = 0; i < vY.length; i++) {
        const y = vY[i];
        rrect(ctx, 427, y - 16, 46, 32, 10);
        ctx.fillStyle = i < 4 ? 'rgba(226,213,184,.34)' : 'rgba(226,213,184,.20)'; ctx.fill();
        ctx.strokeStyle = 'rgba(226,213,184,.45)'; ctx.lineWidth = 1.2; ctx.stroke();
        if (i < 4) {
          txt(ctx, ['Th11','Th12','L1','L2'][i], 488, y, { size: 11, color: '#cbd5e1' });
          txt(ctx, ['Th11','Th12','L1','L2'][i], 412, y, { size: 11, color: '#cbd5e1', align: 'right' });
        }
        if (i < vY.length - 1) { ctx.fillStyle = 'rgba(148,163,184,.25)'; ctx.fillRect(432, y + 16, 36, 6); }
      }
      /* m. erector spinae */
      rrect(ctx, 414, 120, 72, 486, 34); ctx.fillStyle = 'rgba(148,163,184,.16)'; ctx.fill(); ctx.strokeStyle = 'rgba(148,163,184,.3)'; ctx.stroke();
      /* XII ребра */
      tube(ctx, ribL, 8, 'rgba(226,213,184,.36)', { hi: 'rgba(255,248,230,.35)' });
      tube(ctx, ribR, 8, 'rgba(226,213,184,.36)', { hi: 'rgba(255,248,230,.35)' });
      /* мышцы */
      if (st.layers.muscles) {
        for (const pts of [tr, mir(tr)]) { smooth(ctx, pts, true, 12); ctx.fillStyle = 'rgba(129,140,248,.13)'; ctx.fill(); ctx.strokeStyle = 'rgba(129,140,248,.35)'; ctx.lineWidth = 1.4; ctx.stroke(); }
        for (const pts of [ql, mir(ql)]) { smooth(ctx, pts, true, 12); ctx.fillStyle = 'rgba(244,114,182,.16)'; ctx.fill(); ctx.strokeStyle = 'rgba(244,114,182,.42)'; ctx.lineWidth = 1.4; ctx.stroke(); }
        smooth(ctx, psoas, true, 12); ctx.fillStyle = 'rgba(251,113,133,.20)'; ctx.fill(); ctx.strokeStyle = 'rgba(251,113,133,.5)'; ctx.lineWidth = 1.5; ctx.stroke();
        pill(ctx, 'm. psoas major', 450, 540, { align: 'center', size: 10.5, color: '#fecdd3', bg: 'rgba(8,13,26,.78)', bd: 'rgba(251,113,133,.4)' });
        pill(ctx, 'm. quadratus lumborum', 320, 488, { align: 'center', size: 10, color: '#fbcfe8', bg: 'rgba(8,13,26,.78)', bd: 'rgba(244,114,182,.35)' });
        pill(ctx, 'апоневроз m. transversus abd.', 146, 362, { align: 'center', size: 10, color: '#c7d2fe', bg: 'rgba(8,13,26,.78)', bd: 'rgba(129,140,248,.35)' });
      }
      /* нервы */
      if (st.layers.nerves) {
        for (const n of nerves) {
          for (const c of [n.l, n.r]) {
            c.stroke(ctx, 5.5, 'rgba(251,191,36,.16)');
            c.stroke(ctx, 2.2, 'rgba(253,224,71,.92)');
            const p = c.at(1); ctx.beginPath(); ctx.arc(p[0], p[1], 4, 0, TAU); ctx.fillStyle = '#fde68a'; ctx.fill();
          }
        }
        pill(ctx, 'n. subcostalis', 886, 400, { align: 'right', size: 11, color: '#fde68a' });
        pill(ctx, 'n. iliohypogastricus', 886, 466, { align: 'right', size: 11, color: '#fde68a' });
        pill(ctx, 'n. ilioinguinalis', 886, 532, { align: 'right', size: 11, color: '#fde68a' });
      }
      /* фасция и паранефрон */
      if (st.layers.fascia) {
        for (const [pts, cur] of [[fLpts, fasciaL], [fRpts, fasciaR]]) {
          ctx.save(); smooth(ctx, pts, true, 10); ctx.fillStyle = 'rgba(250,204,21,.10)'; ctx.fill();
          ctx.setLineDash([8, 6]); ctx.strokeStyle = 'rgba(125,211,252,.75)'; ctx.lineWidth = 2; ctx.stroke(); ctx.restore();
        }
      }
      /* почки */
      const drawKid = (pts, cx, cy) => {
        smooth(ctx, pts, true, 10);
        const kg = ctx.createRadialGradient(cx, cy, 6, cx, cy, 80); kg.addColorStop(0, '#c25a56'); kg.addColorStop(.6, '#a54446'); kg.addColorStop(1, '#7a323c');
        ctx.fillStyle = kg; ctx.fill(); ctx.strokeStyle = 'rgba(255,214,200,.5)'; ctx.lineWidth = 1.6; ctx.stroke();
        smooth(ctx, pts, true, 10); ctx.fillStyle = 'rgba(255,255,255,.05)'; ctx.fill();
      };
      drawKid(KL, 304, 302); drawKid(KR, 596, 334);
      /* сосуды у ворот */
      tube(ctx, hilArtL, 5, '#ef4444');
      tube(ctx, hilVeinL, 5.5, '#3b82f6');
      tube(ctx, hilArtR, 5, '#ef4444');
      tube(ctx, hilVeinR, 5.5, '#3b82f6');
      /* проекция ворот (пульсирующее кольцо — в draw) */
      if (st.layers.projection) {
        const pts = st.view === 'back' ? projB : projF;
        for (const p of pts) {
          ctx.save();
          ctx.beginPath(); ctx.arc(p[0], p[1], 15, 0, TAU); ctx.fillStyle = 'rgba(251,113,133,.22)'; ctx.fill();
          ctx.beginPath(); ctx.arc(p[0], p[1], 6, 0, TAU); ctx.fillStyle = '#fb7185'; ctx.fill();
          ctx.strokeStyle = 'rgba(255,228,230,.9)'; ctx.lineWidth = 1.5;
          ctx.beginPath(); ctx.moveTo(p[0] - 11, p[1]); ctx.lineTo(p[0] + 11, p[1]); ctx.moveTo(p[0], p[1] - 11); ctx.lineTo(p[0], p[1] + 11); ctx.stroke();
          ctx.restore();
        }
        if (st.view === 'back') {
          pill(ctx, 'Точка Симпсона (угол Гринфельта)', 450, 582, { align: 'center', size: 12, color: '#fecdd3' });
          txt(ctx, 'пояснично-рёберный угол · симптом Пастернацкого', 450, 601, { align: 'center', size: 11, color: '#94a3b8' });
        } else {
          pill(ctx, 'Спереди: конец хряща IX ребра', 450, 582, { align: 'center', size: 12, color: '#fecdd3' });
          txt(ctx, 'пересечение наружного края прямой мышцы с рёберной дугой', 450, 601, { align: 'center', size: 11, color: '#94a3b8' });
        }
      }
      /* подписи почек */
      pill(ctx, 'Левая почка · Th12–L2', 292, 206, { align: 'center', size: 11 });
      pill(ctx, 'Правая почка · ниже на 1–1,5 см', 608, 238, { align: 'center', size: 11 });
      pill(ctx, 'Фасция Герота + паранефрон', 70, 60, { size: 11, color: '#bae6fd' });
      leader(ctx, 230, 68, 252, 232, 'rgba(125,211,252,.6)');
      pill(ctx, 'Диафрагма', 560, 104, { size: 11, color: '#fbcfe8' });
    },
    draw(ctx, t) {
      if (!st.layers.projection) return;
      const pulse = (Math.sin(t * 3) + 1) / 2;
      const pts = st.view === 'back' ? projB : projF;
      ctx.save(); ctx.strokeStyle = `rgba(251,113,133,${.75 - pulse * .5})`; ctx.lineWidth = 2;
      for (const p of pts) { ctx.beginPath(); ctx.arc(p[0], p[1], 9 + pulse * 9, 0, TAU); ctx.stroke(); }
      ctx.restore();
    }
  });
  /* кнопки */
  $$('#topoSeg button').forEach(b => b.addEventListener('click', () => {
    $$('#topoSeg button').forEach(x => x.classList.toggle('on', x === b)); st.view = b.dataset.v;
  }));
  $$('#topoChips .chip').forEach(b => b.addEventListener('click', () => {
    const k = b.dataset.t; st.layers[k] = !st.layers[k]; b.classList.toggle('on', st.layers[k]);
  }));
  return { sc, st };
})();

/* ============================================================
   СЦЕНА 3. МИКРОЦИРКУЛЯЦИЯ И VASA RECTA
============================================================ */
const MICRO = (() => {
  const W = 900, H = 560;
  const st = { mode: 'both', tone: 100 };
  const join = (curves) => {
    let pts = [];
    curves.forEach((c, i) => { const a = Array.isArray(c) ? c : c.pts; pts = pts.concat(i === 0 ? a : a.slice(1)); });
    return makeCurve(pts, false, 4);
  };
  const ring = (cx, cy, r, turns = 2.2, start = PI, n = 26) => {
    const pts = []; for (let i = 0; i <= n; i++) { const a = start + i / n * turns * TAU; pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r * .86]); } return pts;
  };
  const G1 = [238, 152], G2 = [262, 404];
  const arcArt = makeCurve([[24,44],[240,36],[520,40],[880,46]], false, 14);
  const intArt = makeCurve([[112,42],[106,170],[116,300],[108,440],[112,560]], false, 14);
  const intVein = makeCurve([[842,560],[838,470],[846,330],[840,180],[842,40]], false, 14);
  const veUp = makeCurve([[842,446],[846,330],[840,180],[842,40]], false, 10);
  const aff1 = makeCurve([[108,152],[146,150],[180,144],[206,150]], false, 10);
  const eff1 = makeCurve([[268,148],[294,140],[316,132]], false, 8);
  const peri1 = makeCurve([[316,132],[352,112],[412,116],[472,132],[532,128],[600,142],[690,150],[770,150],[840,150]], false, 12);
  const loop1 = ring(G1[0], G1[1], 19, 2.1, PI);
  const tub1 = makeCurve([[264,170],[314,196],[374,164],[440,194],[508,164],[578,194],[648,174],[712,158],[780,150]], false, 14);
  const veTop = makeCurve([[840,150],[840,100],[842,40]], false, 6);
  const flowC = join([[[108,152]], aff1, loop1, eff1, peri1, veTop]);
  const aff2 = makeCurve([[110,372],[150,346],[196,360],[224,386]], false, 10);
  const eff2 = makeCurve([[299,410],[326,418],[350,426]], false, 8);
  const loop2 = ring(G2[0], G2[1], 21, 2.1, PI + .3);
  const desc = [], asc = [];
  for (let k = 0; k < 3; k++) {
    const x0 = 384 + k * 56, bot = 542 - k * 8;
    desc.push(makeCurve([[350,426],[x0 - 16,438 + k * 3],[x0 - 2,482],[x0 + 6,bot - 22],[x0 + 16,bot]], false, 10));
    asc.push(makeCurve([[x0 + 16,bot],[x0 + 28,bot - 24],[x0 + 46,494],[x0 + 62,452],[x0 + 96,438 + k * 2],[x0 + 170,448 + k * 4],[x0 + 270,436 + k * 3],[720,430 - k * 4],[842,446 - k * 4]], false, 10));
  }
  const flowJ = join([[[110,372]], aff2, loop2, eff2, desc[0], asc[0], veUp]);
  const parts = [
    { c: flowC, col: COL.rbc, n: 6, r: 3.6, off: .05, kind: 'C' },
    { c: flowC, col: COL.alb, n: 4, r: 3.0, off: .11, kind: 'C' },
    { c: flowJ, col: COL.rbc, n: 8, r: 3.8, off: .02, kind: 'J' },
    { c: flowJ, col: COL.alb, n: 5, r: 3.1, off: .07, kind: 'J' },
    { c: flowJ, col: COL.water, n: 5, r: 3.0, off: .13, kind: 'J' }
  ];
  const sc = addScene({
    id: 'cMicro', W, H,
    init() {
      const zones = [
        { name: 'Дуговая артерия', desc: 'Идёт по границе коры и мозга; от неё отходят междольковые артерии в кору.', test: (x, y) => distToCurve(x, y, arcArt) < 12 },
        { name: 'Междольковая артерия', desc: 'Поднимается в кору, отдаёт приносящие артериолы под острым углом в поверхностной коре и под тупым — в глубокой (skimming).', test: (x, y) => distToCurve(x, y, intArt) < 11 },
        { name: 'Корковый клубочек', desc: 'Фенестры эндотелия 70–100 нм без диафрагм, гликокаликс из сиалопротеинов и гиалуронана. Давление 50–60 мм рт. ст.', test: (x, y) => Math.hypot(x - G1[0], y - G1[1]) < 46 },
        { name: 'Перитубулярные капилляры', desc: 'Распад корковой выносящей артериолы: давление 10–15 мм рт. ст. — идеально для реабсорбции.', test: (x, y) => st.mode !== 'juxta' && distToCurve(x, y, peri1) < 12 },
        { name: 'Юкстамедуллярный клубочек', desc: 'Лежит у границы коры и мозга. Выносящая артериола широкая, с мощной гладкой мускулатурой, спускается в мозг пучками vasa recta.', test: (x, y) => st.mode !== 'cortical' && Math.hypot(x - G2[0], y - G2[1]) < 46 },
        { name: 'Vasa recta descendens', desc: 'Непрерывный нефенестрированный эндотелий, переносчики мочевины UT-B и воды AQP1, окружён перицитами.', test: (x, y) => st.mode !== 'cortical' && desc.some(c => distToCurve(x, y, c) < 10) },
        { name: 'Vasa recta ascendens', desc: 'Фенестрированный эндотелий 50–80 нм с диафрагмами: захватывает воду и соли из интерстиция мозга.', test: (x, y) => st.mode !== 'cortical' && asc.some(c => distToCurve(x, y, c) < 10) },
        { name: 'Междольковая вена', desc: 'Собирает кровь из перитубулярных капилляров и восходящих vasa recta.', test: (x, y) => distToCurve(x, y, intVein) < 12 }
      ];
      bindHover(this, () => zones);
      const sl = $('#effTone');
      const upd = () => {
        st.tone = +sl.value;
        const gc = 55 + (st.tone - 100) * .10, pt = 12.5 - (st.tone - 100) * .06, ht = 45 + (st.tone - 100) * .16;
        const f = v => v.toFixed(1).replace('.', ',');
        $('#effToneVal').textContent = st.tone + ' %';
        $('#readGC').textContent = f(gc) + ' мм рт. ст.';
        $('#readPT').textContent = f(pt) + ' мм рт. ст.';
        $('#readHt').textContent = Math.round(ht) + ' %';
        $('#effToneHint').textContent = st.tone > 115 ? 'Выносящая артериола сужена: давление в клубочке и перитубулярных капиллярах растёт, гематокрит выносящей крови повышается.'
          : st.tone < 85 ? 'Выносящая артериола расширена: давление в клубочке и перитубулярных капиллярах падает, гематокрит выносящей крови снижается.'
          : 'Нормальный тонус: давление в клубочке 50–60 мм рт. ст., в перитубулярных капиллярах 10–15 мм рт. ст.';
      };
      sl.addEventListener('input', upd); upd();
      $$('#microSeg button').forEach(b => b.addEventListener('click', () => {
        $$('#microSeg button').forEach(x => x.classList.toggle('on', x === b)); st.mode = b.dataset.m;
      }));
    },
    cacheKey() { return st.mode + '|' + st.tone; },
    paint(ctx) {
      const showC = st.mode !== 'juxta', showJ = st.mode !== 'cortical';
      const k = (st.tone - 50) / 110;
      const wEffC = lerp(8, 3.4, k), wEffJ = lerp(14, 8, k);
      /* зоны */
      ctx.fillStyle = 'rgba(56,189,248,.03)'; ctx.fillRect(0, 0, W, 290);
      ctx.fillStyle = 'rgba(244,114,182,.04)'; ctx.fillRect(0, 290, W, H - 290);
      ctx.save(); ctx.setLineDash([10, 8]); ctx.beginPath(); ctx.moveTo(150, 290); ctx.lineTo(880, 290); ctx.strokeStyle = 'rgba(148,163,184,.4)'; ctx.lineWidth = 1.4; ctx.stroke(); ctx.restore();
      /* vasa recta (трубки) */
      if (showJ) {
        for (let i = 0; i < 3; i++) {
          tube(ctx, desc[i], 9, 'rgba(220,38,38,.85)', { hi: 'rgba(254,202,202,.4)' });
          tube(ctx, asc[i], 9.5, 'rgba(59,91,200,.88)', { hi: 'rgba(191,219,254,.45)' });
        }
        /* перициты на нисходящих */
        for (let i = 0; i < 3; i++) for (const u of [.42, .62, .8]) {
          const p = desc[i].at(u); ellipsePath(ctx, p[0], p[1], 7.5, 11, 0); ctx.fillStyle = 'rgba(250,204,21,.30)'; ctx.fill();
        }
      }
      /* артерии и вены */
      tube(ctx, arcArt, 15, '#dc2626', { hi: 'rgba(254,202,202,.5)' });
      tube(ctx, intArt, 12, '#dc2626', { hi: 'rgba(254,202,202,.5)' });
      tube(ctx, intVein, 15, 'rgba(37,99,235,.95)', { hi: 'rgba(191,219,254,.5)' });
      /* кортикальный нефрон */
      if (showC) {
        tube(ctx, tub1, 20, 'rgba(60,32,34,.9)');
        tube(ctx, tub1, 16, '#e8c9ad', { hi: 'rgba(255,244,232,.55)' });
        tube(ctx, peri1, 8.5, 'rgba(220,38,38,.82)', { hi: 'rgba(254,202,202,.45)' });
        tube(ctx, aff1, 10, '#dc2626', { hi: 'rgba(254,202,202,.5)' });
        tube(ctx, eff1, wEffC, '#ef4444', { hi: 'rgba(254,202,202,.5)' });
        drawGlomerulus(ctx, G1[0], G1[1], 38);
        txt(ctx, 'S1–S2', 450, 176, { align: 'center', size: 11, color: '#7c4a3a', shadow: false, w: 750 });
      }
      /* юкстамедуллярный */
      if (showJ) {
        tube(ctx, aff2, 11, '#dc2626', { hi: 'rgba(254,202,202,.5)' });
        tube(ctx, eff2, wEffJ, '#ef4444', { hi: 'rgba(254,202,202,.5)' });
        drawGlomerulus(ctx, G2[0], G2[1], 41);
      }
      /* подписи */
      txt(ctx, 'Кора (cortex)', 170, 274, { size: 12, color: '#7dd3fc' });
      txt(ctx, 'Мозговое вещество (medulla)', 170, 310, { size: 12, color: '#f9a8d4' });
      txt(ctx, 'Дуговая артерия', 30, 74, { size: 11.5 }); leader(ctx, 128, 76, 240, 40);
      txt(ctx, 'Междольковая артерия', 14, 222, { size: 11.5 }); leader(ctx, 66, 232, 110, 236);
      pill(ctx, 'Междольковая вена', 886, 268, { size: 11, align: 'right', bg: 'rgba(8,13,26,.82)', bd: 'rgba(96,165,250,.4)', color: '#bfdbfe' }); leader(ctx, 816, 268, 842, 244);
      if (showC) {
        txt(ctx, 'Vas afferens · острый угол', 28, 108, { size: 11.5, color: '#fecaca' }); leader(ctx, 150, 118, 160, 148);
        pill(ctx, 'Клубочек: фенестры 70–100 нм · 50–60 мм рт. ст.', 886, 72, { size: 10.5, align: 'right', color: '#fecaca', bg: 'rgba(8,13,26,.82)', bd: 'rgba(248,113,113,.38)' });
        leader(ctx, 570, 74, 272, 136);
        pill(ctx, 'Перитубулярные капилляры · 10–15 мм рт. ст.', 886, 106, { size: 10.5, align: 'right', color: '#fecaca', bg: 'rgba(8,13,26,.82)', bd: 'rgba(248,113,113,.35)' });
        leader(ctx, 600, 108, 532, 128);
        pill(ctx, 'S3 → собирательная трубочка', 782, 212, { size: 10.5, align: 'right', color: '#f5d9bf', bg: 'rgba(8,13,26,.82)', bd: 'rgba(232,201,173,.35)' });
        leader(ctx, 680, 200, 648, 174);
        pill(ctx, st.mode === 'cortical' || st.tone > 120 ? 'Vas efferens сужен' : 'Корковый vas efferens — узкий', 390, 84, { size: 10.5, align: 'center', color: '#fecaca', bg: 'rgba(8,13,26,.82)', bd: 'rgba(248,113,113,.35)' });
        leader(ctx, 340, 96, 294, 136);
      }
      if (showJ) {
        txt(ctx, 'Vas afferens · тупой угол', 14, 512, { size: 11.5, color: '#fecaca' }); leader(ctx, 136, 506, 120, 374);
        txt(ctx, 'Юкстамедуллярный vas efferens — широкий', 886, 322, { size: 11.5, align: 'right', color: '#fecaca' });
        txt(ctx, 'мощная гладкая мускулатура → пучки vasa recta', 886, 338, { size: 11.5, align: 'right', color: '#fecaca' }); leader(ctx, 568, 344, 334, 418);
        txt(ctx, 'Vasa recta descendens', 886, 470, { size: 11.5, align: 'right', color: '#fecaca' });
        txt(ctx, 'непрерывный эндотелий · UT-B · AQP1 · перициты', 886, 486, { size: 11, align: 'right', color: '#fecaca' }); leader(ctx, 518, 476, 470, 506);
        txt(ctx, 'Vasa recta ascendens', 886, 518, { size: 11.5, align: 'right', color: '#bfdbfe' });
        txt(ctx, 'фенестры 50–80 нм с диафрагмами · захват H₂O и солей', 886, 534, { size: 11, align: 'right', color: '#bfdbfe' }); leader(ctx, 598, 520, 690, 446);
        txt(ctx, 'Юкстамедуллярный клубочек', 186, 474, { size: 11.5, color: '#fecaca' }); leader(ctx, 296, 474, 280, 440);
      }
      /* бейдж режима */
      pill(ctx, st.mode === 'both' ? 'Оба нефрона: кортикальный (сверху) и юкстамедуллярный (снизу)' : st.mode === 'cortical' ? 'Кортикальный нефрон' : 'Юкстамедуллярный нефрон', 22, 22, { size: 11.5 });
    },
    draw(ctx, t) {
      const showC = st.mode !== 'juxta', showJ = st.mode !== 'cortical';
      const speed = .052 * Math.sqrt(100 / st.tone);
      /* частицы */
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      for (const p of parts) {
        if (p.kind === 'C' && !showC) continue;
        if (p.kind === 'J' && !showJ) continue;
        const sp = speed * (p.kind === 'J' ? .9 : 1);
        for (let i = 0; i < p.n; i++) {
          const u = (p.off + i / p.n + t * sp) % 1;
          const q = p.c.at(u);
          glow(ctx, q[0], q[1], p.r, p.col, 9, .95);
        }
      }
      ctx.restore();
      /* пульс давления в клубочках */
      for (const [G, r, on] of [[G1, 38, showC], [G2, 41, showJ]]) {
        if (!on) continue;
        const p = (Math.sin(t * 2.4 + G[0]) + 1) / 2;
        ctx.beginPath(); ctx.arc(G[0], G[1], r + 5 + p * 5, 0, TAU); ctx.strokeStyle = `rgba(244,114,182,${.5 - p * .4})`; ctx.lineWidth = 1.6; ctx.stroke();
      }
    }
  });
  function drawGlomerulus(ctx, cx, cy, r) {
    /* капсула Боумена */
    const g = ctx.createRadialGradient(cx, cy, 4, cx, cy, r); g.addColorStop(0, 'rgba(56,189,248,.20)'); g.addColorStop(1, 'rgba(56,189,248,.05)');
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, TAU); ctx.fillStyle = g; ctx.fill(); ctx.strokeStyle = 'rgba(147,197,253,.65)'; ctx.lineWidth = 2; ctx.stroke();
    /* капиллярные петли */
    ctx.save(); ctx.lineCap = 'round';
    for (let i = 0; i < 7; i++) {
      const a = i / 7 * TAU + .3;
      const x1 = cx + Math.cos(a) * r * .34, y1 = cy + Math.sin(a) * r * .34;
      const x2 = cx + Math.cos(a + .9) * r * .62, y2 = cy + Math.sin(a + .9) * r * .62;
      const mx = cx + Math.cos(a + .5) * r * .72, my = cy + Math.sin(a + .5) * r * .72;
      ctx.beginPath(); ctx.moveTo(x1, y1); ctx.quadraticCurveTo(mx, my, x2, y2);
      ctx.strokeStyle = 'rgba(220,38,38,.85)'; ctx.lineWidth = 6; ctx.stroke();
      ctx.strokeStyle = 'rgba(254,202,202,.5)'; ctx.lineWidth = 1.6; ctx.stroke();
    }
    ctx.restore();
  }
  return { sc, st };
})();

/* ============================================================
   СЦЕНА 4. ПОЧЕЧНОЕ СПЛЕТЕНИЕ
============================================================ */
const NERVE = (() => {
  const W = 600, H = 540;
  const st = { target: 'a1' };
  const KBEAN = [[62,-110],[92,-92],[108,-50],[112,0],[106,52],[88,92],[58,110],[26,104],[8,88],[-2,72],[2,54],[16,46],[26,28],[27,4],[24,-20],[14,-34],[-2,-42],[-10,-56],[-12,-84],[2,-102],[34,-112]];
  const KID = KBEAN.map(([x, y]) => [456 + x * .72, 292 + y * .72]);
  const kidC = makeCurve(KID, true, 10);
  const art = makeCurve([[296,278],[344,288],[396,296],[448,300]], false, 10);
  const vein = makeCurve([[296,298],[344,308],[396,316],[448,318]], false, 10);
  const branches = {
    a1: makeCurve([[296,278],[344,288],[396,296],[448,300],[486,300]], false, 10),
    b1: makeCurve([[296,278],[344,288],[396,296],[448,300],[448,318],[460,326]], false, 10),
    a1b: makeCurve([[296,278],[344,288],[396,300],[436,320],[470,340],[502,344]], false, 10)
  };
  const T = {
    a1: { p: [486,300], label: 'α₁ · гладкие миоциты артериол', ly: 332 },
    b1: { p: [462,328], label: 'β₁ · ЮГ-клетки', ly: 300 },
    a1b: { p: [502,344], label: 'α₁B / α₂ · эпителий канальцев', ly: 394 }
  };
  const gang1 = [150,150], gang2 = [188,236], hub = [282,280];
  const pre = [
    makeCurve([[84,86],[110,112],[138,138]], false, 8),
    makeCurve([[84,132],[130,140],[170,146]], false, 8),
    makeCurve([[84,180],[120,204],[168,232]], false, 8),
    makeCurve([[84,232],[116,240],[160,240]], false, 8)
  ];
  const post = [
    makeCurve([[172,160],[212,196],[252,252],[278,272]], false, 10),
    makeCurve([[204,242],[238,252],[268,270],[280,276]], false, 10),
    makeCurve([[180,150],[230,190],[276,248],[292,270],[300,282]], false, 10),
    makeCurve([[204,230],[240,262],[276,292],[298,288]], false, 10)
  ];
  const mesh = [
    makeCurve([[288,266],[312,272],[336,280],[364,286]], false, 10),
    makeCurve([[286,280],[314,286],[344,294],[370,298]], false, 10),
    makeCurve([[288,292],[318,298],[346,304],[372,306]], false, 10)
  ];
  /* афференты */
  const affPaths = [
    makeCurve([[452,322],[424,358],[370,364],[318,336],[282,296],[244,244],[198,186],[140,136],[86,104]], false, 12),
    makeCurve([[470,226],[436,228],[392,244],[344,262],[294,274],[256,252]], false, 12)
  ];
  const sc = addScene({
    id: 'cNerve', W, H,
    init() {
      const texts = {
        a1: 'α₁-рецепторы гладких миоцитов артериол: норадреналин суживает сосуд, растёт почечное сосудистое сопротивление.',
        b1: 'β₁-рецепторы ЮГ-клеток: норадреналин усиливает секрецию ренина → ренин-ангиотензин-альдостероновая система.',
        a1b: 'α₁B- и α₂-рецепторы эпителия канальцев: прямая стимуляция реабсорбции Na⁺ и воды.',
        aff: 'Афференты: механорецепторы лоханки и капсулы, хеморецепторы R1/R2 → рено-ренальный рефлекс. Боль иррадиирует в поясницу, пах и бедро.'
      };
      const tEl = $('#nerveText'); tEl.textContent = texts.a1;
      $$('#nerveSeg button').forEach(b => b.addEventListener('click', () => {
        $$('#nerveSeg button').forEach(x => x.classList.toggle('on', x === b));
        st.target = b.dataset.n; tEl.textContent = texts[st.target];
      }));
    },
    cacheKey() { return st.target; },
    paint(ctx) {
      const sel = st.target, affMode = sel === 'aff';
      const g = ctx.createRadialGradient(300, 270, 20, 300, 280, 330); g.addColorStop(0, 'rgba(251,191,36,.07)'); g.addColorStop(1, 'rgba(0,0,0,0)'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      /* спинной мозг */
      rrect(ctx, 40, 28, 46, 330, 20); ctx.fillStyle = 'rgba(226,213,184,.14)'; ctx.fill(); ctx.strokeStyle = 'rgba(226,213,184,.4)'; ctx.lineWidth = 1.4; ctx.stroke();
      txt(ctx, 'Th10–L1', 63, 22, { align: 'center', size: 11.5, color: '#fde68a' });
      txt(ctx, 'Спинной мозг', 30, 382, { size: 11, color: '#94a3b8' });
      /* ганглии */
      ellipsePath(ctx, gang1[0], gang1[1], 32, 20, -.2); ctx.fillStyle = 'rgba(251,191,36,.22)'; ctx.fill(); ctx.strokeStyle = 'rgba(253,224,71,.75)'; ctx.lineWidth = 1.6; ctx.stroke();
      ellipsePath(ctx, gang2[0], gang2[1], 28, 19, -.3); ctx.fillStyle = 'rgba(251,191,36,.22)'; ctx.fill(); ctx.strokeStyle = 'rgba(253,224,71,.75)'; ctx.lineWidth = 1.6; ctx.stroke();
      pill(ctx, 'Чревный узел', 150, 108, { align: 'center', size: 10.5, color: '#fde68a', bg: 'rgba(8,13,26,.82)', bd: 'rgba(251,191,36,.4)' });
      pill(ctx, 'Аортопочечный узел', 188, 282, { align: 'center', size: 10.5, color: '#fde68a', bg: 'rgba(8,13,26,.82)', bd: 'rgba(251,191,36,.4)' });
      /* пре- и постганглионарные волокна */
      for (const c of pre) { c.stroke(ctx, 4.5, 'rgba(251,191,36,.18)'); c.stroke(ctx, 1.8, 'rgba(253,224,71,.85)'); }
      for (const c of post) { c.stroke(ctx, 4.5, 'rgba(251,191,36,.18)'); c.stroke(ctx, 1.8, 'rgba(253,224,71,.8)'); }
      for (const c of mesh) {
        c.stroke(ctx, 4, 'rgba(251,191,36,.15)');
        c.stroke(ctx, 1.5, affMode ? 'rgba(253,224,71,.35)' : 'rgba(253,224,71,.8)');
      }
      pill(ctx, 'plexus renalis', 322, 224, { align: 'center', size: 10.5, color: '#fde68a', bg: 'rgba(8,13,26,.82)', bd: 'rgba(251,191,36,.35)' });
      /* афференты */
      for (const c of affPaths) {
        ctx.save(); ctx.setLineDash([7, 5]);
        c.stroke(ctx, 4.5, affMode ? 'rgba(244,114,182,.28)' : 'rgba(244,114,182,.10)');
        c.stroke(ctx, 2, affMode ? 'rgba(249,168,212,.95)' : 'rgba(249,168,212,.25)'); ctx.restore();
      }
      /* почка */
      smooth(ctx, KID, true, 10);
      const kg = ctx.createRadialGradient(470, 285, 8, 470, 292, 95); kg.addColorStop(0, '#c25a56'); kg.addColorStop(.6, '#9c4044'); kg.addColorStop(1, '#6f2c37');
      ctx.fillStyle = kg; ctx.fill(); ctx.strokeStyle = 'rgba(255,214,200,.55)'; ctx.lineWidth = 1.8; ctx.stroke();
      txt(ctx, 'Почка', 500, 246, { align: 'center', size: 11, color: '#fecaca' });
      /* сосуды */
      tube(ctx, vein, 8, 'rgba(37,99,235,.9)', { hi: 'rgba(191,219,254,.45)' });
      tube(ctx, art, 8, '#dc2626', { hi: 'rgba(254,202,202,.5)' });
      /* ветви к мишеням */
      for (const k of ['a1', 'b1', 'a1b']) {
        const on = sel === k;
        if (on) tube(ctx, branches[k], 6.5, '#f97316', { hi: 'rgba(254,215,170,.7)' });
        else tube(ctx, branches[k], 4, 'rgba(248,113,113,.35)');
      }
      /* мишени */
      for (const k of ['a1', 'b1', 'a1b']) {
        const o = T[k], on = sel === k, p = o.p;
        ctx.save(); ctx.globalAlpha = on ? 1 : affMode ? .45 : .4;
        ellipsePath(ctx, p[0], p[1], 13, 13, 0); ctx.fillStyle = on ? 'rgba(251,146,60,.35)' : 'rgba(148,163,184,.18)'; ctx.fill();
        ctx.strokeStyle = on ? '#fdba74' : 'rgba(148,163,184,.6)'; ctx.lineWidth = 2; ctx.stroke();
        ctx.beginPath(); ctx.arc(p[0], p[1], 5, 0, TAU); ctx.fillStyle = on ? '#fb923c' : '#94a3b8'; ctx.fill();
        ctx.restore();
        if (!affMode) {
          /* подписи мишеней — в свободном нижнем поле, с выносками */
          const ly = k === 'a1' ? 408 : k === 'b1' ? 436 : 464;
          const r = pill(ctx, o.label, 586, ly, { align: 'right', size: 11, color: on ? '#fed7aa' : '#94a3b8', bd: on ? 'rgba(251,146,60,.6)' : 'rgba(148,163,184,.25)' });
          leader(ctx, r.x - 4, ly, p[0], p[1] + 12, on ? 'rgba(251,146,60,.65)' : 'rgba(148,163,184,.35)');
        }
      }
      /* подпись пути и иррадиация боли (афферентный режим) */
      if (!affMode) txt(ctx, 'Симпатические эфференты (норадреналин)', 586, 62, { align: 'right', size: 11.5, color: '#fde68a' });
      else {
        txt(ctx, 'Афферентный путь (без синапса в узлах)', 586, 62, { align: 'right', size: 11.5, color: '#fbcfe8' });
        const labels = [['Поясница', 448, 452], ['Пах', 502, 482], ['Бедро', 380, 498]];
        for (const [s, x, y] of labels) {
          pill(ctx, s, x, y, { align: 'center', size: 11, color: '#fbcfe8', bd: 'rgba(244,114,182,.5)' });
          ctx.save(); ctx.setLineDash([4, 4]); ctx.beginPath(); ctx.moveTo(x, y - 14); ctx.lineTo(436, 372); ctx.strokeStyle = 'rgba(244,114,182,.55)'; ctx.lineWidth = 1.3; ctx.stroke(); ctx.restore();
        }
        pill(ctx, 'Механорецепторы лоханки и капсулы', 586, 142, { align: 'right', size: 11, color: '#fbcfe8' });
        leader(ctx, 428, 152, 452, 236);
        pill(ctx, 'Хеморецепторы R1 / R2', 586, 176, { align: 'right', size: 11, color: '#fbcfe8' });
        leader(ctx, 460, 186, 452, 318);
      }
    },
    draw(ctx, t) {
      const sel = st.target, affMode = sel === 'aff';
      if (!affMode) {
        const c = branches[sel];
        ctx.save(); ctx.globalCompositeOperation = 'lighter';
        for (let i = 0; i < 9; i++) {
          const u = (t * .10 + i / 9) % 1, q = c.at(u);
          glow(ctx, q[0], q[1], 3.4, '#fbbf24', 10, .95);
        }
        ctx.restore();
        const p = c.at(.28); pill(ctx, 'NA', p[0], p[1] - 24, { size: 10.5, align: 'center', color: '#fde68a', bg: 'rgba(8,13,26,.88)', bd: 'rgba(251,191,36,.55)' });
      } else {
        ctx.save(); ctx.globalCompositeOperation = 'lighter';
        for (let a = 0; a < affPaths.length; a++) for (let i = 0; i < 7; i++) {
          const u = (t * .085 + i / 7 + a * .12) % 1, q = affPaths[a].at(u);
          glow(ctx, q[0], q[1], 3.2, '#f472b6', 10, .95);
        }
        ctx.restore();
      }
    }
  });
  return { sc, st };
})();

/* ============================================================
   СЦЕНА 5. ЛИМФАТИЧЕСКИЙ ДРЕНАЖ
============================================================ */
const LYMPH = (() => {
  const W = 600, H = 540;
  const KBEAN = [[62,-110],[92,-92],[108,-50],[112,0],[106,52],[88,92],[58,110],[26,104],[8,88],[-2,72],[2,54],[16,46],[26,28],[27,4],[24,-20],[14,-34],[-2,-42],[-10,-56],[-12,-84],[2,-102],[34,-112]];
  const KID = KBEAN.map(([x, y]) => [360 + x * .86, 268 + y * .86]);
  const kidC = makeCurve(KID, true, 10);
  const hil = [350, 268];
  /* слепые капилляры коры и подкапсульное сплетение */
  const sprouts = [
    [[436,192],[416,216],[394,240],[372,258],[356,264]],
    [[460,248],[432,252],[402,258],[376,264],[356,268]],
    [[458,296],[428,292],[398,284],[372,276],[354,272]],
    [[434,344],[408,324],[384,300],[366,282],[354,274]],
    [[396,184],[384,212],[372,236],[360,254],[354,262]]
  ].map(p => makeCurve(p, false, 10));
  const caps = [
    makeCurve([[470,250],[452,206],[422,182],[386,174],[354,180],[338,204],[336,236],[344,258]], false, 12),
    makeCurve([[422,182],[410,200],[392,226],[366,246]], false, 10),
    makeCurve([[386,174],[372,200],[358,228],[350,252]], false, 10)
  ];
  /* коллекторы */
  const paraNodes = [[164,196],[156,242],[160,288],[166,334],[160,380]];
  const cavNodes = [[62,164],[56,210],[60,256]];
  const coll = [
    makeCurve([[350,262],[304,236],[252,212],[192,198]], false, 12),
    makeCurve([[350,266],[300,256],[240,246],[174,244]], false, 12),
    makeCurve([[350,270],[300,276],[238,286],[178,288]], false, 12),
    makeCurve([[350,274],[300,296],[244,324],[182,334]], false, 12),
    makeCurve([[350,278],[304,318],[252,362],[182,380]], false, 12),
    makeCurve([[348,264],[290,218],[210,178],[130,160],[74,164]], false, 12),
    makeCurve([[346,270],[280,246],[190,214],[112,210],[70,210]], false, 12),
    makeCurve([[342,276],[270,272],[180,262],[120,256],[74,256]], false, 12)
  ];
  const sc = addScene({
    id: 'cLymph', W, H,
    paint(ctx) {
      const g = ctx.createRadialGradient(300, 260, 20, 300, 280, 330); g.addColorStop(0, 'rgba(16,185,129,.06)'); g.addColorStop(1, 'rgba(0,0,0,0)'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      /* полупрозрачные силуэты НПВ и Аорты за лимфоузлами */
      ctx.save();
      rrect(ctx, 42, 118, 34, 240, 14); ctx.fillStyle = 'rgba(59,130,246,.14)'; ctx.fill(); ctx.strokeStyle = 'rgba(96,165,250,.28)'; ctx.lineWidth = 1.2; ctx.stroke();
      rrect(ctx, 144, 118, 34, 284, 14); ctx.fillStyle = 'rgba(239,68,68,.14)'; ctx.fill(); ctx.strokeStyle = 'rgba(248,113,113,.28)'; ctx.lineWidth = 1.2; ctx.stroke();
      txt(ctx, 'НПВ', 59, 106, { align: 'center', size: 10, color: '#93c5fd' });
      txt(ctx, 'Аорта', 161, 106, { align: 'center', size: 10, color: '#fca5a5' });
      ctx.restore();
      /* почка: кора + мозг */
      smooth(ctx, KID, true, 10);
      const kg = ctx.createRadialGradient(390, 268, 20, 386, 268, 130); kg.addColorStop(0, '#e2a18f'); kg.addColorStop(.45, '#b85c58'); kg.addColorStop(1, '#86383f');
      ctx.fillStyle = kg; ctx.fill(); ctx.strokeStyle = 'rgba(255,214,200,.55)'; ctx.lineWidth = 1.8; ctx.stroke();
      /* пирамиды */
      const cc = [368, 268];
      for (let i = 0; i < 5; i++) {
        const a = rad(-128 + i * 44);
        const ax = cc[0] + Math.cos(a) * 26, ay = cc[1] + Math.sin(a) * 34;
        const bx = cc[0] + Math.cos(a - .34) * 76, by = cc[1] + Math.sin(a - .34) * 92;
        const cx = cc[0] + Math.cos(a + .34) * 76, cy = cc[1] + Math.sin(a + .34) * 92;
        smooth(ctx, [[ax, ay], [lerp(ax, bx, .5), lerp(ay, by, .5)], [bx, by], [lerp(bx, cx, .5) + Math.cos(a) * 6, lerp(by, cy, .5) + Math.sin(a) * 6], [cx, cy], [lerp(ax, cx, .5), lerp(ay, cy, .5)]], true, 8);
        ctx.fillStyle = 'rgba(246,214,198,.72)'; ctx.fill(); ctx.strokeStyle = 'rgba(120,52,60,.4)'; ctx.lineWidth = 1; ctx.stroke();
      }
      pill(ctx, 'кора', 438, 174, { size: 10, align: 'center', color: '#fecaca', bg: 'rgba(8,13,26,.78)', bd: 'rgba(248,113,113,.35)' });
      pill(ctx, 'мозг', 340, 372, { size: 10, align: 'center', color: '#fed7aa', bg: 'rgba(8,13,26,.78)', bd: 'rgba(251,146,60,.35)' });
      /* подкапсульное сплетение */
      for (const c of caps) { c.stroke(ctx, 3.6, 'rgba(110,231,183,.18)'); c.stroke(ctx, 1.6, 'rgba(167,243,208,.85)'); }
      /* слепые капилляры */
      for (const c of sprouts) {
        c.stroke(ctx, 4, 'rgba(110,231,183,.18)'); c.stroke(ctx, 1.8, 'rgba(167,243,208,.92)');
        const p = c.at(0);
        ctx.beginPath(); ctx.arc(p[0], p[1], 4.2, 0, TAU); ctx.fillStyle = '#a7f3d0'; ctx.fill();
        ctx.beginPath(); ctx.arc(p[0], p[1], 7.5, 0, TAU); ctx.strokeStyle = 'rgba(167,243,208,.5)'; ctx.lineWidth = 1.2; ctx.stroke();
      }
      /* коллекторы */
      for (const c of coll) { c.stroke(ctx, 4.4, 'rgba(110,231,183,.17)'); c.stroke(ctx, 2, 'rgba(110,231,183,.9)'); }
      /* узлы */
      const node = (x, y, on = 1) => {
        ctx.save(); ctx.globalAlpha = on;
        ellipsePath(ctx, x, y, 13, 9, .2); ctx.fillStyle = 'rgba(16,185,129,.28)'; ctx.fill(); ctx.strokeStyle = 'rgba(110,231,183,.85)'; ctx.lineWidth = 1.5; ctx.stroke();
        ctx.beginPath(); ctx.arc(x - 2, y, 3, 0, TAU); ctx.fillStyle = 'rgba(167,243,208,.9)'; ctx.fill(); ctx.restore();
      };
      for (const [x, y] of paraNodes) node(x, y);
      for (const [x, y] of cavNodes) node(x, y, .9);
      /* подписи */
      pill(ctx, 'Подкапсульное сплетение', 586, 60, { align: 'right', size: 11, color: '#a7f3d0' }); leader(ctx, 420, 70, 396, 178);
      pill(ctx, 'Слепые капилляры коры', 586, 92, { align: 'right', size: 11, color: '#a7f3d0' }); leader(ctx, 440, 102, 456, 224);
      pill(ctx, '4–6 коллекторов у ворот', 492, 432, { align: 'center', size: 11, color: '#a7f3d0' }); leader(ctx, 430, 420, 350, 284);
      pill(ctx, 'Парааортальные узлы (слева)', 168, 424, { align: 'center', size: 11, color: '#a7f3d0' });
      txt(ctx, 'Кавальные узлы (справа): латерокавальные,', 16, 456, { size: 10.5, color: '#cbd5e1' });
      txt(ctx, 'прекавальные, ретрокавальные', 16, 472, { size: 10.5, color: '#cbd5e1' });
      txt(ctx, 'В мозговом слое лимфатических капилляров нет —', 16, 498, { size: 10.5, color: '#94a3b8' });
      txt(ctx, 'их функцию берут восходящие vasa recta.', 16, 514, { size: 10.5, color: '#94a3b8' });
    },
    draw(ctx, t) {
      /* частицы лимфы */
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      for (let si = 0; si < sprouts.length; si++) {
        const c = sprouts[si];
        for (let i = 0; i < 2; i++) { const u = 1 - ((t * .12 + i * .5 + si * .21) % 1), q = c.at(u); glow(ctx, q[0], q[1], 2.8, '#6ee7b7', 8, .9); }
      }
      for (let ci = 0; ci < coll.length; ci++) {
        const c = coll[ci];
        for (let i = 0; i < 3; i++) { const u = (t * .085 + i / 3 + ci * .17) % 1, q = c.at(u); glow(ctx, q[0], q[1], 3.0, '#6ee7b7', 9, .9); }
      }
      ctx.restore();
    }
  });
  return { sc };
})();

/* ============================================================
   СЦЕНА 6. КЛИНОВИДНЫЙ БЛОК: КОРА, ПИРАМИДА, СТРОМА
============================================================ */
const CORTEX = (() => {
  const W = 760, H = 600, APEX = [380, 516];
  const st = { mode: 'all' };
  const capY = x => 48 + ((x - 380) / 350) ** 2 * 100;
  const SIL = [];
  for (let x = 30; x <= 730; x += 70) SIL.push([x, capY(x)]);
  SIL.push([718, 250], [700, 390], [668, 520], [608, 570], [380, 584], [152, 570], [92, 520], [60, 390], [42, 250]);
  const silC = crSample(SIL, 10, true);
  /* основание пирамиды — дуга над корой */
  const baseArc = makeCurve([[176, 280], [262, 230], [380, 204], [498, 230], [584, 280]], false, 14);
  const PYPTS = [[380, 512], [330, 472], [262, 402], [176, 280], [262, 230], [380, 204], [498, 230], [584, 280], [498, 402], [430, 472]];
  const pyC = makeCurve(PYPTS, true, 10);
  const pyPts = pyC.pts;
  const stri = [], boundary = [], outerB = [];
  for (let i = 0; i <= 18; i++) {
    const u = .03 + i / 18 * .94, b = baseArc.at(u);
    const start = [lerp(APEX[0], b[0], .15), lerp(APEX[1], b[1], .15)];
    const mid = [lerp(APEX[0], b[0], .55) + (b[0] - 380) * .05, lerp(APEX[1], b[1], .55) - 4];
    stri.push(makeCurve([start, mid, b], false, 6));
  }
  for (let i = 0; i <= 12; i++) {
    const u = .04 + i / 12 * .92, b = baseArc.at(u);
    boundary.push([lerp(APEX[0], b[0], .40), lerp(APEX[1], b[1], .40)]);
    outerB.push([lerp(APEX[0], b[0], .70), lerp(APEX[1], b[1], .70)]);
  }
  const bC = makeCurve(boundary, false, 10), oC = makeCurve(outerB, false, 10);
  const innerReg = [];
  for (let i = 0; i <= 12; i++) { innerReg.push(boundary[i]); }
  innerReg.push([372, 500], [388, 500]);
  /* почечные тельца в коре */
  const rnd = rng(77), corp = [];
  for (let i = 0; i < 6000 && corp.length < 200; i++) {
    const x = 40 + rnd() * 680, y = 60 + rnd() * 510;
    if (!inPoly(x, y, silC)) continue;
    if (distToCurve(x, y, pyC) < 8) continue;
    if (inPoly(x, y, pyPts)) continue;
    if (y < capY(x) + 14) continue;
    corp.push([x, y, 1.5 + rnd() * 1.5]);
  }
  /* лучи Ферейна */
  const rays = [];
  for (let i = 0; i < 15; i++) {
    const u = .04 + i / 14 * .92, b = baseArc.at(u);
    const top = [b[0], capY(b[0]) + 16];
    if (top[1] > b[1] - 14) continue;
    rays.push(makeCurve([b, [lerp(b[0], top[0], .5) + (i % 2 ? 3 : -3), lerp(b[1], top[1], .5)], top], false, 6));
  }
  /* клетки стромы, междолевая артерия, поры area cribrosa — готовим заранее */
  const stars = [[128, 300], [236, 150], [548, 138], [606, 290], [140, 420], [622, 420]];
  const medArt = makeCurve([[118, 148], [122, 260], [138, 390], [152, 520]], false, 12);
  const CR = (() => { const r = rng(5); return Array.from({ length: 12 }, () => [(r() - .5) * 22, (r() - .5) * 14]); })();
  const sc = addScene({
    id: 'cCortex', W, H,
    init() {
      bindHover(this, () => [
        { name: 'Фиброзная капсула', desc: 'Коллаген I и III типов, эластические волокна, немного гладких миоцитов; связана с субкапсулярным капиллярным сплетением.', test: (x, y) => Math.abs(y - capY(x)) < 9 && x > 40 && x < 720 },
        { name: 'Pars convoluta (кора)', desc: 'Почечные тельца и извитые канальцы — создают мелкую гранулярность среза.', test: (x, y) => inPoly(x, y, silC) && !inPoly(x, y, pyPts) && y < 560 },
        { name: 'Мозговой луч Ферейна (pars radiata)', desc: 'Прямые отделы канальцев и начальные собирательные трубочки идут от основания пирамиды к капсуле.', test: (x, y) => rays.some(c => distToCurve(x, y, c) < 5) },
        { name: 'Пирамида: наружная зона', desc: 'Наружная полоска — прямые сегменты проксимальных и дистальных канальцев; внутренняя полоска — тонкие нисходящие и толстые восходящие колена.', test: (x, y) => inPoly(x, y, pyPts) && y < 430 },
        { name: 'Внутренняя зона и сосочек', desc: 'Только тонкие нисходящие и восходящие колена, протоки Беллини и vasa recta. На вершине — решётчатое поле (area cribrosa) с устьями папиллярных протоков.', test: (x, y) => inPoly(x, y, pyPts) && y >= 430 },
        { name: 'Столб Бертена (columna renalis)', desc: 'Кора, спускающаяся между пирамидами. Несёт междолевые сосуды, нервы и лимфатику.', test: (x, y) => inPoly(x, y, silC) && !inPoly(x, y, pyPts) && y >= 430 },
        { name: 'Интерстиций: звёздчатые фибробласты', desc: 'В коре и наружном мозге — синтез эритропоэтина при гипоксии.', test: (x, y) => stars.some(p => Math.hypot(x - p[0], y - p[1]) < 16) }
      ]);
      $$('#wedgeSeg button').forEach(b => b.addEventListener('click', () => {
        $$('#wedgeSeg button').forEach(x => x.classList.toggle('on', x === b)); st.mode = b.dataset.w;
      }));
    },
    cacheKey() { return st.mode; },
    paint(ctx) {
      const m = st.mode, showC = m !== 'medulla', showM = m !== 'cortex';
      /* основа */
      ctx.save(); ctx.globalAlpha = m === 'medulla' ? .32 : 1;
      smooth(ctx, silC, true, 10);
      const kg = ctx.createLinearGradient(0, 60, 0, 580); kg.addColorStop(0, '#bb615c'); kg.addColorStop(.5, '#9c4548'); kg.addColorStop(1, '#7f3540');
      ctx.fillStyle = kg; ctx.fill();
      ctx.save(); smooth(ctx, silC, true, 10); ctx.clip();
      for (const c of corp) {
        ctx.beginPath(); ctx.arc(c[0], c[1], c[2] + 1.1, 0, TAU); ctx.fillStyle = 'rgba(255,198,184,.15)'; ctx.fill();
        ctx.beginPath(); ctx.arc(c[0], c[1], c[2], 0, TAU); ctx.fillStyle = 'rgba(255,188,170,.7)'; ctx.fill();
      }
      for (const r of rays) { r.stroke(ctx, 9, 'rgba(255,214,196,.06)'); r.stroke(ctx, 2.6, 'rgba(255,214,196,.22)'); }
      /* междолевая артерия в столбе */
      tube(ctx, medArt, 8, 'rgba(220,38,38,.85)', { hi: 'rgba(254,202,202,.5)' });
      ctx.restore();
      ctx.restore();
      /* пирамида */
      ctx.save(); ctx.globalAlpha = m === 'cortex' ? .22 : 1;
      smooth(ctx, pyPts, true, 10);
      const pg = ctx.createLinearGradient(APEX[0], APEX[1], 380, 204);
      pg.addColorStop(0, '#f6d6c6'); pg.addColorStop(.3, '#efc2b0'); pg.addColorStop(.4, '#d89888'); pg.addColorStop(.72, '#c87d71'); pg.addColorStop(1, '#b0625a');
      ctx.fillStyle = pg; ctx.fill();
      ctx.save(); smooth(ctx, pyPts, true, 10); ctx.clip();
      for (const s of stri) s.stroke(ctx, 1.6, 'rgba(96,32,38,.26)');
      smooth(ctx, innerReg, true, 6); ctx.fillStyle = 'rgba(255,230,218,.28)'; ctx.fill();
      const ig = ctx.createRadialGradient(APEX[0], APEX[1] - 6, 2, APEX[0], APEX[1] - 6, 70);
      ig.addColorStop(0, 'rgba(255,228,214,.6)'); ig.addColorStop(1, 'rgba(255,228,214,0)');
      ctx.fillStyle = ig; ctx.beginPath(); ctx.arc(APEX[0], APEX[1] - 6, 70, 0, TAU); ctx.fill();
      ctx.restore();
      bC.stroke(ctx, 1.6, 'rgba(255,236,226,.5)');
      oC.stroke(ctx, 1.4, 'rgba(120,50,50,.4)');
      /* area cribrosa */
      for (const d of CR) {
        ctx.beginPath(); ctx.arc(380 + d[0], 522 + d[1], 1.5, 0, TAU); ctx.fillStyle = 'rgba(70,24,30,.6)'; ctx.fill();
      }
      ctx.restore();
      /* строма */
      if (showM && (m === 'stroma' || m === 'all' || m === 'cortex')) {
        ctx.save(); ctx.globalAlpha = m === 'stroma' ? 1 : .55;
        for (const [x, y] of stars) {
          const r = 12;
          ctx.strokeStyle = 'rgba(196,181,253,.9)'; ctx.lineWidth = 2; ctx.lineCap = 'round';
          for (let i = 0; i < 6; i++) { const a = i / 6 * TAU + .3; ctx.beginPath(); ctx.moveTo(x + Math.cos(a) * 3.5, y + Math.sin(a) * 3.5); ctx.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); ctx.stroke(); }
          ctx.beginPath(); ctx.arc(x, y, 3.6, 0, TAU); ctx.fillStyle = '#c4b5fd'; ctx.fill();
        }
        /* лестница липидных клеток */
        if (showM) for (let i = 0; i < 5; i++) {
          const y = 448 + i * 14, w = 28 - i * 3;
          rrect(ctx, 380 - w, y - 3.6, w * 2, 7.2, 3.6); ctx.fillStyle = 'rgba(253,230,138,.85)'; ctx.fill(); ctx.strokeStyle = 'rgba(180,120,20,.6)'; ctx.lineWidth = 1; ctx.stroke();
        }
        ctx.restore();
      }
      /* капсула */
      ctx.save(); ctx.globalAlpha = m === 'medulla' ? .4 : 1;
      ctx.beginPath(); for (let x = 30; x <= 730; x += 10) { const y = capY(x); x === 30 ? ctx.moveTo(x, y) : ctx.lineTo(x, y); }
      ctx.strokeStyle = 'rgba(190,225,255,.16)'; ctx.lineWidth = 12; ctx.lineJoin = 'round'; ctx.stroke();
      ctx.strokeStyle = 'rgba(214,238,255,.7)'; ctx.lineWidth = 2.4; ctx.stroke();
      ctx.restore();
      /* подписи */
      pill(ctx, 'Капсула', 22, 30, { size: 11.5 }); leader(ctx, 90, 34, 120, 80);
      const cc = '#fecaca';
      pill(ctx, 'Pars convoluta · кора 4–7 мм', 22, 152, { size: 11, color: cc }); leader(ctx, 198, 142, 300, 118);
      pill(ctx, 'Мозговой луч Ферейна', 278, 26, { size: 11, color: '#fde2d4' }); leader(ctx, 372, 38, 440, 128);
      pill(ctx, 'Столб Бертена + междолевая артерия', 22, 572, { size: 11, color: cc }); leader(ctx, 224, 562, 130, 450);
      if (showM) {
        txt(ctx, 'Наружная полоска', 744, 318, { align: 'right', size: 11.5, color: '#ffe4d6' }); leader(ctx, 614, 322, 500, 300);
        txt(ctx, 'Внутренняя полоска', 744, 354, { align: 'right', size: 11.5, color: '#ffe4d6' }); leader(ctx, 608, 358, 468, 386);
        txt(ctx, 'Внутренняя зона', 744, 420, { align: 'right', size: 11.5, color: '#fff1e8' }); leader(ctx, 626, 420, 446, 452);
        txt(ctx, 'Сосочек · area cribrosa', 744, 548, { align: 'right', size: 11, color: '#fff1e8' }); leader(ctx, 602, 544, 398, 524);
      }
      if (showM) {
        if (m === 'stroma' || m === 'all') {
          txt(ctx, 'Звёздчатые фибробласты (ЭПО)', 22, 236, { size: 11, color: '#ddd6fe' }); leader(ctx, 172, 240, 236, 156);
          txt(ctx, 'Липидные клетки — «лестница»', 744, 470, { align: 'right', size: 11, color: '#fef08a' }); leader(ctx, 598, 474, 420, 486);
        }
      }
    }
  });
  return { sc, st };
})();

/* ============================================================
   СЦЕНА 7. НАДПОЧЕЧНИК: РАЗРЕЗ
============================================================ */
const ADRENAL = (() => {
  const W = 560, H = 600, C = [290, 258];
  const G = [[64,300],[86,214],[132,136],[206,82],[290,58],[372,72],[444,116],[494,178],[516,250],[508,318],[474,382],[420,428],[352,452],[282,444],[206,424],[134,386],[88,346]];
  const shrink = (pts, s) => pts.map(([x, y]) => [C[0] + (x - C[0]) * s, C[1] + (y - C[1]) * s]);
  const gC = makeCurve(G, true, 12);
  const sc = addScene({
    id: 'cAdrenal', W, H,
    init() {
      const r0 = rng(11); this.dots = [];
      for (let i = 0; i < 70; i++) this.dots.push([r0(), r0(), r0(), r0()]);
      bindHover(this, () => [
        { name: 'Фиброзная капсула надпочечника', desc: 'Плотная соединительнотканная оболочка, от неё вглубь идут тонкие трабекулы с сосудами.', test: (x, y) => Math.abs(distToCurve(x, y, gC)) < 10 },
        { name: 'Zona glomerulosa', desc: 'Наружный слой коры (≈15 %): клетки в виде клубочковых арок, секретируют альдостерон (минералокортикоид).', test: (x, y) => distToCurve(x, y, gC) < 22 },
        { name: 'Zona fasciculata', desc: 'Самый толстый слой (≈75 %): радиальные пучки клеток с липидными каплями; секретирует кортизол.', test: (x, y) => inPoly(x, y, crSample(shrink(G, .86), 10, true)) && distToCurve(x, y, gC) >= 22 },
        { name: 'Zona reticularis', desc: 'Внутренний слой коры (≈10 %): сеть мелких клеток, секретирует андрогены (ДГЭА).', test: (x, y) => inPoly(x, y, crSample(shrink(G, .70), 10, true)) && !inPoly(x, y, crSample(shrink(G, .46), 10, true)) },
        { name: 'Мозговое вещество', desc: 'Хромаффинные клетки, получающие иннервацию от чревного сплетения: адреналин (≈80 %) и норадреналин (≈20 %).', test: (x, y) => inPoly(x, y, crSample(shrink(G, .46), 10, true)) },
        { name: 'Центральная надпочечниковая вена', desc: 'Единственная вена надпочечника: справа впадает в НПВ, слева — в левую почечную вену.', test: (x, y) => Math.hypot((x - C[0]) / 28, (y - (C[1] + 4)) / 19) < 1 }
      ]);
    },
    paint(ctx) {
      const g = ctx.createRadialGradient(C[0], C[1], 30, C[0], C[1], 300); g.addColorStop(0, 'rgba(245,192,74,.08)'); g.addColorStop(1, 'rgba(0,0,0,0)'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      /* капсула */
      smooth(ctx, G, true, 12); ctx.strokeStyle = 'rgba(226,238,255,.22)'; ctx.lineWidth = 14; ctx.stroke();
      /* кора целиком */
      smooth(ctx, G, true, 12);
      const cg = ctx.createLinearGradient(80, 70, 520, 440); cg.addColorStop(0, '#ffe391'); cg.addColorStop(.5, '#f3bd4e'); cg.addColorStop(1, '#cf9230');
      ctx.fillStyle = cg; ctx.fill(); ctx.strokeStyle = 'rgba(255,246,214,.8)'; ctx.lineWidth = 2; ctx.stroke();
      /* клубочковая зона */
      ctx.save(); smooth(ctx, G, true, 12); ctx.clip();
      for (const d of this.dots) {
        const p = gC.at(d[0]);
        const q = gC.at(Math.min(1, d[0] + .01));
        const ang = Math.atan2(q[1] - p[1], q[0] - p[0]) + PI / 2;
        ctx.save(); ctx.translate(p[0], p[1]); ctx.rotate(ang + PI / 2);
        ellipsePath(ctx, 0, 13 + d[1] * 5, 9 + d[2] * 3, 6.5, 0); ctx.strokeStyle = 'rgba(150,86,10,.5)'; ctx.lineWidth = 1.4; ctx.stroke(); ctx.restore();
      }
      ctx.restore();
      /* пучковая зона */
      smooth(ctx, shrink(G, .88), true, 12); const fg = ctx.createLinearGradient(100, 100, 500, 420); fg.addColorStop(0, '#f7c35a'); fg.addColorStop(1, '#e2a13a'); ctx.fillStyle = fg; ctx.fill();
      /* сетчатая зона */
      smooth(ctx, shrink(G, .72), true, 12); const rg = ctx.createLinearGradient(130, 150, 470, 400); rg.addColorStop(0, '#d58a48'); rg.addColorStop(1, '#a85a34'); ctx.fillStyle = rg; ctx.fill();
      /* мозговая зона */
      smooth(ctx, shrink(G, .47), true, 12);
      const mg = ctx.createRadialGradient(C[0], C[1], 10, C[0], C[1], 120); mg.addColorStop(0, '#8a3a30'); mg.addColorStop(.6, '#632422'); mg.addColorStop(1, '#43161c'); ctx.fillStyle = mg; ctx.fill();
      /* радиальные тяжи и сеть */
      ctx.save(); ctx.lineCap = 'round';
      for (let a = 0; a < 360; a += 7) {
        const r = rad(a), dx = Math.cos(r), dy = Math.sin(r);
        const x1 = C[0] + dx * 128, y1 = C[1] + dy * 100, x2 = C[0] + dx * 180, y2 = C[1] + dy * 140;
        ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.strokeStyle = 'rgba(140,78,10,.30)'; ctx.lineWidth = 1.8; ctx.stroke();
        ctx.beginPath(); ctx.moveTo(C[0] + dx * 86, C[1] + dy * 68); ctx.lineTo(C[0] + dx * 114, C[1] + dy * 90); ctx.strokeStyle = 'rgba(70,26,22,.35)'; ctx.lineWidth = 1.6; ctx.stroke();
      }
      for (const [rr2, o] of [[.80, .10], [.66, .14], [.56, .14]]) {
        ctx.beginPath(); ctx.ellipse(C[0], C[1], 235 * rr2, 185 * rr2, 0, 0, TAU); ctx.strokeStyle = `rgba(90,40,20,${o})`; ctx.lineWidth = 1.2; ctx.stroke();
      }
      ctx.restore();
      /* центральная вена */
      ellipsePath(ctx, C[0], C[1] + 4, 28, 19, -.15); ctx.fillStyle = '#2f6fd6'; ctx.fill(); ctx.strokeStyle = '#bfdbfe'; ctx.lineWidth = 1.8; ctx.stroke();
      ellipsePath(ctx, C[0] - 5, C[1] - 1, 12, 6, -.2); ctx.fillStyle = 'rgba(191,219,254,.45)'; ctx.fill();
      ellipsePath(ctx, C[0], C[1] + 4, 36, 25, -.15); ctx.strokeStyle = 'rgba(125,211,252,.42)'; ctx.lineWidth = 1.6; ctx.stroke();
      /* подписи */
      const L = (s, y, tx, ty, col, small, sub) => {
        txt(ctx, s, 544, y, { align: 'right', size: small ? 10.5 : 11.5, color: col || '#fef3c7', w: sub ? 500 : 650 });
        if (tx) leader(ctx, 462, y + (sub ? -4 : 0), tx, ty, 'rgba(253,230,138,.5)');
      };
      L('Фиброзная капсула', 112, 482, 132);
      L('Zona glomerulosa', 152, 450, 168, '#fff3c4');
      L('→ альдостерон (минералокортикоид)', 168, 0, 0, '#fde68a', true, true);
      L('Zona fasciculata', 228, 430, 218, '#fff3c4');
      L('→ кортизол (глюкокортикоид)', 244, 0, 0, '#fde68a', true, true);
      L('Zona reticularis', 318, 436, 312, '#ffe8c2');
      L('→ андрогены (ДГЭА)', 334, 0, 0, '#fde68a', true, true);
      L('Мозговое вещество', 408, 420, 350, '#fecaca');
      L('хромаффинные клетки: адреналин, норадреналин', 424, 0, 0, '#fca5a5', true, true);
      L('Центральная вена', 512, 344, 276, '#bfdbfe');
      L('справа → НПВ · слева → левая почечная вена', 528, 0, 0, '#93c5fd', true, true);
      pill(ctx, 'glandula suprarenalis · разрез', 20, 28, { size: 11.5, color: '#fde68a' });
      txt(ctx, 'глубокие складки, гребни и борозды', 20, 58, { size: 11, color: '#fde68a' }); leader(ctx, 214, 54, 146, 118);
      /* верхний полюс почки */
      tube(ctx, makeCurve([[40, 566], [150, 544], [290, 536], [430, 546], [524, 568]], false, 12), 16, 'rgba(180,92,88,.55)', { hi: 'rgba(255,220,210,.4)' });
      txt(ctx, 'верхний полюс почки', 282, 580, { align: 'center', size: 11, color: '#fecaca' });
    }
  });
  return { sc };
})();

/* ============================================================
   СЦЕНА 8. НИЖНИЕ МОЧЕВЫЕ ПУТИ И РЕФЛЕКС МИКЦИИ
============================================================ */
const LUT = (() => {
  const W = 960, H = 640, BC = [610, 420];
  const st = { phase: 'store', vol: 120, sex: 'f', auto: true };
  const KBEAN = [[62,-110],[92,-92],[108,-50],[112,0],[106,52],[88,92],[58,110],[26,104],[8,88],[-2,72],[2,54],[16,46],[26,28],[27,4],[24,-20],[14,-34],[-2,-42],[-10,-56],[-12,-84],[2,-102],[34,-112]];
  const KID = KBEAN.map(([x, y]) => [396 + x * .52, 150 + y * .52]);
  const btnPhase = $$('#phaseSeg button'), slVol = $('#blaVol'), sexBtns = $$('#sexSeg button');
  /* статичная геометрия мини-почки, сосудов и врезки — готовим один раз */
  const kidTubs = [];
  for (let i = 0; i < 5; i++) {
    const a = rad(-130 + i * 65);
    const p1 = [396 + Math.cos(a) * 6, 150 + Math.sin(a) * 9], p2 = [396 + Math.cos(a) * 31, 150 + Math.sin(a) * 48];
    kidTubs.push(makeCurve([p1, [lerp(p1[0], p2[0], .5) + 2, lerp(p1[1], p2[1], .5)], p2], false, 6));
  }
  const hipArt = makeCurve([[226, 276], [286, 292], [352, 306]], false, 10);
  const hipVein = makeCurve([[224, 300], [286, 314], [348, 328]], false, 10);
  const FNP_R = 104;
  const FNP = makeCurve([[-FNP_R - 10, -78], [-60, -54], [-14, -26], [6, -4], [-2, 20], [-46, 50], [-FNP_R - 10, 78]], true, 10);
  const FNP_DOTS = (() => { const r = rng(3); return Array.from({ length: 12 }, () => [(r() - .5) * 8, (r() - .5) * 26 - 2]); })();
  const mictStore = `<h4>Фаза накопления (хранение)</h4><ul><li><b>Симпатика Th11–L2</b>, подчревный нерв: β₃ → расслабление детрузора; α₁ → сокращение внутреннего сфинктера.</li><li><b>Соматический срамной нерв S2–S4</b> → тонус наружного сфинктера.</li><li>Механорецепторы растяжения шлют редкие сигналы; порог рефлекса — <b>250–300 мл</b>.</li></ul>`;
  const mictVoid = `<h4>Фаза опорожнения</h4><ul><li>При <b>250–300 мл</b> механорецепторы посылают сигнал в центр <b>S2–S4</b>, мост и кору.</li><li><b>Парасимпатика, тазовые нервы (S2–S4)</b>: M₃ → сокращение детрузора.</li><li>Сфинктеры расслабляются: внутренний (снят α₁-тонус) и наружный (подавлена соматика).</li></ul>`;
  function setPhaseUI() {
    btnPhase.forEach(b => b.classList.toggle('on', b.dataset.p === st.phase));
    $('#mictInfo').innerHTML = st.phase === 'store' ? mictStore : mictVoid;
    $('#volHint').textContent = st.phase === 'store'
      ? 'Порог рефлекса микции — 250–300 мл. Растяжение стенки возбуждает механорецепторы; при пороге включится фаза опорожнения.'
      : 'Детрузор сокращается, оба сфинктера расслаблены — моча идёт по уретре. Объём уменьшается автоматически.';
    syncVol();
  }
  let lastInt = -1;
  function syncVol(force) {
    const v = Math.round(st.vol);
    if (force || v !== lastInt) { lastInt = v; $('#volVal').textContent = v + ' мл'; slVol.value = v; }
  }
  const sc = addScene({
    id: 'cLut', W, H,
    init() {
      slVol.addEventListener('input', () => {
        st.vol = +slVol.value; st.auto = true;
        const np = st.vol >= 270 ? 'void' : 'store';
        if (np !== st.phase) { st.phase = np; setPhaseUI(); } else syncVol(true);
      });
      btnPhase.forEach(b => b.addEventListener('click', () => {
        st.phase = b.dataset.p; st.auto = true;
        if (st.phase === 'void' && st.vol < 60) st.vol = 280;
        setPhaseUI();
      }));
      sexBtns.forEach(b => b.addEventListener('click', () => {
        sexBtns.forEach(x => x.classList.toggle('on', x === b)); st.sex = b.dataset.s;
        $('#sexVal').textContent = st.sex === 'f' ? 'Женская · 3–5 см' : 'Мужская · 16–22 см';
      }));
      bindHover(this, () => [
        { name: 'Свод малой чашечки (fornix)', desc: 'Здесь лежат m. levator fornicis (расширяет свод в диастолу), m. sphincter fornicis (сжимает в систолу, предотвращает пиелоренальный рефлюкс) и клетки-пейсмекеры (2–6 импульсов/мин).', test: (x, y) => Math.hypot(x - 128, y - 140) < 106 },
        { name: 'Мочеточник (ureter)', desc: '25–30 см, диаметр 4–7 мм. Части: pars abdominalis, pelvina, intramuralis. Перистальтика 2–3 см/с. Три физиологических сужения: ЛМС, перекрёст с подвздошными сосудами, косое интрамуральное впадение.', test: (x, y) => this._ure && distToCurve(x, y, this._ure) < 14 },
        { name: 'Мочевой пузырь', desc: 'Детрузор, треугольник Льето, внутренний и наружный сфинктеры. При 250–300 мл включается рефлекс микции.', test: (x, y) => (x - BC[0]) ** 2 / (200 ** 2) + (y - BC[1]) ** 2 / (100 ** 2) < 1 },
        { name: 'Уретра', desc: 'Женская: 3–5 см, прямая. Мужская: 16–22 см — предстательная (с семявыбрасывающими протоками), перепончатая, губчатая, 2 изгиба.', test: (x, y) => this._ure && distToCurve(x, y, this._ure) < 14 }
      ]);
      setPhaseUI();
    },
    paint(ctx) {
      /* фон */
      const bg = ctx.createRadialGradient(560, 420, 30, 560, 420, 520); bg.addColorStop(0, 'rgba(56,189,248,.07)'); bg.addColorStop(1, 'rgba(0,0,0,0)'); ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
      /* ===== МИНИ-ПОЧКА (статика в кэш) ===== */
      smooth(ctx, KID, true, 10);
      const kg = ctx.createRadialGradient(396, 150, 6, 396, 150, 62); kg.addColorStop(0, '#c25a56'); kg.addColorStop(.6, '#9c4044'); kg.addColorStop(1, '#6f2c37');
      ctx.fillStyle = kg; ctx.fill(); ctx.strokeStyle = 'rgba(255,214,200,.55)'; ctx.lineWidth = 1.8; ctx.stroke();
      for (let i = 0; i < 4; i++) {
        const a = rad(-120 + i * 55), c = [398, 150];
        const ax = c[0] + Math.cos(a) * 6, ay = c[1] + Math.sin(a) * 8;
        const bx = c[0] + Math.cos(a - .32) * 34, by = c[1] + Math.sin(a - .32) * 52;
        const cx2 = c[0] + Math.cos(a + .32) * 34, cy2 = c[1] + Math.sin(a + .32) * 52;
        smooth(ctx, [[ax, ay], [lerp(ax, bx, .5), lerp(ay, by, .5)], [bx, by], [lerp(bx, cx2, .5) + Math.cos(a) * 4, lerp(by, cy2, .5) + Math.sin(a) * 4], [cx2, cy2], [lerp(ax, cx2, .5), lerp(ay, cy2, .5)]], true, 8);
        ctx.fillStyle = 'rgba(244,208,192,.85)'; ctx.fill(); ctx.strokeStyle = 'rgba(110,44,52,.45)'; ctx.lineWidth = 1; ctx.stroke();
      }
      for (const c of kidTubs) tube(ctx, c, 5, '#e8cdb4');
      ellipsePath(ctx, 392, 152, 10, 22, 0); ctx.fillStyle = '#e6cdb4'; ctx.fill(); ctx.strokeStyle = 'rgba(70,38,40,.6)'; ctx.lineWidth = 1.3; ctx.stroke();
      txt(ctx, '8–12 малых чашечек · 2–3 большие', 470, 62, { size: 11.5 }); leader(ctx, 468, 70, 404, 128);
      txt(ctx, 'Лоханка', 470, 126, { size: 11.5 }); leader(ctx, 466, 130, 398, 154);
      /* ===== ПОДВЗДОШНЫЕ СОСУДЫ ===== */
      tube(ctx, hipArt, 8, 'rgba(220,38,38,.8)', { hi: 'rgba(254,202,202,.45)' });
      tube(ctx, hipVein, 8.5, 'rgba(37,99,235,.8)', { hi: 'rgba(191,219,254,.45)' });
      txt(ctx, 'подвздошные сосуды', 232, 264, { size: 10.5, color: '#cbd5e1', align: 'right' });
      /* статичные подписи */
      pill(ctx, 'Сужения мочеточника: ① ЛМС · ② подвздошные сосуды · ③ интрамурально', 462, 246, { size: 10.5, color: '#fecdd3', bg: 'rgba(8,13,26,.82)', bd: 'rgba(251,113,133,.4)' });
      txt(ctx, 'перистальтика 2–3 см/с', 332, 214, { size: 11, color: '#fde68a' });
      /* карточка-легенда свода чашечки (чисто внизу слева, без наложения на сосуды) */
      rrect(ctx, 16, 468, 356, 86, 14); ctx.fillStyle = 'rgba(8,13,26,.84)'; ctx.fill(); ctx.strokeStyle = 'rgba(148,163,184,.28)'; ctx.lineWidth = 1; ctx.stroke();
      txt(ctx, 'm. levator fornicis — расширяет свод (диастола)', 28, 486, { size: 10.8, color: '#99f6e4' });
      txt(ctx, 'm. sphincter fornicis — сжимает (систола, антирефлюкс)', 28, 504, { size: 10.8, color: '#d8b4fe' });
      txt(ctx, 'клетки-пейсмекеры — 2–6 импульсов/мин', 28, 522, { size: 10.8, color: '#fde68a' });
      txt(ctx, 'складчатый уротелий (переходный эпителий)', 28, 540, { size: 10.8, color: '#fbcfe8' });
      pill(ctx, 'Центр микции: S2–S4 → мост → кора', 944, 70, { align: 'right', size: 11.5, color: '#e0f2fe' });
      txt(ctx, 'увеличение свода', 236, 132, { size: 10, color: '#f9a8d4', align: 'left' });
      leader(ctx, 232, 140, 374, 150, 'rgba(244,114,182,.55)');
    },
    draw(ctx, t, dt) {
      /* автодренаж в фазе опорожнения */
      if (st.phase === 'void' && st.auto) {
        st.vol = Math.max(0, st.vol - dt * 75);
        if (st.vol <= 0) { st.phase = 'store'; setPhaseUI(); } else syncVol();
      }
      const voiding = st.phase === 'void';
      const w = 64 + st.vol * .17, h = 30 + st.vol * .075;
      const ny = BC[1] + h * .45;
      const ex = BC[0] - w * .70, ey = BC[1] + h * .10;
      /* кривые мочеточника и уретры перестраиваем только при заметном изменении объёма (не каждый кадр) */
      const vk = Math.round(st.vol / 8) + '|' + st.sex;
      if (this._vk !== vk || !this._ure) {
        this._ure = makeCurve([[380,152],[352,170],[308,200],[288,264],[292,330],[326,386],[390,420],[458,436],[ex,ey]], false, 14);
        if (st.sex === 'f') this._ureth = makeCurve([[BC[0],ny],[BC[0]-4,ny+44],[BC[0]+2,ny+100],[BC[0]+8,624]], false, 12);
        else this._ureth = makeCurve([[BC[0],ny],[BC[0],ny+26],[BC[0]+2,ny+42],[BC[0],ny+64],[BC[0]-16,ny+84],[BC[0]-42,ny+98],[BC[0]-54,ny+120],[BC[0]-46,ny+144],[BC[0]-42,632]], false, 14);
        this._symp = makeCurve([[946,336],[860,336],[780,348],[716,364],[BC[0] + w * .56, BC[1] - h * .66]], false, 12);
        this._para = makeCurve([[946,470],[860,486],[790,474],[BC[0] + w * .84, BC[1] + h * .06]], false, 12);
        this._pud = makeCurve([[946,604],[840,614],[744,598],[BC[0] + 28, ny + 26]], false, 12);
        this._vk = vk;
      }
      const ure = this._ure, ura = this._ureth;
      pill(ctx, voiding ? 'Фаза опорожнения · ' + Math.round(st.vol) + ' мл' : 'Фаза накопления · ' + Math.round(st.vol) + ' мл', 22, 24, { size: 12, color: voiding ? '#86efac' : '#fbcfe8', bd: voiding ? 'rgba(52,211,153,.55)' : 'rgba(244,114,182,.5)' });
      /* ===== МОЧЕТОЧНИК ===== */
      tube(ctx, ure, 18, 'rgba(50,26,32,.9)');
      tube(ctx, ure, 14.5, '#e6c8ae', { hi: 'rgba(255,240,225,.5)' });
      /* перистальтические волны (кольца сужения) */
      for (let k = 0; k < 2; k++) {
        const u = (t * .18 + k * .5) % 1;
        if (u > .04 && u < .97) {
          const p = ure.at(u), q = ure.at(Math.min(1, u + .01));
          const ang = Math.atan2(q[1] - p[1], q[0] - p[0]);
          ctx.save(); ctx.translate(p[0], p[1]); ctx.rotate(ang);
          ellipsePath(ctx, 0, 0, 5, 12.5, 0); ctx.strokeStyle = 'rgba(120,70,60,.7)'; ctx.lineWidth = 2.6; ctx.stroke(); ctx.restore();
        }
      }
      /* болюсы мочи */
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 4; i++) {
        const u = (t * .085 + i / 4) % 1, p = ure.at(u * .92 + .04);
        glow(ctx, p[0], p[1], 4.6, '#fcd34d', 12, .9);
      }
      ctx.restore();
      /* три сужения */
      const pins = [[354, 172], [290, 304], [ex - 4, ey + 10]];
      pins.forEach((p, i) => {
        const pl = (Math.sin(t * 3 + i) + 1) / 2;
        ctx.beginPath(); ctx.arc(p[0], p[1], 12 + pl * 6, 0, TAU); ctx.strokeStyle = `rgba(251,113,133,${.8 - pl * .55})`; ctx.lineWidth = 2.4; ctx.stroke();
        ctx.beginPath(); ctx.arc(p[0], p[1], 15, 0, TAU); ctx.fillStyle = 'rgba(251,113,133,.28)'; ctx.fill();
        ctx.beginPath(); ctx.arc(p[0], p[1], 11, 0, TAU); ctx.fillStyle = 'rgba(244,63,94,.95)'; ctx.fill();
        txt(ctx, String(i + 1), p[0], p[1] + .5, { align: 'center', size: 12.5, w: 800, color: '#fff1f2', shadow: false });
      });
      /* ===== МОЧЕВОЙ ПУЗЫРЬ (гладкий эллипс — без crSample в draw) ===== */
      const bcy = BC[1] - h * .275, brx = w * .92, bry = h * .725;
      /* пульсация детрузора при опорожнении */
      const con = voiding ? .94 + .05 * Math.sin(t * 9) : 1;
      ctx.save(); ctx.translate(BC[0], BC[1] + h * .2); ctx.scale(1, con); ctx.translate(-BC[0], -(BC[1] + h * .2));
      ellipsePath(ctx, BC[0], bcy, brx, bry, 0);
      const bgd = ctx.createLinearGradient(0, BC[1] - h, 0, BC[1] + h); bgd.addColorStop(0, 'rgba(120,60,70,.55)'); bgd.addColorStop(1, 'rgba(60,28,40,.65)');
      ctx.fillStyle = bgd; ctx.fill();
      /* жидкость */
      ctx.save(); ellipsePath(ctx, BC[0], bcy, brx, bry, 0); ctx.clip();
      const top = BC[1] + h * .45 - 1.45 * h * (st.vol / 600);
      const lg = ctx.createLinearGradient(0, top, 0, BC[1] + h * .45); lg.addColorStop(0, 'rgba(253,224,71,.55)'); lg.addColorStop(1, 'rgba(217,119,6,.55)');
      ctx.beginPath(); ctx.moveTo(BC[0] - w - 10, top + Math.sin(t * 2.2) * 2);
      for (let x = -w - 10; x <= w + 10; x += 14) ctx.lineTo(BC[0] + x, top + Math.sin(t * 2.2 + x * .05) * 2.5);
      ctx.lineTo(BC[0] + w + 10, BC[1] + h + 10); ctx.lineTo(BC[0] - w - 10, BC[1] + h + 10); ctx.closePath(); ctx.fillStyle = lg; ctx.fill();
      ctx.restore();
      /* стенка — детрузор */
      ellipsePath(ctx, BC[0], bcy, brx, bry, 0); ctx.strokeStyle = voiding ? 'rgba(134,239,172,.32)' : 'rgba(244,114,182,.26)'; ctx.lineWidth = 12; ctx.stroke();
      ellipsePath(ctx, BC[0], bcy, brx, bry, 0); ctx.strokeStyle = voiding ? '#86efac' : '#f9a8d4'; ctx.lineWidth = 3.4; ctx.stroke();
      /* треугольник Льето */
      ctx.beginPath(); ctx.moveTo(BC[0] - w * .34, BC[1] + h * .26); ctx.lineTo(BC[0] + w * .34, BC[1] + h * .26); ctx.lineTo(BC[0], BC[1] + h * .45); ctx.closePath();
      ctx.fillStyle = 'rgba(255,255,255,.08)'; ctx.fill(); ctx.strokeStyle = 'rgba(255,255,255,.28)'; ctx.lineWidth = 1.2; ctx.stroke();
      for (const s of [-1, 1]) { ctx.beginPath(); ctx.arc(BC[0] + s * w * .30, BC[1] + h * .27, 3.4, 0, TAU); ctx.fillStyle = '#fde68a'; ctx.fill(); }
      /* сфинктеры */
      const spCol = voiding ? 'rgba(148,163,184,.45)' : '#f472b6';
      ctx.save(); ctx.beginPath(); ctx.ellipse(BC[0], ny + 3, 19, 7, 0, 0, TAU); ctx.strokeStyle = spCol; ctx.lineWidth = 4.5; ctx.stroke(); ctx.restore();
      const sphCol = voiding ? 'rgba(148,163,184,.45)' : '#5eead4';
      ctx.save(); ctx.beginPath(); ctx.ellipse(BC[0], ny + 26, 17, 8, 0, 0, TAU); ctx.strokeStyle = sphCol; ctx.lineWidth = 5; ctx.stroke();
      for (let i = -2; i <= 2; i++) { ctx.beginPath(); ctx.moveTo(BC[0] + i * 6.5, ny + 20); ctx.lineTo(BC[0] + i * 6.5, ny + 32); ctx.strokeStyle = sphCol; ctx.lineWidth = 1.4; ctx.stroke(); }
      ctx.restore();
      ctx.restore();
      pill(ctx, 'Детрузор (m. detrusor)', BC[0], BC[1] - h - 18, { align: 'center', size: 11, color: voiding ? '#bbf7d0' : '#fbcfe8', bg: 'rgba(8,13,26,.82)', bd: voiding ? 'rgba(52,211,153,.45)' : 'rgba(244,114,182,.45)' });
      txt(ctx, 'треугольник Льето', BC[0] + w * .40 + 8, BC[1] + h * .3, { size: 10.5, color: '#e2e8f0' });
      /* ===== УРЕТРА ===== */
      if (st.sex === 'm') {
        tube(ctx, ura, 17, 'rgba(50,26,32,.9)');
        tube(ctx, ura, 13, '#e6c8ae', { hi: 'rgba(255,240,225,.5)' });
        ellipsePath(ctx, BC[0], ny + 13, 15, 17, 0); ctx.fillStyle = '#e6c8ae'; ctx.fill(); ctx.strokeStyle = 'rgba(70,38,40,.6)'; ctx.lineWidth = 1.4; ctx.stroke();
      } else {
        tube(ctx, ura, 15, 'rgba(50,26,32,.9)');
        tube(ctx, ura, 11, '#e6c8ae', { hi: 'rgba(255,240,225,.5)' });
      }
      /* струя мочи */
      if (voiding) {
        ctx.save(); ctx.globalCompositeOperation = 'lighter';
        for (let i = 0; i < 7; i++) {
          const u = (t * .9 + i / 7) % 1, p = ura.at(u);
          glow(ctx, p[0], p[1], 4.2, '#fcd34d', 12, .9);
        }
        ctx.restore();
        const tip = ura.at(1);
        const jg = ctx.createRadialGradient(tip[0], tip[1] + 8, 2, tip[0], tip[1] + 8, 26 + 6 * Math.sin(t * 12)); jg.addColorStop(0, 'rgba(253,224,71,.5)'); jg.addColorStop(1, 'rgba(253,224,71,0)');
        ctx.fillStyle = jg; ctx.beginPath(); ctx.arc(tip[0], tip[1] + 8, 34, 0, TAU); ctx.fill();
      }
      txt(ctx, 'внутренний сфинктер', BC[0] - 26, ny + 4, { align: 'right', size: 10.5, color: '#fbcfe8' });
      leader(ctx, BC[0] - 22, ny + 4, BC[0] - 16, ny + 4, 'rgba(244,114,182,.6)');
      txt(ctx, 'наружный сфинктер', BC[0] - 26, ny + 28, { align: 'right', size: 10.5, color: '#99f6e4' });
      leader(ctx, BC[0] - 22, ny + 28, BC[0] - 16, ny + 27, 'rgba(94,234,212,.6)');
      /* ===== НЕРВНЫЕ ПУТИ ===== */
      const symp = this._symp, para = this._para, pud = this._pud;
      const drawPath = (c, col, on, dir = -1) => {
        ctx.save(); if (!on) ctx.globalAlpha = .28;
        c.stroke(ctx, 5.5, col + '33'); c.stroke(ctx, 2.2, col);
        ctx.restore();
        if (on) {
          ctx.save(); ctx.globalCompositeOperation = 'lighter';
          for (let i = 0; i < 6; i++) {
            let u = (t * .22 + i / 6) % 1; if (dir > 0) u = 1 - u;
            const p = c.at(u); glow(ctx, p[0], p[1], 3.4, col, 10, .95);
          }
          ctx.restore();
        }
      };
      drawPath(symp, '#e879f9', !voiding, -1);
      drawPath(para, '#34d399', voiding, -1);
      drawPath(pud, '#2dd4bf', !voiding, -1);
      txt(ctx, 'Симпатика Th11–L2 · n. hypogastricus', 944, 282, { align: 'right', size: 11.5, color: voiding ? '#64748b' : '#f0abfc', w: 700 });
      txt(ctx, 'β₃ — расслабление детрузора · α₁ — сокращение внутр. сфинктера', 944, 298, { align: 'right', size: 11, color: voiding ? '#64748b' : '#e9d5ff' });
      txt(ctx, 'Парасимпатика S2–S4 · тазовые нервы', 944, 514, { align: 'right', size: 11.5, color: voiding ? '#86efac' : '#64748b', w: 700 });
      txt(ctx, 'M₃ — сокращение детрузора + расслабление обоих сфинктеров', 944, 530, { align: 'right', size: 11, color: voiding ? '#bbf7d0' : '#64748b' });
      txt(ctx, 'Срамной нерв S2–S4 → наружный сфинктер', 944, 566, { align: 'right', size: 11.5, color: voiding ? '#64748b' : '#99f6e4', w: 700 });
      if (st.sex === 'f') {
        txt(ctx, 'Женская уретра: 3–5 см, прямая', 944, 606, { align: 'right', size: 11.5, color: '#fde68a' });
        leader(ctx, 730, 602, BC[0] + 8, 560);
      } else {
        txt(ctx, 'Мужская уретра: 16–22 см, 2 изгиба', 944, 596, { align: 'right', size: 11.5, color: '#fde68a', w: 700 });
        txt(ctx, 'предстательная часть (семявыбрасывающие протоки)', 944, 612, { align: 'right', size: 10.5, color: '#fef3c7' });
        txt(ctx, 'перепончатая · губчатая части', 944, 628, { align: 'right', size: 10.5, color: '#fef3c7' });
        leader(ctx, 944 - 210, 606, BC[0] + 12, ny + 18);
        leader(ctx, 944 - 150, 632, BC[0] - 34, ny + 96);
      }
      /* ===== ВРЕЗКА: СВОД ЧАШЕЧКИ ===== */
      drawFornix(ctx, 128, 140, 104, t);
    }
  });
  function drawFornix(ctx, cx, cy, r, t) {
    ctx.save();
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, TAU); ctx.clip();
    const bg = ctx.createRadialGradient(cx - 20, cy, 10, cx, cy, r); bg.addColorStop(0, '#2a1420'); bg.addColorStop(1, '#140a12'); ctx.fillStyle = bg; ctx.fillRect(cx - r, cy - r, 2 * r, 2 * r);
    /* сосочек — готовая плавная кривая FNP, локальные координаты (cx, cy) */
    ctx.save(); ctx.translate(cx, cy);
    ctx.beginPath(); ctx.moveTo(FNP.pts[0][0], FNP.pts[0][1]);
    for (let i = 1; i < FNP.pts.length; i++) ctx.lineTo(FNP.pts[i][0], FNP.pts[i][1]);
    ctx.closePath();
    const pg = ctx.createLinearGradient(-r, 0, 10, 0); pg.addColorStop(0, '#d49a8a'); pg.addColorStop(.6, '#f2c9b8'); pg.addColorStop(1, '#fbe3d6');
    ctx.fillStyle = pg; ctx.fill(); ctx.strokeStyle = 'rgba(110,50,52,.6)'; ctx.lineWidth = 1.4; ctx.stroke();
    ctx.save(); ctx.clip();
    for (let i = 0; i < 9; i++) {
      const y = -60 + i * 15;
      ctx.beginPath(); ctx.moveTo(-r, y + 6); ctx.quadraticCurveTo(-40, y - 2, 8, y * .12); ctx.strokeStyle = 'rgba(120,54,50,.3)'; ctx.lineWidth = 1.5; ctx.stroke();
    }
    for (const d of FNP_DOTS) { ctx.beginPath(); ctx.arc(-2 + d[0], d[1], 1.5, 0, TAU); ctx.fillStyle = 'rgba(70,24,30,.65)'; ctx.fill(); }
    ctx.restore();
    ctx.restore();
    /* стенка чашечки (C-образный «бокал») */
    const ox = cx + 6, oy = cy + 2;
    ctx.save(); ctx.lineCap = 'round';
    ctx.beginPath(); ctx.ellipse(ox, oy, 50, 66, 0, rad(-72), rad(72)); ctx.strokeStyle = 'rgba(30,16,22,.9)'; ctx.lineWidth = 20; ctx.stroke();
    ctx.beginPath(); ctx.ellipse(ox, oy, 50, 66, 0, rad(-72), rad(72)); ctx.strokeStyle = '#e6cdb4'; ctx.lineWidth = 14; ctx.stroke();
    ctx.beginPath(); ctx.ellipse(ox, oy, 50, 66, 0, rad(-72), rad(72)); ctx.strokeStyle = 'rgba(255,244,230,.55)'; ctx.lineWidth = 3; ctx.stroke();
    /* уротелий (внутренняя выстилка) */
    ctx.beginPath(); ctx.ellipse(ox, oy, 41, 57, 0, rad(-70), rad(70)); ctx.strokeStyle = 'rgba(244,114,182,.85)'; ctx.lineWidth = 3; ctx.setLineDash([6, 3]); ctx.stroke(); ctx.setLineDash([]);
    /* levator fornicis — верхний свод */
    const levP = .5 + .5 * Math.sin(t * 1.6);
    ctx.beginPath(); ctx.ellipse(ox, oy, 62 + levP * 3, 78 + levP * 3, 0, rad(-102), rad(-62)); ctx.strokeStyle = '#2dd4bf'; ctx.lineWidth = 7; ctx.stroke();
    ctx.beginPath(); ctx.ellipse(ox, oy, 62, 78, 0, rad(-102), rad(-62)); ctx.strokeStyle = 'rgba(153,246,228,.7)'; ctx.lineWidth = 2; ctx.stroke();
    /* sphincter fornicis — вокруг шейки чашечки */
    const sphP = .5 + .5 * Math.sin(t * 3.2);
    ctx.beginPath(); ctx.ellipse(ox, oy, 60 + sphP * 3, 76 + sphP * 3, 0, rad(-22), rad(22)); ctx.strokeStyle = '#c084fc'; ctx.lineWidth = 8; ctx.stroke();
    ctx.beginPath(); ctx.ellipse(ox, oy, 60, 76, 0, rad(-22), rad(22)); ctx.strokeStyle = 'rgba(233,213,255,.7)'; ctx.lineWidth = 2; ctx.stroke();
    /* пейсмекеры */
    for (const a of [-46, 2, 48]) {
      const px = ox + Math.cos(rad(a)) * 52, py = oy + Math.sin(rad(a)) * 68;
      const p = (Math.sin(t * 4 + a) + 1) / 2;
      ctx.beginPath(); ctx.arc(px, py, 5 + p * 4, 0, TAU); ctx.strokeStyle = `rgba(253,224,71,${.7 - p * .5})`; ctx.lineWidth = 2; ctx.stroke();
      ctx.beginPath(); ctx.arc(px, py, 8.5, 0, TAU); ctx.fillStyle = 'rgba(253,224,71,.28)'; ctx.fill();
      ctx.beginPath(); ctx.arc(px, py, 4.4, 0, TAU); ctx.fillStyle = '#fde68a'; ctx.fill();
    }
    ctx.restore();
    ctx.restore();
    /* рамка-лупа */
    ctx.save();
    ctx.beginPath(); ctx.arc(cx, cy, r + 3, 0, TAU); ctx.strokeStyle = 'rgba(244,114,182,.22)'; ctx.lineWidth = 9; ctx.stroke();
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, TAU); ctx.strokeStyle = 'rgba(244,114,182,.85)'; ctx.lineWidth = 3; ctx.stroke(); ctx.restore();
    pill(ctx, 'Свод чашечки · fornice', cx, cy - r + 18, { align: 'center', size: 11, color: '#fbcfe8' });
  }
  return { sc, st };
})();

/* ============================================================
   СЦЕНА 9. СТЕНКА МОЧЕВЫВОДЯЩИХ ПУТЕЙ
============================================================ */
const WALL = (() => {
  const W = 900, H = 520;
  const zones = [
    { name: 'Просвет: моча', desc: 'Концентрированная моча: вода, мочевина, Na⁺, K⁺, H⁺, NH₄⁺. Стенка не пропускает её назад в кровь.', test: (x, y) => y < 150 },
    { name: 'Зонтичные клетки и бляшки уроплакинов', desc: 'Крупные поверхностные клетки переходного уротелия. Белковые бляшки из уроплакинов перекрывают апикальную мембрану и делают стенку непроницаемой для концентрированной мочи. Между клетками — плотные контакты.', test: (x, y) => y >= 150 && y < 202 },
    { name: 'Промежуточные и базальные клетки уротелия', desc: 'Переходный эпителий — 3–6 слоёв клеток. При наполнении пузыря клетки меняют форму и слои «растягиваются».', test: (x, y) => y >= 202 && y < 260 },
    { name: 'Базальная мембрана и собственная пластинка', desc: 'Рыхлая соединительная ткань с капиллярами, лимфатикой и нервами; питает уротелий.', test: (x, y) => y >= 260 && y < 345 },
    { name: 'Мышечный слой: внутренний продольный', desc: 'Пучки гладких миоцитов, идущие вдоль оси органа (на срезе — округлые профили).', test: (x, y) => y >= 345 && y < 400 },
    { name: 'Мышечный слой: наружный циркулярный', desc: 'Циркулярные пучки; в нижней трети мочеточника и в пузыре появляется третий слой.', test: (x, y) => y >= 400 && y < 455 },
    { name: 'Адвентиция (сверху пузыря — сероза)', desc: 'Соединительнотканная оболочка, связывающая орган с окружающими тканями.', test: (x, y) => y >= 455 }
  ];
  /* частицы и генератор случайных чисел — готовим заранее (без Math.random в draw) */
  const parts = [], ripples = [];
  const cols = [COL.water, COL.urea, COL.salt, COL.acid, COL.k, COL.water];
  const rnd0 = rng(2026);
  for (let i = 0; i < 26; i++) parts.push({ x: 24 + rnd0() * 852, y: 26 + rnd0() * 106, vx: (rnd0() - .5) * 60, vy: 10 + rnd0() * 30, c: cols[i % cols.length], r: 2.8 + rnd0() * 1.6 });
  const FR = []; { const r = rng(77); for (let i = 0; i < 256; i++) FR.push(r()); }
  let frI = 0; const fr = () => FR[(frI++) & 255];
  const sc = addScene({
    id: 'cWall', W, H,
    init() { bindHover(this, () => zones); this._t = 0; },
    paint(ctx) {
      /* фон по слоям */
      ctx.fillStyle = 'rgba(253,224,71,.05)'; ctx.fillRect(0, 0, W, 150);
      ctx.fillStyle = 'rgba(244,114,182,.10)'; ctx.fillRect(0, 150, W, 52);
      ctx.fillStyle = 'rgba(244,114,182,.06)'; ctx.fillRect(0, 202, W, 58);
      ctx.fillStyle = 'rgba(56,189,248,.06)'; ctx.fillRect(0, 260, W, 85);
      ctx.fillStyle = 'rgba(239,68,68,.10)'; ctx.fillRect(0, 345, W, 55);
      ctx.fillStyle = 'rgba(239,68,68,.07)'; ctx.fillRect(0, 400, W, 55);
      ctx.fillStyle = 'rgba(148,163,184,.07)'; ctx.fillRect(0, 455, W, 65);
      /* зонтичные клетки */
      const centers = [128, 356, 584, 808];
      for (const cx of centers) {
        const w = 208;
        ctx.beginPath(); ctx.moveTo(cx - w / 2, 202); ctx.bezierCurveTo(cx - w / 2, 158, cx - w * .3, 148, cx, 148); ctx.bezierCurveTo(cx + w * .3, 148, cx + w / 2, 158, cx + w / 2, 202); ctx.closePath();
        const cg = ctx.createLinearGradient(0, 148, 0, 202); cg.addColorStop(0, 'rgba(251,182,206,.70)'); cg.addColorStop(1, 'rgba(190,90,130,.55)');
        ctx.fillStyle = cg; ctx.fill(); ctx.strokeStyle = 'rgba(255,214,230,.65)'; ctx.lineWidth = 1.6; ctx.stroke();
        /* ядро */
        ellipsePath(ctx, cx, 188, 26, 11, 0); ctx.fillStyle = 'rgba(120,40,80,.45)'; ctx.fill();
        /* бляшки уроплакинов */
        ctx.save(); ctx.lineCap = 'round';
        const segs = [[-72, -18], [4, 62]];
        for (const [a, b] of segs) {
          ctx.beginPath(); ctx.moveTo(cx + a, 155); ctx.quadraticCurveTo(cx + (a + b) / 2, 149, cx + b, 155);
          ctx.strokeStyle = 'rgba(45,212,191,.24)'; ctx.lineWidth = 14; ctx.stroke();
          ctx.strokeStyle = '#2dd4bf'; ctx.lineWidth = 7; ctx.stroke();
          ctx.strokeStyle = 'rgba(204,251,241,.8)'; ctx.lineWidth = 2; ctx.stroke();
        }
        ctx.restore();
      }
      /* промежуточные клетки */
      for (let i = 0; i < 7; i++) {
        const x = 40 + i * 122;
        rrect(ctx, x, 204, 112, 26, 13); ctx.fillStyle = 'rgba(236,150,178,.42)'; ctx.fill(); ctx.strokeStyle = 'rgba(255,214,230,.4)'; ctx.lineWidth = 1.2; ctx.stroke();
      }
      /* базальные */
      for (let i = 0; i < 14; i++) {
        const x = 14 + i * 62;
        rrect(ctx, x, 234, 52, 22, 10); ctx.fillStyle = 'rgba(214,120,152,.42)'; ctx.fill(); ctx.strokeStyle = 'rgba(255,214,230,.35)'; ctx.lineWidth = 1.1; ctx.stroke();
      }
      /* базальная мембрана */
      ctx.beginPath(); ctx.moveTo(0, 262); ctx.lineTo(W, 262); ctx.strokeStyle = 'rgba(255,230,240,.6)'; ctx.lineWidth = 2.4; ctx.stroke();
      /* собственная пластинка */
      const rr = rng(9);
      for (let i = 0; i < 16; i++) {
        const y = 276 + rr() * 58, x = rr() * 800;
        ctx.beginPath(); ctx.moveTo(x, y); ctx.bezierCurveTo(x + 30, y + 10, x + 50, y - 10, x + 90 + rr() * 40, y + 2); ctx.strokeStyle = 'rgba(125,211,252,.28)'; ctx.lineWidth = 1.4; ctx.stroke();
      }
      for (const [x, y] of [[240, 300], [560, 292], [740, 314]]) {
        ellipsePath(ctx, x, y, 16, 8, 0); ctx.fillStyle = 'rgba(239,68,68,.4)'; ctx.fill(); ctx.strokeStyle = 'rgba(254,202,202,.6)'; ctx.lineWidth = 1.2; ctx.stroke();
      }
      /* внутренний продольный слой — поперечные профили пучков */
      for (let i = 0; i < 20; i++) {
        const x = 26 + i * 46 + (i % 2) * 8, y = 372 + (i % 2 ? 6 : -4);
        ctx.beginPath(); ctx.arc(x, y, 15, 0, TAU); ctx.fillStyle = 'rgba(220,90,110,.5)'; ctx.fill(); ctx.strokeStyle = 'rgba(255,190,200,.5)'; ctx.lineWidth = 1.4; ctx.stroke();
        ctx.beginPath(); ctx.arc(x, y, 5, 0, TAU); ctx.fillStyle = 'rgba(255,214,220,.55)'; ctx.fill();
      }
      /* наружный циркулярный слой */
      ctx.save(); ctx.lineCap = 'round';
      for (let r = 0; r < 4; r++) {
        const y = 410 + r * 12;
        ctx.beginPath(); ctx.moveTo(0, y);
        for (let x = 0; x <= W; x += 30) ctx.lineTo(x, y + Math.sin(x * .045 + r * 1.7) * 4);
        ctx.strokeStyle = `rgba(239,100,120,${.42 - r * .05})`; ctx.lineWidth = 6; ctx.stroke();
        ctx.strokeStyle = 'rgba(255,200,210,.35)'; ctx.lineWidth = 1.6; ctx.stroke();
      }
      ctx.restore();
      /* адвентиция */
      for (let i = 0; i < 10; i++) {
        const y = 470 + rr() * 40, x = rr() * 820;
        ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 60 + rr() * 80, y + (rr() - .5) * 12); ctx.strokeStyle = 'rgba(148,163,184,.3)'; ctx.lineWidth = 1.6; ctx.stroke();
      }
      /* подписи слоёв */
      pill(ctx, 'Просвет: моча (H₂O, мочевина, Na⁺, K⁺, H⁺)', 14, 26, { size: 11, color: '#fde68a' });
      pill(ctx, 'Зонтичные клетки · бляшки уроплакинов', 886, 178, { align: 'right', size: 11, color: '#99f6e4' });
      pill(ctx, 'Промежуточные и базальные клетки', 886, 232, { align: 'right', size: 11, color: '#fbcfe8' });
      pill(ctx, 'Базальная мембрана → собственная пластинка', 886, 300, { align: 'right', size: 11, color: '#bae6fd' });
      pill(ctx, 'Внутренний продольный слой', 886, 372, { align: 'right', size: 11, color: '#fecaca' });
      pill(ctx, 'Наружный циркулярный (внизу и в пузыре — 3-й слой)', 886, 428, { align: 'right', size: 11, color: '#fecaca' });
      pill(ctx, 'Адвентиция / сероза', 886, 490, { align: 'right', size: 11, color: '#cbd5e1' });
    },
    draw(ctx, t, dt) {
      /* частицы мочи: упругий отскок от верхушек зонтичных клеток (y ≈ 148) */
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      for (const p of parts) {
        p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 60 * dt;
        if (p.x < 16) { p.x = 16; p.vx = Math.abs(p.vx) * .8; } else if (p.x > 884) { p.x = 884; p.vx = -Math.abs(p.vx) * .8; }
        const hit = 146 + Math.sin(p.x * .028) * 5;
        if (p.y + p.r >= hit && p.vy > 0) {
          if (ripples.length < 28) ripples.push({ x: p.x, y: hit + 3, t: 0 });
          p.y = hit - p.r;
          p.vy = -(20 + fr() * 30);
          p.vx = clamp(p.vx + (fr() - .5) * 70, -64, 64);
        }
        if (p.y < 10) { p.y = 10; p.vy = Math.abs(p.vy) * .6; }
        glow(ctx, p.x, p.y, p.r, p.c, 8, .95);
      }
      ctx.restore();
      /* круги отскока */
      for (let i = ripples.length - 1; i >= 0; i--) {
        const r = ripples[i]; r.t += dt; if (r.t > .6) { ripples.splice(i, 1); continue; }
        const k = r.t / .6;
        ctx.beginPath(); ctx.arc(r.x, r.y, 4 + k * 16, 0, TAU); ctx.strokeStyle = `rgba(45,212,191,${.7 - k * .65})`; ctx.lineWidth = 2; ctx.stroke();
      }
    }
  });
  return { sc };
})();

/* ============================================================
   ВРЕЗКА A. ПОЧЕЧНОЕ ТЕЛЬЦЕ
============================================================ */
const INSET1 = (() => {
  const W = 1000, H = 680, G = [338, 330], R = 203;
  const st = { mode: 'over' };
  /* капиллярные петли клубочка */
  const lobes = [];
  for (let k = 0; k < 6; k++) {
    const a = rad(k * 60 + 12), d = [Math.cos(a), Math.sin(a)], p = [-d[1], d[0]];
    const P = (r, s) => [G[0] + d[0] * r + p[0] * s, G[1] + d[1] * r + p[1] * s];
    lobes.push(makeCurve([P(12, 0), P(58, 34), P(116, 34), P(148, 8), P(126, -30), P(76, -40), P(28, -22)], true, 10));
  }
  const podos = [72, 180, 300].map(a => { const r = rad(a); return [G[0] + Math.cos(r) * 168, G[1] + Math.sin(r) * 168, a]; });
  /* ножки и отростки подоцитов — кривые готовы заранее */
  const podoTubes = [];
  for (const [px, py, a] of podos) {
    const r = rad(a);
    for (let j = -1; j <= 1; j++) {
      const b = r + j * .32;
      const b1 = [G[0] + Math.cos(b) * 116, G[1] + Math.sin(b) * 116];
      const b2 = [G[0] + Math.cos(b) * 150 + Math.cos(b + PI / 2) * 16, G[1] + Math.sin(b) * 150 + Math.sin(b + PI / 2) * 16];
      const mid = [lerp(px, b2[0], .5) + Math.cos(b + PI / 2) * 14, lerp(py, b2[1], .5) + Math.sin(b + PI / 2) * 14];
      podoTubes.push({ b, b1, c1: makeCurve([[px, py], mid, b2], false, 10), c2: makeCurve([b2, b1], false, 6) });
    }
  }
  const aff = makeCurve([[30, 490], [108, 472], [166, 450], [204, 406], [234, 374]], false, 12);
  const eff = makeCurve([[206, 384], [164, 360], [108, 338], [42, 322]], false, 12);
  const tubOut = makeCurve([[G[0] + R - 8, 330], [592, 328], [664, 330], [740, 326], [820, 324], [912, 318]], false, 12);
  const filtCurve = makeCurve([[G[0] + R - 20, 330], [592, 328], [664, 330], [740, 326], [820, 324], [912, 318]], false, 12);
  const filtCols = [COL.water, COL.salt, COL.salt, COL.glu, COL.urea, COL.water, COL.k, COL.salt, COL.acid, COL.glu];
  const sc = addScene({
    id: 'cInset1', W, H, isModal: true,
    init() {
      const rnd = rng(41);
      this.rbcs = [];
      [[0, 3], [2, 2], [4, 3]].forEach(([li, n]) => { for (let i = 0; i < n; i++) this.rbcs.push({ c: lobes[li], u: rnd(), off: rnd() * .2 }); });
      this.albs = [lobes[1], lobes[3], lobes[5], lobes[1], lobes[3]].map((c, i) => ({ c, u: rnd(), sp: .025 + rnd() * .02, dir: i % 2 ? 1 : -1 }));
      this.filt = [];
      for (let i = 0; i < 34; i++) {
        const a = rnd() * TAU, r = 142 + rnd() * 40, fx = G[0] + Math.cos(a) * r, fy = G[1] + Math.sin(a) * r * .86;
        this.filt.push({ x: fx, y: fy, x0: fx, y0: fy, st: 0, u: 0, sp: 50 + rnd() * 55, c: filtCols[i % filtCols.length], r: 2.6 + rnd() * 1.4 });
      }
      /* частицы для режима «барьер» — создаём один раз */
      const r99 = rng(99);
      this.bparts = [];
      for (let i = 0; i < 34; i++) {
        const alb = i < 6, cols = [COL.water, COL.salt, COL.glu, COL.urea, COL.k, COL.acid];
        this.bparts.push({ x: 30 + r99() * 940, y: 520 + r99() * 150, r: alb ? 7 : 3.2 + r99() * 1.6, c: alb ? COL.alb : cols[i % cols.length], vy: -(34 + r99() * 46), alb, flash: 0, rs: r99(), rs2: r99() });
      }
    },
    cacheKey() { return st.mode; },
    paint(ctx) {
      if (st.mode === 'barrier') { this.paintBarrier(ctx); return; }
      /* ===== ОБЩИЙ ВИД (статика → offscreen-кэш) ===== */
      const bg = ctx.createRadialGradient(420, 330, 40, 420, 340, 620); bg.addColorStop(0, 'rgba(56,189,248,.07)'); bg.addColorStop(1, 'rgba(0,0,0,0)'); ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
      /* мочевое пространство */
      ctx.beginPath(); ctx.arc(G[0], G[1], R - 4, 0, TAU);
      const ug = ctx.createRadialGradient(G[0] - 30, G[1] - 30, 20, G[0], G[1], R); ug.addColorStop(0, 'rgba(56,189,248,.20)'); ug.addColorStop(.7, 'rgba(30,64,120,.20)'); ug.addColorStop(1, 'rgba(15,23,42,.5)'); ctx.fillStyle = ug; ctx.fill();
      /* париетальный листок (дуга с просветом у мочевого полюса) */
      ctx.save(); ctx.lineCap = 'butt';
      ctx.beginPath(); ctx.arc(G[0], G[1], R, rad(13), rad(347)); ctx.strokeStyle = 'rgba(186,230,253,.20)'; ctx.lineWidth = 14; ctx.stroke();
      ctx.beginPath(); ctx.arc(G[0], G[1], R, rad(13), rad(347)); ctx.strokeStyle = '#bae6fd'; ctx.lineWidth = 5; ctx.stroke();
      ctx.beginPath(); ctx.arc(G[0], G[1], R + 3, rad(13), rad(347)); ctx.strokeStyle = 'rgba(255,255,255,.55)'; ctx.lineWidth = 1.2; ctx.stroke();
      ctx.beginPath(); ctx.arc(G[0], G[1], R - 6, rad(13), rad(347)); ctx.strokeStyle = 'rgba(56,189,248,.55)'; ctx.lineWidth = 1.6; ctx.stroke();
      /* ядра плоского эпителия */
      for (let a = 24; a < 340; a += 11) {
        const r = rad(a), x = G[0] + Math.cos(r) * R, y = G[1] + Math.sin(r) * R;
        ctx.save(); ctx.translate(x, y); ctx.rotate(r + PI / 2); ellipsePath(ctx, 0, 0, 6.5, 2.4, 0); ctx.fillStyle = 'rgba(30,80,140,.85)'; ctx.fill(); ctx.restore();
      }
      ctx.restore();
      /* капиллярные петли */
      for (const c of lobes) { tube(ctx, c, 23, 'rgba(127,29,29,.95)'); tube(ctx, c, 18, '#dc2626', { hi: 'rgba(254,202,202,.6)' }); }
      /* педикулы — частые гребенки на петлях */
      ctx.save(); ctx.lineCap = 'round';
      for (const c of lobes) {
        for (let i = 0; i < c.pts.length; i += 3) {
          const p = c.pts[i], q = c.pts[(i + 1) % c.pts.length];
          const dx = q[0] - p[0], dy = q[1] - p[1], l = Math.hypot(dx, dy) || 1;
          const nx = -dy / l, ny = dx / l;
          ctx.beginPath(); ctx.moveTo(p[0] + nx * 11, p[1] + ny * 11); ctx.lineTo(p[0] + nx * 22, p[1] + ny * 22); ctx.strokeStyle = 'rgba(240,171,252,.85)'; ctx.lineWidth = 3.2; ctx.stroke();
        }
      }
      ctx.restore();
      /* мезангий */
      const mp = []; for (let i = 0; i < 9; i++) { const a = i / 9 * TAU; const r = 42 + Math.sin(i * 2.3) * 9; mp.push([G[0] + Math.cos(a) * r, G[1] + Math.sin(a) * r]); }
      smooth(ctx, mp, true, 10); const mg = ctx.createRadialGradient(G[0], G[1], 4, G[0], G[1], 50); mg.addColorStop(0, 'rgba(109,40,217,.75)'); mg.addColorStop(1, 'rgba(76,29,149,.45)'); ctx.fillStyle = mg; ctx.fill(); ctx.strokeStyle = 'rgba(196,181,253,.5)'; ctx.lineWidth = 1.5; ctx.stroke();
      for (const [dx, dy, rot] of [[-14, -8, .3], [12, -12, -.4], [6, 12, .2], [-12, 12, -.2]]) {
        ellipsePath(ctx, G[0] + dx, G[1] + dy, 12, 7.5, rot); ctx.fillStyle = 'rgba(49,20,110,.85)'; ctx.fill(); ctx.strokeStyle = 'rgba(196,181,253,.55)'; ctx.lineWidth = 1.2; ctx.stroke();
        ellipsePath(ctx, G[0] + dx, G[1] + dy, 4, 2.8, rot); ctx.fillStyle = 'rgba(221,214,254,.7)'; ctx.fill();
      }
      /* подоциты */
      for (const pt of podoTubes) {
        tube(ctx, pt.c1, 8.5, 'rgba(192,132,252,.88)', { hi: 'rgba(245,208,254,.6)' });
        tube(ctx, pt.c2, 5.5, 'rgba(232,121,249,.85)');
      }
      for (const pt of podoTubes) {
        ctx.save(); ctx.translate(pt.b1[0], pt.b1[1]); ctx.rotate(pt.b + PI / 2); rrect(ctx, -8, -12, 16, 24, 6); ctx.fillStyle = 'rgba(240,171,252,.85)'; ctx.fill(); ctx.restore();
      }
      for (const [px, py] of podos) {
        ctx.beginPath(); ctx.arc(px, py, 23, 0, TAU);
        const pg = ctx.createRadialGradient(px - 7, py - 7, 3, px, py, 24); pg.addColorStop(0, '#f5d0fe'); pg.addColorStop(.6, '#d8b4fe'); pg.addColorStop(1, '#9333ea'); ctx.fillStyle = pg; ctx.fill(); ctx.strokeStyle = 'rgba(255,240,255,.7)'; ctx.lineWidth = 1.8; ctx.stroke();
        ellipsePath(ctx, px + 2, py + 1, 10, 8, .3); ctx.fillStyle = 'rgba(76,29,149,.8)'; ctx.fill();
      }
      /* сосудистый полюс */
      tube(ctx, aff, 30, 'rgba(127,29,29,.95)'); tube(ctx, aff, 24, '#dc2626', { hi: 'rgba(254,202,202,.55)' });
      tube(ctx, eff, 22, 'rgba(127,29,29,.95)'); tube(ctx, eff, 16, '#ef4444', { hi: 'rgba(254,202,202,.55)' });
      txt(ctx, 'A', 84, 452, { size: 13, w: 800, align: 'center', color: '#450a0a', shadow: false });
      txt(ctx, 'E', 86, 372, { size: 13, w: 800, align: 'center', color: '#450a0a', shadow: false });
      /* проксимальный каналец от мочевого полюса */
      tube(ctx, tubOut, 58, 'rgba(58,30,32,.9)'); tube(ctx, tubOut, 52, '#e6c5a8', { hi: 'rgba(255,240,225,.45)' });
      ctx.save(); ctx.lineCap = 'butt';
      ctx.beginPath(); for (let i = 0; i <= 60; i++) { const p = tubOut.at(i / 60); i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]); } ctx.strokeStyle = 'rgba(110,60,50,.55)'; ctx.lineWidth = 20; ctx.stroke();
      ctx.restore();
      /* щёточная каёмка + границы клеток */
      ctx.save(); ctx.lineCap = 'round';
      for (let i = 0; i <= 110; i++) {
        const u = i / 110, p = tubOut.at(u), q = tubOut.at(Math.min(1, u + .01));
        const dx = q[0] - p[0], dy = q[1] - p[1], l = Math.hypot(dx, dy) || 1, nx = -dy / l, ny = dx / l;
        ctx.beginPath(); ctx.moveTo(p[0] + nx * 10, p[1] + ny * 10); ctx.lineTo(p[0] + nx * 21, p[1] + ny * 21); ctx.strokeStyle = 'rgba(255,234,212,.85)'; ctx.lineWidth = 1.7; ctx.stroke();
        ctx.beginPath(); ctx.moveTo(p[0] - nx * 10, p[1] - ny * 10); ctx.lineTo(p[0] - nx * 21, p[1] - ny * 21); ctx.strokeStyle = 'rgba(255,234,212,.85)'; ctx.lineWidth = 1.7; ctx.stroke();
        if (i % 6 === 0) {
          ctx.beginPath(); ctx.moveTo(p[0] + nx * 9, p[1] + ny * 9); ctx.lineTo(p[0] + nx * 25, p[1] + ny * 25); ctx.strokeStyle = 'rgba(90,45,40,.45)'; ctx.lineWidth = 1.6; ctx.stroke();
          ctx.beginPath(); ctx.moveTo(p[0] - nx * 9, p[1] - ny * 9); ctx.lineTo(p[0] - nx * 25, p[1] - ny * 25); ctx.strokeStyle = 'rgba(90,45,40,.45)'; ctx.lineWidth = 1.6; ctx.stroke();
          ellipsePath(ctx, p[0] + nx * 16, p[1] + ny * 16, 5.5, 4, Math.atan2(dy, dx)); ctx.fillStyle = 'rgba(90,45,40,.55)'; ctx.fill();
          ellipsePath(ctx, p[0] - nx * 16, p[1] - ny * 16, 5.5, 4, Math.atan2(dy, dx)); ctx.fillStyle = 'rgba(90,45,40,.55)'; ctx.fill();
        }
      }
      ctx.restore();
      /* ===== ПОДПИСИ ===== */
      const Wt = '#f1f5f9';
      const block = (lines, x, y, col, startX, ty) => {
        lines.forEach((s, i) => txt(ctx, s, x, y + i * 17, { size: 11.5, color: col || '#cbd5e1', w: 600 }));
        if (startX !== undefined) leader(ctx, startX, y + 6, ty[0], ty[1]);
      };
      block(['Париетальный листок: плоский эпителий', 'на базальной мембране 1,5 мкм'], 40, 42, '#e0f2fe', 350, [346, 136]);
      block(['Мочевое пространство (ультрафильтрат)'], 40, 86, '#7dd3fc', 250, [428, 178]);
      block(['Подоциты: тело «парит» в мочевом пространстве,', 'цитотрабекулы → ножки-педикулы, гликокаликс'], 588, 42, '#f5d0fe', 580, [462, 232]);
      block(['Щелевая диафрагма 25–40 нм: нефрин, подоцин, CD2AP, P-кадгерин'], 588, 90, '#f5d0fe', 580, [408, 286]);
      pill(ctx, 'Мочевой полюс → проксимальный каналец (S1)', 720, 278, { align: 'center', size: 11, color: '#fde2cf' });
      leader(ctx, 600, 290, 556, 320);
      block(['Мезангий: сокращается под действием ангиотензина II и вазопрессина,', 'расслабляется под ПНУП и NO; фагоцитоз застрявших белков'], 588, 556, '#ddd6fe');
      leader(ctx, 580, 562, 356, 366);
      block(['Эндотелий клубочка: фенестры 70–100 нм без диафрагм;', 'гликокаликс: сиалопротеины и гиалуронан'], 588, 606, '#fecaca');
      leader(ctx, 580, 612, 432, 398);
      block(['Сосудистый полюс: vas afferens (шире) → клубочек → vas efferens (уже).', 'Между артериолами — ЮГ-аппарат: клетки Гурмах и плотное пятно.'], 16, 572, '#fecaca', 330, [138, 452]);
      pill(ctx, 'A — vas afferens', 84, 520, { size: 10.5, color: '#fecaca' });
      pill(ctx, 'E — vas efferens', 84, 300, { size: 10.5, color: '#fecaca' });
    },
    draw(ctx, t, dt) {
      if (st.mode === 'barrier') { this.drawBarrier(ctx, t, dt); return; }
      /* частицы: RBC и альбумин внутри петель + ультрафильтрат */
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      for (const r of this.rbcs) { const u = (r.u + t * .07) % 1, p = r.c.at(u); glow(ctx, p[0], p[1], 5, COL.rbc, 10, .95); }
      for (const a of this.albs) { const u = ((a.u + t * a.sp * a.dir) % 1 + 1) % 1, p = a.c.at(u); glow(ctx, p[0], p[1], 3.6, COL.alb, 10, .95); }
      for (const f of this.filt) {
        if (f.st === 0) {
          const dx = G[0] + R - 20 - f.x, dy = 330 - f.y, d = Math.hypot(dx, dy) || 1;
          const step = f.sp * dt;
          if (d <= step + .5) { f.x = G[0] + R - 20; f.y = 330; f.st = 1; f.u = 0; }
          else { f.x += dx / d * step; f.y += dy / d * step; }
        } else {
          f.u += f.sp * dt / 320;
          if (f.u >= 1) { f.x = f.x0; f.y = f.y0; f.st = 0; f.u = 0; }
          else { const p = filtCurve.at(f.u); f.x = p[0]; f.y = p[1] + Math.sin(f.u * 40 + f.r * 9) * 5; }
        }
        glow(ctx, f.x, f.y, f.r, f.c, 9, .95);
      }
      ctx.restore();
    },
    paintBarrier(ctx) {
      /* 1. просвет капилляра */
      const cg = ctx.createLinearGradient(0, 500, 0, H); cg.addColorStop(0, 'rgba(127,29,29,.72)'); cg.addColorStop(1, 'rgba(60,12,20,.85)'); ctx.fillStyle = cg; ctx.fillRect(0, 500, W, H - 500);
      /* 2. эндотелий с фенестрами */
      ctx.fillStyle = 'rgba(196,181,253,.62)'; ctx.fillRect(0, 438, W, 62);
      for (let i = 0; i < 20; i++) { ellipsePath(ctx, 28 + i * 52, 469, 19, 18, 0); ctx.fillStyle = 'rgba(50,14,28,.92)'; ctx.fill(); }
      ctx.fillStyle = 'rgba(255,255,255,.14)'; ctx.fillRect(0, 438, W, 3);
      /* 3. гликокаликс (слой; щёточки анимируются в draw) */
      ctx.fillStyle = 'rgba(45,212,191,.16)'; ctx.fillRect(0, 412, W, 26);
      /* 4. ГБМ */
      ctx.fillStyle = 'rgba(255,214,224,.32)'; ctx.fillRect(0, 388, W, 24);   // rara interna
      ctx.fillStyle = 'rgba(124,63,94,.85)'; ctx.fillRect(0, 342, W, 46);      // densa
      ctx.save(); ctx.lineWidth = 1.4;
      for (let x = -50; x < W + 50; x += 12) {
        ctx.beginPath(); ctx.moveTo(x, 344); ctx.lineTo(x + 30, 386); ctx.strokeStyle = 'rgba(236,180,200,.5)'; ctx.stroke();
        ctx.beginPath(); ctx.moveTo(x + 30, 344); ctx.lineTo(x, 386); ctx.strokeStyle = 'rgba(236,180,200,.5)'; ctx.stroke();
      }
      for (const y of [342, 388, 412, 438, 500]) { ctx.fillStyle = 'rgba(255,255,255,.16)'; ctx.fillRect(0, y - 1, W, 2); }
      ctx.restore();
      ctx.fillStyle = 'rgba(255,214,224,.32)'; ctx.fillRect(0, 318, W, 24);   // rara externa
      for (let i = 0; i < 40; i++) { ctx.beginPath(); ctx.arc(20 + i * 25, 330, 3.2, 0, TAU); ctx.fillStyle = 'rgba(96,165,250,.85)'; ctx.fill(); }
      /* 5. педикулы и щелевые диафрагмы */
      ctx.fillStyle = 'rgba(20,10,26,.9)'; ctx.fillRect(0, 214, W, 104);
      const finger = (x, w, up) => {
        const y0 = up ? 214 : 318, dir = up ? 1 : -1;
        rrect(ctx, x, up ? 214 : 318 - 88, w, 88, 16);
        const g = ctx.createLinearGradient(0, 214, 0, 318); g.addColorStop(0, '#f0abfc'); g.addColorStop(.5, '#c084fc'); g.addColorStop(1, '#a855f7');
        ctx.fillStyle = g; ctx.fill(); ctx.strokeStyle = 'rgba(250,232,255,.6)'; ctx.lineWidth = 1.5; ctx.stroke();
      };
      for (let k = 0; k < 18; k++) { finger(k * 60 - 22, 50, false); finger(k * 60 + 4, 46, true); }
      /* щелевые диафрагмы поперёк щелей */
      for (let k = 0; k < 17; k++) {
        const x = k * 60 + 29;
        ctx.beginPath(); ctx.moveTo(x - 0.5, 296); ctx.lineTo(x - 0.5, 312); ctx.strokeStyle = 'rgba(125,211,252,.28)'; ctx.lineWidth = 8; ctx.stroke();
        ctx.beginPath(); ctx.moveTo(x - 0.5, 296); ctx.lineTo(x - 0.5, 312); ctx.strokeStyle = '#7dd3fc'; ctx.lineWidth = 3; ctx.stroke();
        for (const y of [300, 308]) { ctx.beginPath(); ctx.arc(x, y, 2.2, 0, TAU); ctx.fillStyle = '#e0f2fe'; ctx.fill(); }
      }
      /* 6. мочевое пространство */
      const ug = ctx.createLinearGradient(0, 0, 0, 214); ug.addColorStop(0, 'rgba(56,189,248,.16)'); ug.addColorStop(1, 'rgba(56,189,248,.05)'); ctx.fillStyle = ug; ctx.fillRect(0, 0, W, 214);
      /* подписи слоёв */
      pill(ctx, 'Просвет капилляра · 50–60 мм рт. ст.', 18, 530, { size: 11.5, color: '#fecaca' });
      pill(ctx, 'RBC — не проходят · альбумин (≈69 кДа) — отражается', 18, 558, { size: 11, color: '#ddd6fe' });
      pill(ctx, 'Эндотелий: фенестры 70–100 нм без диафрагм', 982, 469, { align: 'right', size: 11.5, color: '#ddd6fe' });
      pill(ctx, 'Гликокаликс: сиалопротеины + гиалуронан', 982, 425, { align: 'right', size: 11, color: '#99f6e4' });
      pill(ctx, 'Lamina rara interna', 18, 400, { size: 11, color: '#ffe4ec' }); leader(ctx, 150, 406, 350, 400);
      pill(ctx, 'Lamina densa: коллаген IV, нидоген, перлекан · сито 65–70 кДа', 18, 365, { size: 11, color: '#ffe4ec' });
      pill(ctx, 'Lamina rara externa: гепарансульфат, ламинин — заряд', 982, 330, { align: 'right', size: 11, color: '#bfdbfe' });
      pill(ctx, 'Педикулы (ножки) подоцитов', 18, 236, { size: 11, color: '#f5d0fe' });
      pill(ctx, 'Щелевая диафрагма 25–40 нм: нефрин, подоцин, CD2AP, P-кадгерин', 982, 296, { align: 'right', size: 11, color: '#bae6fd' });
      pill(ctx, 'Первичная моча: H₂O · Na⁺/Cl⁻ · глюкоза · мочевина · K⁺', 18, 36, { size: 11.5, color: '#bae6fd' });
      txt(ctx, 'Фильтрация: из капилляра (внизу) → через барьер → в мочевое пространство (вверху)', 18, 66, { size: 11, color: '#94a3b8' });
    },
    drawBarrier(ctx, t, dt) {
      /* эритроциты в просвете капилляра */
      for (let i = 0; i < 6; i++) {
        const x = ((t * 34 + i * 176) % 1060) - 30, y = 610 + (i % 2) * 30;
        ctx.save(); ctx.translate(x, y); ctx.scale(1, .62 + .05 * Math.sin(t * 2 + i));
        ctx.beginPath(); ctx.arc(0, 0, 26, 0, TAU); ctx.fillStyle = 'rgba(220,38,38,.85)'; ctx.fill(); ctx.strokeStyle = 'rgba(254,202,202,.55)'; ctx.lineWidth = 2; ctx.stroke();
        ctx.beginPath(); ctx.arc(0, 0, 12, 0, TAU); ctx.fillStyle = 'rgba(120,20,24,.7)'; ctx.fill(); ctx.restore();
      }
      /* гликокаликс: колеблющиеся щёточки */
      ctx.save(); ctx.lineCap = 'round';
      for (let x = 6; x < W; x += 9) { ctx.beginPath(); ctx.moveTo(x, 438); ctx.quadraticCurveTo(x + 4 * Math.sin(x * .3 + t * 1.2), 425, x + 2 * Math.sin(x * .5), 412); ctx.strokeStyle = 'rgba(94,234,212,.65)'; ctx.lineWidth = 1.6; ctx.stroke(); }
      ctx.restore();
      /* частицы */
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      for (const p of this.bparts) {
        p.y += p.vy * dt; p.x += Math.sin(t * 2 + p.r * 5) * 14 * dt;
        if (p.alb) {
          if (p.y < 504) { p.y = 504; p.vy = Math.abs(p.vy) * .9; p.flash = 1; }
          if (p.y > 670) p.vy = -Math.abs(p.vy);
        } else {
          if (p.y > 214 && p.y < 320) {
            const gx = 33 + Math.round((p.x - 33) / 60) * 60;
            p.x += (gx - p.x) * Math.min(1, dt * 14);
          }
          if (p.y < -8) { p.y = 660 + p.rs * 20; p.x = 30 + p.rs2 * 940; p.vy = -(40 + p.rs * 46); }
        }
        if (p.flash > 0) { p.flash = Math.max(0, p.flash - dt * 2.4); ctx.beginPath(); ctx.arc(p.x, p.y, p.r + 8 + (1 - p.flash) * 14, 0, TAU); ctx.strokeStyle = `rgba(167,139,250,${p.flash * .8})`; ctx.lineWidth = 2; ctx.stroke(); }
        glow(ctx, p.x, p.y, p.r, p.c, 10, .95);
      }
      ctx.restore();
    }
  });
  return { sc, st };
})();

/* ============================================================
   ВРЕЗКА B. СЕГМЕНТЫ КАНАЛЬЦА
============================================================ */
const SEG2 = [
  { id: 'pt', x0: 18, x1: 248, thick: 68, cw: 29, type: 'tall', tab: 'S1–S3', name: 'Проксимальный каналец S1–S3', t1: '#f3d2b8', t2: '#cf9a73', brush: true,
    ap: ['SGLT1/2 · NHE3 · AQP1', 'мегалин/кубилин · клаудин-2'], ba: ['Na⁺/K⁺-АТФаза', 'базальный лабиринт · митохондрии'], flux: ['salt', 'glu', 'salt', 'water', 'salt'],
    info: '<h4>Проксимальный каналец (S1–S3)</h4><ul><li>Высокие кубические клетки с <b>плотной щёточной каёмкой ×30–40</b> (микроворсинки).</li><li>Апикально: <b>SGLT1/SGLT2</b> (глюкоза + Na⁺), <b>NHE3</b> (Na⁺/H⁺), <b>AQP1</b> (вода), <b>мегалин/кубилин</b> (рецепторный эндоцитоз белков).</li><li><b>Клаудин-2</b> — «текучий» плотный контакт: обратная утечка Na⁺ и воды, изоосмотическая реабсорбция.</li><li>Базально: глубокий <b>базальный лабиринт</b> с множеством митохондрий и <b>Na⁺/K⁺-АТФазой</b> — энергия для реабсорбции ≈65–70 % Na⁺ и воды.</li></ul>' },
  { id: 'tdl', x0: 248, x1: 358, thick: 15, cw: 38, type: 'squamous', tab: 'Тонк. нисх.', name: 'Тонкое нисходящее колено', t1: '#dcebf7', t2: '#a9c6e0',
    ap: ['AQP1'], ba: ['H₂O проходит'], flux: ['water', 'water', 'water'],
    info: '<h4>Тонкое нисходящее колено петли Генле</h4><ul><li>Плоский (сквамозный) эпителий, тонкая стенка.</li><li>Плотно усеяно <b>AQP1</b>: вода свободно уходит в гиперосмолярный интерстиций мозга.</li><li>Проницаемость для NaCl низкая → жидкость концентрируется к вершине петли.</li></ul>' },
  { id: 'tal', x0: 358, x1: 478, thick: 15, cw: 38, type: 'squamous', tab: 'Тонк. восх.', name: 'Тонкое восходящее колено', t1: '#dcebf7', t2: '#a9c6e0',
    ap: ['ClC-Ka'], ba: ['H₂O не проходит'], flux: ['salt', 'salt', 'salt'],
    info: '<h4>Тонкое восходящее колено петли Генле</h4><ul><li>Плоский эпителий, но <b>водонепроницаем</b>: AQP1 отсутствует.</li><li>Пассивная реабсорбция NaCl через <b>ClC-Ka</b> (хлорный канал) и парацеллюлярно.</li><li>Разбавление мочи начинается уже здесь; интерстиций мозга остаётся гиперосмолярным.</li></ul>' },
  { id: 'thal', x0: 478, x1: 638, thick: 46, cw: 27, type: 'cub', tab: 'Толст. восх.', name: 'Толстое восходящее колено', t1: '#ecc9b4', t2: '#c48f73', thp: true,
    ap: ['NKCC2 · ROMK → +10 мВ', 'клаудины-16/19 (Ca²⁺, Mg²⁺)'], ba: ['Na⁺/K⁺-АТФаза', 'белок Тамма–Хорсфалла'], flux: ['salt', 'salt', 'salt', 'k'],
    info: '<h4>Толстое восходящее колено</h4><ul><li>Кубические клетки <b>без щёточной каёмки</b>, водонепроницаемы.</li><li>Апикально: <b>NKCC2</b> (Na⁺/K⁺/2Cl⁻) и <b>ROMK</b> — обратный ток K⁺ создаёт просвет-положительный потенциал <b>+10 мВ</b>.</li><li><b>Клаудины-16 и -19</b> открывают парацеллюлярный путь для Ca²⁺ и Mg²⁺ (мутации → семейная гипомагниемия с гиперкальциурией).</li><li><b>Белок Тамма–Хорсфалла (уромодулин)</b> — нити в просвете; точка действия петлевых диуретиков (фуросемид).</li></ul>' },
  { id: 'dct', x0: 638, x1: 778, thick: 36, cw: 30, type: 'low', tab: 'Дист.', name: 'Дистальный извитой каналец', t1: '#f0d4c0', t2: '#cfa084',
    ap: ['NCC · TRPV5 (Ca²⁺)'], ba: ['PMCA · NCX1 (базально)'], flux: ['salt', 'salt', 'salt'],
    info: '<h4>Дистальный извитой каналец</h4><ul><li>Низкие кубические клетки с крупными апикальными (часто центральными) ядрами, без щёточной каёмки.</li><li>Апикально: <b>NCC</b> (Na⁺/Cl⁻-котранспортёр, тиазиды), <b>TRPV5</b> — кальциевый канал.</li><li>Базально: <b>PMCA</b> (Ca²⁺-АТФаза) и <b>NCX1</b> (Na⁺/Ca²⁺-обмен) выкачивают Ca²⁺; регуляция паратгормоном.</li></ul>' },
  { id: 'cd', x0: 778, x1: 898, thick: 42, cw: 23, type: 'mixed', tab: 'Собир.', name: 'Собирательная трубка', t1: '#f6ddc6', t2: '#d8ae8c',
    ap: ['ENaC · ROMK · AQP2'], ba: ['AQP3 / AQP4', 'главные: ENaC, AQP2', 'А: H⁺-АТФаза · В: пендрин'], flux: ['salt', 'water', 'salt', 'water'],
    info: '<h4>Собирательная трубка</h4><ul><li><b>Главные (светлые) клетки:</b> апикально <b>ENaC</b> и <b>ROMK</b>, <b>AQP2</b> (встраивается под действием вазопрессина), базально <b>AQP3/AQP4</b> — реабсорбция Na⁺ и воды (альдостерон, АДГ).</li><li><b>Вставочные клетки типа А:</b> апикально <b>H⁺-АТФаза</b> и H⁺/K⁺-АТФаза (секреция H⁺), базально <b>AE1</b> (Cl⁻/HCO₃⁻-обмен) — при ацидозе.</li><li><b>Клетки типа В:</b> зеркальное расположение транспортеров — секреция HCO₃⁻ при алкалозе.</li></ul>' },
  { id: 'imcd', x0: 898, x1: 984, thick: 30, cw: 28, type: 'imcd', tab: 'Внутр. мозг', name: 'Внутренний мозговой отдел', t1: '#e3cdbd', t2: '#b99a86',
    ap: ['UT-A1 / UT-A3', 'AQP2'], ba: ['мочевина'], flux: ['urea', 'water', 'urea'],
    info: '<h4>Внутренний мозговой отдел собирательной трубки</h4><ul><li>Низкий эпителий; под действием вазопрессина через <b>UT-A1/UT-A3</b> в интерстиций реабсорбируется мочевина — она участвует в поддержании осмотического градиента мозга.</li><li><b>AQP2</b> — реабсорбция воды в условиях максимальной антидиуреза.</li></ul>' }
];
const FLUXC = { salt: COL.salt, glu: COL.glu, water: COL.water, urea: COL.urea, k: COL.k };
const INSET2 = (() => {
  const W = 1000, H = 560, YC = 240, LH = 36;
  const st = { sel: 'pt' };
  const sc = addScene({
    id: 'cInset2', W, H, isModal: true,
    init() {
      const self = this;
      this.canvas.addEventListener('pointerdown', e => {
        const [x, y] = self.toVirtual(e);
        const s = SEG2.find(s => x >= s.x0 && x <= s.x1 && y > 100 && y < 400);
        if (s && window.__inset2Select) window.__inset2Select(s.id);
      });
      this.canvas.addEventListener('pointermove', e => {
        const [x, y] = self.toVirtual(e);
        const s = SEG2.find(s => x >= s.x0 && x <= s.x1 && y > 100 && y < 400);
        self.canvas.style.cursor = s ? 'pointer' : 'default';
        if (s) showTip(s.name, 'Кликните, чтобы выделить сегмент и увидеть все переносчики', e.clientX, e.clientY); else hideTip();
      });
      this.canvas.addEventListener('pointerleave', hideTip);
      const rnd = rng(55);
      this.flow = [];
      const cols = [COL.water, COL.salt, COL.glu, COL.urea, COL.k, COL.water, COL.acid, COL.salt];
      for (let i = 0; i < 30; i++) this.flow.push({ u: rnd(), y: YC - LH + 8 + rnd() * (LH * 2 - 16), c: cols[i % cols.length], r: 2.6 + rnd() * 1.5, sp: .075 + rnd() * .05 });
    },
    cacheKey() { return st.sel; },
    paint(ctx) {
      const g = ctx.createRadialGradient(500, 250, 40, 500, 280, 560); g.addColorStop(0, 'rgba(56,189,248,.06)'); g.addColorStop(1, 'rgba(0,0,0,0)'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      const sel = st.sel;
      /* фон-связка выбранного сегмента */
      const ss = SEG2.find(s => s.id === sel);
      ctx.save(); ctx.fillStyle = 'rgba(56,189,248,.06)'; rrect(ctx, ss.x0, 52, ss.x1 - ss.x0, 372, 22); ctx.fill(); ctx.restore();
      /* ===== СЕГМЕНТЫ: СТЕНКИ ===== */
      SEG2.forEach((s, si) => {
        const topOut = YC - LH - s.thick, botOut = YC + LH + s.thick;
        const on = s.id === sel;
        /* просвет */
        ctx.fillStyle = 'rgba(253,224,71,.07)'; ctx.fillRect(s.x0, YC - LH, s.x1 - s.x0, LH * 2);
        /* клетки */
        let x = s.x0 + 2, ci = 0;
        while (x < s.x1 - 4) {
          const w = Math.min(s.cw, s.x1 - 2 - x);
          let c1 = s.t1, c2 = s.t2, nuc = 'rgba(90,40,70,.55)';
          if (s.type === 'mixed') {
            const kind = ci % 5;
            if (kind === 2) { c1 = '#c4b5fd'; c2 = '#7c5fd6'; nuc = 'rgba(240,235,255,.75)'; }
            else if (kind === 4) { c1 = '#bfdbfe'; c2 = '#6f9bd6'; nuc = 'rgba(240,248,255,.8)'; }
          }
          /* верхняя стенка */
          rrect(ctx, x + 1, topOut + 2, w - 2, s.thick - 4, s.type === 'squamous' ? 7 : 8);
          let cg = ctx.createLinearGradient(0, topOut, 0, YC - LH); cg.addColorStop(0, c2); cg.addColorStop(1, c1); ctx.fillStyle = cg; ctx.globalAlpha = on ? 1 : .6; ctx.fill();
          ctx.strokeStyle = 'rgba(60,30,45,.42)'; ctx.lineWidth = 1.1; ctx.stroke();
          /* нижняя стенка */
          rrect(ctx, x + 1, YC + LH + 2, w - 2, s.thick - 4, s.type === 'squamous' ? 7 : 8);
          cg = ctx.createLinearGradient(0, YC + LH, 0, botOut); cg.addColorStop(0, c1); cg.addColorStop(1, c2); ctx.fillStyle = cg; ctx.fill(); ctx.stroke();
          ctx.globalAlpha = 1;
          /* ядра */
          if (s.type === 'squamous') {
            ellipsePath(ctx, x + w / 2, topOut + s.thick / 2, 11, 3.4, 0); ctx.fillStyle = nuc; ctx.fill();
            ellipsePath(ctx, x + w / 2, botOut - s.thick / 2, 11, 3.4, 0); ctx.fillStyle = nuc; ctx.fill();
          } else {
            const ny = s.thick > 40 ? topOut + s.thick * .42 : topOut + s.thick * .5;
            ellipsePath(ctx, x + w / 2, ny, Math.min(8, w * .3), s.thick > 40 ? 7 : 5.5, 0); ctx.fillStyle = nuc; ctx.fill();
            ellipsePath(ctx, x + w / 2, botOut - (ny - topOut), Math.min(8, w * .3), s.thick > 40 ? 7 : 5.5, 0); ctx.fillStyle = nuc; ctx.fill();
          }
          x += s.cw; ci++;
        }
        /* щёточная каёмка проксимального отдела */
        if (s.brush) {
          ctx.save(); ctx.lineCap = 'round';
          for (let xx = s.x0 + 3; xx < s.x1 - 2; xx += 3.2) {
            ctx.beginPath(); ctx.moveTo(xx, YC - LH); ctx.lineTo(xx + Math.sin(xx * .4) * 2, YC - LH - 15); ctx.strokeStyle = 'rgba(255,236,214,.72)'; ctx.lineWidth = 1.5; ctx.stroke();
            ctx.beginPath(); ctx.moveTo(xx, YC + LH); ctx.lineTo(xx + Math.sin(xx * .4) * 2, YC + LH + 15); ctx.strokeStyle = 'rgba(255,236,214,.72)'; ctx.lineWidth = 1.5; ctx.stroke();
          }
          ctx.restore();
        }
        /* внешняя граница сегмента + подсветка (без shadowBlur) */
        ctx.save();
        rrect(ctx, s.x0 - 1, topOut - 1, s.x1 - s.x0 + 2, botOut - topOut + 2, 10);
        ctx.strokeStyle = on ? 'rgba(125,211,252,.9)' : 'rgba(148,163,184,.25)'; ctx.lineWidth = on ? 2.4 : 1.2;
        if (on) {
          ctx.setLineDash([8, 5]);
          ctx.strokeStyle = 'rgba(56,189,248,.22)'; ctx.lineWidth = 9; ctx.stroke();
          ctx.strokeStyle = 'rgba(125,211,252,.9)'; ctx.lineWidth = 2.4;
        }
        ctx.stroke(); ctx.restore();
      });
      /* ===== ПОДПИСИ: заголовки в два яруса (шахматный порядок), без наложений ===== */
      SEG2.forEach((s, si) => {
        const cx = (s.x0 + s.x1) / 2, on = s.id === sel;
        const topOut = YC - LH - s.thick, botOut = YC + LH + s.thick;
        pill(ctx, s.tab, cx, si % 2 === 0 ? 58 : 84, { align: 'center', size: 10.5, color: on ? '#f0f9ff' : '#cbd5e1', bd: on ? 'rgba(56,189,248,.75)' : 'rgba(148,163,184,.3)', bg: on ? 'rgba(14,40,70,.92)' : 'rgba(8,13,26,.8)' });
        ctx.save(); ctx.globalAlpha = on ? 1 : .6;
        s.ap.forEach((l, i) => txt(ctx, l, cx, 106 + i * 16, { align: 'center', size: 10, color: '#e0f2fe', w: 600 }));
        s.ba.forEach((l, i) => txt(ctx, l, cx, botOut + 24 + i * 17, { align: 'center', size: 10, color: '#fde2cf', w: 600 }));
        ctx.restore();
      });
      /* указатели мембран */
      txt(ctx, 'апикальная мембрана (в просвет)', 500, 150, { align: 'center', size: 10, color: '#7dd3fc', alpha: .85 });
      txt(ctx, 'базальная мембрана (в интерстиций)', 500, 448, { align: 'center', size: 10, color: '#fde68a', alpha: .85 });
      /* легенда цветов частиц */
      const leg = [['H₂O', COL.water], ['Na⁺/Cl⁻', COL.salt], ['глюкоза', COL.glu], ['K⁺', COL.k], ['мочевина', COL.urea], ['H⁺/HCO₃⁻', COL.acid]];
      ctx.save(); ctx.font = '600 11px system-ui, sans-serif'; let lx = 250;
      for (const [s, c] of leg) { glow(ctx, lx, 506, 4, c, 8, .95); txt(ctx, s, lx + 10, 506, { size: 11, color: '#cbd5e1', w: 600 }); ctx.font = '600 11px system-ui, sans-serif'; lx += 28 + ctx.measureText(s).width + 18; }
      ctx.restore();
      txt(ctx, 'Стрелки-частицы — реабсорбция (секреция) через эпителий · частицы в просвете — ток канальцевой жидкости', 500, 532, { align: 'center', size: 10.5, color: '#94a3b8' });
    },
    draw(ctx, t) {
      const sel = st.sel;
      SEG2.forEach((s) => {
        const on = s.id === sel, topOut = YC - LH - s.thick, botOut = YC + LH + s.thick;
        /* нити уромодулина (толстое восходящее) */
        if (s.thp) {
          ctx.save(); ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(249,168,212,.8)';
          for (const off of [-14, 10]) {
            ctx.beginPath();
            for (let xx = s.x0 + 8; xx < s.x1 - 6; xx += 5) { const yy = YC + off + Math.sin(xx * .09 + t * 1.2 + off) * 6; xx === s.x0 + 8 ? ctx.moveTo(xx, yy) : ctx.lineTo(xx, yy); }
            ctx.stroke();
          }
          ctx.restore();
        }
        /* частицы транспорта через эпителий */
        ctx.save(); ctx.globalCompositeOperation = 'lighter';
        s.flux.forEach((f, fi) => {
          for (let k = 0; k < 3; k++) {
            const u = (t * .42 + k / 3 + fi * .23) % 1, up = (fi + k) % 2 === 0;
            const cx = (s.x0 + s.x1) / 2 + (fi - (s.flux.length - 1) / 2) * 12;
            const y0 = up ? YC - LH - 16 : YC + LH + 16, y1 = up ? topOut - 16 : botOut + 16;
            const yy = lerp(y0, y1, u);
            glow(ctx, cx + Math.sin(u * 9 + fi) * 3, yy, 3.4, FLUXC[f], 9, (1 - u) * (on ? 1 : .55));
          }
        });
        ctx.restore();
      });
      /* поток в просвете */
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      for (const p of this.flow) {
        const x = 18 + ((p.u + t * p.sp) % 1) * 966;
        glow(ctx, x, p.y, p.r, p.c, 8, .9);
      }
      ctx.restore();
    }
  });
  return { sc, st };
})();

/* ============================================================
   МОДАЛЬНОЕ ОКНО ВРЕЗОК
============================================================ */
let insetOpen = 0;
const INFO1 = {
  over: `<h4>Почечное тельце (150–250 мкм)</h4><ul><li><b>Сосудистый полюс:</b> vas afferens шире, входит и распадается на капиллярные петли; vas efferens уже. Рядом — ЮГ-аппарат (клетки Гурмах и плотное пятно).</li><li><b>Мочевой полюс:</b> париетальный листок резко переходит в высокий кубический эпителий проксимального канальца.</li><li><b>Париетальный листок:</b> плоский эпителий на базальной мембране 1,5 мкм.</li><li><b>Висцеральный листок — подоциты:</b> тело «парит» в мочевом пространстве, от него идут первичные цитотрабекулы и вторичные/третичные ножки-педикулы с отрицательно заряженным гликокаликсом (подокаликсин).</li><li><b>Щелевая диафрагма 25–40 нм:</b> нефрин, подоцин, CD2AP, P-кадгерин соединяют соседние педикулы.</li><li><b>ГБМ 300–350 нм, 3 слоя:</b> lamina rara interna; lamina densa (коллаген IV, нидоген, перлекан — размерное сито 65–70 кДа); lamina rara externa (гепарансульфат, ламинин — зарядовый барьер).</li><li><b>Эндотелий:</b> фенестры 70–100 нм без диафрагм, гликокаликс из сиалопротеинов и гиалуронана; давление 50–60 мм рт. ст.</li><li><b>Мезангий:</b> сокращается под ангиотензином II и вазопрессином, расслабляется под ПНУП и NO, фагоцитирует застрявшие белки.</li></ul>`,
  barrier: `<h4>Барьер фильтрации (схема, ×20000)</h4><ul><li><b>Эндотелий:</b> фенестры 70–100 нм без диафрагм; гликокаликс из сиалопротеинов и гиалуронана отталкивает анионы.</li><li><b>Lamina rara interna</b> → <b>lamina densa</b> (коллаген IV, нидоген, перлекан; сито 65–70 кДа — альбумин 69 кДа задерживается) → <b>lamina rara externa</b> (гепарансульфат и ламинин — зарядовый барьер).</li><li><b>Педикулы подоцитов</b> и <b>щелевая диафрагма 25–40 нм</b> (нефрин, подоцин, CD2AP, P-кадгерин) — последний и главный барьер для белка.</li><li>Свободно проходят H₂O, Na⁺, Cl⁻, глюкоза, мочевина, K⁺; задерживаются клетки и крупные белки.</li></ul>`
};
function updateInsetInfo() {
  if (insetOpen === 1) $('#mInfo').innerHTML = INFO1[INSET1.st.mode];
  else if (insetOpen === 2) { const s = SEG2.find(s => s.id === INSET2.st.sel); $('#mInfo').innerHTML = s.info; }
}
function openInset(n) {
  insetOpen = n;
  const modal = $('#modal');
  const c1 = $('#cInset1'), c2 = $('#cInset2');
  c1.style.display = n === 1 ? 'block' : 'none'; c2.style.display = n === 2 ? 'block' : 'none';
  $('#mEyebrow').textContent = n === 1 ? 'Врезка A · Ультраструктура клубочка' : 'Врезка B · Цитофизиология канальца';
  $('#mTitle').textContent = n === 1 ? 'Почечное тельце: фильтрационный барьер' : 'Сегменты канальца и мембранные переносчики';
  const tools = $('#mTools');
  if (n === 1) {
    tools.innerHTML = `<div class="seg" id="ins1Seg"><button data-i1="over" class="${INSET1.st.mode === 'over' ? 'on' : ''}">Общий вид</button><button data-i1="barrier" class="${INSET1.st.mode === 'barrier' ? 'on' : ''}">Барьер фильтрации (×20000)</button></div><span class="small mut">Кликните по слоям и частицам — альбумин отражается, мелкие молекулы проходят.</span>`;
    $$('#ins1Seg button').forEach(b => b.addEventListener('click', () => {
      INSET1.st.mode = b.dataset.i1; $$('#ins1Seg button').forEach(x => x.classList.toggle('on', x === b)); updateInsetInfo();
    }));
  } else {
    tools.innerHTML = `<div class="seg" id="ins2Seg">` + SEG2.map(s => `<button data-seg="${s.id}" class="${s.id === INSET2.st.sel ? 'on' : ''}">${s.tab}</button>`).join('') + `</div><span class="small mut">Кликните по сегменту на схеме или выберите вкладку.</span>`;
    $$('#ins2Seg button').forEach(b => b.addEventListener('click', () => { INSET2.st.sel = b.dataset.seg; syncInset2(); }));
  }
  modal.classList.add('open'); modal.setAttribute('aria-hidden', 'false'); document.body.classList.add('locked');
  hideTip();
  updateInsetInfo();
}
function syncInset2() {
  $$('#ins2Seg button').forEach(x => x.classList.toggle('on', x.dataset.seg === INSET2.st.sel));
  updateInsetInfo();
}
window.__inset2Select = id => { INSET2.st.sel = id; syncInset2(); };
function closeInset() {
  insetOpen = 0;
  const modal = $('#modal'); modal.classList.remove('open'); modal.setAttribute('aria-hidden', 'true'); document.body.classList.remove('locked'); hideTip();
}
$('#modal').addEventListener('click', e => { if (e.target.closest('[data-close]')) closeInset(); });
document.addEventListener('keydown', e => { if (e.key === 'Escape' && insetOpen) closeInset(); });
$$('.inset-link').forEach(b => b.addEventListener('click', () => openInset(+b.dataset.inset)));

/* ============================================================
   ВКЛАДКА 2. МОДЕЛЬ НЕФРОНА: ФИЛЬТРАЦИЯ → РЕАБСОРБЦИЯ → СЕКРЕЦИЯ
============================================================ */
const NEPH = (() => {
  const W = 1200, H = 720;
  const ctrl = { map: 95, glu: 5, adh: 50, aldo: 40, pth: 40, anp: 10, auto: true, furosemide: false, thiazide: false, gliflozin: false, damage: false, obstruction: false, infection: false, cholestasis: false, ketones: false };
  const view = { type: 'both', stage: 'all' };
  let M = null;
  const fmt = (v, d = 1) => (Number.isFinite(v) ? v : 0).toFixed(d).replace('.', ',');
  const sgn = (v, d = 1) => (v >= 0 ? '+' : '−') + Math.abs(v).toFixed(d).replace('.', ',');
  const lerpC = (a, b, k) => a.map((v, i) => Math.round(lerp(v, b[i], k)));

  function computeModel() {
    const c = ctrl, anp = c.anp / 100, o = {};
    /* --- гемодинамика и ауторегуляция --- */
    let pgc, rbfF;
    if (c.auto) {
      if (c.map >= 80) { pgc = 60 + clamp(c.map - 80, 0, 100) * .03; rbfF = c.map <= 180 ? 1 : 1.03; }
      else { const q = clamp(c.map, 10, 80) / 80; pgc = 60 * Math.pow(q, 3.0); rbfF = Math.pow(q, 1.5); }
      if (c.map > 185) pgc += (c.map - 185) * .08;
    } else { const q = c.map / 95; pgc = 60 * q; rbfF = q; }
    pgc += anp * 4; rbfF *= 1 + anp * .12;
    const pbs = 18 + (c.obstruction ? 8.5 : 0);
    const kfF = (c.damage ? .55 : 1) * (1 + anp * .06);
    const kf = (125 / 14) * kfF;
    const nfpIn = pgc - pbs - 28;
    const gfr = nfpIn > 0.6 ? clamp(kf * nfpIn, 1.5, 220) : 1.5;
    const rpf = 625 * clamp(rbfF, .12, 1.95);
    const rbf = rpf / .55;
    const ff = gfr / rpf;
    const piEff = 28 + 9.5 * (ff / .20);
    const nfpEff = 58 - pbs - piEff;
    const gfrL = gfr * 1440 / 1000;
    /* --- глюкоза: Tm + splay --- */
    const gluMg = c.glu * 18;
    const Tm = 375;
    const gluLoad = gfr * gluMg / 100;
    let gluReab;
    if (gluLoad <= .75 * Tm) gluReab = gluLoad;
    else gluReab = Tm * (1 - .25 * Math.exp(-(gluLoad - .75 * Tm) / (.25 * Tm) * 2.2));
    if (c.gliflozin) gluReab *= .45;
    gluReab = Math.min(gluReab, gluLoad);
    const gluExc = Math.max(0, gluLoad - gluReab) * 1440 / 1000;
    /* --- натрий --- */
    const filtNa = gfrL * 140;
    let naFrac = .0025 + .0045 * (1 - c.aldo / 100) + .004 * anp;
    if (c.furosemide) naFrac += .012;
    if (c.thiazide) naFrac += .005;
    if (c.gliflozin) naFrac += .002;
    naFrac = clamp(naFrac, .003, .25);
    const naExc = filtNa * naFrac;
    /* --- калий --- */
    const filtK = gfrL * 4.2;
    const kFrac = clamp(.04 + .07 * (c.aldo / 100) + (c.furosemide ? .10 : 0) + (c.thiazide ? .03 : 0), .02, .5);
    const kExc = filtK * kFrac;
    /* --- остальные компоненты --- */
    const ureaG = 25 * clamp(Math.pow(Math.max(gfr, 5) / 100, .35), .35, 1.15);
    const caExc = clamp(5.5 - 2.8 * (c.pth / 100) + (c.furosemide ? 1.1 : 0) + (c.damage ? -.3 : 0), 1.2, 8.5);
    const phosG = 0.85 + 0.9 * (c.pth / 100);
    const nh4 = Math.max(10, 45 + (c.furosemide ? 15 : 0) + (c.aldo < 25 ? 10 : 0) - (c.damage ? 8 : 0));
    const ta = 25 + (c.furosemide ? 5 : 0);
    const clExc = Math.max(40, naExc + kExc + nh4 * .7);
    const oxMg = 30 + (c.damage ? 5 : 0);
    const ph = clamp(6.6 - .95 * (c.aldo / 100) + (c.furosemide ? .45 : 0) + (c.thiazide ? .25 : 0) + .25 * anp - .15, 4.6, 7.5);
    /* --- градиент мозга и конечная моча --- */
    const maxGrad = 300 + 1000 * (c.furosemide ? .22 : 1) * (.78 + .24 * (c.adh / 100)) * (c.thiazide ? .93 : 1);
    const concCap = Math.min(maxGrad, 1350);
    let uosm = 65 + (concCap - 65) * Math.pow(c.adh / 100, 1.15);
    const osmUrea = ureaG / 60 * 1000, osmNa = 2 * naExc, osmK = 2 * kExc, osmGl = gluExc / 180 * 1000;
    const osmTotal = osmUrea + osmNa + osmK + osmGl + 100;
    const extraOsm = Math.max(0, osmTotal - 760);
    uosm *= 1 - Math.min(.45, extraOsm / 7000);
    if (c.furosemide) uosm *= .8;
    uosm = clamp(uosm, 50, 1400);
    const volL = clamp(osmTotal / uosm, .12, 14);
    const usg = clamp(1.002 + uosm * .000024, 1.002, 1.040);
    /* --- итог --- */
    Object.assign(o, { pgc, pbs, kf, nfpIn, gfr, rpf, rbf, ff, piEff, nfpEff, gfrL, filtVol: gfrL, gluMg, Tm, gluLoad, gluReab, gluExc, naFrac, naExc, filtNa, kExc, ureaG, caExc, phosG, nh4, ta, clExc, oxMg, ph, maxGrad, uosm, volL, usg, osmTotal });
    o.status = volL < .5 ? (gfr < 10 ? 'anuria' : 'oliguria') : volL > 2.5 ? 'polyuria' : 'norm';
    o.protG = c.damage ? 3.5 + 1.5 * anp : 0;
    o.hem = c.damage ? 'dysm' : (c.infection ? 'iso' : '');
    o.cortPct = 82; o.juxtaPct = 18;
    return o;
  }

  /* --- геометрия нефрона (только плавные кривые) --- */
  const joinP = arr => {
    let pts = [];
    arr.forEach((cc, i) => { const a = Array.isArray(cc) ? cc : cc.pts; pts = pts.concat(i === 0 ? a : a.slice(1)); });
    return makeCurve(pts, false, 3);
  };
  const ringPts = (cx, cy, r, turns, start, n = 22) => {
    const a = []; for (let i = 0; i <= n; i++) { const ang = start + i / n * turns * TAU; a.push([cx + Math.cos(ang) * r, cy + Math.sin(ang) * r * .86]); } return a;
  };
  const Gc = [206, 136], Gj = [252, 304];
  const arcVein = makeCurve([[22,32],[150,22],[300,28],[430,44]], false, 12);
  const arcArt = makeCurve([[22,58],[150,48],[300,54],[446,74]], false, 12);
  const intVein = makeCurve([[78,32],[76,120],[80,210],[76,300],[78,360]], false, 12);
  const intArt = makeCurve([[118,52],[114,130],[122,200],[116,300],[120,372]], false, 12);
  const vein2 = makeCurve([[566,300],[566,160],[566,64],[536,42],[480,36],[432,40]], false, 12);
  const vein2up = makeCurve([[566,108],[566,64],[536,42],[480,36],[432,40]], false, 10);
  /* кортикальный нефрон */
  const glomC = makeCurve(ringPts(Gc[0], Gc[1], 18, 1.9, PI), false, 3);
  const affC = makeCurve([[116,130],[144,128],[170,131], glomC.at(0)], false, 10);
  const effC = makeCurve([glomC.at(1),[220,128],[252,132],[284,126]], false, 8);
  const pctC = makeCurve([[226,150],[260,166],[294,182],[328,174],[350,148],[374,116],[412,102],[446,116],[452,150],[430,180],[394,194],[368,208],[356,234],[360,256]], false, 12);
  const dThinC = makeCurve([[360,256],[372,286],[386,314],[400,334]], false, 8);
  const loopHC = makeCurve([[400,334],[412,344],[424,338],[432,322]], false, 8);
  const aThinC = makeCurve([[432,322],[436,302],[440,282]], false, 6);
  const talC = makeCurve([[440,282],[452,262],[468,250],[494,242],[520,224],[544,202],[558,178],[544,154],[516,150]], false, 12);
  const dctC = makeCurve([[516,150],[500,170],[518,192],[550,194],[584,180],[616,162],[648,150]], false, 12);
  const periC = makeCurve([effC.at(1),[318,108],[360,100],[404,108],[442,124],[480,142],[516,138],[548,118],[566,110]], false, 12);
  /* юкстамедуллярный нефрон */
  const glomJ = makeCurve(ringPts(Gj[0], Gj[1], 19.5, 1.9, PI + .4), false, 3);
  const affJ = makeCurve([[118,292],[156,296],[198,292], glomJ.at(0)], false, 10);
  const effJ = makeCurve([glomJ.at(1),[304,320],[326,338]], false, 8);
  const vrDesc = makeCurve([[324,340],[344,362],[356,402],[360,470],[364,556],[376,636],[390,660]], false, 12);
  const vrHair = makeCurve([[390,660],[400,668],[410,652],[414,600]], false, 8);
  const vrAsc = makeCurve([[414,600],[420,500],[430,420],[440,360],[456,336],[478,328],[506,336],[540,334],[562,312],[566,292]], false, 12);
  const vrDesc2 = makeCurve([[336,338],[354,368],[366,420],[372,500],[378,590],[390,646]], false, 10);
  const vrAsc2 = makeCurve([[390,646],[404,650],[418,630],[426,560],[434,480],[444,410],[456,364],[470,344]], false, 10);
  const pctJ = makeCurve([[270,322],[298,342],[334,356],[372,350],[402,326],[422,302],[444,292],[460,302]], false, 12);
  const descJ = makeCurve([[460,302],[474,322],[470,360],[458,420],[450,500],[452,580],[464,650],[490,684]], false, 12);
  const loopHJ = makeCurve([[490,684],[504,696],[518,680],[526,640]], false, 8);
  const ascJ = makeCurve([[526,640],[532,560],[536,480],[542,400],[552,350],[568,314],[586,292],[600,272]], false, 12);
  const talJ = makeCurve([[600,272],[608,246],[596,222],[574,214],[554,226],[558,248],[584,254],[614,242]], false, 12);
  const dctJ = makeCurve([[614,242],[632,228],[648,224],[660,226]], false, 10);
  /* собирательная трубка и чашечка */
  const cdA = makeCurve([[660,112],[658,180],[662,248],[660,272]], false, 10);
  const cdB = makeCurve([[660,272],[658,330],[664,400],[660,472]], false, 10);
  const cdC = makeCurve([[660,472],[663,540],[659,610],[660,690]], false, 10);
  const cdAll = makeCurve([[660,112],[658,180],[662,250],[658,330],[664,420],[660,500],[662,580],[660,690]], false, 12);
  const cdSub = y => makeCurve(cdAll.pts.filter(p => p[1] >= y), false, 2);
  const conn = makeCurve([[660,692],[742,706],[840,700],[928,664],[990,604],[1030,566]], false, 12);
  /* потоки-частицы */
  const bloodC = joinP([[[116,130]], affC, glomC, effC, periC, vein2up]);
  const bloodJ = joinP([[[118,292]], affJ, glomJ, effJ, vrDesc, vrHair, vrAsc, vein2]);
  const flowC = joinP([pctC, dThinC, loopHC, aThinC, talC, dctC, cdSub(147), conn]);
  const flowJ = joinP([pctJ, descJ, loopHJ, ascJ, talJ, dctJ, cdSub(207), conn]);
  const extraFlow = joinP([cdSub(400), conn]);
  const lumenCols = [COL.water, COL.salt, COL.glu, COL.salt, COL.water, COL.k, COL.urea, COL.acid, COL.salt, COL.water, COL.glu, COL.salt];
  const FL = [[1008,572],[1012,556],[1024,548],[1056,548],[1068,556],[1072,572],[1100,620],[1112,662],[1100,690],[1040,700],[980,690],[968,662],[980,620]];

  /* транспортные частицы через эпителий */
  function flux(ctx, curve, halfW, col, side, n, t, sp, off, alpha, inward) {
    if (alpha <= .03 || n <= 0) return;
    for (let i = 0; i < n; i++) {
      const u = clamp((i + .5) / n + Math.sin(i * 3.1 + off * 9) * .035, 0, 1);
      const p = curve.at(u), q = curve.at(Math.min(1, u + .015));
      let nx = -(q[1] - p[1]), ny = (q[0] - p[0]); const l = Math.hypot(nx, ny) || 1; nx /= l; ny /= l;
      const v = (((t * sp + i * .37 + off) % 1) + 1) % 1;
      const d = side * (halfW + 2 + (inward ? 1 - v : v) * 18);
      glow(ctx, p[0] + nx * d, p[1] + ny * d, 3.1, col, 8, (inward ? v : 1 - v) * alpha);
    }
  }
  function tubule(ctx, curve, w, col, hi = 'rgba(255,244,232,.5)') {
    tube(ctx, curve, w + 5, 'rgba(20,12,22,.92)');
    tube(ctx, curve, w, col, { hi });
  }
  function hatch(ctx, curve, w, step = 4) {
    ctx.save(); ctx.lineCap = 'round';
    for (let i = 0; i < curve.pts.length; i += step) {
      const p = curve.pts[i], q = curve.pts[Math.min(curve.pts.length - 1, i + 1)];
      const dx = q[0] - p[0], dy = q[1] - p[1], l = Math.hypot(dx, dy) || 1;
      ctx.beginPath(); ctx.moveTo(p[0] - dy / l * w * .42, p[1] + dx / l * w * .42); ctx.lineTo(p[0] + dy / l * w * .42, p[1] - dx / l * w * .42);
      ctx.strokeStyle = 'rgba(92,52,44,.30)'; ctx.lineWidth = 1.2; ctx.stroke();
    }
    ctx.restore();
  }
  /* статика клубочка (в кэш); пульс рисуется в draw */
  function drawGlom(ctx, G, r, alpha) {
    if (alpha <= 0) return;
    ctx.save(); ctx.globalAlpha *= alpha;
    const g = ctx.createRadialGradient(G[0], G[1], 3, G[0], G[1], r); g.addColorStop(0, 'rgba(56,189,248,.22)'); g.addColorStop(1, 'rgba(56,189,248,.05)');
    ctx.beginPath(); ctx.arc(G[0], G[1], r, 0, TAU); ctx.fillStyle = g; ctx.fill(); ctx.strokeStyle = 'rgba(147,197,253,.7)'; ctx.lineWidth = 2.2; ctx.stroke();
    ctx.save(); ctx.lineCap = 'round';
    for (let i = 0; i < 6; i++) {
      const a = i / 6 * TAU + .3;
      const x1 = G[0] + Math.cos(a) * r * .34, y1 = G[1] + Math.sin(a) * r * .34;
      const mx = G[0] + Math.cos(a + .5) * r * .74, my = G[1] + Math.sin(a + .5) * r * .74;
      const x2 = G[0] + Math.cos(a + .95) * r * .6, y2 = G[1] + Math.sin(a + .95) * r * .6;
      ctx.beginPath(); ctx.moveTo(x1, y1); ctx.quadraticCurveTo(mx, my, x2, y2);
      ctx.strokeStyle = 'rgba(220,38,38,.88)'; ctx.lineWidth = Math.max(5, r * .22); ctx.stroke();
      ctx.strokeStyle = 'rgba(254,202,202,.5)'; ctx.lineWidth = 1.5; ctx.stroke();
    }
    ctx.restore();
  }

  /* --- частицы по трубке и сосудам --- */
  function lumenDots(ctx, flow, n, t, speed, cols, off, alpha, r = 3) {
    ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = alpha;
    for (let i = 0; i < n; i++) {
      const u = (((off + i / n + t * speed) % 1) + 1) % 1;
      const p = flow.at(u);
      glow(ctx, p[0], p[1], r, cols[i % cols.length], 8, .92);
    }
    ctx.restore();
  }
  function bloodDots(ctx, flow, n, t, speed, col, off, alpha, r = 3.2) {
    ctx.save(); ctx.globalAlpha = alpha;
    for (let i = 0; i < n; i++) {
      const u = (((off + i / n + t * speed) % 1) + 1) % 1;
      const p = flow.at(u);
      ctx.beginPath(); ctx.arc(p[0], p[1], r, 0, TAU); ctx.fillStyle = col; ctx.fill();
      ctx.beginPath(); ctx.ellipse(p[0], p[1], r * .55, r * .5, 0, 0, TAU); ctx.fillStyle = 'rgba(127,29,29,.75)'; ctx.fill();
    }
    ctx.restore();
  }
  const FLC = makeCurve(FL, true, 12);
  function drawFlaskBase(ctx) {
    ctx.save();
    ctx.beginPath(); tracePath(ctx, FLC.pts, true);
    ctx.fillStyle = 'rgba(148,163,184,.09)'; ctx.fill();
    ctx.strokeStyle = 'rgba(190,225,255,.5)'; ctx.lineWidth = 2.2; ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.lineWidth = 2.4; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(991, 592); ctx.lineTo(982, 620); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(1019, 560); ctx.lineTo(1017, 574); ctx.stroke();
    ctx.restore();
  }
  function drawFlaskLiquid(ctx, t, m) {
    const k = clamp((m.uosm - 80) / 1000, 0, 1);
    let liq = lerpC([253, 230, 138], [180, 83, 9], k);
    if (ctrl.cholestasis) liq = lerpC(liq, [146, 64, 14], .72);
    else if (ctrl.damage) liq = lerpC(liq, [190, 56, 62], .48);
    else if (ctrl.infection) liq = lerpC(liq, [226, 218, 168], .45);
    ctx.save();
    ctx.beginPath(); tracePath(ctx, FLC.pts, true); ctx.clip();
    const frac = clamp((Math.log10(Math.max(.2, m.volL)) + .55) / 1.85, .07, .96);
    const top = 702 - frac * 148;
    const g = ctx.createLinearGradient(0, top, 0, 704);
    g.addColorStop(0, `rgba(${liq[0]},${liq[1]},${liq[2]},.80)`);
    g.addColorStop(1, `rgba(${Math.max(0, liq[0] - 40)},${Math.max(0, liq[1] - 30)},${Math.max(0, liq[2] - 20)},.94)`);
    ctx.fillStyle = g; ctx.fillRect(950, top, 180, 710 - top);
    ctx.beginPath(); ctx.moveTo(950, top);
    for (let x = 950; x <= 1130; x += 6) ctx.lineTo(x, top + Math.sin(x * .09 + t * 1.8) * 2.2);
    ctx.lineTo(1130, top + 8); ctx.lineTo(950, top + 8); ctx.closePath();
    ctx.fillStyle = 'rgba(255,255,255,.20)'; ctx.fill();
    ctx.restore();
    const dp = (t * .95) % 1;
    glow(ctx, 1027, 566 + dp * 8, 2.6, '#fde68a', 8, (1 - dp) * .9);
    pill(ctx, 'Конечная моча', 1040, 458, { align: 'center', size: 12.5, bg: 'rgba(8,13,26,.85)', bd: 'rgba(251,191,36,.45)', color: '#fde68a' });
    txt(ctx, `V = ${fmt(m.volL, 1)} л/сут`, 1040, 484, { align: 'center', size: 14, w: 750, color: '#f8fafc' });
    txt(ctx, `U = ${Math.round(m.uosm)} мОсм/л · ${fmt(m.usg, 3)}`, 1040, 505, { align: 'center', size: 11.5, w: 600, color: '#cbd5e1' });
  }

  /* --- hover-зоны нефрона --- */
  function zonesNeph() {
    const v = view, zs = [];
    const showC = v.type !== 'juxta', showJ = v.type !== 'cort';
    if (showC) {
      zs.push({ name: 'Кортикальный клубочек', desc: 'Тельце в коре (~80–85 % нефронов): фильтрация по силам Старлинга, ФФ ≈ 20 %.', test: (x, y) => Math.hypot(x - Gc[0], y - Gc[1]) < 36 });
      zs.push({ name: 'Проксимальный каналец (S1–S3)', desc: 'Изоосмотическая реабсорбция 65–70 % объёма; SGLT2/SGLT1, NHE3, Na⁺/K⁺-АТФаза; секреция OAT1/OAT3, OCT2.', test: (x, y) => distToCurve(x, y, pctC) < 18 });
      zs.push({ name: 'Петля Генле (короткая)', desc: 'Тонкие колена; противоток с vasa recta создаёт градиент 300 → 1200–1400 мОсм/л.', test: (x, y) => distToCurve(x, y, dThinC) < 14 || distToCurve(x, y, loopHC) < 14 || distToCurve(x, y, aThinC) < 14 });
      zs.push({ name: 'Толстое восходящее колено', desc: 'NKCC2 (мишень фуросемида) + ROMK; разводит мочу до ~100 мОсм/л, реабсорбирует Ca²⁺/Mg²⁺.', test: (x, y) => distToCurve(x, y, talC) < 18 });
      zs.push({ name: 'Дистальный каналец', desc: 'NCC (мишень тиазидов), реабсорбция Ca²⁺ под действием ПТГ (TRPV5 → кальбиндин → NCX1).', test: (x, y) => distToCurve(x, y, dctC) < 16 });
    }
    if (showJ) {
      zs.push({ name: 'Юкстамедуллярный клубочек', desc: 'Тельце на границе коры и мозга (~15–20 %): длинная петля и vasa recta.', test: (x, y) => Math.hypot(x - Gj[0], y - Gj[1]) < 36 });
      zs.push({ name: 'Проксимальный каналец (юкста)', desc: 'Та же изоосмотическая реабсорбция 65–70 % объёма.', test: (x, y) => distToCurve(x, y, pctJ) < 18 });
      zs.push({ name: 'Длинная петля Генле', desc: 'Тонкое нисходящее (AQP1, выход воды → 1200 мОсм/л); тонкое восходящее (ClC-Ka, без воды); ТАЛ — NKCC2 (фуросемид).', test: (x, y) => distToCurve(x, y, descJ) < 14 || distToCurve(x, y, loopHJ) < 14 || distToCurve(x, y, ascJ) < 14 || distToCurve(x, y, talJ) < 18 || distToCurve(x, y, dctJ) < 16 });
      zs.push({ name: 'Vasa recta', desc: 'Противоточный обменник: уносит воду без вымывания градиента; кровь 300 → 1200 мОсм/л и обратно.', test: (x, y) => distToCurve(x, y, vrDesc) < 12 || distToCurve(x, y, vrAsc) < 12 || distToCurve(x, y, vrDesc2) < 10 || distToCurve(x, y, vrAsc2) < 10 });
    }
    zs.push({ name: 'Собирательная трубка', desc: 'Главные клетки: альдостерон → ENaC и Na⁺/K⁺-АТФаза; АДГ → V2 → цАМФ → AQP2 (AQP3/4). α/β-вставочные клетки — КЩС; рециркуляция мочевины UT-A1/A3.', test: (x, y) => distToCurve(x, y, cdA) < 16 || distToCurve(x, y, cdB) < 20 || distToCurve(x, y, cdC) < 26 });
    zs.push({ name: 'Конечная моча', desc: 'Диурез, осмолярность, удельный вес, pH — пересчитываются по модели.', test: (x, y) => x > 900 && y > 530 });
    zs.push({ name: 'Градиент мозгового вещества', desc: '300 мОсм/л в коре → 1200–1400 мОсм/л в вершине пирамиды. Фуросемид вымывает градиент.', test: (x, y) => x > 684 && x < 724 && y > 88 && y < 700 });
    return zs;
  }

  /* ============================================================
     СЦЕНА. НЕФРОН
  ============================================================ */
  addScene({
    id: 'cNephron', W, H,
    init() { bindHover(this, () => zonesNeph()); },
    cacheKey() { return view.type + '|' + view.stage + '|' + Math.round(ctrl.map / 5) + '|' + Math.round(ctrl.anp / 10) + '|' + [ctrl.auto, ctrl.furosemide, ctrl.thiazide, ctrl.gliflozin, ctrl.damage, ctrl.obstruction, ctrl.infection, ctrl.cholestasis, ctrl.ketones].map(x => x ? 1 : 0).join(''); },
    paint(ctx) {
      const c = ctrl, v = view;
      const showC = v.type !== 'juxta', showJ = v.type !== 'cort';
      const stg = v.stage;
      /* 1. фон: кора и мозговое вещество (статика в offscreen-кэш) */
      const g = ctx.createLinearGradient(0, 0, 0, 270);
      g.addColorStop(0, 'rgba(30,58,95,.26)'); g.addColorStop(1, 'rgba(30,58,95,.07)');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, 270);
      const med = ctx.createLinearGradient(0, 270, 0, H);
      med.addColorStop(0, 'rgba(56,189,248,.085)'); med.addColorStop(.24, 'rgba(129,140,248,.085)'); med.addColorStop(.48, 'rgba(192,132,252,.08)'); med.addColorStop(.7, 'rgba(244,114,182,.085)'); med.addColorStop(.87, 'rgba(251,146,60,.095)'); med.addColorStop(1, 'rgba(239,68,68,.14)');
      ctx.fillStyle = med; ctx.fillRect(0, 270, W, H - 270);
      ctx.save(); ctx.setLineDash([8, 8]); ctx.strokeStyle = 'rgba(226,232,240,.30)'; ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.moveTo(0, 270); ctx.lineTo(W, 270); ctx.stroke();
      ctx.strokeStyle = 'rgba(226,232,240,.06)';
      for (const yy of [387, 505, 622]) { ctx.beginPath(); ctx.moveTo(0, yy); ctx.lineTo(W, yy); ctx.stroke(); }
      ctx.restore();
      /* 2. сосуды */
      if (showC) {
        ctx.save(); ctx.globalAlpha = (stg === 'reab' || stg === 'sec') ? .55 : 1;
        tube(ctx, arcVein, 7, 'rgba(59,130,246,.78)', { hi: 'rgba(191,219,254,.35)' });
        tube(ctx, arcArt, 7, 'rgba(239,68,68,.80)', { hi: 'rgba(254,202,202,.35)' });
        tube(ctx, intVein, 7.4, 'rgba(59,130,246,.78)', { hi: 'rgba(191,219,254,.35)' });
        tube(ctx, intArt, 7.4, 'rgba(239,68,68,.80)', { hi: 'rgba(254,202,202,.35)' });
        const affW = clamp(7.4 + (c.anp / 100) * 2.2 - (c.auto && c.map > 130 ? (c.map - 130) / 80 * 1.8 : 0), 5.2, 10.2);
        const effW = clamp(6.6 - (c.anp / 100) * 1.6 - (c.map < 75 ? (75 - c.map) / 60 * 1.4 : 0), 4.0, 8.6);
        tube(ctx, affC, affW, 'rgba(239,68,68,.85)', { hi: 'rgba(254,202,202,.4)' });
        tube(ctx, effC, effW, 'rgba(239,68,68,.85)', { hi: 'rgba(254,202,202,.4)' });
        tube(ctx, periC, 5.6, 'rgba(239,68,68,.62)', { hi: 'rgba(254,202,202,.3)' });
        tube(ctx, vein2, 6.8, 'rgba(59,130,246,.78)', { hi: 'rgba(191,219,254,.35)' });
        ctx.restore();
      }
      /* 3. vasa recta (сплошные петли со шпилькой) */
      if (showJ) {
        ctx.save(); ctx.globalAlpha = stg === 'filt' ? .35 : .95;
        tube(ctx, vrDesc, 5.6, 'rgba(220,38,38,.76)', { hi: 'rgba(254,202,202,.3)' });
        tube(ctx, vrHair, 5.8, 'rgba(139,65,120,.82)', { hi: 'rgba(226,210,254,.3)' });
        tube(ctx, vrDesc2, 4.6, 'rgba(220,38,38,.60)', { hi: 'rgba(254,202,202,.25)' });
        tube(ctx, vrAsc, 6.2, 'rgba(59,91,200,.84)', { hi: 'rgba(191,219,254,.32)' });
        tube(ctx, vrAsc2, 5.0, 'rgba(59,91,200,.64)', { hi: 'rgba(191,219,254,.28)' });
        ctx.restore();
      }
      /* 4. канальцы и выводной проток в колбу (бесшовный контур) */
      const aTub = stg === 'filt' ? .34 : 1;
      ctx.save(); ctx.globalAlpha = aTub;
      if (showJ) {
        for (const [cv, w] of [[pctJ, 19], [descJ, 11], [loopHJ, 11], [ascJ, 11], [talJ, 16], [dctJ, 14]]) tube(ctx, cv, w + 5, 'rgba(20,12,22,.92)');
      }
      if (showC) {
        for (const [cv, w] of [[pctC, 19], [dThinC, 11], [loopHC, 11], [aThinC, 11], [talC, 16], [dctC, 14]]) tube(ctx, cv, w + 5, 'rgba(20,12,22,.92)');
      }
      for (const [cv, w] of [[cdA, 14.5], [cdB, 19.5], [cdC, 25.5], [conn, 12]]) tube(ctx, cv, w + 5, 'rgba(20,12,22,.92)');
      if (showJ) {
        tube(ctx, pctJ, 19, '#e7c0a2', { hi: 'rgba(255,244,232,.5)' });
        tube(ctx, descJ, 11, '#bfdbfe', { hi: 'rgba(255,244,232,.5)' });
        tube(ctx, loopHJ, 11, '#bfdbfe', { hi: 'rgba(255,244,232,.5)' });
        tube(ctx, ascJ, 11, '#bfdbfe', { hi: 'rgba(255,244,232,.5)' });
        tube(ctx, talJ, 16, '#d6a98e', { hi: 'rgba(255,244,232,.5)' });
        tube(ctx, dctJ, 14, '#e2b89e', { hi: 'rgba(255,244,232,.5)' });
      }
      if (showC) {
        tube(ctx, pctC, 19, '#e7c0a2', { hi: 'rgba(255,244,232,.5)' });
        tube(ctx, dThinC, 11, '#bfdbfe', { hi: 'rgba(255,244,232,.5)' });
        tube(ctx, loopHC, 11, '#bfdbfe', { hi: 'rgba(255,244,232,.5)' });
        tube(ctx, aThinC, 11, '#bfdbfe', { hi: 'rgba(255,244,232,.5)' });
        tube(ctx, talC, 16, '#d6a98e', { hi: 'rgba(255,244,232,.5)' });
        tube(ctx, dctC, 14, '#e2b89e', { hi: 'rgba(255,244,232,.5)' });
      }
      tube(ctx, cdA, 14.5, '#dcb396', { hi: 'rgba(255,244,232,.5)' }); hatch(ctx, cdA, 15);
      tube(ctx, cdB, 19.5, '#d4ab8e', { hi: 'rgba(255,244,232,.5)' }); hatch(ctx, cdB, 21);
      tube(ctx, cdC, 25.5, '#c9a084', { hi: 'rgba(255,244,232,.5)' }); hatch(ctx, cdC, 27);
      tube(ctx, conn, 11, '#c9a084', { hi: 'rgba(255,244,232,.42)' });
      ctx.restore();
      /* 5. клубочки (статика; пульс — в draw) */
      const aG = (stg === 'reab' || stg === 'sec') ? .6 : 1;
      if (showC) drawGlom(ctx, Gc, 27, aG);
      if (showJ) drawGlom(ctx, Gj, 28, aG);
      if (stg === 'sec') {
        ctx.save();
        if (showC) tube(ctx, pctC, 25, 'rgba(45,212,191,.18)');
        if (showJ) tube(ctx, pctJ, 25, 'rgba(45,212,191,.18)');
        tube(ctx, cdA, 20, 'rgba(45,212,191,.15)'); tube(ctx, cdB, 25, 'rgba(45,212,191,.11)');
        ctx.restore();
      }
      /* 9. обструкция (анатомический камень и спазм просвета) */
      if (c.obstruction) {
        const p = cdC.at(.68);
        ctx.save(); ctx.translate(p[0], p[1]);
        ellipsePath(ctx, 0, 0, 14, 10, .2); ctx.fillStyle = '#a8a29e'; ctx.fill(); ctx.strokeStyle = '#fecaca'; ctx.lineWidth = 1.8; ctx.stroke();
        ctx.beginPath(); ctx.ellipse(0, 0, 19, 13, 0, 0, TAU); ctx.strokeStyle = 'rgba(248,113,113,.75)'; ctx.lineWidth = 2.2; ctx.setLineDash([4, 3]); ctx.stroke();
        ctx.restore();
      }
      /* 10. шкала градиента */
      const barX = 694, barY = 96, barH = 592, barW = 20;
      const yyOsm = o => barY + clamp((o - 300) / 1100, 0, 1) * barH;
      ctx.save(); rrect(ctx, barX, barY, barW, barH, 10); ctx.fillStyle = 'rgba(15,23,42,.72)'; ctx.fill(); ctx.clip();
      const bg = ctx.createLinearGradient(0, barY, 0, barY + barH);
      bg.addColorStop(0, '#38bdf8'); bg.addColorStop(.27, '#818cf8'); bg.addColorStop(.55, '#f472b6'); bg.addColorStop(.82, '#fb923c'); bg.addColorStop(1, '#ef4444');
      ctx.fillStyle = bg; ctx.fillRect(barX, barY, barW, barH);
      ctx.restore();
      rrect(ctx, barX, barY, barW, barH, 10); ctx.strokeStyle = 'rgba(148,163,184,.4)'; ctx.lineWidth = 1.2; ctx.stroke();
      txt(ctx, 'мОсм/л', 704, 82, { align: 'center', size: 10.5, color: '#94a3b8' });
      const ticks = [[300, '300 · кора'], [600, '600'], [900, '900'], [1200, '1200'], [1400, '1400']];
      for (const [o, s] of ticks) {
        const y = yyOsm(o); txt(ctx, s, 722, y, { size: 10.5, color: '#cbd5e1', w: 600 });
        ctx.beginPath(); ctx.moveTo(barX + barW, y); ctx.lineTo(barX + barW + 4, y); ctx.strokeStyle = 'rgba(203,213,225,.6)'; ctx.lineWidth = 1; ctx.stroke();
      }
      txt(ctx, 'Градиент', 730, 330, { size: 10.5, color: '#94a3b8' });
      txt(ctx, 'мозгового вещества', 730, 346, { size: 10.5, color: '#94a3b8' });
      /* 11. колба: стекло (статика) */
      drawFlaskBase(ctx);
      /* 13. подписи структур */
      pill(ctx, 'КОРА · 300 мОсм/л', 14, 248, { size: 10.5, bg: 'rgba(8,13,26,.58)', bd: 'rgba(56,189,248,.35)', color: '#7dd3fc' });
      pill(ctx, 'Клубочек', 128, 88, { size: 10.5, bg: 'rgba(8,13,26,.6)', bd: 'rgba(244,114,182,.35)', color: '#fbcfe8' });
      if (showC) {
        pill(ctx, 'Проксимальный каналец (S1–S3)', 322, 76, { size: 10.5, align: 'center', bg: 'rgba(8,13,26,.6)', bd: 'rgba(148,163,184,.3)' });
        pill(ctx, 'ДКТ', 545, 122, { size: 10.5, bg: 'rgba(8,13,26,.6)', bd: 'rgba(148,163,184,.3)' });
      }
      if (showJ) txt(ctx, 'Юкстамедуллярный клубочек', 18, 338, { size: 10.5, color: '#fbcfe8', w: 650 });
      if (showC) { pill(ctx, 'Петля Генле (короткая)', 202, 420, { size: 10.5, bg: 'rgba(8,13,26,.6)', bd: 'rgba(148,163,184,.3)' }); leader(ctx, 304, 426, 400, 340); }
      pill(ctx, 'Собирательная трубка', 644, 94, { size: 10.5, align: 'right', bg: 'rgba(8,13,26,.62)', bd: 'rgba(148,163,184,.3)' });
      txt(ctx, 'CCD', 634, 220, { size: 10, color: '#e2e8f0', align: 'right' });
      txt(ctx, 'OMCD', 634, 370, { size: 10, color: '#e2e8f0', align: 'right' });
      txt(ctx, 'IMCD', 634, 520, { size: 10, color: '#e2e8f0', align: 'right' });
      txt(ctx, 'Корковые 80–85 % · Юкстамедуллярные 15–20 %', 600, 20, { size: 10.5, color: '#94a3b8', align: 'right' });
      txt(ctx, 'МОЗГОВОЕ ВЕЩЕСТВО · 300 → 1200–1400 мОсм/л', 16, 686, { size: 11, w: 750, color: '#93c5fd' });
      txt(ctx, 'Vasa recta — противоточный обменник', 16, 704, { size: 10.5, color: '#cbd5e1' });
      /* стек активных вмешательств слева от колбы без перекрытия */
      const ivs = [];
      if (c.damage) ivs.push(['Повреждение ГБМ · протеинурия', 'rgba(52,10,36,.82)', 'rgba(244,114,182,.6)', '#fbcfe8']);
      if (c.obstruction) ivs.push(['Обструкция · ↑ Pбоум', 'rgba(60,10,12,.82)', 'rgba(248,113,113,.6)', '#fecaca']);
      if (c.furosemide) ivs.push(['Фуросемид · блок NKCC2', 'rgba(60,36,8,.82)', 'rgba(251,191,36,.6)', '#fde68a']);
      if (c.thiazide) ivs.push(['Тиазид · блок NCC', 'rgba(8,34,62,.82)', 'rgba(56,189,248,.6)', '#bae6fd']);
      if (c.gliflozin) ivs.push(['Глифлозин · блок SGLT2', 'rgba(6,46,34,.82)', 'rgba(52,211,153,.6)', '#a7f3d0']);
      if (c.infection) ivs.push(['Инфекция МВП · лейкоцитурия', 'rgba(30,41,59,.88)', 'rgba(226,232,240,.55)', '#f1f5f9']);
      if (c.cholestasis) ivs.push(['Холестаз · билирубинурия', 'rgba(58,28,6,.85)', 'rgba(217,119,6,.6)', '#fcd34d']);
      ivs.slice(0, 6).forEach((iv, idx) => pill(ctx, iv[0], 736, 488 + idx * 28, { size: 10.5, bg: iv[1], bd: iv[2], color: iv[3] }));
    },
    draw(ctx, T) {
      const m = M, c = ctrl, v = view, t = T;
      const showC = v.type !== 'juxta', showJ = v.type !== 'cort';
      const stg = v.stage;
      /* пульс клубочков и рамка этапа фильтрации */
      const aG = (stg === 'reab' || stg === 'sec') ? .6 : 1;
      for (const [G, r, on] of [[Gc, 27, showC], [Gj, 28, showJ]]) {
        if (!on) continue;
        const p = (Math.sin(t * 2.4 + G[0]) + 1) / 2;
        ctx.beginPath(); ctx.arc(G[0], G[1], r + 5 + p * 5, 0, TAU); ctx.strokeStyle = `rgba(244,114,182,${(.5 - p * .4) * aG})`; ctx.lineWidth = 1.6; ctx.stroke();
        if (stg === 'filt') { ctx.save(); ctx.beginPath(); ctx.arc(G[0], G[1], 35 + Math.sin(t * 3) * 2, 0, TAU); ctx.strokeStyle = 'rgba(244,114,182,.55)'; ctx.lineWidth = 2; ctx.setLineDash([5, 5]); ctx.stroke(); ctx.restore(); }
      }
      /* кровь */
      const aB = (stg === 'reab' || stg === 'sec') ? .4 : .95;
      if (showC) bloodDots(ctx, bloodC, 9, t, .045, COL.rbc, 0, aB);
      if (showJ) bloodDots(ctx, bloodJ, 12, t, .038, COL.rbc, .3, aB);
      /* содержимое просвета */
      const aL = stg === 'filt' ? .22 : 1;
      if (showC) lumenDots(ctx, flowC, 14, t, .034, lumenCols, 0, aL);
      if (showJ) lumenDots(ctx, flowJ, 14, t, .031, lumenCols, .5, aL);
      /* трансмембранный транспорт */
      if (showC) {
        flux(ctx, pctC, 10, COL.salt, 1, 5, t, .5, 0, .9 * (stg === 'filt' ? .3 : 1));
        flux(ctx, pctC, 10, COL.glu, 1, 3, t, .45, .2, (c.gliflozin ? .3 : .95) * (stg === 'filt' ? .3 : 1));
        flux(ctx, pctC, 10, COL.water, -1, 4, t, .5, .35, .9 * (stg === 'filt' ? .3 : 1));
        flux(ctx, pctC, 10, COL.acid, 1, 3, t, .4, .55, .8 * (stg === 'filt' ? .3 : 1));
        flux(ctx, pctC, 10, COL.k, 1, 2, t, .35, .7, .8, true);
        flux(ctx, pctC, 10, '#a78bfa', -1, 2, t, .32, .82, .85, true);
        flux(ctx, pctC, 10, COL.urea, -1, 2, t, .3, .95, .75, true);
        flux(ctx, dThinC, 5.5, COL.water, 1, 2, t, .4, .1, .85);
        flux(ctx, talC, 8, COL.salt, 1, 4, t, .45, .15, (c.furosemide ? .25 : .95));
        flux(ctx, dctC, 7, COL.salt, 1, 3, t, .42, .3, (c.thiazide ? .25 : .95));
        flux(ctx, dctC, 7, '#e9d5ff', 1, 2, t, .36, .55, .3 + .65 * c.pth / 100);
      }
      if (showJ) {
        flux(ctx, pctJ, 10, COL.salt, 1, 5, t, .5, .07, .9 * (stg === 'filt' ? .3 : 1));
        flux(ctx, pctJ, 10, COL.glu, 1, 3, t, .45, .27, (c.gliflozin ? .3 : .95) * (stg === 'filt' ? .3 : 1));
        flux(ctx, pctJ, 10, COL.water, -1, 4, t, .5, .42, .9 * (stg === 'filt' ? .3 : 1));
        flux(ctx, pctJ, 10, COL.k, 1, 2, t, .35, .77, .8, true);
        flux(ctx, pctJ, 10, '#a78bfa', -1, 2, t, .32, .89, .85, true);
        flux(ctx, pctJ, 10, COL.urea, -1, 2, t, .3, .02, .75, true);
        flux(ctx, descJ, 5.5, COL.water, 1, 4, t, .45, .12, .9);
        flux(ctx, talJ, 8, COL.salt, 1, 5, t, .45, .2, (c.furosemide ? .25 : .95));
        flux(ctx, dctJ, 7, COL.salt, 1, 3, t, .42, .35, (c.thiazide ? .25 : .95));
      }
      const aCD = stg === 'filt' ? .3 : 1;
      flux(ctx, cdA, 7.5, COL.salt, 1, 2 + Math.round(c.aldo / 22), t, .4, .1, (.3 + .65 * c.aldo / 100) * aCD);
      flux(ctx, cdA, 7.5, COL.k, -1, 2 + Math.round(c.aldo / 25) + (c.furosemide ? 2 : 0) + (c.thiazide ? 1 : 0), t, .38, .3, .85 * aCD, true);
      flux(ctx, cdA, 7.5, COL.acid, 1, 3, t, .4, .5, .9 * aCD, true);
      flux(ctx, cdB, 10, COL.acid, 1, 2, t, .38, .65, .8 * aCD, true);
      flux(ctx, cdB, 10, '#34d399', 1, 2, t, .34, .12, (c.gliflozin ? .7 : .0) * aCD, true);
      const wN = Math.round(c.adh / 22);
      flux(ctx, cdB, 10, COL.water, -1, wN, t, .45, .2, .92 * aCD);
      flux(ctx, cdC, 13, COL.water, -1, wN, t, .42, .45, .92 * aCD);
      flux(ctx, cdC, 13, COL.urea, 1, c.adh > 12 ? 3 : 1, t, .36, .6, (.3 + .6 * c.adh / 100) * aCD);
      /* патологические компоненты в нижних отделах */
      const abn = [];
      if (m.gluExc > 1) abn.push({ col: COL.glu, n: 5, r: 3.6 });
      if (c.damage) { abn.push({ col: COL.alb, n: 4, r: 4.4 }); abn.push({ col: COL.rbc, n: 3, r: 4.2 }); }
      if (c.infection) { abn.push({ col: '#f1f5f9', n: 4, r: 3.4 }); abn.push({ col: COL.acid, n: 2, r: 2.4 }); }
      if (c.ketones) { abn.push({ col: '#f9a8d4', n: 3, r: 2.8 }); }
      if (c.cholestasis) abn.push({ col: '#d97706', n: 4, r: 3.8 });
      if (stg !== 'filt') abn.forEach((A, k) => {
        for (let i = 0; i < A.n; i++) {
          const u = (((k * .21 + i / A.n + t * (.05 + k * .007)) % 1) + 1) % 1;
          const p = extraFlow.at(u);
          glow(ctx, p[0], p[1], A.r, A.col, 7, .95);
        }
      });
      /* шкала: затемняем часть ниже достижимого градиента + маркер */
      const barX = 694, barY = 96, barH = 592, barW = 20;
      const yyOsm = o => barY + clamp((o - 300) / 1100, 0, 1) * barH;
      const yTop = yyOsm(Math.min(1400, m.maxGrad));
      ctx.save(); rrect(ctx, barX, barY, barW, barH, 10); ctx.clip();
      ctx.fillStyle = 'rgba(8,13,26,.84)'; ctx.fillRect(barX, yTop, barW, barY + barH - yTop);
      ctx.restore();
      ctx.save(); ctx.strokeStyle = 'rgba(248,250,252,.92)'; ctx.lineWidth = 1.6; ctx.setLineDash([4, 3]);
      ctx.beginPath(); ctx.moveTo(barX - 4, yTop); ctx.lineTo(barX + barW + 4, yTop); ctx.stroke(); ctx.restore();
      /* колба: жидкость и показатели */
      drawFlaskLiquid(ctx, t, m);
      /* панели этапов */
      pill(ctx, 'Этап 1 · Клубочковая фильтрация', 784, 66, { size: 11.5, bd: 'rgba(244,114,182,.5)', color: '#fbcfe8' });
      txt(ctx, `Pэфф = ${sgn(m.nfpIn)} мм рт. ст. · СКФ = ${fmt(m.gfr, 0)} мл/мин`, 792, 90, { size: 11, color: '#f1f5f9', w: 600 });
      txt(ctx, `ФФ = ${Math.round(m.gfr)} / ${Math.round(m.rpf)} = ${fmt(m.ff * 100, 0)} % · первичная моча ${fmt(m.filtVol, 0)} л/сут`, 792, 106, { size: 10.5, color: '#cbd5e1' });
      pill(ctx, 'Этап 2 · Реабсорбция (≈ 99 % объёма)', 784, 142, { size: 11.5, bd: 'rgba(251,191,36,.5)', color: '#fde68a' });
      txt(ctx, 'ПК 65–70 % · ТАЛ 25 % (NKCC2) · ДКТ 5 % (NCC)', 792, 166, { size: 10.5, color: '#f1f5f9' });
      txt(ctx, `Мозговой градиент: 300 → ${Math.round(m.maxGrad)} мОсм/л`, 792, 182, { size: 10.5, color: '#cbd5e1' });
      pill(ctx, 'Этап 3 · Секреция и КЩС', 784, 218, { size: 11.5, bd: 'rgba(45,212,191,.5)', color: '#99f6e4' });
      txt(ctx, 'OAT1/OAT3 · OCT2 (ПК) · H⁺-АТФаза, AE1, пендрин', 792, 242, { size: 10.5, color: '#f1f5f9' });
      txt(ctx, `NH₄⁺ ${Math.round(m.nh4)} · титруемая кислота ${Math.round(m.ta)} ммоль/сут`, 792, 258, { size: 10.5, color: '#cbd5e1' });
      /* бейдж Pэфф у клубочка */
      pill(ctx, `Pэфф = ${sgn(m.nfpIn)} мм рт. ст.`, 206, 196, { size: 10.5, align: 'center', bg: 'rgba(8,13,26,.7)', bd: m.nfpIn > 2 ? 'rgba(52,211,153,.5)' : 'rgba(248,113,113,.55)', color: m.nfpIn > 2 ? '#a7f3d0' : '#fecaca' });
    }
  });

  /* ============================================================
     СЦЕНА. СИЛЫ СТАРЛИНГА
  ============================================================ */
  addScene({
    id: 'cStarling', W: 560, H: 300,
    cacheKey() { const m = M; return [m.pgc, m.pbs, m.nfpIn, m.piEff, m.nfpEff, m.gfr, m.rpf, m.ff].map(v => (+v).toFixed(3)).join('|'); },
    paint(ctx) {
      const m = M;
      txt(ctx, 'Силы Старлинга: вход и выход клубочка (мм рт. ст.)', 16, 18, { size: 12, w: 700, color: '#cbd5e1' });
      txt(ctx, 'Вход', 207, 40, { size: 11, align: 'center', color: '#94a3b8', w: 650 });
      txt(ctx, 'Выход', 413, 40, { size: 11, align: 'center', color: '#94a3b8', w: 650 });
      const rows = [
        ['P гидр. кап.', m.pgc, 58, COL.rbc],
        ['P гидр. капс.', m.pbs, m.pbs, '#f59e0b'],
        ['P онк. плазмы', 28, m.piEff, COL.alb],
        ['P эфф (нетто)', m.nfpIn, m.nfpEff, '#34d399']
      ];
      const ys = [66, 96, 126, 172];
      rows.forEach((r, i) => {
        const y = ys[i];
        txt(ctx, r[0], 112, y, { size: 11, align: 'right', color: i === 3 ? '#e2e8f0' : '#cbd5e1', w: i === 3 ? 700 : 600 });
        [r[1], r[2]].forEach((val, j) => {
          const x = j === 0 ? 122 : 328;
          const col = i === 3 ? (val > 0 ? '#34d399' : '#f87171') : r[3];
          const w = clamp(val, 0, 65) / 65 * 170;
          ctx.save(); rrect(ctx, x, y - 8, Math.max(3, w), 16, 8);
          const gr = ctx.createLinearGradient(x, 0, x + Math.max(3, w), 0);
          gr.addColorStop(0, col + '99'); gr.addColorStop(1, col); ctx.fillStyle = gr; ctx.fill(); ctx.restore();
          txt(ctx, sgn(val, 1), x + Math.max(3, w) + 6, y, { size: 11, w: 700, color: '#f1f5f9' });
        });
      });
      ctx.save(); ctx.strokeStyle = 'rgba(148,163,184,.2)'; ctx.lineWidth = 1; ctx.setLineDash([4, 4]);
      ctx.beginPath(); ctx.moveTo(122, 150); ctx.lineTo(500, 150); ctx.stroke(); ctx.restore();
      txt(ctx, 'P эфф = P гидр. кап. − P гидр. капс. − P онк. плазмы', 16, 208, { size: 11.5, color: '#94a3b8' });
      txt(ctx, m.nfpEff > 0 ? 'На выходе P эфф > 0 — фильтрация идёт по всей длине капилляра (резерв СКФ).' : 'На выходе P эфф ≤ 0 — фильтрация прекращается, ФФ ограничена.', 16, 232, { size: 11.5, color: m.nfpEff > 0 ? '#a7f3d0' : '#fecaca' });
      txt(ctx, `ФФ = СКФ / ППТ = ${fmt(m.gfr, 0)} / ${fmt(m.rpf, 0)} = ${fmt(m.ff * 100, 0)} %`, 16, 258, { size: 11.5, w: 700, color: '#7dd3fc' });
      txt(ctx, `Онкотическое давление: 28 → ${fmt(m.piEff, 1)} мм рт. ст. по мере фильтрации воды`, 16, 282, { size: 11.5, color: '#c4b5fd' });
    }
  });

  /* ============================================================
     СЦЕНА. ТИТРОВАНИЕ ГЛЮКОЗЫ (Tm, ПОРОГ, SPLAY)
  ============================================================ */
  const reabL = (mg, slope, Tm) => {
    const load = slope * mg; let r;
    if (load <= .75 * Tm) r = load;
    else r = Math.min(load, Tm * (1 - .25 * Math.exp(-(load - .75 * Tm) / (.25 * Tm) * 2.2)));
    return r * (ctrl.gliflozin ? .45 : 1);
  };
  addScene({
    id: 'cTitration', W: 560, H: 300,
    cacheKey() { const m = M, c = ctrl; return [m.gfr, m.Tm, c.gliflozin ? 1 : 0, c.glu].join('|'); },
    paint(ctx) {
      const m = M, c = ctrl, mgdl = c.glu * 18;
      const x0 = 54, x1 = 540, y0 = 232, y1 = 30;
      const X = mg => x0 + clamp(mg, 0, 600) / 600 * (x1 - x0);
      const Y = v => y0 - clamp(v, 0, 750) / 750 * (y0 - y1);
      txt(ctx, c.gliflozin ? 'Глюкоза: глифлозин блокирует SGLT2 — реабсорбция ~ 45 % от нормы' : 'Глюкоза: транспортный максимум (Tm), порог и splay', 16, 16, { size: 12, w: 700, color: '#cbd5e1' });
      /* сетка и оси */
      ctx.save(); ctx.strokeStyle = 'rgba(148,163,184,.12)'; ctx.lineWidth = 1;
      for (const v of [250, 500, 750]) { ctx.beginPath(); ctx.moveTo(x0, Y(v)); ctx.lineTo(x1, Y(v)); ctx.stroke(); }
      for (let mg = 100; mg <= 600; mg += 100) { ctx.beginPath(); ctx.moveTo(X(mg), y1); ctx.lineTo(X(mg), y0); ctx.stroke(); }
      ctx.strokeStyle = 'rgba(148,163,184,.6)'; ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.moveTo(x0, y1 - 4); ctx.lineTo(x0, y0); ctx.lineTo(x1, y0); ctx.stroke(); ctx.restore();
      for (let mg = 100; mg <= 600; mg += 100) txt(ctx, String(mg), X(mg), y0 + 13, { size: 10, color: '#94a3b8', align: 'center' });
      for (const v of [250, 500, 750]) txt(ctx, String(v), x0 - 8, Y(v), { size: 10, color: '#94a3b8', align: 'right' });
      txt(ctx, '0', x0 - 8, y0, { size: 10, color: '#94a3b8', align: 'right' });
      txt(ctx, 'глюкоза плазмы, мг/дл', x1, y0 + 26, { size: 10.5, color: '#94a3b8', align: 'right' });
      txt(ctx, `сейчас: ${fmt(c.glu, 1)} ммоль/л = ${Math.round(mgdl)} мг/дл`, x0, y0 + 26, { size: 10.5, color: '#cbd5e1' });
      txt(ctx, 'нагрузка, мг/мин', x0 + 6, y1 + 2, { size: 10, color: '#94a3b8' });
      /* кривые */
      const slope = m.gfr / 100;
      const thMg = m.Tm / Math.max(.01, slope);
      ctx.save(); ctx.fillStyle = 'rgba(52,211,153,.10)';
      const bx0 = X(m.Tm * .6 / slope), bx1 = X(m.Tm * .667 / slope);
      ctx.fillRect(bx0, y1, Math.max(2, bx1 - bx0), y0 - y1); ctx.restore();
      ctx.save(); ctx.lineCap = 'round';
      /* фильтруемая нагрузка */
      ctx.setLineDash([5, 4]); ctx.strokeStyle = '#38bdf8'; ctx.lineWidth = 1.8;
      ctx.beginPath(); ctx.moveTo(X(0), Y(0)); ctx.lineTo(X(600), Y(slope * 600)); ctx.stroke();
      ctx.setLineDash([]);
      /* реабсорбция */
      ctx.strokeStyle = '#34d399'; ctx.lineWidth = 2.4; ctx.beginPath();
      for (let mg = 0; mg <= 600; mg += 4) { const p = [X(mg), Y(reabL(mg, slope, m.Tm))]; mg === 0 ? ctx.moveTo(p[0], p[1]) : ctx.lineTo(p[0], p[1]); }
      ctx.stroke();
      /* экскреция */
      ctx.strokeStyle = '#f59e0b'; ctx.lineWidth = 2.2; ctx.beginPath(); let started = false;
      for (let mg = 0; mg <= 600; mg += 4) { const ex = Math.max(0, slope * mg - reabL(mg, slope, m.Tm)); const p = [X(mg), Y(ex)]; if (ex > .5 && !started) { ctx.moveTo(p[0], p[1]); started = true; } else if (started) ctx.lineTo(p[0], p[1]); }
      ctx.stroke(); ctx.restore();
      /* Tm */
      ctx.save(); ctx.setLineDash([4, 4]); ctx.strokeStyle = 'rgba(52,211,153,.65)'; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.moveTo(x0, Y(m.Tm)); ctx.lineTo(X(thMg), Y(m.Tm)); ctx.stroke();
      ctx.strokeStyle = 'rgba(148,163,184,.5)'; ctx.beginPath(); ctx.moveTo(X(thMg), y1); ctx.lineTo(X(thMg), y0); ctx.stroke(); ctx.restore();
      txt(ctx, `Tm = ${Math.round(m.Tm)} мг/мин`, x0 + 8, Y(m.Tm) - 9, { size: 10.5, w: 700, color: '#34d399' });
      if (thMg < 585) txt(ctx, `порог ${Math.round(thMg)} мг/дл`, X(thMg) + 4, y1 + 10, { size: 10, color: '#94a3b8' });
      txt(ctx, `splay: реальный порог ~${Math.round(m.Tm * .6 / slope)}–${Math.round(m.Tm * .667 / slope)} мг/дл`, Math.min(X(thMg) + 4, x1 - 4), y1 + 26, { size: 10, color: '#a7f3d0', align: thMg > 480 ? 'right' : 'left' });
      /* рабочая точка */
      const px = X(mgdl), load = slope * mgdl, ex = Math.max(0, load - reabL(mgdl, slope, m.Tm));
      ctx.save(); ctx.setLineDash([3, 3]); ctx.strokeStyle = 'rgba(226,232,232,.4)'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(px, y0); ctx.lineTo(px, Y(load)); ctx.stroke(); ctx.restore();
      glow(ctx, px, Y(load), 4, '#38bdf8', 8, 1);
      glow(ctx, px, Y(load - ex), 4.4, ex > .5 ? '#f59e0b' : '#34d399', 8, 1);
      /* условные обозначения и рабочая точка */
      txt(ctx, '— фильтруемая нагрузка', 16, 281, { size: 10, color: '#38bdf8' });
      txt(ctx, '— реабсорбция', 152, 281, { size: 10, color: '#34d399' });
      txt(ctx, '— экскреция', 240, 281, { size: 10, color: '#f59e0b' });
      txt(ctx, `нагрузка ${fmt(load, 0)} · экскреция ${fmt(ex, 0)} мг/мин`, x1, 281, { size: 10.5, color: ex > .5 ? '#fde68a' : '#a7f3d0', align: 'right' });
    }
  });

  /* ============================================================
     ПОЛЗУНКИ, ПЕРЕКЛЮЧАТЕЛИ, ПРЕСЕТЫ, ТЕЛЕМЕТРИЯ
  ============================================================ */
  const PRESETS = {
    norm: { map: 95, glu: 5, adh: 50, aldo: 40, pth: 40, anp: 10 },
    dm: { map: 95, glu: 18, adh: 55, aldo: 40, pth: 40, anp: 10, ketones: true },
    di: { map: 95, glu: 5, adh: 3, aldo: 40, pth: 40, anp: 10 },
    shock: { map: 50, glu: 5, adh: 90, aldo: 85, pth: 40, anp: 0 },
    gn: { map: 100, glu: 5, adh: 50, aldo: 60, pth: 40, anp: 30, damage: true },
    furo: { map: 95, glu: 5, adh: 60, aldo: 60, pth: 40, anp: 15, furosemide: true },
    stone: { map: 100, glu: 5, adh: 60, aldo: 50, pth: 40, anp: 10, obstruction: true }
  };
  const SL = { map: 'slMap', glu: 'slGlu', adh: 'slAdh', aldo: 'slAldo', pth: 'slPth', anp: 'slAnp' };
  const TG = ['auto', 'furosemide', 'thiazide', 'gliflozin', 'damage', 'obstruction', 'infection', 'cholestasis'];
  const setStat = (id, val, cls) => {
    const el = document.getElementById(id); if (!el) return;
    el.textContent = val;
    const card = el.closest('.stat');
    if (card) { card.classList.remove('warn', 'bad', 'ok'); if (cls) card.classList.add(cls); }
  };
  const inR = (v, a, b) => (v >= a && v <= b) ? 'ok' : 'warn';
  function syncInputs() {
    for (const k in SL) { const el = document.getElementById(SL[k]); if (el) el.value = ctrl[k]; }
    $$('#toggleChips button').forEach(b => b.classList.toggle('on', !!ctrl[b.dataset.t]));
  }
  function renderStatus(m) {
    const c = ctrl, box = document.getElementById('urineStatus'); if (!box) return;
    const comps = [
      ['Протеинурия', c.damage, c.damage ? fmt(m.protG, 1) + ' г/сут' : 'нет (норма < 150 мг/сут)', 'Клубочковая (> 150 мг/сут): повреждение ГБМ/подоцитов; канальцевая — β₂-микроглобулин; перегрузочная — белок Бенс-Джонса, миоглобин.'],
      ['Глюкозурия', m.gluExc > 1, m.gluExc > 1 ? fmt(m.gluExc, 1) + ' г/сут' : 'нет', 'Превышение Tm (375 мг/мин) или блокада SGLT2 глифлозином: глюкоза в просвете удерживает воду — осмотический диурез.'],
      ['Гематурия', !!m.hem, m.hem === 'dysm' ? 'дисморфные акантоциты' : m.hem === 'iso' ? 'неизменённые эритроциты' : 'нет (0–1 в п/зр)', m.hem === 'dysm' ? 'Акантоциты → клубочек: разрыв ГБМ, эритроциты проходят через поры и теряют форму.' : 'Неизменённые эритроциты → мочевые пути: камень, инфекция, опухоль (в жен. 2–3 в п/зр — вариант нормы).'],
      ['Лейкоцитурия / пиурия', c.infection, c.infection ? '> 5–10 в п/зр' : 'нет (0–3 в п/зр)', 'Нейтрофилы в моче: инфекция мочевых путей, интерстициальный нефрит (у женщин норма до 0–5).'],
      ['Цилиндры', c.damage, c.damage ? 'клеточные, зернистые, восковидные' : 'единичные гиалиновые', 'Гиалиновые — норма; клеточные и зернистые — поражение канальцев; восковидные — хроническая болезнь почек.'],
      ['Кетонурия', c.ketones, c.ketones ? 'ацетон, ацетоацетат' : 'нет', 'Декомпенсация диабета, голодание: кетоновые тела фильтруются и частично реабсорбируются.'],
      ['Билирубинурия', c.cholestasis, c.cholestasis ? 'прямой билирубин' : 'нет', 'В норме непрямой билирубин связан с альбумином и не фильтруется; при холестазе фильтруется прямой (цвет мочи «пиво»).'],
      ['Нитриты и бактериурия', c.infection, c.infection ? 'нитриты +, бактерии > 10⁵ КОЕ/мл' : 'нет', 'Грамотрицательные бактерии восстанавливают нитраты в нитриты; лейкоцитурия + щелочная моча.'],
      ['Кристаллы оксалатов', m.oxMg > 40, Math.round(m.oxMg) + ' мг/сут', 'Оксалаты кальция — основа большинства камней; при обструкции отток нарушен, камень растёт.']
    ];
    box.innerHTML = comps.map(x => `<div class="comp-row${x[1] ? ' on' : ''}"><div class="comp-head"><span>${x[0]}</span><span class="st">${x[1] ? 'есть' : 'норма'}</span></div><div class="small" style="color:${x[1] ? '#fdba74' : '#cbd5e1'};font-weight:600">${x[2]}</div><p>${x[3]}</p></div>`).join('');
  }
  function refresh() {
    M = computeModel();
    const m = M, c = ctrl;
    const lv = { map: Math.round(c.map) + ' мм рт. ст.', glu: fmt(c.glu, 1) + ' ммоль/л', adh: Math.round(c.adh) + ' %', aldo: Math.round(c.aldo) + ' %', pth: Math.round(c.pth) + ' %', anp: Math.round(c.anp) + ' %' };
    for (const k in lv) { const el = document.getElementById('v' + k[0].toUpperCase() + k.slice(1)); if (el) el.textContent = lv[k]; }
    /* этап 1 */
    setStat('stRPF', Math.round(m.rpf) + ' мл/мин');
    setStat('stRPFn', '≈ ' + Math.round(m.rbf / 5000 * 100) + ' % сердечного выброса (~600–650 мл/мин плазмы)');
    setStat('stRBF', Math.round(m.rbf) + ' мл/мин');
    setStat('stGFR', fmt(m.gfr, 0) + ' мл/мин', m.gfr < 60 ? (m.gfr < 15 ? 'bad' : 'warn') : 'ok');
    setStat('stFF', fmt(m.ff * 100, 0) + ' %');
    setStat('stNFP', sgn(m.nfpIn) + ' мм рт. ст.', m.nfpIn > 2 ? 'ok' : 'bad');
    setStat('stNFPe', sgn(m.nfpEff) + ' мм рт. ст.', m.nfpEff > 0 ? 'ok' : 'bad');
    setStat('stNFPeN', `58 − ${fmt(m.pbs, 0)} − ${fmt(m.piEff, 1)}`);
    setStat('stFiltVol', fmt(m.filtVol, 0) + ' л/сут');
    setStat('stPiEff', fmt(m.piEff, 1) + ' мм рт. ст.');
    /* этап 2 */
    setStat('stGrad', Math.round(m.maxGrad) + ' мОсм/л', m.maxGrad >= 1000 ? 'ok' : 'warn');
    setStat('stGluLoad', fmt(m.gluLoad, 0) + ' мг/мин', m.gluLoad > m.Tm * .75 ? 'warn' : 'ok');
    setStat('stGluLoadN', 'Tm = ' + Math.round(m.Tm) + ' мг/мин' + (c.gliflozin ? ' · SGLT2 заблокирован (реабсорбция ~ 45 %)' : ' (≈ 2,0 ммоль/мин)'));
    setStat('stGluExc', fmt(m.gluExc, 1) + ' г/сут', m.gluExc > 15 ? 'bad' : m.gluExc > 1 ? 'warn' : 'ok');
    setStat('stGluExcN', m.gluExc > 1 ? 'Глюкозурия → осмотический диурез' : 'порог 180–200 мг/дл (9–10 ммоль/л), splay');
    const naReab = 67 + (c.furosemide ? 4 : 25) + (c.thiazide ? 2 : 5);
    setStat('stNaReab', Math.round(naReab) + ' %', naReab < 90 ? 'warn' : 'ok');
    setStat('stNaExc', fmt(m.naFrac * 100, 2) + ' %', m.naFrac > .03 ? 'warn' : 'ok');
    setStat('stNaExcN', '≈ ' + Math.round(m.naExc) + ' ммоль/сут');
    /* моча */
    setStat('stDiuresis', fmt(m.volL, 1) + ' л/сут', m.status === 'norm' ? 'ok' : (m.status === 'oliguria' || m.status === 'anuria') ? 'bad' : 'warn');
    setStat('stDiuresisN', Math.round(m.volL * 1000 / 24) + ' мл/ч · ' + (m.status === 'norm' ? 'норма 1000–2000 мл/сут' : m.status === 'polyuria' ? 'полиурия > 2000 мл/сут' : m.status === 'oliguria' ? 'олигурия < 500 мл/сут' : 'анурия'));
    setStat('stUosm', Math.round(m.uosm) + ' мОсм/л', (m.uosm >= 300 && m.uosm <= 900) ? 'ok' : 'warn');
    setStat('stUSG', fmt(m.usg, 3), (m.usg >= 1.010 && m.usg <= 1.025) ? 'ok' : 'warn');
    setStat('stPH', fmt(m.ph, 1), (m.ph >= 5 && m.ph <= 7) ? 'ok' : 'warn');
    setStat('stUrea', fmt(m.ureaG, 1) + ' г/сут', inR(m.ureaG, 20, 35));
    setStat('stCreat', '1,4 г/сут');
    setStat('stUA', '0,6 г/сут');
    setStat('stNa', Math.round(m.naExc) + ' ммоль/сут', inR(m.naExc, 100, 250));
    setStat('stK', Math.round(m.kExc) + ' ммоль/сут', inR(m.kExc, 40, 80));
    setStat('stCl', Math.round(m.clExc) + ' ммоль/сут', inR(m.clExc, 110, 250));
    setStat('stCa', fmt(m.caExc, 1) + ' ммоль/сут', inR(m.caExc, 2.5, 7.5));
    setStat('stP', fmt(m.phosG, 2) + ' г/сут', inR(m.phosG, .8, 1.3));
    setStat('stNH4', Math.round(m.nh4) + ' / ' + Math.round(m.ta) + ' ммоль/сут', inR(m.nh4, 30, 60));
    setStat('stOx', Math.round(m.oxMg) + ' мг/сут', m.oxMg <= 40 ? 'ok' : 'warn');
    renderStatus(m);
  }
  function applyPreset(name) {
    const p = PRESETS[name]; if (!p) return;
    Object.assign(ctrl, { auto: true, furosemide: false, thiazide: false, gliflozin: false, damage: false, obstruction: false, infection: false, cholestasis: false, ketones: false });
    Object.assign(ctrl, p);
    $$('#presetChips button').forEach(b => b.classList.toggle('on', b.dataset.p === name));
    syncInputs(); refresh();
  }
  /* вкладки нефрона */
  $$('#nephSeg button').forEach(b => b.addEventListener('click', () => {
    view.type = b.dataset.n; $$('#nephSeg button').forEach(x => x.classList.toggle('on', x === b));
  }));
  const HINTS = {
    all: 'Этап 1 — клубочек и силы Старлинга; этап 2 — канальцы, петля Генле, vasa recta и градиент; этап 3 — секреция в проксимальном канальце и КЩС в собирательной трубке.',
    filt: 'Этап 1: Pэфф = Pгидр.кап − Pгидр.капс − Pонк.плазмы; на входе +14, на выходе +2 мм рт. ст. ФФ = СКФ / ППТ ≈ 125 / 625 = 20 %. Ауторегуляция держит СКФ при АД 80–180.',
    reab: 'Этап 2: 65–70 % объёма — изоосмотически в проксимальном канальце; NKCC2 в толстом восходящем; NCC в ДКТ; АДГ (AQP2) и альдостерон (ENaC) в собирательной трубке. Градиент мозга 300 → 1200–1400 мОсм/л.',
    sec: 'Этап 3: OAT1/OAT3 и OCT2 секретируют органические кислоты и основания в проксимальном канальце; α-вставочные клетки (H⁺-АТФаза, AE1) и β-вставочные (пендрин) поддерживают КЩС; фосфатный и аммонийный буферы.'
  };
  $$('#stageSeg button').forEach(b => b.addEventListener('click', () => {
    view.stage = b.dataset.s; $$('#stageSeg button').forEach(x => x.classList.toggle('on', x === b));
    const h = document.getElementById('nephHint'); if (h) h.textContent = HINTS[view.stage];
  }));
  /* телеметрия */
  $$('#telSeg button').forEach(b => b.addEventListener('click', () => {
    $$('#telSeg button').forEach(x => x.classList.toggle('on', x === b));
    $$('.tel-pane').forEach(p => p.classList.toggle('on', p.id === 'tel-' + b.dataset.te));
  }));
  /* сценарии */
  $$('#presetChips button').forEach(b => b.addEventListener('click', () => applyPreset(b.dataset.p)));
  /* переключатели */
  $$('#toggleChips button').forEach(b => b.addEventListener('click', () => {
    const k = b.dataset.t; if (!TG.includes(k)) return;
    ctrl[k] = !ctrl[k]; b.classList.toggle('on', !!ctrl[k]);
    $$('#presetChips button').forEach(x => x.classList.remove('on'));
    refresh();
  }));
  /* ползунки */
  for (const k in SL) {
    const el = document.getElementById(SL[k]); if (!el) continue;
    el.addEventListener('input', () => {
      ctrl[k] = parseFloat(el.value);
      $$('#presetChips button').forEach(x => x.classList.remove('on'));
      refresh();
    });
  }
  syncInputs();
  refresh();
  return { ctrl, view, computeModel, get M() { return M; }, set M(v) { M = v; } };
})();

/* ============================================================
   ВКЛАДКА 3. ЭНДОКРИНОЛОГИЯ ПОЧЕК
============================================================ */
const ENDO = (() => {
  const W = 1200, H = 720;
  const st = { hor: 'renin', mode: 'norm' };
  const ST = {
    norm: { k: 1, sp: 1, r: 1, alpha: .95, label: 'Норма', col: '#6ee7b7', bd: 'rgba(52,211,153,.5)' },
    hypo: { k: .26, sp: .5, r: .85, alpha: .58, label: 'Гипофункция', col: '#93c5fd', bd: 'rgba(96,165,250,.55)' },
    hyper: { k: 1.7, sp: 1.55, r: 1.28, alpha: 1, label: 'Гиперфункция', col: '#fca5a5', bd: 'rgba(248,113,113,.55)' }
  };
  /* --- органы-мишени (и зоны подсказки) --- */
  const ORG = [
    { id: 'liver', ox: 165, oy: 150, rx: 88, ry: 64, name: 'Печень', desc: 'Синтезирует ангиотензиноген (субстрат ренина) и неактивный 25(OH)D₃ — предшественник кальцитриола.' },
    { id: 'hypo', ox: 610, oy: 84, rx: 74, ry: 44, name: 'Гипоталамус → нейрогипофиз', desc: 'Синтез АДГ в гипоталамусе и его выброс нейрогипофизом; центр жажды (ангиотензин II усиливает жажду и выброс АДГ).' },
    { id: 'lungs', ox: 900, oy: 156, rx: 78, ry: 64, name: 'Лёгкие', desc: 'АПФ капилляров лёгких и почек: ангиотензин I → ангиотензин II.' },
    { id: 'thyroid', ox: 1076, oy: 150, rx: 36, ry: 36, name: 'Щитовидная и паращитовидные железы', desc: 'ПТГ (паращитовидные железы) и кальцитонин (C-клетки) регулируют обмен Ca²⁺ и фосфатов в почке.' },
    { id: 'heart', ox: 1080, oy: 330, rx: 40, ry: 44, name: 'Сердце', desc: 'Кардиомиоциты предсердий при растяжении выделяют ПНУП (ANP).' },
    { id: 'adrenal', ox: 592, oy: 252, rx: 50, ry: 26, name: 'Кора надпочечников', desc: 'Клубочковая зона синтезирует альдостерон под действием ангиотензина II и K⁺.' },
    { id: 'kidney', ox: 660, oy: 405, rx: 92, ry: 124, name: 'Почка', desc: 'Ренин (ЮГ-клетки), ЭПО (интерстиций коры), кальцитриол (ПИК), простагландины PGE₂/PGI₂ и брадикинин.' },
    { id: 'intestine', ox: 410, oy: 628, rx: 76, ry: 42, name: 'Кишечник', desc: 'Энтероциты: кальцитриол + VDR → синтез кальбиндина → всасывание Ca²⁺ и фосфатов.' },
    { id: 'marrow', ox: 152, oy: 588, rx: 50, ry: 56, name: 'Красный костный мозг', desc: 'КОЕ-Э и проэритробласты с EPO-рецепторами: JAK2/STAT5, подавление апоптоза, выход ретикулоцитов.' },
    { id: 'bones', ox: 985, oy: 600, rx: 52, ry: 48, name: 'Кости', desc: 'Депо Ca²⁺ и фосфатов: минерализация под кальцитриолом, мобилизация Ca²⁺ под ПТГ (косвенно).' }
  ];
  /* --- геометрия органов и маршрутов — посчитано один раз --- */
  const liverC = makeCurve([[92,142],[118,106],[170,96],[220,104],[248,134],[240,168],[208,188],[160,196],[112,184],[88,164]], true, 10);
  const lungL = makeCurve([[872,120],[838,136],[824,170],[836,206],[868,216],[884,196],[878,162],[884,130]], true, 8);
  const lungR = makeCurve([[872,120],[838,136],[824,170],[836,206],[868,216],[884,196],[878,162],[884,130]].map(p => [1800 - p[0], p[1]]), true, 8);
  const adrC = makeCurve([[546,270],[558,246],[590,234],[624,244],[636,262],[620,274],[596,256],[570,264]], true, 10);
  const adrLine = makeCurve([[564,259],[590,246],[616,255]], false, 8);
  const kidC = makeCurve([[690,288],[742,318],[762,390],[746,462],[706,512],[654,524],[616,502],[624,462],[602,432],[588,400],[602,368],[590,336],[608,306],[644,292]], true, 10);
  const kidTub = makeCurve([[692,379],[686,400],[704,414],[724,404],[718,432],[696,450],[668,456]], false, 10);
  const hilA = makeCurve([[588,394],[610,388],[634,382]], false, 8);
  const hilV = makeCurve([[590,412],[614,408],[636,404]], false, 8);
  const infC = makeCurve([[582,90],[600,96],[624,94]], false, 8);
  const intC = makeCurve([[352,626],[382,604],[436,600],[468,620],[456,648],[410,656],[366,648]], true, 8);
  const intL1 = makeCurve([[364,622],[396,636],[430,622],[452,636]], false, 8);
  const intL2 = makeCurve([[378,646],[408,634],[440,646]], false, 8);
  const RC = {
    livKid: makeCurve([[250,170],[336,222],[424,290],[520,340],[566,360]], false, 14),
    kidLung: makeCurve([[730,318],[790,268],[850,218],[890,196]], false, 14),
    lungKid: makeCurve([[920,196],[880,270],[820,330],[746,372]], false, 14),
    kidAdr: makeCurve([[664,292],[642,268],[616,260]], false, 10),
    adrKid: makeCurve([[586,276],[580,304],[614,330]], false, 10),
    kidHypo: makeCurve([[668,292],[664,220],[636,140]], false, 14),
    hypoKid: makeCurve([[634,112],[638,180],[652,244],[660,290]], false, 14),
    kidMarrow: makeCurve([[604,470],[530,520],[420,564],[262,580]], false, 14),
    liverMarrow: makeCurve([[110,186],[76,300],[80,440],[112,528]], false, 12),
    kidInt: makeCurve([[606,508],[552,566],[496,606],[464,618]], false, 14),
    intBones: makeCurve([[470,646],[620,690],[790,672],[930,626]], false, 14),
    prostLoop: makeCurve([[746,330],[800,372],[806,438],[768,492],[712,518]], false, 14),
    heartKid: makeCurve([[1046,320],[956,360],[856,384],[752,402]], false, 14),
    paraKid: makeCurve([[1006,178],[930,258],[840,318],[748,356]], false, 14),
    paraBones: makeCurve([[1044,176],[1012,300],[992,420],[986,510],[985,548]], false, 14),
    calcKid: makeCurve([[1036,178],[944,286],[862,372],[754,452]], false, 14)
  };
  const HOR = {
    renin: {
      short: 'Ренин · РААС', name: 'Ренин и каскад РААС', color: '#f472b6', colL: '#fbcfe8', src: 'ЮГ-клетки в стенке приносящей артериолы',
      mech: [
        'Стимулы ЮГ-клеток: барорецепторы (↓ АД), ↓ NaCl в macula densa, β1-адренорецепторы (симпатика).',
        'Ренин отщепляет от ангиотензиногена печени декапептид <b>ангиотензин I</b>; АПФ капилляров лёгких и почек превращает его в октапептид <b>ангиотензин II</b>.',
        'AT1-рецепторы: сужает преимущественно выносящую артериолу (сохраняет СКФ), стимулирует альдостерон, усиливает реабсорбцию Na⁺ в ПИК, вызывает жажду и выброс АДГ.'
      ],
      norm: { t: 'Норма', f: ['СКФ стабильна при АД 80–180 мм рт. ст.; Na⁺ и объём удерживаются, K⁺ в норме.'] },
      hypo: { t: 'Гипоренинемия (дефицит)', f: ['↓ тонус выносящей артериолы → падение СКФ.', 'Гипотония, потеря натрия.', 'Гиперкалиемия (↓ альдостерона).'] },
      hyper: { t: 'Гиперренинемия (стеноз почечной артерии)', f: ['Спазм сосудов → тяжёлая реноваскулярная гипертензия.', 'Задержка Na⁺ и воды.', 'Гипокалиемия.'] },
      hl: { norm: [], hypo: ['kidney'], hyper: ['kidney', 'adrenal', 'heart'] },
      routes: [{ c: RC.livKid, n: 7, sp: .2, ph: 0 }, { c: RC.kidLung, n: 6, sp: .22, ph: .3 }, { c: RC.lungKid, n: 8, sp: .2, ph: .1 }, { c: RC.kidAdr, n: 4, sp: .3, ph: .2 }, { c: RC.adrKid, n: 5, sp: .26, ph: .5 }, { c: RC.kidHypo, n: 5, sp: .18, ph: .4 }],
      labs: [['Ангиотензиноген', 338, 232], ['Ang I', 800, 230], ['Ang II', 866, 314], ['Ang II', 676, 244], ['Альдостерон → ENaC', 470, 330], ['Жажда · АДГ', 716, 170]]
    },
    epo: {
      short: 'Эритропоэтин', name: 'Эритропоэтин (ЭПО)', color: '#ef4444', colL: '#fecaca', src: 'Перитубулярные интерстициальные клетки коры (~90 %) · гепатоциты (~10 %)',
      mech: [
        'При снижении pO₂ стабилизируется HIF → растёт синтез ЭПО.',
        'ЭПО достигает красного костного мозга и связывается с EPO-рецепторами на КОЕ-Э и проэритробластах (каскад JAK2/STAT5).',
        'Подавляет апоптоз, ускоряет деление, синтез гемоглобина и выход ретикулоцитов через 4–5 дней.'
      ],
      norm: { t: 'Норма', f: ['Эритропоэз сбалансирован: Hb, Ht и ретикулоциты в норме.'] },
      hypo: { t: 'Дефицит (ХПН)', f: ['Тяжёлая нормохромная нормоцитарная нефрогенная анемия.'] },
      hyper: { t: 'Избыток (опухоли, высокогорье, допинг)', f: ['Вторичный эритроцитоз (полицитемия).', 'Высокая вязкость крови.', 'Риск тромбозов, инфарктов и инсультов.'] },
      hl: { norm: [], hypo: ['marrow'], hyper: ['marrow', 'kidney'] },
      routes: [{ c: RC.kidMarrow, n: 8, sp: .2, ph: 0 }, { c: RC.liverMarrow, n: 3, sp: .12, ph: .4 }],
      labs: [['ЭПО', 436, 536], ['≈10 % — печень', 150, 446]]
    },
    calcitriol: {
      short: 'Кальцитриол', name: 'Кальцитриол (1,25-дигидроксихолекальциферол)', color: '#fbbf24', colL: '#fde68a', src: 'Клетки проксимальных извитых канальцев · 1α-гидроксилаза',
      mech: [
        'Неактивный 25(OH)D₃ из печени гидроксилируется 1α-гидроксилазой; фермент активируют ПТГ и гипофосфатемия.',
        'В энтероцитах связывается с рецепторами VDR и усиливает синтез кальбиндина → растёт всасывание Ca²⁺ и фосфатов в кишечнике.',
        '↑ реабсорбция Ca²⁺ в канальцах, минерализация костей.'
      ],
      norm: { t: 'Норма', f: ['Кальций и фосфаты плазмы сбалансированы, кости минерализованы.'] },
      hypo: { t: 'Дефицит', f: ['Гипокальциемия → вторичный гиперпаратиреоз.', 'Почечная остеодистрофия: остеомаляция, ломкость костей, судороги.'] },
      hyper: { t: 'Избыток', f: ['Гиперкальциемия, гиперфосфатемия.', 'Нефрокальциноз, камни.', 'Полиурия (↓ чувствительности к АДГ) и жажда.'] },
      hl: { norm: [], hypo: ['intestine', 'bones'], hyper: ['kidney', 'intestine', 'bones'] },
      routes: [{ c: RC.livKid, n: 6, sp: .2, ph: 0 }, { c: RC.kidInt, n: 7, sp: .22, ph: .2 }, { c: RC.intBones, n: 8, sp: .2, ph: .1 }],
      labs: [['25(OH)D₃', 338, 232], ['Кальцитриол', 584, 530], ['Ca²⁺ · фосфаты ↑', 700, 662]]
    },
    prost: {
      short: 'Простагландины · кинины', name: 'Почечные простагландины (PGE₂, PGI₂) и кинины (брадикинин)', color: '#34d399', colL: '#a7f3d0', src: 'Интерстициальные клетки мозгового вещества и эндотелий сосудов',
      mech: [
        'Локальное аутокринное/паракринное действие в ответ на ангиотензин II, норадреналин и вазопрессин.',
        'Через аденилатциклазу (цАМФ) расслабляют приносящую артериолу, защищая почки от ишемии.',
        'Тормозят избыточную реабсорбцию Na⁺ и воды.'
      ],
      norm: { t: 'Норма', f: ['Приносящая артериола дилатируется на фоне вазоконстрикторов — СКФ стабильна.'] },
      hypo: { t: 'Дефицит (приём НПВС — блокада ЦОГ)', f: ['Защитная дилатация исчезает → спазм.', 'Падение СКФ, риск острого повреждения почек.', 'Отёки, рост АД.'] },
      hyper: { t: 'Избыток (синдром Барттера)', f: ['Постоянная вазодилатация.', 'Потеря Na⁺, K⁺ и воды.', 'Хроническая активация РААС при нормальном или низком АД.'] },
      hl: { norm: [], hypo: ['kidney', 'heart'], hyper: ['kidney'] },
      routes: [{ c: RC.prostLoop, n: 9, sp: .18, ph: 0 }],
      labs: [['PGE₂ · PGI₂ · брадикинин', 832, 408, 'left'], ['дилатация приносящей артериолы', 832, 428, 'left']]
    },
    adh: {
      short: 'АДГ', name: 'АДГ (вазопрессин)', color: '#38bdf8', colL: '#bae6fd', src: 'Гипоталамус → нейрогипофиз',
      mech: [
        'Стимул: осмолярность > 280–285 мОсм/л или ↓ ОЦК > 10 %.',
        'V2-рецепторы → цАМФ/ПКА → встраивание AQP2 в апикальную мембрану собирательной трубки.',
        'Растёт реабсорбция воды (фаза 3: ДИК и собирательная трубка).'
      ],
      norm: { t: 'Норма', f: ['Моча концентрируется по потребности; осмолярность плазмы 280–285 мОсм/л.'] },
      hypo: { t: 'Дефицит (несахарный диабет)', f: ['10–20 л светлой мочи низкой плотности.', 'Полидипсия.', 'Обезвоживание.'] },
      hyper: { t: 'Избыток (синдром Пархона / СНСАДГ)', f: ['Олигурия.', 'Гипонатриемия разведения.', 'Отёк клеток вплоть до отёка мозга и судорог.'] },
      hl: { norm: [], hypo: ['kidney'], hyper: ['kidney', 'hypo'] },
      routes: [{ c: RC.hypoKid, n: 8, sp: .2, ph: 0 }],
      labs: [['АДГ · V2 → AQP2', 716, 170]]
    },
    aldo: {
      short: 'Альдостерон', name: 'Альдостерон', color: '#f59e0b', colL: '#fde68a', src: 'Кора надпочечников (клубочковая зона)',
      mech: [
        'Цитоплазматические MR-рецепторы → синтез ENaC и Na⁺/K⁺-АТФазы.',
        'Задержка Na⁺ и воды, секреция K⁺ и H⁺ (фаза 3: ДИК и собирательная трубка).'
      ],
      norm: { t: 'Норма', f: ['Na⁺ удерживается в объёме, K⁺ и H⁺ выводятся по потребности.'] },
      hypo: { t: 'Дефицит (болезнь Аддисона)', f: ['Полиурия, гипотония.', 'Гиперкалиемия с риском остановки сердца.', 'Метаболический ацидоз.'] },
      hyper: { t: 'Избыток (синдром Конна)', f: ['Стойкая гипертензия без выраженных отёков (феномен «ускользания»).', 'Гипокалиемия: мышечная слабость, аритмии.', 'Алкалоз.'] },
      hl: { norm: [], hypo: ['kidney', 'adrenal'], hyper: ['kidney', 'adrenal'] },
      routes: [{ c: RC.adrKid, n: 6, sp: .3, ph: 0 }],
      labs: [['Альдостерон → ENaC', 444, 322], ['Na⁺/K⁺-АТФаза: ↑ Na⁺, ↑ K⁺/H⁺', 450, 360]]
    },
    anp: {
      short: 'ПНУП (ANP)', name: 'Предсердный натрийуретический пептид (ПНУП / ANP)', color: '#22d3ee', colL: '#a5f3fc', src: 'Кардиомиоциты предсердий (в ответ на растяжение)',
      mech: [
        'Рецепторы NPR-A (гуанилатциклаза → цГМФ).',
        'Расширяет приносящую и сужает выносящую артериолу → ↑ СКФ.',
        'Блокирует ENaC, тормозит ренин, альдостерон и АДГ.'
      ],
      norm: { t: 'Норма', f: ['При нагрузке объёмом секреция растёт — натрийурез и диурез усиливаются.'] },
      hypo: { t: 'Дефицит', f: ['Задержка соли и жидкости.', 'Рост АД.'] },
      hyper: { t: 'Избыток', f: ['Обильный натрийурез и диурез.', 'Гиповолемия, гипотония.', 'Клинический маркер сердечной недостаточности.'] },
      hl: { norm: [], hypo: ['kidney', 'heart'], hyper: ['kidney', 'heart'] },
      routes: [{ c: RC.heartKid, n: 9, sp: .22, ph: 0 }],
      labs: [['ПНУП (ANP)', 900, 340], ['↑ СКФ · ↓ ренин · ↓ альдостерон · ↓ АДГ', 880, 446]]
    },
    pth: {
      short: 'Паратгормон', name: 'Паратгормон (ПТГ)', color: '#a78bfa', colL: '#ddd6fe', src: 'Паращитовидные железы',
      mech: [
        'PTH1R (цАМФ): в ДИК открывает TRPV5 → ↑ реабсорбция Ca²⁺.',
        'В ПИК убирает NaPi-IIa → фосфатурия.',
        'Активирует 1α-гидроксилазу → кальцитриол.'
      ],
      norm: { t: 'Норма', f: ['Кальций и фосфаты плазмы в норме.'] },
      hypo: { t: 'Дефицит (гипопаратиреоз)', f: ['Гипокальциемия, гиперфосфатемия.', 'Тетания, ларингоспазм.'] },
      hyper: { t: 'Избыток (гиперпаратиреоз)', f: ['Гиперкальциемия, гипофосфатемия.', 'Гиперкальциурия, камни.'] },
      hl: { norm: [], hypo: ['kidney', 'bones'], hyper: ['kidney', 'bones'] },
      routes: [{ c: RC.paraKid, n: 8, sp: .2, ph: 0 }, { c: RC.paraBones, n: 6, sp: .16, ph: .3 }],
      labs: [['ПТГ', 902, 322], ['Ca²⁺ из кости', 1042, 462], ['ДИК: ↑ Ca²⁺ (TRPV5) · ПИК: ↓ фосфатов (NaPi-IIa)', 900, 492]]
    },
    calc: {
      short: 'Кальцитонин', name: 'Кальцитонин', color: '#94a3b8', colL: '#e2e8f0', src: 'Парафолликулярные C-клетки щитовидной железы',
      mech: [
        'Рецепторы на толстом восходящем колене и ДИК.',
        'Тормозит реабсорбцию Ca²⁺ и фосфатов — слабый антагонист ПТГ.'
      ],
      norm: { t: 'Норма', f: ['Слабое участие в обмене Ca²⁺; эффект перекрывается ПТГ и кальцитриолом.'] },
      hypo: { t: 'Дефицит', f: ['Полностью компенсируется (ПТГ и кальцитриол).'] },
      hyper: { t: 'Избыток', f: ['Умеренный диуретический эффект.', 'Умеренный гипокальциемический эффект.'] },
      hl: { norm: [], hypo: ['kidney'], hyper: ['kidney'] },
      routes: [{ c: RC.calcKid, n: 7, sp: .2, ph: 0 }],
      labs: [['Кальцитонин', 938, 392], ['↓ реабсорбция Ca²⁺ и фосфатов (ТАЛ, ДИК)', 880, 500]]
    }
  };
  /* --- отрисовка органов (только в paint) --- */
  function pOrgans(ctx) {
    /* печень */
    ctx.save(); ctx.beginPath(); tracePath(ctx, liverC.pts, true);
    const lg = ctx.createLinearGradient(100, 100, 240, 196); lg.addColorStop(0, '#b45309'); lg.addColorStop(1, '#7c2d12');
    ctx.fillStyle = lg; ctx.fill(); ctx.strokeStyle = 'rgba(253,186,116,.7)'; ctx.lineWidth = 2; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(156, 100); ctx.quadraticCurveTo(172, 140, 158, 192); ctx.strokeStyle = 'rgba(120,53,15,.6)'; ctx.lineWidth = 2; ctx.stroke();
    ctx.restore();
    /* гипоталамус + нейрогипофиз */
    ctx.save();
    ellipsePath(ctx, 560, 84, 26, 17, 0); ctx.fillStyle = 'rgba(167,139,250,.34)'; ctx.fill(); ctx.strokeStyle = 'rgba(196,181,253,.8)'; ctx.lineWidth = 1.8; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(548, 78); ctx.quadraticCurveTo(560, 72, 572, 78); ctx.strokeStyle = 'rgba(221,214,254,.6)'; ctx.lineWidth = 1.2; ctx.stroke();
    tube(ctx, infC, 5, 'rgba(196,181,253,.7)');
    ctx.beginPath(); ctx.arc(640, 90, 13, 0, TAU); ctx.fillStyle = 'rgba(56,189,248,.5)'; ctx.fill(); ctx.strokeStyle = '#bae6fd'; ctx.lineWidth = 1.8; ctx.stroke();
    for (const [dx, dy] of [[-4, -3], [3, 2], [-1, 5]]) { ctx.beginPath(); ctx.arc(640 + dx, 90 + dy, 1.8, 0, TAU); ctx.fillStyle = '#e0f2fe'; ctx.fill(); }
    ctx.restore();
    /* лёгкие с хрящевыми кольцами трахеи и объёмом */
    ctx.save();
    rrect(ctx, 893, 90, 14, 38, 6); ctx.fillStyle = '#475569'; ctx.fill(); ctx.strokeStyle = 'rgba(203,213,225,.6)'; ctx.lineWidth = 1.2; ctx.stroke();
    for (let ry = 96; ry <= 120; ry += 6) { ctx.beginPath(); ctx.moveTo(895, ry); ctx.lineTo(905, ry); ctx.strokeStyle = 'rgba(226,232,240,.55)'; ctx.lineWidth = 1.5; ctx.stroke(); }
    for (const c of [lungL, lungR]) {
      ctx.beginPath(); tracePath(ctx, c.pts, true);
      const lgg = ctx.createRadialGradient(895, 160, 10, 900, 170, 90);
      lgg.addColorStop(0, 'rgba(186,230,253,.42)'); lgg.addColorStop(1, 'rgba(59,130,246,.18)');
      ctx.fillStyle = lgg; ctx.fill(); ctx.strokeStyle = 'rgba(191,219,254,.78)'; ctx.lineWidth = 2; ctx.stroke();
    }
    ctx.beginPath(); ctx.moveTo(900, 124); ctx.lineTo(880, 154); ctx.moveTo(900, 124); ctx.lineTo(920, 154);
    ctx.strokeStyle = 'rgba(226,232,240,.65)'; ctx.lineWidth = 2.6; ctx.lineCap = 'round'; ctx.stroke();
    ctx.restore();
    /* щитовидная (3D-градиент + кольца) и паращитовидные */
    ctx.save();
    rrect(ctx, 1070, 114, 12, 68, 5); ctx.fillStyle = 'rgba(100,116,139,.45)'; ctx.fill();
    for (let ry = 122; ry <= 174; ry += 8) { ctx.beginPath(); ctx.moveTo(1071, ry); ctx.lineTo(1081, ry); ctx.strokeStyle = 'rgba(203,213,225,.45)'; ctx.lineWidth = 1.3; ctx.stroke(); }
    const tg = ctx.createLinearGradient(1045, 130, 1106, 176); tg.addColorStop(0, 'rgba(244,114,182,.56)'); tg.addColorStop(1, 'rgba(190,24,93,.38)');
    ellipsePath(ctx, 1058, 152, 13, 24, .32); ctx.fillStyle = tg; ctx.fill(); ctx.strokeStyle = 'rgba(251,207,232,.8)'; ctx.lineWidth = 1.8; ctx.stroke();
    ellipsePath(ctx, 1094, 152, 13, 24, -.32); ctx.fill(); ctx.stroke();
    rrect(ctx, 1065, 146, 22, 10, 4); ctx.fillStyle = 'rgba(244,114,182,.52)'; ctx.fill(); ctx.stroke();
    for (const [px, py] of [[1048, 140], [1052, 166], [1104, 140], [1100, 166]]) { ctx.beginPath(); ctx.arc(px, py, 3.6, 0, TAU); ctx.fillStyle = '#fbbf24'; ctx.fill(); ctx.strokeStyle = '#fef3c7'; ctx.lineWidth = .9; ctx.stroke(); }
    ctx.restore();
    /* сердце */
    ctx.save(); ctx.translate(1080, 330);
    ctx.beginPath(); ctx.moveTo(0, 24);
    ctx.bezierCurveTo(-34, 2, -32, -24, -14, -22); ctx.bezierCurveTo(-4, -20, 0, -12, 0, -10);
    ctx.bezierCurveTo(0, -12, 4, -20, 14, -22); ctx.bezierCurveTo(32, -24, 34, 2, 0, 24); ctx.closePath();
    const hg = ctx.createRadialGradient(-8, -8, 4, 0, 0, 42); hg.addColorStop(0, '#fca5a5'); hg.addColorStop(.5, '#dc2626'); hg.addColorStop(1, '#7f1d1d');
    ctx.fillStyle = hg; ctx.fill(); ctx.strokeStyle = 'rgba(254,202,202,.75)'; ctx.lineWidth = 2; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-6, -20); ctx.lineTo(-8, -32); ctx.moveTo(4, -22); ctx.lineTo(8, -33); ctx.strokeStyle = '#f87171'; ctx.lineWidth = 4; ctx.lineCap = 'round'; ctx.stroke();
    ctx.restore();
    /* кора надпочечников */
    ctx.save(); ctx.beginPath(); tracePath(ctx, adrC.pts, true);
    const ag = ctx.createLinearGradient(560, 234, 610, 274); ag.addColorStop(0, '#fbbf24'); ag.addColorStop(1, '#b45309');
    ctx.fillStyle = ag; ctx.fill(); ctx.strokeStyle = 'rgba(254,243,199,.8)'; ctx.lineWidth = 1.8; ctx.stroke();
    adrLine.stroke(ctx, 2, 'rgba(120,53,15,.55)');
    ctx.restore();
    /* почка */
    ctx.save();
    tube(ctx, hilA, 7, '#dc2626'); tube(ctx, hilV, 7, '#3b82f6');
    ctx.beginPath(); tracePath(ctx, kidC.pts, true);
    const kg = ctx.createRadialGradient(700, 360, 20, 660, 405, 190); kg.addColorStop(0, '#f87171'); kg.addColorStop(.55, '#b91c1c'); kg.addColorStop(1, '#6b1d1d');
    ctx.fillStyle = kg; ctx.fill(); ctx.strokeStyle = 'rgba(254,202,202,.75)'; ctx.lineWidth = 2.2; ctx.stroke();
    ctx.save(); ctx.beginPath(); tracePath(ctx, kidC.pts, true); ctx.clip();
    ellipsePath(ctx, 708, 342, 24, 15, -.4); ctx.fillStyle = 'rgba(255,255,255,.12)'; ctx.fill();
    /* пирамиды */
    ctx.fillStyle = 'rgba(127,29,29,.42)';
    for (const [px, py, pr] of [[680, 330, 16], [704, 372, 15], [692, 418, 15], [668, 462, 14], [640, 494, 12]]) { ctx.beginPath(); ctx.arc(px, py, pr, 0, TAU); ctx.fill(); }
    /* клубочек и каналец */
    ctx.beginPath(); ctx.arc(690, 366, 13, 0, TAU); ctx.fillStyle = 'rgba(244,114,182,.92)'; ctx.fill(); ctx.strokeStyle = 'rgba(252,231,243,.8)'; ctx.lineWidth = 2; ctx.stroke();
    ctx.beginPath(); ctx.arc(690, 366, 5, 0, TAU); ctx.fillStyle = 'rgba(131,24,67,.8)'; ctx.fill();
    kidTub.stroke(ctx, 6, 'rgba(120,53,15,.5)'); kidTub.stroke(ctx, 3.4, 'rgba(253,230,138,.85)');
    ctx.restore();
    ctx.restore();
    /* кишечник */
    ctx.save(); ctx.beginPath(); tracePath(ctx, intC.pts, true);
    const ig = ctx.createLinearGradient(350, 596, 470, 656); ig.addColorStop(0, '#fb923c'); ig.addColorStop(1, '#c2410c');
    ctx.fillStyle = ig; ctx.fill(); ctx.strokeStyle = 'rgba(254,215,170,.75)'; ctx.lineWidth = 2; ctx.stroke();
    ctx.save(); ctx.beginPath(); tracePath(ctx, intC.pts, true); ctx.clip();
    intL1.stroke(ctx, 9, 'rgba(120,53,15,.45)'); intL1.stroke(ctx, 3, 'rgba(255,237,213,.65)');
    intL2.stroke(ctx, 8, 'rgba(120,53,15,.4)');
    ctx.restore();
    ctx.restore();
    /* костный мозг (бедренная кость с окном) */
    ctx.save(); ctx.translate(152, 588); ctx.rotate(-.3);
    rrect(ctx, -11, -44, 22, 88, 10); ctx.fillStyle = 'rgba(231,229,228,.9)'; ctx.fill(); ctx.strokeStyle = 'rgba(148,163,184,.7)'; ctx.lineWidth = 1.6; ctx.stroke();
    for (const [kx, ky, kr] of [[-6, -44, 14], [7, -46, 12], [-5, 45, 14], [7, 46, 12]]) { ctx.beginPath(); ctx.arc(kx, ky, kr, 0, TAU); ctx.fillStyle = 'rgba(231,229,228,.95)'; ctx.fill(); ctx.stroke(); }
    rrect(ctx, -7, -21, 14, 42, 6); ctx.fillStyle = '#b91c1c'; ctx.fill();
    for (const [dx, dy] of [[-2, -12], [2, -2], [-1, 9], [2, 15]]) { ctx.beginPath(); ctx.arc(dx, dy, 2.2, 0, TAU); ctx.fillStyle = '#fca5a5'; ctx.fill(); }
    ctx.restore();
    /* кости */
    ctx.save(); ctx.translate(985, 600);
    for (const rot of [-.5, .62]) {
      ctx.save(); ctx.rotate(rot);
      rrect(ctx, -40, -7, 80, 14, 7); ctx.fillStyle = 'rgba(226,232,240,.9)'; ctx.fill(); ctx.strokeStyle = 'rgba(148,163,184,.7)'; ctx.lineWidth = 1.6; ctx.stroke();
      for (const [kx, ky, kr] of [[-40, -9, 10], [-40, 9, 10], [40, -9, 10], [40, 9, 10]]) { ctx.beginPath(); ctx.arc(kx, ky, kr, 0, TAU); ctx.fillStyle = 'rgba(226,232,240,.95)'; ctx.fill(); ctx.stroke(); }
      ctx.restore();
    }
    ctx.restore();
  }
  addScene({
    id: 'cEndo', W, H,
    init() { bindHover(this, () => ORG.map(o => ({ name: o.name, desc: o.desc, test: (x, y) => ((x - o.ox) / (o.rx + 14)) ** 2 + ((y - o.oy) / (o.ry + 14)) ** 2 <= 1 }))); },
    cacheKey() { return st.hor; },
    paint(ctx) {
      const h = HOR[st.hor];
      /* фон */
      const bg = ctx.createRadialGradient(640, 360, 60, 640, 380, 690);
      bg.addColorStop(0, 'rgba(56,189,248,.08)'); bg.addColorStop(.55, 'rgba(30,41,59,.10)'); bg.addColorStop(1, 'rgba(2,6,23,0)');
      ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
      ctx.save(); ctx.fillStyle = 'rgba(148,163,184,.10)';
      for (let x = 30; x < W; x += 40) for (let y = 30; y < H; y += 40) { ctx.beginPath(); ctx.arc(x, y, 1, 0, TAU); ctx.fill(); }
      ctx.restore();
      /* маршруты активного гормона + стрелки */
      for (const rt of h.routes) {
        rt.c.stroke(ctx, 2.6, h.color, .30);
        const p = rt.c.at(1), q = rt.c.at(.985), a = Math.atan2(p[1] - q[1], p[0] - q[0]);
        ctx.save(); ctx.translate(p[0], p[1]); ctx.rotate(a); ctx.beginPath(); ctx.moveTo(5, 0); ctx.lineTo(-9, -6); ctx.lineTo(-9, 6); ctx.closePath(); ctx.fillStyle = h.color; ctx.globalAlpha = .8; ctx.fill(); ctx.restore();
      }
      pOrgans(ctx);
      /* подписи органов */
      const pO = { size: 11, align: 'center', bg: 'rgba(8,13,26,.82)', bd: 'rgba(148,163,184,.32)' };
      pill(ctx, 'Гипоталамус → нейрогипофиз', 614, 30, Object.assign({}, pO, { bd: 'rgba(167,139,250,.42)', color: '#ddd6fe' }));
      pill(ctx, 'Щитовидная · паращитовидные', 1058, 66, Object.assign({}, pO, { bd: 'rgba(251,191,36,.4)', color: '#fde68a' }));
      pill(ctx, 'Печень', 165, 226, Object.assign({}, pO, { bd: 'rgba(251,146,60,.45)', color: '#fdba74' }));
      pill(ctx, 'Лёгкие · АПФ', 900, 240, Object.assign({}, pO, { bd: 'rgba(147,197,253,.45)', color: '#bfdbfe' }));
      pill(ctx, 'Сердце', 1080, 404, Object.assign({}, pO, { bd: 'rgba(248,113,113,.45)', color: '#fecaca' }));
      pill(ctx, 'Кора надпочечников', 456, 256, Object.assign({}, pO, { bd: 'rgba(251,191,36,.45)', color: '#fde68a' }));
      leader(ctx, 525, 256, 552, 260, 'rgba(251,191,36,.5)');
      pill(ctx, 'Почка', 660, 558, Object.assign({}, pO, { bd: 'rgba(248,113,113,.55)', color: '#fecaca' }));
      pill(ctx, 'Кишечник', 410, 692, Object.assign({}, pO, { bd: 'rgba(251,146,60,.45)', color: '#fdba74' }));
      pill(ctx, 'Красный костный мозг', 150, 672, Object.assign({}, pO, { bd: 'rgba(248,113,113,.45)', color: '#fecaca' }));
      pill(ctx, 'Кости', 985, 670, Object.assign({}, pO, { bd: 'rgba(203,213,225,.4)', color: '#e2e8f0' }));
      /* подписи маршрутов */
      for (const l of h.labs) pill(ctx, l[0], l[1], l[2], { size: 10.5, color: h.colL, align: l[3] || 'center', bg: 'rgba(8,13,26,.82)', bd: h.color + '55' });
    },
    draw(ctx, T) {
      const h = HOR[st.hor], S = ST[st.mode];
      /* кольца на органах-мишенях */
      const hl = h.hl[st.mode] || [];
      const pulse = (Math.sin(T * 2.6) + 1) / 2;
      for (const o of ORG) {
        if (!hl.includes(o.id)) continue;
        ctx.save();
        ctx.beginPath(); ctx.ellipse(o.ox, o.oy, o.rx + 10 + pulse * 4, o.ry + 10 + pulse * 4, 0, 0, TAU);
        ctx.strokeStyle = st.mode === 'hyper' ? 'rgba(248,113,113,.78)' : 'rgba(96,165,250,.78)';
        ctx.lineWidth = 2.2; if (st.mode === 'hypo') ctx.setLineDash([6, 5]);
        ctx.stroke(); ctx.restore();
      }
      /* частицы по маршрутам */
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      for (const rt of h.routes) {
        const n = Math.max(1, Math.round(rt.n * S.k));
        for (let i = 0; i < n; i++) {
          const u = ((T * rt.sp * S.sp + rt.ph + i / n) % 1 + 1) % 1;
          const p = rt.c.at(u);
          glow(ctx, p[0], p[1], 3.3 * S.r, h.color, 8, S.alpha);
        }
      }
      ctx.restore();
      /* бейдж состояния */
      pill(ctx, S.label + ' · ' + h.short, 16, 30, { size: 11.5, bg: 'rgba(8,13,26,.86)', bd: S.bd, color: S.col });
    }
  });
  /* --- сводка по 3 фазам --- */
  const PHASES = [
    { tag: 'Фаза 1 · Фильтрация', cls: 'blue', title: 'СКФ: ПНУП против Ang II + простагландины', hs: ['anp', 'renin', 'prost'], facts: [
      '<b>ПНУП</b> расширяет приносящую и сужает выносящую артериолу → ↑ СКФ и натрийурез.',
      '<b>Ангиотензин II</b> сужает преимущественно выносящую артериолу → сохраняет СКФ при ↓ АД.',
      '<b>PGE₂ / PGI₂</b> расширяют приносящую артериолу → защита клубочка от ишемии.'
    ] },
    { tag: 'Фаза 2 · ПИК', cls: 'gold', title: 'Проксимальный каналец: Ang II + ПТГ', hs: ['renin', 'pth', 'calcitriol'], facts: [
      '<b>Ангиотензин II</b> усиливает реабсорбцию Na⁺ и воды в ПИК.',
      '<b>ПТГ</b> убирает NaPi-IIa → фосфатурия; активирует 1α-гидроксилазу → кальцитриол.',
      '<b>Кальцитриол</b> ↑ реабсорбцию Ca²⁺ и фосфатов, минерализацию костей.'
    ] },
    { tag: 'Фаза 3 · ДИК / СТ', cls: 'violet', title: 'Дистальный каналец и собирательная трубка: альдостерон + АДГ', hs: ['aldo', 'adh', 'calc'], facts: [
      '<b>Альдостерон</b> → MR → ENaC и Na⁺/K⁺-АТФаза: задержка Na⁺ и воды, секреция K⁺ и H⁺.',
      '<b>АДГ</b> → V2 → цАМФ/ПКА → AQP2: ↑ реабсорбция воды.',
      '<b>ПНУП</b> блокирует ENaC и тормозит ренин, альдостерон и АДГ.'
    ] }
  ];
  const infoEl = $('#endoInfo'), stTag = $('#endoStateTag'), stTitle = $('#endoStateTitle'), stFacts = $('#endoStateFacts');
  function refresh() {
    const h = HOR[st.hor], m = st.mode;
    infoEl.innerHTML = '<span class="tag" style="color:' + h.colL + ';border-color:' + h.color + '66;background:' + h.color + '1a">Гормон</span>' +
      '<h3>' + h.name + '</h3>' +
      '<p class="small mut" style="margin-bottom:8px">' + h.src + '</p>' +
      '<h4>Механизм</h4><ul class="facts">' + h.mech.map(x => '<li>' + x + '</li>').join('') + '</ul>';
    const s = h[m];
    stTag.className = 'tag ' + (m === 'norm' ? 'green' : m === 'hypo' ? 'blue' : 'red');
    stTag.textContent = m === 'norm' ? 'Норма' : m === 'hypo' ? 'Гипофункция' : 'Гиперфункция';
    stTitle.textContent = h.short + ' · ' + s.t;
    stFacts.innerHTML = s.f.map(x => '<li>' + x + '</li>').join('');
    $$('#endoChips button').forEach(b => b.classList.toggle('on', b.dataset.h === st.hor));
    $$('#endoPhases [data-h]').forEach(b => b.classList.toggle('on', b.dataset.h === st.hor));
  }
  $('#endoPhases').innerHTML = PHASES.map(p => '<div class="card">' +
    '<span class="tag ' + p.cls + '">' + p.tag + '</span>' +
    '<h3 style="font-size:15px">' + p.title + '</h3>' +
    '<div class="chips" style="margin:8px 0 10px">' + p.hs.map(k => '<button class="chip" data-h="' + k + '"><i style="background:' + HOR[k].color + ';color:' + HOR[k].color + '"></i>' + HOR[k].short + '</button>').join('') + '</div>' +
    '<ul class="facts">' + p.facts.map(x => '<li>' + x + '</li>').join('') + '</ul></div>').join('');
  document.getElementById('tab-3').addEventListener('click', e => {
    const hb = e.target.closest('[data-h]');
    if (hb) { st.hor = hb.dataset.h; refresh(); return; }
    const sb = e.target.closest('[data-st]');
    if (sb) { st.mode = sb.dataset.st; $$('#endoState button').forEach(x => x.classList.toggle('on', x === sb)); refresh(); }
  });
  refresh();
  return { st, HOR, refresh };
})();

/* ============================================================
   ВКЛАДКА 4. ПАТОЛОГИИ ДИУРЕЗА — ПЛЕЕР 15 СЕКУНД
============================================================ */
const DIUR = (() => {
  const W = 1200, H = 720;
  const st = { t: 0, playing: false, syn: 'olig', sub: 'prerenal', drag: false, _uiT: -1, _uiPh: '' };
  const NORM = { bp: 120, eff: 14, gfr: 125, vol: 1.5, dens: 1015, na: 150, flow: 1, cells: 0, glu: 0, stone: 0, pcap: 15, rlo: 1003, rhi: 1030 };
  const PH = ['Норма', 'Механизм поломки', 'Итоговая моча'];
  const PHC = ['#34d399', '#f59e0b', '#f472b6'];
  const CAP_NORM = ['Pкап 60 · Pонк 25 · Pкапс 15', 'Pэфф = +14 мм рт. ст.', 'СКФ 125 мл/мин · диурез 1,5 л/сут'];
  const ANUR_OUT = ['Диурез < 50 мл/сут (часто 0).', 'Не выводятся мочевина, креатинин, K⁺ и H⁺.', 'Уремия · гиперкалиемия (риск остановки сердца в диастолу) · тяжёлый метаболический ацидоз.'];
  const SYND = {
    olig: { subs: {
      prerenal: {
        name: 'Преренальная (шок · кровопотеря)', title: 'Преренальный механизм: гипоперфузия почек', tag: 'РААС ↑ · АДГ ↑ · Ang II ↑',
        mech: ['Кровопотеря, шок или обезвоживание → ↓ ОЦК и ↓ Pкап в капиллярах клубочка.', 'Активируются РААС и АДГ; ангиотензин II спазмирует выносящую артериолу, стараясь сохранить СКФ.', 'При критическом падении почечного кровотока Pэфф падает и СКФ резко снижается; реабсорбция Na⁺ и воды максимальна.'],
        outTitle: 'Скудная концентрированная моча',
        outList: ['Диурез < 400–500 мл/сут.', 'Плотность > 1,025.', 'Na⁺ мочи низкий (максимальная реабсорбция Na⁺ и воды).'],
        cap: { mech: ['Кровопотеря → ↓ АД и ↓ Pкап', 'РААС и АДГ активированы', 'Ang II спазмирует выносящую', 'при критическом ↓ кровотоке', 'СКФ резко падает'], out: ['Олигурия: < 400–500 мл/сут', 'Плотность > 1,025', 'Na⁺ мочи низкий', 'Максимальная реабсорбция', 'Na⁺ и воды'] },
        note: 'Ang II: спазм выносящей артериолы',
        T: { bp: 70, eff: 5, gfr: 28, vol: 0.35, dens: 1028, na: 25, flow: 0.28 }, rlo: 1024, rhi: 1032
      },
      renal: {
        name: 'Ренальная (ОТН · гломерулонефрит)', title: 'Ренальный механизм: ОТН или гломерулонефрит', tag: 'Клетки и цилиндры в просвете',
        mech: ['Острый тубулярный некроз или гломерулонефрит → гибель эпителия канальцев.', 'Слущенные клетки и цилиндры закупоривают просвет → резко растёт Pкапс, ЭФД падает почти до нуля.', 'Канальцы теряют способность реабсорбировать Na⁺ — концентрация Na⁺ в моче высокая.'],
        outTitle: 'Олигурия с высоким Na⁺ мочи',
        outList: ['Диурез < 400–500 мл/сут.', 'Плотность 1,010–1,015.', 'Na⁺ мочи высокий (канальцы повреждены).'],
        cap: { mech: ['ОТН / гломерулонефрит:', 'гибель эпителия канальцев', 'слущенные клетки и цилиндры', 'закупоривают просвет →', '↑ Pкапс, ЭФД → 0, ↓ СКФ'], out: ['Олигурия: < 400–500 мл/сут', 'Na⁺ мочи высокий', 'Канальцы теряют Na⁺', 'Плотность 1,010–1,015'] },
        note: 'Клетки и цилиндры закупоривают просвет',
        T: { bp: 112, eff: 2, gfr: 22, vol: 0.4, dens: 1012, na: 95, flow: 0.22, cells: 1, pcap: 32 }, rlo: 1010, rhi: 1016
      },
      postrenal: {
        name: 'Постренальная (камень · опухоль)', title: 'Постренальный механизм: обструкция оттока', tag: 'Камень / опухоль в мочеточнике',
        mech: ['Камень или опухоль перекрывают мочеточник.', 'Давление ретроградно поднимается до капсулы Боумена → ↑ Pкапс.', 'Pэфф падает, фильтрация останавливается.'],
        outTitle: 'Олигурия при обструкции',
        outList: ['Диурез < 400–500 мл/сут (может дойти до анурии).', 'Плотность 1,012–1,020.', 'Na⁺ мочи вариабельный; после устранения причины диурез восстанавливается.'],
        cap: { mech: ['Камень / опухоль в мочеточнике', 'ретроградное ↑ давления', 'до капсулы Боумена', '↑ Pкапс → ЭФД ↓', 'фильтрация остановлена'], out: ['Олигурия: < 400–500 мл/сут', 'Плотность 1,012–1,020', 'Pкапс высокий', 'Устранение причины —', 'восстановление диуреза'] },
        note: 'Камень перекрывает просвет мочеточника',
        T: { bp: 120, eff: 4, gfr: 25, vol: 0.3, dens: 1016, na: 65, flow: 0.1, pcap: 42, stone: 1 }, rlo: 1012, rhi: 1020
      }
    } },
    anur: { subs: {
      shock: {
        name: 'Шок (АД < 50–60 мм рт. ст.)', title: 'Анурия: АД ниже критического порога', tag: 'ЭФД ≤ 0 · фильтрация стоит',
        mech: ['Систолическое АД < 50–60 мм рт. ст. — ниже критического порога ауторегуляции (60–70 мм рт. ст.).', 'Pкап становится меньше суммы Pонк + Pкапс → ЭФД ≤ 0.', 'Первичная моча не образуется; выведение мочевины, креатинина, K⁺ и H⁺ прекращается.'],
        outTitle: 'Анурия и уремия', outList: ANUR_OUT,
        cap: { mech: ['АД сист. < 50–60 мм рт. ст.', '(ниже порога ауторегуляции', '60–70 мм рт. ст.)', 'Pкап < Pонк + Pкапс → ЭФД ≤ 0', 'фильтрация прекращена'], out: ['Анурия: < 50 мл/сут', 'Моча не образуется', 'Уремия · гиперкалиемия', 'риск остановки сердца', 'тяжёлый метаболический ацидоз'] },
        note: 'ЭФД ≤ 0 — фильтрация стоит',
        T: { bp: 48, eff: -8, gfr: 2, vol: 0.02, dens: 1010, na: 20, flow: 0, pcap: 15 }, rlo: 1008, rhi: 1014
      },
      necrosis: {
        name: 'Тотальный некроз нефронов', title: 'Анурия: тотальный некроз нефронов', tag: 'Нефротоксины · септический шок',
        mech: ['Нефротоксины, септический шок → гибель всех нефронов.', 'Просвет канальцев забит клеточным детритом и цилиндрами.', 'ЭФД ≤ 0, фильтрация прекращена.'],
        outTitle: 'Анурия и уремия', outList: ANUR_OUT,
        cap: { mech: ['Нефротоксины / септический шок', 'тотальный некроз нефронов', 'клеточный детрит и цилиндры', 'закупоривают канальцы', 'ЭФД ≤ 0, фильтрация стоит'], out: ['Анурия: < 50 мл/сут', 'Моча не образуется', 'Уремия · гиперкалиемия', 'риск остановки сердца', 'тяжёлый метаболический ацидоз'] },
        note: 'Тотальный некроз: канальцы забиты детритом',
        T: { bp: 88, eff: -4, gfr: 1, vol: 0.02, dens: 1010, na: 70, flow: 0, cells: 1, pcap: 38 }, rlo: 1008, rhi: 1014
      },
      obstruction: {
        name: 'Полная обструкция мочеточников', title: 'Анурия: полная обструкция', tag: 'Двусторонняя обструкция',
        mech: ['Полная двусторонняя обструкция мочеточников (или обструкция единственной почки).', '↑ Pкапс до уровня Pкап → ЭФД ≤ 0.', 'Фильтрация полностью прекращается.'],
        outTitle: 'Анурия и уремия', outList: ANUR_OUT,
        cap: { mech: ['Полная двусторонняя', 'обструкция мочеточников', '(или единственной почки)', '↑ Pкапс = Pкап →', 'ЭФД ≤ 0, фильтрация стоит'], out: ['Анурия: < 50 мл/сут', 'Моча не образуется', 'Уремия · гиперкалиемия', 'риск остановки сердца', 'тяжёлый метаболический ацидоз'] },
        note: 'Полная обструкция: моча не оттекает',
        T: { bp: 122, eff: -3, gfr: 1, vol: 0.02, dens: 1010, na: 40, flow: 0, pcap: 70, stone: 1 }, rlo: 1008, rhi: 1014
      }
    } },
    poly: { subs: {
      osmotic: {
        name: 'Осмотический (сахарный диабет · маннитол)', title: 'Осмотический диурез', tag: 'Гликемия > 10 ммоль/л · глюкозурия',
        mech: ['Сахарный диабет: гликемия > 10 ммоль/л насыщает SGLT1/SGLT2 в ПИК.', 'Глюкоза остаётся в просвете канальца и удерживает воду силой осмоса.', 'Аналогично действуют маннитол и избыток мочевины.'],
        outTitle: 'Полиурия с высокой плотностью',
        outList: ['Диурез > 2000–2500 мл/сут.', 'Плотность высокая > 1,030.', 'Моча тёмная, с глюкозой (осмотический диурез).'],
        cap: { mech: ['Гликемия > 10 ммоль/л', 'насыщает SGLT1/SGLT2 в ПИК', 'глюкоза остаётся в просвете', 'и удерживает воду осмосом', '(как маннитол / мочевина)'], out: ['Полиурия > 2000–2500 мл/сут', 'Плотность > 1,030', 'Глюкозурия', 'Осмотический диурез'] },
        note: 'Глюкоза удерживает воду осмосом',
        T: { bp: 120, eff: 14, gfr: 135, vol: 3.8, dens: 1032, na: 120, flow: 2.0, glu: 1, pcap: 15 }, rlo: 1028, rhi: 1034
      },
      water: {
        name: 'Водный (несахарный диабет)', title: 'Водный диурез: несахарный диабет', tag: 'АДГ ↓ или дефект V2 / AQP2',
        mech: ['Центральный: дефицит АДГ. Нефрогенный: дефект V2-рецепторов или AQP2 — мутации, литий, гиперкальциемия, гипокалиемия.', 'Стенки собирательных трубок водонепроницаемы, вода не реабсорбируется.', 'Моча разбавленная, низкой плотности.'],
        outTitle: 'Полиурия с критически низкой плотностью',
        outList: ['Диурез 4–20 л/сут (в модели 9,5 л/сут).', 'Плотность 1,001–1,005.', 'Моча светлая.'],
        cap: { mech: ['Дефицит АДГ (центральный НД)', 'или дефект V2 / AQP2:', 'мутации, литий, гиперкальциемия,', 'гипокалиемия (нефрогенный НД)', 'стенки трубочек водонепроницаемы'], out: ['Полиурия: 4–20 л/сут', 'Плотность 1,001–1,005', 'Вода не реабсорбируется', 'Моча светлая'] },
        note: 'AQP2 не встраивается — вода остаётся в просвете',
        T: { bp: 116, eff: 14, gfr: 130, vol: 9.5, dens: 1003, na: 35, flow: 3.2, pcap: 15 }, rlo: 1001, rhi: 1005
      }
    } },
    noct: { subs: {
      cardiac: {
        name: 'Сердечная недостаточность · ранняя ХБП', title: 'Никтурия: ночной диурез больше дневного', tag: 'Ночь > день',
        mech: ['При сердечной или венозной недостаточности днём жидкость задерживается в отёках ног.', 'Ночью лёжа венозный возврат растёт, отёчная жидкость мобилизуется в кровоток → ↑ почечный кровоток и СКФ.', 'Сглаживание циркадного пика АДГ; при ранней ХБП почки выводят осмотическую нагрузку равномерно круглосуточно.'],
        outTitle: 'Ночная полиурия',
        outList: ['Ночной диурез > дневного (в норме дневной 2/3–3/4 суточного).', 'Плотность 1,010–1,020.', 'Частые ночные пробуждения.'],
        cap: { mech: ['Днём жидкость в отёках ног', 'Ночью лёжа: ↑ венозный возврат', 'отёчная жидкость → в кровоток', '↑ почечный кровоток и СКФ', 'сглажен пик АДГ · ранняя ХБП'], out: ['Никтурия: ночь > день', 'Ночной диурез ~60 %', 'Плотность 1,010–1,020'] },
        note: '',
        T: { bp: 128, eff: 14, gfr: 130, vol: 1.9, dens: 1014, na: 130, flow: 1.1, pcap: 15 }, rlo: 1010, rhi: 1020
      }
    } },
    iso: { subs: {
      hypo: {
        name: 'Гипостенурия', title: 'Гипостенурия: нет концентрации, есть разведение', tag: 'Плотность < 1,010–1,012',
        mech: ['Утрачена способность концентрировать мочу: плотность не выше 1,010–1,012.', 'Способность разводить сохранена: плотность падает ниже 1,010.', 'В норме плотность меняется в широких пределах: от 1,003 до 1,030.'],
        outTitle: 'Стойко низкая плотность',
        outList: ['Моча гипотоничная: плотность 1,004–1,009.', 'Диурез 2–3 л/сут.', 'Причина — тубулоинтерстициальные поражения.'],
        cap: { mech: ['Утрачена способность', 'концентрировать мочу (> 1,010)', 'разведение сохранено', '(< 1,010)', 'плотность 1,004–1,009'], out: ['Гипостенурия', 'Плотность 1,004–1,009', 'всегда < 1,010–1,012', 'Диурез 2–3 л/сут'] },
        note: '',
        T: { bp: 120, eff: 13, gfr: 95, vol: 2.3, dens: 1006.5, densAmp: 2.5, na: 70, flow: 1.2, pcap: 15 }, rlo: 1004, rhi: 1010
      },
      iso: {
        name: 'Изостенурия (ХБП · нефросклероз)', title: 'Изостенурия: плотность как у безбелковой плазмы', tag: 'ХБП · нефросклероз',
        mech: ['Гибель большинства нефронов и склероз мозгового вещества разрушают петли Генле и vasa recta.', 'Исчезает осмотический градиент; оставшиеся единичные нефроны работают в режиме гиперфильтрации.', 'Фильтрат проносится слишком быстро и выделяется неизменённым — моча равна безбелковому фильтрату плазмы.'],
        outTitle: 'Монотонная плотность 1,010–1,012',
        outList: ['Плотность одинакова во всех порциях: 1,010–1,012.', 'Диурез 2–3 л/сут.', 'Признак далеко зашедшей ХБП.'],
        cap: { mech: ['ХБП / нефросклероз: гибель', 'нефронов, склероз мозгового', 'вещества → разрушены петли', 'Генле и vasa recta:', 'градиент исчезает'], out: ['Изостенурия', 'Плотность 1,010–1,012', 'во всех порциях', 'Гиперфильтрация оставшихся', 'нефронов, диурез 2–3 л/сут'] },
        note: 'Осмотический градиент мозга исчез',
        T: { bp: 134, eff: 12, gfr: 68, vol: 2.4, dens: 1011, na: 110, flow: 1.6, pcap: 15 }, rlo: 1010, rhi: 1012
      }
    } }
  };
  /* --- геометрия (один раз) --- */
  const G = [330, 320];
  const affC = makeCurve([[24,396],[96,390],[170,376],[240,352],[282,328]], false, 12);
  const effC = makeCurve([[330,320],[306,282],[288,254],[262,236],[232,228]], false, 12);
  const effPeri = makeCurve([[232,228],[208,248],[216,296],[244,340]], false, 10);
  const tubC = makeCurve([[378,326],[418,306],[458,322],[484,364],[482,420],[450,468],[404,480],[372,464],[366,506],[400,544],[456,556],[522,556],[566,530],[578,470],[582,408],[590,356],[620,334],[648,338]], false, 14);
  const cdC = makeCurve([[648,338],[674,372],[678,450],[672,540],[662,620],[656,660]], false, 10);
  const urC = makeCurve([[656,660],[728,684],[810,664],[862,598],[886,472],[908,320],[944,242],[978,246]], false, 14);
  const FLK = makeCurve([[966,246],[992,246],[994,300],[1022,340],[1054,398],[1062,464],[1046,532],[1010,580],[950,580],[914,532],[898,464],[906,398],[938,340],[964,300]], true, 10);
  const U_CELLS = [.14, .3, .54, .72];
  const U_CASTS = [.22, .62];
  const U_GLU = [.06, .18, .3, .42, .54, .66];
  const BUB = (() => { const r = rng(303), a = []; for (let i = 0; i < 14; i++) a.push({ fx: r(), ph: r(), r: 1.6 + r() * 2.2 }); return a; })();
  const densX = d => 830 + clamp((d - 1000) / 32, 0, 1) * 320;
  function densCol(d) {
    const S = [[1001, [246,242,214]], [1008, [252,232,160]], [1015, [250,204,104]], [1022, [232,150,56]], [1030, [158,74,18]], [1034, [120,48,12]]];
    if (d <= S[0][0]) return S[0][1];
    for (let i = 1; i < S.length; i++) if (d <= S[i][0]) { const a = S[i - 1], b = S[i], u = (d - a[0]) / (b[0] - a[0]); return [0, 1, 2].map(j => Math.round(lerp(a[1][j], b[1][j], u))); }
    return S[S.length - 1][1];
  }
  addScene({
    id: 'cDiur', W, H,
    init() { bindHover(this, () => [
      { name: 'Клубочек', desc: 'Фильтрация плазмы: Pэфф = Pкап − Pонк − Pкапс. При Pэфф ≤ 0 первичная моча не образуется.', test: (x, y) => Math.hypot(x - G[0], y - G[1]) < 56 },
      { name: 'Канальцы', desc: 'Реабсорбция и секреция. При ОТН клетки и цилиндры закупоривают просвет и повышают Pкапс.', test: (x, y) => distToCurve(x, y, tubC) < 20 },
      { name: 'Колба итоговой мочи', desc: 'Объём и плотность мочи: осмотический диурез даёт высокую плотность, водный — низкую, ХБП — изостенурию 1,010.', test: (x, y) => inPoly(x, y, FLK.pts) }
    ]); },
    paint(ctx) {
      /* фон */
      const bg = ctx.createRadialGradient(640, 360, 60, 640, 380, 700);
      bg.addColorStop(0, 'rgba(56,189,248,.07)'); bg.addColorStop(.6, 'rgba(30,41,59,.10)'); bg.addColorStop(1, 'rgba(2,6,23,0)');
      ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
      ctx.save(); ctx.fillStyle = 'rgba(148,163,184,.09)';
      for (let x = 30; x < W; x += 40) for (let y = 70; y < H; y += 40) { ctx.beginPath(); ctx.arc(x, y, 1, 0, TAU); ctx.fill(); }
      ctx.restore();
      /* таймлайн */
      rrect(ctx, 24, 28, 1152, 24, 12); ctx.fillStyle = 'rgba(8,13,26,.72)'; ctx.fill(); ctx.strokeStyle = 'rgba(148,163,184,.3)'; ctx.lineWidth = 1; ctx.stroke();
      for (const dx of [331, 792]) { ctx.beginPath(); ctx.moveTo(dx, 28); ctx.lineTo(dx, 52); ctx.strokeStyle = 'rgba(148,163,184,.3)'; ctx.stroke(); }
      txt(ctx, '1 · Норма · 0–4 с', 177, 18, { align: 'center', size: 10.5, color: '#86efac' });
      txt(ctx, '2 · Механизм поломки · 4–10 с', 561, 18, { align: 'center', size: 10.5, color: '#fcd34d' });
      txt(ctx, '3 · Итоговая моча · 10–15 с', 984, 18, { align: 'center', size: 10.5, color: '#f9a8d4' });
      /* манометр АД (база) */
      ctx.save(); ctx.lineCap = 'round';
      ctx.beginPath(); ctx.arc(150, 154, 54, rad(135), rad(405)); ctx.strokeStyle = '#1e293b'; ctx.lineWidth = 10; ctx.stroke();
      const gz = (a, b, c) => { ctx.beginPath(); ctx.arc(150, 154, 54, rad(135 + a / 220 * 270), rad(135 + b / 220 * 270)); ctx.strokeStyle = c; ctx.lineWidth = 6; ctx.stroke(); };
      gz(0, 60, 'rgba(239,68,68,.6)'); gz(60, 90, 'rgba(245,158,11,.6)'); gz(90, 180, 'rgba(52,211,153,.55)'); gz(180, 220, 'rgba(239,68,68,.6)');
      for (const v of [0, 60, 90, 120, 180, 220]) { const a = rad(135 + v / 220 * 270); ctx.beginPath(); ctx.moveTo(150 + Math.cos(a) * 48, 154 + Math.sin(a) * 48); ctx.lineTo(150 + Math.cos(a) * 42, 154 + Math.sin(a) * 42); ctx.strokeStyle = 'rgba(226,232,240,.55)'; ctx.lineWidth = 1.6; ctx.stroke(); }
      ctx.restore();
      txt(ctx, 'Систолическое АД, мм рт. ст.', 150, 80, { align: 'center', size: 10.5, color: '#94a3b8' });
      /* Pэфф (ЭФД) — база */
      txt(ctx, 'Pэфф (ЭФД)', 44, 248, { size: 10.5, color: '#94a3b8' });
      rrect(ctx, 44, 266, 212, 18, 9); ctx.fillStyle = 'rgba(30,41,59,.8)'; ctx.fill(); ctx.strokeStyle = 'rgba(148,163,184,.25)'; ctx.lineWidth = 1; ctx.stroke();
      ctx.beginPath(); ctx.moveTo(128.8, 263); ctx.lineTo(128.8, 287); ctx.strokeStyle = 'rgba(248,250,252,.65)'; ctx.lineWidth = 1.4; ctx.stroke();
      txt(ctx, 'СКФ, мл/мин', 44, 304, { size: 10.5, color: '#94a3b8' });
      /* сосуды */
      tube(ctx, effPeri, 4.5, 'rgba(220,38,38,.45)');
      tube(ctx, affC, 10, '#dc2626', { hi: 'rgba(254,202,202,.5)' });
      tube(ctx, effC, 7, '#dc2626', { hi: 'rgba(254,202,202,.45)' });
      /* капсула Боумена и клубочек */
      ctx.beginPath(); ctx.arc(G[0], G[1], 48, 0, TAU); ctx.fillStyle = 'rgba(56,189,248,.08)'; ctx.fill(); ctx.strokeStyle = 'rgba(125,211,252,.75)'; ctx.lineWidth = 2.2; ctx.stroke();
      ctx.beginPath(); ctx.arc(G[0], G[1], 32, 0, TAU);
      const gg = ctx.createRadialGradient(G[0] - 8, G[1] - 8, 3, G[0], G[1], 34); gg.addColorStop(0, '#fca5a5'); gg.addColorStop(.55, '#dc2626'); gg.addColorStop(1, '#7f1d1d');
      ctx.fillStyle = gg; ctx.fill(); ctx.strokeStyle = 'rgba(254,202,202,.75)'; ctx.lineWidth = 1.8; ctx.stroke();
      for (const [ax, ay, bx, by, cx2, cy2] of [[-16,-10,-6,-20,4,-12],[-14,8,-4,18,6,10],[6,-16,16,-6,12,8],[-2,-2,10,2,2,14]]) { ctx.beginPath(); ctx.moveTo(G[0] + ax, G[1] + ay); ctx.quadraticCurveTo(G[0] + bx, G[1] + by, G[0] + cx2, G[1] + cy2); ctx.strokeStyle = 'rgba(127,29,29,.55)'; ctx.lineWidth = 2; ctx.lineCap = 'round'; ctx.stroke(); }
      /* просвет канальцев, собирательной трубки и мочеточника — бесшовно */
      for (const [c, w] of [[tubC, 13], [cdC, 13], [urC, 11]]) c.stroke(ctx, w + 6, 'rgba(251,191,36,.45)');
      for (const [c, w] of [[tubC, 13], [cdC, 13], [urC, 11]]) c.stroke(ctx, w, 'rgba(12,19,36,.94)');
      /* колба */
      ctx.save(); ctx.beginPath(); tracePath(ctx, FLK.pts, true);
      ctx.fillStyle = 'rgba(148,163,184,.08)'; ctx.fill(); ctx.strokeStyle = 'rgba(190,225,255,.5)'; ctx.lineWidth = 2.2; ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,.30)'; ctx.lineWidth = 2.4; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(922, 470); ctx.lineTo(914, 500); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(932, 430); ctx.lineTo(928, 446); ctx.stroke();
      ctx.restore();
      /* подписи */
      txt(ctx, 'Клубочек', 412, 252, { align: 'center', size: 11, color: '#bae6fd' });
      leader(ctx, 398, 258, 368, 284, 'rgba(125,211,252,.5)');
      pill(ctx, 'Итоговая моча', 980, 222, { align: 'center', size: 11.5, bg: 'rgba(8,13,26,.85)', bd: 'rgba(251,191,36,.45)', color: '#fde68a' });
      const L = (s, x, y) => txt(ctx, s, x, y, { size: 10.5, color: '#94a3b8' });
      L('Диурез', 824, 82); L('Плотность мочи', 824, 148); L('Na⁺ мочи', 1016, 82); L('Pкапс', 1016, 148);
      /* шкала плотности */
      txt(ctx, 'Плотность мочи: норма 1,003–1,030', 1180, 612, { align: 'right', size: 10.5, color: '#94a3b8' });
      ctx.beginPath(); ctx.moveTo(830, 664); ctx.lineTo(1150, 664); ctx.strokeStyle = 'rgba(148,163,184,.5)'; ctx.lineWidth = 1.4; ctx.stroke();
      for (const d of [1000, 1010, 1020, 1030]) { const x = densX(d); ctx.beginPath(); ctx.moveTo(x, 660); ctx.lineTo(x, 668); ctx.strokeStyle = 'rgba(148,163,184,.5)'; ctx.stroke(); txt(ctx, (d / 1000).toFixed(3).replace('.', ','), x, 682, { align: 'center', size: 9.5, color: '#94a3b8' }); }
    },
    draw(ctx, T, dt) {
      if (st.playing) {
        st.t = Math.min(15, st.t + Math.min(.06, dt || .016));
        if (st.t >= 15) { st.playing = false; playBtn.textContent = '▶ Пуск'; }
      }
      const t = st.t;
      const ph = t < 4 ? 0 : t < 10 ? 1 : 2;
      const k = ease(clamp((t - 4) / 6, 0, 1));
      const sub = SYND[st.syn].subs[st.sub];
      const P = {}; for (const key in NORM) P[key] = lerp(NORM[key], sub.T[key] === undefined ? NORM[key] : sub.T[key], k);
      P.rlo = lerp(NORM.rlo, sub.rlo, k); P.rhi = lerp(NORM.rhi, sub.rhi, k);
      const dens = P.dens + (sub.T.densAmp ? Math.sin(T * 1.7) * sub.T.densAmp * k : 0);
      /* таймлайн */
      const xAt = tt => 24 + tt / 15 * 1152;
      ctx.save(); rrect(ctx, 24, 28, 1152, 24, 12); ctx.clip();
      ctx.fillStyle = 'rgba(52,211,153,.22)'; ctx.fillRect(24, 28, clamp(xAt(t), 24, 331) - 24, 24);
      if (t > 4) { ctx.fillStyle = 'rgba(245,158,11,.24)'; ctx.fillRect(331, 28, clamp(xAt(t), 331, 792) - 331, 24); }
      if (t > 10) { ctx.fillStyle = 'rgba(244,114,182,.26)'; ctx.fillRect(792, 28, clamp(xAt(t), 792, 1176) - 792, 24); }
      ctx.restore();
      const mx = xAt(t);
      ctx.save(); ctx.strokeStyle = '#f8fafc'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(mx, 22); ctx.lineTo(mx, 60); ctx.stroke();
      ctx.beginPath(); ctx.arc(mx, 60, 4.5, 0, TAU); ctx.fillStyle = '#f8fafc'; ctx.fill(); ctx.restore();
      /* АД */
      const gCol = P.bp < 60 || P.bp > 180 ? '#ef4444' : P.bp < 90 ? '#f59e0b' : '#34d399';
      const ga = rad(135 + clamp(P.bp, 0, 220) / 220 * 270);
      ctx.save(); ctx.lineCap = 'round';
      ctx.beginPath(); ctx.arc(150, 154, 54, rad(135), ga); ctx.strokeStyle = gCol; ctx.lineWidth = 6; ctx.globalAlpha = .9; ctx.stroke();
      ctx.globalAlpha = 1; ctx.beginPath(); ctx.moveTo(150 + Math.cos(ga) * 40, 154 + Math.sin(ga) * 40); ctx.lineTo(150 + Math.cos(ga) * 58, 154 + Math.sin(ga) * 58); ctx.strokeStyle = '#f8fafc'; ctx.lineWidth = 2.6; ctx.stroke();
      ctx.beginPath(); ctx.arc(150, 154, 5, 0, TAU); ctx.fillStyle = '#f8fafc'; ctx.fill(); ctx.restore();
      txt(ctx, Math.round(P.bp) + ' мм рт. ст.', 150, 228, { align: 'center', size: 16, w: 750, color: gCol });
      /* Pэфф */
      const zx = 128.8, ex = d => 128.8 + clamp(d, -20, 30) / 50 * 212;
      const eCol = P.eff > 2 ? '#34d399' : P.eff > 0 ? '#f59e0b' : '#ef4444';
      ctx.save(); rrect(ctx, 44, 266, 212, 18, 9); ctx.clip();
      ctx.fillStyle = eCol; ctx.globalAlpha = .8; ctx.fillRect(Math.min(zx, ex(P.eff)), 266, Math.abs(ex(P.eff) - zx), 18); ctx.restore();
      txt(ctx, (P.eff >= 0 ? '+' : '−') + Math.abs(P.eff).toFixed(0) + ' мм рт. ст.', 256, 248, { align: 'right', size: 10.5, w: 650, color: eCol });
      /* СКФ */
      txt(ctx, Math.round(P.gfr) + ' мл/мин', 44, 332, { size: 22, w: 750, color: P.gfr < 60 ? '#fca5a5' : '#f0f9ff' });
      /* показатели справа */
      const vTxt = P.vol < 0.1 ? Math.max(0, Math.round(P.vol * 1000)) + ' мл/сут' : P.vol.toFixed(1).replace('.', ',') + ' л/сут';
      const col = densCol(dens);
      txt(ctx, vTxt, 824, 110, { size: 19, w: 750, color: '#f0f9ff' });
      txt(ctx, (dens / 1000).toFixed(3).replace('.', ','), 824, 176, { size: 19, w: 750, color: 'rgb(' + col.join(',') + ')' });
      txt(ctx, Math.round(P.na) + ' ммоль/сут', 1016, 110, { size: 16, w: 750, color: '#f0f9ff' });
      txt(ctx, Math.round(P.pcap) + ' мм рт. ст.', 1016, 176, { size: 16, w: 750, color: P.pcap > 25 ? '#fca5a5' : '#f0f9ff' });
      /* кровь в сосудах */
      const bA = clamp(P.bp / 120, .2, 1.2);
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      const nAff = Math.max(1, Math.round(5 * bA)), nEff = Math.max(1, Math.round(4 * bA));
      for (let i = 0; i < nAff; i++) { const u = ((T * 0.24 * (0.4 + 0.6 * bA) + i / nAff) % 1 + 1) % 1; const p = affC.at(u); glow(ctx, p[0], p[1], 3.2, '#ef4444', 8, .9); }
      for (let i = 0; i < nEff; i++) { const u = ((T * 0.22 * (0.4 + 0.6 * bA) + .3 + i / nEff) % 1 + 1) % 1; const p = effC.at(u); glow(ctx, p[0], p[1], 2.8, '#ef4444', 8, .85); }
      /* ток фильтрата */
      if (P.flow > 0.04) {
        const fl = clamp(P.flow, 0, 3.2);
        const drawFlow = (c, n, sp, ph0, r) => { for (let i = 0; i < n; i++) { const u = ((T * sp + ph0 + i / n) % 1 + 1) % 1; const p = c.at(u); glow(ctx, p[0], p[1], r, '#7dd3fc', 8, .92); } };
        drawFlow(tubC, Math.max(2, Math.round(8 * Math.min(fl, 2.4))), .05 + .045 * fl, 0, 2.9);
        drawFlow(cdC, Math.max(1, Math.round(4 * Math.min(fl, 2.4))), .07 + .05 * fl, .2, 2.7);
        drawFlow(urC, Math.max(1, Math.round(3 * Math.min(fl, 2.4))), .08 + .05 * fl, .1, 2.7);
      }
      /* глюкоза в просвете */
      if (P.glu > 0.05) {
        for (const u0 of U_GLU) { const u = ((u0 + T * 0.045) % 1 + 1) % 1; const p = tubC.at(u); glow(ctx, p[0], p[1], 4.4, '#34d399', 8, .92 * clamp(P.glu * 1.2, 0, 1)); }
      }
      ctx.restore();
      /* клетки и цилиндры */
      if (P.cells > 0.05) {
        const ca = clamp(P.cells, 0, 1);
        ctx.save(); ctx.lineCap = 'round';
        for (const u of U_CELLS) { const p = tubC.at(u); ctx.beginPath(); ctx.arc(p[0], p[1], 5, 0, TAU); ctx.fillStyle = 'rgba(226,232,240,' + (.85 * ca) + ')'; ctx.fill(); ctx.strokeStyle = 'rgba(100,116,139,' + (.8 * ca) + ')'; ctx.lineWidth = 1.2; ctx.stroke(); }
        for (const u of U_CASTS) { const p1 = tubC.at(u), p2 = tubC.at(u + .035); ctx.beginPath(); ctx.moveTo(p1[0], p1[1]); ctx.lineTo(p2[0], p2[1]); ctx.strokeStyle = 'rgba(203,213,225,' + (.55 * ca) + ')'; ctx.lineWidth = 10; ctx.stroke(); ctx.strokeStyle = 'rgba(71,85,105,' + (.6 * ca) + ')'; ctx.lineWidth = 6; ctx.stroke(); }
        ctx.restore();
      }
      /* камень в мочеточнике */
      if (P.stone > 0.05) {
        const s = clamp(P.stone, 0, 1); const p = urC.at(.45);
        ctx.save(); ctx.translate(p[0], p[1]); ctx.rotate(.25);
        ellipsePath(ctx, 0, 0, 15 * s, 11 * s, 0); ctx.fillStyle = '#a8a29e'; ctx.fill(); ctx.strokeStyle = '#f1f5f9'; ctx.lineWidth = 1.6; ctx.stroke();
        ctx.beginPath(); ctx.moveTo(-6 * s, -3 * s); ctx.lineTo(2 * s, 1 * s); ctx.lineTo(7 * s, -4 * s); ctx.strokeStyle = 'rgba(68,64,60,.8)'; ctx.lineWidth = 1.4; ctx.stroke();
        ctx.restore();
      }
      /* колба: жидкость */
      const frac = clamp((Math.log10(Math.max(.02, P.vol)) + 1.7) / 3.0, .04, .92);
      const top = 578 - frac * 312;
      ctx.save(); ctx.beginPath(); tracePath(ctx, FLK.pts, true); ctx.clip();
      const lg = ctx.createLinearGradient(0, top, 0, 580);
      lg.addColorStop(0, 'rgba(' + col[0] + ',' + col[1] + ',' + col[2] + ',.82)');
      lg.addColorStop(1, 'rgba(' + Math.max(0, col[0] - 34) + ',' + Math.max(0, col[1] - 30) + ',' + Math.max(0, col[2] - 22) + ',.95)');
      ctx.fillStyle = lg; ctx.fillRect(890, top, 186, 582 - top);
      ctx.beginPath(); ctx.moveTo(890, top);
      for (let x = 890; x <= 1076; x += 8) ctx.lineTo(x, top + Math.sin(x * .09 + T * 1.8) * 2.4);
      ctx.lineTo(1076, top + 7); ctx.lineTo(890, top + 7); ctx.closePath(); ctx.fillStyle = 'rgba(255,255,255,.18)'; ctx.fill();
      if (frac > .16) { for (const b of BUB) { const bx = 936 + b.fx * 58; const by = 574 - ((T * .36 + b.ph) % 1) * Math.max(8, 572 - top - 4); if (by < top + 6) continue; ctx.beginPath(); ctx.arc(bx, by, b.r, 0, TAU); ctx.fillStyle = 'rgba(255,255,255,.30)'; ctx.fill(); } }
      ctx.restore();
      /* пульс колбы в фазе «итог» (не задевает подписи) */
      if (ph === 2) {
        const pu = (Math.sin(T * 3) + 1) / 2;
        ctx.save(); ctx.beginPath(); ctx.ellipse(980, 420, 88 + pu * 7, 152 + pu * 6, 0, 0, TAU);
        ctx.strokeStyle = 'rgba(244,114,182,' + (.62 - pu * .4) + ')'; ctx.lineWidth = 2.2; ctx.stroke(); ctx.restore();
      }
      /* шкала плотности */
      const x1 = densX(P.rlo), x2 = densX(P.rhi);
      ctx.save(); rrect(ctx, x1, 653, Math.max(4, x2 - x1), 12, 6); ctx.fillStyle = 'rgba(52,211,153,.28)'; ctx.fill(); ctx.strokeStyle = 'rgba(52,211,153,.6)'; ctx.lineWidth = 1; ctx.stroke(); ctx.restore();
      const dx = densX(dens);
      ctx.save(); ctx.beginPath(); ctx.arc(dx, 659, 5.5, 0, TAU); ctx.fillStyle = '#f8fafc'; ctx.fill(); ctx.strokeStyle = '#0b1120'; ctx.lineWidth = 2; ctx.stroke(); ctx.restore();
      /* пояснение у канальцев */
      if (sub.note && k > 0.12) txt(ctx, sub.note, 430, 594, { align: 'center', size: 11.5, w: 650, color: '#fde68a', alpha: clamp(k * 1.4, 0, 1) });
      /* живой виджет «Баланс сил Старлинга» в центре (когда не никтурия) */
      if (st.syn !== 'noct') {
        ctx.save();
        rrect(ctx, 396, 64, 280, 156, 18); ctx.fillStyle = 'rgba(8,13,26,.68)'; ctx.fill(); ctx.strokeStyle = 'rgba(148,163,184,.28)'; ctx.lineWidth = 1; ctx.stroke();
        txt(ctx, 'Баланс сил Старлинга (мм рт. ст.)', 536, 84, { align: 'center', size: 11.2, w: 700, color: '#7dd3fc' });
        const pcapBar = clamp(P.pcap, 0, 75), pkap = clamp(P.bp * 0.5, 18, 70), ponk = 25;
        const bars = [['Pкап (гидр.)', pkap, '#ef4444'], ['Pонк (белки)', ponk, '#a78bfa'], ['Pкапс (отток)', pcapBar, '#f59e0b'], ['Pэфф (нетто)', P.eff, P.eff > 2 ? '#34d399' : '#f87171']];
        bars.forEach(([nm, val, cl], i) => {
          const y = 110 + i * 26, bw = clamp(Math.abs(val), 0, 70) / 70 * 110;
          txt(ctx, nm, 488, y, { align: 'right', size: 10.5, color: '#cbd5e1' });
          rrect(ctx, 496, y - 6, Math.max(4, bw), 12, 6); ctx.fillStyle = cl; ctx.fill();
          txt(ctx, (val >= 0 && i === 3 ? '+' : '') + Math.round(val), 504 + Math.max(4, bw), y, { size: 10.5, w: 700, color: '#f1f5f9' });
        });
        ctx.restore();
      }
      /* виджет «День → Ночь» для никтурии */
      if (st.syn === 'noct') {
        ctx.save();
        rrect(ctx, 396, 64, 264, 168, 18); ctx.fillStyle = 'rgba(8,13,26,.6)'; ctx.fill(); ctx.strokeStyle = 'rgba(148,163,184,.28)'; ctx.lineWidth = 1; ctx.stroke();
        txt(ctx, 'День → Ночь', 528, 84, { align: 'center', size: 11.5, w: 700, color: '#c4b5fd' });
        const df = lerp(.70, .40, k), nf = 1 - df;
        ctx.globalAlpha = 1 - k; ctx.beginPath(); ctx.arc(432, 122, 11, 0, TAU); ctx.fillStyle = '#fbbf24'; ctx.fill();
        for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; ctx.beginPath(); ctx.moveTo(432 + Math.cos(a) * 15, 122 + Math.sin(a) * 15); ctx.lineTo(432 + Math.cos(a) * 20, 122 + Math.sin(a) * 20); ctx.strokeStyle = '#fbbf24'; ctx.lineWidth = 2; ctx.stroke(); }
        ctx.globalAlpha = k; ctx.beginPath(); ctx.arc(624, 124, 12, 0, TAU); ctx.fillStyle = '#c7d2fe'; ctx.fill();
        ctx.globalAlpha = 1;
        const base = 196, H2 = 104;
        const bar = (cx, f, c) => { const h = Math.max(4, f * H2); rrect(ctx, cx - 19, base - h, 38, h, 8); ctx.fillStyle = c; ctx.fill(); txt(ctx, Math.round(f * 100) + ' %', cx, base - h - 12, { align: 'center', size: 11, w: 700, color: '#f1f5f9' }); };
        bar(474, df, 'rgba(251,191,36,.85)'); bar(582, nf, 'rgba(129,140,248,.85)');
        txt(ctx, 'День', 474, 212, { align: 'center', size: 11, color: '#fcd34d' });
        txt(ctx, 'Ночь', 582, 212, { align: 'center', size: 11, color: '#c7d2fe' });
        ctx.restore();
      }
      /* фазовые подписи слева */
      const caps = ph === 0 ? CAP_NORM : ph === 1 ? sub.cap.mech : sub.cap.out;
      txt(ctx, PH[ph], 24, 426, { size: 11.5, w: 750, color: PHC[ph] });
      for (let i = 0; i < caps.length; i++) txt(ctx, caps[i], 24, 450 + i * 20, { size: 11.5, color: '#e2e8f0' });
      syncUI(ph);
    }
  });
  /* ---------- DOM: плеер, чипы, карточки, таблица ---------- */
  const playBtn = $('#diurPlay'), slider = $('#diurTime'), lbl = $('#diurTimeLbl'), phTag = $('#diurPhaseTag');
  const subEl = $('#diurSub'), synEl = $('#diurSyn');
  const phaseOf = t => t < 4 ? 0 : t < 10 ? 1 : 2;
  function syncUI(ph) {
    ph = ph === undefined ? phaseOf(st.t) : ph;
    if (Math.abs(st.t - st._uiT) < .025 && ph === st._uiPh) return;
    st._uiT = st.t; st._uiPh = ph;
    if (!st.drag) slider.value = st.t.toFixed(2);
    lbl.textContent = st.t.toFixed(1).replace('.', ',') + ' с / 15 с';
    phTag.textContent = (ph + 1) + ' · ' + PH[ph];
    phTag.style.color = PHC[ph]; phTag.style.borderColor = PHC[ph] + '88'; phTag.style.background = PHC[ph] + '1a';
  }
  function renderSubs() {
    const subs = SYND[st.syn].subs;
    subEl.innerHTML = Object.keys(subs).map(id => '<button class="chip' + (id === st.sub ? ' on' : '') + '" data-sub="' + id + '">' + subs[id].name + '</button>').join('');
  }
  function refreshInfo() {
    const sub = SYND[st.syn].subs[st.sub];
    $('#diurTag').textContent = sub.tag;
    $('#diurTitle').textContent = sub.title;
    $('#diurMech').innerHTML = sub.mech.map(x => '<li>' + x + '</li>').join('');
    $('#diurOutTitle').textContent = sub.outTitle;
    $('#diurOut').innerHTML = sub.outList.map(x => '<li>' + x + '</li>').join('');
    $$('#diurSyn button').forEach(b => b.classList.toggle('on', b.dataset.syn === st.syn));
    $$('#diurSub button').forEach(b => b.classList.toggle('on', b.dataset.sub === st.sub));
    $$('#diurTable tbody tr').forEach(tr => tr.classList.toggle('on', tr.dataset.syn === st.syn && tr.dataset.sub === st.sub));
  }
  function select(syn, sub) {
    if (!SYND[syn] || !SYND[syn].subs[sub]) return;
    st.syn = syn; st.sub = sub; st.t = 0; st.playing = true;
    st._uiT = -1; st._uiPh = '';
    playBtn.textContent = '❚❚ Пауза';
    renderSubs(); refreshInfo(); syncUI(0);
  }
  playBtn.addEventListener('click', () => {
    if (!st.playing && st.t >= 14.99) { st.t = 0; st._uiT = -1; }
    st.playing = !st.playing;
    playBtn.textContent = st.playing ? '❚❚ Пауза' : '▶ Пуск';
    syncUI();
  });
  slider.addEventListener('pointerdown', () => { st.drag = true; });
  window.addEventListener('pointerup', () => { if (st.drag) { st.drag = false; syncUI(); } });
  slider.addEventListener('input', () => { st.t = clamp(parseFloat(slider.value) || 0, 0, 15); st._uiT = -1; syncUI(); });
  synEl.addEventListener('click', e => { const b = e.target.closest('[data-syn]'); if (b) select(b.dataset.syn, Object.keys(SYND[b.dataset.syn].subs)[0]); });
  subEl.addEventListener('click', e => { const b = e.target.closest('[data-sub]'); if (b) select(st.syn, b.dataset.sub); });
  const ROWS = [
    ['olig', 'prerenal', 'Олигурия · преренальная', '< 400–500 мл/сут', '> 1,025', 'низкий', '↓ Pкап (шок, кровопотеря) → РААС/АДГ, Ang II спазмирует выносящую; максимальная реабсорбция Na⁺ и воды'],
    ['olig', 'renal', 'Олигурия · ренальная', '< 400–500 мл/сут', '1,010–1,015', 'высокий', 'ОТН или гломерулонефрит: слущенные клетки и цилиндры → ↑ Pкапс, ЭФД ≈ 0; канальцы теряют Na⁺'],
    ['olig', 'postrenal', 'Олигурия · постренальная', '< 400–500 мл/сут', '1,012–1,020', 'вариабельный', 'Камень или опухоль → ретроградное ↑ Pкапс до капсулы Боумена; фильтрация останавливается'],
    ['anur', 'shock', 'Анурия', '< 50 мл/сут', '1,010', '—', 'АД < 50–60 мм рт. ст. → ЭФД ≤ 0; или тотальный некроз нефронов, или полная обструкция; уремия, гиперкалиемия, ацидоз'],
    ['poly', 'osmotic', 'Полиурия · осмотическая', '> 2000–2500 мл/сут', '> 1,030', 'норма / ↑', 'Гликемия > 10 ммоль/л насыщает SGLT1/SGLT2 → глюкоза удерживает воду (маннитол, мочевина)'],
    ['poly', 'water', 'Полиурия · водная', '4–20 л/сут', '1,001–1,005', 'низкий', 'Дефицит АДГ или дефект V2-рецепторов / AQP2 → стенки трубочек водонепроницаемы'],
    ['noct', 'cardiac', 'Никтурия', 'ночь > день (норма: день 2/3–3/4)', '1,010–1,020', 'норма', 'Ночью лёжа ↑ венозный возврат и СКФ (отёки); сглажен ночной пик АДГ; ранняя ХБП'],
    ['iso', 'hypo', 'Гипостенурия', '2–3 л/сут', '1,004–1,009 (< 1,010)', 'вариабельный', 'Концентрация утрачена (> 1,010), разведение сохранено (< 1,010)'],
    ['iso', 'iso', 'Изостенурия', '2–3 л/сут', '1,010–1,012 монотонно', 'норма', 'ХБП / нефросклероз: гибель нефронов → нет градиента; гиперфильтрация, моча = безбелковый фильтрат плазмы']
  ];
  const tb = $('#diurTable tbody');
  tb.innerHTML = ROWS.map(r => '<tr data-syn="' + r[0] + '" data-sub="' + r[1] + '"><td>' + r[2] + '</td><td class="nowrap">' + r[3] + '</td><td class="nowrap">' + r[4] + '</td><td class="nowrap">' + r[5] + '</td><td>' + r[6] + '</td></tr>').join('');
  tb.addEventListener('click', e => { const tr = e.target.closest('tr[data-syn]'); if (tr) select(tr.dataset.syn, tr.dataset.sub); });
  renderSubs(); refreshInfo(); syncUI(0);
  return { st, SYND, select };
})();


/* ============================================================
   ВКЛАДКА 5. ОТ КРОВИ ДО МОЧИ · 3D-ПУТЬ (cPath3D)
============================================================ */
const PATH3D = (() => {
  const W = 1200, H = 720;
  const st = {
    stage: 0, filter: 'all', mode: 'norm', tour: false, tourT: 0,
    yaw: 0.12, pitch: -0.05, tyaw: 0.12, tpitch: -0.05,
    zoom: 1, tzoom: 1, drag: false,
    speed: 1, simT: 0,
    pcap: 58, adh: 65,
    drugs: { sglt2: false, furo: false, amil: false },
    layers: { labels: true, flow: true, tgf: true }
  };

  const STAGES = [
    {
      tag: 'Этап 1 из 6 · Приток крови и ЮГА',
      title: 'Почечная артерия → vas afferens → юкстагломерулярный аппарат',
      focus: [148, 246, 12], yaw: 0.16, pitch: -0.05,
      facts: [
        'Около 20–25 % сердечного выброса (~1100–1200 мл/мин, плазмоток ~625 мл/мин) поступает в почки по <i>a. renalis</i>.',
        'В стенке <i>vas afferens</i> лежат <b>ЮГ-клетки</b> с гранулами ренина; рядом — <b>клетки Гурмагтига</b> (экстрагломерулярный мезангий) и <b>macula densa</b>.',
        'Приносящая артериола шире выносящей, что создаёт высокое фильтрационное давление в клубочке (55–60 мм рт. ст.).'
      ],
      gate: [
        '<b>Ещё в крови:</b> двояковогнутые эритроциты, альбумин (~69 кДа), глобулины, H₂O, Na⁺/Cl⁻, глюкоза, мочевина, K⁺, H⁺.',
        '<b>Тубулогломерулярная обратная связь (ТГОС):</b> macula densa считывает NaCl в ТАЛ и регулирует тонус <i>vas afferens</i> (аденозин/АТФ/NO).'
      ]
    },
    {
      tag: 'Этап 2 из 6 · Клубочковый фильтр',
      title: 'Трёхслойный барьер, мезангий и подоциты',
      focus: [276, 256, 14], yaw: -0.10, pitch: -0.07,
      facts: [
        '<b>Слой 1 — фенестрированный эндотелий</b> (поры 70–100 нм без диафрагм) + отрицательно заряженный гликокаликс.',
        '<b>Слой 2 — ГБМ</b> (<i>lamina rara interna, lamina densa, lamina rara externa</i>): коллаген IV, ламинин, гепарансульфат («−» заряд).',
        '<b>Слой 3 — подоциты:</b> первичные отростки и педицелы со щелевыми диафрагмами (нефрин, подоцин, 25–40 нм); внутри петель — <b>мезангиальные клетки</b>.'
      ],
      gate: [
        '<b>Застревает (в vas efferens):</b> эритроциты (7–8 мкм), лейкоциты, тромбоциты, альбумин (~69 кДа) и крупные белки.',
        '<b>Проходит в капсулу Боумена:</b> H₂O, Na⁺, Cl⁻, K⁺, HCO₃⁻, глюкоза, аминокислоты, мочевина, креатинин (~180 л/сут, 300 мОсм/л).'
      ]
    },
    {
      tag: 'Этап 3 из 6 · Проксимальный каналец (S1–S3)',
      title: 'Щёточная каёмка, митохондрии, изоосмотическая реабсорбция и секреция',
      focus: [452, 266, 18], yaw: 0.06, pitch: -0.06,
      facts: [
        'Плотная <b>щёточная каёмка</b> (микроворсинки ×30–40) и базальный лабиринт с митохондриями (Na⁺/K⁺-АТФаза) возвращают <b>65–70 %</b> воды (AQP1) и Na⁺ (NHE3).',
        '<b>SGLT2 / SGLT1</b> реабсорбируют 100 % глюкозы (Tm = 375 мг/мин); <b>мегалин/кубилин</b> захватывают следы пептидов; клаудин-2 обеспечивает парацеллюлярный поток.',
        '<b>Активная секреция:</b> OAT1/OAT3 (органические кислоты, диуретики, мочевая к-та), OCT2 (креатинин, основания), H⁺ и NH₃.'
      ],
      gate: [
        '<b>Всасывается в перитубулярные капилляры:</b> 100 % глюкозы и аминокислот, 65–70 % H₂O и Na⁺/Cl⁻, ~85 % HCO₃⁻ (объём падает 180 → ~54 л/сут).',
        '<b>При сахарном диабете или блокаде SGLT2:</b> глюкоза остаётся в просвете и удерживает воду осмосом.'
      ]
    },
    {
      tag: 'Этап 4 из 6 · Петля Генле и vasa recta',
      title: 'Противоточный множитель и белок Тамма–Хорсфалла (300 → 1200–1400 мОсм/л)',
      focus: [544, 520, 8], yaw: -0.08, pitch: 0.08,
      facts: [
        '<b>Тонкое нисходящее колено:</b> плоский эпителий, AQP1 → выход воды, моча концентрируется до ~1200 мОсм/л.',
        '<b>Тонкое восходящее:</b> ClC-Ka (выход NaCl без воды); <b>Толстое восходящее (ТАЛ):</b> NKCC2 + ROMK (+10 мВ в просвете толкает Ca²⁺/Mg²⁺ через клаудины-16/19) и секреция уромодулина (Тамма–Хорсфалла).',
        '<b>Vasa recta:</b> нисходящая ветвь (UT-B, AQP1, перициты) и восходящая (фенестры 50–80 нм) сохраняют мозговой градиент.'
      ],
      gate: [
        '<b>В интерстиций мозга:</b> H₂O (нисходящее) и ~25 % NaCl (ТАЛ, блокируется фуросемидом); к выходу из петли моча разводится до ~100 мОсм/л.',
        '<b>Остаётся:</b> мочевина, креатинин и часть воды для финальной гормональной настройки.'
      ]
    },
    {
      tag: 'Этап 5 из 6 · ДКТ, главные и вставочные клетки',
      title: 'Тонкая гормональная настройка: NCC, TRPV5, ENaC, AQP2, H⁺-АТФаза',
      focus: [792, 320, 14], yaw: 0.12, pitch: -0.04,
      facts: [
        '<b>ДКТ:</b> NCC (~5 % NaCl, мишень тиазидов) и ПТГ-зависимый транспорт Ca²⁺ (TRPV5 → кальбиндин → NCX1/PMCA).',
        '<b>Главные клетки СТ:</b> альдостерон → ENaC (блокируется амилоридом) + ROMK (секреция K⁺); <b>АДГ</b> → V2 → цАМФ → встраивание <b>AQP2</b> (AQP3/4 базально).',
        '<b>α/β-вставочные клетки:</b> H⁺-АТФаза, AE1 и пендрин регулируют pH; в <b>IMCD</b> переносчики <b>UT-A1/3</b> рециркулируют мочевину в интерстиций.'
      ],
      gate: [
        '<b>Всасывается по команде:</b> вода (AQP2 при АДГ), Na⁺ (ENaC при альдостероне), Ca²⁺ (ПТГ), мочевина (UT-A1/3).',
        '<b>Секретируется в мочу:</b> избыток K⁺, ионы H⁺ и NH₄⁺ для буферизации кислот.'
      ]
    },
    {
      tag: 'Этап 6 из 6 · Почечный сосочек, чашечка и итоговая моча',
      title: 'Area cribrosa сосочка → свод малой чашечки → мочеточник → колба',
      focus: [960, 560, 10], yaw: 0.15, pitch: 0.04,
      facts: [
        'На верхушке пирамиды (<b>почечный сосочек</b>) протоки Беллини открываются через поры <b>area cribrosa</b> в малую чашечку.',
        'В своде чашечки (<b>fornix</b>) клетки-пейсмекеры (2–6 импульсов/мин) запускают перистальтику, а <b>уротелий</b> с бляшками уроплакинов не пропускает мочу обратно.',
        'Из первичной мочи (180 л/сут в норме) выделяется <b>0,5–12 л/сут</b> конечной мочи в зависимости от АДГ, осмоса и диуретиков.'
      ],
      gate: [
        '<b>В норме нет в моче:</b> эритроцитов, белка (> 150 мг/сут) и глюкозы.',
        '<b>При повреждении ГБМ:</b> альбуминурия и гематурия; <b>при диабете / SGLT2i:</b> глюкозурия; <b>при фуросемиде / ↓ АДГ:</b> полиурия.'
      ]
    }
  ];

  function computePhys() {
    const pEff = Math.max(2, st.pcap - 15 - 28); // Старлинг: Pкап - Pбоум(15) - πкап(28)
    const kfMul = st.mode === 'gbm' ? 0.62 : st.mode === 'dm' ? 1.14 : 1.0;
    const gfr = Math.round(clamp(pEff * 8.33 * kfMul, 18, 175));
    const primVol = +(gfr * 1.44).toFixed(0);
    const pctFrac = (st.mode === 'dm' ? 0.61 : 0.70) - (st.drugs.sglt2 ? 0.07 : 0);
    const pctVol = Math.round(primVol * (1 - pctFrac));
    const loopReabs = st.drugs.furo ? 0.24 : 0.54;
    const loopVol = Math.max(8, Math.round(pctVol * (1 - loopReabs)));

    const adhFactor = st.adh / 100; // 0 -> водная полиурия, 1 -> концентрированная моча
    let finalVol = lerp(9.5, 0.75, Math.pow(adhFactor, 0.68)) * (gfr / 125);
    if (st.mode === 'dm') finalVol += 2.3;
    if (st.drugs.sglt2) finalVol += 1.4;
    if (st.drugs.furo) finalVol += 3.2;
    if (st.drugs.amil) finalVol += 0.55;
    if (st.mode === 'gbm') finalVol *= 0.88;
    finalVol = clamp(+finalVol.toFixed(1), 0.4, 14.5);

    const maxOsm = st.drugs.furo ? 420 : 1320;
    const uOsm = Math.round(lerp(75, maxOsm, Math.pow(adhFactor, 0.85)) / (st.mode === 'dm' ? 1.35 : 1));
    const uSG = (1 + uOsm * 0.000026).toFixed(3);
    const reabsPct = Math.min(99.7, Math.max(82, ((1 - finalVol / Math.max(1, primVol)) * 100))).toFixed(1);

    return { gfr, primVol, pctVol, loopVol, finalVol, uOsm, uSG, reabsPct, pEff };
  }

  function fastGlow(ctx, x, y, r, col, alpha = 1) {
    ctx.save();
    ctx.globalAlpha = alpha * 0.28;
    ctx.beginPath(); ctx.arc(x, y, r * 2.1, 0, TAU); ctx.fillStyle = col; ctx.fill();
    ctx.globalAlpha = alpha;
    ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fillStyle = col; ctx.fill();
    ctx.globalAlpha = alpha * 0.65;
    ctx.beginPath(); ctx.arc(x - r * 0.28, y - r * 0.28, r * 0.36, 0, TAU); ctx.fillStyle = '#fff'; ctx.fill();
    ctx.restore();
  }

  const proj = (x, y, z, t) => {
    const yaw = st.yaw + Math.sin(t * 0.42) * 0.016;
    const pitch = st.pitch + Math.cos(t * 0.36) * 0.010;
    const dx = x - 600, dy = y - 345, dz = z;
    const cy = Math.cos(yaw), sy = Math.sin(yaw);
    const cp = Math.cos(pitch), sp = Math.sin(pitch);
    const x1 = dx * cy - dz * sy;
    const z1 = dx * sy + dz * cy;
    const y2 = dy * cp - z1 * sp;
    const z2 = dy * sp + z1 * cp;
    const denom = Math.max(220, 1080 - z2);
    const sc = (1080 / denom) * st.zoom;
    return [600 + x1 * sc, 345 + y2 * sc, sc, z2];
  };

  function make3DCurve(pts, closed = false, steps = 12) {
    const c2d = makeCurve(pts.map(p => [p[0], p[1]]), closed, steps);
    const zs = pts.map(p => p[2] || 0);
    const n = c2d.pts.length;
    const zArr = new Array(n);
    for (let i = 0; i < n; i++) {
      const u = i / Math.max(1, n - 1) * (zs.length - 1);
      const k = Math.min(zs.length - 2, Math.floor(u));
      zArr[i] = lerp(zs[k], zs[k + 1], u - k);
    }
    return {
      pts: c2d.pts.map((p, i) => [p[0], p[1], zArr[i]]),
      at(u) {
        const p = c2d.at(u);
        const idx = clamp(u, 0, 1) * (n - 1);
        const k = Math.min(n - 2, Math.floor(idx));
        return [p[0], p[1], lerp(zArr[k], zArr[k + 1], idx - k)];
      }
    };
  }

  const aff3D = make3DCurve([[34,254,8],[106,246,16],[180,244,22],[236,254,14]], false, 10);
  const eff3D = make3DCurve([[310,240,10],[366,204,-14],[436,192,-26],[506,208,-18],[568,236,-10],[632,212,-24],[694,204,-20],[754,224,-14],[810,256,-10]], false, 14);
  const capBasket = [
    make3DCurve([[392,202,-18],[418,284,-10],[464,312,-4],[502,254,-14]], false, 10),
    make3DCurve([[448,196,-22],[468,272,-8],[500,318,0],[532,272,-12]], false, 10),
    make3DCurve([[646,210,-20],[676,292,-6],[722,294,-2],[756,228,-16]], false, 10),
    make3DCurve([[696,206,-18],[716,266,-4],[750,274,-2],[782,240,-14]], false, 8)
  ];
  const vr3D = make3DCurve([[498,210,-18],[508,318,-18],[502,448,-22],[510,564,-18],[538,610,-10],[568,568,-14],[578,443,-18],[586,323,-14],[624,240,-18],[690,228,-16],[752,244,-14],[810,256,-10]], false, 14);
  const vein3D = make3DCurve([[810,256,-10],[870,236,-14],[932,222,-18],[996,214,-22]], false, 10);

  const pct3D = make3DCurve([[318,268,14],[368,292,34],[418,254,10],[466,292,36],[504,256,8],[526,296,24],[518,348,14]], false, 12);
  const dThin3D = make3DCurve([[518,348,14],[510,428,6],[508,518,4],[516,588,10],[540,622,16],[566,592,12],[576,514,8]], false, 12);
  const tal3D = make3DCurve([[576,514,8],[584,423,4],[592,338,10],[606,280,18],[632,258,14]], false, 12);
  const dct3D = make3DCurve([[632,258,14],[664,284,32],[702,252,8],[740,282,30],[776,256,12],[810,268,14]], false, 12);
  const cd3D = make3DCurve([[810,268,14],[816,353,16],[818,453,12],[816,548,10],[828,606,12],[870,632,14],[918,622,12],[954,590,10]], false, 14);
  const tubAll3D = make3DCurve([
    ...pct3D.pts, ...dThin3D.pts.slice(1), ...tal3D.pts.slice(1), ...dct3D.pts.slice(1), ...cd3D.pts.slice(1)
  ], false, 2);

  const FL3_RAW = [[980,552,10],[984,534,10],[996,526,10],[1026,526,10],[1038,534,10],[1042,552,10],[1074,608,14],[1088,656,16],[1074,688,14],[1010,698,12],[948,688,10],[934,656,10],[948,608,10]];

  const rnd3 = rng(909);
  const BUB3 = Array.from({ length: 18 }, () => ({ fx: rnd3(), ph: rnd3(), r: 1.4 + rnd3() * 2.2 }));
  const P_TYPES = [
    { id: 'rbc', col: COL.rbc, r: 5.8, blocked: true },
    { id: 'alb', col: COL.alb, r: 4.8, blocked: true },
    { id: 'water', col: COL.water, r: 3.3, blocked: false },
    { id: 'salt', col: COL.salt, r: 3.5, blocked: false },
    { id: 'glu', col: COL.glu, r: 3.8, blocked: false },
    { id: 'urea', col: COL.urea, r: 3.4, blocked: false },
    { id: 'acid', col: COL.acid, r: 3.2, blocked: false }
  ];
  const particles3 = Array.from({ length: 120 }, (_, i) => {
    const pt = P_TYPES[i % P_TYPES.length];
    return { ...pt, ph: rnd3(), sp: 0.050 + rnd3() * 0.026, zOff: (rnd3() - 0.5) * 18, reabsChance: rnd3() };
  });

  let hitCache = {
    aff: [], eff: [], pct: [], dThin: [], tal: [], dct: [], cd: [],
    glom: [274, 260, 56], pap: [950, 592, 34], flask: []
  };

  function refreshUI() {
    const s = STAGES[st.stage];
    $('#p3Tag').textContent = s.tag;
    $('#p3Title').textContent = s.title;
    $('#p3Facts').innerHTML = s.facts.map(x => `<li>${x}</li>`).join('');
    $('#p3Gate').innerHTML = s.gate.map(x => `<li>${x}</li>`).join('');
    $$('#path3dStages button').forEach(b => b.classList.toggle('on', +b.dataset.st === st.stage));
    $$('#path3dFilter button').forEach(b => b.classList.toggle('on', b.dataset.pf === st.filter));
    $$('#path3dMode button').forEach(b => b.classList.toggle('on', b.dataset.pm === st.mode));
    $$('#path3dSpeed button').forEach(b => b.classList.toggle('on', +b.dataset.sp === st.speed));
    $$('#path3dDrugs button').forEach(b => b.classList.toggle('on', !!st.drugs[b.dataset.drug]));
    $$('#path3dLayers button').forEach(b => b.classList.toggle('on', !!st.layers[b.dataset.lay]));
    const pv = $('#p3PcapVal'); if (pv) pv.textContent = st.pcap + ' мм рт. ст.';
    const av = $('#p3AdhVal'); if (av) av.textContent = st.adh + ' %';
  }

  function distPts(x, y, pts) {
    let best = 1e9;
    for (let i = 0; i < pts.length; i += 2) {
      const d = Math.hypot(x - pts[i][0], y - pts[i][1]);
      if (d < best) best = d;
    }
    return best;
  }

  function drawChevrons(ctx, pts, T, col, step = 12, dir = 1) {
    if (!st.layers.flow || pts.length < 4) return;
    ctx.save();
    ctx.strokeStyle = col; ctx.lineWidth = 1.6; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    const shift = Math.floor((T * 12) % step);
    for (let i = 4 + shift; i < pts.length - 4; i += step) {
      const a = pts[i - 2 * dir] || pts[0], b = pts[i];
      const ang = Math.atan2(b[1] - a[1], b[0] - a[0]);
      const sz = 4.2 * (b[2] || 1);
      ctx.beginPath();
      ctx.moveTo(b[0] - Math.cos(ang - 0.55) * sz, b[1] - Math.sin(ang - 0.55) * sz);
      ctx.lineTo(b[0], b[1]);
      ctx.lineTo(b[0] - Math.cos(ang + 0.55) * sz, b[1] - Math.sin(ang + 0.55) * sz);
      ctx.stroke();
    }
    ctx.restore();
  }

  addScene({
    id: 'cPath3D', W, H,
    init() {
      const cv = this.canvas;
      let start = null;
      cv.style.cursor = 'grab';
      cv.addEventListener('pointerdown', e => {
        cv.setPointerCapture(e.pointerId);
        start = { x: e.clientX, y: e.clientY, y0: st.tyaw, p0: st.tpitch, moved: false };
        st.drag = true; cv.style.cursor = 'grabbing';
      });
      cv.addEventListener('pointermove', e => {
        if (!start) return;
        const dx = e.clientX - start.x, dy = e.clientY - start.y;
        if (Math.hypot(dx, dy) > 5) start.moved = true;
        st.tyaw = clamp(start.y0 + dx * 0.0045, -0.58, 0.58);
        st.tpitch = clamp(start.p0 + dy * 0.0036, -0.36, 0.36);
      });
      const endD = e => {
        if (start && !start.moved) {
          const [x, y] = this.toVirtual(e);
          const pick =
            Math.hypot(x - hitCache.glom[0], y - hitCache.glom[1]) < hitCache.glom[2] ? 1 :
            distPts(x, y, hitCache.aff) < 22 ? 0 :
            distPts(x, y, hitCache.pct) < 24 ? 2 :
            (distPts(x, y, hitCache.dThin) < 22 || distPts(x, y, hitCache.tal) < 22) ? 3 :
            (distPts(x, y, hitCache.dct) < 22 || distPts(x, y, hitCache.cd) < 24) ? 4 :
            (hitCache.flask.length && inPoly(x, y, hitCache.flask)) || Math.hypot(x - hitCache.pap[0], y - hitCache.pap[1]) < 36 ? 5 : -1;
          if (pick >= 0) {
            st.stage = pick; st.tour = false; $('#path3dTour').textContent = '▶ Автотур';
            st.tyaw = STAGES[pick].yaw; st.tpitch = STAGES[pick].pitch;
            refreshUI();
          }
        }
        start = null; st.drag = false; cv.style.cursor = 'grab';
      };
      cv.addEventListener('pointerup', endD);
      cv.addEventListener('pointercancel', endD);
      cv.addEventListener('wheel', e => {
        if (cv.offsetParent === null) return;
        e.preventDefault();
        st.tzoom = clamp(st.tzoom * (e.deltaY < 0 ? 1.08 : 1 / 1.08), 0.82, 1.48);
      }, { passive: false });

      $('#path3dStages').addEventListener('click', e => {
        const b = e.target.closest('[data-st]'); if (!b) return;
        st.stage = +b.dataset.st; st.tour = false; $('#path3dTour').textContent = '▶ Автотур';
        st.tyaw = STAGES[st.stage].yaw; st.tpitch = STAGES[st.stage].pitch;
        refreshUI();
      });
      $('#path3dFilter').addEventListener('click', e => {
        const b = e.target.closest('[data-pf]'); if (!b) return;
        st.filter = b.dataset.pf; refreshUI();
      });
      $('#path3dMode').addEventListener('click', e => {
        const b = e.target.closest('[data-pm]'); if (!b) return;
        st.mode = b.dataset.pm; refreshUI();
      });
      $('#path3dTour').addEventListener('click', () => {
        st.tour = !st.tour; st.tourT = 0;
        $('#path3dTour').textContent = st.tour ? '❚❚ Стоп' : '▶ Автотур';
      });
      const rst = $('#path3dReset');
      if (rst) rst.addEventListener('click', () => { st.tyaw = 0.12; st.tpitch = -0.05; st.tzoom = 1; });

      const spEl = $('#path3dSpeed');
      if (spEl) spEl.addEventListener('click', e => {
        const b = e.target.closest('[data-sp]'); if (!b) return;
        st.speed = +b.dataset.sp; refreshUI();
      });
      const drEl = $('#path3dDrugs');
      if (drEl) drEl.addEventListener('click', e => {
        const b = e.target.closest('[data-drug]'); if (!b) return;
        st.drugs[b.dataset.drug] = !st.drugs[b.dataset.drug]; refreshUI();
      });
      const laEl = $('#path3dLayers');
      if (laEl) laEl.addEventListener('click', e => {
        const b = e.target.closest('[data-lay]'); if (!b) return;
        st.layers[b.dataset.lay] = !st.layers[b.dataset.lay]; refreshUI();
      });
      const pcEl = $('#p3Pcap');
      if (pcEl) pcEl.addEventListener('input', () => { st.pcap = +pcEl.value; refreshUI(); });
      const adEl = $('#p3Adh');
      if (adEl) adEl.addEventListener('input', () => { st.adh = +adEl.value; refreshUI(); });

      bindHover(this, () => [
        { name: 'Ультраструктура 3-слойного барьера', desc: 'Крупный план: фенестры эндотелия (70–100 нм) с гликокаликсом, 3 подслоя ГБМ (l. rara interna / densa / externa), щелевые диафрагмы подоцитов (нефрин/подоцин, 25–40 нм).', test: (x, y) => x > 14 && x < 372 && y > 352 && y < 700 },
        { name: 'Приносящая артериола и ЮГА', desc: 'Гладкие миоциты, ЮГ-клетки с гранулами ренина, клетки Гурмагтига и macula densa (тубулогломерулярная обратная связь). Клик — этап 1.', click: true, test: (x, y) => distPts(x, y, hitCache.aff) < 22 },
        { name: 'Почечное тельце, подоциты и мезангий', desc: `Капиллярный клубочек (Pкап ${st.pcap} мм рт. ст.), сократимый мезангий и педицелы подоцитов. Эритроциты и альбумин уходят в vas efferens. Клик — этап 2.`, click: true, test: (x, y) => Math.hypot(x - hitCache.glom[0], y - hitCache.glom[1]) < hitCache.glom[2] },
        { name: 'Проксимальный каналец (S1–S3)', desc: 'Щёточная каёмка ×30–40, базальный лабиринт с митохондриями, SGLT2/1, NHE3, AQP1, мегалин/кубилин, секреция OAT1/3 и OCT2. Клик — этап 3.', click: true, test: (x, y) => distPts(x, y, hitCache.pct) < 24 },
        { name: 'Петля Генле и vasa recta', desc: 'Тонкое нисходящее (AQP1), тонкое восходящее (ClC-Ka), ТАЛ (NKCC2, ROMK +10 мВ, нити Тамма–Хорсфалла), vasa recta с перицитами и UT-B. Клик — этап 4.', click: true, test: (x, y) => distPts(x, y, hitCache.dThin) < 22 || distPts(x, y, hitCache.tal) < 22 },
        { name: 'ДКТ, главные и вставочные клетки СТ', desc: 'NCC, TRPV5 (ПТГ), главные клетки (ENaC, AQP2 при АДГ), α/β-вставочные (H⁺-АТФаза, AE1, пендрин), рециркуляция мочевины UT-A1/3. Клик — этап 5.', click: true, test: (x, y) => distPts(x, y, hitCache.dct) < 22 || distPts(x, y, hitCache.cd) < 24 },
        { name: 'Почечный сосочек (area cribrosa) и чашечка', desc: 'Устья протоков Беллини на верхушке пирамиды, свод малой чашечки (fornix) с пейсмекерами (2–6/мин) и непроницаемый уротелий.', click: true, test: (x, y) => Math.hypot(x - hitCache.pap[0], y - hitCache.pap[1]) < 36 },
        { name: 'Итоговая моча (колба Эрленмейера)', desc: 'Итоговый объём, осмолярность (50–1400 мОсм/л) и плотность в зависимости от Pкап, АДГ, патологий и диуретиков. Клик — этап 6.', click: true, test: (x, y) => hitCache.flask.length && inPoly(x, y, hitCache.flask) }
      ]);
      refreshUI();
    },
    draw(ctx, T, dt) {
      const phys = computePhys();
      st.simT += Math.min(0.05, dt || 0.016) * st.speed * (phys.gfr / 125);
      const sT = st.simT;

      if (st.tour) {
        st.tourT += Math.min(0.05, dt || 0.016);
        if (st.tourT >= 4.2) {
          st.tourT = 0; st.stage = (st.stage + 1) % STAGES.length;
          st.tyaw = STAGES[st.stage].yaw; st.tpitch = STAGES[st.stage].pitch;
          refreshUI();
        }
      }
      st.yaw = lerp(st.yaw, st.tyaw, 0.11);
      st.pitch = lerp(st.pitch, st.tpitch, 0.11);
      st.zoom = lerp(st.zoom, st.tzoom, 0.12);

      /* 1. Анатомический 3D-фон: кора + мозговое вещество + исчерченность пирамиды */
      const cBg = ctx.createLinearGradient(0, 0, 0, 342);
      cBg.addColorStop(0, 'rgba(30,58,95,.38)'); cBg.addColorStop(1, 'rgba(30,58,95,.10)');
      ctx.fillStyle = cBg; ctx.fillRect(0, 0, W, 342);
      const mBg = ctx.createLinearGradient(0, 342, 0, H);
      mBg.addColorStop(0, 'rgba(56,189,248,.08)'); mBg.addColorStop(0.35, 'rgba(139,92,246,.09)'); mBg.addColorStop(0.75, 'rgba(244,114,182,.10)'); mBg.addColorStop(1, 'rgba(239,68,68,.13)');
      ctx.fillStyle = mBg; ctx.fillRect(0, 342, W, H - 342);

      ctx.save();
      ctx.strokeStyle = 'rgba(249,168,212,.05)'; ctx.lineWidth = 1.8;
      for (let rx = 380; rx <= 940; rx += 22) {
        const a = proj(rx, 342, -90, T), b = proj(540 + (rx - 540) * 0.68, 678, -90, T);
        ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
      }
      ctx.strokeStyle = 'rgba(148,163,184,.065)'; ctx.lineWidth = 1;
      for (let gx = -4; gx <= 4; gx++) {
        const a = proj(600 + gx * 140, 678, -140, T), b = proj(600 + gx * 140, 678, 140, T);
        ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
      }
      for (let gz = -120; gz <= 120; gz += 60) {
        const a = proj(60, 678, gz, T), b = proj(1140, 678, gz, T);
        ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
      }
      ctx.restore();

      ctx.save(); ctx.setLineDash([8, 6]); ctx.strokeStyle = 'rgba(148,163,184,.36)'; ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.moveTo(20, 342); ctx.lineTo(1180, 342); ctx.stroke(); ctx.restore();
      txt(ctx, 'КОРА (cortex) · 300 мОсм/л', 1176, 326, { align: 'right', size: 10.2, color: '#7dd3fc' });
      txt(ctx, 'МОЗГОВОЕ ВЕЩЕСТВО (medulla) · 300 → ' + (st.drugs.furo ? '420' : '1200–1400') + ' мОсм/л', 1176, 358, { align: 'right', size: 10.2, color: '#f9a8d4' });

      /* Вертикальная шкала осмолярности мозгового вещества (справа) */
      ctx.save();
      const og = ctx.createLinearGradient(0, 368, 0, 632);
      og.addColorStop(0, '#38bdf8'); og.addColorStop(0.45, '#a78bfa'); og.addColorStop(0.8, st.drugs.furo ? '#60a5fa' : '#f472b6'); og.addColorStop(1, st.drugs.furo ? '#818cf8' : '#ef4444');
      rrect(ctx, 1148, 368, 12, 264, 6); ctx.fillStyle = og; ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,.22)'; ctx.lineWidth = 1; ctx.stroke();
      [['300', 374], [st.drugs.furo ? '340' : '600', 456], [st.drugs.furo ? '380' : '900', 540], [st.drugs.furo ? '420' : '1200', 626]].forEach(([lb, yy]) => {
        txt(ctx, lb, 1142, yy, { align: 'right', size: 9.2, color: '#cbd5e1' });
      });
      ctx.restore();

      /* 2. Проекция 3D-трубок + Z-сортировка (Painter's algorithm) */
      const projPts = curve => curve.pts.map(p => proj(p[0], p[1], p[2], T));
      const avgZ = pts => pts.reduce((a, p) => a + p[3], 0) / Math.max(1, pts.length);
      const stroke3D = (pts, w, col, hi, dark) => {
        ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
        if (dark) { ctx.beginPath(); tracePath(ctx, pts); ctx.strokeStyle = dark; ctx.lineWidth = w + 7; ctx.stroke(); }
        ctx.beginPath(); tracePath(ctx, pts); ctx.strokeStyle = col; ctx.lineWidth = w; ctx.stroke();
        if (hi) { ctx.beginPath(); tracePath(ctx, pts); ctx.strokeStyle = hi; ctx.lineWidth = Math.max(1.8, w * 0.25); ctx.stroke(); }
        ctx.restore();
      };

      const pAff = projPts(aff3D), pEff = projPts(eff3D), pVr = projPts(vr3D), pVein = projPts(vein3D);
      const pPct = projPts(pct3D), pThin = projPts(dThin3D), pTal = projPts(tal3D), pDct = projPts(dct3D), pCd = projPts(cd3D);
      hitCache.aff = pAff; hitCache.eff = pEff; hitCache.pct = pPct;
      hitCache.dThin = pThin; hitCache.tal = pTal; hitCache.dct = pDct; hitCache.cd = pCd;

      const affW = 14 + (st.pcap - 40) * 0.14;
      const drawQueue = [
        ...capBasket.map(b => { const pts = projPts(b); return { z: avgZ(pts), fn: () => stroke3D(pts, 5.4, 'rgba(192,84,160,.62)', 'rgba(244,200,255,.32)', 'rgba(10,16,32,.72)') }; }),
        { z: avgZ(pVr), fn: () => {
          stroke3D(pVr, 7.6, 'rgba(99,102,241,.68)', 'rgba(191,219,254,.40)', 'rgba(10,16,32,.85)');
          for (const idx of [18, 28, 38, 48]) {
            const vp = pVr[idx];
            if (vp) { ctx.beginPath(); ctx.ellipse(vp[0], vp[1], 4.8 * vp[2], 7.8 * vp[2], 0, 0, TAU); ctx.fillStyle = 'rgba(250,204,21,.36)'; ctx.fill(); }
          }
        }},
        { z: avgZ(pEff), fn: () => { stroke3D(pEff, 10.5, 'rgba(220,38,38,.82)', 'rgba(254,202,202,.42)', 'rgba(10,16,32,.85)'); drawChevrons(ctx, pEff, sT, 'rgba(254,202,202,.65)', 14, 1); } },
        { z: avgZ(pVein), fn: () => { stroke3D(pVein, 14.5, 'rgba(37,99,235,.88)', 'rgba(191,219,254,.48)', 'rgba(10,16,32,.85)'); drawChevrons(ctx, pVein, sT, 'rgba(191,219,254,.7)', 12, 1); } },
        { z: avgZ(pAff), fn: () => {
          stroke3D(pAff, affW, 'rgba(220,38,38,.94)', 'rgba(254,202,202,.56)', 'rgba(10,16,32,.85)');
          drawChevrons(ctx, pAff, sT, 'rgba(254,226,226,.78)', 10, 1);
          ctx.save();
          for (let i = 4; i < pAff.length - 6; i += 4) {
            const a = pAff[i];
            ctx.beginPath(); ctx.ellipse(a[0], a[1], 2.2 * a[2], 8.5 * a[2], 0.1, 0, TAU);
            ctx.strokeStyle = 'rgba(254,202,202,.28)'; ctx.lineWidth = 1.2; ctx.stroke();
          }
          for (let gi = 0; gi < 5; gi++) {
            const gp2 = pAff[pAff.length - 3 - gi * 2];
            if (gp2) { ctx.beginPath(); ctx.arc(gp2[0], gp2[1] - 7.5 * gp2[2], 2.4 * gp2[2], 0, TAU); ctx.fillStyle = '#fde047'; ctx.fill(); }
          }
          ctx.restore();
        }},
        { z: avgZ(pPct), fn: () => {
          stroke3D(pPct, 27, 'rgba(15,10,18,.95)', null, 'rgba(15,10,18,.95)');
          stroke3D(pPct, 25, 'rgba(227,186,155,.90)', 'rgba(255,244,232,.56)');
          drawChevrons(ctx, pPct, sT, 'rgba(120,58,42,.55)', 14, 1);
          ctx.save(); ctx.lineCap = 'round';
          for (let i = 2; i < pPct.length - 2; i += 3) {
            const a = pPct[i], b = pPct[i + 1], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1;
            const nx = -dy / l, ny = dx / l;
            ctx.beginPath(); ctx.moveTo(a[0] - nx * 8.5 * a[2], a[1] - ny * 8.5 * a[2]);
            ctx.lineTo(a[0] + nx * 8.5 * a[2], a[1] + ny * 8.5 * a[2]);
            ctx.strokeStyle = 'rgba(120,58,42,.34)'; ctx.lineWidth = 1.4; ctx.stroke();
            if (i % 6 === 2) {
              ctx.beginPath(); ctx.arc(a[0] + nx * 10.5 * a[2], a[1] + ny * 10.5 * a[2], 1.8 * a[2], 0, TAU);
              ctx.fillStyle = 'rgba(251,146,60,.65)'; ctx.fill();
            }
          }
          ctx.restore();
        }},
        { z: avgZ(pThin), fn: () => {
          stroke3D(pThin, 14, 'rgba(15,10,18,.95)', null, 'rgba(15,10,18,.95)');
          stroke3D(pThin, 13, 'rgba(191,219,254,.90)', 'rgba(239,246,255,.62)');
          drawChevrons(ctx, pThin, sT, 'rgba(30,64,175,.55)', 12, 1);
        }},
        { z: avgZ(pTal), fn: () => {
          stroke3D(pTal, 22, 'rgba(15,10,18,.95)', null, 'rgba(15,10,18,.95)');
          stroke3D(pTal, 20.5, 'rgba(213,167,139,.90)', 'rgba(255,244,232,.50)');
          drawChevrons(ctx, pTal, sT, 'rgba(120,58,42,.55)', 12, 1);
          ctx.save(); ctx.beginPath();
          for (let i = 4; i < pTal.length - 4; i++) {
            const a = pTal[i];
            i === 4 ? ctx.moveTo(a[0], a[1]) : ctx.lineTo(a[0] + Math.sin(i * 1.4 + sT * 2.2) * 2.8, a[1]);
          }
          ctx.strokeStyle = 'rgba(244,114,182,.48)'; ctx.lineWidth = 2; ctx.stroke(); ctx.restore();
        }},
        { z: avgZ(pDct), fn: () => {
          stroke3D(pDct, 20, 'rgba(15,10,18,.95)', null, 'rgba(15,10,18,.95)');
          stroke3D(pDct, 18.5, 'rgba(223,180,152,.90)', 'rgba(255,244,232,.52)');
          drawChevrons(ctx, pDct, sT, 'rgba(120,58,42,.55)', 12, 1);
        }},
        { z: avgZ(pCd), fn: () => {
          stroke3D(pCd, 23, 'rgba(15,10,18,.95)', null, 'rgba(15,10,18,.95)');
          stroke3D(pCd, 21.5, 'rgba(204,160,132,.92)', 'rgba(255,244,232,.48)');
          drawChevrons(ctx, pCd, sT, 'rgba(120,58,42,.55)', 14, 1);
          ctx.save();
          const aqpOpen = st.adh / 100;
          for (let i = 3; i < pCd.length - 10; i += 4) {
            const a = pCd[i], inter = (i % 8 === 7);
            ctx.beginPath(); ctx.arc(a[0] - 8.5 * a[2], a[1], 2.2 * a[2], 0, TAU); ctx.arc(a[0] + 8.5 * a[2], a[1], 2.2 * a[2], 0, TAU);
            ctx.fillStyle = inter ? 'rgba(56,189,248,.85)' : `rgba(56,189,248,${0.12 + aqpOpen * 0.72})`; ctx.fill();
          }
          ctx.restore();
        }}
      ];
      drawQueue.sort((a, b) => a.z - b.z).forEach(item => item.fn());

      /* Почечный сосочек (area cribrosa) и свод малой чашечки (fornix) */
      const pap = proj(950, 592, 10, T);
      hitCache.pap = [pap[0], pap[1], 36 * pap[2]];
      ctx.save();
      ellipsePath(ctx, pap[0], pap[1], 18 * pap[2], 24 * pap[2], 0.65);
      ctx.fillStyle = 'rgba(244,208,192,.24)'; ctx.fill();
      ctx.strokeStyle = 'rgba(255,214,200,.52)'; ctx.lineWidth = 1.6; ctx.stroke();
      for (const [dx, dy] of [[-4,-5],[3,-4],[-2,3],[5,4]]) {
        ctx.beginPath(); ctx.arc(pap[0] + dx * pap[2], pap[1] + dy * pap[2], 1.6 * pap[2], 0, TAU);
        ctx.fillStyle = 'rgba(90,30,38,.78)'; ctx.fill();
      }
      const pm = (Math.sin(T * 2.4) + 1) / 2;
      ctx.beginPath(); ctx.arc(pap[0] + 12 * pap[2], pap[1] - 12 * pap[2], (3 + pm * 3) * pap[2], 0, TAU);
      ctx.fillStyle = `rgba(251,191,36,${0.25 + pm * 0.45})`; ctx.fill();
      ctx.restore();

      /* 4. 3D Почечное тельце: капсула Боумена, мезангий, 10 капиллярных петель, подоциты, ЮГА */
      const gp = proj(274, 260, 12, T), gr = 55 * gp[2];
      hitCache.glom = [gp[0], gp[1], gr + 6];
      const capG = ctx.createRadialGradient(gp[0] - 12, gp[1] - 12, 6, gp[0], gp[1], gr);
      capG.addColorStop(0, 'rgba(56,189,248,.30)'); capG.addColorStop(0.68, 'rgba(30,58,138,.32)'); capG.addColorStop(1, 'rgba(15,23,42,.74)');
      ctx.beginPath(); ctx.arc(gp[0], gp[1], gr, 0, TAU); ctx.fillStyle = capG; ctx.fill();
      ctx.strokeStyle = st.stage === 1 ? '#f472b6' : 'rgba(147,197,253,.90)'; ctx.lineWidth = st.stage === 1 ? 3.4 : 2.4; ctx.stroke();
      ctx.beginPath(); ctx.arc(gp[0], gp[1], gr - 5.5 * gp[2], 0, TAU); ctx.strokeStyle = 'rgba(224,242,254,.28)'; ctx.lineWidth = 1.2; ctx.stroke();

      /* Интрагломерулярный мезангий */
      ctx.beginPath(); ctx.arc(gp[0], gp[1], 11.5 * gp[2], 0, TAU); ctx.fillStyle = 'rgba(251,146,60,.48)'; ctx.fill();
      ctx.strokeStyle = 'rgba(253,186,116,.55)'; ctx.lineWidth = 1; ctx.stroke();

      /* 10 капиллярных петель + тела и педицелы подоцитов */
      ctx.save(); ctx.lineCap = 'round';
      for (let i = 0; i < 10; i++) {
        const a = i / 10 * TAU + 0.25;
        const x1 = gp[0] + Math.cos(a) * gr * 0.22, y1 = gp[1] + Math.sin(a) * gr * 0.22;
        const mx = gp[0] + Math.cos(a + 0.50) * gr * 0.72, my = gp[1] + Math.sin(a + 0.50) * gr * 0.72;
        const x2 = gp[0] + Math.cos(a + 0.98) * gr * 0.54, y2 = gp[1] + Math.sin(a + 0.98) * gr * 0.54;
        ctx.beginPath(); ctx.moveTo(x1, y1); ctx.quadraticCurveTo(mx, my, x2, y2);
        ctx.strokeStyle = 'rgba(185,28,28,.92)'; ctx.lineWidth = 7.8 * gp[2]; ctx.stroke();
        ctx.strokeStyle = 'rgba(254,202,202,.54)'; ctx.lineWidth = 2.0 * gp[2]; ctx.stroke();
        ctx.beginPath(); ctx.arc(mx, my, 3.4 * gp[2], 0, TAU);
        ctx.fillStyle = st.mode === 'gbm' ? 'rgba(248,113,113,.85)' : 'rgba(52,211,153,.85)'; ctx.fill();
      }
      ctx.restore();

      /* Macula densa + клетки Гурмагтига + импульс ТГОС */
      const md = proj(246, 218, 14, T);
      const gm = proj(238, 234, 14, T);
      ctx.save();
      ellipsePath(ctx, md[0], md[1], 12.5 * md[2], 6.5 * md[2], -0.4);
      ctx.fillStyle = 'rgba(251,191,36,.82)'; ctx.fill(); ctx.strokeStyle = '#fef3c7'; ctx.lineWidth = 1.2; ctx.stroke();
      ctx.beginPath(); ctx.arc(gm[0], gm[1], 4.5 * gm[2], 0, TAU); ctx.fillStyle = 'rgba(251,146,60,.82)'; ctx.fill();
      if (st.layers.tgf) {
        const tgfP = (T * 0.9) % 1;
        const tx = lerp(md[0], pAff[pAff.length - 4][0], tgfP);
        const ty = lerp(md[1], pAff[pAff.length - 4][1], tgfP);
        fastGlow(ctx, tx, ty, 3.2, '#fde047', 1 - tgfP * 0.6);
      }
      ctx.restore();

      /* Бейджи фарм-блокаторов на нефроне */
      if (st.drugs.sglt2) {
        const p = proj(418, 254, 18, T);
        pill(ctx, '✕ SGLT2', p[0], p[1] - 22, { align: 'center', size: 9.5, color: '#fecaca', bg: 'rgba(127,29,29,.88)', bd: '#f87171' });
      }
      if (st.drugs.furo) {
        const p = proj(588, 370, 10, T);
        pill(ctx, '✕ NKCC2', p[0], p[1], { align: 'center', size: 9.5, color: '#fecaca', bg: 'rgba(127,29,29,.88)', bd: '#f87171' });
      }
      if (st.drugs.amil) {
        const p = proj(816, 410, 14, T);
        pill(ctx, '✕ ENaC', p[0], p[1], { align: 'center', size: 9.5, color: '#fecaca', bg: 'rgba(127,29,29,.88)', bd: '#f87171' });
      }

      /* Пульсирующее 3D-кольцо фокуса выбранного этапа */
      const fpt = STAGES[st.stage].focus;
      const fp = proj(fpt[0], fpt[1], fpt[2], T);
      const fpulse = (Math.sin(T * 3.4) + 1) / 2;
      ctx.save();
      ctx.beginPath(); ctx.arc(fp[0], fp[1], (34 + fpulse * 11) * fp[2], 0, TAU);
      ctx.strokeStyle = `rgba(56,189,248,${0.68 - fpulse * 0.42})`; ctx.lineWidth = 2.2; ctx.setLineDash([6, 4]); ctx.stroke();
      ctx.restore();

      /* 5. УВЕЛИЧЕННАЯ УЛЬТРАСТРУКТУРНАЯ ВРЕЗКА: 3-СЛОЙНЫЙ ФИЛЬТР КЛУБОЧКА */
      ctx.save();
      rrect(ctx, 18, 354, 352, 344, 20);
      ctx.fillStyle = 'rgba(8,13,26,.93)'; ctx.fill();
      ctx.strokeStyle = st.stage === 1 ? 'rgba(244,114,182,.85)' : 'rgba(148,163,184,.38)'; ctx.lineWidth = 1.6; ctx.stroke();
      leader(ctx, 214, 354, gp[0] - 10, gp[1] + gr - 4, 'rgba(244,114,182,.68)');
      txt(ctx, '3-слойный фильтр клубочка (ультраструктура)', 32, 375, { size: 11.2, w: 700, color: '#fbcfe8' });
      txt(ctx, `Просвет капилляра · Pкап ${st.pcap} мм рт. ст. (Рэфф +${phys.pEff})`, 32, 397, { size: 9.8, color: '#fca5a5' });

      txt(ctx, '1 · Эндотелий (фенестры 70–100 нм) + гликокаликс («−»)', 32, 420, { size: 9.5, color: '#fecaca' });
      for (let fx = 34; fx <= 314; fx += 45) {
        rrect(ctx, fx, 430, 31, 14, 6); ctx.fillStyle = 'rgba(239,68,68,.68)'; ctx.fill();
        ctx.strokeStyle = 'rgba(254,202,202,.65)'; ctx.lineWidth = 1; ctx.stroke();
        ctx.beginPath(); ctx.arc(fx + 15, 437, 3, 0, TAU); ctx.fillStyle = 'rgba(127,29,29,.85)'; ctx.fill();
      }

      txt(ctx, '2 · ГБМ: l. rara int. / l. densa / l. rara ext. («−»)', 32, 456, { size: 9.5, color: '#ddd6fe' });
      rrect(ctx, 32, 464, 324, 24, 6);
      ctx.fillStyle = st.mode === 'gbm' ? 'rgba(239,68,68,.36)' : st.mode === 'dm' ? 'rgba(245,158,11,.28)' : 'rgba(167,139,250,.32)'; ctx.fill();
      ctx.strokeStyle = st.mode === 'gbm' ? '#f87171' : st.mode === 'dm' ? '#fbbf24' : '#c4b5fd'; ctx.lineWidth = 1.2; ctx.stroke();
      ctx.beginPath(); ctx.moveTo(34, 472); ctx.lineTo(354, 472); ctx.moveTo(34, 480); ctx.lineTo(354, 480);
      ctx.strokeStyle = 'rgba(221,214,254,.35)'; ctx.lineWidth = 1; ctx.stroke();
      for (let mx = 50; mx <= 338; mx += 36) {
        txt(ctx, st.mode === 'gbm' ? '×' : '−', mx, 476, { align: 'center', size: 11, w: 700, color: st.mode === 'gbm' ? '#fca5a5' : '#ddd6fe' });
      }

      for (let px = 36; px <= 322; px += 38) {
        const wPed = st.mode === 'gbm' ? 32 : 25;
        rrect(ctx, px, 498, wPed, 22, 7);
        ctx.fillStyle = st.mode === 'gbm' ? 'rgba(248,113,113,.36)' : 'rgba(52,211,153,.48)'; ctx.fill();
        ctx.strokeStyle = st.mode === 'gbm' ? '#fca5a5' : '#6ee7b7'; ctx.lineWidth = 1.1; ctx.stroke();
        if (px < 300) {
          ctx.beginPath(); ctx.moveTo(px + wPed, 509); ctx.lineTo(px + 38, 509);
          ctx.strokeStyle = st.mode === 'gbm' ? 'rgba(248,113,113,.75)' : 'rgba(167,243,208,.88)';
          ctx.lineWidth = 1.4; ctx.setLineDash([2, 2]); ctx.stroke(); ctx.setLineDash([]);
        }
      }
      txt(ctx, '3 · Подоциты (нефрин/подоцин · щели 25–40 нм)', 32, 534, { size: 9.5, color: '#a7f3d0' });
      txt(ctx, `Пространство Боумена → первичная моча (${phys.primVol} л/сут)`, 32, 562, { size: 9.8, color: '#7dd3fc' });

      const rbcBounce = Math.abs(Math.sin(sT * 2.4)) * 14;
      const rbcY = st.mode === 'gbm' ? 416 + ((sT * 30) % 128) : 412 + rbcBounce * 0.35;
      ctx.beginPath(); ctx.ellipse(90, rbcY, 11.5, 7, 0.2, 0, TAU); ctx.fillStyle = COL.rbc; ctx.fill();
      ctx.beginPath(); ctx.ellipse(90, rbcY, 5, 3, 0.2, 0, TAU); ctx.fillStyle = 'rgba(127,29,29,.85)'; ctx.fill();
      txt(ctx, st.mode === 'gbm' ? 'RBC (гематурия!)' : 'RBC 7–8 мкм (застрял)', 108, 412, { size: 9.2, color: '#fca5a5' });

      const albY = st.mode === 'gbm' ? 436 + ((sT * 38) % 118) : 444 - Math.abs(Math.sin(sT * 2.8)) * 16;
      fastGlow(ctx, 224, albY, 5.2, COL.alb, 0.95);
      txt(ctx, st.mode === 'gbm' ? 'Альбумин (прорыв!)' : 'Альбумин ~69 кДа (−)', 236, 444, { size: 9.2, color: '#ddd6fe' });
      for (let i = 0; i < 4; i++) {
        const dy = ((sT * 48 + i * 32) % 126);
        const cols = [COL.water, COL.salt, COL.glu, COL.urea];
        fastGlow(ctx, 78 + i * 68, 424 + dy, 3.3, cols[i], 0.92);
      }
      pill(ctx, 'Проходит: H₂O · Na⁺ · глюкоза · мочевина', 194, 608, { align: 'center', size: 9.6, color: '#a7f3d0', bg: 'rgba(6,46,34,.78)', bd: 'rgba(52,211,153,.45)' });
      pill(ctx, st.mode === 'gbm' ? 'ГБМ повреждена → протеинурия и гематурия!' : 'Застревает: эритроциты · альбумин', 194, 640, { align: 'center', size: 9.6, color: '#fecaca', bg: 'rgba(60,12,18,.80)', bd: 'rgba(248,113,113,.5)' });
      ctx.restore();

      /* 6. 3D Стеклянная колба Эрленмейера с живым уровнем, цветом и пузырьками */
      const flPts = FL3_RAW.map(p => proj(p[0], p[1], p[2], T));
      hitCache.flask = flPts.map(p => [p[0], p[1]]);
      const flCenter = proj(1010, 620, 12, T);
      const fillFrac = clamp((phys.finalVol - 0.4) / 10, 0.14, 0.88);
      const topYRaw = lerp(676, 558, fillFrac);
      const flTop = proj(1010, topYRaw, 12, T);
      const flBot = proj(1010, 696, 12, T);

      ctx.save();
      ctx.beginPath(); tracePath(ctx, flPts, true); ctx.clip();
      const dilute = clamp((phys.uOsm - 80) / 1100, 0, 1);
      const uCol1 = st.mode === 'gbm' ? 'rgba(220,68,68,.80)' : `rgba(${Math.round(lerp(254, 234, dilute))},${Math.round(lerp(240, 160, dilute))},${Math.round(lerp(138, 12, dilute))},.80)`;
      const uCol2 = st.mode === 'gbm' ? 'rgba(136,19,55,.94)' : `rgba(${Math.round(lerp(217, 165, dilute))},${Math.round(lerp(175, 75, dilute))},${Math.round(lerp(40, 8, dilute))},.94)`;
      const fg = ctx.createLinearGradient(0, flTop[1], 0, flBot[1]); fg.addColorStop(0, uCol1); fg.addColorStop(1, uCol2);
      ctx.fillStyle = fg; ctx.fillRect(flCenter[0] - 110 * flCenter[2], flTop[1], 220 * flCenter[2], flBot[1] - flTop[1] + 24);
      ctx.beginPath(); ctx.moveTo(flCenter[0] - 100 * flCenter[2], flTop[1]);
      for (let x = -96; x <= 96; x += 8) ctx.lineTo(flCenter[0] + x * flCenter[2], flTop[1] + Math.sin(x * 0.1 + sT * 2.1) * 2.2);
      ctx.lineTo(flCenter[0] + 100 * flCenter[2], flTop[1] + 6);
      ctx.lineTo(flCenter[0] - 100 * flCenter[2], flTop[1] + 6);
      ctx.closePath(); ctx.fillStyle = 'rgba(255,255,255,.26)'; ctx.fill();
      for (const b of BUB3) {
        const bx = flCenter[0] + (b.fx - 0.5) * 90 * flCenter[2];
        const by = flBot[1] - 8 - ((sT * 0.35 + b.ph) % 1) * Math.max(10, flBot[1] - flTop[1] - 10);
        if (by > flTop[1] + 4) { ctx.beginPath(); ctx.arc(bx, by, b.r * flCenter[2], 0, TAU); ctx.fillStyle = 'rgba(255,255,255,.34)'; ctx.fill(); }
      }
      ctx.restore();

      ctx.save();
      ctx.beginPath(); tracePath(ctx, flPts, true);
      ctx.fillStyle = 'rgba(148,163,184,.08)'; ctx.fill();
      ctx.strokeStyle = 'rgba(190,225,255,.68)'; ctx.lineWidth = 2.2; ctx.stroke();
      for (const my of [670, 640, 610, 580]) {
        const mp = proj(1042, my, 12, T);
        ctx.beginPath(); ctx.moveTo(mp[0] - 8 * mp[2], mp[1]); ctx.lineTo(mp[0] + 2 * mp[2], mp[1]);
        ctx.strokeStyle = 'rgba(226,232,240,.45)'; ctx.lineWidth = 1.2; ctx.stroke();
      }
      ctx.restore();

      /* 7. Движение 3D-частиц с учётом препаратов, АДГ, диабета и ГБМ */
      ctx.save();
      for (const pt of particles3) {
        if (st.filter !== 'all' && pt.id !== st.filter) continue;
        const u = (pt.ph + sT * pt.sp) % 1;
        let p3, alpha = 0.95;
        const leaks = st.mode === 'gbm' && (pt.id === 'alb' || pt.id === 'rbc');
        const gluStays = (st.mode === 'dm' || st.drugs.sglt2) && pt.id === 'glu';

        if (u < 0.22) {
          p3 = aff3D.at(u / 0.22);
        } else if (pt.blocked && !leaks) {
          p3 = eff3D.at((u - 0.22) / 0.78);
          p3 = [p3[0], p3[1], p3[2] - 12];
        } else {
          const tu = (u - 0.22) / 0.78;
          if (!gluStays && pt.id === 'glu' && tu > 0.18 && tu < 0.42) {
            const k = (tu - 0.18) / 0.24;
            const tp = tubAll3D.at(tu), ep = eff3D.at(clamp(tu * 1.1, 0, 1));
            p3 = [lerp(tp[0], ep[0], k), lerp(tp[1], ep[1], k), lerp(tp[2], ep[2], k)];
            alpha = 1 - k * 0.7;
          } else if (!gluStays && pt.id === 'glu' && tu >= 0.42) {
            continue;
          } else if (pt.id === 'water' && pt.reabsChance > (1 - st.adh / 120) * 0.65 && tu > 0.24 && tu < 0.56) {
            const k = (tu - 0.24) / 0.32;
            const tp = tubAll3D.at(tu), vp = vr3D.at(clamp((tu - 0.2) * 1.4, 0, 1));
            p3 = [lerp(tp[0], vp[0], k), lerp(tp[1], vp[1], k), lerp(tp[2], vp[2], k)];
            alpha = 1 - k * 0.65;
          } else if (pt.id === 'water' && pt.reabsChance > (1 - st.adh / 120) * 0.65 && tu >= 0.56) {
            continue;
          } else if (pt.id === 'salt' && !st.drugs.furo && pt.reabsChance > 0.25 && tu > 0.28 && tu < 0.58) {
            const k = (tu - 0.28) / 0.30;
            const tp = tubAll3D.at(tu), vp = vr3D.at(clamp((tu - 0.22) * 1.4, 0, 1));
            p3 = [lerp(tp[0], vp[0], k), lerp(tp[1], vp[1], k), lerp(tp[2], vp[2], k)];
            alpha = 1 - k * 0.65;
          } else if (pt.id === 'salt' && !st.drugs.furo && pt.reabsChance > 0.25 && tu >= 0.58) {
            continue;
          } else if (pt.id === 'acid' && tu < 0.62) {
            p3 = eff3D.at(clamp(tu / 0.62, 0, 1));
          } else if (pt.id === 'acid' && tu >= 0.62 && tu < 0.74) {
            const k = (tu - 0.62) / 0.12;
            const ep = eff3D.at(0.95), tp = tubAll3D.at(0.72);
            p3 = [lerp(ep[0], tp[0], k), lerp(ep[1], tp[1], k), lerp(ep[2], tp[2], k)];
          } else {
            p3 = tubAll3D.at(tu);
          }
        }
        const pos = proj(p3[0], p3[1], p3[2] + pt.zOff, T);
        fastGlow(ctx, pos[0], pos[1], pt.r * pos[2], pt.col, alpha);
        if (pt.id === 'rbc') {
          ctx.globalAlpha = alpha;
          ctx.beginPath(); ctx.arc(pos[0], pos[1], pt.r * pos[2] * 0.50, 0, TAU);
          ctx.fillStyle = 'rgba(127,29,29,.88)'; ctx.fill();
        }
      }
      ctx.restore();

      /* 8. 3D-привязанные подписи этапов */
      if (st.layers.labels) {
        const stageNodes = [
          ['1 · Приток (a. renalis · ЮГА)', 124, 200, 16, 0],
          ['2 · Клубочек · мезангий · подоциты', 274, 170, 14, 1],
          ['3 · ПК (SGLT2/1 · NHE3 · AQP1)', 456, 156, 18, 2],
          ['4 · Петля Генле (NKCC2 · ' + (st.drugs.furo ? 'блок!' : '1200 мОсм/л') + ')', 540, 654, 16, 3],
          ['5 · ДКТ и СТ (NCC · ENaC · AQP2)', 826, 174, 14, 4],
          ['6 · Итоговая моча', 1010, 488, 12, 5]
        ];
        stageNodes.forEach(([label, x, y, z, idx]) => {
          const p = proj(x, y, z, T), on = st.stage === idx;
          pill(ctx, label, p[0], p[1], {
            align: 'center', size: on ? 10.6 : 9.8,
            color: on ? '#7dd3fc' : '#cbd5e1',
            bg: on ? 'rgba(14,35,62,.92)' : 'rgba(8,13,26,.82)',
            bd: on ? 'rgba(56,189,248,.88)' : 'rgba(148,163,184,.3)'
          });
        });

        const pUr = proj(1010, 510, 12, T);
        txt(ctx, `V = ${phys.finalVol} л/сут · ${phys.uOsm} мОсм/л · ${phys.uSG}`, pUr[0], pUr[1], { align: 'center', size: 10.0, color: '#fde68a' });
        const pVrLbl = proj(540, 486, -12, T);
        txt(ctx, 'Vasa recta (UT-B)', pVrLbl[0], pVrLbl[1], { align: 'center', size: 9.5, color: '#a5b4fc' });
        const pCapLbl = proj(638, 198, -18, T);
        txt(ctx, 'Перитубулярные капилляры', pCapLbl[0], pCapLbl[1], { align: 'center', size: 9.5, color: '#fca5a5' });
        const pPapLbl = proj(910, 646, 12, T);
        txt(ctx, 'Сосочек (area cribrosa)', pPapLbl[0], pPapLbl[1], { align: 'center', size: 9.5, color: '#fbcfe8' });
      }

      /* Динамическая пошаговая лента объёма */
      const volStr = `Путь объёма: ${phys.primVol} л/сут → ПК ${phys.pctVol} л → Петля ${phys.loopVol} л → Итог ${phys.finalVol} л/сут (${phys.uOsm} мОсм/л)`;
      pill(ctx, volStr, 636, 688, { align: 'center', size: 9.6, color: '#cbd5e1', bg: 'rgba(8,13,26,.84)', bd: 'rgba(148,163,184,.30)' });

      /* Количественный HUD (справа сверху) */
      rrect(ctx, 876, 18, 304, 94, 16);
      ctx.fillStyle = 'rgba(8,13,26,.88)'; ctx.fill();
      ctx.strokeStyle = 'rgba(56,189,248,.35)'; ctx.lineWidth = 1.2; ctx.stroke();
      txt(ctx, `СКФ: ${phys.gfr} мл/мин · Первичная: ${phys.primVol} л/сут`, 892, 40, { size: 10.5, w: 650, color: '#7dd3fc' });
      txt(ctx, `Реабсорбция: ${phys.reabsPct} % · Моча: ${phys.finalVol} л/сут`, 892, 62, { size: 10.5, color: '#e2e8f0' });
      const chemTxt = st.mode === 'gbm' ? 'Белок: 3,8 г/сут · Гематурия' : (st.mode === 'dm' || st.drugs.sglt2) ? 'Глюкозурия · Осмотический диурез' : `Осм: ${phys.uOsm} мОсм/л · Плотность ${phys.uSG}`;
      txt(ctx, chemTxt, 892, 84, { size: 10.5, color: st.mode === 'norm' && !st.drugs.sglt2 ? '#86efac' : '#fca5a5' });

      pill(ctx, st.mode === 'gbm' ? 'ГБМ повреждена: белок и RBC проходят в мочу!' : st.mode === 'dm' ? 'Диабет: глюкоза > Tm → осмотический диурез' : 'Барьер в норме: эритроциты и белки уходят в vas efferens', 24, 24, {
        size: 11.0, bg: 'rgba(8,13,26,.88)',
        bd: st.mode === 'norm' ? 'rgba(52,211,153,.5)' : 'rgba(248,113,113,.6)',
        color: st.mode === 'norm' ? '#86efac' : '#fecaca'
      });
    }
  });
  return { st };
})();

requestAnimationFrame(frame);