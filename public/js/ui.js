'use strict';

document.querySelectorAll('.champion-image').forEach((img) => {
  function fallback() {
    if (img.dataset.fallback) return;
    img.dataset.fallback = 'true';
    img.src = '/img/champion-unknown.svg';
  }
  img.addEventListener('error', fallback);
  if (img.complete && img.naturalWidth === 0) fallback();
});

const form = document.querySelector('.search');
if (form) {
  const button = form.querySelector('button');
  form.addEventListener('submit', () => {
    button.disabled = true;
    button.setAttribute('aria-label', '試合を取得中');
    form.setAttribute('aria-busy', 'true');
  });
  window.addEventListener('pageshow', () => {
    button.disabled = false;
    button.setAttribute('aria-label', '試合を検索');
    form.removeAttribute('aria-busy');
  });
}
