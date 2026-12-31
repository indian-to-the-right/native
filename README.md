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

`main` に含まれるコミットをタグ付けして正式リリースを公開すると、CI 成功後に Expo EAS がそのコミットをビルドします。Android の署名済み APK は同じ GitHub Release に `michisugara.apk` として添付されます。iOS ビルドは TestFlight 向けに App Store Connect へアップロードされます。テスターへの割り当ては App Store Connect で行います。プレリリースは CI のみ実行します。

### 初回の配布設定

1. チームの Expo アカウントで `npx eas-cli@28.5.0 login` と `npx eas-cli@28.5.0 init` を実行します。表示された `owner` と `extra.eas.projectId` を `app.config.ts` に追加します。
2. EAS の `production` 環境に `SERVER_URL` を登録します。配布ビルドには HTTPS の API URL が必要です。地図を使う場合は `GOOGLE_MAPS_IOS_API_KEY` と `GOOGLE_MAPS_ANDROID_API_KEY` も登録し、対応するアプリに利用を制限します。
3. `npx eas-cli@28.5.0 credentials --platform android` と `npx eas-cli@28.5.0 credentials --platform ios` で、Android のキーストアと iOS の配布証明書・プロビジョニングプロファイルを EAS に設定します。更新版の APK にも同じ Android キーストアを使います。
4. App Store Connect にバンドル ID `io.github.indiantotheright.michisugara` のアプリを登録し、Apple ID（数値）を文字列として `eas.json` の `submit.production.ios.ascAppId` に設定します。EAS に App Store Connect API キーを登録して、このアプリの提出に割り当てます。
5. GitHub の **Settings → Environments** に `production` を作り、EAS プロジェクトにアクセスできるトークンを `EXPO_TOKEN` シークレットに登録します。

公開するアプリのバージョンは `app.config.ts` の `version` で管理します。Android の `versionCode` と iOS の `buildNumber` は EAS がビルドごとに更新します。失敗時は GitHub Actions の **Re-run failed jobs** を使うと、配布済みのプラットフォームを維持したまま失敗したジョブを再実行できます。

- [EAS Build を CI で実行する](https://docs.expo.dev/build/building-on-ci/)
- [EAS の環境変数](https://docs.expo.dev/eas/environment-variables/usage/)
- [App Store Connect への提出設定](https://docs.expo.dev/submit/ios/)
