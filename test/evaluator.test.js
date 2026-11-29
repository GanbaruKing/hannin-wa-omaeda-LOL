'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const evaluator = require('../src/evaluators/heuristicV1');
const { makeMatch } = require('./helpers');

const lowestRole = (result) => result.lowest.role;

test('10人比較は所属チームごとに指標を計算し、従来の採点値を維持する', () => {
  const match = makeMatch();
  const team = evaluator.evaluate(match, 100);
  const all = evaluator.evaluate(match, 100, { scope: 'match' });
  assert.equal(all.ranking.length, 10);
  assert.equal(new Set(all.ranking.map((e) => e.puuid)).size, 10);
  assert.deepEqual(all.ranking.map((e) => e.rank), [1,2,3,4,5,6,7,8,9,10]);
  for (const entry of team.ranking) {
    const expanded = all.ranking.find((e) => e.puuid === entry.puuid);
    assert.equal(expanded.composite, entry.composite);
    assert.deepEqual(expanded.metrics, entry.metrics);
  }
  const redMid = all.ranking.find((e) => e.puuid === '200-MIDDLE');
  const ownTeam = match.participants.filter((p) => p.teamId === 200);
  assert.equal(redMid.metrics.damageShare.value, 23400 / ownTeam.reduce((s, p) => s + p.damageToChampions, 0));
});

test('10人比較では勝利側の参加者も最低評価になり、他人のロール不明も反映される', () => {
  const match = makeMatch({ red: { BOTTOM: {
    deaths: 30, kills: 0, assists: 0, cs: 0, goldEarned: 0,
    damageToChampions: 0, damageToObjectives: 0, visionScore: 0,
  }, JUNGLE: { role: 'UNKNOWN' } } });
  const result = evaluator.evaluate(match, 100, { scope: 'match' });
  assert.equal(result.lowest.puuid, '200-BOTTOM');
  assert.equal(result.confidence, 'low');
  assert.deepEqual(result.ranking.map((e) => e.puuid), evaluator.evaluate(match, 100, { scope: 'match' }).ranking.map((e) => e.puuid));
});

test('10人比較でも勝利試合・リメイク・5分以下・人数不足を除外する', () => {
  const options = { scope: 'match' };
  assert.equal(evaluator.evaluate(makeMatch(), 200, options).evaluable, false);
  assert.equal(evaluator.evaluate(makeMatch({ isRemake: true }), 100, options).evaluable, false);
  assert.equal(evaluator.evaluate(makeMatch({ durationSec: 300 }), 100, options).evaluable, false);
  const missing = makeMatch();
  missing.participants.pop();
  assert.equal(evaluator.evaluate(missing, 100, options).evaluable, false);
});

test('明らかに成績が悪い人が最下位になる', () => {
  const match = makeMatch({
    blue: { BOTTOM: { deaths: 12, kills: 1, assists: 2, damageToChampions: 9000, cs: 120, goldEarned: 8000 } },
  });
  const result = evaluator.evaluate(match, 100);
  assert.equal(result.evaluable, true);
  assert.equal(lowestRole(result), 'BOTTOM');
  assert.equal(result.ranking.length, 5);
  assert.deepEqual(
    result.ranking.map((e) => e.rank),
    [1, 2, 3, 4, 5]
  );
  assert.ok(result.lowest.weaknesses.length > 0, '判定理由が出る');
});

test('サポートは CS が少ないことだけで最下位にならない', () => {
  const match = makeMatch({
    blue: {
      UTILITY: { cs: 20 },
      TOP: { deaths: 8, cs: 160, damageToChampions: 15000 },
    },
  });
  const result = evaluator.evaluate(match, 100);
  assert.notEqual(lowestRole(result), 'UTILITY');
});

test('対面より大きく劣ると、ロールの目安どおりでもスコアが下がる', () => {
  const even = evaluator.evaluate(makeMatch(), 100);
  const stomped = evaluator.evaluate(
    makeMatch({ red: { MIDDLE: { cs: 300, goldEarned: 16000, damageToChampions: 35000 } } }),
    100
  );
  const mid = (r) => r.ranking.find((e) => e.role === 'MIDDLE').composite;
  assert.ok(mid(stomped) < mid(even));
});

test('デスは KDA として二重に数えない（生存グループにのみ影響する）', () => {
  const base = evaluator.evaluate(makeMatch(), 100);
  const dying = evaluator.evaluate(makeMatch({ blue: { TOP: { deaths: 10 } } }), 100);
  const top = (r) => r.ranking.find((e) => e.role === 'TOP');
  const changed = top(dying).groups.filter((g, i) => g.signal !== top(base).groups[i].signal).map((g) => g.key);
  assert.deepEqual(changed, ['survival']);
});

test('比率型の指標は試合時間で変わらず、累積型は1分あたりに換算される', () => {
  const short = evaluator._internal.computeMetrics(
    { kills: 5, assists: 5, deaths: 2, damageToChampions: 100, goldEarned: 6000, cs: 100, visionScore: 10, damageToObjectives: 10 },
    [{ kills: 10, damageToChampions: 400, damageToObjectives: 40 }],
    20
  );
  assert.equal(short.killParticipation, 1);
  assert.equal(short.damageShare, 0.25);
  assert.equal(short.goldPerMin, 300);
  assert.equal(short.deathsPerMin, 0.1);
});

test('勝利チーム・リメイク・短すぎる試合・時間不明は評価しない', () => {
  assert.equal(evaluator.evaluate(makeMatch(), 200).evaluable, false);
  assert.equal(evaluator.evaluate(makeMatch({ isRemake: true }), 100).evaluable, false);
  assert.equal(evaluator.evaluate(makeMatch({ durationSec: 240 }), 100).evaluable, false);
  assert.equal(evaluator.evaluate(makeMatch({ durationSec: null }), 100).evaluable, false);
  assert.equal(evaluator.evaluate(makeMatch(), 999).evaluable, false);
});

test('15分未満の試合は信頼度が低くなる', () => {
  const result = evaluator.evaluate(makeMatch({ durationSec: 13 * 60 }), 100);
  assert.equal(result.evaluable, true);
  assert.equal(result.confidence, 'low');
});

test('ロール不明でも評価でき、対面比較はしない', () => {
  const result = evaluator.evaluate(makeMatch({ blue: { JUNGLE: { role: 'UNKNOWN' } } }), 100);
  const unknown = result.ranking.find((e) => e.role === 'UNKNOWN');
  assert.ok(unknown);
  assert.equal(unknown.opponentChampion, null);
  assert.equal(result.confidence, 'low');
  assert.ok(Number.isFinite(unknown.score));
});

test('チームのキル・ダメージが0でも NaN にならない', () => {
  const zero = { kills: 0, assists: 0, damageToChampions: 0, damageToObjectives: 0 };
  const result = evaluator.evaluate(
    makeMatch({ blue: { TOP: zero, JUNGLE: zero, MIDDLE: zero, BOTTOM: zero, UTILITY: zero } }),
    100
  );
  for (const e of result.ranking) {
    assert.ok(Number.isFinite(e.score));
    assert.equal(e.metrics.killParticipation.value, null);
  }
});

test('欠損値は除外して残りの指標で評価する', () => {
  const result = evaluator.evaluate(makeMatch({ blue: { MIDDLE: { visionScore: null, cs: null } } }), 100);
  const mid = result.ranking.find((e) => e.role === 'MIDDLE');
  assert.ok(Number.isFinite(mid.score));
  assert.ok(mid.coverage < 1);
});

test('全員が同じ成績でも結果が毎回同じになる（同点処理が決定的）', () => {
  const a = evaluator.evaluate(makeMatch(), 100).ranking.map((e) => e.puuid);
  const b = evaluator.evaluate(makeMatch(), 100).ranking.map((e) => e.puuid);
  assert.deepEqual(a, b);
});

test('スコアは 0〜100 に収まる', () => {
  const result = evaluator.evaluate(
    makeMatch({ blue: { BOTTOM: { deaths: 30, kills: 0, assists: 0, damageToChampions: 0, cs: 0, goldEarned: 0, visionScore: 0, damageToObjectives: 0 } } }),
    100
  );
  for (const e of result.ranking) assert.ok(e.score >= 0 && e.score <= 100);
});

test('僅差でも必ず1人を選び、僅差かどうかを isClose で返す', () => {
  const even = evaluator.evaluate(makeMatch(), 100);
  assert.equal(even.evaluable, true);
  assert.ok(even.lowest, '全員ほぼ同じ成績でも最下位は必ず決まる');
  assert.ok(even.margin >= 0);
  const clear = evaluator.evaluate(
    makeMatch({ blue: { BOTTOM: { deaths: 12, kills: 1, assists: 2, damageToChampions: 9000, cs: 120, goldEarned: 8000 } } }),
    100
  );
  assert.equal(clear.isClose, false);
  assert.equal(clear.lowest.role, 'BOTTOM');
});
