# 犯人はお前だ！

League of Legends の**負けた試合**について、味方5人を独自の暫定スコアで採点し、いちばんスコアが伸びなかった1人を発表するエンターテインメント向けのWebアプリです。

> スコアは精度を検証していない暫定アルゴリズムによるものです。
> 「スコアが最も低い」ことは、敗戦の原因や責任がその人にあることを意味しません。

## 機能

- Riot ID（`名前#タグ`）でプレイヤーを検索
- 直近の試合の一覧を表示（判定できるのは負けた試合のみ）
- 最低評価者の発表演出と、味方5人の順位・スコア・判定理由を表示
- 架空データで動く**デモモード**（APIキー不要。公開環境はこのモードで動かす）

晒しを防ぐため、検索した本人以外のプレイヤーは Riot ID を表示せず、「ロール・チャンピオン名」で表示します。

## 動かし方

Node.js 22.9 以上が必要です。

```bash
npm install
npm start          # http://localhost:3000 （デモモード）
npm run dev        # ファイルを変更すると自動で再起動する
npm test
```

### 実データモード（ローカルでのみ使用）

1. [Riot Developer Portal](https://developer.riotgames.com/) で開発用キーを取得します（24時間で失効します）
2. `.env.example` をコピーして `.env` を作り、以下を設定します

   ```
   APP_MODE=live
   RIOT_API_KEY=RGAPI-xxxxxxxx
   ```
3. `npm start`

モードは `APP_MODE` だけで決まります。APIキーがあっても、自動で live モードに切り替わることはありません。
`NODE_ENV=production` で live モードを使うには、Riot の承認済みキーを取得したうえで `ALLOW_PUBLIC_LIVE=true` も設定する必要があります。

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
fixtures/demoMatches.js  デモ用の架空試合（Riot と同じ形式で生成）
views/                   Pug テンプレート
public/                  CSS と演出用の JS
docs/algorithm.md        評価方法・重み・既知の限界
test/                    自動テスト
```

設計上のポイント:

- **評価アルゴリズムは Riot API に依存しません。** 共通形式の `Match` だけを受け取るので、改良版や機械学習モデルに差し替えても、Web 側を変更する必要がありません。
- **データソースはデモ用と Riot API 用で同じメソッドを持ちます。** そのため、サービス層からはどちらを使っているかを区別せずに呼び出せます。

## 評価アルゴリズム

詳細は [docs/algorithm.md](docs/algorithm.md) にまとめています。概要は以下のとおりです。

- 比率の指標（キル関与率・ダメージ割合など）と、1分あたりに換算する指標（デス・ゴールド・CS・視界）を分けて扱う
- 各指標を「ロール別の目安」と「対面」の両方と比べる
- 相関の強い指標をグループにまとめ、二重に減点しない
- ロールごとに重みを変える（サポートは CS を評価しない など）

## 公開（Render）

`render.yaml` に設定があります。公開環境は `APP_MODE=demo` で動かし、APIキーは設定しません。

## 注意事項

- Riot の開発用キーは個人の開発用です。承認を受けずに一般公開しているサービスで使うことはできません。
- 実データを使って公開したり広告で収益化したりする場合は、Riot Developer Portal でプロダクト登録をして承認を受ける必要があります。あわせて、最新の Developer Policies と General Policies を確認してください。

---

犯人はお前だ！ isn't endorsed by Riot Games and doesn't reflect the views or opinions of Riot Games or anyone officially involved in producing or managing Riot Games properties. Riot Games, and all associated properties are trademarks or registered trademarks of Riot Games, Inc.
