#!/usr/bin/env bash
set -euo pipefail
umask 077

: "${IOS_DISTRIBUTION_CERTIFICATE_BASE64:?Set the Apple Distribution certificate secret}"
: "${IOS_DISTRIBUTION_CERTIFICATE_PASSWORD:?Set the Apple Distribution certificate password secret}"
: "${IOS_PROVISIONING_PROFILE_BASE64:?Set the App Store provisioning profile secret}"
: "${APP_STORE_CONNECT_API_KEY_BASE64:?Set the App Store Connect API key secret}"
: "${APP_STORE_CONNECT_KEY_ID:?Set the App Store Connect key ID}"
: "${APP_STORE_CONNECT_ISSUER_ID:?Set the App Store Connect issuer ID}"

signing_dir=$(mktemp -d "$RUNNER_TEMP/ios-signing.XXXXXX")
keychain="$signing_dir/release.keychain-db"
api_key="$signing_dir/AuthKey_${APP_STORE_CONNECT_KEY_ID}.p8"
profile_path=
previous_keychains=()
while IFS= read -r previous_keychain; do
  previous_keychains+=("$previous_keychain")
done < <(security list-keychains -d user | sed -E 's/^[[:space:]]*"//; s/"$//')

cleanup() {
  security list-keychains -d user -s "${previous_keychains[@]}" || true
  security delete-keychain "$keychain" 2>/dev/null || true
  if [[ -n "$profile_path" ]]; then rm -f "$profile_path"; fi
  rm -rf "$signing_dir"
}
trap cleanup EXIT

printf '%s' "$IOS_DISTRIBUTION_CERTIFICATE_BASE64" | base64 -D > "$signing_dir/distribution.p12"
printf '%s' "$IOS_PROVISIONING_PROFILE_BASE64" | base64 -D > "$signing_dir/profile.mobileprovision"
printf '%s' "$APP_STORE_CONNECT_API_KEY_BASE64" | base64 -D > "$api_key"
unset IOS_DISTRIBUTION_CERTIFICATE_BASE64 IOS_PROVISIONING_PROFILE_BASE64 APP_STORE_CONNECT_API_KEY_BASE64

keychain_password=$(openssl rand -hex 24)
security create-keychain -p "$keychain_password" "$keychain"
security set-keychain-settings -lut 7200 "$keychain"
security unlock-keychain -p "$keychain_password" "$keychain"
security import "$signing_dir/distribution.p12" -k "$keychain" \
  -P "$IOS_DISTRIBUTION_CERTIFICATE_PASSWORD" -T /usr/bin/codesign -T /usr/bin/security
unset IOS_DISTRIBUTION_CERTIFICATE_PASSWORD
security set-key-partition-list -S apple-tool:,apple:,codesign: -s \
  -k "$keychain_password" "$keychain" > /dev/null
security list-keychains -d user -s "$keychain" "${previous_keychains[@]}"

security cms -D -i "$signing_dir/profile.mobileprovision" -o "$signing_dir/profile.plist"
team_id=$(/usr/libexec/PlistBuddy -c 'Print :TeamIdentifier:0' "$signing_dir/profile.plist")
profile_id=$(/usr/libexec/PlistBuddy -c 'Print :UUID' "$signing_dir/profile.plist")
app_identifier=$(/usr/libexec/PlistBuddy -c 'Print :Entitlements:application-identifier' "$signing_dir/profile.plist")
bundle_id=$(npx expo config --json | jq -er '.ios.bundleIdentifier')
if [[ "${app_identifier#*.}" != "$bundle_id" ]]; then
  echo "::error::The provisioning profile must match $bundle_id"
  exit 1
fi

profile_directory="$HOME/Library/Developer/Xcode/UserData/Provisioning Profiles"
mkdir -p "$profile_directory"
profile_path="$profile_directory/$profile_id.mobileprovision"
cp "$signing_dir/profile.mobileprovision" "$profile_path"

node .github/scripts/configure-ios-release.cjs "$team_id" "$profile_id" "$bundle_id" \
  | plutil -convert xml1 -o "$signing_dir/export.plist" -
archive="$RUNNER_TEMP/michisugara.xcarchive"
xcodebuild archive -workspace ios/app.xcworkspace -scheme app -configuration Release \
  -destination 'generic/platform=iOS' -archivePath "$archive"
xcodebuild -exportArchive -archivePath "$archive" -exportPath "$RUNNER_TEMP/ios-release" \
  -exportOptionsPlist "$signing_dir/export.plist" -allowProvisioningUpdates \
  -authenticationKeyPath "$api_key" -authenticationKeyID "$APP_STORE_CONNECT_KEY_ID" \
  -authenticationKeyIssuerID "$APP_STORE_CONNECT_ISSUER_ID"
