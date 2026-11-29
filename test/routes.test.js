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
  assert.match(res.text, /role="alert"/);
  assert.match(res.text, /value="no-tag"/);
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
  // 本人以外が最下位: 「犯人は」→ アイコン → 日本語のチャンピオン名
  assert.match(res.text, /犯人は<\/span><img[^>]*Jinx\.png[^>]*><span class="reveal-culprit is-champion"[^>]*>ジンクス</);
  assert.doesNotMatch(res.text, /is-you/);
  // スクロール先の詳細欄はあるが、理由の中身はまだ出さない
  assert.match(res.text, /href="#details"/);
  assert.match(res.text, /id="details"[\s\S]*なぜ犯人なのか/);
  assert.match(res.text, /参加者10人/);
  assert.match(res.text, /\/img\/champions\/Jinx.png/);
  assert.doesNotMatch(res.text, /rank-item|reveal-score|戦犯度/);
  assert.doesNotMatch(res.text, /Kurage/); // 味方の名前
  assert.doesNotMatch(res.text, /Hotaru/); // 敵の名前
});

test('検索・一覧には常設のタイトルがなく、勝利とリメイクはリンクにならない', async () => {
  const index = await request(app).get('/');
  assert.match(index.text, /name="riotId"/);
  assert.doesNotMatch(index.text, /class="logo"|class="site-header"/);
  const list = await request(app).get(DEMO);
  assert.match(list.text, /31:12/);
  assert.doesNotMatch(list.text, /href="[^"]*matches\/DEMO_100[24]"/);
});

test('公式アイコンが配信され、低信頼度・リメイク・評価説明も表示できる', async () => {
  const icon = await request(app).get('/img/champions/Jinx.png');
  assert.equal(icon.status, 200);
  assert.match(icon.headers['content-type'], /image\/png/);
  const low = await request(app).get(`${DEMO}/matches/DEMO_1005`);
  assert.equal(low.status, 200);
  assert.match(low.text, /判定の信頼度：低/);
  const remake = await request(app).get(`${DEMO}/matches/DEMO_1004`);
  assert.match(remake.text, /判定できません/);
  const about = await request(app).get('/about');
  assert.equal(about.status, 200);
  assert.match(about.text, /参加者10人/);
});

test('検索した本人が最下位なら「お前だ！」と表示する', async () => {
  const res = await request(app).get(`${DEMO}/matches/DEMO_1003`);
  assert.equal(res.status, 200);
  assert.match(res.text, /犯人は<\/span><img[^>]*Soraka\.png[^>]*><span class="reveal-culprit is-you">お前だ！</);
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

test('Riot の製品確認用 riot.txt がコードだけを返す', async () => {
  const res = await request(app).get('/riot.txt');
  assert.equal(res.status, 200);
  assert.equal(res.text, '23da971e-f9df-4b0a-9c38-d3ba83951ca4');
});

test('僅差の試合だけ詳細欄に「似たり寄ったり」の一文が出る', async () => {
  const close = await request(app).get(`${DEMO}/matches/DEMO_1005`);
  assert.match(close.text, /似たり寄ったり/);
  assert.match(close.text, /reveal-culprit/, '僅差でも犯人は発表する');
  const clear = await request(app).get(`${DEMO}/matches/DEMO_1001`);
  assert.doesNotMatch(clear.text, /似たり寄ったり/);
});
