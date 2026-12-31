# Native

## セットアップ

```sh
npm ci
```

Node.js 24 を使用します。

環境変数は用途ごとにコピーして使う
実際の値は `.env*.local` に書き、Git にコミットしない

```sh
# 開発用
cp .env.development.example .env.development.local

# 本番ビルド用
cp .env.production.example .env.production.local
```

### 環境変数

| 変数                          | 内容                              |
| ----------------------------- | --------------------------------- |
| `SERVER_URL`                  | アプリが接続するサーバーの URL    |
| `GOOGLE_MAPS_IOS_API_KEY`     | iOS の Google Maps SDK 用キー     |
| `GOOGLE_MAPS_ANDROID_API_KEY` | Android の Google Maps SDK 用キー |

Google Web サービス用のサーバーキーはサーバー側で管理し、アプリに含めない

## ディレクトリ構成

`native` と `backend` を同じ親ディレクトリに並べて clone する。
OpenAPI の正本は `backend/docs/openapi.yaml` に置く。
API の型を再生成するときは `npm run generate:api` を実行する。

```text
├── backend/
└── native/
```

## 開発ビルド

```sh
# iOS
npm run ios

# Android
npm run android

# 開発サーバーを起動する場合
npm run start
```

## CI/CD

PR、`main` への push、GitHub Release の公開で、Expo Doctor、Biome の lint と整形チェック、TypeScript の型チェック、Jest、Android・iOS の本番用バンドル生成を実行します。

PR では `ubuntu-latest` で Android のリリースビルド、`macos-latest` で iOS の Simulator 向けリリースビルドも検証します。

`main` に含まれるコミットをタグ付けして正式リリースを公開すると、CI の成功後に GitHub ホストランナーがそのコミットを署名付きでビルドします。Android の APK は同じ GitHub Release に添付し、AAB は Google Play の内部テストトラックに提出します。iOS は Xcode でアーカイブし、TestFlight 向けに App Store Connect へアップロードします。プレリリースは CI のみ実行します。

### GitHub の配布環境

**Settings → Environments → production** に登録します。

| 設定 | 種別 | 値 |
| --- | --- | --- |
| `SERVER_URL` | Variable | HTTPS の本番 API URL |
| `ANDROID_KEY_ALIAS` | Variable | Android キーストアのエイリアス |
| `ANDROID_KEYSTORE_BASE64` | Secret | Base64 形式の Android キーストア |
| `ANDROID_KEYSTORE_PASSWORD` | Secret | キーストアのパスワード |
| `ANDROID_KEY_PASSWORD` | Secret | Android 署名鍵のパスワード |
| `GOOGLE_PLAY_SERVICE_ACCOUNT_JSON` | Secret | 対象アプリの内部テストにリリースできるサービスアカウントの JSON |
| `IOS_DISTRIBUTION_CERTIFICATE_BASE64` | Secret | Base64 形式の Apple Distribution 証明書と秘密鍵の `.p12` |
| `IOS_DISTRIBUTION_CERTIFICATE_PASSWORD` | Secret | `.p12` のパスワード |
| `IOS_PROVISIONING_PROFILE_BASE64` | Secret | Base64 形式の App Store Connect 用 `.mobileprovision` |
| `APP_STORE_CONNECT_API_KEY_BASE64` | Secret | Base64 形式の App Store Connect チーム API キーの `.p8` |
| `APP_STORE_CONNECT_KEY_ID` | Variable | App Store Connect API の Key ID |
| `APP_STORE_CONNECT_ISSUER_ID` | Variable | App Store Connect API の Issuer ID |

地図を有効にする場合は `GOOGLE_MAPS_IOS_API_KEY` と `GOOGLE_MAPS_ANDROID_API_KEY` も Secret に登録し、対応するアプリに利用を制限します。

### ストアの初回設定

- **Google Play**。パッケージ名 `io.github.indiantotheright.michisugara` のアプリを Play Console に作成し、Play App Signing と内部テスターを設定します。最初の AAB の手動アップロードが必要な場合は、Actions の `android-release` 成果物から `michisugara.aab` を内部テストに登録します。GitHub の APK と Play 版を同じ端末で相互に上書き更新する場合は、Play App Signing に GitHub の APK と同じアプリ署名鍵を登録します。更新版の APK にも同じキーストアを使います。
- **TestFlight**。バンドル ID `io.github.indiantotheright.michisugara` を Apple Developer で登録し、同じ ID のアプリを App Store Connect に作成します。Apple Distribution 証明書に紐付けた App Store Connect 配布プロファイルを用意します。提出後は TestFlight で処理状況を確認し、テスターを割り当てます。

表示バージョンは `app.config.ts` の `version`、Android の `versionCode` と iOS の `buildNumber` は Actions の実行番号で管理します。アップロード前の失敗は **Re-run failed jobs** で再試行できます。アップロード後はストア上の同じビルド番号の処理状況を確認します。

- [Apple のアップロード手順](https://developer.apple.com/help/app-store-connect/manage-builds/upload-builds/)
- [Google Play の内部テスト](https://support.google.com/googleplay/android-developer/answer/9845334)
- [Android の署名と Play App Signing](https://developer.android.com/studio/publish/app-signing)
