# ADR-0002: OpenAPI の型生成に Kubb を使う

## ステータス

採用

## 日付

2027-01-01

## 背景

native の Issue #3 で、`../backend/docs/openapi.yaml`（OpenAPI 3.1.0 / API v1.1.0、35操作）から TypeScript の型を再生成できるコマンドを用意する必要がある。OpenAPI の正本は backend リポジトリに置き、native にはコピーしない。

2027-01-01 時点で、npm・GitHub・公式ドキュメントを調べ、実際の仕様で生成を試した。

- `openapi-typescript` 7.13.0: npm で deprecation 告知、リポジトリはアーカイブ済み。GitHub issue で maintenance mode が告知されている（https://github.com/openapi-ts/openapi-typescript/issues/2874 ）。TypeScript の peer も `^5.x` で、このプロジェクトの TypeScript 6 と競合する。
- `@hey-api/openapi-ts` 0.99.0: 活発に更新されているが、Node.js 24 / TypeScript 6.0.3 の環境で CLI が `ts.SyntaxKind.AnyKeyword` の TypeError で起動しなかった（TypeScript 5.9.3 では起動）。
- `swagger-typescript-api` 13.15.0: 活発だが、README の対応形式は OpenAPI 3.0 / 2.0 で、OpenAPI 3.1 対応は未確定（https://github.com/acacode/swagger-typescript-api/discussions/1516 ）。今回の仕様は 3.1.0 なので採用しない。
- `orval` 8.57.0: 活発で、fetch クライアントまで生成できる。OpenAPI 3.1 対応も進められている（v8 系）。ただし認証ヘッダー、共通エラー、204、画像・multipart、冪等キーを揃えるには mutator と追加のラッパーが必要で、型だけ欲しい今回の用途には重い。
- `kubb` 5.45.7 + `@kubb/plugin-ts` 6.0.18: 活発で、OpenAPI 3.2 対応を掲げている（https://kubb.dev/docs/5.x/introduction/comparison ）。`pluginTs({ operations: 'export' })` で 35 操作のリクエスト・レスポンス型も出力でき、今回の仕様で生成に成功した（110 ファイル、すべて型定義）。
- 実績の目安（2027-01-01 時点の npm 週間ダウンロード数）: `openapi-typescript` 約 1,840 万、`@hey-api/openapi-ts` 約 625 万、`orval` 約 420 万、`swagger-typescript-api` 約 48 万、`kubb` 約 13 万 + `@kubb/plugin-ts` 約 45 万。Kubb は上記より利用数が少ないが、活発に更新されており、型生成専用で今回の要件に合う。
- `@openapitools/openapi-generator-cli` 2.45.0: Java 実行環境が必要で、この構成には重い。

## 選択肢

- 案 A: Kubb で型と操作型を生成し、通信処理は自前のクライアントで共通化する。
- 案 B: orval でクライアントごと生成し、認証・エラー・冪等キーを mutator で差し込む。
- 案 C: swagger-typescript-api で型を生成する。
- 案 D: openapi-typescript を TypeScript 5 に固定して使い続ける。

## 決定

案 A を採用する。`kubb.config.ts` が `../backend/docs/openapi.yaml` を読み、`npm run generate:api` で `src/api/generated/` に型を生成する。生成物はコミットし、通信処理は `src/api/client.ts` で共通化する。

## 理由

- OpenAPI 3.1.0 の仕様で実際に型と操作型を生成でき、TypeScript 6 と両立する。
- 型生成に責務を絞れるため、認証ヘッダー、画像・multipart・204、共通エラー、429 の `Retry-After`、カーソル終了、`Idempotency-Key` を自前クライアント 1 か所で扱える。
- `openapi-typescript` は非推奨・アーカイブ済み、`swagger-typescript-api` は OpenAPI 3.1 対応が未確定、`@hey-api/openapi-ts` は TypeScript 6 で起動しないため、現時点で採用しにくい。
- `orval` は週約 420 万 DL と利用実績が Kubb より多いが、クライアントまで生成するため、今回の共通通信要件を満たすには mutator と追加のラッパーが必要になる。Kubb は型生成専用で、公式が OpenAPI 3.2 対応を掲げており、今回の構成にそのまま収まる。

## 影響

- `kubb` と `@kubb/plugin-ts` を devDependency に追加する。
- 型生成コマンドは native と backend を同じ親ディレクトリに置く必要がある。
- 生成ファイル `src/api/generated/` は直接編集せず、OpenAPI を更新したらコマンドで再生成する。
- Biome の対象から `src/api/generated/` を除外する。

## 見直す条件

- `@hey-api/openapi-ts` が TypeScript 6 で動作するようになったとき。
- `swagger-typescript-api` が OpenAPI 3.1 対応を正式に表明したとき。
- Kubb の生成物が大きすぎる、または設定の保守が難しくなったとき。
- チームがより利用実績の多い Orval などへ寄せたいと判断したとき。
