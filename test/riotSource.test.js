'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { createRiotSource } = require('../src/sources/riotSource');

function fakeFetch(responses) {
  const calls = [];
  const impl = async (url, options) => {
    calls.push({ url, options });
    const r = responses.shift();
    return { ok: r.status === 200, status: r.status, json: async () => r.body };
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

test('429 や 404 は利用者向けのエラーになる', async () => {
  const { impl } = fakeFetch([{ status: 429 }, { status: 404 }]);
  const source = createRiotSource({ apiKey: 'KEY', region: 'asia', fetchImpl: impl });
  await assert.rejects(source.getMatch('JP1_1'), { status: 429 });
  await assert.rejects(source.getMatch('JP1_2'), { status: 404 });
});
