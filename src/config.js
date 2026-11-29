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

  return {
    mode,
    isProduction,
    port: Number.parseInt(env.PORT, 10) || 3000,
    riotApiKey: mode === 'live' ? riotApiKey : null,
    riotRegion: (env.RIOT_REGION || 'asia').trim().toLowerCase(),
    matchCount: Number.isFinite(matchCount) ? Math.min(Math.max(matchCount, 1), 20) : 10,
  };
}

module.exports = { loadConfig, VALID_MODES };
