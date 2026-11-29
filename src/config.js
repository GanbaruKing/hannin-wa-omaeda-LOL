'use strict';

const VALID_MODES = ['demo', 'live'];

/**
 * 環境変数から設定を読み込む。
 * モードは APP_MODE で明示的に指定する（APIキーの有無では切り替えない）。
 * 不正な組み合わせは起動時にエラーにして、誤って公開環境で Riot API を叩くことを防ぐ。
 */
function loadConfig(env = process.env) {
  const mode = (env.APP_MODE || 'demo').trim().toLowerCase();
  if (!VALID_MODES.includes(mode)) {
    throw new Error(`APP_MODE は ${VALID_MODES.join(' / ')} のいずれかを指定してください（現在: ${env.APP_MODE}）`);
  }

  const isProduction = env.NODE_ENV === 'production';
  const riotApiKey = env.RIOT_API_KEY ? env.RIOT_API_KEY.trim() : null;

  if (mode === 'live') {
    if (!riotApiKey) {
      throw new Error('APP_MODE=live には RIOT_API_KEY が必要です');
    }
    if (isProduction && env.ALLOW_PUBLIC_LIVE !== 'true') {
      throw new Error(
        '本番環境での live モードは無効です。Riot の承認済みキーを取得した場合のみ ALLOW_PUBLIC_LIVE=true を設定してください'
      );
    }
  }

  const matchCount = Number.parseInt(env.MATCH_COUNT, 10);
  const cacheMb = Number.parseInt(env.RIOT_CACHE_MAX_MB, 10);
  const clientMax = Number.parseInt(env.CLIENT_RATE_LIMIT_PER_MINUTE, 10);

  return {
    mode,
    isProduction,
    port: Number.parseInt(env.PORT, 10) || 3000,
    riotApiKey: mode === 'live' ? riotApiKey : null,
    riotRegion: (env.RIOT_REGION || 'asia').trim().toLowerCase(),
    matchCount: Number.isFinite(matchCount) ? Math.min(Math.max(matchCount, 1), 20) : 10,
    // Riot APIキーの上限。製品版キーになったら RIOT_RATE_LIMITS=500:10,30000:600 のように変える
    riotRateLimits: parseRateLimits(env.RIOT_RATE_LIMITS),
    riotCacheMaxBytes: (Number.isFinite(cacheMb) && cacheMb > 0 ? cacheMb : 40) * 1024 * 1024,
    // 1人（IP）あたり1分間に許すプレイヤー検索・判定ページの回数（live モードのみ有効）
    clientRateLimit: { max: Number.isFinite(clientMax) && clientMax > 0 ? clientMax : 10, windowMs: 60000 },
  };
}

/** "20:1,100:120"（回数:秒 をカンマ区切り）を [{ max, windowMs }] に変換する */
function parseRateLimits(text) {
  if (!text) return [
    { max: 20, windowMs: 1000 },
    { max: 100, windowMs: 120000 },
  ];
  return text.split(',').map((part) => {
    const m = /^\s*(\d+)\s*:\s*(\d+)\s*$/.exec(part);
    if (!m || Number(m[1]) < 1 || Number(m[2]) < 1) {
      throw new Error(`RIOT_RATE_LIMITS の形式が不正です（例: 20:1,100:120）: ${part}`);
    }
    return { max: Number(m[1]), windowMs: Number(m[2]) * 1000 };
  });
}

module.exports = { loadConfig, VALID_MODES };
