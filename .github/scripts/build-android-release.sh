#!/usr/bin/env bash
set -euo pipefail
umask 077

: "${ANDROID_KEYSTORE_BASE64:?Set the Android release keystore secret}"
: "${ANDROID_KEYSTORE_PASSWORD:?Set the Android keystore password secret}"
: "${ANDROID_KEY_ALIAS:?Set the Android signing key alias}"
: "${ANDROID_KEY_PASSWORD:?Set the Android signing key password secret}"

signing_dir=$(mktemp -d "$RUNNER_TEMP/android-signing.XXXXXX")
trap 'rm -rf "$signing_dir"' EXIT
export ANDROID_KEYSTORE_PATH="$signing_dir/release.jks"
printf '%s' "$ANDROID_KEYSTORE_BASE64" | base64 --decode > "$ANDROID_KEYSTORE_PATH"
unset ANDROID_KEYSTORE_BASE64

(
  cd android
  ./gradlew --no-daemon --init-script ../.github/scripts/android-signing.gradle \
    :app:assembleRelease :app:bundleRelease
)

release_dir="$RUNNER_TEMP/android-release"
mkdir -p "$release_dir"
cp android/app/build/outputs/apk/release/app-release.apk "$release_dir/michisugara.apk"
cp android/app/build/outputs/bundle/release/app-release.aab "$release_dir/michisugara.aab"

apksigner=$(find "$ANDROID_HOME/build-tools" -name apksigner | sort -V | tail -1)
"$apksigner" verify "$release_dir/michisugara.apk"
jarsigner -verify "$release_dir/michisugara.aab" > "$signing_dir/bundle-verification.txt"
grep -Fxq 'jar verified.' "$signing_dir/bundle-verification.txt"
