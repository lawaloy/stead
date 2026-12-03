#!/usr/bin/env bash
set -euo pipefail

device=$1
bundle_id=$2
stem=$3
fixtures=$(cd "$(dirname "$0")/.." && pwd)
build=$(mktemp -d)
installed=false
cleanup() {
  local status=$?
  if [[ $status != 0 && $installed == true ]]; then
    xcrun simctl uninstall "$device" "$bundle_id"
  fi
  rm -rf -- "$build"
}
trap cleanup EXIT

# Register a separate document source with iOS. Copying host files directly
# into Apple's private File Provider Storage can leave unresolvable item IDs.
app="$build/Pilot Statements.app"
mkdir "$app"
cat > "$app/Info.plist" <<PLIST
<plist version="1.0"><dict>
  <key>CFBundleIdentifier</key><string>$bundle_id</string>
  <key>CFBundleName</key><string>Pilot Statements</string>
  <key>CFBundleDisplayName</key><string>Pilot Statements</string>
  <key>CFBundleExecutable</key><string>StatementSource</string>
  <key>CFBundlePackageType</key><string>APPL</string>
  <key>CFBundleVersion</key><string>1</string>
  <key>CFBundleShortVersionString</key><string>1.0</string>
  <key>CFBundleSupportedPlatforms</key><array><string>iPhoneSimulator</string></array>
  <key>UIDeviceFamily</key><array><integer>1</integer><integer>2</integer></array>
  <key>UIFileSharingEnabled</key><true/>
  <key>LSSupportsOpeningDocumentsInPlace</key><true/>
</dict></plist>
PLIST
for ext in csv pdf; do
  cp "$fixtures/statement.$ext" "$app/$stem-$ext.$ext"
done
sdk=$(xcrun --sdk iphonesimulator --show-sdk-version)
xcrun --sdk iphonesimulator clang -target "$(uname -m)-apple-ios$sdk-simulator" \
  -fobjc-arc -framework Foundation "$fixtures/ios/main.m" -o "$app/StatementSource"
codesign --force --sign - "$app"
xcrun simctl install "$device" "$app"
installed=true
xcrun simctl launch --console "$device" "$bundle_id"
data=$(xcrun simctl get_app_container "$device" "$bundle_id" data)
for ext in csv pdf; do
  cmp "$fixtures/statement.$ext" "$data/Documents/$stem-$ext.$ext"
done
