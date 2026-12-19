// JANFU Menu Editor - core image code (works in the browser and in Node for testing)
// PAA read/write (DXT1/DXT5, LZO), the JANFU background grade, 16:9 crop/resize helpers.
(function (root) {
  'use strict';

  // ---------------------------------------------------------------- LZO1X decompress
  function lzo1xDecompress(src, start, outLen) {
    const out = new Uint8Array(outLen);
    let ip = start, op = 0, t = 0, mPos = 0, state;
    const LOOP = 0, FIRST_LIT = 1, MATCH = 2, COPY_MATCH = 3, MATCH_DONE = 4, MATCH_NEXT = 5, EOF = 6;
    t = src[ip];
    if (t > 17) {
      ip++; t -= 17;
      if (t < 4) state = MATCH_NEXT;
      else { for (let i = 0; i < t; i++) out[op++] = src[ip++]; state = FIRST_LIT; }
    } else state = LOOP;
    let guard = 0;
    while (state !== EOF) {
      if (++guard > 1e9) throw new Error('LZO: runaway');
      switch (state) {
        case LOOP:
          t = src[ip++];
          if (t >= 16) { state = MATCH; break; }
          if (t === 0) { while (src[ip] === 0) { t += 255; ip++; } t += 15 + src[ip++]; }
          for (let i = 0; i < t + 3; i++) out[op++] = src[ip++];
          state = FIRST_LIT; break;
        case FIRST_LIT:
          t = src[ip++];
          if (t >= 16) { state = MATCH; break; }
          mPos = op - (1 + 0x0800) - (t >> 2) - (src[ip++] << 2);
          out[op++] = out[mPos++]; out[op++] = out[mPos++]; out[op++] = out[mPos++];
          state = MATCH_DONE; break;
        case MATCH:
          if (t >= 64) {
            mPos = op - 1 - ((t >> 2) & 7) - (src[ip++] << 3);
            t = (t >> 5) - 1; state = COPY_MATCH;
          } else if (t >= 32) {
            t &= 31;
            if (t === 0) { while (src[ip] === 0) { t += 255; ip++; } t += 31 + src[ip++]; }
            mPos = op - 1 - ((src[ip] | (src[ip + 1] << 8)) >> 2); ip += 2;
            state = COPY_MATCH;
          } else if (t >= 16) {
            mPos = op - ((t & 8) << 11);
            t &= 7;
            if (t === 0) { while (src[ip] === 0) { t += 255; ip++; } t += 7 + src[ip++]; }
            mPos -= (src[ip] | (src[ip + 1] << 8)) >> 2; ip += 2;
            if (mPos === op) { state = EOF; break; }
            mPos -= 0x4000; state = COPY_MATCH;
          } else {
            mPos = op - 1 - (t >> 2) - (src[ip++] << 2);
            out[op++] = out[mPos++]; out[op++] = out[mPos++];
            state = MATCH_DONE;
          }
          break;
        case COPY_MATCH:
          for (let i = 0; i < t + 2; i++) out[op++] = out[mPos++];
          state = MATCH_DONE; break;
        case MATCH_DONE:
          t = src[ip - 2] & 3;
          state = t === 0 ? LOOP : MATCH_NEXT; break;
        case MATCH_NEXT:
          for (let i = 0; i < t; i++) out[op++] = src[ip++];
          t = src[ip++]; state = MATCH; break;
      }
    }
    return out;
  }

  // ---------------------------------------------------------------- DXT decode
  function c565(v) { return [((v >> 11) & 31) * 255 / 31 | 0, ((v >> 5) & 63) * 255 / 63 | 0, (v & 31) * 255 / 31 | 0]; }
  function decodeDXT(buf, w, h, dxt5) {
    const out = new Uint8ClampedArray(w * h * 4);
    const bw = Math.max(1, w >> 2), bh = Math.max(1, h >> 2), bs = dxt5 ? 16 : 8;
    for (let by = 0; by < bh; by++) for (let bx = 0; bx < bw; bx++) {
      const o = (by * bw + bx) * bs;
      let alphas = null, abits = 0n;
      if (dxt5) {
        const a0 = buf[o], a1 = buf[o + 1];
        alphas = [a0, a1];
        if (a0 > a1) for (let i = 1; i < 7; i++) alphas.push(((7 - i) * a0 + i * a1) / 7 | 0);
        else { for (let i = 1; i < 5; i++) alphas.push(((5 - i) * a0 + i * a1) / 5 | 0); alphas.push(0, 255); }
        for (let i = 5; i >= 0; i--) abits = (abits << 8n) | BigInt(buf[o + 2 + i]);
      }
      const co = o + (dxt5 ? 8 : 0);
      const v0 = buf[co] | (buf[co + 1] << 8), v1 = buf[co + 2] | (buf[co + 3] << 8);
      const p0 = c565(v0), p1 = c565(v1);
      let cols;
      if (v0 > v1 || dxt5) cols = [p0, p1, p0.map((v, k) => (2 * v + p1[k]) / 3 | 0), p0.map((v, k) => (v + 2 * p1[k]) / 3 | 0)];
      else cols = [p0, p1, p0.map((v, k) => (v + p1[k]) / 2 | 0), null];
      const ci = (buf[co + 4] | (buf[co + 5] << 8) | (buf[co + 6] << 16)) + buf[co + 7] * 16777216;
      for (let k = 0; k < 16; k++) {
        const x = bx * 4 + (k & 3), y = by * 4 + (k >> 2);
        if (x >= w || y >= h) continue;
        const idx = Math.floor(ci / Math.pow(4, k)) & 3;
        const c = cols[idx], p = (y * w + x) * 4;
        if (c) { out[p] = c[0]; out[p + 1] = c[1]; out[p + 2] = c[2]; out[p + 3] = 255; }
        else { out[p + 3] = 0; }
        if (dxt5) out[p + 3] = alphas[Number((abits >> BigInt(3 * k)) & 7n)];
      }
    }
    return out;
  }

  function readPAA(bytes) {
    const d = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
    const type = d[0] | (d[1] << 8);
    let i = 2;
    const tag = (j) => String.fromCharCode(d[j], d[j + 1], d[j + 2], d[j + 3]);
    while (tag(i) === 'GGAT') { const len = d[i + 8] | (d[i + 9] << 8) | (d[i + 10] << 16) | (d[i + 11] << 24); i += 12 + len; }
    const pal = d[i] | (d[i + 1] << 8); i += 2 + pal * 3;
    let w = d[i] | (d[i + 1] << 8), h = d[i + 2] | (d[i + 3] << 8);
    const size = d[i + 4] | (d[i + 5] << 8) | (d[i + 6] << 16);
    const data = i + 7;
    const lzo = (w & 0x8000) !== 0; w &= 0x7fff;
    if (type === 0xff05 || type === 0xff01) {
      const dxt5 = type === 0xff05;
      const need = dxt5 ? w * h : w * h / 2;
      let raw = lzo || size < need ? lzo1xDecompress(d, data, need) : d.subarray(data, data + need);
      return { w, h, rgba: decodeDXT(raw, w, h, dxt5) };
    }
    if (type === 0x8888) {
      let raw = size < w * h * 4 ? lzo1xDecompress(d, data, w * h * 4) : d.subarray(data, data + w * h * 4);
      const out = new Uint8ClampedArray(w * h * 4);
      for (let p = 0; p < w * h; p++) { out[p * 4] = raw[p * 4 + 2]; out[p * 4 + 1] = raw[p * 4 + 1]; out[p * 4 + 2] = raw[p * 4]; out[p * 4 + 3] = raw[p * 4 + 3]; }
      return { w, h, rgba: out };
    }
    throw new Error('Unsupported PAA type 0x' + type.toString(16));
  }

  // ---------------------------------------------------------------- DXT5 encode + PAA write
  function to565(r, g, b) { return ((r >> 3) << 11) | ((g >> 2) << 5) | (b >> 3); }
  function encodeDXT5(rgba, w, h) {
    const bw = w >> 2, bh = h >> 2, out = new Uint8Array(bw * bh * 16);
    const px = new Array(16);
    for (let by = 0; by < bh; by++) for (let bx = 0; bx < bw; bx++) {
      const o = (by * bw + bx) * 16;
      let a0 = 0, a1 = 255, rmx = -1, gmx = -1, bmx = -1, rmn = 999, gmn = 999, bmn = 999, any = false;
      for (let k = 0; k < 16; k++) {
        const p = ((by * 4 + (k >> 2)) * w + bx * 4 + (k & 3)) * 4;
        const r = rgba[p], g = rgba[p + 1], b = rgba[p + 2], a = rgba[p + 3];
        px[k] = [r, g, b, a];
        if (a > a0) a0 = a; if (a < a1) a1 = a;
        if (a > 8) { any = true; if (r + g + b > rmx + gmx + bmx) { rmx = r; gmx = g; bmx = b; } if (r + g + b < rmn + gmn + bmn) { rmn = r; gmn = g; bmn = b; } }
      }
      // alpha
      const ap = [a0, a1]; for (let i = 1; i < 7; i++) ap.push(((7 - i) * a0 + i * a1) / 7 | 0);
      let abits = 0n;
      for (let k = 0; k < 16; k++) {
        let best = 0, bd = 1e9;
        for (let j = 0; j < 8; j++) { const dd = Math.abs(px[k][3] - ap[j]); if (dd < bd) { bd = dd; best = j; } }
        abits |= BigInt(best) << BigInt(3 * k);
      }
      out[o] = a0; out[o + 1] = a1;
      for (let j = 0; j < 6; j++) out[o + 2 + j] = Number((abits >> BigInt(8 * j)) & 255n);
      // colour: endpoints from the brightest/darkest visible pixels
      if (!any) { rmx = gmx = bmx = rmn = gmn = bmn = 0; }
      let c0 = to565(rmx, gmx, bmx), c1 = to565(rmn, gmn, bmn);
      if (c0 < c1) { const t = c0; c0 = c1; c1 = t; }
      const p0 = c565(c0), p1 = c565(c1);
      const cp = [p0, p1, p0.map((v, k) => (2 * v + p1[k]) / 3 | 0), p0.map((v, k) => (v + 2 * p1[k]) / 3 | 0)];
      let cb = 0;
      if (c0 !== c1) for (let k = 0; k < 16; k++) {
        let best = 0, bd = 1e9;
        for (let j = 0; j < 4; j++) { const dr = px[k][0] - cp[j][0], dg = px[k][1] - cp[j][1], db = px[k][2] - cp[j][2]; const dd = dr * dr + dg * dg + db * db; if (dd < bd) { bd = dd; best = j; } }
        cb += best * Math.pow(4, k);
      }
      out[o + 8] = c0 & 255; out[o + 9] = c0 >> 8; out[o + 10] = c1 & 255; out[o + 11] = c1 >> 8;
      out[o + 12] = cb & 255; out[o + 13] = (cb >>> 8) & 255; out[o + 14] = (cb >>> 16) & 255; out[o + 15] = Math.floor(cb / 16777216) & 255;
    }
    return out;
  }
  // Fill colour of transparent pixels from visible neighbours so mipmaps don't grow dark halos.
  function bleed(rgba, w, h) {
    const out = new Uint8ClampedArray(rgba);
    const has = new Uint8Array(w * h);
    for (let p = 0; p < w * h; p++) has[p] = rgba[p * 4 + 3] >= 16 ? 1 : 0;
    for (let pass = 0; pass < 24; pass++) {
      const add = [];
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const p = y * w + x; if (has[p]) continue;
        let r = 0, g = 0, b = 0, n = 0;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
          const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue;
          const q = yy * w + xx; if (!has[q]) continue;
          r += out[q * 4]; g += out[q * 4 + 1]; b += out[q * 4 + 2]; n++;
        }
        if (n) add.push([p, r / n, g / n, b / n]);
      }
      if (!add.length) break;
      for (const [p, r, g, b] of add) { out[p * 4] = r; out[p * 4 + 1] = g; out[p * 4 + 2] = b; has[p] = 1; }
    }
    return out;
  }
  function halve(rgba, w, h) {
    const nw = Math.max(1, w >> 1), nh = Math.max(1, h >> 1), out = new Uint8ClampedArray(nw * nh * 4);
    for (let y = 0; y < nh; y++) for (let x = 0; x < nw; x++) {
      let r = 0, g = 0, b = 0, a = 0, wa = 0;
      for (let dy = 0; dy < 2; dy++) for (let dx = 0; dx < 2; dx++) {
        const p = (Math.min(h - 1, y * 2 + dy) * w + Math.min(w - 1, x * 2 + dx)) * 4;
        const al = rgba[p + 3] + 1;
        r += rgba[p] * al; g += rgba[p + 1] * al; b += rgba[p + 2] * al; a += rgba[p + 3]; wa += al;
      }
      const q = (y * nw + x) * 4;
      out[q] = r / wa; out[q + 1] = g / wa; out[q + 2] = b / wa; out[q + 3] = a / 4;
    }
    return out;
  }
  function writePAA(rgba, w, h) {
    if ((w & (w - 1)) || (h & (h - 1)) || w < 4 || h < 4) throw new Error('PAA size must be a power of two (got ' + w + 'x' + h + ')');
    const mips = [];
    let cur = rgba, cw = w, ch = h;
    while (true) {
      mips.push([cw, ch, encodeDXT5(bleed(cur, cw, ch), cw, ch)]);
      if (Math.min(cw, ch) <= 4) break;
      cur = halve(cur, cw, ch); cw >>= 1; ch >>= 1;
    }
    let sr = 0, sg = 0, sb = 0, sa = 0; const n = w * h;
    for (let p = 0; p < n; p++) { sr += rgba[p * 4]; sg += rgba[p * 4 + 1]; sb += rgba[p * 4 + 2]; sa += rgba[p * 4 + 3]; }
    const u32 = (v) => [v & 255, (v >>> 8) & 255, (v >>> 16) & 255, (v >>> 24) & 255];
    const tagg = (name, data) => [...'GGAT'].map(c => c.charCodeAt(0)).concat([...name].map(c => c.charCodeAt(0)), u32(data.length), data);
    const head = [0x05, 0xff]
      .concat(tagg('CGVA', [sb / n | 0, sg / n | 0, sr / n | 0, sa / n | 0]))
      .concat(tagg('CXAM', [255, 255, 255, 255]))
      .concat(tagg('GALF', u32(1)));
    const offsLen = 12 + 64;
    let pos = head.length + offsLen + 2;
    const offs = [];
    for (const [mw, mh, data] of mips) { offs.push(pos); pos += 7 + data.length; }
    while (offs.length < 16) offs.push(0);
    const total = pos + 6;
    const out = new Uint8Array(total);
    let o = 0;
    out.set(head, o); o += head.length;
    out.set(tagg('SFFO', offs.flatMap(u32)), o); o += offsLen;
    out[o++] = 0; out[o++] = 0;
    for (const [mw, mh, data] of mips) {
      out[o++] = mw & 255; out[o++] = mw >> 8; out[o++] = mh & 255; out[o++] = mh >> 8;
      out[o++] = data.length & 255; out[o++] = (data.length >> 8) & 255; out[o++] = (data.length >> 16) & 255;
      out.set(data, o); o += data.length;
    }
    return out;
  }

  // ---------------------------------------------------------------- resize / crop
  // Bilinear-ish area resample (good enough for photos; uses box filter when shrinking).
  function resample(rgba, sw, sh, sx, sy, cw, chh, dw, dh) {
    const out = new Uint8ClampedArray(dw * dh * 4);
    const fx = cw / dw, fy = chh / dh;
    for (let y = 0; y < dh; y++) {
      const y0 = sy + y * fy, y1 = y0 + fy;
      for (let x = 0; x < dw; x++) {
        const x0 = sx + x * fx, x1 = x0 + fx;
        let r = 0, g = 0, b = 0, a = 0, wt = 0;
        if (fx <= 1 && fy <= 1) {
          // upscale: bilinear
          const cx = Math.min(sw - 1, Math.max(0, (x0 + x1) / 2 - 0.5)), cy = Math.min(sh - 1, Math.max(0, (y0 + y1) / 2 - 0.5));
          const ix = Math.floor(cx), iy = Math.floor(cy), ax = cx - ix, ay = cy - iy;
          const ix2 = Math.min(sw - 1, ix + 1), iy2 = Math.min(sh - 1, iy + 1);
          const P = (xx, yy) => (yy * sw + xx) * 4;
          for (let c = 0; c < 4; c++) {
            const v = rgba[P(ix, iy) + c] * (1 - ax) * (1 - ay) + rgba[P(ix2, iy) + c] * ax * (1 - ay) + rgba[P(ix, iy2) + c] * (1 - ax) * ay + rgba[P(ix2, iy2) + c] * ax * ay;
            out[(y * dw + x) * 4 + c] = v;
          }
          continue;
        }
        for (let yy = Math.floor(y0); yy < Math.ceil(y1); yy++) {
          const wy = Math.min(y1, yy + 1) - Math.max(y0, yy); if (wy <= 0) continue;
          const yc = Math.min(sh - 1, Math.max(0, yy));
          for (let xx = Math.floor(x0); xx < Math.ceil(x1); xx++) {
            const wx = Math.min(x1, xx + 1) - Math.max(x0, xx); if (wx <= 0) continue;
            const p = (yc * sw + Math.min(sw - 1, Math.max(0, xx))) * 4, ww = wx * wy;
            r += rgba[p] * ww; g += rgba[p + 1] * ww; b += rgba[p + 2] * ww; a += rgba[p + 3] * ww; wt += ww;
          }
        }
        const q = (y * dw + x) * 4;
        out[q] = r / wt; out[q + 1] = g / wt; out[q + 2] = b / wt; out[q + 3] = a / wt;
      }
    }
    return out;
  }
  // 16:9 crop box. ox/oy in 0..1 slide the crop along the free axis (0.5 = centred).
  function crop169(w, h, ox, oy) {
    let cw = Math.min(w, Math.round(h * 16 / 9)), ch = Math.min(h, Math.round(cw * 9 / 16));
    const x = Math.round((w - cw) * (ox == null ? 0.5 : ox)), y = Math.round((h - ch) * (oy == null ? 0.5 : oy));
    return { x, y, w: cw, h: ch };
  }

  // ---------------------------------------------------------------- JANFU grade
  // Same steps and numbers as the approved batch (see project doc "Menu background image rule").
  function srgbToLin(c) { c /= 255; return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); }
  function linToSrgb(c) { c = c <= 0.0031308 ? 12.92 * c : 1.055 * Math.pow(c, 1 / 2.4) - 0.055; return Math.max(0, Math.min(255, Math.round(c * 255))); }
  const LUT_LIN = new Float32Array(256); for (let i = 0; i < 256; i++) LUT_LIN[i] = srgbToLin(i);
  function fLab(t) { return t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116; }
  function fInv(t) { return t > 0.206893 ? t * t * t : (t - 16 / 116) / 7.787; }
  const Xn = 0.950456, Zn = 1.088754;

  function clahe(L, w, h, clip, tiles) {
    const tw = Math.ceil(w / tiles), th = Math.ceil(h / tiles), area = tw * th;
    const limit = Math.max(1, Math.floor(clip * area / 256));
    const luts = [];
    for (let ty = 0; ty < tiles; ty++) for (let tx = 0; tx < tiles; tx++) {
      const hist = new Int32Array(256);
      for (let y = ty * th; y < (ty + 1) * th; y++) {
        let yy = y < h ? y : 2 * h - 2 - y;           // reflect padding
        for (let x = tx * tw; x < (tx + 1) * tw; x++) { let xx = x < w ? x : 2 * w - 2 - x; hist[L[yy * w + xx]]++; }
      }
      let excess = 0;
      for (let i = 0; i < 256; i++) if (hist[i] > limit) { excess += hist[i] - limit; hist[i] = limit; }
      const batch = Math.floor(excess / 256), resid = excess - batch * 256;
      for (let i = 0; i < 256; i++) hist[i] += batch;
      if (resid) { const step = Math.max(1, Math.floor(256 / resid)); for (let i = 0, r = resid; i < 256 && r > 0; i += step, r--) hist[i]++; }
      const lut = new Uint8Array(256); let sum = 0; const scale = 255 / area;
      for (let i = 0; i < 256; i++) { sum += hist[i]; lut[i] = Math.min(255, Math.round(sum * scale)); }
      luts.push(lut);
    }
    const out = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) {
      const fy = y / th - 0.5; let y1 = Math.floor(fy), y2 = y1 + 1; const ay = fy - y1;
      y1 = Math.max(0, y1); y2 = Math.min(tiles - 1, y2);
      for (let x = 0; x < w; x++) {
        const fx = x / tw - 0.5; let x1 = Math.floor(fx), x2 = x1 + 1; const ax = fx - x1;
        x1 = Math.max(0, x1); x2 = Math.min(tiles - 1, x2);
        const v = L[y * w + x];
        const r = (luts[y1 * tiles + x1][v] * (1 - ax) + luts[y1 * tiles + x2][v] * ax) * (1 - ay) +
                  (luts[y2 * tiles + x1][v] * (1 - ax) + luts[y2 * tiles + x2][v] * ax) * ay;
        out[y * w + x] = Math.round(r);
      }
    }
    return out;
  }
  function gaussBlur(src, w, h, sigma) {
    const ks = Math.round(sigma * 8 + 1) | 1, r = ks >> 1, k = new Float32Array(ks);
    let s = 0; for (let i = 0; i < ks; i++) { k[i] = Math.exp(-((i - r) ** 2) / (2 * sigma * sigma)); s += k[i]; }
    for (let i = 0; i < ks; i++) k[i] /= s;
    const tmp = new Float32Array(src.length), out = new Float32Array(src.length);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) for (let c = 0; c < 3; c++) {
      let a = 0; for (let i = -r; i <= r; i++) { let xx = x + i; xx = xx < 0 ? -xx : xx >= w ? 2 * w - 2 - xx : xx; a += src[(y * w + xx) * 3 + c] * k[i + r]; }
      tmp[(y * w + x) * 3 + c] = a;
    }
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) for (let c = 0; c < 3; c++) {
      let a = 0; for (let i = -r; i <= r; i++) { let yy = y + i; yy = yy < 0 ? -yy : yy >= h ? 2 * h - 2 - yy : yy; a += tmp[(yy * w + x) * 3 + c] * k[i + r]; }
      out[(y * w + x) * 3 + c] = a;
    }
    return out;
  }
  function mulberry32(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

  // rgba: Uint8ClampedArray RGBA. Returns a new RGBA array.
  function grade(rgba, w, h, lift) {
    const n = w * h;
    // 0. lift very dark shots
    const base = new Uint8Array(n * 3);
    for (let p = 0; p < n; p++) for (let c = 0; c < 3; c++) {
      let v = rgba[p * 4 + c] / 255;
      if (lift) v = Math.pow(v, 1 - lift);
      base[p * 3 + c] = Math.round(v * 255);
    }
    // 1. local contrast: CLAHE on Lab L (8-bit), blended 45/55
    const L = new Uint8Array(n), A = new Float32Array(n), B = new Float32Array(n);
    for (let p = 0; p < n; p++) {
      const r = LUT_LIN[base[p * 3]], g = LUT_LIN[base[p * 3 + 1]], b = LUT_LIN[base[p * 3 + 2]];
      const X = (0.412453 * r + 0.357580 * g + 0.180423 * b) / Xn, Y = 0.212671 * r + 0.715160 * g + 0.072169 * b, Z = (0.019334 * r + 0.119193 * g + 0.950227 * b) / Zn;
      const fx = fLab(X), fy = fLab(Y), fz = fLab(Z);
      const l = Y > 0.008856 ? 116 * Math.cbrt(Y) - 16 : 903.3 * Y;
      L[p] = Math.max(0, Math.min(255, Math.round(l * 255 / 100)));
      A[p] = 500 * (fx - fy); B[p] = 200 * (fy - fz);
    }
    const L2 = clahe(L, w, h, 1.6, 8);
    const f = new Float32Array(n * 3);
    for (let p = 0; p < n; p++) {
      const l = Math.round(L[p] * 0.45 + L2[p] * 0.55) * 100 / 255;
      const fy = (l + 16) / 116, fx = fy + A[p] / 500, fz = fy - B[p] / 200;
      const X = fInv(fx) * Xn, Y = l > 7.9996 ? fy * fy * fy : l / 903.3, Z = fInv(fz) * Zn;
      const r = 3.240479 * X - 1.53715 * Y - 0.498535 * Z, g = -0.969256 * X + 1.875991 * Y + 0.041556 * Z, b = 0.055648 * X - 0.204043 * Y + 1.057311 * Z;
      f[p * 3] = linToSrgb(r) / 255; f[p * 3 + 1] = linToSrgb(g) / 255; f[p * 3 + 2] = linToSrgb(b) / 255;
    }
    const lum = new Float32Array(n);
    for (let p = 0; p < n; p++) {
      let r = f[p * 3], g = f[p * 3 + 1], b = f[p * 3 + 2];
      // 2. saturation to 82 %
      const gr = 0.299 * r + 0.587 * g + 0.114 * b;
      r = gr + (r - gr) * 0.82; g = gr + (g - gr) * 0.82; b = gr + (b - gr) * 0.82;
      // 3. mild S-curve
      const s = (v) => { v = Math.max(0, Math.min(1, v)); return v + 0.10 * (v - 0.5) * (1 - Math.abs(2 * v - 1)); };
      r = s(r); g = s(g); b = s(b);
      // 4. split tone (cool shadows, warm highlights)
      const lu = Math.max(0, Math.min(1, 0.299 * r + 0.587 * g + 0.114 * b)); lum[p] = lu;
      r += (1 - lu) * -0.008 + lu * 0.010; g += (1 - lu) * 0.004; b += (1 - lu) * 0.012 + lu * -0.010;
      f[p * 3] = r; f[p * 3 + 1] = g; f[p * 3 + 2] = b;
    }
    // 5. sharpen (unsharp, sigma 1.4, amount 0.45)
    const bl = gaussBlur(f, w, h, 1.4);
    // 7. grain field at 1080p scale
    const s = h / 1080, gw = Math.floor(w / s) + 1, gh = Math.floor(h / s) + 1, rnd = mulberry32(7);
    const g0 = new Float32Array(gw * gh);
    for (let i = 0; i < g0.length; i += 2) { const u = Math.max(1e-9, rnd()), v = rnd(); const m = Math.sqrt(-2 * Math.log(u)); g0[i] = m * Math.cos(2 * Math.PI * v) * 0.022; if (i + 1 < g0.length) g0[i + 1] = m * Math.sin(2 * Math.PI * v) * 0.022; }
    const out = new Uint8ClampedArray(n * 4);
    const vn = Math.pow(0.65, 1.6);
    for (let y = 0; y < h; y++) {
      const gy = Math.max(0, Math.min(gh - 1, (y + 0.5) * gh / h - 0.5)), gy1 = Math.floor(gy), gy2 = Math.min(gh - 1, gy1 + 1), ay = gy - gy1;
      for (let x = 0; x < w; x++) {
        const p = y * w + x;
        const gx = Math.max(0, Math.min(gw - 1, (x + 0.5) * gw / w - 0.5)), gx1 = Math.floor(gx), gx2 = Math.min(gw - 1, gx1 + 1), ax = gx - gx1;
        const nz = (g0[gy1 * gw + gx1] * (1 - ax) + g0[gy1 * gw + gx2] * ax) * (1 - ay) + (g0[gy2 * gw + gx1] * (1 - ax) + g0[gy2 * gw + gx2] * ax) * ay;
        // 6. vignette
        const rr = Math.sqrt(((x - w / 2) / (w / 2)) ** 2 + ((y - h / 2) / (h / 2)) ** 2) / Math.SQRT2;
        const vig = 1 - 0.22 * Math.pow(Math.max(0, Math.min(1, rr - 0.35)), 1.6) / vn;
        const gr = nz * (0.6 + 0.4 * (1 - lum[p]));
        for (let c = 0; c < 3; c++) {
          let v = f[p * 3 + c] + 0.45 * (f[p * 3 + c] - bl[p * 3 + c]);
          v = v * vig + gr;
          out[p * 4 + c] = v * 255;
        }
        out[p * 4 + 3] = 255;
      }
    }
    return out;
  }

  const Core = { lzo1xDecompress, readPAA, writePAA, encodeDXT5, decodeDXT, resample, crop169, grade, halve };
  if (typeof module !== 'undefined' && module.exports) module.exports = Core; else root.Core = Core;
})(typeof window !== 'undefined' ? window : globalThis);
