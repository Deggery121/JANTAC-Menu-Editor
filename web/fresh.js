// Browsers may keep a saved copy of the page for a while after an update. Publishing stamps the page and
// version.txt with the same version (see .github/workflows); if they differ, this page is old, so load the new one.
(async () => {
  const mine = document.documentElement.dataset.version;
  if (!mine || mine === 'dev') return;
  try {
    const r = await fetch('version.txt', { cache: 'no-store' });
    const live = r.ok ? (await r.text()).trim() : '';
    if (!/^\w+$/.test(live) || live === mine || sessionStorage.getItem('reloadedFor') === live) return;
    sessionStorage.setItem('reloadedFor', live);   // once per version, so it can never loop
    await fetch(location.pathname, { cache: 'reload' });
    location.reload();
  } catch (e) { /* offline: keep using the saved copy */ }
})();
