'use strict';

const { AppError } = require('../errors');
const { DEMO_ACCOUNT, buildDemoMatches } = require('../../fixtures/demoMatches');

/**
 * 架空データを返すデータソース。riotSource と同じメソッドを持つので、
 * matchService からはどちらを使っているか区別せずに呼び出せる。
 */
function createDemoSource() {
  const matches = buildDemoMatches();
  const byId = new Map(matches.map((m) => [m.metadata.matchId, m]));

  return {
    mode: 'demo',
    async getAccount(gameName, tagLine) {
      const same = (a, b) => a.toLowerCase() === b.toLowerCase();
      if (same(gameName, DEMO_ACCOUNT.gameName) && same(tagLine, DEMO_ACCOUNT.tagLine)) {
        return { ...DEMO_ACCOUNT };
      }
      throw new AppError(
        404,
        `デモモードでは架空のプレイヤー「${DEMO_ACCOUNT.gameName}#${DEMO_ACCOUNT.tagLine}」のみ検索できます`
      );
    },
    async getMatchIds(puuid, count) {
      if (puuid !== DEMO_ACCOUNT.puuid) return [];
      return matches.slice(0, count).map((m) => m.metadata.matchId);
    },
    async getMatch(matchId) {
      const match = byId.get(matchId);
      if (!match) throw new AppError(404, '試合が見つかりません');
      return structuredClone(match);
    },
  };
}

module.exports = { createDemoSource };
