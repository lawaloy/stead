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

The repository variables `EXPO_PUBLIC_SENTRY_DSN` and
`EXPO_PUBLIC_SUPPORT_EMAIL` are embedded when set. Mobile error reporting stays
disabled while the DSN is empty.

## Outputs

Artifacts are kept for seven days.

| Platform | Artifact                | Contents                                                                                                          |
| -------- | ----------------------- | ----------------------------------------------------------------------------------------------------------------- |
| Android  | `android-release-<env>` | `stead-release.apk`, `stead-release.aab`, `index.android.bundle.map`, and `SIGNING` (`debug-key` or `upload-key`) |
| iOS      | `ios-release-<env>`     | `Stead.xcarchive.zip` (unsigned device archive) and `main.jsbundle.map`                                           |

Builds never upload source maps to Sentry: `SENTRY_DISABLE_AUTO_UPLOAD=true`
is set for both platforms, and the maps are kept as artifacts.

## Signing

Android upload signing is optional. Add these repository secrets to enable it:

- `ANDROID_KEYSTORE_BASE64`: the upload keystore, base64-encoded
- `ANDROID_KEYSTORE_PASSWORD`
- `ANDROID_KEY_ALIAS`
- `ANDROID_KEY_PASSWORD`

The build script passes them to Gradle as Android Gradle Plugin injected
signing properties, so the generated project is not edited. A keystore without
the other three values fails the build with a named error. With no keystore,
the Expo template signs release outputs with its debug key. Those builds
install for testing but cannot be uploaded to Google Play.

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
