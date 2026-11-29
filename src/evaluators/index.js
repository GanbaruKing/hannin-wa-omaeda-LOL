'use strict';

/**
 * 評価アルゴリズムの登録所。
 * 新しいアルゴリズムは evaluate(match, teamId) を持つモジュールとして追加し、
 * ここに登録して DEFAULT_EVALUATOR を切り替える。Web 側の変更は不要。
 */
const heuristicV1 = require('./heuristicV1');

const evaluators = {
  [`${heuristicV1.id}@${heuristicV1.version}`]: heuristicV1,
};

const DEFAULT_EVALUATOR = `${heuristicV1.id}@${heuristicV1.version}`;

function getEvaluator(key = DEFAULT_EVALUATOR) {
  const evaluator = evaluators[key];
  if (!evaluator) throw new Error(`評価アルゴリズム ${key} は登録されていません`);
  return evaluator;
}

module.exports = { getEvaluator, DEFAULT_EVALUATOR };
