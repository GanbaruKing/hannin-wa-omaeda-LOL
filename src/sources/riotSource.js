'use strict';

const { AppError } = require('../errors');
const { createRateLimiter } = require('./riotRateLimiter');
const { createResponseCache } = require('./responseCache');

const CACHE_TTL_MS = 10 * 60 * 1000;
const REQUEST_TIMEOUT_MS = 8000;
// 既定値は開発用・個人用キーの上限（1秒20回・2分100回）
const DEFAULT_LIMITS = [
  { max: 20, windowMs: 1000 },
  { max: 100, windowMs: 120000 },
];

/**
 * Riot API からデータを取得するデータソース（APP_MODE=live のときだけ使う）。
 * APIキーはサーバー側でのみ使い、ブラウザには一切渡さない。
 * - キャッシュ: 同じデータを何度も取りに行かない（件数とデータ量に上限あり）
 * - レートリミッター: APIキーの上限を超えないよう、送信回数を数えて調整する
 */
function createRiotSource({
  apiKey,
  region,
  fetchImpl = fetch,
  limits = DEFAULT_LIMITS,
  cacheMaxEntries = 300,
  cacheMaxBytes = 40 * 1024 * 1024,
  limiter = createRateLimiter({ limits }),
}) {
  if (!apiKey) throw new Error('RIOT_API_KEY がありません');
  const baseUrl = `https://${region}.api.riotgames.com`;
  const cache = createResponseCache({ ttlMs: CACHE_TTL_MS, maxEntries: cacheMaxEntries, maxBytes: cacheMaxBytes });

  async function request(path) {
    const cached = cache.get(path);
    if (cached !== undefined) return cached;

    await limiter.acquire(); // 上限に達していれば少し待つか、429 エラーにする
    let response;
    try {
      response = await fetchImpl(baseUrl + path, {
        headers: { 'X-Riot-Token': apiKey },
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
    } catch (err) {
      throw new AppError(503, 'Riot API に接続できませんでした。時間をおいて再度お試しください', { cause: err });
    }

    if (!response.ok) {
      switch (response.status) {
        case 404:
          throw new AppError(404, 'プレイヤーまたは試合が見つかりませんでした');
        case 429: {
          // Riot から「待て」と言われた時間（秒）は、こちらからのリクエストを止める
          const retryAfter = Number.parseInt(response.headers?.get?.('retry-after'), 10);
          console.error(`[riot] 429 を受信。${Number.isFinite(retryAfter) ? retryAfter : 10}秒停止します`);
          throw limiter.pause(retryAfter);
        }
        case 401:
        case 403:
          // キーの失効（開発キーは24時間で切れる）など。詳細は利用者に見せない。
          console.error(`[riot] 認証エラー ${response.status}: APIキーを確認してください`);
          throw new AppError(503, '現在データを取得できません（サーバー設定の問題）');
        default:
          console.error(`[riot] 予期しない応答 ${response.status} ${path}`);
          throw new AppError(502, 'Riot API からデータを取得できませんでした');
      }
    }

    const value = await response.json();
    cache.set(path, value);
    return value;
  }

  return {
    mode: 'live',
    async getAccount(gameName, tagLine) {
      const path = `/riot/account/v1/accounts/by-riot-id/${encodeURIComponent(gameName)}/${encodeURIComponent(tagLine)}`;
      const data = await request(path);
      return { puuid: data.puuid, gameName: data.gameName, tagLine: data.tagLine };
    },
    async getMatchIds(puuid, count) {
      return request(`/lol/match/v5/matches/by-puuid/${encodeURIComponent(puuid)}/ids?start=0&count=${count}`);
    },
    async getMatch(matchId) {
      return request(`/lol/match/v5/matches/${encodeURIComponent(matchId)}`);
    },
  };
}

module.exports = { createRiotSource };
