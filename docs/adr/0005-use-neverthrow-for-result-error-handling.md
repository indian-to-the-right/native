# ADR-0005: API 通信と認証のエラー表現に neverthrow の ResultAsync を使い、ApiClient にインターセプターを導入する

## ステータス

採用

## 日付

2027-01-02

## 背景

`ApiClient` が失敗時に `ApiError` を `throw` する設計だと、認証のトークン更新やログアウト・退会のように「401 失効」「429/500・通信障害」「ローカル削除失敗」といった複数の失敗理由を分岐したい層で、`try/catch` と `instanceof ApiError` の詰め替えが散らばる。また、`ApiClient` を外側でラップすると `uploadPhoto` や `startRide` などのメソッドが乖離しやすい。

## 選択肢

- 案 A: `ApiClient` は `throw ApiError` のまま維持し、必要な箇所だけ自前の `Result` 型に変換する。
- 案 B: `neverthrow` を採用し、`ApiClient` の戻り値を `ResultAsync<T, ApiError>` に統一しつつ、リクエストインターセプターを注入可能にする。
- 案 C: `better-result` を採用する。
- 案 D: `Effect` を採用し、エラー・状態・DI を全面的に移行する。

## 決定

案 B を採用する。`neverthrow` の `Result` / `ResultAsync` を使い、`ApiClient` の各メソッドが `ResultAsync<T, ApiError>` を返すようにする。あわせて `ApiClient` に `interceptors` を導入し、認証ヘッダー付与や 401 再試行を `ApiClient` の全メソッドで共通利用できるようにする。

## 理由

- `neverthrow` は依存ゼロ・軽量で CJS/ESM 両対応のため、React Native（Metro/Hermes）および `jest-expo` で追加設定なしに安定動作する。
- `ApiClient` 自体が `ResultAsync` を返すことで、上位層から `try/catch` と `instanceof ApiError` の重複をなくし、複数の失敗理由を型として明示できる。
- `better-result` は ESM-only で `jest-expo` の変換設定追加が必要であり、実績・認知度面でも `neverthrow` が安定している。
- `Effect` は学習コストとパラダイム転換が大きく、現段階のモバイルアプリには過剰である。

## 影響

- `ApiClient` の呼び出し元は `isOk()` / `isErr()` または `andThen()` / `orElse()` で結果を扱う。
- 認証・プロフィールなど上位のサービス層も `neverthrow` の `Result` / `ResultAsync` で失敗理由を判別可能ユニオン型として表現できる。

## 見直す条件

- フォームや API レスポンスの実行時バリデーションを増やし、Zod 等との統合 helper を共通化する必要が出たとき。
- アプリ全体で高度な非同期パイプラインや DI コンテナが必要になり、`Effect` 等の採用を検討するとき。
