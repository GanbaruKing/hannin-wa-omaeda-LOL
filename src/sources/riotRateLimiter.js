'use strict';

const { AppError } = require('../errors');

/**
 * Riot API へ送るリクエスト数を、APIキーの上限を超えないように数える（スライディングウィンドウ方式）。
 * 例: [{ max: 20, windowMs: 1000 }, { max: 100, windowMs: 120000 }] は「1秒20回・2分100回」。
 *
 * - 空きがなければ、短い待ち（maxWaitMs 以内）なら待ってから送る
 * - 長く待つ必要があるときは、待たせずに 429 エラーで利用者に知らせる
 * - Riot から 429（Retry-After 付き）が返ったら、その時間はリクエストを一切送らない
 */
function createRateLimiter({ limits, maxWaitMs = 1500, now = Date.now, sleep = defaultSleep }) {
  const sentAt = []; // 送信時刻の記録（古い順）
  const longestWindow = Math.max(...limits.map((l) => l.windowMs));
  let blockedUntil = 0;

  function busyError(waitMs) {
    const seconds = Math.max(1, Math.ceil(waitMs / 1000));
    const err = new AppError(429, `アクセスが集中しています。${seconds}秒ほどおいてから再度お試しください`);
    err.retryAfterSec = seconds;
    return err;
  }

  /** 今すぐ送れるなら 0、送れないなら必要な待ち時間（ms） */
  function waitNeeded(t) {
    while (sentAt.length && sentAt[0] <= t - longestWindow) sentAt.shift();
    let wait = Math.max(0, blockedUntil - t);
    for (const { max, windowMs } of limits) {
      const inWindow = sentAt.filter((s) => s > t - windowMs);
      if (inWindow.length >= max) {
        // 窓の中で一番古い送信が窓から出るまで待つ
        wait = Math.max(wait, inWindow[inWindow.length - max] + windowMs - t);
      }
    }
    return wait;
  }

  return {
    async acquire() {
      for (;;) {
        const wait = waitNeeded(now());
        if (wait === 0) {
          sentAt.push(now());
          return;
        }
        if (wait > maxWaitMs) throw busyError(wait);
        await sleep(wait);
      }
    },
    /** Riot から 429 が返ったときに呼ぶ。指定がなければ10秒止める */
    pause(retryAfterSec) {
      const sec = Number.isFinite(retryAfterSec) && retryAfterSec > 0 ? retryAfterSec : 10;
      blockedUntil = Math.max(blockedUntil, now() + sec * 1000);
      return busyError(sec * 1000);
    },
  };
}

function defaultSleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

module.exports = { createRateLimiter };
