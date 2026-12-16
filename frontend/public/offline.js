// Se il server torna disponibile, prova a ricaricare automaticamente una sola volta.
setTimeout(function () {
  fetch('/api/health', { cache: 'no-store' })
    .then(function (response) {
      if (response.ok) window.location.replace('/');
    })
    .catch(function () {});
}, 8000);
