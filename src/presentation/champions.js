'use strict';

const fs = require('node:fs');
const path = require('node:path');

// Data Dragon 16.23.1。デモで使う画像は同梱し、それ以外は公式CDNから取得する。
const VERSION = '16.23.1';
const imageDir = path.join(__dirname, '../../public/img/champions');
const bundled = new Set(fs.existsSync(imageDir) ? fs.readdirSync(imageDir) : []);

function championIcon(championName) {
  const id = championName === 'FiddleSticks' ? 'Fiddlesticks' : championName;
  if (typeof id !== 'string' || !/^[A-Za-z0-9]+$/.test(id)) return '/img/champion-unknown.svg';
  const filename = `${id}.png`;
  return bundled.has(filename)
    ? `/img/champions/${filename}`
    : `https://ddragon.leagueoflegends.com/cdn/${VERSION}/img/champion/${filename}`;
}

module.exports = { championIcon };
