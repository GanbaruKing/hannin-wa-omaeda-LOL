# 犯人はお前だ！

League of Legends の**負けた試合**について、両チーム10人を独自の暫定スコアで採点し、いちばんスコアが伸びなかった1人を発表するエンターテインメント向けのWebアプリです。


## 機能

- Riot ID（`名前#タグ`）でプレイヤーを検索
- 直近の試合の一覧を表示（判定できるのは負けた試合のみ）
- 白い検索画面 → 試合一覧 → 大きな見出しと公式アイコンで1人を発表
- スコア・順位・判定理由は内部で計算（画面の詳細表示は未実装）


## 動かし方

Node.js 22.9 以上が必要です。

```bash
npm install
npm start          # http://localhost:3000 （デモモード）
npm run dev        # ファイルを変更すると自動で再起動する
npm test
```


## 技術構成

| 用途 | 採用 | 理由 |
|---|---|---|
| サーバー | Express 5 | 情報が多く構成が単純。async 関数の中で投げた例外もエラーハンドラーで受け取れる |
| テンプレート | Pug | サーバー側で HTML を作るので、フロントのビルドが不要 |
| セキュリティヘッダー | helmet | CSP などの基本的なヘッダーを一括で設定する |
| HTTP | Node 標準の `fetch` | 追加ライブラリが要らない |
| 環境変数 | `node --env-file-if-exists` | dotenv が要らない |
| テスト | `node:test` + supertest | ほぼ標準機能だけで書ける |

データベースは使いません。Riot API の結果は、メモリ上に10分間だけキャッシュします。

## 構成とデータの流れ

```
ブラウザ ─▶ routes ─▶ matchService ─▶ source（demo / riot）  … 生データを取得
                          │
                          ├─▶ normalize    … Riot形式 → アプリ共通の Match 形式
                          ├─▶ evaluator    … Match → スコア・順位・理由
                          └─▶ Pug テンプレート ─▶ HTML
```

```
src/
  server.js              起動（listen だけ）
  app.js                 Express の組み立て。どのデータソース・評価器を使うかはここで決める
  config.js              環境変数の読み込みと検証
  errors.js              利用者に見せてよいエラー（AppError）
  routes/index.js        URL と画面の対応
  services/matchService.js  取得 → 正規化 → 評価 の流れをまとめる
  sources/demoSource.js  架空データ
  sources/riotSource.js  Riot API（キャッシュとエラー変換）
  domain/normalize.js    Riot のデータ → 共通形式
  evaluators/            評価アルゴリズム（交換可能）
  presentation/          公式チャンピオンアイコンの参照先
fixtures/demoMatches.js  デモ用の架空試合（Riot と同じ形式で生成）
views/                   Pug テンプレート
public/                  CSS と演出用の JS
docs/algorithm.md        評価方法・重み・既知の限界
docs/assets.md           アイコンの出典と更新方法
test/                    自動テスト
```





---

犯人はお前だ！ isn't endorsed by Riot Games and doesn't reflect the views or opinions of Riot Games or anyone officially involved in producing or managing Riot Games properties. Riot Games, and all associated properties are trademarks or registered trademarks of Riot Games, Inc.
