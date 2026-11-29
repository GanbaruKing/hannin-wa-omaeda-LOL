'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { championLabel } = require('../src/presentation/champions');

test('チャンピオン名を日本語にする（ID と表示名が違うものも含む）', () => {
  assert.equal(championLabel('Jinx'), 'ジンクス');
  assert.equal(championLabel('MonkeyKing'), 'ウーコン');
  assert.equal(championLabel('FiddleSticks'), championLabel('Fiddlesticks'));
});

test('一覧に無い名前はそのまま返す', () => {
  assert.equal(championLabel('BrandNewChamp'), 'BrandNewChamp');
  assert.equal(championLabel('toString'), 'toString');
});
