const model = new URLSearchParams(location.search).get('model');
const catalog = document.getElementById('catalog');
const selected = [...catalog.querySelectorAll('.model-list a')]
  .find(link => new URL(link.href).searchParams.get('model') === model);

if (selected) {
  document.title = `${selected.querySelector('h2').textContent} — Aangan`;
  catalog.replaceWith(document.getElementById('model-page').content.cloneNode(true));
  document.getElementById('model-actions').hidden = false;
  await import('./main.js');
} else if (model !== null) {
  document.getElementById('unknown-model').hidden = false;
}
