'use strict';

/**
 * デモモード用の架空試合データ。
 * 実在のプレイヤーとは無関係。Riot API (match-v5) と同じ形のJSONを生成するので、
 * 本番と同じ正規化処理を通る。
 *
 * 各プレイヤーは [名前, チャンピオン, ロール, K, D, A, perf, vision] で記述し、
 * ダメージ・ゴールド・CS などはロール別の目安 × 試合時間 × perf から計算する。
 * perf: 1.0 = 平均的、0.6 = 不調、1.3 = 好調。vision は視界だけ別倍率にしたい時に使う。
 */

const DEMO_ACCOUNT = {
  puuid: 'demo-puuid-you',
  gameName: 'DemoPlayer',
  tagLine: 'DEMO',
};

// ロール別の 1分あたりの目安（データ生成用）
const PROFILE = {
  TOP: { dmg: 650, gold: 390, cs: 6.5, vision: 0.6, obj: 260 },
  JUNGLE: { dmg: 480, gold: 370, cs: 5.5, vision: 0.9, obj: 520 },
  MIDDLE: { dmg: 780, gold: 400, cs: 7.0, vision: 0.6, obj: 180 },
  BOTTOM: { dmg: 820, gold: 410, cs: 7.5, vision: 0.5, obj: 300 },
  UTILITY: { dmg: 300, gold: 260, cs: 1.2, vision: 2.0, obj: 50 },
};

let puuidCounter = 0;

function participant(row, teamId, win, minutes) {
  const [name, championName, role, kills, deaths, assists, perf, visionPerf = perf] = row;
  const profileRole = PROFILE[role] ? role : 'MIDDLE';
  const p = PROFILE[profileRole];
  const isYou = name === DEMO_ACCOUNT.gameName;
  puuidCounter += 1;
  const cs = Math.round(p.cs * minutes * perf);
  const isJungle = profileRole === 'JUNGLE';
  return {
    puuid: isYou ? DEMO_ACCOUNT.puuid : `demo-puuid-${puuidCounter}`,
    riotIdGameName: name,
    riotIdTagline: isYou ? DEMO_ACCOUNT.tagLine : 'JP1',
    championName,
    teamId,
    teamPosition: PROFILE[role] ? role : '',
    individualPosition: PROFILE[role] ? role : 'Invalid',
    win,
    kills,
    deaths,
    assists,
    totalDamageDealtToChampions: Math.round(p.dmg * minutes * perf),
    goldEarned: Math.round(p.gold * minutes * (0.7 + 0.3 * perf)),
    totalMinionsKilled: isJungle ? Math.round(cs * 0.15) : cs,
    neutralMinionsKilled: isJungle ? Math.round(cs * 0.85) : 0,
    visionScore: Math.round(p.vision * minutes * visionPerf),
    damageDealtToObjectives: Math.round(p.obj * minutes * perf),
    gameEndedInEarlySurrender: false,
  };
}

function match({ id, daysAgo, durationSec, blueWin, blue, red, remake = false }) {
  const minutes = durationSec / 60;
  const start = Date.UTC(2026, 10, 28, 12, 0, 0) - daysAgo * 24 * 60 * 60 * 1000;
  const participants = [
    ...blue.map((row) => participant(row, 100, blueWin, minutes)),
    ...red.map((row) => participant(row, 200, !blueWin, minutes)),
  ];
  if (remake) participants.forEach((p) => (p.gameEndedInEarlySurrender = true));
  return {
    metadata: { matchId: id, participants: participants.map((p) => p.puuid) },
    info: {
      gameCreation: start - 60000,
      gameStartTimestamp: start,
      gameEndTimestamp: start + durationSec * 1000,
      gameDuration: durationSec,
      queueId: 420,
      participants,
      teams: [
        { teamId: 100, win: blueWin },
        { teamId: 200, win: !blueWin },
      ],
    },
  };
}

function buildDemoMatches() {
  puuidCounter = 0;
  return [
    // 1. 標準的な負け試合。ボットが大きく崩れている
    match({
      id: 'DEMO_1001',
      daysAgo: 0,
      durationSec: 31 * 60 + 12,
      blueWin: false,
      blue: [
        ['Hanabi', 'Darius', 'TOP', 4, 6, 3, 0.95],
        ['Mochi', 'LeeSin', 'JUNGLE', 3, 5, 8, 0.9],
        ['DemoPlayer', 'Ahri', 'MIDDLE', 6, 4, 6, 1.0],
        ['Kurage', 'Jinx', 'BOTTOM', 2, 11, 4, 0.6],
        ['Tsukimi', 'Thresh', 'UTILITY', 0, 6, 11, 0.9, 1.0],
      ],
      red: [
        ['Sakura', 'Garen', 'TOP', 5, 3, 6, 1.05],
        ['Kaede', 'Vi', 'JUNGLE', 6, 4, 12, 1.1],
        ['Momiji', 'Syndra', 'MIDDLE', 8, 3, 9, 1.15],
        ['Hotaru', 'Kaisa', 'BOTTOM', 12, 2, 8, 1.3],
        ['Yuzu', 'Nautilus', 'UTILITY', 1, 4, 20, 1.0, 1.1],
      ],
    }),
    // 2. 勝ち試合（判定対象外）
    match({
      id: 'DEMO_1002',
      daysAgo: 1,
      durationSec: 27 * 60 + 40,
      blueWin: true,
      blue: [
        ['Shizuku', 'Sett', 'TOP', 5, 4, 7, 1.0],
        ['Kaminari', 'Viego', 'JUNGLE', 7, 3, 9, 1.1],
        ['DemoPlayer', 'Orianna', 'MIDDLE', 9, 2, 10, 1.2],
        ['Kirin', 'Ezreal', 'BOTTOM', 8, 3, 6, 1.1],
        ['Fuuka', 'Lulu', 'UTILITY', 1, 3, 18, 1.0, 1.1],
      ],
      red: [
        ['Arashi', 'Fiora', 'TOP', 4, 6, 2, 0.9],
        ['Kumo', 'Khazix', 'JUNGLE', 3, 7, 4, 0.85],
        ['Sora', 'Zed', 'MIDDLE', 5, 8, 3, 0.9],
        ['Umi', 'Caitlyn', 'BOTTOM', 2, 6, 5, 0.85],
        ['Kaze', 'Leona', 'UTILITY', 0, 5, 8, 0.9, 0.9],
      ],
    }),
    // 3. 負け試合。検索した本人（サポート）が最下位になるケース
    match({
      id: 'DEMO_1003',
      daysAgo: 2,
      durationSec: 24 * 60 + 5,
      blueWin: false,
      blue: [
        ['Ginga', 'Malphite', 'TOP', 2, 4, 5, 0.95],
        ['Hoshi', 'Graves', 'JUNGLE', 4, 5, 4, 0.95],
        ['Akari', 'Yasuo', 'MIDDLE', 5, 6, 3, 0.95],
        ['Mizore', 'Vayne', 'BOTTOM', 4, 5, 3, 0.95],
        ['DemoPlayer', 'Soraka', 'UTILITY', 0, 7, 2, 0.6, 0.45],
      ],
      red: [
        ['Tsubaki', 'Ornn', 'TOP', 3, 2, 10, 1.0],
        ['Hayate', 'Nidalee', 'JUNGLE', 7, 3, 8, 1.1],
        ['Rin', 'Viktor', 'MIDDLE', 6, 3, 7, 1.1],
        ['Nagi', 'Ashe', 'BOTTOM', 9, 4, 6, 1.15],
        ['Ibuki', 'Rakan', 'UTILITY', 2, 3, 17, 1.0, 1.05],
      ],
    }),
    // 4. リメイク（判定対象外）
    match({
      id: 'DEMO_1004',
      daysAgo: 3,
      durationSec: 3 * 60 + 20,
      blueWin: false,
      remake: true,
      blue: [
        ['Kogane', 'Shen', 'TOP', 0, 0, 0, 1.0],
        ['Midori', 'Amumu', 'JUNGLE', 0, 1, 0, 1.0],
        ['DemoPlayer', 'Lux', 'MIDDLE', 0, 0, 0, 1.0],
        ['Aoi', 'MissFortune', 'BOTTOM', 0, 0, 0, 1.0],
        ['Shiro', 'Janna', 'UTILITY', 0, 0, 0, 1.0],
      ],
      red: [
        ['Kuro', 'Mordekaiser', 'TOP', 0, 0, 0, 1.0],
        ['Akane', 'Warwick', 'JUNGLE', 1, 0, 0, 1.0],
        ['Ruri', 'Annie', 'MIDDLE', 0, 0, 0, 1.0],
        ['Hisui', 'Sivir', 'BOTTOM', 0, 0, 0, 1.0],
        ['Kohaku', 'Braum', 'UTILITY', 0, 0, 1, 1.0],
      ],
    }),
    // 5. 短時間（15分未満）の降参負け、ロール不明の味方あり → 信頼度「低」
    match({
      id: 'DEMO_1005',
      daysAgo: 4,
      durationSec: 14 * 60 + 30,
      blueWin: false,
      blue: [
        ['Kasumi', 'Teemo', 'TOP', 1, 4, 1, 0.8],
        ['Raiko', 'Shaco', '', 2, 5, 1, 0.75],
        ['DemoPlayer', 'Katarina', 'MIDDLE', 3, 3, 2, 0.95],
        ['Seiran', 'Lucian', 'BOTTOM', 1, 3, 2, 0.9],
        ['Tomoe', 'Morgana', 'UTILITY', 0, 2, 4, 0.95, 1.0],
      ],
      red: [
        ['Hiiro', 'Jax', 'TOP', 4, 1, 3, 1.15],
        ['Asagi', 'Elise', 'JUNGLE', 5, 2, 6, 1.2],
        ['Kon', 'LeBlanc', 'MIDDLE', 4, 2, 5, 1.1],
        ['Sumire', 'Draven', 'BOTTOM', 4, 1, 3, 1.2],
        ['Botan', 'Pyke', 'UTILITY', 1, 1, 9, 1.0, 1.0],
      ],
    }),
    // 6. 長めの勝ち試合
    match({
      id: 'DEMO_1006',
      daysAgo: 5,
      durationSec: 36 * 60 + 2,
      blueWin: true,
      blue: [
        ['Tokiwa', 'Camille', 'TOP', 6, 5, 8, 1.05],
        ['Ayame', 'Kayn', 'JUNGLE', 8, 6, 10, 1.05],
        ['DemoPlayer', 'Sylas', 'MIDDLE', 7, 6, 12, 1.0],
        ['Rindou', 'Xayah', 'BOTTOM', 10, 4, 9, 1.15],
        ['Fuji', 'Bard', 'UTILITY', 2, 7, 21, 1.0, 1.2],
      ],
      red: [
        ['Hagi', 'Aatrox', 'TOP', 7, 6, 5, 1.0],
        ['Kikyo', 'Hecarim', 'JUNGLE', 6, 7, 9, 0.95],
        ['Ominae', 'Akali', 'MIDDLE', 9, 7, 6, 1.0],
        ['Nadeshiko', 'Samira', 'BOTTOM', 5, 9, 6, 0.95],
        ['Kiku', 'Alistar', 'UTILITY', 1, 5, 14, 0.95, 1.0],
      ],
    }),
  ];
}

module.exports = { DEMO_ACCOUNT, buildDemoMatches };
