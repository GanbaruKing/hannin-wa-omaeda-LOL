'use strict';

const { AppError } = require('../errors');

const CACHE_TTL_MS = 10 * 60 * 1000;
const REQUEST_TIMEOUT_MS = 8000;

/**
 * Riot API からデータを取得するデータソース（APP_MODE=live のときだけ使う）。
 * APIキーはサーバー側でのみ使い、ブラウザには一切渡さない。
 * レート制限（開発キー: 20回/秒・100回/2分）を節約するため、結果をメモリに一時保存する。
 */
function createRiotSource({ apiKey, region, fetchImpl = fetch }) {
  if (!apiKey) throw new Error('RIOT_API_KEY がありません');
  const baseUrl = `https://${region}.api.riotgames.com`;
  const cache = new Map();

  async function request(path) {
    const cached = cache.get(path);
    if (cached && cached.expiresAt > Date.now()) return cached.value;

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
        case 429:
          throw new AppError(429, 'アクセスが集中しています。1〜2分おいてから再度お試しください');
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
    cache.set(path, { value, expiresAt: Date.now() + CACHE_TTL_MS });
    if (cache.size > 500) cache.delete(cache.keys().next().value); // 古いものから捨てる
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
