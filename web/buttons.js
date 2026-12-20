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

  async function ready() {
    await Promise.all([document.fonts.load(`700 40px ${FONT}`), document.fonts.load(`600 40px ${FONT}`)]);
  }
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
  function fit(x, text, weight, start, min, track, extra, maxW) {
    let fs = start, sp, tw;
    for (; fs > min; fs -= 2 * SS) { x.font = `${weight} ${fs}px ${FONT}`; sp = track * fs; tw = textWidth(x, text, sp); if (tw + extra(fs) <= maxW) break; }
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

  // Whole-menu looks: each sets the button styles and the colours that go with them.
  const PRESETS = [
    { id: 'jantac', name: 'JANTAC', deploy: 'jantac', color: '#2f56d8', link: 'jantac', accent: '#7d9bff', bar: '#131418', pause: '#2f56d8' },
    { id: 'field', name: 'Field', deploy: 'block', color: '#5b6b3a', link: 'arrow', accent: '#cdb57e', bar: '#15160f', pause: '#5b6b3a' },
    { id: 'night', name: 'Night ops', deploy: 'tonal', color: '#c8402f', link: 'plate', accent: '#e0624f', bar: '#0d0e10', pause: '#a3362a' },
    { id: 'desert', name: 'Desert', deploy: 'solid', color: '#b5793a', link: 'pill', accent: '#e3a35c', bar: '#17130f', pause: '#b5793a' },
    { id: 'steel', name: 'Steel', deploy: 'pill', color: '#4c5866', link: 'arrow', accent: '#a7bccf', bar: '#121417', pause: '#4c5866' }
  ];

  function rgbaOf(c) { return c.getContext('2d').getImageData(0, 0, c.width, c.height).data; }

  root.Buttons = { ready, deploy, link, rgbaOf, DEPLOY_STYLES, LINK_STYLES, PRESETS };
})(window);
