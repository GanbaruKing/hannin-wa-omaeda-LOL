'use strict';

const express = require('express');
const { parseRiotId, validateRiotId } = require('../services/matchService');
const { DEMO_ACCOUNT } = require('../../fixtures/demoMatches');
const { AppError } = require('../errors');

function playerPath(gameName, tagLine) {
  return `/players/${encodeURIComponent(gameName)}/${encodeURIComponent(tagLine)}`;
}

function createRouter(matchService) {
  const router = express.Router();
  const searchLocals = {
    demoAccount: DEMO_ACCOUNT,
    demoPath: playerPath(DEMO_ACCOUNT.gameName, DEMO_ACCOUNT.tagLine),
    riotId: '', fieldError: null,
  };

  router.get('/', (req, res) => {
    res.render('index', searchLocals);
  });

  // フォームの送信先。入力を検証して、きれいなURLにリダイレクトする
  router.get('/search', (req, res) => {
    try {
      const { gameName, tagLine } = parseRiotId(req.query.riotId);
      res.redirect(playerPath(gameName, tagLine));
    } catch (err) {
      if (!(err instanceof AppError)) throw err;
      res.status(err.status).render('index', {
        ...searchLocals, riotId: String(req.query.riotId || '').slice(0, 30), fieldError: err.userMessage,
      });
    }
  });

  router.get('/players/:gameName/:tagLine', async (req, res) => {
    const { gameName, tagLine } = validateRiotId(req.params.gameName, req.params.tagLine);
    const { account, matches } = await matchService.getPlayerMatches(gameName, tagLine);
    res.render('matches', { pageTitle: `${account.gameName}#${account.tagLine}`, account, matches, basePath: playerPath(account.gameName, account.tagLine) });
  });

  router.get('/players/:gameName/:tagLine/matches/:matchId', async (req, res) => {
    const { gameName, tagLine } = validateRiotId(req.params.gameName, req.params.tagLine);
    const result = await matchService.getMatchResult(gameName, tagLine, req.params.matchId);
    res.render('result', { pageTitle: '判定結果', ...result, basePath: playerPath(result.account.gameName, result.account.tagLine) });
  });

  router.get('/about', (req, res) => {
    res.render('about', { pageTitle: '評価の仕組み' });
  });

  return router;
}

module.exports = { createRouter };
