// JANFU Menu Editor - renderer: state, live preview, panels, build.
'use strict';
const $ = (s, r = document) => r.querySelector(s);
function h(tag, attrs, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') e.className = v;
    else if (k === 'style' && typeof v === 'object') Object.assign(e.style, v);
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k === 'html') e.innerHTML = v;
    else e.setAttribute(k, v === true ? '' : v);
  }
  for (const k of kids.flat()) if (k != null && k !== false) e.append(k.nodeType ? k : document.createTextNode(k));
  return e;
}
const clone = (o) => JSON.parse(JSON.stringify(o));
const sleep = (ms) => new Promise(r => setTimeout(r, ms));

// ---------------------------------------------------------------- state
let P = null, DIR = null;
let tab = 'main';
const menuTab = () => tab === 'heading' ? 'pause' : tab;   // the Game Paused tab shows the pause menu preview
const sel = { main: null, pause: null };
let bgSel = 0;
let hist = [], hIdx = -1, commitTimer = null, saveTimer = null;
const ver = Date.now();                 // cache-buster for project images that get replaced
let assetVer = {};

const purl = (rel) => api.url(rel);   // blob: URL for files this project changed, defaults/… for the rest
function toast(msg, ms) { const t = $('#toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(t._t); t._t = setTimeout(() => t.classList.remove('on'), ms || 2600); }
function modal(title, body, buttons) {
  return new Promise(res => {
    $('#mTitle').textContent = title; const b = $('#mBody'); b.innerHTML = ''; b.append(body.nodeType ? body : h('div', { html: body }));
    const bb = $('#mBtns'); bb.innerHTML = '';
    for (const [label, val, cls] of buttons) bb.append(h('button', { class: cls || '', onclick: () => { $('#modal').hidden = true; res(val); } }, label));
    $('#modal').hidden = false;
  });
}
async function guard(fn) { try { return await fn(); } catch (e) { console.error(e); modal('Something went wrong', h('div', {}, String(e && e.message || e)), [['OK', 0, 'primary']]); } }

// ---------------------------------------------------------------- project load / save / undo
function migrate(p) {
  const d = Gen.defaultProject();
  const fill = (a, b) => { for (const k in b) { if (a[k] === undefined) a[k] = clone(b[k]); else if (b[k] && typeof b[k] === 'object' && !Array.isArray(b[k]) && typeof a[k] === 'object') fill(a[k], b[k]); } };
  fill(p, d); migrateOverlay(p.overlay); p.pause.heading = Gen.headingData(p); return p;
}
function loadProject(r) {
  if (!r) return;
  DIR = r.dir; P = migrate(r.project); hist = [JSON.stringify(P)]; hIdx = 0; assetVer = {};
  sel.main = sel.pause = null; bgSel = 0; texCache.key = '';
  $('#projname').textContent = DIR; $('#projname').title = DIR; $('#saved').textContent = '';
  render();
}
function changed(opts) {
  // called after every edit. Stage refreshes now; history and save are debounced.
  refreshStage();
  clearTimeout(commitTimer); commitTimer = setTimeout(commit, opts && opts.now ? 0 : 450);
}
function commit() {
  const s = JSON.stringify(P);
  if (s === hist[hIdx]) return;
  hist = hist.slice(0, hIdx + 1); hist.push(s); if (hist.length > 200) hist.shift(); hIdx = hist.length - 1;
  scheduleSave();
}
function scheduleSave() {
  $('#saved').textContent = 'Saving…';
  clearTimeout(saveTimer); saveTimer = setTimeout(async () => { await api.saveProject(DIR, JSON.stringify(P, null, 2)); $('#saved').textContent = '✓ Saved'; }, 600);
}
function undo() { commit(); if (hIdx > 0) { hIdx--; P = JSON.parse(hist[hIdx]); scheduleSave(); render(); toast('Undone'); } }
function redo() { if (hIdx < hist.length - 1) { hIdx++; P = JSON.parse(hist[hIdx]); scheduleSave(); render(); toast('Redone'); } }

// ---------------------------------------------------------------- button textures (cached)
const texCache = { key: '', deploy: null, deployHot: null, links: {} };
let texBusy = null;
async function ensureTextures() {
  const D = P.main.deploy, LS = P.linkStyle;
  const key = JSON.stringify([D.label, D.color, D.style, LS.accent, LS.style, P.links.map(l => l.label)]);
  if (key === texCache.key) return;
  if (texBusy) { await texBusy; return ensureTextures(); }
  texBusy = (async () => {
    await Buttons.ready(); themeFontsReady = true;
    texCache.deploy =Buttons.deploy(D.label, D.color, false, D.style);
    texCache.deployHot = Buttons.deploy(D.label, D.color, true, D.style);
    texCache.deploy.url = texCache.deploy.canvas.toDataURL(); texCache.deployHot.url = texCache.deployHot.canvas.toDataURL();
    texCache.links = {};
    P.links.forEach((l, i) => {
      const a = Buttons.link(l.label, false, LS.accent, LS.style), b = Buttons.link(l.label, true, LS.accent, LS.style);
      texCache.links[i] = { n: a, h: b, url: a.canvas.toDataURL(), hot: b.canvas.toDataURL(), fr: a.fraction };
    });
    texCache.key = key;
  })();
  await texBusy; texBusy = null;
}
const linkFr = () => P.links.map((l, i) => texCache.links[i] ? texCache.links[i].fr : 0.6);

// ---------------------------------------------------------------- tabs
function render() {
  document.querySelectorAll('#tabs button').forEach(b => b.classList.toggle('on', b.dataset.tab === tab));
  const v = $('#view'); v.innerHTML = '';
  ({ main: viewMenu, pause: viewMenu, heading: viewMenu, bg: viewBackgrounds, menus: viewMenus, sound: viewSound, build: viewBuild })[tab](v);
}

// ================================================================ MENU (main + pause) VIEW
let stageEl = null, stageScale = 1, stageResize = null;
function viewMenu(v) {
  const which = menuTab();
  const wrap = h('div', { class: 'stagewrap' });
  const bgs = P.backgrounds;
  const bar = h('div', { class: 'stagebar' },
    h('span', {}, which === 'main' ? 'Click an element to edit it. Drag to move, drag the corner square to resize. ' : 'Your additions to the in-game Escape menu. On the left is a mock of Arma\'s own buttons (the first one shows the hover colour). '),
    h('span', { class: 'grow' }),
    bgs.length ? h('span', {}, 'Preview background ') : null,
    bgs.length ? h('button', { class: 'small', onclick: () => { P.preview.bg = (P.preview.bg - 1 + bgs.length) % bgs.length; refreshStage(); } }, '◀') : null,
    bgs.length ? h('button', { class: 'small', onclick: () => { P.preview.bg = (P.preview.bg + 1) % bgs.length; refreshStage(); } }, '▶') : null
  );
  const box = h('div', { class: 'stagebox' });
  const scale = h('div', { class: 'stagescale' });
  stageEl = h('div', { class: 'stage' });
  scale.append(stageEl); box.append(scale); wrap.append(bar, box);
  const insp = h('div', { class: 'inspector', id: 'insp' });
  v.append(h('div', { class: 'split' }, wrap, insp));
  if (stageResize) stageResize.disconnect();
  stageResize = new ResizeObserver(() => {
    const s = Math.min(box.clientWidth / 1600, box.clientHeight / 900);
    stageScale = s; scale.style.width = 1600 * s + 'px'; scale.style.height = 900 * s + 'px'; stageEl.style.transform = `scale(${s})`;
  });
  stageResize.observe(box);
  stageEl.addEventListener('pointerdown', (e) => { if (e.target === stageEl || e.target.classList.contains('bgimg') || e.target.classList.contains('fixed')) { sel[which] = null; refreshStage(); buildInspector(); } });
  refreshStage(); buildInspector();
  ensureTextures().then(refreshStage);
}

function M() { return menuTab() === 'pause' ? P.pause : P.main; }
const FONT_WEIGHT = { PuristaBold: 700, PuristaSemibold: 600, PuristaMedium: 500, PuristaLight: 400, RobotoCondensed: 400, RobotoCondensedBold: 700, RobotoCondensedLight: 400 };

function refreshStage() {
  if (!stageEl || !(menuTab() === 'main' || menuTab() === 'pause')) return;
  const which = menuTab(), m = M(), S = stageEl;
  S.innerHTML = '';
  const bg = P.backgrounds[P.preview.bg] || P.backgrounds[0];
  if (bg) S.append(h('img', { class: 'bgimg', src: bgThumbUrl(bg, true) }));
  else S.append(h('div', { class: 'bgimg', style: { background: 'linear-gradient(#5d7a99,#24303d)' } }));
  drawOverlay(S, which);   // under the pause menu's dim layer, same order as in Arma
  if (which === 'pause' && P.pause.enabled && P.pause.dim > 0) S.append(h('div', { class: 'fixed', style: { inset: '0', background: `rgba(0,0,0,${P.pause.dim})` } }));
  drawScanlines(S, which);
  if (which === 'main') drawMainChrome(S); else drawPauseChrome(S);
  if (which === 'pause' && !P.pause.enabled) { S.append(h('div', { class: 'fixed', style: { inset: '0', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '30px', color: '#fff', background: 'rgba(0,0,0,.35)' } }, 'Pause menu additions are switched off')); return; }
  const lay = Gen.layout(P, which, linkFr());
  const guide = h('div', { class: 'guide' }); S.append(guide);
  const mk = (key, r, inner, label) => {
    const el = h('div', { class: 'el' + (sel[which] === key ? ' sel' : ''), style: { left: r.x + 'px', top: r.y + 'px', width: r.w + 'px', height: r.h + 'px' } },
      inner, h('div', { class: 'label' }, label), h('div', { class: 'handle' }));
    el.addEventListener('pointerdown', (e) => startDrag(e, key, el, guide));
    S.append(el); return el;
  };
  if (lay.crest) mk('crest', lay.crest, h('img', { src: purl(m.crest.image || P.main.crest.image) }), 'Crest');
  for (const k of ['title', 'tagline']) if (lay[k]) {
    const t = m[k], o = t.outline | 0, sh = [];
    for (const [dx, dy] of [[-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1]]) sh.push(`${dx * o * 0.8}px ${dy * o * 0.8}px 0 #000`);
    mk(k, lay[k], h('div', { class: 'txt', style: { width: '100%', height: '100%', fontSize: t.size + 'px', fontWeight: FONT_WEIGHT[t.font] || 600, color: t.color, textShadow: o ? sh.join(',') : 'none' } }, t.text), k === 'title' ? 'Title' : 'Tagline');
  }
  if (lay.deploy && texCache.deploy) {
    const el = mk('deploy', lay.deploy, h('img', { src: texCache.deploy.url }), 'DEPLOY button');
    el.addEventListener('mouseenter', () => { el.firstChild.src = texCache.deployHot.url; });
    el.addEventListener('mouseleave', () => { el.firstChild.src = texCache.deploy.url; });
  }
  if (lay.links && lay.linksBox) {
    const box = lay.linksBox, el = mk('links', { x: box.x, y: box.y, w: box.w, h: box.h }, null, 'Link buttons');
    const imgs = [];
    for (const r of lay.links) {
      const t = texCache.links[r.idx]; if (!t) continue;
      const im = h('img', { src: t.url, style: { position: 'absolute', left: (r.x - box.x) + 'px', top: '0', width: r.w + 'px', height: r.h + 'px', maxWidth: 'none' } });
      im.dataset.n = t.url; im.dataset.h = t.hot; imgs.push([im, r]);
      el.insertBefore(im, el.firstChild);
    }
    el.style.overflow = 'visible';
    el.addEventListener('mousemove', (e) => {
      const x = (e.clientX - S.getBoundingClientRect().left) / stageScale;
      for (const [im, r] of imgs) { const vx = r.x + r.vis[0] * r.w; im.src = (x >= vx && x <= vx + r.vis[2] * r.w) ? im.dataset.h : im.dataset.n; }
    });
    el.addEventListener('mouseleave', () => el.querySelectorAll('img').forEach(im => im.src = im.dataset.n));
  }
}

function svgPerson(c) { return h('div', { html: `<svg width="22" height="22" viewBox="0 0 24 24"><circle cx="12" cy="8" r="4.2" fill="${c}"/><path d="M3.5 21c.8-4.6 4.4-7 8.5-7s7.7 2.4 8.5 7z" fill="${c}"/></svg>` }); }
function svgExit(c) { return h('div', { html: `<svg width="22" height="22" viewBox="0 0 24 24"><path d="M10 4H4v16h6" stroke="${c}" stroke-width="2.4" fill="none"/><path d="M14 7l5 5-5 5M19 12H9" stroke="${c}" stroke-width="2.4" fill="none"/></svg>` }); }
function drawMainChrome(S) {
  const m = P.main, tb = m.topBar;
  const bar = h('div', { class: 'bar fixed', style: { top: '0', height: '61px' } });
  if (tb.solid) { bar.append(h('div', { class: 'fixed', style: { left: 0, right: 0, top: 0, height: '61px', background: tb.color } })); }
  else bar.append(h('div', { class: 'fixed', style: { left: 0, right: 0, top: '30px', height: '31px', background: 'rgba(15,17,22,.82)' } }));
  const items = ['SINGLEPLAYER', 'MULTIPLAYER', tb.editor.show ? tb.editor.label.toUpperCase() : (m.hide.topLogo ? '' : '▣ LOGO'), 'TUTORIALS', 'OPTIONS'];
  bar.append(h('div', { class: 'items' }, items.map(t => h('span', {}, t))));
  const ic = m.icons.recolor ? m.icons : { session: '#cfd3da', exit: '#cfd3da' };
  bar.append(h('div', { class: 'icons' }, svgPerson(ic.session), svgExit(ic.exit)));
  S.append(bar);
  if (m.memorial.include) S.append(h('div', { class: 'fixed', style: { left: '22px', top: '830px', display: 'flex', alignItems: 'center', gap: '6px' } },
    h('img', { src: purl('assets/memorial/crest_small.png'), style: { width: '48px', height: '48px' } }), h('span', { style: { font: '600 14px Barlow', letterSpacing: '.04em', color: 'rgba(255,255,255,.85)' } }, 'IN MEMORIAM')));
  S.append(h('div', { class: 'fixed', style: { right: '14px', bottom: '8px', fontSize: '12px', color: 'rgba(255,255,255,.55)' } }, 'Preview • fonts approximate Arma\'s Purista'));
}
const RS_DEF = { on: true, style: 'flat', heading: 'text', headTop: 'Game', headBottom: 'PAUSED', color: '#2f56d8', opacity: 0.6, x: 110, y: 250, w: 360, h: 42, gap: 6, font: 19, subH: 34, subFont: 17, indent: 24 };
function rsGet() { P.pause.restyle = Object.assign({}, RS_DEF, P.pause.restyle || {}); return P.pause.restyle; }
let pauseOptsOpen = false;   // preview only: show the Options list open

// optional overlay picture (left edge, full height) and scanlines, under the menu's own controls
function drawOverlay(S, which) {
  const o = P.overlay || {};
  if (o.image && o[which]) {
    const b = Gen.overlayBox(o), f = Math.max(0, Math.min(1, o.fade || 0));
    const mask = f > 0 ? `linear-gradient(90deg, #000 ${Math.round((1 - f) * 100)}%, transparent 100%)` : 'none';
    S.append(h('div', { class: 'fixed', style: { left: 0, top: 0, width: b.w + 'px', height: '900px', overflow: 'hidden', opacity: o.opacity ?? 0.5, webkitMaskImage: mask, maskImage: mask, pointerEvents: 'none' } },
      h('img', { src: purl(o.image), alt: '', style: { position: 'absolute', left: -b.from * b.full + 'px', top: 0, width: b.full + 'px', height: '900px', maxWidth: 'none' } })));
  }
}
function drawScanlines(S, which) {
  const o = P.overlay || {};
  if (o.scan && o[which === 'main' ? 'scanMain' : 'scanPause']) S.append(h('div', { class: 'fixed', style: { inset: 0, background: 'repeating-linear-gradient(0deg, #000 0 2px, transparent 2px 4px)', opacity: o.scanOpacity ?? 0.3, pointerEvents: 'none' } }));
}

// textured pause buttons: one texture per button and state, cached until the layout or style changes
const pauseTex = { key: '', set: null }, headTex = { key: '', url: '', canvas: null };
let themeFontsReady = false;
function ensurePauseTex() {
  const r = rsGet(); if (!Gen.textured(r) || !themeFontsReady) return null;
  const key = JSON.stringify([r.style, r.w, r.h, r.subH, r.indent, r.font, r.subFont]);
  if (pauseTex.key === key) return pauseTex.set;
  const set = {};
  for (const k of Gen.PAUSE_KEYS) {
    const sub = k === 'sub', o = { w: sub ? r.w - r.indent : r.w, h: sub ? r.subH : r.h, label: Gen.PAUSE_LABELS[k], font: sub ? r.subFont : r.font };
    set[k] = {};
    for (const st of ['normal', 'hot', 'off']) { const c = Buttons.pauseTexture(r.style, k, st, o); set[k][st] = { canvas: c, url: c.toDataURL() }; }
  }
  pauseTex.key = key; pauseTex.set = set; return set;
}
function ensureHeadTex() {
  const d = Gen.headingOf(P); if (!d.pic) return null;
  if (d.image) return { url: purl(d.image) };
  if (!themeFontsReady) return null;
  const key = JSON.stringify([d.style, d.top, d.bottom, d.fill, d.edge, d.accent]);
  if (headTex.key !== key) { headTex.canvas = Buttons.heading(d.style, d); headTex.url = headTex.canvas.toDataURL(); headTex.key = key; }
  return headTex;
}
function headGet() { const d = Gen.headingData(P); return P.pause.heading = Object.assign(P.pause.heading || {}, d); }
// the heading picture on the stage; on the Game Paused tab it can be dragged
function drawHeadPic(S, rs, y) {
  const d = Gen.headingOf(P), head = ensureHeadTex(); if (!head) return;
  const el = h('img', { class: 'fixed', src: head.url, alt: 'Game Paused heading', draggable: 'false', style: { left: (rs.x - 8 + d.dx) + 'px', top: (y - d.h + 6 + d.dy) + 'px', width: d.h * d.aspect + 'px', height: d.h + 'px', maxWidth: 'none', zIndex: 1 } });
  if (tab === 'heading') {
    Object.assign(el.style, { pointerEvents: 'auto', cursor: 'move', outline: '1px dashed rgba(125,155,255,.8)' });
    el.addEventListener('pointerdown', (e) => {
      e.preventDefault(); e.stopPropagation(); const o = headGet(), sx = e.clientX, sy = e.clientY, dx = o.dx, dy = o.dy, l = parseFloat(el.style.left), t = parseFloat(el.style.top);
      const mv = (ev) => { const mx = Math.round((ev.clientX - sx) / stageScale), my = Math.round((ev.clientY - sy) / stageScale); o.dx = Math.max(-100, Math.min(700, dx + mx)); o.dy = Math.max(-250, Math.min(150, dy + my)); el.style.left = l + o.dx - dx + 'px'; el.style.top = t + o.dy - dy + 'px'; };
      const up = () => { window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); changed({ now: true }); buildInspector(); };
      window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up);
    });
  }
  S.append(el);
}
const PAUSE_ROW_KEY = { CONTINUE: 'continue', SAVE: 'save', RESTART: 'restart', OPTIONS: 'options', 'FIELD MANUAL': 'manual', ABORT: 'abort' };
function drawPauseChrome(S) {
  const rs = rsGet(), on = rs.on;
  if (on && Gen.textured(rs)) return drawPauseThemed(S, rs);
  if (!on) {   // vanilla look, bottom-left
    const col = h('div', { class: 'fixed', style: { left: '20px', top: '530px', width: '300px' } });
    col.append(h('div', { style: { height: '30px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0 8px', font: '500 19px Barlow', color: '#fff', background: '#c8922b' } }, h('span', {}, 'PAUSED'), h('span', {}, 'Player Name')));
    ['CONTINUE', 'SAVE', 'RESTART', 'OPTIONS', 'FIELD MANUAL', 'ABORT'].forEach(t => col.append(h('div', { style: { height: '26px', marginTop: '2px', background: 'rgba(0,0,0,.75)', display: 'flex', alignItems: 'center', padding: '0 8px', font: '500 17px Barlow', color: '#eee' } }, t)));
    S.append(col);
  } else {
    const rows = [];
    ['CONTINUE', 'SAVE', 'RESTART', 'OPTIONS'].forEach(t => rows.push([t, false]));
    if (pauseOptsOpen) ['VIDEO', 'AUDIO', 'CONTROLS', 'GAME', 'ADDON OPTIONS', 'ACE DEBUG TO CLIPBOARD', 'ACE HEADBUG FIX'].forEach(t => rows.push([t, true]));
    ['FIELD MANUAL', 'ABORT'].forEach(t => rows.push([t, false]));
    let total = 38; rows.forEach(([, sub]) => total += (sub ? rs.subH : rs.h) + rs.gap);
    const hd = Gen.headingOf(P), y = Math.min(rs.y, Math.max(40 + hd.h, 860 - total));
    const col = h('div', { class: 'fixed', style: { left: rs.x + 'px', top: y + 'px', width: rs.w + 'px' } });
    col.append(h('div', { style: { height: '30px', marginBottom: '8px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', color: '#fff' } },
      h('span', { style: { font: '700 24px Barlow', letterSpacing: '.03em', color: hd.textColor || '#fff', visibility: hd.pic ? 'hidden' : 'visible', whiteSpace: 'nowrap' } }, (hd.words || '').trim() || 'GAME PAUSED'), h('span', { style: { font: '500 18px Barlow', opacity: .6 } }, 'Player Name')));
    rows.forEach(([t, sub], i) => col.append(h('div', { style: { height: (sub ? rs.subH : rs.h) + 'px', marginBottom: rs.gap + 'px', marginLeft: sub ? rs.indent + 'px' : 0, background: i === 0 ? rs.color : `rgba(0,0,0,${rs.opacity})`, display: 'flex', alignItems: 'center', padding: '0 14px', font: `600 ${sub ? rs.subFont : rs.font}px Barlow`, letterSpacing: '.03em', color: t === 'SAVE' ? 'rgba(255,255,255,.35)' : '#eee' } }, t)));
    S.append(col); drawHeadPic(S, rs, y);
    // where Arma's debug console sits when it is shown (editor preview / debug-enabled missions)
    S.append(h('div', { class: 'fixed', style: { left: (rs.x + rs.w + 20) + 'px', top: '18px', width: '792px', height: '774px', border: '1px dashed rgba(255,255,255,.35)', color: 'rgba(255,255,255,.5)', font: '500 13px Barlow', padding: '6px 8px', boxSizing: 'border-box', pointerEvents: 'none' } }, 'Debug console (when shown)'));
  }
  S.append(h('div', { class: 'fixed', style: { right: '14px', bottom: '8px', fontSize: '12px', color: 'rgba(255,255,255,.55)' } }, 'Approximate mock of Arma\'s pause menu'));
}
// pause preview for a themed button style: the real textures, with the label drawn the way Arma will
function drawPauseThemed(S, rs) {
  const th = Gen.PAUSE_TEXT[rs.style], set = ensurePauseTex(), hd = Gen.headingOf(P), hh = hd.h;
  if (!set) { Buttons.ready().then(() => { themeFontsReady = true; refreshStage(); }); return; }
  const rows = [];
  ['CONTINUE', 'SAVE', 'RESTART', 'OPTIONS'].forEach(t => rows.push([t, false]));
  if (pauseOptsOpen) ['VIDEO', 'AUDIO', 'CONTROLS', 'GAME'].forEach(t => rows.push([t, true]));
  ['FIELD MANUAL', 'ABORT'].forEach(t => rows.push([t, false]));
  let total = 38; rows.forEach(([, sub]) => total += (sub ? rs.subH : rs.h) + rs.gap);
  const y = Math.min(rs.y, Math.max(40 + hh, 860 - total));
  const col = h('div', { class: 'fixed', style: { left: rs.x + 'px', top: y + 'px', width: rs.w + 'px' } });
  col.append(h('div', { style: { height: '30px', marginBottom: '8px', display: 'flex', alignItems: 'center', justifyContent: 'space-between' } },
    h('span', { style: { font: '700 24px Barlow', letterSpacing: '.03em', color: hd.textColor || '#fff', visibility: hh ? 'hidden' : 'visible', whiteSpace: 'nowrap' } }, (hd.words || '').trim() || 'GAME PAUSED'),
    h('span', { style: { font: '500 18px Barlow', color: th.name, opacity: 0.85 } }, 'Player Name')));
  rows.forEach(([t, sub], i) => {
    const k = sub ? 'sub' : PAUSE_ROW_KEY[t], st = i === 0 ? 'hot' : t === 'SAVE' ? 'off' : 'normal', ink = th[k] || th.def;
    const hh2 = sub ? rs.subH : rs.h, centre = th.align === 'center';
    col.append(h('div', { style: { position: 'relative', height: hh2 + 'px', marginBottom: rs.gap + 'px', marginLeft: sub ? rs.indent + 'px' : 0, backgroundImage: `url(${set[k][st].url})`, backgroundSize: '100% 100%',
      display: 'flex', alignItems: 'center', justifyContent: centre ? 'center' : 'flex-start', paddingLeft: centre ? 0 : th.left + 'px', boxSizing: 'border-box',
      font: `${th.font === 'PuristaBold' ? 700 : 600} ${sub ? rs.subFont : rs.font}px Barlow`, letterSpacing: '.03em', color: ink } }, h('span', { style: { opacity: st === 'off' ? 0.45 : 1 } }, t)));   // the off texture is already faded
  });
  S.append(col); drawHeadPic(S, rs, y);
  S.append(h('div', { class: 'fixed', style: { left: (rs.x + rs.w + 20) + 'px', top: '18px', width: '792px', height: '774px', border: '1px dashed rgba(255,255,255,.35)', color: 'rgba(255,255,255,.5)', font: '500 13px Barlow', padding: '6px 8px', boxSizing: 'border-box', pointerEvents: 'none' } }, 'Debug console (when shown)'));
  S.append(h('div', { class: 'fixed', style: { right: '14px', bottom: '8px', fontSize: '12px', color: 'rgba(255,255,255,.55)' } }, 'Approximate mock of Arma\'s pause menu. Mod-added Options buttons (CBA) keep their own look.'));
}

// drag / resize on the stage
function startDrag(e, key, el, guide) {
  e.preventDefault(); e.stopPropagation();
  const which = menuTab(), m = M();
  if (sel[which] !== key) { sel[which] = key; buildInspector(); }
  document.querySelectorAll('.stage .el').forEach(x => x.classList.remove('sel')); el.classList.add('sel');
  const resize = e.target.classList.contains('handle');
  const sx = e.clientX, sy = e.clientY;
  const obj = key === 'links' ? m.links : key === 'deploy' ? m.deploy : m[key];
  const st = clone(obj);
  const move = (ev) => {
    const dx = (ev.clientX - sx) / stageScale, dy = (ev.clientY - sy) / stageScale;
    if (resize) {
      if (key === 'crest') obj.size = Math.max(16, Math.round(st.size + Math.max(dx, dy) * 2));
      else if (key === 'title' || key === 'tagline') obj.size = Math.max(6, Math.round(st.size + dy / 1.35));
      else if (key === 'deploy') obj.w = Math.max(120, Math.round(st.w + dx * 2));
      else if (key === 'links') obj.h = Math.max(14, Math.round(st.h + dy));
    } else {
      let cx = Math.round(st.cx + dx); const snap = Math.abs(cx - 800) < 10 && !ev.altKey; if (snap) cx = 800;
      obj.cx = cx;
      if ('cy' in obj) obj.cy = Math.round(st.cy + dy); else obj.y = Math.round(st.y + dy);
      guide.classList.toggle('on', snap);
    }
    refreshStage(); syncInspector();
  };
  const up = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); changed({ now: true }); };
  window.addEventListener('pointermove', move); window.addEventListener('pointerup', up);
}

// ---------------------------------------------------------------- inspector widgets
const bindings = [];                         // [input, getter] to refresh numbers after drags
function syncInspector() { for (const [inp, get] of bindings) if (document.activeElement !== inp) inp.value = get(); }
function row(label, input, hint) { return h('div', { class: 'row' }, h('label', {}, label), h('div', {}, input, hint ? h('div', { class: 'hint' }, hint) : null)); }
function text(obj, key, opts = {}) {
  const i = h('input', { type: 'text', value: obj[key] ?? '', placeholder: opts.ph || '' });
  i.addEventListener('input', () => { obj[key] = opts.upper ? i.value.toUpperCase() : i.value; if (opts.upper && i.value !== obj[key]) { const p = i.selectionStart; i.value = obj[key]; i.setSelectionRange(p, p); } (opts.on || changed)(); });
  return i;
}
function num(obj, key, min, max, step) {
  const i = h('input', { type: 'number', value: obj[key], min, max, step: step || 1 });
  i.addEventListener('input', () => { const v = parseFloat(i.value); if (!isNaN(v)) { obj[key] = v; changed(); } });
  bindings.push([i, () => obj[key]]); return i;
}
function color(obj, key, on) { const i = h('input', { type: 'color', value: obj[key] }); i.addEventListener('input', () => { obj[key] = i.value; (on || changed)(); }); return i; }
function check(obj, key, label, on) {
  const i = h('input', { type: 'checkbox' }); i.checked = !!obj[key];
  i.addEventListener('change', () => { obj[key] = i.checked; (on || changed)(); });
  return h('label', { class: 'chk' }, i, label);
}
function select(obj, key, options, on) {
  const s = h('select', {}, options.map(([v, l]) => h('option', { value: v }, l))); s.value = obj[key];
  s.addEventListener('change', () => { obj[key] = s.value; (on || changed)(); }); return s;
}
const FONTS = [['PuristaBold', 'Purista Bold'], ['PuristaSemibold', 'Purista Semibold'], ['PuristaMedium', 'Purista Medium'], ['PuristaLight', 'Purista Light'], ['RobotoCondensedBold', 'Roboto Condensed Bold'], ['RobotoCondensed', 'Roboto Condensed']];
const texChanged = () => { texCache.key = ''; ensureTextures().then(() => { refreshStage(); }); changed(); };

// style pickers: a tile per style showing the real texture; hovering a tile shows its hover state
const thumbCache = new Map();
let thumbWait = null;
function thumb(key, make) {
  // until the button fonts load, draw without caching and redraw the panel once they are in
  if (!(document.fonts.check(`700 40px InterTex`) && document.fonts.check(`600 40px InterTex`))) {
    if (!thumbWait) thumbWait = Buttons.ready().then(() => { thumbWait = null; buildInspector(); });
    return make();
  }
  if (!thumbCache.has(key)) { if (thumbCache.size > 120) thumbCache.clear(); thumbCache.set(key, make()); } return thumbCache.get(key); }
function styleTiles(styles, current, pair, onPick) {
  const grid = h('div', { class: 'styletiles' });
  for (const [id, name, desc] of styles) {
    const t = pair(id), img = h('img', { src: t.n, alt: '' });
    grid.append(h('button', {
      class: 'styletile' + (id === current ? ' on' : ''), title: desc, 'aria-pressed': id === current ? 'true' : 'false',
      onmouseenter: () => { img.src = t.h; }, onmouseleave: () => { img.src = t.n; }, onfocus: () => { img.src = t.h; }, onblur: () => { img.src = t.n; },
      onclick: () => onPick(id)
    }, h('span', { class: 'swell' }, img), h('span', { class: 'nm' }, name)));
  }
  return grid;
}
function deployPair(id, label, color) {
  return thumb(['d', id, label, color].join('|'), () => ({ n: Buttons.deploy(label, color, false, id).canvas.toDataURL(), h: Buttons.deploy(label, color, true, id).canvas.toDataURL() }));
}
function linkPair(id, label, accent) {
  return thumb(['l', id, label, accent].join('|'), () => ({ n: Buttons.link(label, false, accent, id).canvas.toDataURL(), h: Buttons.link(label, true, accent, id).canvas.toDataURL() }));
}
function deployStylePicker(I) {
  const d = P.main.deploy;
  I.append(row('Style', styleTiles(Buttons.DEPLOY_STYLES, d.style || 'jantac', (id) => deployPair(id, d.label, d.color), (id) => { d.style = id; texChanged(); buildInspector(); }), 'Point at a style to see its hover state. The click area in Arma is the same for every style.'));
}
function linkStylePicker(I) {
  const s = P.linkStyle, label = (P.links[0] && P.links[0].label) || 'JANFU.WORK';
  I.append(row('Style', styleTiles(Buttons.LINK_STYLES, s.style || 'jantac', (id) => linkPair(id, label, s.accent), (id) => { s.style = id; texChanged(); buildInspector(); }), 'Used on the main menu and the pause menu.'));
}
function applyPreset(p) {
  headGet();   // the heading keeps its own settings
  Object.assign(P.main.deploy, { style: p.deploy, color: p.color });
  Object.assign(P.linkStyle, { style: p.link, accent: p.accent });
  P.main.topBar.color = p.bar;
  if (P.menus && (P.menus.look || 'match') === 'match') delete P.menus.color;   // the other menus follow the new preset
  for (const m of [P.main, P.pause]) { m.title.color = p.title; m.tagline.color = p.tag; }
  Object.assign(rsGet(), p.pause, { color: p.pauseColor });
  // presets bring their own overlay (or none), but never replace a picture the user imported
  P.overlay = Object.assign({}, Gen.defaultProject().overlay, P.overlay || {}, { scan: !!p.scan });
  if (!P.overlay.image || builtinOverlay(P.overlay)) setOverlay(p.overlay || '');
  texChanged(); buildInspector(); toast('Applied the ' + p.name + ' look. Undo puts it back.');
}
// small preview of a pause-button style: RESTART at rest and CONTINUE hovered, labelled the way Arma draws them
function pauseStyleThumb(id) {
  return thumb(['p', id].join('|'), () => {
    const W = 360, H = 104, c = document.createElement('canvas'); c.width = W * 2; c.height = H * 2;
    const x = c.getContext('2d'); x.scale(2, 2);
    const rows = [['CONTINUE', 'continue', 'hot', 8], ['RESTART', 'restart', 'normal', 56]];
    for (const [label, k, st, y] of rows) {
      if (id === 'flat') { x.fillStyle = st === 'hot' ? '#2f56d8' : 'rgba(0,0,0,.6)'; x.fillRect(0, y, W, 42); }
      else x.drawImage(Buttons.pauseTexture(id, k, st, { w: W, h: 42, label, font: 19 }), 0, y, W, 42);
      const th = Gen.PAUSE_TEXT[id] || { def: '#ededed', left: 14, align: 'left', font: 'PuristaSemibold' };
      x.font = `${th.font === 'PuristaBold' ? 700 : 600} 19px Barlow`; x.fillStyle = th[k] || th.def; x.textBaseline = 'middle';
      x.textAlign = th.align === 'center' ? 'center' : 'left'; x.fillText(label, th.align === 'center' ? W / 2 : th.left, y + 22);
    }
    const u = c.toDataURL(); return { n: u, h: u };
  });
}
function pauseStylePicker(I, rs) {
  I.append(row('Button look', styleTiles(Buttons.PAUSE_STYLES, rs.style || 'flat', pauseStyleThumb, (id) => { rs.style = id; changed({ now: true }); refreshStage(); buildInspector(); }),
    'Themed looks swap Arma\'s flat boxes for textures: one per button for normal, hover and greyed out. Arma still draws the labels in Purista. Options buttons that other mods add (CBA, ACE) keep their own look.'));
  I.append(row('Heading', h('button', { class: 'small', onclick: () => { commit(); tab = 'heading'; render(); } }, 'Customize Game Paused…'), 'The heading has its own tab. Button looks and presets leave your choices there alone.'));
}
// ---- Game Paused tab: the pause heading, independent of the button look and the presets
function headingThumb(id) {
  const pic = Gen.HEAD_PICS.find(p => p.id === id); if (pic) { const u = purl(pic.image); return { n: u, h: u }; }
  return thumb('hd|' + id, () => {
    let c;
    if (Buttons.HEAD_COLORS[id]) c = Buttons.heading(id, { top: 'Game', bottom: 'PAUSED' });
    else { c = h('canvas', { width: 600, height: 300 }); const x = c.getContext('2d'); x.font = '700 58px Barlow'; x.fillStyle = '#fff'; x.textAlign = 'center'; x.fillText('GAME PAUSED', 300, 170); }
    const u = c.toDataURL(); return { n: u, h: u };
  });
}
const headSize = (mode) => (Gen.HEAD_PICS.find(p => p.id === mode) || { size: 150 }).size;   // the size a style starts at
function headingSettings(I) {
  const o = headGet(), rs = rsGet(), d = Gen.headingOf(P), base = Buttons.HEAD_COLORS[d.style];
  const upd = () => { changed(); refreshStage(); }, again = () => { changed({ now: true }); refreshStage(); buildInspector(); };
  I.append(h('h2', {}, 'Game Paused heading'));
  if (!rs.on) { I.append(h('div', { class: 'hint' }, 'This needs the restyled pause buttons. They are switched off at the moment.'), h('button', { class: 'small', onclick: () => { rs.on = true; again(); } }, 'Turn on restyled buttons')); return; }
  const choose = (id) => { if (o.size === headSize(o.mode)) o.size = headSize(id); o.mode = id; o.fill = o.edge = o.accent = ''; again(); };
  const pics = styleTiles(Gen.HEAD_PICS.map(p => [p.id, p.name, p.name]), o.mode, headingThumb, choose); pics.classList.add('headpics');
  I.append(h('div', { class: 'hint' }, 'Pick any heading for any theme. Themes, presets and button looks never change it.'), pics,
    h('h2', {}, 'Your own words'), styleTiles(Buttons.HEADINGS, o.mode, headingThumb, choose));
  const pick = (key, def) => { const i = h('input', { type: 'color', value: o[key] || def }); i.addEventListener('input', () => { o[key] = i.value; upd(); }); return i; };
  const reset = (keys) => h('button', { class: 'small', onclick: () => { for (const k of keys) o[k] = ''; again(); } }, 'Reset colours');
  if (!d.pic) {
    I.append(h('h2', {}, 'Words'), row('Heading', text(o, 'words', { upper: true, ph: 'GAME PAUSED', on: upd }), 'Always capitals, on one line, next to the player\'s name, so keep it short. Leave it empty for the standard heading.'),
      h('h2', {}, 'Colour'), row('Letters', pick('textColor', '#ffffff')), reset(['textColor']));
    return;
  }
  const slide = (key, min, max, step) => { const s = h('input', { type: 'range', min, max, step, value: o[key] }); s.addEventListener('input', () => { o[key] = parseFloat(s.value); upd(); }); return s; };
  if (!d.image) I.append(h('h2', {}, 'Words'), row('Top line', text(o, 'top', { on: upd })), row('Bottom line', text(o, 'bottom', { upper: true, on: upd }), 'Leave a line empty to drop it. Pictures read the same in every game language.'),
    h('h2', {}, 'Colours'), row('Letters', pick('fill', base[0])), row('Outline', pick('edge', base[1])), row(({ retro: 'Sparkle', stencil: 'Stripe', terminal: 'Cursor', stamp: 'Frame' })[d.style], pick('accent', base[2])), reset(['fill', 'edge', 'accent']));
  I.append(h('h2', {}, 'Size and position'), row('Size', slide('size', 80, 320, 2)), row('Left / right', slide('dx', -100, 700, 2)), row('Up / down', slide('dy', -250, 150, 2), 'Or drag the heading in the preview.'),
    h('button', { class: 'small', onclick: () => { o.size = headSize(o.mode); o.dx = o.dy = 0; again(); } }, 'Reset size and position'));
}
// the optional overlay (built-in or the user's own picture) and the scanline layer
// overlays that were replaced or dropped, so projects that used one still open with a picture that exists
const OLD_OVERLAYS = { faction_blue: 'nato', faction_red: 'csat', faction_green: 'fia', retro_rocket: '', a3_rays: '', a3_redstar: '', a3_swords: '' };
function migrateOverlay(o) {
  const m = o && /^assets\/overlays\/(\w+)\.webp$/.exec(o.image || ''), id = m && OLD_OVERLAYS[m[1]];
  if (id == null) return;
  o.image = id ? Gen.OVERLAYS.find(b => b.id === id).image : '';
}
const builtinOverlay = (o) => Gen.OVERLAYS.find(b => b.image === o.image);
function setOverlay(id) {   // '' = none, 'custom' = the imported picture, else a built-in id
  const o = P.overlay, b = id === 'custom' ? o.custom : Gen.OVERLAYS.find(v => v.id === id);
  if (!b) { o.image = ''; return; }
  for (const k of ['image', 'aspect', 'trim', 'shift', 'opacity', 'fade']) o[k] = b[k];
}
let ovOpen = null;   // which overlay sections are open; the first look opens the one in use
function overlaySettings(I) {
  const o = P.overlay = Object.assign({}, Gen.defaultProject().overlay, P.overlay || {});
  // projects from before built-in overlays: remember their imported picture
  if (o.image && !builtinOverlay(o) && !o.custom) o.custom = { image: o.image, aspect: o.aspect, trim: o.trim, shift: o.shift, opacity: o.opacity, fade: o.fade };
  const upd = () => { if (o.custom && o.image === o.custom.image) for (const k of ['shift', 'opacity', 'fade']) o.custom[k] = o[k]; changed(); refreshStage(); };
  const cur = !o.image ? '' : (builtinOverlay(o) || { id: 'custom' }).id;
  const pick = (id) => {   // the opacity you set stays when you switch between built-in overlays
    const keep = builtinOverlay(o) && id && id !== 'custom' ? o.opacity : null;
    setOverlay(id); if (keep != null) o.opacity = keep;
    changed({ now: true }); refreshStage(); buildInspector();
  };
  const tile = (id, name, img) => h('button', { class: 'styletile' + (id === cur ? ' on' : ''), 'aria-pressed': id === cur ? 'true' : 'false', onclick: () => pick(id) },
    h('span', { class: 'swell ovl' }, img ? h('img', { src: purl(img), alt: '' }) : null), h('span', { class: 'nm' }, name));
  if (!ovOpen) ovOpen = new Set(['country', (builtinOverlay(o) || {}).group]);
  const section = (g, title, list) => {
    const used = list.find(b => b.id === cur), d = h('details', { class: 'ovgroup' }, h('summary', {}, title, h('span', {}, used ? used.name : String(list.length))), h('div', { class: 'styletiles' }, list.map(b => tile(b.id, b.name, b.image))));
    d.open = ovOpen.has(g); d.addEventListener('toggle', () => { d.open ? ovOpen.add(g) : ovOpen.delete(g); }); return d;
  };
  I.append(h('h2', {}, 'Overlay'), h('div', { class: 'styletiles' }, tile('', 'None'), o.custom ? tile('custom', 'Your picture', o.custom.image) : null),
    ...Gen.OVERLAY_GROUPS.map(([g, title]) => section(g, title, Gen.OVERLAYS.filter(b => b.group === g))),
    h('div', { class: 'inl', style: { display: 'flex', gap: '8px', margin: '4px 0' } }, h('button', { class: 'small', onclick: () => guard(importOverlay) }, o.custom ? 'Replace your picture…' : 'Import picture…'),
      h('button', { class: 'small', onclick: () => guard(wornOverlay) }, !o.custom ? 'Import with worn look…' : o.custom.worn ? 'Edit worn picture…' : 'Add worn look…')),
    h('div', { class: 'hint' }, 'Optional. Sits above the background and under the buttons, starting at the left edge, full height. Import a see-through PNG as it is, or use the worn look to give any picture the torn edge and rubbed paint of the flags.'));
  if (o.image) {
    const slide = (key, min, max, step) => { const s = h('input', { type: 'range', min, max, step, value: o[key] }); s.addEventListener('input', () => { o[key] = parseFloat(s.value); upd(); }); return s; };
    const op = slide('opacity', 0.05, 1, 0.05), pct = h('span', { class: 'pct' }), show = () => { pct.textContent = Math.round(op.value * 100) + '%'; };
    op.setAttribute('aria-label', 'Overlay opacity'); op.addEventListener('input', show); show();
    I.append(row('Show on', h('div', { class: 'showon' }, check(o, 'main', 'Main menu', upd), check(o, 'pause', 'Pause menu', upd))), row('Opacity', h('div', { class: 'withpct' }, op, pct), 'Lower it to let more of the background show through.'), row('Move left', slide('shift', 0, 0.6, 0.01), 'Slides the picture off the left edge so less of the screen is covered.'), row('Fade right edge', slide('fade', 0, 1, 0.05)));
  }
  I.append(check(o, 'scan', 'Scanlines over the whole screen', () => { upd(); buildInspector(); }));
  if (o.scan) {
    const s = h('input', { type: 'range', min: 0.05, max: 0.6, step: 0.05, value: o.scanOpacity }); s.addEventListener('input', () => { o.scanOpacity = parseFloat(s.value); upd(); });
    I.append(row('Strength', s), h('div', { style: { display: 'flex', gap: '16px' } }, check(o, 'scanMain', 'Main menu', upd), check(o, 'scanPause', 'Pause menu', upd)),
      h('div', { class: 'hint' }, 'An old-monitor look. It sits behind the buttons, so labels stay sharp.'));
  }
}
// a picked or stored picture as a canvas, big photos brought down to a workable size
async function pictureCanvas(bytes) {
  const bmp = await createImageBitmap(new Blob([bytes])), s = Math.min(1, 2048 / Math.max(bmp.width, bmp.height)), c = h('canvas', { width: Math.max(1, Math.round(bmp.width * s)), height: Math.max(1, Math.round(bmp.height * s)) });
  const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(bmp, 0, 0, c.width, c.height); return c;
}
const canvasBytes = async (c) => new Uint8Array(await (c.convertToBlob ? await c.convertToBlob({ type: 'image/webp', quality: 0.92 }) : await new Promise(r => c.toBlob(r, 'image/webp', 0.92))).arrayBuffer());
async function wornOverlay() {   // the untouched picture is kept beside the finished one, so it can be edited again
  const SRC = 'assets/overlay_original.webp', OUT = 'assets/overlay_worn.webp', had = (P.overlay || {}).custom, dir = DIR; let src = null, start = had && had.worn;
  if (had) src = await pictureCanvas(await api.readAsset(DIR, start ? SRC : had.image));
  for (;;) {
    if (!src) {
      const f = await api.pickFiles({ title: 'Choose a picture', filters: [{ name: 'Images', extensions: ['png', 'jpg', 'jpeg', 'webp'] }] });
      if (!f[0]) return;
      src = await pictureCanvas(await api.readFile(f[0]));
    }
    const bg = P.backgrounds[P.preview.bg] || P.backgrounds[0], a = await Worn.edit(src, start, bg && bgThumbUrl(bg, true));
    if (a === 'other') { src = null; start = null; continue; }
    if (!a || dir !== DIR) return;
    toast('Adding your picture…', 20000);
    const out = Worn.render(src, a, Worn.W, await Worn.load(Worn.W));
    const [a1, a2] = await Promise.all([canvasBytes(src), canvasBytes(out)]);
    await api.writeAsset(dir, SRC, a1); await api.writeAsset(dir, OUT, a2);
    if (dir !== DIR) return;
    const o = P.overlay = Object.assign({}, Gen.defaultProject().overlay, P.overlay || {}), keep = had && had.worn ? had : { shift: 0, opacity: 0.5, fade: 0 };
    o.custom = { image: OUT, aspect: Worn.W / Worn.H, trim: Worn.TRIM, shift: keep.shift, opacity: keep.opacity, fade: keep.fade, worn: a };
    setOverlay('custom'); changed({ now: true }); refreshStage(); buildInspector(); toast('Worn picture added'); return;
  }
}
async function importOverlay() {
  const f = await api.pickFiles({ title: 'Choose an overlay picture', filters: [{ name: 'Images', extensions: ['png', 'jpg', 'jpeg', 'webp'] }] });
  if (!f[0]) return;
  const bmp = await createImageBitmap(new Blob([await api.readFile(f[0])]));
  const scale = Math.min(1, 2048 / bmp.height), c = h('canvas', { width: Math.round(bmp.width * scale), height: Math.round(bmp.height * scale) });
  c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
  const png = await new Promise(r => c.toBlob(r, 'image/png'));
  await api.writeAsset(DIR, 'assets/overlay.png', new Uint8Array(await png.arrayBuffer()));
  const o = P.overlay = Object.assign({}, Gen.defaultProject().overlay, P.overlay || {});
  // where the picture stops being see-through on the right: that empty part is left out of the texture
  const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let last = 0;
  for (let y = 0; y < c.height; y++) for (let x = c.width - 1; x > last; x--) if (d[(y * c.width + x) * 4 + 3] >= 24) { last = x; break; }
  const trim = Math.max(0.1, Math.min(1, (last + 4) / c.width));
  o.custom = { image: 'assets/overlay.png', aspect: Math.max(0.15, Math.min(2.5, bmp.width / bmp.height)), trim, shift: 0, opacity: 0.5, fade: trim < 0.99 ? 0 : 0.55 };
  setOverlay('custom');
  changed({ now: true }); refreshStage(); buildInspector(); toast('Overlay added');
}
function presetPicker(I) {
  const cur = Buttons.PRESETS.find(p => p.deploy === (P.main.deploy.style || 'jantac') && p.color.toLowerCase() === (P.main.deploy.color || '').toLowerCase() && p.link === (P.linkStyle.style || 'jantac') && p.accent.toLowerCase() === (P.linkStyle.accent || '').toLowerCase());
  const grid = h('div', { class: 'styletiles presets' });
  for (const p of Buttons.PRESETS) {
    const d = deployPair(p.deploy, P.main.deploy.label || 'DEPLOY', p.color), l = linkPair(p.link, (P.links[0] && P.links[0].label) || 'JANFU.WORK', p.accent);
    grid.append(h('button', { class: 'styletile' + (cur === p ? ' on' : ''), 'aria-pressed': cur === p ? 'true' : 'false', onclick: () => applyPreset(p) },
      h('span', { class: 'swell', style: { background: p.bar } }, h('img', { src: d.n, alt: '' }), h('img', { class: 'lk', src: l.n, alt: '' })),
      h('span', { class: 'nm' }, h('i', { class: 'dot', style: { background: p.color } }), p.name)));
  }
  I.append(h('h2', {}, 'Look'), grid, h('div', { class: 'hint' }, 'Sets the DEPLOY and link styles, their colours, the top bar and the pause-menu hover colour together. Fine-tune each one after.'));
}
const rebuildAfter = () => { changed(); buildInspector(); };

function buildInspector() {
  const I = $('#insp'); if (!I) return;
  bindings.length = 0; I.innerHTML = '';
  if (tab === 'heading') return headingSettings(I);
  const which = tab, m = M(), key = sel[which];
  // element chips
  const names = which === 'main' ? [['crest', 'Crest'], ['title', 'Title'], ['tagline', 'Tagline'], ['deploy', 'DEPLOY'], ['links', 'Links']] : [['crest', 'Crest'], ['title', 'Title'], ['tagline', 'Tagline'], ['links', 'Links']];
  I.append(h('h2', {}, 'Elements'));
  if (which === 'pause') I.append(check(P.pause, 'enabled', 'Add these to the pause menu', () => { changed(); refreshStage(); }));
  I.append(h('div', { class: 'chips' }, h('button', { class: !key ? 'on' : '', onclick: () => { sel[which] = null; refreshStage(); buildInspector(); } }, which === 'main' ? 'Page' : 'Overview'),
    names.map(([k, l]) => h('button', { class: (key === k ? 'on' : '') + ((m[k] && m[k].show === false) ? ' off' : ''), onclick: () => { sel[which] = k; refreshStage(); buildInspector(); } }, l))));
  const center = (o) => h('button', { class: 'small', onclick: () => { o.cx = 800; changed({ now: true }); syncInspector(); } }, 'Centre');
  if (!key) {
    if (which === 'main') pageSettings(I);
    else {
      I.append(h('div', { class: 'hint' }, 'Pick an element above or click it in the preview. The pause menu reuses your crest and the link buttons you mark "Pause menu" under Links.'));
      const dim = h('input', { type: 'range', min: 0, max: 0.8, step: 0.05, value: P.pause.dim });
      dim.addEventListener('input', () => { P.pause.dim = parseFloat(dim.value); changed(); });
      I.append(h('h2', {}, 'Background'), row('Dim the game', dim, 'Darkens the scene behind the pause menu. Arma\'s buttons and the debug console stay on top. 0 turns it off.'));
      const rs = rsGet();
      I.append(h('h2', {}, 'Arma\'s pause buttons'), check(rs, 'on', 'Restyle and re-place them in the JANFU look', () => { changed(); refreshStage(); buildInspector(); }),
        h('div', { class: 'hint' }, 'Colours, fonts and text size come from config. Position is set by a short script that runs when the menu opens and when Options is clicked (Arma and CBA place these buttons in code). The Options list always starts closed.'));
      if (rs.on) pauseStylePicker(I, rs);
      if (rs.on) {
        const slider = (label, key, min, max, step, hint) => {
          const el = h('input', { type: 'range', min, max, step, value: rs[key] });
          const out = h('span', { class: 'hint' }, String(rs[key]));
          el.addEventListener('input', () => { rs[key] = parseFloat(el.value); out.textContent = el.value; changed(); refreshStage(); });
          I.append(row(label, h('div', {}, el, out), hint));
        };
        I.append(row('Hover colour', color(rs, 'color')));
        slider('Box darkness', 'opacity', 0.2, 0.95, 0.05);
        I.append(h('h2', {}, 'Button layout'));
        slider('Left', 'x', 0, 700, 2);
        slider('Top', 'y', 40, 600, 2, 'Moves up on its own if the open Options list would run off the screen.');
        slider('Width', 'w', 200, 600, 2);
        slider('Button height', 'h', 28, 64, 1);
        slider('Text size', 'font', 12, 32, 1);
        slider('Gap', 'gap', 0, 16, 1);
        I.append(h('h2', {}, 'Options list'));
        slider('Indent', 'indent', 0, 60, 2);
        slider('Button height', 'subH', 24, 56, 1);
        slider('Text size', 'subFont', 12, 28, 1);
        I.append(check({ get v() { return pauseOptsOpen; }, set v(x) { pauseOptsOpen = x; } }, 'v', 'Preview with the Options list open', () => refreshStage()));
      }
    }
    return;
  }
  const o = key === 'links' ? m.links : m[key];
  if (key === 'crest') {
    I.append(h('h2', {}, 'Crest'), check(o, 'show', 'Show the crest', rebuildAfter));
    I.append(row('Image', h('div', { class: 'inl' }, h('img', { src: purl(P.main.crest.image), style: { width: '44px', height: '44px', objectFit: 'contain', background: '#0b0d12', borderRadius: '4px' } }), h('button', { class: 'small', onclick: () => guard(changeCrest) }, 'Change…')), which === 'pause' ? 'Shared with the main menu.' : 'PNG with transparency, JPG or PAA. Converted to a 512×512 PAA when you build.'));
    I.append(row('Size', num(o, 'size', 16, 900)), row('Centre X', h('div', { class: 'inl' }, num(o, 'cx', -400, 2000), center(o))), row('Top Y', num(o, 'y', -200, 900)));
  }
  if (key === 'title' || key === 'tagline') {
    I.append(h('h2', {}, key === 'title' ? 'Title' : 'Tagline'), check(o, 'show', 'Show it', rebuildAfter));
    I.append(row('Text', text(o, 'text')), row('Font', select(o, 'font', FONTS)), row('Text size', num(o, 'size', 6, 200)), row('Colour', color(o, 'color')),
      row('Outline', num(o, 'outline', 0, 4), '0 turns it off. Even black outline, in screen pixels.'),
      row('Box width', num(o, 'w', 40, 1600), 'Text wider than the box still shows, centred.'),
      row('Centre X', h('div', { class: 'inl' }, num(o, 'cx', -400, 2000), center(o))), row('Top Y', num(o, 'y', -200, 900)));
  }
  if (key === 'deploy') {
    I.append(h('h2', {}, 'DEPLOY button'), check(o, 'show', 'Show the button', rebuildAfter));
    I.append(row('Label', text(o, 'label', { upper: true, on: texChanged })), row('Colour', color(o, 'color', texChanged)));
    deployStylePicker(I);
    I.append(h('h2', {}, 'Server it joins'), row('Address', text(o, 'host', { ph: 'janfu.ddns.net' })), row('Port', num(o, 'port', 1, 65535)));
    const pw = text(o, 'password'); pw.type = 'password';
    I.append(row('Password', h('div', { class: 'inl' }, pw, h('button', { class: 'small', onclick: (e) => { pw.type = pw.type === 'password' ? 'text' : 'password'; e.target.textContent = pw.type === 'password' ? 'Show' : 'Hide'; } }, 'Show')), 'Leave empty for no password. Anyone with the mod can read it.'));
    I.append(h('h2', {}, 'Size and position'), row('Width', num(o, 'w', 120, 1400)), row('Centre X', h('div', { class: 'inl' }, num(o, 'cx', -400, 2000), center(o))), row('Centre Y', num(o, 'cy', 0, 900)));
  }
  if (key === 'links') linkSettings(I, which, o, center);
}

function pageSettings(I) {
  const m = P.main;
  presetPicker(I);
  overlaySettings(I);
  I.append(h('h2', {}, 'Top bar'), check(m.topBar, 'solid', 'Solid bar (fills the strip above it too)'), row('Bar colour', color(m.topBar, 'color')));
  I.append(check(m.topBar.editor, 'show', 'EDITOR button in the middle of the bar', rebuildAfter));
  if (m.topBar.editor.show) I.append(row('Label', text(m.topBar.editor, 'label', { upper: true })), row('Opens on', text(m.topBar.editor, 'world'), 'Terrain picked automatically in Eden, e.g. Altis, Stratis, Malden, VR.'));
  I.append(h('h2', {}, 'Top-right icons'), check(m.icons, 'recolor', 'Recolour the player and exit icons', rebuildAfter));
  if (m.icons.recolor) I.append(row('Player icon', color(m.icons, 'session')), row('Exit icon', color(m.icons, 'exit')));
  I.append(h('h2', {}, 'Hide from other mods'),
    check(m.hide, 'topLogo', 'Arma / CWR3 logo in the top bar'), check(m.hide, 'fowLogo', 'Faces of War shield and version text'),
    check(m.hide, 'fowImages', 'Faces of War still pictures (and any full-screen picture)'), check(m.hide, 'modIcons', 'Row of mod icons'), check(m.hide, 'ace', 'ACE logo and version box'));
  I.append(h('h2', {}, 'In Memoriam'), check(m.memorial, 'include', 'Keep the In Memoriam button and cards', () => { changed(); refreshStage(); }),
    h('div', { class: 'hint' }, 'The cards for Dieter, Jacob and Abra are carried over unchanged.'));
}

function linkSettings(I, which, o, center) {
  I.append(h('h2', {}, 'Link buttons'), check(o, 'show', which === 'main' ? 'Show the link row' : 'Show links on the pause menu', rebuildAfter));
  I.append(h('div', { class: 'hint' }, 'Each link opens a web page in the player\'s browser or Steam overlay. Tick where it should appear.'));
  P.links.forEach((l, i) => {
    const card = h('div', { class: 'linkcard' });
    card.append(h('div', { class: 'head' }, h('b', {}, 'Link ' + (i + 1)),
      h('button', { class: 'small', disabled: i === 0, title: 'Move left', onclick: () => { [P.links[i - 1], P.links[i]] = [P.links[i], P.links[i - 1]]; texChanged(); buildInspector(); } }, '◀'),
      h('button', { class: 'small', disabled: i === P.links.length - 1, title: 'Move right', onclick: () => { [P.links[i + 1], P.links[i]] = [P.links[i], P.links[i + 1]]; texChanged(); buildInspector(); } }, '▶'),
      h('button', { class: 'small danger', title: 'Remove', onclick: () => { P.links.splice(i, 1); texChanged(); buildInspector(); } }, '✕')));
    card.append(row('Label', text(l, 'label', { upper: true, on: texChanged })), row('Web address', text(l, 'url', { ph: 'https://…' })));
    card.append(h('div', { class: 'inl', style: { display: 'flex', gap: '16px' } }, check(l, 'main', 'Main menu', () => { changed(); refreshStage(); }), check(l, 'pause', 'Pause menu', () => { changed(); refreshStage(); })));
    I.append(card);
  });
  if (P.links.length < 6) I.append(h('button', { onclick: () => { P.links.push({ label: 'NEW LINK', url: 'https://', main: true, pause: false }); texChanged(); buildInspector(); } }, '+ Add a link'));
  I.append(h('h2', {}, 'Look')); linkStylePicker(I);
  I.append(row('Hover colour', color(P.linkStyle, 'accent', texChanged)), row('Height', num(o, 'h', 14, 200)), row('Gap', num(o, 'gap', 0, 400)),
    row('Centre X', h('div', { class: 'inl' }, num(o, 'cx', -400, 2000), center(o))), row('Centre Y', num(o, 'cy', 0, 900)));
}

async function changeCrest() {
  const f = await api.pickFiles({ title: 'Choose a crest image', filters: [{ name: 'Images', extensions: ['png', 'jpg', 'jpeg', 'paa'] }] });
  if (!f[0]) return;
  let png;
  if (f[0].toLowerCase().endsWith('.paa')) {
    const t = Core.readPAA(await api.readFile(f[0]));
    const c = h('canvas', { width: t.w, height: t.h }); c.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(t.rgba), t.w, t.h), 0, 0);
    png = await new Promise(r => c.toBlob(r, 'image/png'));
  } else {
    const bytes = await api.readFile(f[0]); const bmp = await createImageBitmap(new Blob([bytes]));
    const c = h('canvas', { width: bmp.width, height: bmp.height }); c.getContext('2d').drawImage(bmp, 0, 0);
    png = await new Promise(r => c.toBlob(r, 'image/png'));
  }
  await api.writeAsset(DIR, 'assets/crest.png', new Uint8Array(await png.arrayBuffer()));
  assetVer['assets/crest.png'] = Date.now(); P.main.crest.image = 'assets/crest.png';
  changed({ now: true }); buildInspector(); toast('Crest updated');
}

// ================================================================ BACKGROUNDS VIEW
const thumbs = {};                      // id -> object URL of processed 16:9 preview
let worker = null, wid = 0; const wcb = {};
function getWorker() {
  if (!worker) { worker = new Worker('worker.js?v=' + document.documentElement.dataset.version); worker.onmessage = (e) => { const cb = wcb[e.data.id]; delete wcb[e.data.id]; cb && cb(e.data); }; }
  return worker;
}
function runWorker(rgba, w, hgt, opts) {
  return new Promise((res, rej) => { const id = ++wid; wcb[id] = (d) => d.error ? rej(new Error(d.error)) : res(d); getWorker().postMessage({ id, rgba, w, h: hgt, opts }, [rgba.buffer]); });
}
async function decodeImage(rel, maxW) {
  const bytes = await api.readAsset(DIR, rel);
  const bmp = await createImageBitmap(new Blob([bytes]));
  let w = bmp.width, hh = bmp.height;
  if (maxW && w > maxW) { hh = Math.round(hh * maxW / w); w = maxW; }
  const c = new OffscreenCanvas(w, hh), x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(bmp, 0, 0, w, hh);
  return { rgba: x.getImageData(0, 0, w, hh).data, w, h: hh, fullW: bmp.width, fullH: bmp.height };
}
async function rgbaToJpeg(rgba, w, hh, q) {
  const c = new OffscreenCanvas(w, hh); c.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(rgba), w, hh), 0, 0);
  return c.convertToBlob({ type: 'image/jpeg', quality: q });
}
const bgKey = (b) => JSON.stringify([b.src, b.grade, b.lift, b.ox, b.oy]);
function bgThumbUrl(b, big) {
  if (b.ready) return purl(b.file);
  const t = thumbs[b.id];
  if (t && t.key === bgKey(b)) return t.url;
  makeThumb(b); return t ? t.url : '';
}
const thumbQueue = new Set(); let thumbRunning = false;
function makeThumb(b) { thumbQueue.add(b.id); pumpThumbs(); }
async function pumpThumbs() {
  if (thumbRunning) return; thumbRunning = true;
  try {
    while (thumbQueue.size) {
      const id = thumbQueue.values().next().value; thumbQueue.delete(id);
      const b = P.backgrounds.find(x => x.id === id); if (!b || b.ready) continue;
      const key = bgKey(b);
      if (thumbs[id] && thumbs[id].key === key) continue;
      const img = await decodeImage(b.src, 1280);
      const r = await runWorker(img.rgba, img.w, img.h, { grade: b.grade, lift: b.lift, ox: b.ox, oy: b.oy, outW: 960, outH: 540 });
      const blob = await rgbaToJpeg(r.rgba, r.w, r.h, 0.85);
      if (thumbs[id]) URL.revokeObjectURL(thumbs[id].url);
      thumbs[id] = { key, url: URL.createObjectURL(blob) };
      document.querySelectorAll(`[data-thumb="${id}"]`).forEach(e => { if (e.tagName === 'IMG') e.src = thumbs[id].url; else { e.style.backgroundImage = `url(${thumbs[id].url})`; e.innerHTML = ''; } });
      if (menuTab() === 'main' || menuTab() === 'pause') refreshStage();
    }
  } catch (e) { console.error(e); toast('Could not process an image: ' + e.message, 5000); }
  thumbRunning = false;
}

function viewBackgrounds(v) {
  const page = h('div', { class: 'page' });
  const insp = h('div', { class: 'inspector', id: 'bginsp' });
  v.append(h('div', { class: 'split' }, page, insp));
  page.append(h('h1', {}, 'Backgrounds'), h('p', { class: 'lead' }, `The main menu picks one of these at random each time the game starts. New images get the JANFU grade and a 16:9 crop, the same treatment as the current set. Remove HUD, compass and nametags from a screenshot before adding it; the editor doesn't do that part.`));
  const drop = h('div', { class: 'drop' }, 'Drop screenshots here, or ', h('button', { class: 'primary', onclick: () => guard(addBackgrounds) }, 'Add images…'), h('div', { class: 'hint', style: { marginTop: '6px' } }, `${P.backgrounds.length} background${P.backgrounds.length === 1 ? '' : 's'} • JPG or PNG, ideally 1920×1080 or larger`));
  drop.addEventListener('dragover', (e) => { e.preventDefault(); drop.classList.add('over'); });
  drop.addEventListener('dragleave', () => drop.classList.remove('over'));
  drop.addEventListener('drop', (e) => { e.preventDefault(); drop.classList.remove('over'); const paths = [...e.dataTransfer.files].map(f => api.pathOfDropped(f)).filter(p => /\.(jpe?g|png)$/i.test(p)); guard(() => addBackgrounds(paths)); });
  page.append(drop);
  const grid = h('div', { class: 'bggrid' });
  P.backgrounds.forEach((b, i) => {
    const th = h('div', { class: 'thumb', 'data-thumb': b.id });
    const u = bgThumbUrl(b); if (u) th.style.backgroundImage = `url(${u})`; else th.append(h('div', { class: 'spin' }, 'Processing…'));
    grid.append(h('div', { class: 'bgcard' + (i === bgSel ? ' sel' : ''), onclick: () => { bgSel = i; render(); } }, th,
      h('div', { class: 'meta' }, h('span', { class: 'num' }, String(i + 1).padStart(2, '0')), h('span', { class: 'nm', title: b.name }, b.name),
        b.ready ? h('span', { class: 'badge' }, 'ready') : b.grade ? h('span', { class: 'badge g' }, 'graded') : h('span', { class: 'badge o' }, 'original'))));
  });
  page.append(grid);
  bgInspector(insp);
}

function bgInspector(I) {
  const b = P.backgrounds[bgSel];
  if (!b) { I.append(h('div', { class: 'hint' }, 'Add an image to start.')); return; }
  const i = bgSel;
  I.append(h('h2', {}, `Background ${String(i + 1).padStart(2, '0')}`), row('Name', text(b, 'name', { on: () => { changed(); } })));
  I.append(h('div', { class: 'bigprev', 'data-thumb': b.id, style: { backgroundImage: `url(${bgThumbUrl(b)})` } }));
  I.append(h('div', { class: 'inl', style: { display: 'flex', gap: '6px', flexWrap: 'wrap' } },
    h('button', { class: 'small', disabled: i === 0, onclick: () => { P.backgrounds.splice(i - 1, 0, P.backgrounds.splice(i, 1)[0]); bgSel--; changed(); render(); } }, '◀ Earlier'),
    h('button', { class: 'small', disabled: i === P.backgrounds.length - 1, onclick: () => { P.backgrounds.splice(i + 1, 0, P.backgrounds.splice(i, 1)[0]); bgSel++; changed(); render(); } }, 'Later ▶'),
    h('button', { class: 'small', onclick: () => { P.preview.bg = i; changed(); toast('Shown in the menu preview'); } }, 'Use in preview'),
    h('button', { class: 'small danger', onclick: async () => { if (await modal('Remove this background?', 'It is taken out of the menu. The original file stays in the project folder.', [['Cancel', 0], ['Remove', 1, 'primary']])) { P.backgrounds.splice(i, 1); bgSel = Math.max(0, i - 1); P.preview.bg = Math.min(P.preview.bg, Math.max(0, P.backgrounds.length - 1)); changed({ now: true }); render(); } } }, 'Remove')));
  if (b.ready) { I.append(h('div', { class: 'hint', style: { marginTop: '12px' } }, 'Already prepared (graded, cleaned and cropped). It goes into the build as it is.')); return; }
  I.append(h('h2', {}, 'Look'),
    check(b, 'grade', 'Apply the JANFU grade', () => { changed({ now: true }); refreshBg(); }),
    h('div', { class: 'hint' }, 'Gritty, slightly muted colour with grain and soft corners. Untick to keep the screenshot as it is (like background 15).'));
  const lift = h('input', { type: 'range', min: 0, max: 0.3, step: 0.02, value: b.lift || 0 });
  lift.addEventListener('change', () => { b.lift = parseFloat(lift.value); changed({ now: true }); refreshBg(); });
  if (b.grade) I.append(row('Brighten', lift, 'For very dark shots. The jungle shot used about a third of the way.'));
  I.append(h('h2', {}, 'Crop to 16:9'), h('div', { class: 'hint' }, 'Drag the frame to choose what stays in. Arma shows exactly this area.'));
  const cv = h('div', { class: 'cropview' }); const img = h('img', { src: purl(b.src) }); const fr = h('div', { class: 'frame' }); cv.append(img, fr); I.append(cv);
  const place = () => {
    const W = img.naturalWidth, H = img.naturalHeight; if (!W) return;
    const c = Core.crop169(W, H, b.ox, b.oy), s = img.clientWidth / W;
    Object.assign(fr.style, { left: c.x * s + 'px', top: c.y * s + 'px', width: c.w * s + 'px', height: c.h * s + 'px' });
  };
  img.onload = place; if (img.complete) place();
  fr.addEventListener('pointerdown', (e) => {
    e.preventDefault(); const W = img.naturalWidth, H = img.naturalHeight, s = img.clientWidth / W, c = Core.crop169(W, H, 0.5, 0.5);
    const freeX = W - c.w, freeY = H - c.h, sx = e.clientX, sy = e.clientY, ox0 = b.ox ?? 0.5, oy0 = b.oy ?? 0.5;
    const mv = (ev) => { if (freeX > 0) b.ox = Math.min(1, Math.max(0, ox0 + (ev.clientX - sx) / s / freeX)); if (freeY > 0) b.oy = Math.min(1, Math.max(0, oy0 + (ev.clientY - sy) / s / freeY)); place(); };
    const up = () => { window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); changed({ now: true }); refreshBg(); };
    window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up);
  });
}
function refreshBg() { const b = P.backgrounds[bgSel]; if (b) makeThumb(b); render(); }

async function addBackgrounds(paths) {
  if (!paths) paths = await api.pickFiles({ title: 'Add background screenshots', multi: true, filters: [{ name: 'Images', extensions: ['jpg', 'jpeg', 'png'] }] });
  if (!paths || !paths.length) return;
  for (const p of paths) {
    const rel = await api.importAsset(DIR, p, 'bg_src');
    const nm = p.split(/[\\/]/).pop().replace(/\.[^.]+$/, '');
    P.backgrounds.push({ id: 'b' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), name: nm, src: rel, grade: true, lift: 0, ox: 0.5, oy: 0.5 });
  }
  bgSel = P.backgrounds.length - 1; changed({ now: true }); render();
  toast(`Added ${paths.length} image${paths.length > 1 ? 's' : ''}. Processing previews…`);
}

// ================================================================ MUSIC & SOUND VIEW
let audioEl = null;
function viewSound(v) {
  const page = h('div', { class: 'page' }); v.append(page);
  page.append(h('h1', {}, 'Music & sound'), h('p', { class: 'lead' }, 'The theme plays on the main menu. It stops when a mission or the editor opens and starts again when you come back to the menu.'));
  const mu = P.music;
  const c1 = h('div', { class: 'card' }, h('h2', {}, 'Menu music'), check(mu, 'include', 'Play music on the main menu', () => { changed(); render(); }));
  if (mu.include) {
    const dur = mu.duration ? `${Math.floor(mu.duration / 60)}:${String(Math.round(mu.duration % 60)).padStart(2, '0')}` : 'no file';
    c1.append(row('Track', h('div', { class: 'inl' }, h('span', {}, `${mu.name || 'JAN_Menu_Music'} • ${dur}`), h('button', { class: 'small', onclick: () => guard(changeMusic) }, 'Choose music…')), 'OGG, MP3, WAV, FLAC or M4A. Converted to Ogg Vorbis, the only format Arma plays.'));
    const play = h('button', { class: 'small', onclick: () => { if (!audioEl) { audioEl = new Audio(purl(mu.file)); audioEl.volume = Math.min(1, mu.volume); audioEl.play(); play.textContent = '■ Stop'; audioEl.onended = () => { play.textContent = '▶ Listen'; audioEl = null; }; } else { audioEl.pause(); audioEl = null; play.textContent = '▶ Listen'; } } }, audioEl ? '■ Stop' : '▶ Listen');
    c1.append(row('Preview', play));
    c1.append(check(mu, 'loop', 'Loop it while the menu is open'));
    const vol = h('input', { type: 'range', min: 0.2, max: 2, step: 0.1, value: mu.volume }); vol.addEventListener('change', () => { mu.volume = parseFloat(vol.value); changed(); });
    c1.append(row('Volume', vol, '1 is normal. Arma also applies the player\'s own music volume.'));
  }
  page.append(c1);
  const c2 = h('div', { class: 'card' }, h('h2', {}, 'World behind the menu'),
    check({ get v() { return !P.world.scene || P.world.scene.on !== false; }, set v(x) { P.world.scene = { on: x }; } }, 'v', 'Quiet menu scene: no world sounds, dark sky behind the menu', () => changed()),
    h('div', { class: 'hint' }, 'Runs as the map\'s menu scene on VR, Altis, Stratis, Malden, Tanoa and your start world. Arma ends it, and turns game sound back on, by itself when a mission or the editor starts, so it can\'t affect gameplay.'),
    row('Start world', select(P.world, 'start', [['VR', 'VR (recommended: fast, empty)'], ['Malden', 'Malden'], ['Altis', 'Altis'], ['Stratis', 'Stratis'], ['Tanoa', 'Tanoa'], ['Enoch', 'Livonia (Enoch)']]), 'The map Arma loads at startup. Your backgrounds cover it.'),
    check(P.world, 'vanillaScenes', 'Without the quiet scene: use Bohemia\'s own scenes on Altis, Stratis, Malden and Tanoa (undo Faces of War / CWR3 scenes)'));
  {
    const b = P.world.backdrop = Object.assign({ on: true, color: '#090b0e', crest: 0.1 }, P.world.backdrop || {});
    const cr = h('input', { type: 'range', min: 0, max: 0.4, step: 0.01, value: b.crest });
    cr.addEventListener('input', () => { b.crest = parseFloat(cr.value); changed(); });
    const opts = h('div', {});
    const fill = () => { opts.replaceChildren(); if (b.on) opts.append(row('Colour', color(b, 'color')), row('Crest strength', cr)); };
    c2.append(h('h2', {}, 'Menu backdrop'),
      check(b, 'on', 'Hide the world behind the menus (server browser, lobby, options, scenarios...)', () => { changed(); fill(); }),
      h('div', { class: 'hint' }, 'A dark fill with a faint crest, under every panel and button. Option screens opened from the in-game pause menu keep showing the game.'));
    c2.append(opts); fill();
  }
  page.append(c2);
}
// ================================================================ OTHER MENUS (options, multiplayer, scenarios)
let menuScreen = 'RscDisplayGameOptions';
function viewMenus(v) {
  P.menus = Object.assign({ on: false, look: 'match', options: true, mp: true, sp: true }, P.menus || {}); delete P.menus.theme;
  const o = P.menus, box = h('div', { class: 'stagebox' }), scale = h('div', { class: 'stagescale' }), stage = h('div', { class: 'stage menumock' });
  const I = h('div', { class: 'inspector' }), bar = h('div', { class: 'stagebar' });
  scale.append(stage); box.append(scale);
  v.append(h('div', { class: 'split' }, h('div', { class: 'stagewrap' }, bar, box), I));
  if (stageResize) stageResize.disconnect();
  stageResize = new ResizeObserver(() => { const s = Math.min(box.clientWidth / 1600, box.clientHeight / 900); scale.style.width = 1600 * s + 'px'; scale.style.height = 900 * s + 'px'; stage.style.transform = `scale(${s})`; });
  stageResize.observe(box);
  const draw = () => drawMenuMock(stage, menuScreen);
  const upd = () => { changed(); draw(); }, again = () => { changed({ now: true }); render(); };
  bar.append(h('span', {}, 'Preview '), h('span', { class: 'chips' }, Gen.SCREENS.flatMap(g => g.screens).map(s => h('button', { class: 'chip' + (s.id === menuScreen ? ' on' : ''), 'aria-pressed': s.id === menuScreen ? 'true' : 'false', onclick: () => { menuScreen = s.id; render(); } }, s.name))));
  I.append(h('h2', {}, 'Other menus'), check(o, 'on', 'Restyle Arma\'s other menus', again),
    h('div', { class: 'hint' }, 'Changes colours and the title font only. Arma keeps its own layout, labels and settings.'));
  if (o.on) {
    const m = Gen.menusOf(P), found = Gen.MENU_THEMES[Gen.matchedLook(P)];
    const pick = h('input', { type: 'color', value: m.color, 'aria-label': 'Accent colour' }); pick.addEventListener('input', () => { o.color = pick.value; upd(); });
    const slide = (key, label) => { const pct = h('span', { class: 'pct' }), s = h('input', { type: 'range', min: 0.3, max: 1, step: 0.05, value: m[key], 'aria-label': label }), show = () => { pct.textContent = Math.round(s.value * 100) + '%'; };
      s.addEventListener('input', () => { o[key] = parseFloat(s.value); show(); upd(); }); show(); return h('div', { class: 'withpct' }, s, pct); };
    I.append(h('h2', {}, 'Theme'), row('Look', select(o, 'look', [['match', 'Match (' + (found ? found.name : 'own colour') + ')'], ...Object.entries(Gen.MENU_THEMES).map(([id, x]) => [id, x.name])], () => { delete o.color; again(); }), 'Match follows your main menu preset. Or choose one look for these screens only.'),
      h('h2', {}, 'Screens'), ...Gen.SCREENS.map(g => check(o, g.id, g.name + ': ' + g.screens.map(s => s.name.toLowerCase()).join(', '), upd)),
      h('h2', {}, 'Colours'), row('Accent', pick, 'Title bars, hovered buttons and selected rows. Text on it turns black or white so it stays readable.'), row('Panel darkness', slide('panelA', 'Panel darkness')), row('Button darkness', slide('btnA', 'Button darkness')),
      h('button', { class: 'small', onclick: () => { delete o.color; delete o.panelA; delete o.btnA; again(); } }, 'Reset to ' + m.name),
      h('div', { class: 'hint' }, 'Open tabs stay white because Arma colours those itself. Drop-down lists and sliders are not restyled yet.'));
  }
  draw();
}
// a stand-in for the real screen: Arma's own positions and labels, drawn in the chosen colours
function drawMenuMock(S, id) {
  const g = Gen.SCREENS.find(x => x.screens.some(s => s.id === id)), scr = g.screens.find(s => s.id === id), m = Gen.menusOf(P), on = m.on && m[g.id];
  const rgba = (hex, a) => `rgba(${[1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16)).join(',')},${a})`;
  const bd = Object.assign({ on: true, color: '#090b0e', crest: 0.1 }, P.world.backdrop || {});
  if (!Gen.BACKDROP_DISPLAYS.some(d => d[0] === id)) bd.on = false;   // these screens keep whatever is behind them
  S.replaceChildren(); S.style.background = bd.on ? bd.color : '#30363c';
  if (bd.on) S.append(h('img', { src: purl(P.main.crest.image), alt: '', style: { position: 'absolute', left: '521px', top: '171px', width: '558px', height: '558px', objectFit: 'contain', opacity: bd.crest } }));
  const accent = on ? m.color : '#218a36', hot = on ? m.color : '#ffffff', hotInk = on ? m.ink : '#000';
  let tabs = 0, btns = 0;
  for (const [role, x, y, w, ht, label] of scr.mock) {
    const st = { left: x + 'px', top: y + 'px', width: w + 'px', height: ht + 'px' }, el = h('div', { class: 'mm mm-' + role, style: st });
    let t = label;
    if (role === 'bar') st.background = on ? m.bar : rgba(accent, 0.8);
    else if (role === 'panel') st.background = on ? rgba(m.panel, m.panelA) : 'rgba(0,0,0,.7)';
    else if (role === 'title') { st.fontWeight = on ? 700 : 500; st.color = on ? m.title : '#fff'; }
    else if (role === 'name') { t = 'Player Name'; st.color = on ? m.title : '#fff'; }
    else if (role === 'tab') { const open = tabs++ === (id === 'RscDisplayMultiplayer' ? 1 : 0) || label === 'Internet'; st.background = open ? '#fff' : '#000'; st.color = open ? '#000' : '#fff'; }
    else if (role === 'btn') { const h1 = !!label && btns++ === 0; st.background = h1 ? hot : `rgba(0,0,0,${on ? m.btnA : 0.8})`; st.color = h1 ? hotInk : on ? m.text : '#e5e5e5'; }
    else if (role === 'cta') { st.background = accent; st.color = on ? m.ink : '#fff'; }
    else if (role === 'combo') t = 'Standard';
    else if (role === 'xlist') t = 'Enabled';
    Object.assign(el.style, st); el.textContent = t;
    if (role === 'list') for (let i = 0; i < Math.min(4, Math.floor(ht / 30)); i++) { const cls = h('div', { class: 'mmrow', style: { background: i === 0 ? (on ? rgba(m.color, 0.92) : '#f2f2f2') : 'transparent', color: i === 0 ? hotInk : '#fff' } }, id === 'RscDisplayMultiplayer' ? ['JANFU Tactical', 'Example server', 'Training server', 'Public co-op'][i] : ['Squad Leader', 'Medic', 'Autorifleman', 'Rifleman'][i]); el.append(cls); }
    S.append(el);
  }
  S.append(h('div', { class: 'fixed', style: { right: '14px', bottom: '8px', fontSize: '14px', color: 'rgba(255,255,255,.65)' } }, on ? 'Approximate preview. The first button shows the hover colour.' : 'Arma\'s own look: this screen is not restyled'));
}
async function changeMusic() {
  const f = await api.pickFiles({ title: 'Choose menu music', filters: [{ name: 'Audio', extensions: ['ogg', 'mp3', 'wav', 'flac', 'm4a', 'opus'] }] });
  if (!f[0]) return;
  toast('Reading the music…', 8000);
  const bytes = await api.readFile(f[0]);
  const ctx = new AudioContext();
  const buf = await ctx.decodeAudioData(bytes.slice().buffer);
  const head = new TextDecoder('latin1').decode(bytes.slice(0, 200));
  let out = bytes;
  if (!(/\.ogg$/i.test(f[0]) && head.includes('vorbis') && !head.includes('OpusHead'))) {
    toast('Converting to Ogg Vorbis…', 20000);
    const mod = await import('./lib/wme.mjs');
    const wasm = await (await fetch('lib/ogg.wasm')).arrayBuffer();
    const enc = await mod.createEncoder('audio/ogg', wasm);
    const ch = Math.min(2, buf.numberOfChannels);
    enc.configure({ channels: ch, sampleRate: buf.sampleRate, vbrQuality: 5 });
    const parts = []; const step = 4096 * 16;
    for (let i = 0; i < buf.length; i += step) {
      const chans = []; for (let c = 0; c < ch; c++) chans.push(buf.getChannelData(c).subarray(i, Math.min(buf.length, i + step)));
      parts.push(enc.encode(chans).slice());
      if (i % (step * 40) === 0) await sleep(0);
    }
    parts.push(enc.finalize().slice());
    out = new Uint8Array(parts.reduce((a, p) => a + p.length, 0)); let o = 0; for (const p of parts) { out.set(p, o); o += p.length; }
  }
  await api.writeAsset(DIR, 'assets/music.ogg', out);
  assetVer['assets/music.ogg'] = Date.now();
  P.music.file = 'assets/music.ogg'; P.music.duration = Math.round(buf.duration * 10) / 10; P.music.name = f[0].split(/[\\/]/).pop();
  ctx.close(); changed({ now: true }); render(); toast('Music updated');
}

// ================================================================ BUILD VIEW
let buildLog = [];
function viewBuild(v) {
  const page = h('div', { class: 'page' }); v.append(page);
  page.append(h('h1', {}, 'Build'), h('p', { class: 'lead' }, 'Builds the addon from this project and packs it straight into a PBO. You don\'t need pboProject or Arma 3 Tools for this.'));
  const B = P.build;
  const pboName = P.addon.prefix.toLowerCase() + '.pbo';
  const status = h('div', { class: 'outstatus' }, 'Checking…');
  const showStatus = async () => {
    const lbl = await api.outputLabel();
    status.replaceChildren(lbl
      ? h('span', {}, '✓ Saving straight into ', h('b', {}, '@JANTAC Core › ' + lbl), ` (replaces ${pboName}).`)
      : h('span', {}, api.canPickFolder ? 'No folder chosen: Build downloads ' : 'This browser can\'t save into folders: Build downloads ', h('b', {}, pboName), ' for you to copy into the mod.'));
    forget.hidden = !lbl;
  };
  const forget = h('button', { class: 'small', hidden: true, onclick: async () => { await api.forgetAddons(); showStatus(); toast('Folder forgotten. Builds will download.'); } }, 'Forget folder');
  const pick = h('button', { class: 'primary', disabled: !api.canPickFolder, onclick: () => guard(async () => {
    const r = await api.chooseAddons(P.addon.prefix); if (!r) return;
    showStatus(); toast(r.found ? `Found ${r.pboName} in @JANTAC Core` : `No ${pboName} there yet. Build will create it.`, 4000);
  }) }, 'Choose @JANTAC Core folder…');
  const pathBox = h('code', { class: 'typpath' }, api.typicalPath);
  const copy = h('button', { class: 'small', onclick: async () => { try { await navigator.clipboard.writeText(api.typicalPath); toast('Path copied'); } catch (e) { toast('Select the path and copy it'); } } }, 'Copy path');
  const c1 = h('div', { class: 'card' }, h('h2', {}, 'Where the PBO goes'), status,
    h('div', { class: 'inl', style: { display: 'flex', gap: '8px', margin: '8px 0', flexWrap: 'wrap' } }, pick, forget),
    h('div', { class: 'hint' }, 'The PBO lives in the JANTAC Core mod inside Arma 3\'s Workshop folder, usually:'),
    h('div', { class: 'inl', style: { display: 'flex', gap: '8px', alignItems: 'center', margin: '4px 0 6px' } }, pathBox, copy),
    h('div', { class: 'hint' }, 'You can pick the Arma 3 folder, !Workshop, @JANTAC Core or its addons folder: the editor finds addons\\' + pboName + ' itself. If Arma is under Program Files the browser may refuse the folder (it protects system folders); then just build, and copy the downloaded PBO there.'),
    check(B, 'backup', 'Keep a backup of the old PBO (.pbo.bak)'),
    check(B, 'exportZip', 'Also download the unpacked addon (.zip), for packing with pboProject yourself or reading the generated scripts'));
  showStatus();
  page.append(c1);

  const ra = h('textarea', {}, P.addon.requiredAddons.join('\n'));
  ra.addEventListener('input', () => { P.addon.requiredAddons = ra.value.split(/\s+/).filter(Boolean); changed(); });
  page.append(h('div', { class: 'card' }, h('h2', {}, 'Addon'),
    row('Prefix', text(P.addon, 'prefix'), 'Folder and PBO name. Keep JANTAC_UI unless you know why.'),
    row('Patch class', text(P.addon, 'patch')), row('Author', text(P.addon, 'author')),
    row('Load after', ra, 'CfgPatches names this addon loads after, one per line. Removing a mod from your modset? Take it out here too, or Arma will refuse to load the addon.')));

  const chk = h('div', { class: 'checks' });
  const issues = Gen.check(P);
  if (!issues.length) chk.append(h('div', { class: 'info' }, '✓ No problems found.'));
  for (const it of issues) chk.append(h('div', { class: it.level }, (it.level === 'error' ? '✕ ' : it.level === 'warn' ? '! ' : 'i ') + it.msg));
  const prog = h('div', { class: 'progress' }, h('div', { id: 'prog' }));
  const log = h('div', { class: 'log', id: 'log' }, buildLog.join('\n') || 'Nothing built yet.');
  page.append(h('div', { class: 'card' }, h('h2', {}, 'Build'), chk, prog,
    h('div', { class: 'inl', style: { display: 'flex', gap: '8px', margin: '8px 0' } }, h('button', { class: 'primary', id: 'btnBuild2', onclick: () => guard(build) }, 'Build PBO')),
    log, h('div', { class: 'hint', style: { marginTop: '8px' } }, 'After building, restart Arma to load the new PBO.')));
}

let lastPbo = null, building = false;
function logLine(s) { buildLog.push(s); const l = $('#log'); if (l) { l.textContent = buildLog.join('\n'); l.scrollTop = 1e9; } }
function progress(f) { const p = $('#prog'); if (p) p.style.width = Math.round(f * 100) + '%'; }
async function canvasRgba(c) { return c.getContext('2d').getImageData(0, 0, c.width, c.height).data; }

async function build() {
  if (building) return;
  commit();
  const errs = Gen.check(P).filter(i => i.level === 'error');
  if (errs.length) { await modal('Fix these first', h('div', {}, errs.map(e => h('div', {}, '✕ ' + e.msg))), [['OK', 0, 'primary']]); return; }
  building = true;
  const output = await api.prepareOutput();   // asks for folder access while this still counts as the click
  tab = 'build'; render(); buildLog = []; logLine('Building ' + P.addon.prefix + '…');
  document.querySelectorAll('#btnBuild, #btnBuild2').forEach(b => b.disabled = true);
  try {
    const files = []; const add = (path, data) => files.push({ path, data: typeof data === 'string' ? new TextEncoder().encode(data.replace(/\r?\n/g, '\r\n')) : data });
    const pre = P.addon.prefix;
    // textures
    texCache.key = ''; await ensureTextures();
    add('data/ui/deploy.paa', Core.writePAA(await canvasRgba(texCache.deploy.canvas), 1024, 256));
    add('data/ui/deploy_hot.paa', Core.writePAA(await canvasRgba(texCache.deployHot.canvas), 1024, 256));
    for (const [i, t] of Object.entries(texCache.links)) {
      const l = P.links[i]; if (!(l.main || l.pause) || !l.label) continue;
      add(`data/ui/link_${i}.paa`, Core.writePAA(await canvasRgba(t.n.canvas), 1024, 128));
      add(`data/ui/link_${i}_hot.paa`, Core.writePAA(await canvasRgba(t.h.canvas), 1024, 128));
    }
    logLine('✓ Button textures'); progress(0.08);
    // themed pause buttons, picture heading, overlay and scanlines
    const rs = rsGet(), ov = P.overlay || {};
    const pauseOnB = P.pause.enabled || rs.on || Gen.overlayOn(P, 'pause') || Gen.scanOn(P, 'pause');
    if (pauseOnB && Gen.textured(rs)) {
      themeFontsReady = true; pauseTex.key = ''; const set = ensurePauseTex();
      for (const k of Gen.PAUSE_KEYS) for (const [st, suf] of [['normal', ''], ['hot', '_hot'], ['off', '_off']]) add(`data/ui/pause_${k}${suf}.paa`, Core.writePAA(await canvasRgba(set[k][st].canvas), 1024, 128));
      logLine('✓ Pause button textures (' + rs.style + ')');
    }
    if (pauseOnB && Gen.headingOf(P).pic) { themeFontsReady = true; headTex.key = ''; const hd = Gen.headingOf(P), W = 1024, H = hd.aspect > 4 ? 256 : 512; let c;
      if (hd.image) { c = h('canvas', { width: W, height: H }); const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(await createImageBitmap(new Blob([await api.readAsset(DIR, hd.image)])), 0, 0, W, H); }
      else c = ensureHeadTex().canvas;
      add('data/ui/heading.paa', Core.writePAA(await canvasRgba(c), W, H)); logLine('✓ Pause heading picture'); }
    if (ov.image && (ov.main || ov.pause)) {
      const bmp = await createImageBitmap(new Blob([await api.readAsset(DIR, ov.image)]));
      const b = Gen.overlayBox(ov), H = 1024, W = Math.min(2048, Math.max(256, Math.pow(2, Math.round(Math.log2(H * b.w / 900)))));
      const c = new OffscreenCanvas(W, H), x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(bmp, b.from * bmp.width, 0, (b.to - b.from) * bmp.width, bmp.height, 0, 0, W, H);
      const f = Math.max(0, Math.min(1, ov.fade || 0));
      if (f > 0) { const g = x.createLinearGradient(W * (1 - f), 0, W, 0); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,1)'); x.globalCompositeOperation = 'destination-out'; x.fillStyle = g; x.fillRect(0, 0, W, H); }
      add('data/overlay.paa', Core.writePAA(x.getImageData(0, 0, W, H).data, W, H)); logLine('✓ Overlay picture');
    }
    if (ov.scan && (ov.scanMain || ov.scanPause)) { add('data/scanlines.paa', Core.writePAA(await canvasRgba(Buttons.scanlines()), 64, 1024)); logLine('✓ Scanlines'); }
    // crest 512x512 PAA
    {
      const bytes = await api.readAsset(DIR, P.main.crest.image); const bmp = await createImageBitmap(new Blob([bytes]));
      const c = new OffscreenCanvas(512, 512), x = c.getContext('2d'); const s = Math.min(512 / bmp.width, 512 / bmp.height);
      x.imageSmoothingQuality = 'high'; x.drawImage(bmp, (512 - bmp.width * s) / 2, (512 - bmp.height * s) / 2, bmp.width * s, bmp.height * s);
      add('data/crest.paa', Core.writePAA(x.getImageData(0, 0, 512, 512).data, 512, 512));
      logLine('✓ Crest');
    }
    progress(0.12);
    // backgrounds
    const n = P.backgrounds.length;
    for (let i = 0; i < n; i++) {
      const b = P.backgrounds[i], name = `data/bg/bg_${String(i + 1).padStart(2, '0')}.jpg`;
      if (b.ready) add(name, await api.readAsset(DIR, b.file));
      else {
        const img = await decodeImage(b.src);
        const r = await runWorker(img.rgba, img.w, img.h, { grade: b.grade, lift: b.lift, ox: b.ox, oy: b.oy, outW: 2048, outH: 1024 });
        add(name, new Uint8Array(await (await rgbaToJpeg(r.rgba, r.w, r.h, 0.9)).arrayBuffer()));
      }
      logLine(`✓ Background ${i + 1}/${n}: ${b.name}${b.ready ? '' : b.grade ? ' (graded)' : ''}`); progress(0.12 + 0.7 * (i + 1) / Math.max(1, n));
    }
    if (P.music.include) { add('data/music.ogg', await api.readAsset(DIR, P.music.file)); logLine('✓ Music'); }
    if (P.main.memorial.include) {
      for (const f of ['mem_btn.paa', 'mem_btn_hot.paa', 'mem_dieter.jpg', 'mem_jacob.jpg', 'mem_bernd.jpg']) add('data/memorial/' + f, await api.readAsset(DIR, 'assets/memorial/' + f));
      logLine('✓ In Memoriam');
    }
    // scripts
    const fr = linkFr();
    const pauseOn = pauseOnB;
    add('config.cpp', Gen.genConfig(P, { pause: pauseOn }));
    add('menuLogo.sqf', Gen.genMenu(P, Gen.layout(P, 'main', fr), n));
    if (pauseOn) add('pause.sqf', Gen.genPause(P, Gen.layout(P, 'pause', fr)));
    if (P.music.include) add('menuMusicStop.sqf', Gen.genMusicStop(P));
    if (Gen.sceneOn(P)) {
      add('scenes/menuScene.sqf', Gen.genSceneScript(P));
      for (const w of Gen.sceneWorlds(P)) { add('scenes/menu.' + w + '/mission.sqm', Gen.genSceneMission()); add('scenes/menu.' + w + '/initIntro.sqf', Gen.genSceneInit(P)); }
    }
    logLine('✓ config.cpp and scripts'); progress(0.9);
    const res = await api.build({ files, prefix: pre, backup: P.build.backup, exportZip: P.build.exportZip, output });
    res.log.forEach(logLine); lastPbo = res.pbo || res.folder || null;
    progress(1); logLine('Done. Restart Arma to load it.'); toast('Build finished');
  } catch (e) { logLine('✕ ' + (e.message || e)); throw e; }
  finally { building = false; document.querySelectorAll('#btnBuild, #btnBuild2').forEach(b => b.disabled = false); if (tab === 'build') render(); }
}

// ================================================================ startup
document.querySelectorAll('#tabs button').forEach(b => b.addEventListener('click', () => { commit(); tab = b.dataset.tab; render(); }));
$('#btnUndo').onclick = undo; $('#btnRedo').onclick = redo;
$('#btnBuild').onclick = () => guard(build);
$('#btnOpen').onclick = () => guard(async () => { commit(); loadProject(await api.openProject()); });
$('#btnSaveAs').onclick = () => guard(async () => { commit(); const d = await api.saveProjectAs(JSON.stringify(P, null, 2)); if (d) { DIR = d; $('#projname').textContent = d; toast('Saved to ' + d); } });
$('#btnExport').onclick = () => guard(async () => { commit(); await api.exportProject(JSON.stringify(P, null, 2)); toast('Project exported'); });
$('#btnReset').onclick = () => guard(async () => {
  if (!await modal('Start a new project?', 'Makes a fresh copy of the current JANTAC_UI menu as a new project. This project stays as it is.', [['Cancel', 0], ['New project', 1, 'primary']])) return;
  commit(); loadProject(await api.resetProject()); toast('New project created');
});
window.addEventListener('keydown', (e) => {
  const typing = /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName);
  if (e.ctrlKey && e.key.toLowerCase() === 'z' && !typing) { e.preventDefault(); undo(); }
  if (e.ctrlKey && (e.key.toLowerCase() === 'y' || (e.shiftKey && e.key.toLowerCase() === 'z')) && !typing) { e.preventDefault(); redo(); }
  if (e.ctrlKey && e.key.toLowerCase() === 's') { e.preventDefault(); commit(); scheduleSave(); }
  if (e.key === 'Escape' && (tab === 'main' || tab === 'pause')) { sel[tab] = null; refreshStage(); buildInspector(); }
  if (!typing && (tab === 'main' || tab === 'pause') && sel[tab] && e.key.startsWith('Arrow')) {
    const m = M(), k = sel[tab], o = k === 'links' ? m.links : m[k], st = e.shiftKey ? 10 : 1;
    if (e.key === 'ArrowLeft') o.cx -= st; if (e.key === 'ArrowRight') o.cx += st;
    const yk = 'cy' in o ? 'cy' : 'y'; if (e.key === 'ArrowUp') o[yk] -= st; if (e.key === 'ArrowDown') o[yk] += st;
    e.preventDefault(); changed(); syncInspector();
  }
});
guard(async () => {
  loadProject(await api.defaultProject());
  const g = await api.guessPaths();
  if (!P.build.outDir && g.addons) { P.build.outDir = g.addons; commit(); }
});
