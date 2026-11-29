// 発表演出のスキップボタン。JS が無効でも CSS アニメーションだけで演出は動く。
(function () {
  var reveal = document.getElementById('reveal');
  if (!reveal) return;
  var skip = reveal.querySelector('.reveal-skip');
  var target = reveal.querySelector('.reveal-target');
  if (!skip || !target) return;

  skip.hidden = false;
  skip.addEventListener('click', function () {
    reveal.classList.add('is-skipped');
    skip.hidden = true;
  });
  // 演出が終わったらボタンを隠す
  target.addEventListener('animationend', function () {
    skip.hidden = true;
  });
})();
