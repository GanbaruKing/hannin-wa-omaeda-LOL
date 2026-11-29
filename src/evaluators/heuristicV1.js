'use strict';

/**
 * heuristic-v1: 初期版の暫定評価アルゴリズム。
 * 計算方法・重み・限界の詳細は docs/algorithm.md を参照。
 *
 * 考え方
 *  1. 指標を「比率型（時間で割らない）」と「累積型（1分あたりに換算）」に分ける
 *  2. 各指標を「ロール別の期待値」と「対面（敵チームの同ロール）」の両方と比較する
 *  3. 相関の強い指標は同じグループにまとめ、グループ単位で1回だけ加点・減点する
 *  4. ロールごとにグループの重みを変える（例: サポートはCSを評価しない）
 *
 * 精度は未検証。スコアが最も低い = 敗戦の責任者、ではない。
 */

const ID = 'heuristic';
const VERSION = '1.2.0';

// ---- 判定条件 -------------------------------------------------------------
const REMAKE_MAX_SEC = 5 * 60; // これ以下はリメイク扱いで評価しない
const SHORT_GAME_SEC = 15 * 60; // これ未満は「短時間試合」として信頼度を下げる
const SIGNAL_CLIP = 2.5; // 1指標が極端な値でスコアを支配しないよう上限を設ける
const OPPONENT_SCALE_FACTOR = 1.4; // 2人の差は1人の値よりばらつくため、尺度を広げる（≈√2）
const MIN_COVERAGE = 0.7; // 評価に使えた重みの割合がこれ未満なら信頼度を下げる
const SCORE_SPREAD = 20; // 合成シグナル 1.0 = スコア 20 点分
// 最下位と下から2番目の差がこれ未満なら「僅差（似たり寄ったり）」とする（0.15 = スコア約3点分）。
// 判定は保留せず必ず1人を発表する。僅差かどうかは補足表示にだけ使う。
const CLOSE_MARGIN = 0.15;
const EXPLAIN_THRESHOLD = 0.05; // 寄与がこれより小さいグループは理由として挙げない（誤差レベルの指摘を避ける）

// ---- 指標定義 ---------------------------------------------------------------
// kind: 'ratio' = 既に比率なので時間で割らない / 'perMinute' = 試合時間で割る
const METRICS = {
  killParticipation: { label: 'キル関与率', kind: 'ratio', higherIsBetter: true, format: 'percent' },
  damageShare: { label: 'チーム内ダメージ割合', kind: 'ratio', higherIsBetter: true, format: 'percent' },
  objectiveShare: { label: 'チーム内オブジェクトダメージ割合', kind: 'ratio', higherIsBetter: true, format: 'percent' },
  deathsPerMin: { label: '1分あたりデス数', kind: 'perMinute', higherIsBetter: false, format: 'decimal2' },
  goldPerMin: { label: '1分あたりゴールド', kind: 'perMinute', higherIsBetter: true, format: 'integer' },
  csPerMin: { label: '1分あたりCS', kind: 'perMinute', higherIsBetter: true, format: 'decimal1' },
  visionPerMin: { label: '1分あたり視界スコア', kind: 'perMinute', higherIsBetter: true, format: 'decimal2' },
};

// 相関の強い指標は同じグループに入れ、グループ内で平均してから重みをかける。
// 例: ゴールドとCSはほぼ同じ情報なので「経済」1グループとして扱う。
// KDA はデスとキル関与を混ぜた指標なので採用せず、「関与」と「生存」に分解している。
const GROUPS = {
  participation: { label: '集団戦への関与', metrics: ['killParticipation'] },
  survival: { label: '生存', metrics: ['deathsPerMin'] },
  damage: { label: 'ダメージ', metrics: ['damageShare'] },
  economy: { label: '経済（ゴールド・CS）', metrics: ['goldPerMin', 'csPerMin'] },
  vision: { label: '視界', metrics: ['visionPerMin'] },
  objectives: { label: 'オブジェクト', metrics: ['objectiveShare'] },
};

// ロール別の期待値（mean）と1単位とみなす幅（scale）。
// ソロキュー中位帯の一般的な傾向をもとにした手動設定の初期値であり、統計的な推定値ではない。
const BASELINES = {
  TOP: {
    killParticipation: { mean: 0.45, scale: 0.12 },
    damageShare: { mean: 0.22, scale: 0.06 },
    objectiveShare: { mean: 0.2, scale: 0.08 },
    deathsPerMin: { mean: 0.18, scale: 0.08 },
    goldPerMin: { mean: 390, scale: 50 },
    csPerMin: { mean: 6.5, scale: 1.2 },
    visionPerMin: { mean: 0.6, scale: 0.3 },
  },
  JUNGLE: {
    killParticipation: { mean: 0.6, scale: 0.12 },
    damageShare: { mean: 0.17, scale: 0.06 },
    objectiveShare: { mean: 0.35, scale: 0.1 },
    deathsPerMin: { mean: 0.17, scale: 0.08 },
    goldPerMin: { mean: 370, scale: 50 },
    csPerMin: { mean: 5.5, scale: 1.2 },
    visionPerMin: { mean: 0.9, scale: 0.35 },
  },
  MIDDLE: {
    killParticipation: { mean: 0.52, scale: 0.12 },
    damageShare: { mean: 0.26, scale: 0.06 },
    objectiveShare: { mean: 0.13, scale: 0.07 },
    deathsPerMin: { mean: 0.17, scale: 0.08 },
    goldPerMin: { mean: 400, scale: 50 },
    csPerMin: { mean: 7.0, scale: 1.2 },
    visionPerMin: { mean: 0.6, scale: 0.3 },
  },
  BOTTOM: {
    killParticipation: { mean: 0.55, scale: 0.12 },
    damageShare: { mean: 0.27, scale: 0.06 },
    objectiveShare: { mean: 0.2, scale: 0.08 },
    deathsPerMin: { mean: 0.17, scale: 0.08 },
    goldPerMin: { mean: 410, scale: 50 },
    csPerMin: { mean: 7.5, scale: 1.2 },
    visionPerMin: { mean: 0.5, scale: 0.25 },
  },
  UTILITY: {
    killParticipation: { mean: 0.6, scale: 0.12 },
    damageShare: { mean: 0.1, scale: 0.05 },
    objectiveShare: { mean: 0.04, scale: 0.04 },
    deathsPerMin: { mean: 0.17, scale: 0.08 },
    goldPerMin: { mean: 260, scale: 40 },
    csPerMin: { mean: 1.2, scale: 0.8 },
    visionPerMin: { mean: 2.0, scale: 0.6 },
  },
};

// ロール別のグループ重み（各ロール合計 1.0）
const WEIGHTS = {
  TOP: { participation: 0.1, survival: 0.22, damage: 0.22, economy: 0.26, vision: 0.08, objectives: 0.12 },
  JUNGLE: { participation: 0.22, survival: 0.2, damage: 0.14, economy: 0.14, vision: 0.12, objectives: 0.18 },
  MIDDLE: { participation: 0.16, survival: 0.22, damage: 0.26, economy: 0.22, vision: 0.06, objectives: 0.08 },
  BOTTOM: { participation: 0.14, survival: 0.22, damage: 0.28, economy: 0.26, vision: 0.04, objectives: 0.06 },
  UTILITY: { participation: 0.26, survival: 0.24, damage: 0.08, economy: 0, vision: 0.36, objectives: 0.06 },
};

const KNOWN_ROLES = Object.keys(BASELINES);

// ロール不明の場合は全ロールの平均を使う（対面比較は行わない）
function averageOf(tables) {
  const result = {};
  for (const key of Object.keys(tables[0])) {
    const entry = tables[0][key];
    if (typeof entry === 'number') {
      result[key] = tables.reduce((s, t) => s + t[key], 0) / tables.length;
    } else {
      result[key] = {
        mean: tables.reduce((s, t) => s + t[key].mean, 0) / tables.length,
        scale: tables.reduce((s, t) => s + t[key].scale, 0) / tables.length,
      };
    }
  }
  return result;
}
BASELINES.UNKNOWN = averageOf(KNOWN_ROLES.map((r) => BASELINES[r]));
WEIGHTS.UNKNOWN = averageOf(KNOWN_ROLES.map((r) => WEIGHTS[r]));

const ROLE_LABELS = {
  TOP: 'トップ',
  JUNGLE: 'ジャングル',
  MIDDLE: 'ミッド',
  BOTTOM: 'ボット',
  UTILITY: 'サポート',
  UNKNOWN: 'ロール不明',
};

// ---- ユーティリティ ---------------------------------------------------------
const clip = (v, limit) => Math.max(-limit, Math.min(limit, v));
const isNum = (v) => typeof v === 'number' && Number.isFinite(v);

/** 分母が 0 や欠損なら null（「0%」と「計算不能」を区別する） */
function safeRatio(numerator, denominator) {
  if (!isNum(numerator) || !isNum(denominator) || denominator <= 0) return null;
  return numerator / denominator;
}

function sumField(players, field) {
  const values = players.map((p) => p[field]).filter(isNum);
  return values.length ? values.reduce((a, b) => a + b, 0) : null;
}

function formatValue(value, format) {
  switch (format) {
    case 'percent':
      return `${Math.round(value * 100)}%`;
    case 'integer':
      return `${Math.round(value)}`;
    case 'decimal1':
      return value.toFixed(1);
    default:
      return value.toFixed(2);
  }
}

// ---- 指標の計算 -------------------------------------------------------------
function computeMetrics(player, team, minutes) {
  const teamKills = sumField(team, 'kills');
  const kp =
    isNum(player.kills) && isNum(player.assists) ? safeRatio(player.kills + player.assists, teamKills) : null;
  return {
    // 比率型: 既にチーム内の割合なので、時間で割らない
    killParticipation: kp === null ? null : Math.min(kp, 1),
    damageShare: safeRatio(player.damageToChampions, sumField(team, 'damageToChampions')),
    objectiveShare: safeRatio(player.damageToObjectives, sumField(team, 'damageToObjectives')),
    // 累積型: 試合が長いほど増えるので、1分あたりに換算する
    deathsPerMin: safeRatio(player.deaths, minutes),
    goldPerMin: safeRatio(player.goldEarned, minutes),
    csPerMin: safeRatio(player.cs, minutes),
    visionPerMin: safeRatio(player.visionScore, minutes),
  };
}

/**
 * 1指標のシグナル（期待値・対面からの「良し悪し」を scale 単位で表した値。正 = 良い）。
 * 対面がいれば「ロール期待値との差」と「対面との差」を半々で合成する。
 */
function metricSignal(metricKey, value, opponentValue, baseline) {
  if (!isNum(value)) return null;
  const direction = METRICS[metricKey].higherIsBetter ? 1 : -1;
  const vsExpected = clip((direction * (value - baseline.mean)) / baseline.scale, SIGNAL_CLIP);
  if (!isNum(opponentValue)) {
    return { signal: vsExpected, vsExpected, vsOpponent: null };
  }
  const vsOpponent = clip(
    (direction * (value - opponentValue)) / (baseline.scale * OPPONENT_SCALE_FACTOR),
    SIGNAL_CLIP
  );
  return { signal: 0.5 * vsExpected + 0.5 * vsOpponent, vsExpected, vsOpponent };
}

/** 敵チームで同じロールの人がちょうど1人いれば対面とみなす */
function findOpponent(player, enemies) {
  if (player.role === 'UNKNOWN') return null;
  const candidates = enemies.filter((e) => e.role === player.role);
  return candidates.length === 1 ? candidates[0] : null;
}

// ---- 理由文の生成 -----------------------------------------------------------
function describeMetric(metricKey, detail, role) {
  const def = METRICS[metricKey];
  const reference = role === 'UNKNOWN' ? '全ロール平均' : ROLE_LABELS[role];
  const parts = [`${reference}の目安 ${formatValue(detail.expected, def.format)}`];
  if (isNum(detail.opponentValue)) {
    parts.push(`対面 ${formatValue(detail.opponentValue, def.format)}`);
  }
  return `${def.label} ${formatValue(detail.value, def.format)}（${parts.join('、')}）`;
}

/** グループ内で最も影響の大きい指標を代表として説明に使う */
function pickRepresentative(group, metricDetails, worst) {
  const candidates = group.metrics.filter((m) => metricDetails[m] && metricDetails[m].signal !== null);
  candidates.sort((a, b) =>
    worst ? metricDetails[a].signal - metricDetails[b].signal : metricDetails[b].signal - metricDetails[a].signal
  );
  return candidates[0] || null;
}

function buildExplanations(groupResults, metricDetails, role) {
  const scored = groupResults.filter((g) => g.contribution !== null && g.weight > 0);
  const weaknesses = scored
    .filter((g) => g.contribution < -EXPLAIN_THRESHOLD)
    .sort((a, b) => a.contribution - b.contribution)
    .slice(0, 2)
    .map((g) => {
      const metric = pickRepresentative(GROUPS[g.key], metricDetails, true);
      return `${g.label}: ${describeMetric(metric, metricDetails[metric], role)}`;
    });
  const strengths = scored
    .filter((g) => g.contribution > EXPLAIN_THRESHOLD)
    .sort((a, b) => b.contribution - a.contribution)
    .slice(0, 1)
    .map((g) => {
      const metric = pickRepresentative(GROUPS[g.key], metricDetails, false);
      return `${g.label}: ${describeMetric(metric, metricDetails[metric], role)}`;
    });
  return { weaknesses, strengths };
}

// ---- 本体 -------------------------------------------------------------------
function notEvaluable(reason) {
  return { algorithmId: ID, version: VERSION, evaluable: false, reason, confidence: null, notes: [], ranking: [] };
}

function evaluatePlayer(player, team, enemies, minutes) {
  const role = KNOWN_ROLES.includes(player.role) ? player.role : 'UNKNOWN';
  const baseline = BASELINES[role];
  const weights = WEIGHTS[role];
  const opponent = findOpponent(player, enemies);

  const metrics = computeMetrics(player, team, minutes);
  const opponentMetrics = opponent ? computeMetrics(opponent, enemies, minutes) : null;

  const metricDetails = {};
  for (const key of Object.keys(METRICS)) {
    const result = metricSignal(key, metrics[key], opponentMetrics ? opponentMetrics[key] : null, baseline[key]);
    metricDetails[key] = {
      value: metrics[key],
      expected: baseline[key].mean,
      opponentValue: opponentMetrics ? opponentMetrics[key] : null,
      signal: result ? result.signal : null,
    };
  }

  // グループ内の指標を平均 → 重みをかける。欠損グループは除外し、残りの重みで割り直す。
  let weightedSum = 0;
  let usedWeight = 0;
  let totalWeight = 0;
  const groupResults = Object.entries(GROUPS).map(([key, group]) => {
    const weight = weights[key];
    totalWeight += weight;
    const signals = group.metrics.map((m) => metricDetails[m].signal).filter(isNum);
    if (!signals.length || weight === 0) {
      return { key, label: group.label, weight, signal: null, contribution: null };
    }
    const signal = signals.reduce((a, b) => a + b, 0) / signals.length;
    weightedSum += weight * signal;
    usedWeight += weight;
    return { key, label: group.label, weight, signal, contribution: weight * signal };
  });

  const composite = usedWeight > 0 ? weightedSum / usedWeight : 0;
  const coverage = totalWeight > 0 ? usedWeight / totalWeight : 0;
  const score = Math.round(Math.max(0, Math.min(100, 50 + SCORE_SPREAD * composite)));
  const { weaknesses, strengths } = buildExplanations(groupResults, metricDetails, role);

  return {
    puuid: player.puuid,
    riotId: player.riotId,
    championName: player.championName,
    role,
    roleLabel: ROLE_LABELS[role],
    kills: player.kills,
    deaths: player.deaths,
    assists: player.assists,
    opponentChampion: opponent ? opponent.championName : null,
    composite,
    coverage,
    score,
    groups: groupResults,
    metrics: metricDetails,
    weaknesses,
    strengths,
  };
}

/**
 * @param {object} match normalizeMatch() の戻り値
 * @param {number} teamId 評価する（敗北した）チーム
 * @param {object} options scope='match' は両チームの参加者を比較する
 */
function evaluate(match, teamId, { scope = 'team' } = {}) {
  if (!match || !Array.isArray(match.participants)) return notEvaluable('試合データがありません');
  if (match.isRemake) return notEvaluable('リメイク（早期降参）になった試合は評価しません');
  if (!isNum(match.durationSec) || match.durationSec <= REMAKE_MAX_SEC) {
    return notEvaluable('試合時間が短すぎる、または不明なため評価しません');
  }
  const teamInfo = match.teams.find((t) => t.teamId === teamId);
  if (!teamInfo) return notEvaluable('指定されたチームが試合に存在しません');
  if (teamInfo.win) return notEvaluable('勝利したチームは評価の対象外です');

  const team = match.participants.filter((p) => p.teamId === teamId);
  const enemies = match.participants.filter((p) => p.teamId !== teamId);
  if (team.length < 2) return notEvaluable('チームの人数が足りないため比較できません');
  const participants = scope === 'match' ? match.participants : team;
  if (scope === 'match' && (match.teams.length !== 2 || team.length !== 5 || enemies.length !== 5)) {
    return notEvaluable('両チーム5人ずつの試合のみ評価できます');
  }

  const minutes = match.durationSec / 60;
  const notes = [];
  if (match.durationSec < SHORT_GAME_SEC) {
    notes.push('15分未満の短い試合のため、1分あたりの指標が偶然の影響を受けやすくなっています');
  }
  if (participants.some((p) => !KNOWN_ROLES.includes(p.role))) {
    notes.push('ロールが判定できない参加者がいるため、その人は全ロール平均の目安で評価し、対面比較を行っていません');
  }
  if (team.length !== 5) {
    notes.push(`チームの人数が ${team.length} 人のため、通常の5人での比較とは条件が異なります`);
  }

  const evaluated = participants.map((p) => p.teamId === teamId
    ? evaluatePlayer(p, team, enemies, minutes)
    : evaluatePlayer(p, enemies, team, minutes));
  if (evaluated.some((e) => e.coverage < MIN_COVERAGE)) {
    notes.push('一部の指標が取得できなかったため、残りの指標だけで評価しています');
  }

  // 高い順に並べる。同点時はデス/分が多い方を下位、それでも同じなら元の並び順で決める（毎回同じ結果になるように）。
  const order = new Map(participants.map((p, i) => [p.puuid, i]));
  evaluated.sort((a, b) => {
    if (b.composite !== a.composite) return b.composite - a.composite;
    const da = a.metrics.deathsPerMin.value ?? 0;
    const db = b.metrics.deathsPerMin.value ?? 0;
    if (da !== db) return da - db;
    return order.get(a.puuid) - order.get(b.puuid);
  });
  evaluated.forEach((e, i) => {
    e.rank = i + 1;
  });
  const lowest = evaluated[evaluated.length - 1];
  const runnerUp = evaluated[evaluated.length - 2];
  const margin = runnerUp.composite - lowest.composite;

  return {
    algorithmId: ID,
    version: VERSION,
    evaluable: true,
    scope,
    reason: null,
    confidence: notes.length ? 'low' : 'normal',
    notes,
    ranking: evaluated,
    lowest,
    // 最下位と下から2番目の合成シグナルの差（0以上）。isClose は表示用で、判定には影響しない
    margin,
    isClose: margin < CLOSE_MARGIN,
  };
}

module.exports = {
  id: ID,
  version: VERSION,
  evaluate,
  // テストとドキュメント用に公開
  _internal: { METRICS, GROUPS, BASELINES, WEIGHTS, ROLE_LABELS, metricSignal, computeMetrics },
};
