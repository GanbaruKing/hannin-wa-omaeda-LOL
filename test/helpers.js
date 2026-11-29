'use strict';

/** テスト用に正規化済み Match を手早く作る */
const ROLES = ['TOP', 'JUNGLE', 'MIDDLE', 'BOTTOM', 'UTILITY'];

// ロールごとに「ほぼ目安どおり」の 30分試合の成績
const AVERAGE = {
  TOP: { kills: 4, deaths: 5, assists: 5, damageToChampions: 19500, goldEarned: 11700, cs: 195, visionScore: 18, damageToObjectives: 7800 },
  JUNGLE: { kills: 5, deaths: 5, assists: 8, damageToChampions: 14400, goldEarned: 11100, cs: 165, visionScore: 27, damageToObjectives: 15600 },
  MIDDLE: { kills: 6, deaths: 5, assists: 5, damageToChampions: 23400, goldEarned: 12000, cs: 210, visionScore: 18, damageToObjectives: 5400 },
  BOTTOM: { kills: 6, deaths: 5, assists: 5, damageToChampions: 24600, goldEarned: 12300, cs: 225, visionScore: 15, damageToObjectives: 9000 },
  UTILITY: { kills: 1, deaths: 5, assists: 12, damageToChampions: 9000, goldEarned: 7800, cs: 36, visionScore: 60, damageToObjectives: 1500 },
};

function player(teamId, role, overrides = {}) {
  return {
    puuid: `${teamId}-${role}`,
    riotId: `${role}#T${teamId}`,
    championName: `Champ${role}`,
    teamId,
    role,
    win: teamId === 200,
    ...AVERAGE[role],
    earlySurrender: false,
    ...overrides,
  };
}

/** blue(100) が負け、red(200) が勝ちの試合。overrides で個別に成績を変える */
function makeMatch({ durationSec = 30 * 60, blue = {}, red = {}, isRemake = false } = {}) {
  return {
    matchId: 'TEST_1',
    queueId: 420,
    startedAt: 0,
    durationSec,
    isRemake,
    teams: [
      { teamId: 100, win: false },
      { teamId: 200, win: true },
    ],
    participants: [
      ...ROLES.map((r) => player(100, r, blue[r])),
      ...ROLES.map((r) => player(200, r, red[r])),
    ],
  };
}

module.exports = { makeMatch, player, ROLES };
