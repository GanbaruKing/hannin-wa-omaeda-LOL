'use strict';

/**
 * Riot API の応答を一時保存するキャッシュ。メモリを使いすぎないよう、
 * 件数とおおよそのデータ量（JSON文字数）の両方に上限を設ける。
 * 上限を超えたら「最後に使われたのが一番古いもの」から捨てる（LRU）。
 */
function createResponseCache({ ttlMs, maxEntries, maxBytes, now = Date.now }) {
  const entries = new Map(); // Map は追加順を保つので、先頭が一番古い
  let totalBytes = 0;

  function remove(key) {
    const entry = entries.get(key);
    if (!entry) return;
    totalBytes -= entry.bytes;
    entries.delete(key);
  }

  return {
    get(key) {
      const entry = entries.get(key);
      if (!entry) return undefined;
      if (entry.expiresAt <= now()) {
        remove(key);
        return undefined;
      }
      // 使われたものを末尾に移して「新しい」扱いにする
      entries.delete(key);
      entries.set(key, entry);
      return entry.value;
    },
    set(key, value) {
      const bytes = JSON.stringify(value).length;
      remove(key);
      if (bytes > maxBytes) return; // 1件で上限を超える巨大データは保存しない
      entries.set(key, { value, bytes, expiresAt: now() + ttlMs });
      totalBytes += bytes;
      while (entries.size > maxEntries || totalBytes > maxBytes) {
        remove(entries.keys().next().value);
      }
    },
    stats() {
      return { entries: entries.size, bytes: totalBytes };
    },
  };
}

module.exports = { createResponseCache };
