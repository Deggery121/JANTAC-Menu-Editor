// JANFU Menu Editor - draws the DEPLOY and link button textures.
// 'jantac' is the original JANTAC_UI v26+ look; the other styles are flat alternatives.
// Every DEPLOY style stays inside the same click box (vis), so the generated SQF never changes.
(function (root) {
  'use strict';
  const SS = 2;               // supersampling
  const FONT = 'InterTex';

  const DEPLOY_STYLES = [
    ['jantac', 'JANTAC', 'Slanted, with a glow (original)'],
    ['solid', 'Solid', 'Flat, softly rounded'],
    ['pill', 'Pill', 'Flat, fully rounded'],
    ['tonal', 'Tonal', 'Dark tint with a coloured edge'],
    ['block', 'Block', 'Square, with an arrow end']
  ];
  const LINK_STYLES = [
    ['jantac', 'JANTAC', 'Spaced text, underline (original)'],
    ['arrow', 'Arrow', 'Text and arrow, underline on hover'],
    ['pill', 'Pill', 'Outlined pill, fills on hover'],
    ['plate', 'Plate', 'Dark plate, coloured edge on hover']
  ];

  function hexRgb(hex) { const h = (hex || '#2f56d8').replace('#', ''); return [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16) || 0); }
  function mix(c, t, k) { return c.map((v, i) => Math.round(v + (t[i] - v) * k)); }
  const css = (c, a) => `rgba(${c[0]},${c[1]},${c[2]},${a == null ? 1 : a})`;
  const WHITE = [255, 255, 255], BLACK = [0, 0, 0];
  // readable label colour on a fill
  // (WCAG contrast: white unless near-black reads clearly better)
  function lum(c) { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]); }
  function inkOn(c) { const L = lum(c), white = 1.05 / (L + 0.05), dark = (L + 0.05) / (lum([11, 13, 18]) + 0.05); return dark > white * 1.15 ? '#0b0d12' : '#ffffff'; }

  // theme fonts (drawn into textures only; Arma itself never needs them)
  const F = { stencil: 'JStencil', type: 'JTypewriter', mono: 'JTermMono', script: 'JScript', slab: 'JSlab', ui: 'Barlow' };
  async function ready() {
    await Promise.all([`700 40px ${FONT}`, `600 40px ${FONT}`, `700 40px ${F.stencil}`, `400 40px ${F.type}`, `400 40px ${F.mono}`,
      `400 40px ${F.script}`, `400 40px ${F.slab}`, `600 40px ${F.ui}`, `700 40px ${F.ui}`].map(f => document.fonts.load(f)));
  }
  // small seeded random, so a texture looks the same every build
  function rng(seed) { let s = 0; for (const ch of String(seed)) s = (s * 31 + ch.charCodeAt(0)) | 0; return () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
  function finish(big, w, h) {
    const c = canvas(w, h), x = c.getContext('2d');
    x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high';
    x.drawImage(big, 0, 0, w, h);
    return c;
  }
  function textWidth(ctx, text, spacing) {
    ctx.letterSpacing = '0px';
    let w = 0; for (const ch of text) w += ctx.measureText(ch).width;
    return w + spacing * Math.max(0, [...text].length - 1);
  }
  function drawSpaced(ctx, text, x, y, spacing) {
    ctx.letterSpacing = '0px';
    for (const ch of text) { ctx.fillText(ch, x, y); x += ctx.measureText(ch).width + spacing; }
  }
  // largest font size (step 2) whose text plus extra fits maxW
  function fit(x, text, weight, start, min, track, extra, maxW, family) {
    let fs = start, sp, tw;
    for (; fs > min; fs -= 2 * SS) { x.font = `${weight} ${fs}px ${family || FONT}`; sp = track * fs; tw = textWidth(x, text, sp); if (tw + extra(fs) <= maxW) break; }
    return { fs, sp, tw };
  }
  // straight arrow pointing right: shaft from ax to ax+len, head size hs
  function arrowRight(x, ax, cy, len, hs, lw, col) {
    x.save(); x.strokeStyle = col; x.lineWidth = lw; x.lineCap = 'round'; x.lineJoin = 'round';
    x.beginPath(); x.moveTo(ax, cy); x.lineTo(ax + len, cy); x.stroke();
    x.beginPath(); x.moveTo(ax + len - hs, cy - hs); x.lineTo(ax + len, cy); x.lineTo(ax + len - hs, cy + hs); x.stroke();
    x.restore();
  }
  function rrect(x, x0, y0, w, h, r) { x.beginPath(); x.roundRect(x0, y0, w, h, r); }

  // ------------------------------------------------------------ DEPLOY: 1024x256. vis = [0.06, 0.2, 0.88, 0.6]
  const DVIS = [0.06, 0.2, 0.88, 0.6];
  function deploy(label, color, hot, style) {
    const W = 1024 * SS, H = 256 * SS, big = canvas(W, H), x = big.getContext('2d');
    const base = hexRgb(color);
    const text = (label || 'DEPLOY').toUpperCase();
    const draw = DRAW[style] || DRAW.jantac;
    draw(x, base, hot, text);
    return { canvas: finish(big, 1024, 256), vis: DVIS };
  }
  // the box every style must fill (texture px * SS)
  const BX0 = 61 * SS, BX1 = 963 * SS, BY0 = 52 * SS, BY1 = 204 * SS, BW = BX1 - BX0, BH = BY1 - BY0, BCY = (BY0 + BY1) / 2;

  // label + trailing arrow, centred in [l, r]
  function labelWithArrow(x, text, l, r, ink, opts) {
    const o = Object.assign({ start: 64 * SS, track: 0.14, shift: 0 }, opts || {});
    const extra = (fs) => fs * 0.45 + fs * 0.62;
    const f = fit(x, text, 700, o.start, 20 * SS, o.track, extra, (r - l) * 0.8);
    const gap = f.fs * 0.45, alen = f.fs * 0.62, total = f.tw + gap + alen;
    const sx = (l + r) / 2 - total / 2;
    x.fillStyle = ink; x.textBaseline = 'middle';
    drawSpaced(x, text, sx, BCY + 2 * SS, f.sp);
    arrowRight(x, sx + f.tw + gap + o.shift, BCY, alen, f.fs * 0.2, f.fs * 0.09, ink);
  }

  const DRAW = {
    jantac(x, base, hot, text) {
      const top = hot ? mix(base, WHITE, 0.12) : base;
      const bot = hot ? mix(base, BLACK, 0.25) : mix(base, BLACK, 0.32);
      const glow = mix(base, WHITE, 0.2);
      const edge = mix(base, WHITE, 0.62);
      const x0 = 60 * SS, y0 = 52 * SS, x1 = 964 * SS, y1 = 204 * SS, sl = 30 * SS;
      const poly = () => { x.beginPath(); x.moveTo(x0 + sl, y0); x.lineTo(x1, y0); x.lineTo(x1 - sl, y1); x.lineTo(x0, y1); x.closePath(); };
      x.save(); x.filter = `blur(${16 * SS}px)`; poly(); x.fillStyle = css(glow, hot ? 0.67 : 0.47); x.fill(); x.restore();
      const g = x.createLinearGradient(0, y0, 0, y1); g.addColorStop(0, css(top)); g.addColorStop(1, css(bot));
      poly(); x.fillStyle = g; x.fill();
      x.lineWidth = 3 * SS; x.lineJoin = 'round'; x.strokeStyle = css(edge, hot ? 1 : 0.82); poly(); x.stroke();
      let fs = 68 * SS, sp, tw, aw, gap;
      for (; fs > 20 * SS; fs -= 2 * SS) {
        x.font = `700 ${fs}px ${FONT}`; sp = 0.2 * fs; tw = textWidth(x, text, sp);
        aw = 40 * SS * fs / (68 * SS); gap = 34 * SS * fs / (68 * SS);
        if (aw + gap + tw <= (x1 - x0) * 0.82) break;
      }
      const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, sx = cx - (aw + gap + tw) / 2;
      x.fillStyle = '#fff';
      const ah = 24 * SS * fs / (68 * SS);
      x.beginPath(); x.moveTo(sx, cy - ah); x.lineTo(sx, cy + ah); x.lineTo(sx + aw, cy); x.closePath(); x.fill();
      x.textBaseline = 'middle';
      drawSpaced(x, text, sx + aw + gap, cy + 2 * SS, sp);
    },
    solid(x, base, hot, text) {
      const fill = hot ? mix(base, WHITE, 0.14) : base;
      rrect(x, BX0, BY0, BW, BH, 18 * SS); x.fillStyle = css(fill); x.fill();
      labelWithArrow(x, text, BX0, BX1, inkOn(fill), { shift: hot ? 10 * SS : 0 });
    },
    pill(x, base, hot, text) {
      const fill = hot ? mix(base, WHITE, 0.14) : base;
      rrect(x, BX0, BY0, BW, BH, BH / 2); x.fillStyle = css(fill); x.fill();
      labelWithArrow(x, text, BX0 + BH * 0.3, BX1 - BH * 0.3, inkOn(fill), { shift: hot ? 10 * SS : 0 });
    },
    tonal(x, base, hot, text) {
      const lw = 4 * SS, fill = hot ? base : mix(base, BLACK, 0.74);
      rrect(x, BX0 + lw / 2, BY0 + lw / 2, BW - lw, BH - lw, 14 * SS);
      x.fillStyle = css(fill, hot ? 1 : 0.9); x.fill();
      x.lineWidth = lw; x.strokeStyle = css(hot ? mix(base, WHITE, 0.45) : base); x.stroke();
      labelWithArrow(x, text, BX0, BX1, hot ? inkOn(fill) : '#ffffff', { shift: hot ? 10 * SS : 0 });
    },
    block(x, base, hot, text) {
      const fill = hot ? mix(base, WHITE, 0.12) : base;
      const end = hot ? mix(base, BLACK, 0.12) : mix(base, BLACK, 0.28);
      const ew = BH;                                  // square arrow end
      x.fillStyle = css(fill); x.fillRect(BX0, BY0, BW - ew, BH);
      x.fillStyle = css(end); x.fillRect(BX1 - ew, BY0, ew, BH);
      const ink = inkOn(fill);
      const f = fit(x, text, 700, 64 * SS, 20 * SS, 0.16, () => 0, (BW - ew) * 0.8);
      x.fillStyle = ink; x.textBaseline = 'middle';
      drawSpaced(x, text, BX0 + (BW - ew) / 2 - f.tw / 2, BCY + 2 * SS, f.sp);
      const alen = ew * 0.34, ax = BX1 - ew / 2 - alen / 2 + (hot ? 8 * SS : 0);
      arrowRight(x, ax, BCY, alen, ew * 0.11, 6 * SS, inkOn(end));
    }
  };

  // ------------------------------------------------------------ Link: 1024x128, centred. Returns the width fraction it uses.
  function link(label, hot, accent, style) {
    const W = 1024 * SS, H = 128 * SS, big = canvas(W, H), x = big.getContext('2d');
    const text = (label || '').toUpperCase();
    const acc = hexRgb(accent || '#7d9bff');
    const used = (LINK[style] || LINK.jantac)(x, text, hot, acc, W);
    return { canvas: finish(big, 1024, 128), fraction: Math.min(1, (used + 8 * SS) / W) };
  }
  function shadowText(x, text, sx, cy, sp) {
    x.save(); x.filter = `blur(${4 * SS}px)`; x.fillStyle = 'rgba(0,0,0,0.8)'; drawSpaced(x, text, sx, cy, sp); x.restore();
  }
  const LINK = {
    jantac(x, text, hot, acc, W) {
      let fs = 52 * SS, sp, tw;
      const aw = 30 * SS, gap = 22 * SS;
      for (; fs > 16 * SS; fs -= 2 * SS) { x.font = `600 ${fs}px ${FONT}`; sp = 0.16 * fs; tw = textWidth(x, text, sp); if (tw + gap + aw <= W * 0.96) break; }
      const total = tw + gap + aw, sx = (W - total) / 2, cy = 58 * SS;
      x.textBaseline = 'middle';
      shadowText(x, text, sx, cy, sp);
      x.fillStyle = '#fff'; drawSpaced(x, text, sx, cy, sp);
      const ax = sx + tw + gap, s = 24 * SS;
      x.strokeStyle = '#fff'; x.lineWidth = 5 * SS; x.lineCap = 'round'; x.lineJoin = 'round';
      x.beginPath(); x.moveTo(ax, cy + s / 2); x.lineTo(ax + s, cy - s / 2); x.stroke();
      x.beginPath(); x.moveTo(ax + s * 0.35, cy - s / 2); x.lineTo(ax + s, cy - s / 2); x.lineTo(ax + s, cy + s * 0.15); x.stroke();
      const uy = 96 * SS;
      x.fillStyle = hot ? css(acc) : 'rgba(255,255,255,0.51)';
      x.fillRect(sx, uy, total, (hot ? 4 : 3) * SS);
      return total;
    },
    arrow(x, text, hot, acc, W) {
      const shift = 12 * SS;
      const f = fit(x, text, 600, 52 * SS, 16 * SS, 0.12, (fs) => fs * 0.4 + fs * 0.7 + shift, W * 0.96);
      const gap = f.fs * 0.4, alen = f.fs * 0.7, total = f.tw + gap + alen + shift;
      const sx = (W - total) / 2, cy = 58 * SS;
      x.textBaseline = 'middle';
      shadowText(x, text, sx, cy, f.sp);
      x.fillStyle = '#fff'; drawSpaced(x, text, sx, cy, f.sp);
      const ax = sx + f.tw + gap + (hot ? shift : 0);
      x.save(); x.filter = `blur(${3 * SS}px)`; arrowRight(x, ax, cy, alen, f.fs * 0.22, f.fs * 0.1, 'rgba(0,0,0,0.7)'); x.restore();
      arrowRight(x, ax, cy, alen, f.fs * 0.22, f.fs * 0.1, hot ? css(acc) : '#fff');
      if (hot) { x.fillStyle = css(acc); x.fillRect(sx, 96 * SS, f.tw, 4 * SS); }
      return total;
    },
    pill(x, text, hot, acc, W) {
      const ph = 80 * SS, lw = 3 * SS, cy = 64 * SS;
      const pad = (fs) => fs * 1.5;
      const f = fit(x, text, 600, 44 * SS, 16 * SS, 0.1, (fs) => pad(fs) * 2, W * 0.96);
      const total = f.tw + pad(f.fs) * 2, sx = (W - total) / 2;
      rrect(x, sx + lw / 2, cy - ph / 2, total - lw, ph, ph / 2);
      x.fillStyle = hot ? css(acc) : 'rgba(8,10,14,0.62)'; x.fill();
      x.lineWidth = lw; x.strokeStyle = hot ? css(acc) : 'rgba(255,255,255,0.6)'; x.stroke();
      x.textBaseline = 'middle'; x.fillStyle = hot ? inkOn(acc) : '#fff';
      drawSpaced(x, text, sx + pad(f.fs), cy + 2 * SS, f.sp);
      return total;
    },
    plate(x, text, hot, acc, W) {
      const ph = 84 * SS, lw = 3 * SS, cy = 64 * SS;
      const padL = (fs) => fs * 0.9, padR = (fs) => fs * 0.8, gap = (fs) => fs * 0.5, alen = (fs) => fs * 0.6;
      const f = fit(x, text, 600, 44 * SS, 16 * SS, 0.12, (fs) => padL(fs) + gap(fs) + alen(fs) + padR(fs), W * 0.96);
      const total = padL(f.fs) + f.tw + gap(f.fs) + alen(f.fs) + padR(f.fs), sx = (W - total) / 2;
      rrect(x, sx + lw / 2, cy - ph / 2, total - lw, ph, 10 * SS);
      x.fillStyle = 'rgba(10,12,16,0.8)'; x.fill();
      x.lineWidth = lw; x.strokeStyle = hot ? css(acc) : 'rgba(255,255,255,0.14)'; x.stroke();
      x.textBaseline = 'middle'; x.fillStyle = '#fff';
      drawSpaced(x, text, sx + padL(f.fs), cy + 2 * SS, f.sp);
      arrowRight(x, sx + padL(f.fs) + f.tw + gap(f.fs), cy, alen(f.fs), f.fs * 0.2, f.fs * 0.09, hot ? css(acc) : 'rgba(255,255,255,0.75)');
      return total;
    }
  };

  // ------------------------------------------------------------ shared texture helpers (theme styles)
  function speckle(x, x0, y0, w, h, rnd, n, col, amax) {
    x.save(); x.fillStyle = col;
    for (let i = 0; i < n; i++) { x.globalAlpha = rnd() * amax; const s = 0.6 + rnd() * 1.6; x.fillRect(x0 + rnd() * w, y0 + rnd() * h, s, s); }
    x.restore();
  }
  function blotches(x, x0, y0, w, h, rnd, n, col, amax) {
    x.save();
    for (let i = 0; i < n; i++) {
      const cx = x0 + rnd() * w, cy = y0 + rnd() * h, r = 4 + rnd() * Math.min(w, h) * 0.5;
      const g = x.createRadialGradient(cx, cy, 0, cx, cy, r); g.addColorStop(0, col.replace('A', (amax * (0.4 + rnd() * 0.6)).toFixed(3))); g.addColorStop(1, col.replace('A', '0'));
      x.fillStyle = g; x.fillRect(cx - r, cy - r, r * 2, r * 2);
    }
    x.restore();
  }
  // a rectangle with torn, slightly uneven edges
  function tornPath(x, x0, y0, w, h, rnd, jag) {
    const pts = [], seg = (ax, ay, bx, by, n, nx, ny) => { for (let i = 0; i < n; i++) { const t = i / n, j = (rnd() - 0.5) * jag * 2; pts.push([ax + (bx - ax) * t + nx * j, ay + (by - ay) * t + ny * j]); } };
    const nH = Math.max(6, Math.round(w / 22)), nV = Math.max(3, Math.round(h / 10));
    seg(x0, y0, x0 + w, y0, nH, 0, 0.35); seg(x0 + w, y0, x0 + w, y0 + h, nV, 1, 0); seg(x0 + w, y0 + h, x0, y0 + h, nH, 0, 0.35); seg(x0, y0 + h, x0, y0, nV, 0.5, 0);
    x.beginPath(); pts.forEach(([px, py], i) => i ? x.lineTo(px, py) : x.moveTo(px, py)); x.closePath();
  }
  function ribbonPath(x, x0, y0, w, h, notch) {
    x.beginPath(); x.moveTo(x0, y0); x.lineTo(x0 + w, y0); x.lineTo(x0 + w - notch, y0 + h / 2); x.lineTo(x0 + w, y0 + h); x.lineTo(x0, y0 + h); x.lineTo(x0 + notch, y0 + h / 2); x.closePath();
  }
  function sparkle(x, cx, cy, r, col) {
    x.save(); x.fillStyle = col; x.beginPath();
    for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4 - Math.PI / 2, rr = i % 2 ? r * 0.22 : r; x.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr); }
    x.closePath(); x.fill(); x.restore();
  }
  function chevrons(x, rx, cy, s, lw, front, back) {
    const one = (ox, col) => { x.strokeStyle = col; x.lineWidth = lw; x.lineCap = 'square'; x.lineJoin = 'miter'; x.beginPath(); x.moveTo(ox - s * 0.5, cy - s); x.lineTo(ox + s * 0.5, cy); x.lineTo(ox - s * 0.5, cy + s); x.stroke(); };
    x.save(); one(rx - s * 1.5, back); one(rx, front); x.restore();
  }
  function cornerMarks(x, x0, y0, w, h, len, th, col) {
    x.save(); x.fillStyle = col;
    for (const [cx, cy, sx, sy] of [[x0, y0, 1, 1], [x0 + w, y0, -1, 1], [x0, y0 + h, 1, -1], [x0 + w, y0 + h, -1, -1]]) {
      x.fillRect(sx > 0 ? cx : cx - len, sy > 0 ? cy : cy - th, len, th); x.fillRect(sx > 0 ? cx : cx - th, sy > 0 ? cy : cy - len, th, len);
    }
    x.restore();
  }

  // ------------------------------------------------------------ theme DEPLOY styles (same click box as the others)
  Object.assign(DRAW, {
    terminal(x, base, hot, text) {
      const ink = hot ? '#e6ffec' : css(mix(base, WHITE, 0.45));
      x.fillStyle = hot ? css(mix(base, BLACK, 0.72), 0.92) : css(mix(base, BLACK, 0.86), 0.85);
      x.fillRect(BX0, BY0, BW, BH);
      if (hot) { x.save(); x.beginPath(); x.rect(BX0, BY0, BW, BH); x.clip(); x.strokeStyle = css(base, 0.35); x.lineWidth = 26 * SS; x.strokeRect(BX0, BY0, BW, BH); x.restore(); }
      x.lineWidth = 3 * SS; x.strokeStyle = css(base, hot ? 1 : 0.55); x.strokeRect(BX0 + 1.5 * SS, BY0 + 1.5 * SS, BW - 3 * SS, BH - 3 * SS);
      cornerMarks(x, BX0, BY0, BW, BH, 30 * SS, 5 * SS, css(base));
      const f = fit(x, text, 400, 70 * SS, 20 * SS, 0.3, (fs) => hot ? fs * 0.9 : 0, BW * 0.78, F.mono);
      x.font = `400 ${f.fs}px ${F.mono}`; x.textBaseline = 'middle'; x.fillStyle = ink;
      const total = f.tw + (hot ? f.fs * 0.9 : 0), sx = (BX0 + BX1) / 2 - total / 2;
      drawSpaced(x, text, sx, BCY + 3 * SS, f.sp);
      if (hot) x.fillRect(sx + f.tw + f.fs * 0.3, BCY - f.fs * 0.36, f.fs * 0.5, f.fs * 0.74);
    },
    stencil(x, base, hot, text) {
      const rnd = rng('deploy-stencil'), fill = hot ? mix(base, WHITE, 0.12) : base, ink = inkOn(fill);
      tornPath(x, BX0, BY0, BW, BH, rnd, 3 * SS); x.fillStyle = css(fill); x.fill();
      x.save(); x.clip(); speckle(x, BX0, BY0, BW, BH, rnd, 1400, '#000', 0.35); blotches(x, BX0, BY0, BW, BH, rnd, 14, 'rgba(255,250,235,A)', 0.22); x.restore();
      const chevW = BH * 0.62, f = fit(x, text, 700, 66 * SS, 20 * SS, 0.2, () => 0, (BW - chevW) * 0.78, F.stencil);
      x.font = `700 ${f.fs}px ${F.stencil}`; x.textBaseline = 'middle'; x.fillStyle = ink;
      drawSpaced(x, text, BX0 + (BW - chevW) / 2 - f.tw / 2, BCY + 3 * SS, f.sp);
      chevrons(x, BX1 - chevW * 0.42 + (hot ? 8 * SS : 0), BCY, BH * 0.17, 8 * SS, '#e2b33a', ink);
    },
    ribbon(x, base, hot, text) {
      const rnd = rng('deploy-ribbon'), fill = hot ? mix(base, WHITE, 0.12) : base, edge = mix(base, BLACK, 0.38), notch = BH * 0.32;
      ribbonPath(x, BX0, BY0, BW, BH, notch); x.fillStyle = css(edge); x.fill();
      ribbonPath(x, BX0 + 8 * SS, BY0 + 7 * SS, BW - 16 * SS, BH - 14 * SS, notch * 0.85); x.fillStyle = css(fill); x.fill();
      x.save(); x.clip(); speckle(x, BX0, BY0, BW, BH, rnd, 900, '#000', 0.22); x.restore();
      const ink = inkOn(fill) === '#ffffff' ? '#f6ecd6' : '#3a1612';
      const f = fit(x, text, 400, 64 * SS, 20 * SS, 0.08, (fs) => fs * 1.6, (BW - notch * 2) * 0.82, F.slab);
      x.font = `400 ${f.fs}px ${F.slab}`; x.textBaseline = 'middle'; x.fillStyle = ink;
      const sx = (BX0 + BX1) / 2 - f.tw / 2; drawSpaced(x, text, sx, BCY + 3 * SS, f.sp);
      const gold = hot ? '#f4d27a' : '#e8c06a';
      sparkle(x, sx - f.fs * 0.6, BCY, f.fs * 0.3, gold); sparkle(x, sx + f.tw + f.fs * 0.6, BCY, f.fs * 0.3, gold);
    }
  });
  DEPLOY_STYLES.push(['terminal', 'Terminal', 'Bracketed HUD frame, monospace'], ['stencil', 'Stencil tag', 'Worn torn-edge tag, stencil type'], ['ribbon', 'Ribbon', 'Retro enamel ribbon banner']);

  // ------------------------------------------------------------ theme link styles
  Object.assign(LINK, {
    bracket(x, text, hot, acc, W) {
      const t = `[ ${text} ]`, f = fit(x, t, 400, 54 * SS, 16 * SS, 0.06, () => 0, W * 0.96, F.mono);
      x.font = `400 ${f.fs}px ${F.mono}`; x.textBaseline = 'middle';
      const sx = (W - f.tw) / 2, cy = 62 * SS;
      shadowText(x, t, sx, cy, f.sp);
      x.save(); if (hot) { x.shadowColor = css(acc, 0.9); x.shadowBlur = 14 * SS; }
      x.fillStyle = hot ? '#eafff0' : css(mix(acc, WHITE, 0.35)); drawSpaced(x, t, sx, cy, f.sp); x.restore();
      return f.tw;
    },
    typewriter(x, text, hot, acc, W) {
      const t = text + '  \u203A', f = fit(x, t, 400, 50 * SS, 16 * SS, 0.05, () => 10 * SS, W * 0.96, F.type);
      x.font = `400 ${f.fs}px ${F.type}`; x.textBaseline = 'middle';
      const sx = (W - f.tw) / 2, cy = 58 * SS;
      shadowText(x, t, sx, cy, f.sp); x.fillStyle = '#efe7cf'; drawSpaced(x, t, sx, cy, f.sp);
      x.fillStyle = hot ? css(mix(acc, WHITE, 0.25)) : css(acc, 0.8); x.fillRect(sx, 98 * SS, f.tw, (hot ? 5 : 3) * SS);
      return f.tw + 10 * SS;
    },
    sign(x, text, hot, acc, W) {
      const ph = 82 * SS, cy = 64 * SS, pad = (fs) => fs * 0.9, rnd = rng('link-sign');
      const f = fit(x, text, 700, 46 * SS, 16 * SS, 0.06, (fs) => pad(fs) * 2, W * 0.96, F.ui);
      const total = f.tw + pad(f.fs) * 2, sx = (W - total) / 2, bg = hot ? acc : [239, 227, 194];
      rrect(x, sx + 2 * SS, cy - ph / 2, total - 4 * SS, ph, 9 * SS); x.fillStyle = css(bg); x.fill();
      x.save(); x.clip(); speckle(x, sx, cy - ph / 2, total, ph, rnd, 500, '#000', 0.2); x.restore();
      x.lineWidth = 4 * SS; x.strokeStyle = css(hot ? mix(acc, BLACK, 0.35) : acc); x.stroke();
      rrect(x, sx + 9 * SS, cy - ph / 2 + 7 * SS, total - 18 * SS, ph - 14 * SS, 5 * SS); x.lineWidth = 2 * SS; x.stroke();
      x.font = `700 ${f.fs}px ${F.ui}`; x.textBaseline = 'middle'; x.fillStyle = hot ? inkOn(acc) : css(acc);
      drawSpaced(x, text, sx + pad(f.fs), cy + 2 * SS, f.sp);
      return total;
    },
    field(x, text, hot, acc, W) {
      const t = text + '  \u203A', f = fit(x, t, 600, 52 * SS, 16 * SS, 0.1, () => 10 * SS, W * 0.96, F.ui);
      x.font = `600 ${f.fs}px ${F.ui}`; x.textBaseline = 'middle';
      const sx = (W - f.tw) / 2 + (hot ? 4 * SS : 0), cy = 58 * SS;
      shadowText(x, t, sx, cy, f.sp); x.fillStyle = '#f0e6c8'; drawSpaced(x, t, sx, cy, f.sp);
      x.fillStyle = hot ? css(mix(acc, WHITE, 0.2)) : css(acc, 0.7); x.fillRect((W - f.tw) / 2, 98 * SS, f.tw, (hot ? 5 : 3) * SS);
      return f.tw + 10 * SS;
    }
  });
  LINK_STYLES.push(['bracket', 'Bracket', '[ TERMINAL ] text, glows on hover'], ['typewriter', 'Typewriter', 'Typewritten, underlined'], ['sign', 'Sign', 'Small enamel sign, fills on hover'], ['field', 'Field', 'Cream text, coloured underline']);

  // ------------------------------------------------------------ Arma's own pause buttons: one texture per button and state
  // Drawn at the button's real proportions (w x h design px) into 1024x128. Arma draws the label on top.
  const PAUSE_STYLES = [
    ['flat', 'Flat', 'Plain colour boxes (original)'],
    ['terminal', 'Terminal', 'Bracketed green HUD frames, red ABORT'],
    ['ww2', 'Stencil tags', 'Worn khaki tags; full width on hover'],
    ['retro', 'Enamel signs', 'Retro signs, ribbon banner on hover'],
    ['vietnam', 'Jungle tags', 'Tan tags; mustard on hover']
  ];
  // per style: label colours, indent and alignment (shared with the config generator)
  const PAUSE_TEXT = (root.Gen && root.Gen.PAUSE_TEXT) || {};
  const pauseInk = (style, key) => { const t = PAUSE_TEXT[style]; return (t && (t[key] || t.def)) || '#ededed'; };
  function labelW(label, fontPx) { const c = canvas(4, 4).getContext('2d'); c.font = `600 ${fontPx}px ${F.ui}`; return c.measureText(label).width * 1.04; }
  const PAUSE = {
    terminal(x, w, h, key, st, o) {
      const c = key === 'abort' ? [255, 84, 84] : [61, 255, 110], m = 2;
      x.fillStyle = st === 'hot' ? 'rgba(18,64,32,.82)' : st === 'off' ? 'rgba(8,24,12,.5)' : 'rgba(8,24,12,.64)';
      if (key === 'abort') x.fillStyle = st === 'hot' ? 'rgba(70,16,16,.82)' : st === 'off' ? 'rgba(24,8,8,.5)' : 'rgba(26,8,8,.64)';
      x.fillRect(m, m, w - 2 * m, h - 2 * m);
      if (st === 'hot') { x.save(); x.beginPath(); x.rect(m, m, w - 2 * m, h - 2 * m); x.clip(); x.strokeStyle = css(c, 0.3); x.lineWidth = 12; x.strokeRect(m, m, w - 2 * m, h - 2 * m); x.restore(); }
      x.lineWidth = 1.6; x.strokeStyle = css(c, st === 'hot' ? 1 : st === 'off' ? 0.18 : 0.38); x.strokeRect(m + 0.8, m + 0.8, w - 2 * m - 1.6, h - 2 * m - 1.6);
      if (st !== 'off') cornerMarks(x, m, m, w - 2 * m, h - 2 * m, st === 'hot' ? 14 : 11, 2.4, css(c, st === 'hot' ? 1 : 0.85));
      if (st === 'hot') {
        x.strokeStyle = css(c); x.lineWidth = 2; x.lineCap = 'round';
        x.beginPath(); x.moveTo(13, h / 2 - 5); x.lineTo(18, h / 2); x.lineTo(13, h / 2 + 5); x.stroke();
        x.beginPath(); x.moveTo(w - 13, h / 2 - 5); x.lineTo(w - 18, h / 2); x.lineTo(w - 13, h / 2 + 5); x.stroke();
      }
    },
    ww2(x, w, h, key, st, o) { tagButton(x, w, h, key, st, o, key === 'abort' ? ['#c48a6e', '#d29c80'] : ['#b8a679', '#c9b88a'], ['#e8c34a', '#f3ecd8']); },
    vietnam(x, w, h, key, st, o) { tagButton(x, w, h, key, st, o, key === 'abort' ? ['#8f6b4a', '#a37b56'] : ['#cbb987', '#e0bf55'], ['#a8322a', '#f6ecd6']); },
    retro(x, w, h, key, st, o) {
      const V = { restart: ['#6e9db3', '#2f5566'], manual: ['#eee2bf', '#8a7a55'], abort: ['#c23b2e', '#7d1f17'] }[key] || ['#efe3c2', '#b8322a'];
      const bg = hexRgb(V[0]), bd = hexRgb(V[1]), rnd = rng('retro-' + key + st), cx = w / 2, tw = labelW(o.label || '', o.font);
      if (st === 'hot') {
        ribbonPath(x, 0, 3, w, h - 6, 11); x.fillStyle = css(bd); x.fill();
        ribbonPath(x, 3, 6, w - 6, h - 12, 9.5); x.fillStyle = css(bg); x.fill();
        x.save(); x.clip(); speckle(x, 0, 0, w, h, rnd, 260, '#000', 0.2); x.restore();
        const g = '#d4a43c'; sparkle(x, cx - tw / 2 - 16, h / 2, 6.5, g); sparkle(x, cx + tw / 2 + 16, h / 2, 6.5, g);
        return;
      }
      if (st === 'off') x.globalAlpha = 0.5;
      rrect(x, 3, 3, w - 6, h - 7, 6); x.fillStyle = css(bg); x.fill();
      x.save(); x.clip(); speckle(x, 0, 0, w, h, rnd, 260, '#000', 0.2); x.restore();
      x.fillStyle = 'rgba(0,0,0,.28)'; x.fillRect(8, h - 4, w - 16, 2);
      x.lineWidth = 2.4; x.strokeStyle = css(bd); rrect(x, 3, 3, w - 6, h - 7, 6); x.stroke();
      x.lineWidth = 1.1; rrect(x, 7, 7, w - 14, h - 15, 3.5); x.stroke();
      if (key === 'restart' && st !== 'off') { sparkle(x, 22, h / 2 - 1, 6, '#f6ecd6'); sparkle(x, w - 22, h / 2 - 1, 6, '#f6ecd6'); }
      if (key === 'options') {
        x.fillStyle = css(bd); const gap = tw / 2 + 12, y = h / 2 - 3;
        for (const dy of [0, 4]) { x.fillRect(18, y + dy, Math.max(0, cx - gap - 18), 1.4); x.fillRect(cx + gap, y + dy, Math.max(0, w - 18 - cx - gap), 1.4); }
      }
      x.globalAlpha = 1;
    }
  };
  function tagButton(x, w, h, key, st, o, cols, chev) {
    const rnd = rng('tag-' + key + st), full = st === 'hot';
    const tagW = full ? w - 2 : key === 'sub' ? w * 0.62 : Math.min(w - 2, Math.max(84, labelW(o.label || '', o.font) + 30));
    if (st === 'off') x.globalAlpha = 0.5;
    tornPath(x, 1, 3, tagW, h - 6, rnd, 1.4); x.fillStyle = full ? cols[1] : cols[0]; x.fill();
    x.save(); x.clip(); speckle(x, 0, 0, tagW + 2, h, rnd, 520, '#000', 0.38); blotches(x, 0, 0, tagW, h, rnd, 6, 'rgba(255,250,235,A)', 0.2); x.restore();
    x.globalAlpha = 1;
    if (full) chevrons(x, w - 16, h / 2, h * 0.17, 3.2, chev[0], chev[1]);
  }
  function pauseTexture(style, key, state, o) {
    const W = 1024, H = 128, big = canvas(W * SS, H * SS), x = big.getContext('2d');
    x.scale(W * SS / o.w, H * SS / o.h);
    (PAUSE[style] || (() => {}))(x, o.w, o.h, key, state, o);
    return finish(big, W, H);
  }

  // ------------------------------------------------------------ pictures: retro heading, scanlines
  const HEADINGS = [
    ['auto', 'Match theme', 'Retro script with the Retro signs buttons, Arma text with the rest'],
    ['text', 'Arma text', "Arma's own GAME PAUSED title"],
    ['retro', 'Retro script', 'Script over bold slab letters, with a sparkle'],
    ['stencil', 'Stencil', 'Worn army stencil with a painted stripe'],
    ['terminal', 'Terminal', 'Glowing monospace with a block cursor'],
    ['stamp', 'Stamp', 'Typewriter words in a tilted ink-stamp frame']
  ];
  const HEAD_COLORS = {   // [letters, outline, accent]
    retro: ['#f4e6c6', '#8c2a22', '#e8c06a'], stencil: ['#e6dcc0', '#1b1a13', '#b3312c'], terminal: ['#5dff85', '#06200e', '#5dff85'], stamp: ['#e0503f', '#1d0f0c', '#e0503f']
  };
  // d: { top, bottom, fill, edge, accent } - empty colours use the style's own. Drawn in a 300x150 box.
  function heading(style, d) {
    const W = 1024, H = 512, big = canvas(W * SS, H * SS), x = big.getContext('2d'), base = HEAD_COLORS[style] || HEAD_COLORS.retro;
    const fill = d.fill || base[0], edge = d.edge || base[1], accent = d.accent || base[2];
    x.scale(W * SS / 300, H * SS / 150);
    const put = (t, px, py, lw) => { if (lw) { x.lineJoin = 'round'; x.strokeStyle = edge; x.lineWidth = lw; x.strokeText(t, px, py); } x.fillStyle = fill; x.fillText(t, px, py); };
    const size = (t, font, s, max) => { do { x.font = font.replace('#', s); s -= 2; } while (x.measureText(t).width > max && s > 14); return x.measureText(t).width; };
    const t1 = d.top || '', t2 = (d.bottom || '').toUpperCase();
    if (style === 'stencil') {
      const f = `700 #px ${F.stencil}`, a = t1.toUpperCase(); let w = 0;
      if (a) { w = size(a, f, 50, 282); put(a, 8, 66, 5); }
      if (t2) { w = Math.max(w, size(t2, f, 62, 282)); put(t2, 8, 120, 5); }
      if (w) { x.fillStyle = accent; tornPath(x, 8, 131, w, 7, rng('head-stripe'), 1.2); x.fill(); }
      const rnd = rng('head-wear'); x.globalCompositeOperation = 'destination-out'; speckle(x, 0, 0, 300, 150, rnd, 1500, '#000', 0.75);
    } else if (style === 'terminal') {
      const f = `400 #px ${F.mono}`, a = t1.toUpperCase(); let w = 0, y = 128;
      x.shadowColor = fill; x.shadowBlur = 16;
      if (a) { size(a, f, 46, 250); put(a, 8, t2 ? 74 : 128, 4); if (!t2) w = x.measureText(a).width; }
      if (t2) { w = size(t2, f, 58, 250); put(t2, 8, y, 4); }
      if (w) { x.fillStyle = accent; x.fillRect(16 + w, y - 38, 20, 40); }
    } else if (style === 'stamp') {
      const f = `400 #px ${F.type}`, a = t1.toUpperCase();
      x.translate(150, 84); x.rotate(-5 * Math.PI / 180); x.textAlign = 'center';
      if (a) { size(a, f, 34, 220); put(a, 0, t2 ? -14 : 12, 3); }
      if (t2) { size(t2, f, 46, 230); put(t2, 0, a ? 34 : 14, 3); }
      if (a || t2) { x.strokeStyle = accent; x.lineWidth = 5; rrect(x, -132, -50, 264, 100, 6); x.stroke(); x.lineWidth = 1.8; rrect(x, -124, -42, 248, 84, 3); x.stroke(); }
      x.setTransform(W * SS / 300, 0, 0, H * SS / 150, 0, 0);
      const rnd = rng('head-ink'); x.globalCompositeOperation = 'destination-out'; speckle(x, 0, 0, 300, 150, rnd, 1900, '#000', 0.8);
    } else {
      if (t1) { x.save(); x.translate(10, 54); x.rotate(-8 * Math.PI / 180); size(t1, `400 #px ${F.script}`, 60, 200); put(t1, 0, 0, 5); x.restore(); }
      if (t2) { size(t2, `400 #px ${F.slab}`, 66, 270); put(t2, 22, 132, 7); }
      sparkle(x, 280, 24, 17, accent);
    }
    return finish(big, W, H);
  }
  function scanlines() {
    const c = canvas(64, 1024), x = c.getContext('2d'); x.fillStyle = '#000';
    for (let y = 0; y < 1024; y += 4) x.fillRect(0, y, 64, 2);
    return c;
  }

  // Whole-menu looks: each sets the button styles and the colours that go with them.
  // title/tag: main and pause title colours; pause: Arma's pause buttons; scan: scanline layer; overlay: built-in overlay id.
  const P0 = { style: 'flat', h: 42, gap: 6, font: 19 };
  const PRESETS = [
    { id: 'jantac', name: 'JANTAC', deploy: 'jantac', color: '#2f56d8', link: 'jantac', accent: '#7d9bff', bar: '#131418', pauseColor: '#2f56d8', title: '#ffffff', tag: '#ffffff', pause: P0, scan: false },
    { id: 'field', name: 'Field', deploy: 'block', color: '#5b6b3a', link: 'arrow', accent: '#cdb57e', bar: '#15160f', pauseColor: '#5b6b3a', title: '#ffffff', tag: '#ffffff', pause: P0, scan: false },
    { id: 'night', name: 'Night ops', deploy: 'tonal', color: '#c8402f', link: 'plate', accent: '#e0624f', bar: '#0d0e10', pauseColor: '#a3362a', title: '#ffffff', tag: '#ffffff', pause: P0, scan: false },
    { id: 'desert', name: 'Desert', deploy: 'solid', color: '#b5793a', link: 'pill', accent: '#e3a35c', bar: '#17130f', pauseColor: '#b5793a', title: '#ffffff', tag: '#ffffff', pause: P0, scan: false },
    { id: 'steel', name: 'Steel', deploy: 'pill', color: '#4c5866', link: 'arrow', accent: '#a7bccf', bar: '#121417', pauseColor: '#4c5866', title: '#ffffff', tag: '#ffffff', pause: P0, scan: false },
    { id: 'terminal', name: 'Terminal', theme: true, deploy: 'terminal', color: '#3dff6e', link: 'bracket', accent: '#3dff6e', bar: '#06100a', pauseColor: '#2a9a4a', title: '#d9ffe3', tag: '#8dffa8', pause: { style: 'terminal', h: 44, gap: 10, font: 20 }, scan: true, overlay: 'coldwar' },
    { id: 'ww2', name: 'WW2 stencil', theme: true, deploy: 'stencil', color: '#c2b083', link: 'typewriter', accent: '#b8a679', bar: '#1b1a13', pauseColor: '#b8a679', title: '#efe7cf', tag: '#e6dcc0', pause: { style: 'ww2', h: 44, gap: 10, font: 21 }, scan: false, overlay: 'flag' },
    { id: 'retro', name: 'Retro signs', theme: true, deploy: 'ribbon', color: '#c23b2e', link: 'sign', accent: '#b8322a', bar: '#183038', pauseColor: '#c23b2e', title: '#f6ead0', tag: '#f2dcb4', pause: { style: 'retro', h: 50, gap: 14, font: 22 }, scan: false, overlay: 'retro' },
    { id: 'vietnam', name: 'Jungle', theme: true, deploy: 'stencil', color: '#a8322a', link: 'field', accent: '#cbb987', bar: '#1b2214', pauseColor: '#cbb987', title: '#f0e6c8', tag: '#e9dcb4', pause: { style: 'vietnam', h: 44, gap: 10, font: 21 }, scan: false, overlay: 'vietnam' }
  ];

  function rgbaOf(c) { return c.getContext('2d').getImageData(0, 0, c.width, c.height).data; }

  root.Buttons = { ready, deploy, link, rgbaOf, DEPLOY_STYLES, LINK_STYLES, PRESETS, PAUSE_STYLES, PAUSE_TEXT, pauseInk, pauseTexture, HEADINGS, HEAD_COLORS, heading, scanlines };
})(window);
