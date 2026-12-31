# ADR-0001: lint と formatter に Biome を使う

## ステータス

採用

## 日付

2026-12-31

## 背景

TypeScript の lint と formatter を何で揃えるかを決める必要がある。Expo SDK 58 の公式ドキュメントは ESLint + Prettier を案内しているが、このアプリはまだ小さく、Expo 固有の環境変数やルールに依存する箇所が少ない。

## 選択肢

- ESLint + Prettier: Expo 公式の構成。設定と依存が複数に分かれる。
- Biome: lint と formatter を 1 つのツール・設定で扱える。
- Oxlint + Oxfmt: 高速な Rust 製ツール。Oxlint は ESLint 互換ルールも多いが、Oxfmt はまだ 1.0 未満で React Native 向けの実績が少ない。

## 決定

lint と formatter に Biome を使う。型チェックは `tsc --noEmit`、テストは Jest を継続する。

## 理由

- lint と formatter の設定・依存を 1 つにまとめられ、この規模では運用が最も単純になる。
- Expo 公式の ESLint 設定に依存するコードが現時点でなく、移行しても失うルールが少ない。
- Oxlint + Oxfmt は速いが、Oxfmt が安定版ではなく、設定の検証コストが Biome より高い。

## 影響

- `npm run lint` と `npm run format` / `format:check` は Biome を使う。
- ESLint のプラグインや Prettier 固有の設定は使えなくなる。
- 型チェックとテストは引き続き TypeScript と Jest が担当する。

## 見直す条件

- Biome では検出できないルールが必要になったとき。
- Oxfmt が 1.0 になり、Expo / React Native での利用実績が十分になったとき。
