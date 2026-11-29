'use strict';

/**
 * 利用者（IPアドレス）ごとのアクセス回数制限。
 * 1回のプレイヤー検索で Riot API を十数回呼ぶため、同じ人が連打して
 * APIキーの上限を使い切らないようにする。windowMs ごとに max 回まで。
 *
 * Render などプロキシの後ろでは app.set('trust proxy', 1) により req.ip が利用者のIPになる。
 */
function createClientRateLimit({ max, windowMs, now = Date.now, maxTrackedClients = 10000 }) {
  const clients = new Map(); // ip -> { count, resetAt }

  function sweep(t) {
    for (const [ip, c] of clients) if (c.resetAt <= t) clients.delete(ip);
    // それでも多すぎる場合（大量のIPからのアクセス）は古いものから捨てる
    while (clients.size > maxTrackedClients) clients.delete(clients.keys().next().value);
  }

  return function clientRateLimit(req, res, next) {
    const t = now();
    if (clients.size > maxTrackedClients) sweep(t);
    const ip = req.ip || 'unknown';
    let c = clients.get(ip);
    if (!c || c.resetAt <= t) {
      c = { count: 0, resetAt: t + windowMs };
      clients.set(ip, c);
    }
    c.count += 1;
    if (c.count <= max) return next();

    const retryAfterSec = Math.max(1, Math.ceil((c.resetAt - t) / 1000));
    res.set('Retry-After', String(retryAfterSec));
    res.status(429).render('error', {
      pageTitle: 'エラー',
      status: 429,
      message: `短時間に検索が多すぎます。${retryAfterSec}秒ほどおいてから再度お試しください`,
    });
  };
}

module.exports = { createClientRateLimit };
