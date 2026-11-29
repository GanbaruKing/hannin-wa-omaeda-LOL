'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const { createRateLimiter } = require('../src/sources/riotRateLimiter');
const { createResponseCache } = require('../src/sources/responseCache');
const { createApp } = require('../src/app');
const { loadConfig } = require('../src/config');

/** 実時間を使わずに進められる時計 */
function fakeClock() {
  let t = 1_000_000;
  return { now: () => t, sleep: async (ms) => { t += ms; }, advance: (ms) => { t += ms; } };
}

test('レートリミッター: 短い待ちなら待ってから送り、長い待ちなら 429', async () => {
  const clock = fakeClock();
  const limiter = createRateLimiter({
    limits: [{ max: 2, windowMs: 1000 }, { max: 3, windowMs: 120000 }],
    now: clock.now, sleep: clock.sleep, maxWaitMs: 1500,
  });
  await limiter.acquire();
  await limiter.acquire();
  const before = clock.now();
  await limiter.acquire(); // 1秒の枠が空くまで待つ
  assert.ok(clock.now() - before >= 1000);
  await assert.rejects(limiter.acquire(), { status: 429 }); // 2分の枠は待たずにエラー
});

test('キャッシュ: 件数とデータ量の上限を超えたら古いものから捨てる', () => {
  const clock = fakeClock();
  const cache = createResponseCache({ ttlMs: 60000, maxEntries: 2, maxBytes: 1000, now: clock.now });
  cache.set('a', { v: 1 });
  cache.set('b', { v: 2 });
  cache.get('a'); // a を使ったので b が一番古くなる
  cache.set('c', { v: 3 });
  assert.equal(cache.get('b'), undefined);
  assert.deepEqual(cache.get('a'), { v: 1 });
  cache.set('big', { s: 'x'.repeat(2000) }); // 上限より大きいものは保存しない
  assert.equal(cache.get('big'), undefined);
  assert.ok(cache.stats().bytes <= 1000);
  clock.advance(60001);
  assert.equal(cache.get('a'), undefined, '期限切れは返さない');
});

test('利用者ごとの回数制限: 上限を超えると 429 と Retry-After を返す', async () => {
  const app = createApp(loadConfig({ APP_MODE: 'demo' }), { clientRateLimit: { max: 2, windowMs: 60000 } });
  const url = '/players/DemoPlayer/DEMO';
  assert.equal((await request(app).get(url)).status, 200);
  assert.equal((await request(app).get(url)).status, 200);
  const blocked = await request(app).get(url);
  assert.equal(blocked.status, 429);
  assert.ok(Number(blocked.headers['retry-after']) > 0);
  assert.equal((await request(app).get('/')).status, 200, 'トップページは制限しない');
});

test('設定: Riot の上限は環境変数で変えられ、不正な形式は起動時に拒否する', () => {
  assert.deepEqual(loadConfig({}).riotRateLimits, [{ max: 20, windowMs: 1000 }, { max: 100, windowMs: 120000 }]);
  assert.deepEqual(loadConfig({ RIOT_RATE_LIMITS: '500:10, 30000:600' }).riotRateLimits, [
    { max: 500, windowMs: 10000 }, { max: 30000, windowMs: 600000 },
  ]);
  assert.throws(() => loadConfig({ RIOT_RATE_LIMITS: 'abc' }));
  assert.equal(loadConfig({ RIOT_CACHE_MAX_MB: '20' }).riotCacheMaxBytes, 20 * 1024 * 1024);
});
