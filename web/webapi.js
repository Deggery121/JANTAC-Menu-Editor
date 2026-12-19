// JANFU Menu Editor - browser back end. Stands in for the Electron main process:
// projects and assets live in IndexedDB, files come from the browser's pickers,
// the PBO is packed here and written into @JANTAC Core\addons (Chrome/Edge) or downloaded.
'use strict';
(function () {
  const DEFAULT_NAME = 'JANTAC UI project';
  const TYPICAL_PATH = 'C:\\Program Files (x86)\\Steam\\steamapps\\common\\Arma 3\\!Workshop\\@JANTAC Core\\addons';
  const canPickFolder = typeof window.showDirectoryPicker === 'function';

  // ------------------------------------------------------------ IndexedDB
  let dbp = null;
  function db() {
    if (!dbp) dbp = new Promise((res, rej) => {
      const r = indexedDB.open('janfu-menu-editor', 1);
      r.onupgradeneeded = () => { const d = r.result; d.createObjectStore('projects'); d.createObjectStore('files'); d.createObjectStore('handles'); };
      r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
    });
    return dbp;
  }
  async function tx(store, mode, fn) {
    const d = await db();
    return new Promise((res, rej) => {
      const t = d.transaction(store, mode), s = t.objectStore(store); let out;
      Promise.resolve(fn(s)).then(v => { out = v; });
      t.oncomplete = () => res(out); t.onerror = () => rej(t.error); t.onabort = () => rej(t.error || new Error('Storage aborted'));
    });
  }
  const req = (r) => new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
  const get = (store, key) => tx(store, 'readonly', s => req(s.get(key)));
  const put = (store, key, val) => tx(store, 'readwrite', s => { s.put(val, key); });
  const del = (store, key) => tx(store, 'readwrite', s => { s.delete(key); });
  const keys = (store) => tx(store, 'readonly', s => req(s.getAllKeys()));
  const fkey = (dir, rel) => dir + '\n' + rel;
  async function projectFiles(dir) { return (await keys('files')).filter(k => k.startsWith(dir + '\n')).map(k => k.slice(dir.length + 1)); }

  // ------------------------------------------------------------ asset URLs (sync, for <img src>)
  // A project only stores what it changed or added; everything else comes from defaults/.
  let current = null; const urls = {};
  async function mountProject(dir) {
    for (const k in urls) { URL.revokeObjectURL(urls[k]); delete urls[k]; }
    current = dir;
    for (const rel of await projectFiles(dir)) { const b = await get('files', fkey(dir, rel)); if (b) urls[rel] = URL.createObjectURL(b); }
    localStorage.setItem('janfu.lastProject', dir);
  }
  function url(rel) {
    if (!rel) return '';
    return urls[rel] || 'defaults/' + rel.split('/').map(encodeURIComponent).join('/');
  }
  async function writeFile(dir, rel, data) {
    const blob = data instanceof Blob ? data : new Blob([data]);
    await put('files', fkey(dir, rel), blob);
    if (dir === current) { if (urls[rel]) URL.revokeObjectURL(urls[rel]); urls[rel] = URL.createObjectURL(blob); }
  }
  async function readAsset(dir, rel) {
    const b = await get('files', fkey(dir, rel));
    if (b) return new Uint8Array(await b.arrayBuffer());
    const r = await fetch('defaults/' + rel.split('/').map(encodeURIComponent).join('/'));
    if (!r.ok) throw new Error('Missing file in the project: ' + rel);
    return new Uint8Array(await r.arrayBuffer());
  }

  // ------------------------------------------------------------ projects
  async function defaultsJson() { const r = await fetch('defaults/project.json', { cache: 'no-cache' }); return r.text(); }
  async function uniqueName(base) {
    const have = new Set(await keys('projects')); if (!have.has(base)) return base;
    let n = 1; while (have.has(base + ' ' + (++n))); return base + ' ' + n;
  }
  async function loadByName(dir) {
    const rec = await get('projects', dir); if (!rec) throw new Error('No saved project called "' + dir + '".');
    await mountProject(dir); return { dir, project: JSON.parse(rec.json) };
  }
  async function saveJson(dir, json) { await put('projects', dir, { json, updated: Date.now() }); return true; }
  async function copyFiles(from, to) { for (const rel of await projectFiles(from)) { const b = await get('files', fkey(from, rel)); if (b) await put('files', fkey(to, rel), b); } }

  // ------------------------------------------------------------ files picked or dropped
  const picked = new Map(); let pickN = 0;
  function register(file) { const k = `picked/${++pickN}/${file.name}`; picked.set(k, file); return k; }
  function chooseFiles({ accept, multi, folder }) {
    return new Promise(res => {
      const i = document.createElement('input'); i.type = 'file'; if (accept) i.accept = accept; if (multi) i.multiple = true; if (folder) i.webkitdirectory = true;
      i.style.display = 'none'; document.body.append(i);
      i.addEventListener('change', () => { res([...i.files]); i.remove(); });
      i.addEventListener('cancel', () => { res([]); i.remove(); });
      i.click();
    });
  }

  // ------------------------------------------------------------ small UI helpers (app.js provides h() and modal())
  function input(value, ph) { const e = h('input', { type: 'text', value: value || '', placeholder: ph || '' }); e.style.width = '100%'; return e; }
  async function askName(title, text, value) {
    const inp = input(value);
    const body = h('div', {}, h('p', {}, text), inp);
    setTimeout(() => { inp.focus(); inp.select(); }, 30);
    const ok = await modal(title, body, [['Cancel', 0], ['Save', 1, 'primary']]);
    return ok ? inp.value.trim().replace(/[\n\r]/g, ' ').slice(0, 60) : null;
  }
  function download(blob, name) {
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  }

  // ------------------------------------------------------------ zip (store-only writer, stored/deflate reader)
  const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  function crc32(u8) { let c = 0xFFFFFFFF; for (let i = 0; i < u8.length; i++) c = CRC[(c ^ u8[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
  function zip(files) {
    const enc = new TextEncoder(), parts = [], cent = []; let off = 0;
    for (const f of files) {
      const name = enc.encode(f.path), data = f.data, crc = crc32(data);
      const lh = new DataView(new ArrayBuffer(30));
      lh.setUint32(0, 0x04034b50, true); lh.setUint16(4, 20, true); lh.setUint16(6, 0x0800, true); lh.setUint32(14, crc, true);
      lh.setUint32(18, data.length, true); lh.setUint32(22, data.length, true); lh.setUint16(26, name.length, true);
      parts.push(new Uint8Array(lh.buffer), name, data);
      const ch = new DataView(new ArrayBuffer(46));
      ch.setUint32(0, 0x02014b50, true); ch.setUint16(4, 20, true); ch.setUint16(6, 20, true); ch.setUint16(8, 0x0800, true); ch.setUint32(16, crc, true);
      ch.setUint32(20, data.length, true); ch.setUint32(24, data.length, true); ch.setUint16(28, name.length, true); ch.setUint32(42, off, true);
      cent.push(new Uint8Array(ch.buffer), name);
      off += 30 + name.length + data.length;
    }
    const csize = cent.reduce((a, p) => a + p.length, 0);
    const end = new DataView(new ArrayBuffer(22));
    end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true); end.setUint32(12, csize, true); end.setUint32(16, off, true);
    return new Blob([...parts, ...cent, new Uint8Array(end.buffer)], { type: 'application/zip' });
  }
  async function unzip(buf) {
    const u8 = new Uint8Array(buf), dv = new DataView(buf); let e = u8.length - 22;
    while (e >= 0 && dv.getUint32(e, true) !== 0x06054b50) e--;
    if (e < 0) throw new Error('That file is not a zip.');
    const n = dv.getUint16(e + 10, true); let p = dv.getUint32(e + 16, true); const out = [];
    const dec = new TextDecoder();
    for (let i = 0; i < n; i++) {
      const method = dv.getUint16(p + 10, true), csz = dv.getUint32(p + 20, true), nl = dv.getUint16(p + 28, true), xl = dv.getUint16(p + 30, true), cl = dv.getUint16(p + 32, true), lo = dv.getUint32(p + 42, true);
      const name = dec.decode(u8.subarray(p + 46, p + 46 + nl)); p += 46 + nl + xl + cl;
      if (name.endsWith('/')) continue;
      const start = lo + 30 + dv.getUint16(lo + 26, true) + dv.getUint16(lo + 28, true);
      let data = u8.slice(start, start + csz);
      if (method === 8) data = new Uint8Array(await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer());
      else if (method !== 0) throw new Error('Unsupported compression in ' + name);
      out.push({ path: name.replace(/\\/g, '/'), data });
    }
    return out;
  }

  // import a list of {path, data} that contains project.json somewhere
  async function importEntries(entries, baseName) {
    const pj = entries.filter(f => /(^|\/)project\.json$/i.test(f.path)).sort((a, b) => a.path.length - b.path.length)[0];
    if (!pj) throw new Error('No project.json found. Pick a project exported from the JANFU Menu Editor (or a project folder made by the desktop editor).');
    const root = pj.path.slice(0, pj.path.length - 'project.json'.length);
    const json = new TextDecoder().decode(pj.data); JSON.parse(json);
    const dir = await uniqueName(baseName || 'Imported project');
    for (const f of entries) {
      if (!f.path.startsWith(root)) continue; const rel = f.path.slice(root.length);
      if (!rel.startsWith('assets/')) continue;
      await put('files', fkey(dir, rel), new Blob([f.data]));
    }
    await saveJson(dir, json);
    return loadByName(dir);
  }

  // ------------------------------------------------------------ PBO packer (no binarising) - same layout as the desktop build
  async function packPBO(files, prefix) {
    const enc = (s) => { const b = new Uint8Array(s.length + 1); for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i) & 255; return b; };
    const u32 = (v) => { const b = new Uint8Array(4); new DataView(b.buffer).setUint32(0, v >>> 0, true); return b; };
    const now = Math.floor(Date.now() / 1000);
    const list = files.map(f => ({ name: f.path.replace(/\//g, '\\'), data: f.data })).sort((a, b) => a.name.toLowerCase() < b.name.toLowerCase() ? -1 : 1);
    const parts = [enc(''), u32(0x56657273), u32(0), u32(0), u32(0), u32(0), enc('prefix'), enc(prefix), enc('')];
    for (const f of list) parts.push(enc(f.name), u32(0), u32(f.data.length), u32(0), u32(now), u32(f.data.length));
    parts.push(enc(''), u32(0), u32(0), u32(0), u32(0), u32(0));
    for (const f of list) parts.push(f.data);
    const body = new Uint8Array(await new Blob(parts).arrayBuffer());
    const sha = new Uint8Array(await crypto.subtle.digest('SHA-1', body));
    return new Blob([body, new Uint8Array([0]), sha], { type: 'application/octet-stream' });
  }

  // ------------------------------------------------------------ the @JANTAC Core addons folder
  async function child(dirH, name) {
    const want = name.toLowerCase();
    for await (const [n, hd] of dirH.entries()) if (hd.kind === 'directory' && n.toLowerCase() === want) return hd;
    return null;
  }
  async function findJantac(dirH) {
    // a folder whose name mentions JANTAC Core, one level down (handles "@JANTAC Core", "@JANTAC_Core", ...)
    for await (const [n, hd] of dirH.entries()) if (hd.kind === 'directory' && /jantac.?core/i.test(n)) return hd;
    return null;
  }
  // Accepts the Arma 3 folder, !Workshop, @JANTAC Core or its addons folder, and returns the addons folder.
  async function resolveAddons(picked) {
    if (picked.name.toLowerCase() === 'addons') return picked;
    let a = await child(picked, 'addons'); if (a && /jantac/i.test(picked.name)) return a;
    let mod = await findJantac(picked);
    if (!mod) { const ws = await child(picked, '!Workshop'); if (ws) mod = await findJantac(ws); }
    if (mod) { a = await child(mod, 'addons'); if (a) return a; }
    return a; // an addons folder inside something else: allow, the check below reports what's in it
  }
  async function hasFile(dirH, name) {
    const want = name.toLowerCase();
    for await (const [n, hd] of dirH.entries()) if (hd.kind === 'file' && n.toLowerCase() === want) return n;
    return null;
  }
  async function outHandle() { try { return await get('handles', 'outDir'); } catch (e) { return null; } }

  async function chooseAddons(prefix) {
    if (!canPickFolder) throw new Error('This browser cannot save into folders. Build will download the PBO instead (Chrome or Edge can save it straight into the mod).');
    let picked;
    try { picked = await window.showDirectoryPicker({ id: 'jantac-addons', mode: 'readwrite', startIn: (await outHandle()) || 'documents' }); }
    catch (e) {
      if (e.name === 'AbortError') return null;
      throw new Error('The browser would not open that folder (' + e.message + '). If Arma is under Program Files, Chrome protects it: leave the folder unset and Build will download the PBO for you to copy in.');
    }
    const addons = await resolveAddons(picked);
    if (!addons) throw new Error(`Couldn't find an addons folder for @JANTAC Core inside "${picked.name}". Pick the @JANTAC Core folder or its addons folder.`);
    const pbo = await hasFile(addons, prefix.toLowerCase() + '.pbo');
    await put('handles', 'outDir', addons);
    const label = (addons === picked ? '' : picked.name + ' › … › ') + addons.name;
    return { label: (picked.name.toLowerCase() === 'addons' ? 'addons' : label), found: !!pbo, pboName: pbo };
  }

  // ------------------------------------------------------------ the api app.js calls (same names as the desktop preload)
  window.api = {
    web: true, canPickFolder, typicalPath: TYPICAL_PATH,
    url,
    async defaultProject() {
      try { navigator.storage && navigator.storage.persist && navigator.storage.persist(); } catch (e) { }
      const last = localStorage.getItem('janfu.lastProject');
      if (last && await get('projects', last)) return loadByName(last);
      if (!await get('projects', DEFAULT_NAME)) await saveJson(DEFAULT_NAME, await defaultsJson());
      return loadByName(DEFAULT_NAME);
    },
    async resetProject() { const dir = await uniqueName(DEFAULT_NAME); await saveJson(dir, await defaultsJson()); return loadByName(dir); },
    async openProject() {
      const list = [];
      for (const k of await keys('projects')) { const r = await get('projects', k); list.push({ name: k, updated: r.updated || 0 }); }
      list.sort((a, b) => b.updated - a.updated);
      let choice = null;
      const body = h('div', { class: 'projlist' });
      const done = (v) => { choice = v; document.querySelector('#mBtns button').click(); };
      for (const p of list) {
        body.append(h('div', { class: 'projrow' + (p.name === current ? ' cur' : '') },
          h('button', { class: 'pname', onclick: () => done({ open: p.name }) }, p.name),
          h('span', { class: 'hint' }, p.updated ? new Date(p.updated).toLocaleString() : ''),
          p.name === current ? h('span', { class: 'badge' }, 'open') : h('button', { class: 'small danger', title: 'Delete this project', onclick: () => done({ del: p.name }) }, '✕')));
      }
      body.append(h('div', { class: 'inl', style: { display: 'flex', gap: '8px', marginTop: '14px', flexWrap: 'wrap' } },
        h('button', { onclick: () => done({ zip: 1 }) }, 'Import project (.zip)…'),
        h('button', { onclick: () => done({ folder: 1 }) }, 'Import desktop-editor folder…')),
        h('div', { class: 'hint', style: { marginTop: '6px' } }, 'Projects are saved in this browser. Use Export to back one up or hand it to someone else.'));
      await modal('Open a project', body, [['Close', 0]]);
      if (!choice) return null;
      if (choice.open) return loadByName(choice.open);
      if (choice.del) {
        if (!await modal('Delete "' + choice.del + '"?', 'Its settings and any images or music you added to it are removed from this browser. This can\'t be undone. Export it first if you might want it back.', [['Cancel', 0], ['Delete', 1, 'primary']])) return null;
        for (const rel of await projectFiles(choice.del)) await del('files', fkey(choice.del, rel));
        await del('projects', choice.del); toast('Deleted ' + choice.del); return null;
      }
      if (choice.zip) {
        const [f] = await chooseFiles({ accept: '.zip,application/zip' }); if (!f) return null;
        return importEntries(await unzip(await f.arrayBuffer()), f.name.replace(/\.zip$/i, ''));
      }
      if (choice.folder) {
        const fs = await chooseFiles({ folder: true }); if (!fs.length) return null;
        const entries = []; for (const f of fs) entries.push({ path: f.webkitRelativePath.replace(/\\/g, '/'), data: new Uint8Array(await f.arrayBuffer()) });
        return importEntries(entries, (fs[0].webkitRelativePath || 'Imported').split('/')[0]);
      }
      return null;
    },
    async saveProjectAs(json) {
      const name = await askName('Save as a new project', 'Name for the copy. The project you have open now stays as it is.', (current || DEFAULT_NAME) + ' copy');
      if (!name) return null;
      const dir = await uniqueName(name);
      await copyFiles(current, dir); await saveJson(dir, json); await mountProject(dir);
      return dir;
    },
    async exportProject(json) {
      const files = [{ path: 'project.json', data: new TextEncoder().encode(json) }];
      for (const rel of await projectFiles(current)) files.push({ path: rel, data: await readAsset(current, rel) });
      download(zip(files), (current || 'project').replace(/[^\w\- ]+/g, '_') + '.zip');
    },
    saveProject: (dir, json) => saveJson(dir, json),
    async importAsset(dir, src, sub) {
      const f = picked.get(src); if (!f) throw new Error('That file is no longer available. Pick it again.');
      const m = /\.[^.]+$/.exec(f.name), ext = m ? m[0].toLowerCase() : '';
      const base = f.name.slice(0, f.name.length - ext.length).replace(/[^A-Za-z0-9_-]+/g, '_').slice(0, 40) || 'file';
      const have = new Set(await projectFiles(dir));
      let name = base + ext, i = 1; while (have.has(`assets/${sub}/${name}`)) name = `${base}_${++i}${ext}`;
      const rel = `assets/${sub}/${name}`; await writeFile(dir, rel, f); return rel;
    },
    async writeAsset(dir, rel, bytes) { await writeFile(dir, rel, bytes); return rel; },
    readAsset,
    async removeAsset(dir, rel) { await del('files', fkey(dir, rel)); if (urls[rel]) { URL.revokeObjectURL(urls[rel]); delete urls[rel]; } return true; },
    async readFile(p) { const f = picked.get(p); if (!f) throw new Error('That file is no longer available. Pick it again.'); return new Uint8Array(await f.arrayBuffer()); },
    async pickFiles(opts) {
      const accept = (opts.filters || []).flatMap(f => f.extensions.map(e => '.' + e)).join(',');
      return (await chooseFiles({ accept, multi: opts.multi })).map(register);
    },
    pathOfDropped: register,
    async guessPaths() { return { addons: '', docs: '' }; },
    async showInFolder() { return true; },
    async openUrl(u) { if (/^https?:\/\//.test(u)) window.open(u, '_blank', 'noopener'); return true; },

    // build output
    chooseAddons,
    async forgetAddons() { await del('handles', 'outDir'); },
    async outputLabel() { const hd = await outHandle(); return hd ? hd.name : ''; },
    // Call straight from the click, before the slow part, so the browser still counts it as the user's action.
    async prepareOutput() {
      const hd = await outHandle(); if (!hd) return { mode: 'download' };
      try {
        let p = await hd.queryPermission({ mode: 'readwrite' });
        if (p !== 'granted') p = await hd.requestPermission({ mode: 'readwrite' });
        return p === 'granted' ? { mode: 'folder', handle: hd } : { mode: 'download', note: 'No permission to write to the addons folder, so the PBO is downloaded instead.' };
      } catch (e) { return { mode: 'download', note: 'Could not open the saved addons folder (' + e.message + '). The PBO is downloaded instead.' }; }
    },
    async build({ files, prefix, backup, exportZip, output }) {
      const res = { log: [] };
      const pbo = await packPBO(files, prefix);
      const fileName = prefix.toLowerCase() + '.pbo';
      const mb = (pbo.size / 1048576).toFixed(1);
      if (output && output.note) res.log.push(output.note);
      if (output && output.mode === 'folder') {
        const dirH = output.handle;
        const existing = await hasFile(dirH, fileName);
        const finalName = existing || fileName;
        if (existing && backup) {
          const old = await (await dirH.getFileHandle(existing)).getFile();
          const w = await (await dirH.getFileHandle(existing + '.bak', { create: true })).createWritable(); await w.write(old); await w.close();
          res.log.push('Backed up the old PBO to ' + existing + '.bak');
        }
        const w = await (await dirH.getFileHandle(finalName, { create: true })).createWritable(); await w.write(pbo); await w.close();
        res.pbo = finalName; res.log.push(`Packed ${files.length} files into ${dirH.name}\\${finalName} (${mb} MB)`);
        const signs = []; for await (const [n] of dirH.entries()) if (n.toLowerCase().startsWith(finalName.toLowerCase() + '.') && n.toLowerCase().endsWith('.bisign')) signs.push(n);
        if (signs.length) res.log.push('Warning: ' + signs.join(', ') + ' no longer matches the new PBO. Re-sign it if your server checks signatures.');
      } else {
        download(pbo, fileName);
        res.pbo = fileName; res.log.push(`Packed ${files.length} files into ${fileName} (${mb} MB) and downloaded it.`);
        res.log.push('Copy it into ' + TYPICAL_PATH + ' (or wherever your @JANTAC Core is), replacing the old one. Re-sign it if your server checks signatures.');
      }
      if (exportZip) { download(zip(files.map(f => ({ path: prefix + '/' + f.path, data: f.data }))), prefix + '_unpacked.zip'); res.log.push('Downloaded the unpacked addon as ' + prefix + '_unpacked.zip'); }
      return res;
    }
  };
})();
