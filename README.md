# 犯人はお前だ！

League of Legends の**負けた試合**について、両チーム10人を独自の暫定スコアで採点し、いちばんスコアが伸びなかった1人を発表するエンターテインメント向けのWebアプリです。

> スコアは精度を検証していない暫定アルゴリズムによるものです。
> 「スコアが最も低い」ことは、敗戦の原因や責任がその人にあることを意味しません。

## 機能

- Riot ID（`名前#タグ`）でプレイヤーを検索
- 直近の試合の一覧を表示（判定できるのは負けた試合のみ）
- 白い検索画面 → 試合一覧 → 大きな見出しと公式アイコンで1人を発表
- スコア・順位・判定理由は内部で計算（画面の詳細表示とBGMは未実装）
- 架空データで動く**デモモード**（APIキー不要。公開環境はこのモードで動かす）

発表ではチャンピオン名とアイコンだけを表示し、他プレイヤーの Riot ID は表示しません。敗北試合の参加者10人を比較するため、勝利側から選ばれる場合もあります。

`redesign` ブランチはリデザイン検討版です。`main` と公開環境への反映は別途行います。デモはトップのリンク、または `DemoPlayer#DEMO` の入力で試せます。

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

live モードでは、APIキーの上限を超えないように次の3つの仕組みが働きます（設定は `.env.example` を参照）。

- **利用者ごとの回数制限**: 1人（IP）あたり1分間に `CLIENT_RATE_LIMIT_PER_MINUTE` 回（既定10回）まで。超えると 429 と `Retry-After` を返します。
- **Riot への送信回数の管理**: `RIOT_RATE_LIMITS`（既定 `20:1,100:120`）を超えないよう送信を数え、短い待ちなら待ち、長い待ちなら利用者に「混雑中」と返します。Riot から 429 が返ったら、`Retry-After` の間は送信を止めます。製品版キーが承認されたら上限値を変更してください。
- **キャッシュの上限**: 応答を10分間保存します。件数（300件）とデータ量（`RIOT_CACHE_MAX_MB`、既定40MB）の上限を超えたら、最近使われていないものから捨てます。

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

`render.yaml` に設定があります。公開環境は `APP_MODE=demo` で動かし、APIキーは設定しません。既存の公開URL https://hannin-wa-omaeda.onrender.com は `redesign` ブランチからデプロイします。Render の Blueprint とサービスの接続ブランチは両方 `redesign` で、自動デプロイが有効です。`main` ブランチは維持します。

将来、確認用に別サービスを作る場合は、`redesign` ブランチの `render-redesign.yaml` を別の Blueprint として指定できます。サービス名は `hannin-wa-omaeda-redesign`、プランは Free、データは demo です。この設定は予備で、現在の公開サイトには使用していません。

## 注意事項

- Riot の開発用キーは個人の開発用です。承認を受けずに一般公開しているサービスで使うことはできません。
- 実データを使って公開したり広告で収益化したりする場合は、Riot Developer Portal でプロダクト登録をして承認を受ける必要があります。あわせて、最新の Developer Policies と General Policies を確認してください。

---

犯人はお前だ！ isn't endorsed by Riot Games and doesn't reflect the views or opinions of Riot Games or anyone officially involved in producing or managing Riot Games properties. Riot Games, and all associated properties are trademarks or registered trademarks of Riot Games, Inc.
