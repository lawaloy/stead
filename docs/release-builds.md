# Release Builds

<details open>
<summary><strong>Show or hide document contents</strong></summary>

Stead does not use EAS. Native projects are generated with `expo prebuild`,
and release builds use the generated Gradle and Xcode Release configurations.
The manually dispatched [`release-build`](../.github/workflows/release-build.yml)
workflow builds them on GitHub-hosted runners.

## Running a build

Dispatch **release-build** from the Actions tab, or run:

```sh
gh workflow run release-build.yml --ref main \
  -f platform=android -f app_env=staging -f api_url=https://api.example.com
```

- `platform`: `all`, `android`, or `ios`. iOS uses a scarce macOS runner, so
  choose `android` when iOS output is not needed.
- `app_env`: embedded as `EXPO_PUBLIC_APP_ENV` (`staging` or `production`).
- `api_url`: embedded as `EXPO_PUBLIC_API_URL`; use the deployed HTTPS API.

The configuration job checks the release settings before allocating
platform runners. Both environments require an HTTPS API base with a
DNS hostname and no credentials, query or fragment. Production also
requires the repository variables `EXPO_PUBLIC_SUPPORT_EMAIL` and
`EXPO_PUBLIC_SENTRY_DSN`. Staging can omit both. A syntax check cannot
confirm that the API is reachable, support receives mail or Sentry
receives events. Verify each with the intended pilot build.

## Outputs

Artifacts are kept for seven days.

| Platform | Artifact                | Contents                                                                                                          |
| -------- | ----------------------- | ----------------------------------------------------------------------------------------------------------------- |
| Android  | `android-release-<env>` | `stead-release.apk`, `stead-release.aab`, `index.android.bundle.map`, and `SIGNING` (`debug-key` or `upload-key`) |
| iOS      | `ios-release-<env>`     | `Stead.xcarchive.zip` (unsigned device archive) and `main.jsbundle.map`                                           |

Builds never upload source maps to Sentry: `SENTRY_DISABLE_AUTO_UPLOAD=true`
is set for both platforms, and the maps are kept as artifacts.

## Signing

Production Android builds require all four repository secrets.

- `ANDROID_KEYSTORE_BASE64`: the upload keystore, base64-encoded
- `ANDROID_KEYSTORE_PASSWORD`
- `ANDROID_KEY_ALIAS`
- `ANDROID_KEY_PASSWORD`

The build script passes them to Gradle as Android Gradle Plugin injected
signing properties, so the generated project is not edited. An incomplete set fails before Gradle runs.
Only staging builds with all four secrets absent may use the generated
debug key for testing. Do not distribute those builds to pilot customers.

The iOS archive is built with code signing disabled. It proves the Release
configuration and JavaScript bundle compile, but it cannot be installed or
uploaded.

## Adding distribution later

1. Choose the pilot channel: TestFlight and Google Play internal testing, or
   direct APK installs.
2. Android: create an upload key, enroll in Play App Signing, add the four
   secrets above, and upload `stead-release.aab` manually or add an upload
   step.
3. iOS: add an Apple Distribution certificate (`.p12`) and an App Store
   provisioning profile as secrets, import them into a temporary keychain in
   the iOS job, archive with signing enabled, then run
   `xcodebuild -exportArchive` with an `ExportOptions.plist` and upload the IPA
   with an App Store Connect API key.
4. Sentry: create the project, set `SENTRY_ORG`, `SENTRY_PROJECT`, and the
   protected `SENTRY_AUTH_TOKEN` secret, and remove
   `SENTRY_DISABLE_AUTO_UPLOAD` from the build scripts so source maps and
   native symbols upload during the build.
5. Set app versions: `expo.version` in `mobile/app.json`, plus a build number
   that increases with every store upload.

</details>
