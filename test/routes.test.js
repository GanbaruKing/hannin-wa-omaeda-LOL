'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const { createApp } = require('../src/app');
const { loadConfig } = require('../src/config');

const app = createApp(loadConfig({ APP_MODE: 'demo' }));
const DEMO = '/players/DemoPlayer/DEMO';

test('トップページが表示される', async () => {
  const res = await request(app).get('/');
  assert.equal(res.status, 200);
  assert.match(res.text, /犯人はお前だ！/);
  assert.match(res.text, /isn't endorsed by Riot Games/);
});

test('検索フォームは整形したURLにリダイレクトする', async () => {
  const res = await request(app).get('/search').query({ riotId: ' DemoPlayer#DEMO ' });
  assert.equal(res.status, 302);
  assert.equal(res.headers.location, DEMO);
});

test('不正な Riot ID は 400', async () => {
  const res = await request(app).get('/search').query({ riotId: 'no-tag' });
  assert.equal(res.status, 400);
});

test('デモモードでは架空プレイヤー以外は 404', async () => {
  const res = await request(app).get('/players/SomeoneElse/JP1');
  assert.equal(res.status, 404);
});

test('試合一覧が表示される', async () => {
  const res = await request(app).get(DEMO);
  assert.equal(res.status, 200);
  assert.match(res.text, /判定する/);
  assert.match(res.text, /リメイク/);
});

test('負け試合の判定結果が表示され、他プレイヤーの Riot ID は出ない', async () => {
  const res = await request(app).get(`${DEMO}/matches/DEMO_1001`);
  assert.equal(res.status, 200);
  assert.match(res.text, /評価スコアが最も低かったのは/);
  assert.match(res.text, /味方5人の評価/);
  assert.doesNotMatch(res.text, /Kurage/); // 味方の名前
  assert.doesNotMatch(res.text, /Hotaru/); // 敵の名前
});

test('勝ち試合は判定対象外のメッセージ', async () => {
  const res = await request(app).get(`${DEMO}/matches/DEMO_1002`);
  assert.equal(res.status, 200);
  assert.match(res.text, /判定できません/);
});

test('存在しない試合は 404、不正な試合IDは 400', async () => {
  assert.equal((await request(app).get(`${DEMO}/matches/DEMO_9999`)).status, 404);
  assert.equal((await request(app).get(`${DEMO}/matches/..%2Fetc`)).status, 400);
});

test('存在しないページは 404', async () => {
  assert.equal((await request(app).get('/nope')).status, 404);
});

test('設定: モードは明示指定で切り替わり、不正な組み合わせは起動時に拒否する', () => {
  assert.equal(loadConfig({}).mode, 'demo');
  assert.equal(loadConfig({ RIOT_API_KEY: 'x' }).mode, 'demo', 'キーがあっても勝手に live にならない');
  assert.equal(loadConfig({ APP_MODE: 'demo', RIOT_API_KEY: 'x' }).riotApiKey, null);
  assert.throws(() => loadConfig({ APP_MODE: 'live' }));
  assert.throws(() => loadConfig({ APP_MODE: 'live', RIOT_API_KEY: 'x', NODE_ENV: 'production' }));
  assert.equal(loadConfig({ APP_MODE: 'live', RIOT_API_KEY: 'x' }).mode, 'live');
  assert.throws(() => loadConfig({ APP_MODE: 'foo' }));
});
