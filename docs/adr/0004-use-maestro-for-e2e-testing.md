# ADR-0004: E2E テストに Maestro を使い、単体・画面テストは Jest と React Native Testing Library を継続する

## ステータス

採用

## 日付

2027-01-01

## 背景

Issue #4 と #5 で認証・プロフィール・退会確認の画面が増え、画面をまたぐ操作（登録、ログイン、セッション復元、表示名変更、退会）を端末に近い環境で確認する必要が出てきた。一方で、このアプリは Expo SDK 58 / React Native 0.88 で、すでに Jest と `@testing-library/react-native` のテストがあり、GitHub Actions で lint、型チェック、Jest、ネイティブビルドを実行している。

E2E や画像回帰テストのツールを増やすと保守と CI のコストが上がるため、採用するツールと範囲を決める必要がある。

## 選択肢

- 案 A: E2E に Maestro を使い、単体・画面テストは Jest と React Native Testing Library を継続する。画像回帰は必要になった時点で Maestro の `assertScreenshot` を限定的に使う。
- 案 B: Playwright ライクな TypeScript で書ける Mobilewright を導入する。
- 案 C: AI エージェント型の e2e.com を導入する。
- 案 D: gray-box の Detox を導入する。
- 案 E: Appium と WebdriverIO を導入する。
- 案 F: Jest の画面スナップショットや Chromatic などの画像回帰テストを標準にする。

## 決定

案 A を採用する。

E2E は Maestro を標準とし、単体・画面テストは Jest と React Native Testing Library を継続する。Jest の画面全体スナップショットは導入しない。画像回帰テストは、デザイン崩れの検出が必要になった段階で、安定した画面に限って Maestro の `assertScreenshot` を検討する。

## 理由

- Maestro は YAML で操作を書け、iOS と Android の両方を扱え、Expo 公式の E2E 手順でも使われている。2027-01-01 時点で CLI 2.14.0 を iOS シミュレータで動かし、ログインから退会確認までの操作を確認できた。
- Mobilewright は Playwright ライクな TypeScript で書けて Expo SDK 58 にも対応しているが、役割が Maestro と重複し、エコシステムもまだ小さい。チームの Playwright 習熟が高く、Maestro の YAML では扱いにくい操作が増えたときの乗り換え候補とする。
- e2e.com は AI エージェントと locator を組み合わせられるが、決まった認証・退会フローの回帰テストには AI モデルの設定、コスト、非決定性が増える。
- Detox は 2027-01-01 時点の公式対応が React Native 0.77〜0.84 で、このアプリの React Native 0.88 は公式対応外。Expo との連携もコミュニティ製のプラグインに頼る必要がある。
- Appium と WebdriverIO は実機やクラウドデバイスでの検証に強いが、今の段階ではセットアップと実行が重い。
- Jest の画面スナップショットは style や構造の変更で壊れやすく、差分のレビューも難しい。今の behavior ベースの画面テストを優先する。画像回帰テストは端末・OS 差が出るため、必要になった画面だけに絞る。

## 影響

- E2E のフローは `.maestro/` に置き、操作対象には `testID` を付けて日本語テキストへの依存を減らす。
- Maestro は Java 17 が必要なため、ローカルと CI の両方で Java 17 を指定する。iOS シミュレータでログインすると出るパスワード保存ダイアログは、フロー側で閉じるか抑止する。
- E2E は macOS ランナーやビルドを伴い重いため、最初は手動起動、ラベル起動、夜間実行などに限定し、毎 PR には入れない。バックエンドと結合できるまではモック API を使う。
- E2E のスクリーンショット、動画、JUnit レポートは GitHub Actions の `upload-artifact` で保存できる。失敗時を中心に 7〜14 日程度の保持とし、Actions のストレージ容量を圧迫しないようにする。
- 単体・画面テストは引き続き Jest と React Native Testing Library で書き、E2E は主要な流れの確認に限定する。

## 見直す条件

- Detox が React Native 0.88 以降を公式対応し、JavaScript で白箱の E2E を書きたいとき。
- Maestro の YAML では保守しづらい複雑な操作が増え、TypeScript で E2E を書きたいとき。
- AI による探索的テストや自然言語でのシナリオ作成が必要になったとき。
- 実機や複数端末での検証が必要になり、Appium やクラウドデバイスファームを導入するとき。
- デザイン崩れの継続的な検出が必要になり、Maestro の `assertScreenshot` や Chromatic を導入するとき。