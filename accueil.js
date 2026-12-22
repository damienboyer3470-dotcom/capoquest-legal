// Capo et le cercle de feu bougent dès l'ouverture. Si le téléphone refuse la lecture automatique
// (mode économie d'énergie...), une image animée, jamais bloquée, prend le relais.
(() => {
  const scene = document.getElementById('scene'), video = scene.querySelector('video');
  let fini = false;
  function relais() {
    if (fini) return;
    fini = true;
    video.remove();
    const anime = new Image();
    anime.alt = '';
    anime.onload = () => { scene.classList.add('relais'); scene.append(anime); };
    anime.src = 'assets/gardien-anime.webp';
  }
  video.muted = true;
  const lire = () => { const p = video.play(); if (p) p.catch(e => { if (e.name !== 'AbortError') relais(); }); };
  document.addEventListener('visibilitychange', () => { if (!document.hidden && !fini) lire(); });
  video.lastElementChild.addEventListener('error', relais); // aucun format lisible
  lire();
})();
