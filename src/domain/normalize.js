'use strict';

/**
 * Riot API (match-v5) の生データを、アプリ内部で使う共通形式 Match に変換する。
 * 評価アルゴリズムはこの共通形式だけを受け取るため、Riot 側の項目名が変わっても
 * 影響はこのファイルに閉じ込められる。
 *
 * Match = {
 *   matchId, queueId, startedAt (ms|null), durationSec (number|null), isRemake,
 *   teams: [{ teamId, win }],
 *   participants: [{
 *     puuid, riotId, championName, teamId, role, win,
 *     kills, deaths, assists, damageToChampions, goldEarned, cs,
 *     visionScore, damageToObjectives
 *   }]
 * }
 * 数値項目は取得できなかった場合 null（0 とは区別する）。
 */

const ROLES = ['TOP', 'JUNGLE', 'MIDDLE', 'BOTTOM', 'UTILITY'];

/** 有限の数値ならそのまま、そうでなければ null */
function num(value) {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function sumOrNull(...values) {
  const present = values.filter((v) => v !== null);
  return present.length ? present.reduce((a, b) => a + b, 0) : null;
}

function normalizeRole(p) {
  // teamPosition は「チーム内で割り当てられたロール」で最も信頼できる。
  // 空文字のときは individualPosition を補助的に使い、どちらも無ければ UNKNOWN。
  if (ROLES.includes(p.teamPosition)) return p.teamPosition;
  if (ROLES.includes(p.individualPosition)) return p.individualPosition;
  return 'UNKNOWN';
}

function normalizeParticipant(p) {
  const name = p.riotIdGameName || p.summonerName || '不明なプレイヤー';
  const riotId = p.riotIdTagline ? `${name}#${p.riotIdTagline}` : name;
  return {
    puuid: p.puuid,
    riotId,
    championName: p.championName || '不明',
    teamId: p.teamId,
    role: normalizeRole(p),
    win: p.win === true,
    kills: num(p.kills),
    deaths: num(p.deaths),
    assists: num(p.assists),
    damageToChampions: num(p.totalDamageDealtToChampions),
    goldEarned: num(p.goldEarned),
    // CS = レーンミニオン + 中立モンスター（ジャングルはこちらが主）
    cs: sumOrNull(num(p.totalMinionsKilled), num(p.neutralMinionsKilled)),
    visionScore: num(p.visionScore),
    damageToObjectives: num(p.damageDealtToObjectives),
    earlySurrender: p.gameEndedInEarlySurrender === true,
  };
}

function normalizeMatch(raw) {
  const info = raw && raw.info;
  if (!info || !Array.isArray(info.participants) || info.participants.length === 0) {
    throw new Error('試合データの形式が不正です');
  }

  // 2021年10月以前の試合は gameDuration がミリ秒。gameEndTimestamp が無い場合はミリ秒とみなす。
  let durationSec = num(info.gameDuration);
  if (durationSec !== null && info.gameEndTimestamp === undefined) {
    durationSec = durationSec / 1000;
  }

  const participants = info.participants.map(normalizeParticipant);

  const teamIds = [...new Set(participants.map((p) => p.teamId))];
  const teams = teamIds.map((teamId) => {
    const rawTeam = Array.isArray(info.teams) ? info.teams.find((t) => t.teamId === teamId) : null;
    const win = rawTeam ? rawTeam.win === true : participants.some((p) => p.teamId === teamId && p.win);
    return { teamId, win };
  });

  return {
    matchId: (raw.metadata && raw.metadata.matchId) || null,
    queueId: num(info.queueId),
    startedAt: num(info.gameStartTimestamp) ?? num(info.gameCreation),
    durationSec,
    isRemake: participants.some((p) => p.earlySurrender),
    teams,
    participants,
  };
}

module.exports = { normalizeMatch, ROLES };
