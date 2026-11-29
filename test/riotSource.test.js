'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { createRiotSource } = require('../src/sources/riotSource');

function fakeFetch(responses) {
  const calls = [];
  const impl = async (url, options) => {
    calls.push({ url, options });
    const r = responses.shift();
    const headers = new Map(Object.entries(r.headers || {}));
    return { ok: r.status === 200, status: r.status, headers, json: async () => r.body };
  };
  return { impl, calls };
}

test('APIキーはヘッダーで送り、Riot ID は URL エンコードする', async () => {
  const { impl, calls } = fakeFetch([{ status: 200, body: { puuid: 'p', gameName: 'あ い', tagLine: 'JP1' } }]);
  const source = createRiotSource({ apiKey: 'KEY', region: 'asia', fetchImpl: impl });
  await source.getAccount('あ い', 'JP1');
  assert.equal(calls[0].options.headers['X-Riot-Token'], 'KEY');
  assert.ok(calls[0].url.startsWith('https://asia.api.riotgames.com/riot/account/v1/accounts/by-riot-id/'));
  assert.ok(!calls[0].url.includes(' '));
  assert.ok(!calls[0].url.includes('KEY'));
});

test('同じリクエストはキャッシュされる', async () => {
  const { impl, calls } = fakeFetch([{ status: 200, body: { info: {} } }]);
  const source = createRiotSource({ apiKey: 'KEY', region: 'asia', fetchImpl: impl });
  await source.getMatch('JP1_1');
  await source.getMatch('JP1_1');
  assert.equal(calls.length, 1);
});

test('404 は利用者向けのエラーになる', async () => {
  const { impl } = fakeFetch([{ status: 404 }]);
  const source = createRiotSource({ apiKey: 'KEY', region: 'asia', fetchImpl: impl });
  await assert.rejects(source.getMatch('JP1_2'), { status: 404 });
});

test('Riot から 429 が返ったら Retry-After の間は Riot に送らない', async () => {
  const { impl, calls } = fakeFetch([{ status: 429, headers: { 'retry-after': '30' } }]);
  const source = createRiotSource({ apiKey: 'KEY', region: 'asia', fetchImpl: impl });
  await assert.rejects(source.getMatch('JP1_1'), { status: 429, retryAfterSec: 30 });
  await assert.rejects(source.getMatch('JP1_2'), { status: 429 });
  assert.equal(calls.length, 1, '止めている間は Riot にリクエストを送らない');
});

test('キーの上限に達したら Riot に送らず 429 にする', async () => {
  const responses = Array.from({ length: 5 }, () => ({ status: 200, body: {} }));
  const { impl, calls } = fakeFetch(responses);
  const source = createRiotSource({
    apiKey: 'KEY', region: 'asia', fetchImpl: impl,
    limits: [{ max: 3, windowMs: 120000 }],
  });
  for (const id of ['JP1_1', 'JP1_2', 'JP1_3']) await source.getMatch(id);
  await assert.rejects(source.getMatch('JP1_4'), { status: 429 });
  assert.equal(calls.length, 3);
  await source.getMatch('JP1_1'); // キャッシュ済みのものは上限に関係なく返せる
});
