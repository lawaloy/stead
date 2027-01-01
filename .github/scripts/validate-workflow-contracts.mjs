import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { TOOLCHAIN } from '../../scripts/toolchain.mjs';

const readBlock = (source, startMarker, endMarker) => {
  const start = source.indexOf(startMarker);
  assert.notEqual(
    start,
    -1,
    `Missing workflow contract marker: ${startMarker}`,
  );

  const end = source.indexOf(endMarker, start);
  assert.notEqual(end, -1, `Missing workflow contract marker: ${endMarker}`);

  return source.slice(start, end);
};

const readQuotedItems = (source, startMarker, endMarker) =>
  [...readBlock(source, startMarker, endMarker).matchAll(/'([^']+)'/g)].map(
    ([, value]) => value,
  );

const [
  finishEntrypoint,
  finishReusable,
  prepareEntrypoint,
  prepareReusable,
  nativeWorkflow,
  nativeArtifactCleanupWorkflow,
  nativePathPolicy,
  ciWorkflow,
  dependencyAuditWorkflow,
  dependencyMaintenanceWorkflow,
  codeqlWorkflow,
  criticalNativeJourney,
  signInJourney,
  iosInput,
  androidJourney,
  iosBuild,
  nativeRunner,
  rootPackage,
] = await Promise.all([
  readFile('.github/workflows/dependency-auto-finish.yml', 'utf8'),
  readFile('.github/workflows/pr-auto-finish-reusable.yml', 'utf8'),
  readFile('.github/workflows/dependency-auto-prepare.yml', 'utf8'),
  readFile('.github/workflows/pr-auto-prepare-reusable.yml', 'utf8'),
  readFile('.github/workflows/native-ci.yml', 'utf8'),
  readFile('.github/workflows/native-artifact-cleanup.yml', 'utf8'),
  readFile('.github/native-ci-paths.yml', 'utf8'),
  readFile('.github/workflows/ci.yml', 'utf8'),
  readFile('.github/workflows/dependency-audit.yml', 'utf8'),
  readFile('.github/workflows/deps-maintenance.yml', 'utf8'),
  readFile('.github/workflows/codeql.yml', 'utf8'),
  readFile('mobile/.maestro/critical-native-journey.yaml', 'utf8'),
  readFile('mobile/.maestro/sign-in.yaml', 'utf8'),
  readFile('mobile/.maestro/input-text.yaml', 'utf8'),
  readFile('.github/scripts/run-android-native-journey.sh', 'utf8'),
  readFile('.github/scripts/build-ios-simulator-app.sh', 'utf8'),
  readFile('scripts/native-workflow.mjs', 'utf8'),
  readFile('package.json', 'utf8'),
]);

const triggerWorkflows = readQuotedItems(
  finishEntrypoint,
  'workflows:',
  'types:',
);
const requiredWorkflowContractBlock = readBlock(
  finishReusable,
  'const requiredWorkflowContracts = [',
  '];',
);
const requiredWorkflows = [
  ...requiredWorkflowContractBlock.matchAll(
    /name: '([^']+)',\s+path: '([^']+)'/g,
  ),
].map(([, name, path]) => ({ name, path }));
const dependencyAuditPaths = readQuotedItems(
  finishReusable,
  'const dependencyAuditPaths = [',
  '];',
);
const dependencyAuditTriggerPaths = readQuotedItems(
  dependencyAuditWorkflow,
  'pull_request:',
  'push:',
);

assert.deepEqual(
  triggerWorkflows,
  ['native-ci'],
  'Dependency auto-finish must have one aggregate trigger instead of one run per required workflow.',
);
assert.match(
  finishEntrypoint,
  /workflow_dispatch:[\s\S]*pull_number:[\s\S]*type: number/,
  'Dependency auto-finish must expose a lightweight recovery dispatch for a specific PR.',
);
assert.match(
  finishEntrypoint,
  /pull_number: \$\{\{ inputs\.pull_number \|\| 0 \}\}/,
  'The recovery dispatch must pass its PR number to the reusable readiness coordinator.',
);
assert.deepEqual(
  requiredWorkflows,
  [
    { name: 'ci', path: '.github/workflows/ci.yml' },
    { name: 'native-ci', path: '.github/workflows/native-ci.yml' },
    { name: 'CodeQL Advanced', path: '.github/workflows/codeql.yml' },
    {
      name: 'Dependency review',
      path: '.github/workflows/dependency-review.yml',
    },
    {
      name: 'Dependency Audit',
      path: '.github/workflows/dependency-audit.yml',
    },
  ],
  'Dependency auto-finish must retain every required workflow gate.',
);
assert.deepEqual(
  dependencyAuditPaths,
  dependencyAuditTriggerPaths,
  'Dependency auto-finish must expect the audit exactly when its pull-request path filter runs.',
);
assert.match(
  finishReusable,
  /normalizeWorkflowPath\(run\.path\)/,
  'Dependency readiness must identify workflows by stable workflow paths rather than dynamic run names.',
);
assert.match(
  finishReusable,
  /github\.rest\.pulls\.listFiles[\s\S]*contract\.expected\(changedFiles\)/,
  'Path-filtered workflows must be required from the current PR file set.',
);
assert.match(
  finishReusable,
  /if \(missingWorkflows\.length > 0 \|\| incompleteWorkflows\.length > 0\)[\s\S]*await sleep\(delayMs\);[\s\S]*continue;/,
  'The single auto-finish trigger must wait for remaining required workflows.',
);
assert.match(
  finishReusable,
  /core\.setFailed\([\s\S]*Required workflows failed[\s\S]*Rerun or dispatch Dependency Auto Finish/,
  'Failed required workflows must leave a visible, independently rerunnable readiness check.',
);
assert.match(
  finishReusable,
  /core\.setFailed\([\s\S]*Timed out waiting for required workflows/,
  'Dependency readiness must fail visibly instead of silently timing out.',
);
assert.match(
  prepareEntrypoint,
  /lane: auto/,
  'One dependency auto-prepare entrypoint must resolve both trusted lanes.',
);
assert.match(
  prepareEntrypoint,
  /workflow_run:\n\s+workflows: \[ci\][\s\S]*?\n\s+types: \[requested, in_progress\]/,
  'Dependency preparation must run from the default branch when PR CI is requested or an attempt starts, including re-runs.',
);
assert.doesNotMatch(
  readBlock(prepareReusable, '  prepare:\n', '  publish:\n'),
  /contents: write|pull-requests: write|secrets\.|create-github-app-token/,
  'Lockfile normalization must run without write credentials.',
);
assert.match(
  prepareEntrypoint,
  /concurrency:\n\s+group: dependency-auto-prepare-[\s\S]*?head_branch \}\}\n\s+cancel-in-progress: false/,
  'Dependency preparation must serialize per PR head branch without cancelling an in-flight publication.',
);
assert.match(
  prepareEntrypoint,
  /secrets: inherit/,
  'The preparation caller must inherit secrets so a missing App key cannot fail the run at startup.',
);
assert.doesNotMatch(
  prepareReusable,
  /secrets:\n\s+app_private_key|secrets\.app_private_key/,
  'The reusable preparation workflow must read the inherited APP_PRIVATE_KEY secret directly.',
);
assert.match(
  readBlock(prepareReusable, '  publish:\n', '  notify:\n'),
  /Require App credentials before publishing[\s\S]*::error::Dependency lockfile publication needs the APP_ID[\s\S]*exit 1/,
  'Publication must fail with an explicit error when the App ID or private key is empty.',
);
const workflowFilenames = await readdir('.github/workflows');
for (const removedEntrypoint of [
  'dependabot-auto-prepare.yml',
  'deps-maintenance-auto-prepare.yml',
])
  assert.ok(
    !workflowFilenames.includes(removedEntrypoint),
    `${removedEntrypoint} must remain consolidated into dependency-auto-prepare.yml.`,
  );
assert.match(
  ciWorkflow,
  /config:\n\s+name: CI Configuration/,
  'General CI must publish an unambiguous configuration check name.',
);
assert.match(
  nativeWorkflow,
  /run-name:[\s\S]*workflow_dispatch[\s\S]*inputs\.platform/,
  'Native runs must identify manual platform selection in the run name.',
);
assert.match(
  nativeWorkflow,
  /config:\n\s+name: Native CI Configuration/,
  'Native CI must publish an unambiguous configuration check name.',
);
assert.match(
  nativeWorkflow,
  /predicate-quantifier: some-with-excludes\n\s+filters: \.github\/native-ci-paths\.yml/,
  'native-ci must apply final test exclusions from the shared native path policy.',
);
assert.match(
  nativeArtifactCleanupWorkflow,
  /workflow_run:\n\s+workflows: \['native-ci'\]\n\s+types: \[completed\]/,
  'Native artifact cleanup must run only after native-ci reaches a terminal result.',
);
assert.match(
  nativeArtifactCleanupWorkflow,
  /permissions:\n\s+actions: write\n\s+contents: read\n\s+pull-requests: read/,
  'Native artifact cleanup must keep the least privileges needed to inspect heads and delete artifacts.',
);
assert.match(
  nativeArtifactCleanupWorkflow,
  /if \(run\.conclusion !== 'cancelled'\) return;[\s\S]*github\.rest\.actions\.deleteArtifact/,
  'Only cancelled runs can reach native artifact deletion.',
);
assert.doesNotMatch(
  nativeArtifactCleanupWorkflow,
  /actions\/checkout/,
  'Privileged workflow-run cleanup must never check out or execute pull-request code.',
);
assert.match(
  nativeArtifactCleanupWorkflow,
  /run\.event === 'pull_request'[\s\S]*github\.rest\.pulls\.get[\s\S]*pull\.state !== 'open'[\s\S]*pull\.head\.sha !== run\.head_sha[\s\S]*retaining its applications for rerun/,
  'Cancelled PR applications must be deleted only after the PR closes or advances.',
);
assert.match(
  nativeArtifactCleanupWorkflow,
  /github\.rest\.repos\.getBranch[\s\S]*branch\.commit\.sha === run\.head_sha[\s\S]*error\.status === 404/,
  'Cancelled branch applications must be retained at the current head and deleted after advancement or deletion.',
);
assert.match(
  nativeArtifactCleanupWorkflow,
  /appArtifactNames = new Set\(\[[\s\S]*'android-simulator-app'[\s\S]*'ios-simulator-app'[\s\S]*github\.rest\.actions\.listWorkflowRunArtifacts[\s\S]*run_id: run\.id[\s\S]*github\.rest\.actions\.deleteArtifact/,
  'Cleanup must target only simulator applications from the cancelled workflow run.',
);
assert.match(
  nativePathPolicy,
  /- 'api\/\*\*'[\s\S]*- '!api\/\*\*\/\*\.spec\.ts'[\s\S]*- '!api\/\*\*\/\*\.test\.ts'[\s\S]*- '!api\/test\/\*\*'[\s\S]*- '!api\/\*\*\/__tests__\/\*\*'/,
  'Native path policy must include API runtime changes while excluding API test-only changes.',
);
assert.match(
  nativePathPolicy,
  /- 'mobile\/src\/\*\*'[\s\S]*- '!mobile\/src\/__tests__\/\*\*'[\s\S]*- '!mobile\/src\/\*\*\/\*\.test\.\*'[\s\S]*- '!mobile\/src\/\*\*\/\*\.spec\.\*'/,
  'Native path policy must include mobile runtime changes while excluding mobile component tests.',
);
assert.match(
  ciWorkflow,
  /test:\n\s+name: api-test[\s\S]*name: Unit tests[\s\S]*npm run test -- --ci --runInBand[\s\S]*name: Database-backed API end-to-end tests/,
  'API test-only native exclusions require unit and database-backed e2e coverage on every PR.',
);
assert.match(
  ciWorkflow,
  /mobile-api-journey:[\s\S]*name: Exercise live mobile API client journey[\s\S]*mobile-test:[\s\S]*name: Unit tests\n\s+run: npm test -- --runInBand/,
  'Mobile test-only native exclusions require API-client journey and component coverage on every PR.',
);
assert.match(
  nativeWorkflow,
  /npm run native -- build --platform android/,
  'CI Android builds must reuse the local build command.',
);
assert.match(
  nativeWorkflow,
  /npm run native -- build --platform ios --project-ready/,
  'CI iOS builds must reuse the local build command after prebuild.',
);
assert.match(
  nativeWorkflow,
  /npm run native -- test --platform ios --database-ready/,
  'CI iOS journeys must reuse the local runner.',
);
const iosJourneyJob = nativeWorkflow
  .split('  native-ios:\n')[1]
  ?.split(/\n  [a-z][\w-]*:/)[0];
assert.doesNotMatch(
  iosJourneyJob ?? '',
  /--repeat/,
  'The iOS journey must run one complete journey without repeating the flow.',
);
assert.match(
  iosJourneyJob ?? '',
  /Restore iOS simulator app[\s\S]*ruby\/setup-ruby[\s\S]*if: steps\.ios-app-cache\.outputs\.cache-hit != 'true'[\s\S]*Cache iOS JavaScript transforms[\s\S]*npm ci --prefix mobile/,
  'iOS runs must rebuild in the journey job only after the simulator app cache misses.',
);
assert.doesNotMatch(
  iosJourneyJob ?? '',
  /Download iOS simulator app|Unpack iOS simulator app|ios_samples|matrix\.sample/,
  'The iOS journey job must build and test on one host without sampling or artifact transfer.',
);
assert.match(
  iosBuild,
  /-configuration Release[\s\S]*test -s "\$APP_PATH\/main\.jsbundle"/,
  'The iOS simulator artifact must embed JavaScript so its journey does not require Metro.',
);
assert.match(
  iosBuild,
  /SENTRY_DISABLE_AUTO_UPLOAD="\$\{SENTRY_DISABLE_AUTO_UPLOAD:-true\}"/,
  'Simulator builds must not require production Sentry upload credentials.',
);
assert.match(
  nativeRunner,
  /IOS_SIMULATOR_PREPARATION_TIMEOUT_MS/,
  'The iOS simulator preparation deadline must come from shared CI configuration.',
);
assert.match(
  TOOLCHAIN.IOS_SIMULATOR_PREPARATION_TIMEOUT_MS,
  /^\d+$/,
  'The shared iOS simulator preparation deadline must be milliseconds.',
);
assert.ok(
  Number(TOOLCHAIN.IOS_SIMULATOR_PREPARATION_TIMEOUT_MS) >=
    Number(TOOLCHAIN.IOS_DRIVER_STARTUP_TIMEOUT_MS),
  'Simulator preparation must allow at least the full iOS driver startup budget.',
);
assert.match(
  TOOLCHAIN.IOS_APP_PREFLIGHT_LAUNCH_TIMEOUT_MS,
  /^\d+$/,
  'The shared iOS preflight launch deadline must be milliseconds.',
);
assert.ok(
  Number(TOOLCHAIN.IOS_APP_PREFLIGHT_LAUNCH_TIMEOUT_MS) <
    Number(TOOLCHAIN.IOS_SIMULATOR_PREPARATION_TIMEOUT_MS),
  'A hung preflight launch must fail before the simulator preparation deadline.',
);
assert.match(
  nativeRunner,
  /\{ resetState = true \}[\s\S]*if \(appId && resetState\)[\s\S]*shutdown before reset[\s\S]*state reset[\s\S]*boot after reset[\s\S]*boot readiness[\s\S]*app installation/,
  'iOS journeys must reset persistent simulators before Maestro starts XCTest.',
);
assert.match(
  nativeRunner,
  /canReuseJobOwnedIosSimulator[\s\S]*GITHUB_ACTIONS === 'true'[\s\S]*GITHUB_RUN_ID[\s\S]*IOS_SIMULATOR_RECEIPT_ENV\.created[\s\S]*IOS_SIMULATOR_RECEIPT_ENV\.owner[\s\S]*IOS_SIMULATOR_RECEIPT_ENV\.udid/,
  'Skipping the iOS reset must require a fresh simulator receipt owned by the current Actions run.',
);
assert.match(
  nativeRunner,
  /consumeJobOwnedIosSimulatorReceipt[\s\S]*consumed\.has\(receipt\)[\s\S]*consumed\.add\(receipt\)[\s\S]*consumeJobOwnedIosSimulatorReceipt\(\s*env,\s*id/,
  'A job-owned iOS simulator receipt must be consumed before preparation so repeat attempts reset state.',
);
assert.match(
  signInJourney,
  /platform: Android[\s\S]*launchApp:\n\s+clearState: true[\s\S]*platform: iOS[\s\S]*launchApp:\n\s+clearState: false\n\s+clearKeychain: false\n\s+permissions: \{\}/,
  'The shared sign-in flow must clear Android state but preserve iOS state and avoid blanket permission grants.',
);
assert.doesNotMatch(
  signInJourney,
  /platform: iOS[\s\S]*launchApp:\n\s+clearState: true/,
  'iOS flows must not reinstall the application underneath a live XCTest driver.',
);
assert.match(
  androidJourney,
  /native-workflow\.mjs" test --platform android --android-runner container --database-ready/,
  'CI Android journeys must reuse the local runner.',
);
assert.equal(
  [...criticalNativeJourney.matchAll(/^- eraseText$/gm)].length,
  2,
  'Creating and editing an amount must use the standard clear operation.',
);
assert.match(
  await readFile('mobile/.maestro/fill-goal.yaml', 'utf8'),
  /file: input-text\.yaml[\s\S]*TEXT: Native journey goal[\s\S]*id: goal-name\n\s+text: Native journey goal/,
  'Goal input must use the shared input flow and verify the field before saving.',
);
assert.match(
  iosInput,
  /^appId: com\.lawaloy\.stead\r?\n---\r?\n/m,
  'Reusable Maestro flows must contain a config section before their commands.',
);
const maestroFlowFilenames = (await readdir('mobile/.maestro')).filter(
  (filename) => /\.ya?ml$/.test(filename),
);
const maestroFlows = new Map(
  await Promise.all(
    maestroFlowFilenames.map(async (filename) => [
      filename,
      await readFile(`mobile/.maestro/${filename}`, 'utf8'),
    ]),
  ),
);
for (const [owner, flow] of maestroFlows) {
  assert.doesNotMatch(
    flow,
    /eraseText:\s+\d+/,
    `${owner} must clear fields without hard-coded backspace counts.`,
  );
  for (const [, referenced] of flow.matchAll(
    /^\s*file:\s*([^\s#]+\.ya?ml)\s*$/gm,
  )) {
    const reusable = maestroFlows.get(referenced);
    assert.ok(
      reusable,
      `${owner} references missing Maestro flow ${referenced}.`,
    );
    const separator = reusable.indexOf('\n---');
    assert.ok(
      separator > 0 && /^appId:\s*\S+/m.test(reusable.slice(0, separator)),
      `${referenced} must define its own Maestro config section.`,
    );
  }
}
const pickStatement = maestroFlows.get('pick-statement.yaml');
assert.ok(pickStatement, 'pick-statement.yaml must exist.');
assert.equal(
  pickStatement.match(
    /tapOn:\s+id: '\$\{STATEMENT_STEM\}-\$\{EXT\}, \$\{EXT\}'/g,
  )?.length,
  1,
  'iOS Files must select the statement once, even while a copy is pending.',
);
assert.match(
  pickStatement,
  /point: 50%,25%\s+retryTapIfNoChange: false[\s\S]*visible: 'Open\|\$\{PICK_RESULT\}'[\s\S]*text: Open[\s\S]*notVisible:[\s\S]*visible: '\$\{PICK_RESULT\}'/,
  'Wait for the iOS picker to confirm or return, then verify the app result.',
);
assert.match(
  iosInput,
  /platform: iOS\n\s+commands:\n\s+- inputText: \$\{TEXT\}/,
  'iOS journey input must send the full field value in one driver request.',
);
assert.doesNotMatch(
  iosInput,
  /character-by-character|charAt/,
  'iOS journey input must not type one character per driver request.',
);
const replaceNote = maestroFlows.get('replace-transaction-note.yaml');
assert.ok(
  replaceNote,
  'The shared transaction note replacement flow must exist.',
);
assert.match(
  replaceNote,
  /point: '95%,50%'\s+retryTapIfNoChange: false\s+- waitForAnimationToEnd\s+- eraseText[\s\S]*platform: iOS[\s\S]*tapOn: Note[\s\S]*assertNotVisible:[\s\S]*tapOn:\s+id: \$\{FIELD\}[\s\S]*file: input-text\.yaml/,
  'Clear the note, dismiss the iOS keyboard, verify the empty field and refocus before typing.',
);
for (const [filename, field] of [
  ['critical-native-journey.yaml', 'transaction-note'],
  ['critical-native-journey.yaml', 'transaction-edit-note'],
  ['plan-balances-journey.yaml', 'transaction-note'],
]) {
  const flow = maestroFlows.get(filename);
  assert.ok(
    flow.includes(
      `file: replace-transaction-note.yaml\n    env:\n      FIELD: ${field}\n`,
    ),
    `${filename} must use the shared note replacement flow for ${field}.`,
  );
}
assert.match(
  nativeWorkflow,
  /scripts\/native-\*\.mjs/,
  'App caches must include the shared native build recipe.',
);
assert.match(
  TOOLCHAIN.NATIVE_BUILD_CACHE_SCHEMA,
  /^[1-9]\d*$/,
  'Native application cache schema must be an explicit positive integer.',
);
assert.match(
  nativeWorkflow,
  /android_build_fingerprint: \$\{\{ steps\.versions\.outputs\.android_build_fingerprint \}\}[\s\S]*ios_build_fingerprint: \$\{\{ steps\.versions\.outputs\.ios_build_fingerprint \}\}/,
  'Native CI must publish platform-specific build fingerprints.',
);
assert.match(
  nativeWorkflow,
  /maestro_version=.*MAESTRO_VERSION/,
  'CI must consume the shared Maestro version pin.',
);
const postgresCacheKey = nativeWorkflow
  .split('\n')
  .find((line) => line.includes('key: postgres-source-'));
assert.ok(postgresCacheKey, 'iOS must cache the pinned PostgreSQL build.');
for (const pin of ['postgres_version', 'postgres_sha256']) {
  assert.ok(nativeWorkflow.includes(`echo "${pin}=$${pin.toUpperCase()}"`));
  assert.ok(
    nativeWorkflow.includes(`${pin}: \${{ steps.versions.outputs.${pin} }}`),
  );
  assert.ok(postgresCacheKey.includes(`needs.config.outputs.${pin}`));
}
assert.ok(
  postgresCacheKey.includes(
    "hashFiles('.github/scripts/install-native-postgres.sh')",
  ) && !postgresCacheKey.includes('ci.env'),
  'Unrelated CI settings must not invalidate the PostgreSQL build.',
);
assert.match(
  codeqlWorkflow,
  /version=.*CODEQL_VERSION/,
  'CI must consume the shared CodeQL version pin.',
);
assert.match(
  codeqlWorkflow,
  /config-file: \.github\/codeql-config\.yml/,
  'CI must use the local CodeQL source scope.',
);
for (const feature of ['OVERLAY_ANALYSIS', 'DIFF_INFORMED_QUERIES'])
  assert.match(
    codeqlWorkflow,
    new RegExp(`CODEQL_ACTION_${feature}: 'false'`),
    'CI must use full analysis like the local CodeQL CLI.',
  );
for (const [output, pin] of [
  ['ram', 'CODEQL_RAM_MB'],
  ['threads', 'CODEQL_THREADS'],
]) {
  assert.match(codeqlWorkflow, new RegExp(`${output}=\\$${pin}`));
  assert.ok(
    codeqlWorkflow.includes(
      output + ': ${{ steps.toolchain.outputs.' + output + ' }}',
    ),
    `CI must consume the shared CodeQL ${output} setting.`,
  );
}
assert.equal(
  JSON.parse(rootPackage).scripts.validate,
  'node scripts/native-workflow.mjs verify',
  'The complete local gate must use the shared native runner.',
);
assert.equal(
  JSON.parse(rootPackage).scripts.native,
  'node scripts/native-workflow.mjs',
  'Native subcommands must share one public entry point.',
);
assert.match(
  ciWorkflow,
  /node scripts\/local-workflow\.mjs test:e2e --database-ready/,
  'CI API e2e must reuse the developer automation runner.',
);
assert.match(
  ciWorkflow,
  /node scripts\/local-workflow\.mjs test:journey --database-ready/,
  'CI mobile/API journey must reuse the developer automation runner.',
);
assert.match(
  ciWorkflow,
  /name: Install shared runner dependencies\n\s+working-directory: \.\n\s+run: npm ci/,
  'CI API e2e must install root dependencies before invoking the shared runner.',
);
assert.match(
  ciWorkflow,
  /name: Install API and mobile dependencies\n\s+run: \|\n\s+npm ci\n/,
  'CI mobile/API journey must install the shared root runner dependencies.',
);

const auditWrapperInvocation = /node \.\.\/\.github\/scripts\/audit-npm\.mjs/g;
assert.equal(
  [...dependencyAuditWorkflow.matchAll(auditWrapperInvocation)].length,
  4,
  'Dependency audits must use one parser for blocking gates and report-only findings.',
);
assert.equal(
  [...dependencyMaintenanceWorkflow.matchAll(auditWrapperInvocation)].length,
  4,
  'Dependency maintenance must use one parser for blocking gates and report-only findings.',
);
assert.match(
  dependencyAuditWorkflow,
  /name: Report moderate-or-higher full-tree vulnerabilities\n\s+if: always\(\)\n\s+run: node \.\.\/\.github\/scripts\/audit-npm\.mjs --audit-level=moderate --report-only/,
  'Full-tree audits must report findings without hiding audit execution failures.',
);
assert.match(
  dependencyMaintenanceWorkflow,
  /name: Mobile full-tree audit report\n\s+if: always\(\)\n\s+working-directory: mobile\n\s+run: node \.\.\/\.github\/scripts\/audit-npm\.mjs --audit-level=moderate --report-only/,
  'Maintenance full-tree audits must report findings without hiding audit execution failures.',
);
for (const filename of workflowFilenames) {
  if (!filename.endsWith('.yml')) continue;
  const workflow = await readFile(`.github/workflows/${filename}`, 'utf8');
  assert.doesNotMatch(
    workflow,
    /^\s*continue-on-error\s*:/m,
    `${filename} must express expected outcomes in the command contract, not suppress step failures.`,
  );
  for (const [, version] of workflow.matchAll(/node-version:\s*([^\r\n]+)/g))
    assert.ok(
      version.includes('outputs.node_version'),
      `${filename} must use the shared exact Node pin.`,
    );
}
assert.match(
  TOOLCHAIN.NODE_VERSION,
  /^\d+\.\d+\.\d+$/,
  'The shared Node baseline must select an exact patch.',
);
assert.match(
  nativeWorkflow,
  /java-version: \$\{\{ needs.config.outputs.java_version \}\}/,
  'Native CI must consume the exact shared Java build.',
);
assert.match(
  nativeWorkflow,
  /npm run native -- test --platform android --android-runner container/,
  'Native CI must reuse the locally tested controlled container runner.',
);
assert.match(
  nativeWorkflow,
  /npm run tools:install:android -- --accept-licenses/,
  'Native CI must provision the immutable Android SDK archive lock.',
);
const androidBuild =
  nativeWorkflow.split('  build-android:\n')[1]?.split(/\n  [a-z][\w-]*:/)[0] ??
  '';
assert.ok(androidBuild, 'Native CI must define the Android build job.');
assert.ok(
  androidBuild.indexOf('Restore Android simulator app') <
    androidBuild.indexOf('actions/setup-node@v4'),
  'Android CI must check for a complete cached APK before provisioning build tools.',
);
for (const setup of ['actions/setup-node@v4', 'actions/setup-java@v6']) {
  const section = androidBuild.slice(androidBuild.indexOf(`- uses: ${setup}`));
  assert.match(
    section.split(/\n\s+- (?:uses|name):/)[0],
    /if: steps\.android-app-cache\.outputs\.cache-hit != 'true'/,
    `${setup} must be skipped when the Android APK cache is complete.`,
  );
}
assert.match(
  androidBuild,
  /name: Cache Gradle dependencies and build outputs\n\s+if: steps\.android-app-cache\.outputs\.cache-hit != 'true'\n\s+uses: gradle\/actions\/setup-gradle@v5/,
  'Gradle setup must be skipped when the Android APK cache is complete.',
);
const nativeAndroidJob =
  nativeWorkflow
    .split('  native-android:\n')[1]
    ?.split(/\n  [a-z][\w-]*:/)[0] ?? '';
assert.ok(nativeAndroidJob, 'Native CI must define the Android journey job.');
assert.match(
  nativeAndroidJob,
  /uses: actions\/upload-artifact@v4\n\s+if: failure\(\)[\s\S]*name: android-native-journey-logs[\s\S]*\.tmp\/native-container\/\*\*\/attempts\.json/,
  'Android CI must retain journey evidence when a run fails.',
);
assert.equal(
  TOOLCHAIN.NATIVE_EVIDENCE_RETENTION_DAYS,
  '3',
  'Native journey evidence must retain a three-day debugging window.',
);
assert.match(
  nativeWorkflow,
  /native_evidence_retention_days: \$\{\{ steps\.versions\.outputs\.native_evidence_retention_days \}\}/,
  'Native CI must expose the shared evidence retention setting as a config output.',
);
assert.match(
  nativeWorkflow,
  /echo "native_evidence_retention_days=\$NATIVE_EVIDENCE_RETENTION_DAYS"/,
  'Native CI must read evidence retention from the shared toolchain pin.',
);
const androidEvidenceUpload = nativeAndroidJob.split(
  '      - uses: actions/upload-artifact@v4\n',
)[1];
assert.ok(
  androidEvidenceUpload,
  'Native Android CI must upload journey evidence.',
);
assert.match(
  androidEvidenceUpload,
  /!\.tmp\/native-container\/\*\*\/\*\.bundle[\s\S]*!\.tmp\/native-container\/\*\*\/\*\.apk[\s\S]*!\.tmp\/native-container\/\*\*\/\*\.aab[\s\S]*!\.tmp\/native-container\/\*\*\/\*\.zip/,
  'Android evidence must exclude generated bundles and application archives.',
);
assert.match(
  androidEvidenceUpload,
  /if-no-files-found: error[\s\S]*retention-days: \$\{\{ needs\.config\.outputs\.native_evidence_retention_days \}\}/,
  'Android evidence must fail closed when empty and use shared retention.',
);
assert.match(
  nativeAndroidJob,
  /uses: docker\/setup-buildx-action@v4[\s\S]*path: \.tmp\/android-buildkit-cache[\s\S]*STEAD_ANDROID_BUILDKIT_CACHE: \$\{\{ github\.workspace \}\}\/\.tmp\/android-buildkit-cache/,
  'Android CI must restore the repository BuildKit cache before the container journey.',
);
assert.doesNotMatch(
  nativeWorkflow,
  /sdkmanager|android-emulator-runner/,
  'CI must not silently update the locked SDK.',
);
assert.match(
  nativeWorkflow,
  /npm run native -- setup --platform ios/,
  'iOS CI must select the pinned Xcode and runtime.',
);
assert.match(
  nativeWorkflow,
  /options: \[all, ios, android\]/,
  'Manual native preflight must support iOS without allocating Android runners.',
);
assert.doesNotMatch(
  nativeWorkflow,
  /^  schedule:/m,
  'Native customer-journey validation is PR/main/on-demand only; do not add an unrequested nightly tier.',
);
for (const [job, excluded] of [
  ['build-android', 'ios'],
  ['native-ios', 'android'],
])
  assert.match(
    nativeWorkflow,
    new RegExp(
      `${job}:\\n\\s+needs: config\\n\\s+(?:#.*\\n\\s+)*if: .*inputs\\.platform != '${excluded}'`,
    ),
    `Manual platform selection must control ${job}.`,
  );
assert.doesNotMatch(
  nativeWorkflow,
  /^  build-ios:|ios_samples:/m,
  'Native CI must not keep a dedicated iOS build job or multi-host sampling input.',
);
assert.match(
  nativeWorkflow,
  /echo "ios_enabled=\$IOS_NATIVE_ENABLED"/,
  'Native iOS CI must read its enable switch from shared configuration.',
);
const nativeIosJob =
  nativeWorkflow.split('  native-ios:\n')[1]?.split(/\n  [a-z][\w-]*:/)[0] ??
  '';
assert.match(
  nativeIosJob,
  /if: .*needs\.config\.outputs\.ios_enabled == 'true'/,
  'The iOS enable switch must gate native-ios.',
);
const warmIosSimulator = nativeIosJob.indexOf(
  'name: Create and warm job-owned iOS simulator',
);
const startIosPostgres = nativeIosJob.indexOf(
  'name: Start isolated PostgreSQL',
);
const runIosJourney = nativeIosJob.indexOf('name: Run iOS native journey');
assert.ok(
  warmIosSimulator >= 0 &&
    warmIosSimulator < startIosPostgres &&
    startIosPostgres < runIosJourney,
  'Native iOS CI must start its job-owned simulator before database and journey setup.',
);
assert.match(
  nativeIosJob,
  /name: Create and warm job-owned iOS simulator[\s\S]*STEAD_IOS_WARM_BOOT: 'true'[\s\S]*npm run native -- setup --platform ios/,
  'Native iOS CI must request an early boot and persist its simulator receipt.',
);
const iosJourneyStep =
  nativeIosJob
    .split('      - name: Run iOS native journey\n')[1]
    ?.split('\n      - ')[0] ?? '';
assert.doesNotMatch(
  iosJourneyStep,
  /setup --platform ios/,
  'Native iOS CI must not reset or recreate its warmed simulator on the journey critical path.',
);
const iosEvidenceUpload = nativeIosJob.split(
  '      - uses: actions/upload-artifact@v4\n',
)[1];
assert.ok(iosEvidenceUpload, 'Native iOS CI must upload journey evidence.');
assert.match(
  iosEvidenceUpload,
  /if: failure\(\)[\s\S]*\.tmp\/native-validation[\s\S]*~\/\.maestro\/tests[\s\S]*mobile\/\.expo\/\*\*\/\*\.log/,
  'iOS CI must retain focused logs and native journey evidence when a run fails.',
);
assert.doesNotMatch(
  iosEvidenceUpload,
  /mobile\/\.ci\/ios|\*\.app|\*\.zip/,
  'iOS journey evidence must not duplicate simulator application artifacts.',
);
assert.match(
  iosEvidenceUpload,
  /!\.tmp\/native-validation\/\*\*\/\*\.bundle/,
  'iOS evidence must exclude generated JavaScript bundles.',
);
assert.match(
  iosEvidenceUpload,
  /if-no-files-found: error[\s\S]*retention-days: \$\{\{ needs\.config\.outputs\.native_evidence_retention_days \}\}/,
  'iOS evidence must fail closed when empty and use shared retention.',
);
const androidAppCacheKey =
  nativeWorkflow.match(/key: android-simulator-app-[^\n]+/)?.[0] ?? '';
const iosAppCacheKey =
  nativeWorkflow.match(/key: ios-simulator-app-[^\n]+/)?.[0] ?? '';
assert.ok(
  androidAppCacheKey.includes(
    '${{ needs.config.outputs.android_build_fingerprint }}',
  ),
  'The Android app cache must include its selected toolchain fingerprint.',
);
assert.ok(
  iosAppCacheKey.includes('${{ needs.config.outputs.ios_build_fingerprint }}'),
  'The iOS app cache must include its selected toolchain fingerprint.',
);
for (const cacheKey of [androidAppCacheKey, iosAppCacheKey]) {
  for (const excludedPath of [
    '!mobile/src/__tests__/**',
    '!mobile/src/**/*.test.*',
    '!mobile/src/**/*.spec.*',
    '!scripts/*.test.mjs',
  ])
    assert.ok(
      cacheKey.includes(`'${excludedPath}'`),
      `Native app caches must exclude ${excludedPath}.`,
    );
  for (const operationalPath of [
    '.github/ci.env',
    '.github/workflows/native-ci.yml',
  ])
    assert.ok(
      !cacheKey.includes(`'${operationalPath}'`),
      `Native app caches must not hash all of ${operationalPath}.`,
    );
}
for (const path of [
  'mobile/package.json',
  'mobile/babel.config.js',
  'mobile/metro.config.js',
  'mobile/tsconfig.json',
])
  assert.ok(
    iosAppCacheKey.includes(`'${path}'`),
    `The embedded iOS app cache must include ${path}.`,
  );
const readiness = nativeWorkflow.split('  native-readiness:\n')[1];
assert.match(
  readiness ?? '',
  /name: .*'iOS Diagnostic Probe' \|\| 'Native Readiness'[\s\S]*if: \$\{\{ always\(\) && !cancelled\(\) \}\}[\s\S]*needs: \[config, build-android, native-android, native-ios\]/,
  'Native CI must expose one stable aggregate result without resisting workflow cancellation.',
);
assert.match(
  readiness ?? '',
  /Native configuration failed:[\s\S]*Native configuration produced no execution decision[\s\S]*iOS native validation is disabled for a native-impacting change/,
  'The aggregate native result must reject configuration failure, missing decisions, and disabled iOS.',
);
assert.match(
  readiness ?? '',
  /abandoned \(no runner assigned\)[\s\S]*cancelled \(job cancelled\)[\s\S]*iOS native validation is incomplete: journey=/,
  'Native Readiness must report abandoned or cancelled runners and require the combined iOS journey.',
);
assert.match(
  nativeWorkflow,
  /working-directory: mobile\n/,
  'iOS bundler must use the committed mobile Gemfile.',
);
assert.match(
  nativeWorkflow,
  /key: react-native-ios-\$\{\{ runner\.os \}\}-\$\{\{ runner\.arch \}\}-v1-\$\{\{ steps\.react-native\.outputs\.version \}\}/,
  'iOS CI must cache React Native prebuilt binaries independently of the Pods lockfile.',
);
assert.match(
  nativeWorkflow,
  /build-ios-simulator-app\.sh --prepare-only[\s\S]*Save React Native iOS binaries[\s\S]*IOS_PODS_PREPARED: true/,
  'iOS CI must save native dependency downloads before starting the Xcode build.',
);
assert.match(
  iosBuild,
  /ENTERPRISE_REPOSITORY="\$\{ENTERPRISE_REPOSITORY:-\$REACT_NATIVE_MAVEN_REPOSITORY\}"/,
  'iOS dependency preparation must use the shared React Native Maven repository.',
);
assert.match(
  nativeWorkflow,
  /install-native-postgres\.sh/,
  'macOS CI must install the exact PostgreSQL source release.',
);
assert.match(
  ciWorkflow,
  /image: \$\{\{ needs.config.outputs.postgres_image \}\}/,
  'API CI must use the shared immutable PostgreSQL image.',
);
assert.match(
  nativeWorkflow,
  /pull_request:\n\s+branches: \[main\]\n\s+types: \[opened, synchronize, reopened, ready_for_review\]/,
  'Native CI must rerun when a draft PR is marked ready for review.',
);
assert.match(
  nativeWorkflow,
  /EVENT_NAME" == "pull_request" && "\$DRAFT" == "true"[\s\S]*run_native=false/,
  'Draft pull requests must skip expensive native jobs.',
);
assert.match(
  nativeIosJob,
  /if: needs\.config\.outputs\.run_native == 'true' && needs\.config\.outputs\.ios_enabled == 'true' && inputs\.platform != 'android'/,
  'The iOS journey job must skip drafts, path-filtered runs, and Android-only dispatch.',
);
assert.match(
  nativeIosJob,
  /timeout-minutes: 90/,
  'The combined iOS job must allow cache-miss builds to finish.',
);
assert.match(
  readiness ?? '',
  /Draft PR: native jobs skipped; they run when marked ready for review/,
  'Native Readiness must pass draft PRs with an explicit skip message.',
);
assert.match(
  readiness ?? '',
  /permissions:\n\s+contents: read\n\s+pull-requests: read\n\s+actions: write/,
  'Native Readiness must keep its existing permissions and be able to delete artifacts.',
);
assert.match(
  readiness ?? '',
  /Delete simulator app artifacts[\s\S]*if: always\(\)[\s\S]*NATIVE_ANDROID[\s\S]*NATIVE_IOS[\s\S]*result" != "success" && "\$result" != "skipped"[\s\S]*Keeping simulator app artifacts because a journey job did not succeed[\s\S]*android-simulator-app[\s\S]*ios-simulator-app[\s\S]*Warning: failed to delete simulator app artifact/,
  'Native Readiness must delete simulator app artifacts after successful or skipped journeys, keep them after a failure, and never fail the check if cleanup fails.',
);

console.log('Workflow contracts are synchronized.');
