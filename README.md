# Native

## セットアップ

```sh
npm install
```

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
