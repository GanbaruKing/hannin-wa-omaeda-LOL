'use strict';

const fs = require('node:fs');
const path = require('node:path');
const namesJa = require('./champion-names-ja.json');

// Data Dragon 16.23.1。デモで使う画像は同梱し、それ以外は公式CDNから取得する。
// 日本語名（champion-names-ja.json）も同じバージョンの ja_JP/champion.json から作成して同梱している。
const VERSION = '16.23.1';
const imageDir = path.join(__dirname, '../../public/img/champions');
const bundled = new Set(fs.existsSync(imageDir) ? fs.readdirSync(imageDir) : []);

/** Riot の championName と Data Dragon の ID の表記ゆれをそろえる */
function toId(championName) {
  return championName === 'FiddleSticks' ? 'Fiddlesticks' : championName;
}

function championIcon(championName) {
  const id = toId(championName);
  if (typeof id !== 'string' || !/^[A-Za-z0-9]+$/.test(id)) return '/img/champion-unknown.svg';
  const filename = `${id}.png`;
  return bundled.has(filename)
    ? `/img/champions/${filename}`
    : `https://ddragon.leagueoflegends.com/cdn/${VERSION}/img/champion/${filename}`;
}

/** 日本語のチャンピオン名。一覧に無い新チャンピオンなどは元の英語名を返す */
function championLabel(championName) {
  const id = toId(championName);
  return Object.hasOwn(namesJa, id) ? namesJa[id] : String(championName || '不明');
}

module.exports = { championIcon, championLabel };
