// JANFU Menu Editor - draws the DEPLOY and link button textures (same look as JANTAC_UI v26+).
(function (root) {
  'use strict';
  const SS = 2;               // supersampling
  const FONT = 'InterTex';

  function hexRgb(hex) { const h = hex.replace('#', ''); return [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16)); }
  function mix(c, t, k) { return c.map((v, i) => Math.round(v + (t[i] - v) * k)); }
  const css = (c, a) => `rgba(${c[0]},${c[1]},${c[2]},${a == null ? 1 : a})`;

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

  // DEPLOY: 1024x256, slanted blue button with a play arrow. vis = [0.06, 0.2, 0.88, 0.6]
  function deploy(label, color, hot) {
    const W = 1024 * SS, H = 256 * SS, big = canvas(W, H), x = big.getContext('2d');
    const base = hexRgb(color || '#2f56d8');
    const top = hot ? mix(base, [255, 255, 255], 0.12) : base;
    const bot = hot ? mix(base, [0, 0, 0], 0.25) : mix(base, [0, 0, 0], 0.32);
    const glow = mix(base, [255, 255, 255], 0.2);
    const edge = mix(base, [255, 255, 255], 0.62);
    const x0 = 60 * SS, y0 = 52 * SS, x1 = 964 * SS, y1 = 204 * SS, sl = 30 * SS;
    const poly = () => { x.beginPath(); x.moveTo(x0 + sl, y0); x.lineTo(x1, y0); x.lineTo(x1 - sl, y1); x.lineTo(x0, y1); x.closePath(); };
    // glow
    x.save(); x.filter = `blur(${16 * SS}px)`; poly(); x.fillStyle = css(glow, hot ? 0.67 : 0.47); x.fill(); x.restore();
    // body
    const g = x.createLinearGradient(0, y0, 0, y1); g.addColorStop(0, css(top)); g.addColorStop(1, css(bot));
    poly(); x.fillStyle = g; x.fill();
    x.lineWidth = 3 * SS; x.lineJoin = 'round'; x.strokeStyle = css(edge, hot ? 1 : 0.82); poly(); x.stroke();
    // arrow + spaced label, fitted inside the shape
    let fs = 68 * SS; const text = (label || 'DEPLOY').toUpperCase();
    let sp, tw, aw, gap;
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
    return { canvas: finish(big, 1024, 256), vis: [0.06, 0.2, 0.88, 0.6] };
  }

  // Link: 1024x128, spaced white text, small arrow and an underline (blue on hover).
  // Returns the fraction of the width the drawn link uses (text + arrow + underline).
  function link(label, hot, accent) {
    const W = 1024 * SS, H = 128 * SS, big = canvas(W, H), x = big.getContext('2d');
    const text = (label || '').toUpperCase();
    let fs = 52 * SS, sp, tw;
    const aw = 30 * SS, gap = 22 * SS;
    for (; fs > 16 * SS; fs -= 2 * SS) { x.font = `600 ${fs}px ${FONT}`; sp = 0.16 * fs; tw = textWidth(x, text, sp); if (tw + gap + aw <= W * 0.96) break; }
    const total = tw + gap + aw, sx = (W - total) / 2, cy = 58 * SS;
    x.textBaseline = 'middle';
    // soft shadow for readability
    x.save(); x.filter = `blur(${4 * SS}px)`; x.fillStyle = 'rgba(0,0,0,0.8)'; drawSpaced(x, text, sx, cy, sp); x.restore();
    x.fillStyle = '#fff'; drawSpaced(x, text, sx, cy, sp);
    // arrow
    const ax = sx + tw + gap, s = 24 * SS;
    x.strokeStyle = '#fff'; x.lineWidth = 5 * SS; x.lineCap = 'round'; x.lineJoin = 'round';
    x.beginPath(); x.moveTo(ax, cy + s / 2); x.lineTo(ax + s, cy - s / 2); x.stroke();
    x.beginPath(); x.moveTo(ax + s * 0.35, cy - s / 2); x.lineTo(ax + s, cy - s / 2); x.lineTo(ax + s, cy + s * 0.15); x.stroke();
    // underline
    const uy = 96 * SS;
    x.fillStyle = hot ? css(hexRgb(accent || '#7d9bff')) : 'rgba(255,255,255,0.51)';
    x.fillRect(sx, uy, total, (hot ? 4 : 3) * SS);
    return { canvas: finish(big, 1024, 128), fraction: Math.min(1, (total + 8 * SS) / W) };
  }

  function rgbaOf(c) { return c.getContext('2d').getImageData(0, 0, c.width, c.height).data; }

  root.Buttons = { ready, deploy, link, rgbaOf };
})(window);
