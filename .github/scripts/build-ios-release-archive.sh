#!/usr/bin/env bash
# Build an unsigned iOS device archive (.xcarchive) and its JavaScript source
# map. Expects mobile/ios from `expo prebuild`; reuses the simulator script's
# dependency preparation for the CocoaPods download safeguards.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
MOBILE="$ROOT/mobile"
DERIVED="${DERIVED_DATA_PATH:-${RUNNER_TEMP:-/tmp}/ReleaseDerivedData}"
OUT_DIR="${OUT_DIR:-$MOBILE/.ci/release/ios}"

source "$ROOT/.github/ci.env"
# Source maps are kept as workflow artifacts; Sentry upload is a later step.
export SENTRY_DISABLE_AUTO_UPLOAD=true

if [[ "${IOS_PODS_PREPARED:-false}" != "true" ]]; then
  bash "$ROOT/.github/scripts/build-ios-simulator-app.sh" --prepare-only
fi

mkdir -p "$OUT_DIR" "$DERIVED"
ARCHIVE="$OUT_DIR/Stead.xcarchive"
# The React Native bundle phase writes the composed Hermes source map here.
export SOURCEMAP_FILE="$OUT_DIR/main.jsbundle.map"
rm -rf "$ARCHIVE" "$SOURCEMAP_FILE"

cd "$MOBILE/ios"
export BUNDLE_GEMFILE="$MOBILE/Gemfile"
xcodebuild \
  -workspace mobile.xcworkspace \
  -scheme mobile \
  -configuration Release \
  -sdk iphoneos \
  -destination 'generic/platform=iOS' \
  -derivedDataPath "$DERIVED" \
  -archivePath "$ARCHIVE" \
  CODE_SIGNING_ALLOWED=NO \
  CODE_SIGNING_REQUIRED=NO \
  CODE_SIGN_IDENTITY= \
  COMPILER_INDEX_STORE_ENABLE=NO \
  archive

APP="$ARCHIVE/Products/Applications/mobile.app"
test -d "$APP"
test -s "$APP/main.jsbundle"
test -s "$SOURCEMAP_FILE"
echo "Built unsigned iOS archive $ARCHIVE"
