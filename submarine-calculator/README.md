# Roegatet Submarine Calculator

FFXIVの潜水艦構成・航路をブラウザだけで計算するツールです。

`index.html` をダブルクリックして開けば動作します。HTTPサーバー、インストール、ログイン、外部API接続は不要です。

## データと計算仕様

- 部品・ランク・海域: FFXIVゲーム内Excelシート由来（XIVAPIから取得して `data.js` に同梱）
- 構成能力・航行距離・航行時間: AutoRetainerの公開実装を参照して再実装
- 海域判定値: AutoRetainer `Sectors.cs` の公開データを同梱

AutoRetainer is licensed under the BSD 3-Clause License.

FINAL FANTASY XIV © SQUARE ENIX CO., LTD. All Rights Reserved.
