// Background-image work off the UI thread: crop to 16:9, grade, resize.
importScripts('core.js' + self.location.search);
self.onmessage = (e) => {
  const { id, rgba, w, h, opts } = e.data;
  try {
    // same order as the approved set: grade the whole shot, then crop to 16:9, then size for Arma
    const px = opts.grade ? Core.grade(rgba, w, h, opts.lift || 0) : rgba;
    const c = Core.crop169(w, h, opts.ox, opts.oy);
    const out = Core.resample(px, w, h, c.x, c.y, c.w, c.h, opts.outW, opts.outH);
    self.postMessage({ id, rgba: out, w: opts.outW, h: opts.outH }, [out.buffer]);
  } catch (err) { self.postMessage({ id, error: String(err && err.message || err) }); }
};
