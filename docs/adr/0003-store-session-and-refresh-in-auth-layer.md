# ADR-0003: 認証状態管理に XState v5 を使い、セッション保存とトークン更新を AuthSession に集約する

## ステータス

採用

## 日付

2027-01-02

## 背景

Issue #4 で、ログイン後のトークンを端末の保護された領域（iOS の Keychain / Android の Keystore）に保存し、再起動時に復元する必要がある。アクセストークンが失効したときは更新リクエストを 1 回にまとめ、401 失効時は再ログインを案内し、429・500・通信障害時はセッションを保持する必要がある。また、復元中のログインやトークン更新中のログアウト、リクエスト中のアカウント切替など非同期競合による状態不整合を防ぐ必要がある。

一方で `src/api/client.ts` は OpenAPI の型を使う汎用の通信クライアントであり、認証状態の保存や更新の制御まで持たせると汎用性が下がる。

## 選択肢

- 案 A: `ApiClient` にトークン更新の再試行を含め、`expo-secure-store` の関数でセッションを保存する。
- 案 B: `ApiClient` はリクエストインターセプターを受け取れる汎用のまま残し、`AuthSession` 内の手書きフラグ・世代カウンタで状態を管理する。
- 案 C: `ApiClient` はインターセプターを受け取れる汎用のまま残し、認証の状態遷移（`loading` / `restoring` / `signedOut` / `signedIn.ready` / `signedIn.refreshing`）を XState v5（`xstate` + `@xstate/react`）のステートマシンで管理し、`AuthorizedApiClient` が `ApiClient` を継承して 401 時の 1 回再試行を担う。
- 案 D: `AsyncStorage` にセッションを保存する。

## 決定

案 C を採用する。セッションの保存には `expo-secure-store` を使い、**リフレッシュトークンだけ**を iOS の Keychain / Android の Keystore に保存する。アクセストークンはメモリだけに持つ。`createAuthMachine`（XState v5）が認証状態と進行中アクターのライフサイクル（復元中のログイン・更新中のログアウト時の自動キャンセル）を管理し、`AuthSession` が `neverthrow` の `Result` / `ResultAsync` で結果と失敗理由を返す。`AuthorizedApiClient` は `ApiClient` を継承し、インターセプターとして認証ヘッダー付与と同一セッション確認付きの 401 再試行を行う。更新が 401 で失敗したときだけ保存済みトークンを削除して `signedOut` にし、429・500・通信障害時は保存済みトークンを保持する。

## 理由

- XState v5 の状態遷移と `fromPromise` アクターの `AbortSignal` により、「復元中にログイン」「更新中にログアウト」「同時 401 の単一更新」を宣言的に表現でき、手書きフラグによる競合バグを防げる。
- `@xstate/react` の `useSelector` により、画面側は必要な状態スライスだけを購読でき、将来的なプロフィール更新（`ACCOUNT_UPDATED`）や走行記録の状態管理とも同じ流儀で揃えられる。
- `ApiClient` を認証状態に依存させず、インターセプター経由で `uploadPhoto` や `startRide` を含む全メソッドに同じ認証・再試行を適用できる。
- `AsyncStorage` は暗号化されないため、トークンの保存先には使わない。

## 影響

- `xstate` / `@xstate/react` と `expo-secure-store` を依存関係に追加する。`expo-secure-store` 追加によりネイティブの再ビルドが必要になる。
- 保護 API を呼ぶ画面は `AuthorizedApiClient` を使う。
- アクセストークンを永続化しないため、起動時はリフレッシュトークンでセッションを再取得する。
- ログアウト時に端末の保存領域を削除し、削除失敗かつサーバー失効失敗時は有効なトークンが端末に残るため `LogoutIncompleteError` を返して再試行可能にする。

## 見直す条件

- セッションの保存形式や有効期限の扱いを変えるとき。
- 認証以外のサーバーデータキャッシュが増え、TanStack Query 等と責務を整理するとき。
- `expo-secure-store` 以外の安全な保存手段が必要になったとき。
