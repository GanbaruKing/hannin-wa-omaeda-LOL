# チャンピオンアイコン

`public/img/champions/*.png` は Riot Games の Data Dragon **16.23.1** の公式アイコンです。デモに登場する60種類をローカルに同梱しています。

- データ仕様: https://developer.riotgames.com/docs/lol#data-dragon
- アイコン一覧: https://ddragon.leagueoflegends.com/cdn/16.23.1/data/en_US/champion.json
- 取得元: `https://ddragon.leagueoflegends.com/cdn/16.23.1/img/champion/{image.full}`

デモ側の名前 `LeBlanc` に対応する公式ファイル名は `Leblanc.png` です。同梱時に `LeBlanc.png` として保存しています。未同梱のチャンピオンは `src/presentation/champions.js` から公式CDNを参照します。取得できない場合は中立の代替アイコンを表示し、チャンピオン名は残します。

アイコン更新時は、上記JSONの `image.full` を確認して同梱画像と参照バージョンを更新してください。生成したコンセプト画像はアプリの素材には使用していません。権利表記は全画面のフッターにあります。
