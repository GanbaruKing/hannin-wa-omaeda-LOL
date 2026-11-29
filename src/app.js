'use strict';

const path = require('node:path');
const express = require('express');
const helmet = require('helmet');
const { AppError } = require('./errors');
const { createRouter } = require('./routes');
const { createMatchService } = require('./services/matchService');
const { createDemoSource } = require('./sources/demoSource');
const { createRiotSource } = require('./sources/riotSource');
const { getEvaluator } = require('./evaluators');
const { championIcon, championLabel } = require('./presentation/champions');
const crypto = require('node:crypto');
const fs = require('node:fs');

/** CSS と JS の中身から短いハッシュを作る。中身が変われば値も変わる */
function computeAssetVersion() {
  const hash = crypto.createHash('sha256');
  for (const file of ['css/style.css', 'js/ui.js']) {
    const full = path.join(__dirname, '..', 'public', file);
    if (fs.existsSync(full)) hash.update(fs.readFileSync(full));
  }
  return hash.digest('hex').slice(0, 10);
}

const SERVICE_NAME = '犯人はお前だ！';

/**
 * Express アプリを組み立てる。listen はしない（テストから直接使えるようにするため）。
 * 依存（データソース・評価アルゴリズム）はここで1回だけ選んで注入する。
 */
function createApp(config, overrides = {}) {
  const source =
    overrides.source ||
    (config.mode === 'live'
      ? createRiotSource({ apiKey: config.riotApiKey, region: config.riotRegion })
      : createDemoSource());
  const evaluator = overrides.evaluator || getEvaluator();
  const matchService = createMatchService({ source, evaluator, matchCount: config.matchCount });

  const app = express();
  app.disable('x-powered-by');
  app.set('views', path.join(__dirname, '..', 'views'));
  app.set('view engine', 'pug');
  if (config.isProduction) app.set('trust proxy', 1); // Render はプロキシ経由

  app.use(helmet({ contentSecurityPolicy: { directives: {
    imgSrc: ["'self'", 'data:', 'https://ddragon.leagueoflegends.com'],
  } } }));
  app.use(express.static(path.join(__dirname, '..', 'public'), { maxAge: config.isProduction ? '1d' : 0 }));

  // 全テンプレートで使う共通の値
  app.locals.serviceName = SERVICE_NAME;
  app.locals.mode = config.mode;
  app.locals.algorithm = matchService.algorithm;
  app.locals.championIcon = championIcon;
  app.locals.championLabel = championLabel;
  app.locals.assetVersion = computeAssetVersion();
  app.locals.formatDate = (ms) =>
    ms
      ? new Intl.DateTimeFormat('ja-JP', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Tokyo' }).format(ms)
      : '日時不明';

  app.use(createRouter(matchService));

  app.use((req, res) => {
    res.status(404).render('error', { pageTitle: 'エラー', status: 404, message: 'ページが見つかりません' });
  });

  // Express 5 では async ルートで投げた例外もここに届く
  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, next) => {
    if (err instanceof AppError) {
      return res.status(err.status).render('error', { pageTitle: 'エラー', status: err.status, message: err.userMessage });
    }
    console.error(err);
    res.status(500).render('error', { pageTitle: 'エラー', status: 500, message: 'サーバーでエラーが発生しました' });
  });

  return app;
}

module.exports = { createApp, SERVICE_NAME };
