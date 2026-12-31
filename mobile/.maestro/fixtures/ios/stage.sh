#!/usr/bin/env bash
set -euo pipefail

device=$1
bundle_id=$2
stem=$3
ext=$4
case "$ext" in
  csv) label="Pilot CSV" ;;
  pdf) label="Pilot PDF" ;;
  *) echo "Unknown statement format: $ext" >&2; exit 1 ;;
esac
name="$stem-$ext.$ext"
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
app="$build/$label.app"
mkdir "$app"
cat > "$app/Info.plist" <<PLIST
<plist version="1.0"><dict>
  <key>CFBundleIdentifier</key><string>$bundle_id</string>
  <key>CFBundleName</key><string>$label</string>
  <key>CFBundleDisplayName</key><string>$label</string>
  <key>StatementFile</key><string>$name</string>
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
cp "$fixtures/statement.$ext" "$app/$name"
sdk=$(xcrun --sdk iphonesimulator --show-sdk-version)
xcrun --sdk iphonesimulator clang -target "$(uname -m)-apple-ios$sdk-simulator" \
  -fobjc-arc -framework Foundation "$fixtures/ios/main.m" -o "$app/StatementSource"
codesign --force --sign - "$app"
xcrun simctl install "$device" "$app"
installed=true
# The source stays running so Files can finish the picker copy. --console
# would wait for that process and never return.
xcrun simctl launch "$device" "$bundle_id"
data=$(xcrun simctl get_app_container "$device" "$bundle_id" data)
published=false
for _ in $(seq 1 50); do
  if [[ -f $data/Documents/$name ]] && cmp -s "$fixtures/statement.$ext" "$data/Documents/$name"; then
    published=true
    break
  fi
  sleep 0.1
done
if [[ $published != true ]]; then
  echo "Statement source did not publish $name" >&2
  exit 1
fi
