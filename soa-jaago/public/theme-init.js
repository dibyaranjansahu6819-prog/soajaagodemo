/* SOA JAAGO — applies the saved / system theme before the first paint (no light flash).
 * Mirrors next-themes' own init (attribute "class", storage key "jaago_theme", default "system").
 * Served as a same-origin file so a future CSP needs only script-src 'self' — no inline script or nonce. */
(function () {
  var d = document.documentElement;
  var t = 'system';
  try {
    t = localStorage.getItem('jaago_theme') || 'system';
  } catch {
    /* storage blocked — fall back to the system preference */
  }
  if (t !== 'light' && t !== 'dark') {
    t = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }
  d.classList.remove('light', 'dark');
  d.classList.add(t);
  d.style.colorScheme = t;
})();
