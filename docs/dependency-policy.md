# Dependency security policy

<<<<<<< HEAD
=======
<details open>
<summary><strong>Show or hide document contents</strong></summary>

>>>>>>> ae1e7831f6a80722d3e5301335ea8ca32f45fb08
Stead applies compatible dependency updates automatically and blocks pull
requests and scheduled audits on unaddressed high-severity production
vulnerabilities. Overrides must pin a specific patched release and have a test
that keeps the package metadata and lockfile synchronized.

<<<<<<< HEAD
=======
Full-tree moderate-or-higher audits are reports rather than release gates. The
audit wrapper's explicit `--report-only` mode still fails on registry,
execution, and malformed-report errors; it only converts successfully parsed
dependency findings into a successful reporting step. Workflows must not use
`continue-on-error` for audit commands.

## Expo Android startup compatibility

Stead pins `react-native-screens` 4.28.0 for the
[Android startup race fix](https://github.com/software-mansion/react-native-screens/pull/4413).
Expo SDK 57 recommends `~4.26.0`. The versioned `expo.install.exclude` entry
prevents that specific recommendation from undoing the fix during maintenance.
Remove it when Expo recommends a fixed release and verify both native journeys.

## Pull request automation

The repository's **PR metadata automation** Actions policy allows
`pull_request_target` for `.github/workflows/label.yml` and
`.github/workflows/greetings.yml`. Greetings also handles newly opened issues.
Both workflows use the API for metadata and run without a PR checkout.
The companion **Restrict privileged PR events outside metadata workflows**
policy covers every other workflow path and permits the other supported
events. Keep the two path lists complementary when renaming a workflow.
GitHub's public-repository default stopped blocking the old dependency
workflow when the first custom policy was installed.

Dependency Auto Prepare starts when GitHub requests the `ci` workflow for a
same-repository dependency PR, and again when a `ci` attempt starts. GitHub does
not emit `workflow_run` `requested` for re-runs, so `in_progress` covers them.
A concurrency group per head repository and branch serializes the duplicate
triggers from one attempt without cancelling a publication in progress. It
verifies the open PR, author, branch and head commit, then normalizes the API or
mobile lockfile with the default branch's tool settings. The publishing job can
update only the inspected branch at that commit. The caller passes secrets with
`secrets: inherit` and the reusable workflow reads `APP_PRIVATE_KEY` directly,
so a missing App key does not fail the run at startup. Publication instead fails
with an explicit error if `APP_ID` or `APP_PRIVATE_KEY` is empty. A newer push
gets its own preparation run.

## November 2026 alert remediation

API and mobile override vulnerable `glob` 9–14.0.5 releases to 14.0.7 for
[GHSA-3g3m-2fjr-6pw4](https://github.com/advisories/GHSA-3g3m-2fjr-6pw4),
and vulnerable `minimatch` 7–11.0.7 releases to 11.0.10 for
[GHSA-g3hv-75wg-m249](https://github.com/advisories/GHSA-g3hv-75wg-m249).
The selectors (extended in December 2026 for the later glob and minimatch advisories) leave legacy `minimatch` 3 consumers on their compatible API.
Lockfile guards check every resolved copy, and compatibility checks exercise
the glob and instrumentation APIs used by the tooling.

API also overrides `cross-spawn` to 7.1.2 because `@hey-api/shared` exact-pins 7.0.6\n(GHSA-ghv9-86vm-4v8m).\n\nPrisma 7.10.1 exact-pins `effect` 3.20.0 through `@prisma/config`. Stead
overrides it to the same-major 3.22.5 release, which includes the fix for
[GHSA-7589-6fvf-x4pw](https://github.com/advisories/GHSA-7589-6fvf-x4pw).
The API lockfile test keeps this pin synchronized. Remove the override when a
stable Prisma release depends on an `effect` version newer than 3.22.0.

Dependabot alerts #140 and #141 reference `deepmerge` advisory
GHSA-gcqx-w48m-w2h4 / CVE-2026-93753. On November 2, 2026, its assigning
authority rejected the CVE because it does not describe a security vulnerability;
see the [official CVE record](https://github.com/CVEProject/cvelistV5/blob/main/cves/2026/93xxx/CVE-2026-93753.json).
These alerts are classified as inaccurate using that record. GitHub's advisory
still lists no patched version. This disposition does not introduce a dependency
downgrade, a replacement package, or an audit exception.

>>>>>>> ae1e7831f6a80722d3e5301335ea8ca32f45fb08
## Temporary upstream exceptions

An exception is permitted only when no patched release exists, the affected
code is not reachable from customer-controlled runtime input, and the exception
has a near-term expiry. The machine-readable allowlist is
`.github/dependency-audit-exceptions.json`; `.github/scripts/audit-npm.mjs`
accepts only the exact advisory, workspace, propagated package names, and date
recorded there. Every other finding at the configured severity still fails CI.

<<<<<<< HEAD
As of October 3, 2026, Expo 57's build toolchain has two temporary exceptions:

| Advisory                                                                 | Package            | Exposure in Stead                                                                                                                                                                                          | Expiry / removal condition                                                                              |
| ------------------------------------------------------------------------ | ------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| [GHSA-vfj7-8cjw-p6xm](https://github.com/advisories/GHSA-vfj7-8cjw-p6xm) | `braces` 3.0.3     | Used through Metro to match repository/build paths. Stead does not pass customer input to Metro or ship Metro in the native application bundle.                                                            | October 17, 2026; remove immediately when a patched `braces` release is available through Expo/Metro.   |
| [GHSA-86w9-cpqp-85rv](https://github.com/advisories/GHSA-86w9-cpqp-85rv) | `node-forge` 1.4.0 | Used by Expo CLI's code-signing tooling during development/builds. Stead does not use it for API authentication or runtime signature verification, and it is not shipped in the native application bundle. | October 17, 2026; remove immediately when the upstream node-forge fix is released and consumed by Expo. |

The 20 mobile entries reported by npm are propagation through Expo, Metro, and
React Native from these two source advisories; they are not 20 independent
defects. GitHub currently lists no patched release for either source advisory.
=======
The allowlist retains the expired `braces` exception below for audit history and
has a time-limited `picomatch` exception while upstream has no patched release:

| Advisory                                                                 | Package        | Exposure in Stead                                                                                                                                                                      | Expiry / removal condition                                                                            |
| ------------------------------------------------------------------------ | -------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| [GHSA-vfj7-8cjw-p6xm](https://github.com/advisories/GHSA-vfj7-8cjw-p6xm) | `braces` 3.0.3 | Used through Metro to match repository/build paths. Stead does not pass customer input to Metro or ship Metro in the native application bundle.                                        | November 6, 2026; remove immediately when a patched `braces` release is available through Expo/Metro. |
| [GHSA-fc5q-39xc-vjpf](https://github.com/advisories/GHSA-fc5q-39xc-vjpf) | `picomatch`    | Used by Expo/Metro and test tooling for repository/build path matching. The app source does not call `picomatch`, accept customer glob patterns, or ship Metro/Jest in native bundles. | December 17, 2026; remove immediately when a patched release is available through Expo/Metro.         |

The mobile entries reported by npm are propagation through Expo, Metro, React
Native, Jest, and packages that peer on Expo from this source advisory; the
count reflects dependency paths rather than independent defects. GitHub and npm
currently list no patched `picomatch` release (4.0.7 is the latest published
version). The exception is limited to this advisory, the mobile workspace, the
enumerated affected package paths, and its expiry; remove it as soon as Expo or
Metro ships a patched dependency.

>>>>>>> ae1e7831f6a80722d3e5301335ea8ca32f45fb08
Do not run `npm audit fix --force`: its suggested Expo 44 / React Native 0.72
downgrades are incompatible with the supported Expo 57 stack and do not
constitute a safe remediation.

<<<<<<< HEAD
The API's Multer override is pinned to 2.4.0, the first release patched for
[GHSA-3pph-fpjx-jg34](https://github.com/advisories/GHSA-3pph-fpjx-jg34).
=======
The API's Multer override is pinned to 2.5.0, which includes the fixes for
[GHSA-3pph-fpjx-jg34](https://github.com/advisories/GHSA-3pph-fpjx-jg34) and
[GHSA-q7qp-rjg7-q26m](https://github.com/advisories/GHSA-q7qp-rjg7-q26m).

Mobile pins Expo CLI's compatible Zod alternative to 4.6.7, the first release
patched for
[GHSA-mrhx-c7xc-m3w5](https://github.com/advisories/GHSA-mrhx-c7xc-m3w5).
Expo CLI accepts Zod 4, but npm otherwise selected the vulnerable Zod 3 branch.

Mobile overrides `js-yaml` to 4.3.2 for `@istanbuljs/load-nyc-config` only (test
tooling via `babel-plugin-istanbul`). Its `js-yaml` 3 range pulled in `argparse` 1 and
`sprintf-js`, which has no release patched for
[GHSA-hp3w-g68c-fv3c](https://github.com/advisories/GHSA-hp3w-g68c-fv3c);
the package only calls `load()`, which `js-yaml` 4 keeps.

The mobile CocoaPods toolchain still depends on `activesupport` 7.2.4
through `cocoapods-core`, which requires `activesupport >= 5.0, < 8`.
[GHSA-8474-xrp6-wh69](https://github.com/advisories/GHSA-8474-xrp6-wh69)
is patched only in 8.0.5.2 and 8.1.4.1; Rails did not ship a 7.2 patch,
and CocoaPods 1.17.0 still has the `< 8` constraint. This is build-time
only (pod install), is not shipped in the app, and is not reachable from
customer input. Remove the limitation when CocoaPods allows Active
Support 8 or when a patched 7.2 release exists.

Mobile pins the CocoaPods `addressable` dependency to 2.10.0, which
patches [GHSA-8gmh-2hhj-2hv9](https://github.com/advisories/GHSA-8gmh-2hhj-2hv9)
and every Addressable advisory affecting 2.9.2 and earlier. The `~> 2.8` range from CocoaPods
allows that release.

## December 2026 alert remediation

API overrides `mysql2` to 3.25.0. Prisma 7.10.1 depends on `mysql2`, and
3.25.0 is the first release patched for
[GHSA-f763-mv98-7rv9](https://github.com/advisories/GHSA-f763-mv98-7rv9).
The API lockfile test keeps this pin synchronized. Remove the override when
Prisma depends on `mysql2` 3.25.0 or newer.

Mobile overrides `plist` to 5.2.2. Expo's config plugins reach `plist` 3.1.1
through `xcode` and `simple-plist`, and those parents still request the
vulnerable 3.x line. 5.2.2 includes the fix for
[GHSA-rwwr-mcmf-whxp](https://github.com/advisories/GHSA-rwwr-mcmf-whxp)
and the later parser fixes in the 5.x line, without the breaking defaults in
`plist` 6. `simple-plist` loads it with `require()`, which Node 24 supports.
Remove the override when `simple-plist` depends on `plist` 5.0.1 or newer.

Mobile also overrides `domutils` to 4.1.2. `react-native-svg` depends on
`css-select` 5, which still requests `domutils` 3. There is no patched 3.x
release for
[GHSA-42h4-gpjh-8xhf](https://github.com/advisories/GHSA-42h4-gpjh-8xhf).
`css-select` loads `domutils` as its default adapter, and the SVG parser
passes its own adapter. Remove the override when `css-select` depends on
`domutils` 4.1.0 or newer.

</details>
>>>>>>> ae1e7831f6a80722d3e5301335ea8ca32f45fb08
