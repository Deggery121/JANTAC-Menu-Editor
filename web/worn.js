// The worn look: any picture gets the torn right edge and rubbed paint of the built-in flags.
// lib/worn.webp holds both: its brightness is the paint wear, its transparency is the torn shape.
const Worn = (() => {
  const W = 1672, H = 941, TRIM = 0.567, FAR = 4000;
  const DEFAULTS = { x: 330, y: 410, size: 85, rot: -19, wear: 100, fill: 'edges', color: '#262524', crop: { l: 0, r: 0, t: 0, b: 0 } };
  const grain = {};   // per output width
  async function load(w) {
    if (grain[w]) return grain[w];
    const r = await fetch('lib/worn.webp'); if (!r.ok) throw new Error('The worn texture could not be loaded.');
    const bmp = await createImageBitmap(await r.blob()), h = Math.round(w * H / W), c = new OffscreenCanvas(w, h), x = c.getContext('2d');
    x.imageSmoothingQuality = 'high'; x.drawImage(bmp, 0, 0, w, h);
    return grain[w] = x.getImageData(0, 0, w, h).data;
  }
  // the picture in place, before any wear; pad = also fill what it doesn't cover
  function place(x, w, src, o, pad) {
    const k = w / W, c = o.crop, sx = src.width * c.l, sy = src.height * c.t, sw = Math.max(4, src.width * (1 - c.l - c.r)), sh = Math.max(4, src.height * (1 - c.t - c.b));
    const h = H * o.size / 100, ww = h * sw / sh, L = -ww / 2, T = -h / 2;
    x.save(); x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high';
    if (pad && o.fill === 'color') { x.fillStyle = o.color; x.fillRect(0, 0, w, w * H / W); }
    x.scale(k, k); x.translate(o.x, o.y); x.rotate(o.rot * Math.PI / 180);
    if (pad && o.fill === 'edges') {   // carry the outermost pixels outwards, so stripes run on
      const ix = sx + Math.min(2, sw / 4), iy = sy + Math.min(2, sh / 4), jx = sx + sw - Math.min(3, sw / 4), jy = sy + sh - Math.min(3, sh / 4);
      for (const [px, dx] of [[ix, L - FAR], [jx, L + ww - 1]]) {
        for (const [py, dy] of [[iy, T - FAR], [jy, T + h - 1]]) x.drawImage(src, px, py, 1, 1, dx, dy, FAR + 1, FAR + 1);
        x.drawImage(src, px, sy, 1, sh, dx, T, FAR + 1, h);
      }
      for (const [py, dy] of [[iy, T - FAR], [jy, T + h - 1]]) x.drawImage(src, sx, py, sw, 1, L, dy, ww, FAR + 1);
    }
    x.drawImage(src, sx, sy, sw, sh, L, T, ww, h);
    x.restore();
  }
  function render(src, o, w, g) {
    const h = Math.round(w * H / W), c = new OffscreenCanvas(w, h), x = c.getContext('2d', { willReadFrequently: true });
    place(x, w, src, o, true);
    const d = x.getImageData(0, 0, w, h), p = d.data, s = o.wear / 100;
    for (let i = 0; i < p.length; i += 4) {
      const a = g[i + 3]; if (a < 10 || !p[i + 3]) { p[i + 3] = 0; continue; }
      const v = 1 + (0.35 + g[i] / 255 * 1.1 - 1) * s, age = Math.max(0, 0.92 - v) * 0.35;
      p[i] = p[i] * v * (1 - age) + 52 * age; p[i + 1] = p[i + 1] * v * (1 - age) + 36 * age; p[i + 2] = p[i + 2] * v * (1 - age) + 20 * age;
      p[i + 3] = p[i + 3] * a / 255;
    }
    x.putImageData(d, 0, 0); return c;
  }
  // The window: drag to move, sliders for the rest. Resolves to the settings, 'other' (choose another picture) or null.
  async function edit(src, start, backdrop) {
    const w = 836, hh = Math.round(w * H / W), g = await load(w), o = Object.assign({}, DEFAULTS, start || {}); o.crop = Object.assign({}, DEFAULTS.crop, o.crop);
    const cv = h('canvas', { width: w, height: hh, class: 'wornstage', tabindex: 0, 'aria-label': 'Your picture. Drag to move it, or use the arrow keys.' }), x = cv.getContext('2d');
    let bg = null; if (backdrop) { bg = new Image(); bg.onload = () => draw(); bg.src = backdrop; }
    let queued = false, dragging = false;
    const draw = () => { if (queued) return; queued = true; requestAnimationFrame(() => { queued = false;
      x.globalAlpha = 1; x.fillStyle = '#30363c'; x.fillRect(0, 0, w, hh);
      if (bg && bg.naturalWidth) { const s = Math.max(w / bg.naturalWidth, hh / bg.naturalHeight), bw = bg.naturalWidth * s, bh = bg.naturalHeight * s; x.globalAlpha = 0.45; x.drawImage(bg, (w - bw) / 2, (hh - bh) / 2, bw, bh); }
      if (dragging) { x.globalAlpha = 0.3; place(x, w, src, o, false); }   // show what the torn edge cuts off
      x.globalAlpha = 1; x.drawImage(render(src, o, w, g), 0, 0); }); };
    const syncs = [], sync = () => { syncs.forEach(f => f()); draw(); };
    const slide = (label, get, set, min, max, step, unit) => {
      const s = h('input', { type: 'range', min, max, step, 'aria-label': label }), pct = h('span', { class: 'pct' });
      const show = () => { s.value = get(); pct.textContent = Math.round(get()) + unit; }; syncs.push(show); show();
      s.addEventListener('input', () => { set(parseFloat(s.value)); show(); draw(); }); return h('label', { class: 'wornrow' }, h('span', {}, label), h('div', { class: 'withpct' }, s, pct));
    };
    const zoom = (f) => { o.size = Math.max(20, Math.min(400, o.size * f)); sync(); };
    let last = null;
    cv.addEventListener('pointerdown', (e) => { last = [e.clientX, e.clientY]; dragging = true; cv.setPointerCapture(e.pointerId); draw(); });
    cv.addEventListener('pointermove', (e) => { if (!last) return; const k = W / cv.getBoundingClientRect().width; o.x += (e.clientX - last[0]) * k; o.y += (e.clientY - last[1]) * k; last = [e.clientX, e.clientY]; draw(); });
    const drop = () => { last = null; dragging = false; draw(); };
    cv.addEventListener('pointerup', drop); cv.addEventListener('pointercancel', drop);
    cv.addEventListener('wheel', (e) => { e.preventDefault(); zoom(e.deltaY < 0 ? 1.05 : 1 / 1.05); }, { passive: false });
    cv.addEventListener('keydown', (e) => { const m = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]; if (!m) return; e.preventDefault(); const s = e.shiftKey ? 40 : 8; o.x += m[0] * s; o.y += m[1] * s; draw(); });
    const col = h('input', { type: 'color', value: o.color, 'aria-label': 'Fill colour' }); col.addEventListener('input', () => { o.color = col.value; draw(); });
    const fill = h('select', { 'aria-label': 'Fill the gaps' }, [['edges', 'Carry on the picture\'s edges'], ['color', 'One colour'], ['none', 'Leave see-through']].map(([v, l]) => h('option', { value: v }, l)));
    const showFill = () => { fill.value = o.fill; col.hidden = o.fill !== 'color'; }; syncs.push(showFill); showFill();
    fill.addEventListener('change', () => { o.fill = fill.value; showFill(); draw(); });
    const side = (k, label) => slide(label, () => o.crop[k] * 100, (v) => { o.crop[k] = v / 100; }, 0, 45, 1, '%');
    let other = null;
    const body = h('div', { class: 'worn' }, cv,
      h('div', { class: 'hint' }, 'Drag the picture into place. Scroll over it to resize. The torn edge crops the right side.'),
      h('div', { class: 'worngrid' },
        slide('Rotate', () => o.rot, (v) => { o.rot = v; }, -180, 180, 1, '°'), slide('Size', () => o.size, (v) => { o.size = v; }, 20, 400, 1, '%'),
        slide('Wear', () => o.wear, (v) => { o.wear = v; }, 0, 100, 5, '%'), h('div', { class: 'wornrow' }, h('span', {}, 'Fill gaps'), h('div', { class: 'withpct' }, fill, col))),
      h('details', { class: 'ovgroup' }, h('summary', {}, 'Crop the sides'), h('div', { class: 'worngrid' }, side('l', 'Left'), side('r', 'Right'), side('t', 'Top'), side('b', 'Bottom'))),
      h('div', { class: 'wornbtns' }, h('button', { class: 'small', onclick: () => { o.rot = 0; sync(); } }, 'Straighten'), h('button', { class: 'small', onclick: () => { o.rot = DEFAULTS.rot; sync(); } }, 'Tilt like the flags'),
        h('button', { class: 'small', onclick: () => { Object.assign(o, DEFAULTS, { crop: Object.assign({}, DEFAULTS.crop) }); col.value = o.color; sync(); } }, 'Start over'),
        h('button', { class: 'small', onclick: () => other() }, 'Choose another picture…')));
    const box = document.querySelector('#modal .box'); box.classList.add('wide');
    try {
      const picked = new Promise(res => { other = () => { document.querySelector('#modal').hidden = true; res('other'); }; });
      const ans = modal('Worn picture', body, [['Cancel', 0], ['Use this picture', 1, 'primary']]); draw();
      const a = await Promise.race([ans, picked]); return a === 'other' ? 'other' : a ? o : null;
    } finally { box.classList.remove('wide'); }
  }
  return { W, H, TRIM, DEFAULTS, load, render, edit };
})();
