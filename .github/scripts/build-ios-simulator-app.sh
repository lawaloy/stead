#!/usr/bin/env bash
# Build an iOS Simulator .app. Expects mobile/ios already from expo prebuild.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
MOBILE="$ROOT/mobile"
DERIVED="${DERIVED_DATA_PATH:-${RUNNER_TEMP:-/tmp}/DerivedData}"
OUT_APP="${OUT_APP:-$MOBILE/.ci/ios/mobile.app}"

source "$ROOT/.github/ci.env"
# Simulator artifacts are validation builds, not deployable releases.
# Sentry's Expo plugin still adds upload phases to Release builds, so keep
# those phases from requiring production organization credentials here.
export SENTRY_DISABLE_AUTO_UPLOAD="${SENTRY_DISABLE_AUTO_UPLOAD:-true}"

prepare_dependencies() {
  test -d "$MOBILE/ios"
  cd "$MOBILE/ios"
  export BUNDLE_GEMFILE="$MOBILE/Gemfile"
  export BUNDLE_FROZEN=true
  # React Native uses ENTERPRISE_REPOSITORY as its supported Maven mirror
  # override for the prebuilt RN Core, dependencies, and Hermes archives.
  export ENTERPRISE_REPOSITORY="${ENTERPRISE_REPOSITORY:-$REACT_NATIVE_MAVEN_REPOSITORY}"
  # CocoaPods downloads RN artifacts with /usr/bin/curl --retry 2 and no stall
  # timeout, so a hung Maven transfer can sit until TCP dies. This CI-only
  # curlrc aborts a slow transfer and retries. CURL_HOME limits it to this
  # pod install; command-line --retry 2 still wins over retry = 5.
  curl_home="$(mktemp -d "${TMPDIR:-/tmp}/pod-curl.XXXXXX")"
  cat > "$curl_home/.curlrc" <<'EOF'
connect-timeout = 30
speed-limit = 10240
speed-time = 60
retry = 5
retry-delay = 5
retry-all-errors
EOF
  echo 'Using CI curlrc for pod install:'
  cat "$curl_home/.curlrc"
  CURL_HOME="$curl_home" bundle exec pod install
  rm -rf "$curl_home"
}

if [[ "${1:-}" == "--prepare-only" ]]; then
  prepare_dependencies
  exit 0
fi

test -d "$MOBILE/ios"
cd "$MOBILE/ios"
export BUNDLE_GEMFILE="$MOBILE/Gemfile"
export BUNDLE_FROZEN=true
if [[ "${IOS_PODS_PREPARED:-false}" != "true" ]]; then
  prepare_dependencies
fi

mkdir -p "$DERIVED"
defaults write com.apple.dt.XCBuild IgnoreFileSystemDeviceInodeChanges -bool YES

# The simulator still enforces keychain entitlements. An unsigned app makes
# SecureStore fail with -34018 and silently leaves sessions process-local.
# Use an ad-hoc simulator identity and a bundle-scoped keychain access group.
SIMULATOR_BUNDLE_ID="$(node -p "JSON.parse(require('node:fs').readFileSync('../app.json', 'utf8')).expo.ios.bundleIdentifier")"
SIMULATOR_ENTITLEMENTS="$DERIVED/SteadSimulator.entitlements"
/usr/libexec/PlistBuddy -c 'Clear dict' "$SIMULATOR_ENTITLEMENTS"
/usr/libexec/PlistBuddy -c "Add :application-identifier string $SIMULATOR_BUNDLE_ID" "$SIMULATOR_ENTITLEMENTS"
/usr/libexec/PlistBuddy -c 'Add :keychain-access-groups array' "$SIMULATOR_ENTITLEMENTS"
/usr/libexec/PlistBuddy -c "Add :keychain-access-groups:0 string $SIMULATOR_BUNDLE_ID" "$SIMULATOR_ENTITLEMENTS"

xcodebuild \
  -workspace mobile.xcworkspace \
  -scheme mobile \
  -configuration Release \
  -sdk iphonesimulator \
  -destination 'generic/platform=iOS Simulator' \
  -derivedDataPath "$DERIVED" \
  CODE_SIGNING_ALLOWED=YES \
  CODE_SIGN_STYLE=Manual \
  CODE_SIGN_IDENTITY=- \
  CODE_SIGN_ENTITLEMENTS="$SIMULATOR_ENTITLEMENTS" \
  COMPILER_INDEX_STORE_ENABLE=NO \
  ONLY_ACTIVE_ARCH=YES \
  IgnoreFileSystemDeviceInodeChanges=YES \
  build

APP_PATH="$DERIVED/Build/Products/Release-iphonesimulator/mobile.app"
test -d "$APP_PATH"
# The journey runner must not need Metro. Keeping the JavaScript bundle inside
# the simulator app materially reduces memory pressure on the small hosted Mac.
test -s "$APP_PATH/main.jsbundle"
codesign --verify "$APP_PATH"
# Simulator entitlements live in the Mach-O __TEXT section, separate from
# the macOS ad-hoc signature. Check every architecture in the published app.
SIMULATOR_ARCHS="$(xcrun lipo -archs "$APP_PATH/mobile")"
for SIMULATOR_ARCH in $SIMULATOR_ARCHS; do
  SIMULATOR_BINARY="$APP_PATH/mobile"
  if [[ "$SIMULATOR_ARCHS" != "$SIMULATOR_ARCH" ]]; then
    SIMULATOR_BINARY="$DERIVED/SteadSimulator.$SIMULATOR_ARCH.binary"
    xcrun lipo "$APP_PATH/mobile" -thin "$SIMULATOR_ARCH" -output "$SIMULATOR_BINARY"
  fi
  LOAD_COMMANDS="$DERIVED/SteadSimulator.$SIMULATOR_ARCH.load-commands.txt"
  EMBEDDED_ENTITLEMENTS="$DERIVED/SteadSimulator.$SIMULATOR_ARCH.entitlements.plist"
  xcrun otool -l "$SIMULATOR_BINARY" > "$LOAD_COMMANDS"
  node "$ROOT/scripts/ios-simulator-entitlements.mjs" "$SIMULATOR_BINARY" "$LOAD_COMMANDS" "$EMBEDDED_ENTITLEMENTS"
  test "$(plutil -extract application-identifier raw -o - "$EMBEDDED_ENTITLEMENTS")" = "$SIMULATOR_BUNDLE_ID"
  test "$(plutil -extract keychain-access-groups.0 raw -o - "$EMBEDDED_ENTITLEMENTS")" = "$SIMULATOR_BUNDLE_ID"
done
mkdir -p "$(dirname "$OUT_APP")"
rm -rf "$OUT_APP"
ditto "$APP_PATH" "$OUT_APP"
echo "Built $OUT_APP"
