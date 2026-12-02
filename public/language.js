(() => {
  'use strict';
  const preference = 'rs_language';
  const lang = document.documentElement.lang === 'en' ? 'en' : 'ru';
  const path = location.pathname;
  // Only a new visit to the entry points uses the saved preference; explicit
  // localized deep links are never redirected and remain shareable.
  try {
    const saved = localStorage.getItem(preference);
    const sameOrigin = document.referrer && new URL(document.referrer).origin === location.origin;
    if (saved === 'en' && lang === 'ru' && !sameOrigin && (path === '/' || path === '/play/')) {
      location.replace('/en' + path + location.search + location.hash);
      return;
    }
  } catch { /* storage may be unavailable */ }
  for (const link of document.querySelectorAll('a[data-rs-language]')) {
    link.href += location.search + location.hash;
    link.addEventListener('click', event => {
      if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || event.button !== 0) return;
      const game = window.__RS_GAME__;
      if (game && !game.scene.isActive('Menu') && !game.scene.isActive('Boot')) {
        const message = lang === 'en'
          ? 'Changing the language will restart the game and end your current run. Continue?'
          : 'При смене языка игра перезапустится, а текущая попытка завершится. Продолжить?';
        if (!window.confirm(message)) { event.preventDefault(); return; }
      }
      try { localStorage.setItem(preference, link.dataset.rsLanguage); } catch { /* optional */ }
    });
  }
})();
