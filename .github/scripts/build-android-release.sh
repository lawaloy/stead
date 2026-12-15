#!/usr/bin/env bash
# Build an Android release APK and AAB plus the JavaScript source map.
# Expects mobile/android from `expo prebuild` and the locked SDK in .tmp.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
source "$ROOT/.github/ci.env"
MOBILE="$ROOT/mobile"
OUT_DIR="${OUT_DIR:-$MOBILE/.ci/release/android}"
SDK="${ANDROID_HOME:-$ROOT/.tmp/android-sdk}"

test -d "$MOBILE/android"
test -d "$SDK"
node "$ROOT/scripts/android-foojay.mjs"
# Source maps are kept as workflow artifacts. Uploading them to Sentry needs
# organization credentials and is a later, explicit setup step.
export SENTRY_DISABLE_AUTO_UPLOAD=true

# Optional upload signing through AGP's injected signing properties, so the
# generated Gradle project is not edited. Without a keystore the Expo template
# signs release outputs with its debug key: installable for testing, not for
# store upload.
signing_env=()
signing="debug-key"
if [[ -n "${ANDROID_KEYSTORE_BASE64:-}" ]]; then
  for name in ANDROID_KEYSTORE_PASSWORD ANDROID_KEY_ALIAS ANDROID_KEY_PASSWORD; do
    if [[ -z "${!name:-}" ]]; then
      echo "::error::$name is required when ANDROID_KEYSTORE_BASE64 is set." >&2
      exit 1
    fi
  done
  keystore_dir="$(mktemp -d "${RUNNER_TEMP:-/tmp}/android-signing.XXXXXX")"
  trap 'rm -rf "$keystore_dir"' EXIT
  printf '%s' "$ANDROID_KEYSTORE_BASE64" | base64 --decode > "$keystore_dir/upload.keystore"
  signing_env=(
    "ORG_GRADLE_PROJECT_android.injected.signing.store.file=$keystore_dir/upload.keystore"
    "ORG_GRADLE_PROJECT_android.injected.signing.store.password=$ANDROID_KEYSTORE_PASSWORD"
    "ORG_GRADLE_PROJECT_android.injected.signing.key.alias=$ANDROID_KEY_ALIAS"
    "ORG_GRADLE_PROJECT_android.injected.signing.key.password=$ANDROID_KEY_PASSWORD"
  )
  signing="upload-key"
fi
echo "Android release signing: $signing"

cd "$MOBILE/android"
env "${signing_env[@]}" \
  ANDROID_HOME="$SDK" \
  ANDROID_SDK_ROOT="$SDK" \
  ./gradlew app:assembleRelease app:bundleRelease \
  --init-script "$ROOT/.tmp/android-foojay/repository.init.gradle" \
  --no-daemon \
  --max-workers=2 \
  "-Dorg.gradle.internal.repository.initial.backoff=$GRADLE_REPOSITORY_INITIAL_BACKOFF_MS" \
  -Pandroid.builder.sdkDownload=false

APK="app/build/outputs/apk/release/app-release.apk"
AAB="app/build/outputs/bundle/release/app-release.aab"
MAP="app/build/generated/sourcemaps/react/release/index.android.bundle.map"
test -s "$APK"
test -s "$AAB"
test -s "$MAP"
mkdir -p "$OUT_DIR"
cp "$APK" "$OUT_DIR/stead-release.apk"
cp "$AAB" "$OUT_DIR/stead-release.aab"
cp "$MAP" "$OUT_DIR/index.android.bundle.map"
echo "$signing" > "$OUT_DIR/SIGNING"
echo "Built Android release outputs in $OUT_DIR"
