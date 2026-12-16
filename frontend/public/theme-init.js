(function () {
  try {
    var stored = localStorage.getItem('kitvault-theme');
    var dark = stored === 'dark' || (stored !== 'light' && window.matchMedia('(prefers-color-scheme: dark)').matches);
    document.documentElement.classList.toggle('dark', dark);
  } catch (e) {
    /* nessuna preferenza disponibile */
  }
})();
