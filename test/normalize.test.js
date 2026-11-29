'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { normalizeMatch } = require('../src/domain/normalize');
const { buildDemoMatches } = require('../fixtures/demoMatches');

test('Riot 形式のデータを共通形式に変換できる', () => {
  const match = normalizeMatch(buildDemoMatches()[0]);
  assert.equal(match.matchId, 'DEMO_1001');
  assert.equal(match.participants.length, 10);
  assert.equal(match.teams.length, 2);
  const p = match.participants[0];
  assert.equal(p.role, 'TOP');
  assert.equal(typeof p.cs, 'number');
  assert.match(p.riotId, /#/);
});

test('teamPosition が空ならロール不明になる', () => {
  const raw = buildDemoMatches()[4];
  const match = normalizeMatch(raw);
  assert.ok(match.participants.some((p) => p.role === 'UNKNOWN'));
});

test('早期降参の試合はリメイクとして扱う', () => {
  assert.equal(normalizeMatch(buildDemoMatches()[3]).isRemake, true);
});

test('欠損値は 0 ではなく null になる', () => {
  const raw = buildDemoMatches()[0];
  delete raw.info.participants[0].visionScore;
  raw.info.participants[0].goldEarned = 'abc';
  const p = normalizeMatch(raw).participants[0];
  assert.equal(p.visionScore, null);
  assert.equal(p.goldEarned, null);
});

test('古い試合（gameEndTimestamp なし）はミリ秒の試合時間を秒に直す', () => {
  const raw = buildDemoMatches()[0];
  delete raw.info.gameEndTimestamp;
  raw.info.gameDuration = 1800000;
  assert.equal(normalizeMatch(raw).durationSec, 1800);
});

test('不正なデータはエラーになる', () => {
  assert.throws(() => normalizeMatch({}));
  assert.throws(() => normalizeMatch({ info: { participants: [] } }));
});
