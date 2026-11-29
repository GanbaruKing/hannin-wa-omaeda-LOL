'use strict';

const { AppError } = require('../errors');
const { normalizeMatch } = require('../domain/normalize');

const QUEUE_LABELS = {
  400: 'ノーマル（ドラフト）',
  420: 'ランク（ソロ/デュオ）',
  440: 'ランク（フレックス）',
  450: 'ARAM',
  490: 'クイックプレイ',
};

const MATCH_ID_PATTERN = /^[A-Z0-9]{2,6}_\d{1,15}$/;

/** "名前#タグ" を検証して分解する。不正なら AppError(400) */
function parseRiotId(input) {
  const text = String(input || '').trim();
  const index = text.lastIndexOf('#');
  if (index <= 0) throw new AppError(400, 'Riot ID は「名前#タグ」の形式で入力してください');
  return validateRiotId(text.slice(0, index).trim(), text.slice(index + 1).trim());
}

function validateRiotId(gameName, tagLine) {
  const nameLength = [...(gameName || '')].length;
  if (nameLength < 3 || nameLength > 16 || /[#/\\?]/.test(gameName)) {
    throw new AppError(400, 'Riot ID の名前部分は3〜16文字で入力してください');
  }
  if (!/^[\p{L}\p{N}]{3,5}$/u.test(tagLine || '')) {
    throw new AppError(400, 'タグは英数字3〜5文字で入力してください');
  }
  return { gameName, tagLine };
}

/**
 * 画面表示用の名前。晒しを防ぐため、検索した本人以外は Riot ID を出さず
 * 「ロール・チャンピオン名」で表示する。
 */
function displayNameFor(entry, account) {
  if (entry.puuid === account.puuid) return `あなた（${account.gameName}#${account.tagLine}）`;
  return `${entry.roleLabel}・${entry.championName}`;
}

function formatKda(p) {
  const show = (v) => (v === null || v === undefined ? '-' : v);
  return `${show(p.kills)} / ${show(p.deaths)} / ${show(p.assists)}`;
}

function createMatchService({ source, evaluator, matchCount }) {
  async function loadMatch(matchId) {
    return normalizeMatch(await source.getMatch(matchId));
  }

  function summarize(match, puuid) {
    const me = match.participants.find((p) => p.puuid === puuid);
    if (!me) return null;
    const team = match.teams.find((t) => t.teamId === me.teamId);
    const win = team ? team.win : me.win;
    return {
      matchId: match.matchId,
      startedAt: match.startedAt,
      durationMin: match.durationSec ? Math.round(match.durationSec / 60) : null,
      durationLabel: match.durationSec > 0
        ? `${Math.floor(match.durationSec / 60)}:${String(Math.floor(match.durationSec % 60)).padStart(2, '0')}`
        : '—',
      queueLabel: QUEUE_LABELS[match.queueId] || 'その他のモード',
      championName: me.championName,
      role: me.role,
      kda: formatKda(me),
      win,
      isRemake: match.isRemake,
      canJudge: !win && !match.isRemake && match.durationSec > 300,
    };
  }

  return {
    mode: source.mode,
    algorithm: `${evaluator.id} v${evaluator.version}`,

    async getPlayerMatches(gameName, tagLine) {
      const account = await source.getAccount(gameName, tagLine);
      const ids = await source.getMatchIds(account.puuid, matchCount);
      const matches = [];
      // 一度に大量のリクエストを送らないよう、1試合ずつ順に取得する
      for (const id of ids) {
        try {
          const summary = summarize(await loadMatch(id), account.puuid);
          if (summary) matches.push(summary);
        } catch (err) {
          if (err instanceof AppError && err.status === 429) throw err;
          console.error(`[matches] ${id} の取得に失敗:`, err.message);
        }
      }
      return { account, matches };
    },

    async getMatchResult(gameName, tagLine, matchId) {
      if (!MATCH_ID_PATTERN.test(matchId)) throw new AppError(400, '試合IDの形式が不正です');
      const account = await source.getAccount(gameName, tagLine);
      const match = await loadMatch(matchId);
      const me = match.participants.find((p) => p.puuid === account.puuid);
      if (!me) throw new AppError(404, 'このプレイヤーが参加した試合ではありません');

      const summary = summarize(match, account.puuid);
      const evaluation = evaluator.evaluate(match, me.teamId, { scope: 'match' });
      if (evaluation.evaluable) {
        for (const entry of evaluation.ranking) {
          entry.displayName = displayNameFor(entry, account);
          entry.isYou = entry.puuid === account.puuid;
          entry.kda = formatKda(entry);
        }
      }
      return { account, summary, evaluation };
    },
  };
}

module.exports = { createMatchService, parseRiotId, validateRiotId };
