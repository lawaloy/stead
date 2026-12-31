import { createRequire } from 'node:module';
import {
  createWriteStream,
  existsSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
  copyFileSync,
} from 'node:fs';
import { createHash, randomBytes } from 'node:crypto';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { API_ROUTES } from '../contracts/generated/runtime.gen.mjs';
import {
  ROOT,
  newSchema,
  nativeDatabaseUrl,
  nativeEnvironment,
  assertOwnedSchema,
  phoneDisplay,
  bundleUrl,
  parseNativeArguments,
} from './native-config.mjs';
import { checkNativeToolchain, selectIosDevice } from './native-toolchain.mjs';
import { checkCodeQL, scanCodeQL } from './codeql-local.mjs';
import {
  assertAndroidUiHealthy,
  managedAndroidWorkflow,
} from './android-emulator.mjs';
import { IOS_SIMULATOR_RECEIPT_ENV, iosEnvironment } from './ios-setup.mjs';
import { buildAndroidGradle } from './native-gradle.mjs';
import { prepareFoojayRepository } from './android-foojay.mjs';
import {
  repeatJourneys,
  runMaestroCommand,
  runMaestroWithBootstrapRecovery,
} from './native-attempts.mjs';
import { summarizeMaestro } from './native-evidence.mjs';
export { repeatJourneys } from './native-attempts.mjs';
import {
  TOOLCHAIN,
  assertToolVersion,
  checkPostgresVersion,
} from './toolchain.mjs';
import {
  assertPortAvailable,
  runCommand,
  spawnOwned,
  stopOwned,
  waitForEndpoint,
  withCleanup,
} from './process-utils.mjs';

const API = join(ROOT, 'api');
const MOBILE = join(ROOT, 'mobile');
const EXPO = join(MOBILE, 'node_modules', 'expo', 'bin', 'cli');
const BASE_DATABASE = 'postgresql://stead:stead@127.0.0.1:5432/stead';
const IOS_NATIVE_CONFIG = 'stead-native-config.json';

export const withOwnedSchema = async (pool, schema, operation) => {
  assertOwnedSchema(schema);
  await pool.query(`CREATE SCHEMA "${schema}"`);
  let result, failure;
  try {
    result = await operation();
  } catch (error) {
    failure = error;
  }
  try {
    await pool.query(`DROP SCHEMA "${schema}" CASCADE`);
  } catch (error) {
    if (failure)
      throw new AggregateError(
        [failure, error],
        `Journey failed: ${failure.message}; schema cleanup also failed: ${error.message}`,
      );
    throw error;
  }
  if (failure) throw failure;
  return result;
};

export const nativeSourceIdentity = async (options, execute = runCommand) => ({
  ...(options.source ?? {
    commit: (
      await execute('git', ['rev-parse', 'HEAD'], {
        cwd: ROOT,
        quiet: true,
        stdoutOnly: true,
      })
    ).trim(),
    workingTreeClean: !(
      await execute('git', ['status', '--porcelain'], {
        cwd: ROOT,
        quiet: true,
        stdoutOnly: true,
      })
    ).trim(),
  }),
  build: options.sourceBuilt || !options.app ? 'source' : 'provided-artifact',
});

export const prepareIosSimulator = async (
  id,
  app,
  execute = runCommand,
  appId,
  { resetState = true } = {},
) => {
  const simctl = async (stage, args, config) => {
    try {
      return await execute('xcrun', ['simctl', ...args], config);
    } catch (error) {
      throw new Error(`iOS simulator ${stage} failed: ${error.message}`, {
        cause: error,
      });
    }
  };
  const listing = JSON.parse(
    await simctl('discovery', ['list', 'devices', 'available', '--json'], {
      quiet: true,
      stdoutOnly: true,
    }),
  );
  const current = selectIosDevice(listing, id);
  if (appId && resetState) {
    // Reset the simulator before Maestro starts its XCTest driver. Clearing
    // state from launchApp makes Maestro uninstall/reinstall the application
    // underneath a live XCTest runner, which can strand its hierarchy server.
    if (current.state === 'Booted')
      await simctl('shutdown before reset', ['shutdown', id]);
    await simctl('state reset', ['erase', id]);
    await simctl('boot after reset', ['boot', id]);
  } else if (current.state !== 'Booted') await simctl('boot', ['boot', id]);
  await simctl('boot readiness', ['bootstatus', id, '-b']);
  await simctl('app installation', ['install', id, app]);
  if (!appId) return { recovered: false };
  const launchApp = (stage) =>
    simctl(stage, ['launch', '--terminate-running-process', id, appId], {
      signal: AbortSignal.timeout(
        Number(TOOLCHAIN.IOS_APP_PREFLIGHT_LAUNCH_TIMEOUT_MS),
      ),
    });
  try {
    await launchApp('app preflight launch');
  } catch (firstLaunchError) {
    // bootstatus can report ready while SpringBoard/FBS is still unhealthy.
    // Recreate simulator state once before Maestro so an infrastructure-only
    // launch failure does not consume the customer-journey attempt.
    try {
      await simctl('recovery shutdown', ['shutdown', id]).catch(() => {});
      await simctl('recovery state reset', ['erase', id]);
      await simctl('recovery boot', ['boot', id]);
      await simctl('recovery boot readiness', ['bootstatus', id, '-b']);
      await simctl('recovery app installation', ['install', id, app]);
      await launchApp('recovery app preflight launch');
    } catch (recoveryError) {
      throw new AggregateError(
        [firstLaunchError, recoveryError],
        'The iOS simulator could not launch the app before Maestro, including after one erase-and-reboot recovery.',
      );
    }
    await simctl('app preflight termination', ['terminate', id, appId]).catch(
      () => {},
    );
    return { recovered: true };
  }
  await simctl('app preflight termination', ['terminate', id, appId]).catch(
    () => {},
  );
  return { recovered: false };
};

export const canReuseJobOwnedIosSimulator = (env = process.env, simulatorId) =>
  env.GITHUB_ACTIONS === 'true' &&
  Boolean(env.GITHUB_RUN_ID) &&
  env[IOS_SIMULATOR_RECEIPT_ENV.created] === 'true' &&
  env[IOS_SIMULATOR_RECEIPT_ENV.owner] === env.GITHUB_RUN_ID &&
  env[IOS_SIMULATOR_RECEIPT_ENV.udid] === simulatorId;

const consumedIosSimulatorReceipts = new Set();

export const consumeJobOwnedIosSimulatorReceipt = (
  env = process.env,
  simulatorId,
  consumed = consumedIosSimulatorReceipts,
) => {
  if (!canReuseJobOwnedIosSimulator(env, simulatorId)) return false;
  const receipt = `${env.GITHUB_RUN_ID}:${simulatorId}`;
  if (consumed.has(receipt)) return false;
  consumed.add(receipt);
  return true;
};

export const hasEmbeddedIosBundle = (app, exists = existsSync) =>
  exists(join(app, 'main.jsbundle'));

export const readIosArtifactConfig = (app, read = readFileSync) => {
  const path = join(dirname(app), IOS_NATIVE_CONFIG);
  let config;
  try {
    config = JSON.parse(read(path, 'utf8'));
  } catch (error) {
    throw new Error(
      `The iOS simulator app is missing valid ${IOS_NATIVE_CONFIG} build metadata. Rebuild it with the repository iOS build command.`,
      { cause: error },
    );
  }
  if (
    typeof config.apiUrl !== 'string' ||
    !Number.isSafeInteger(config.apiTimeoutMs) ||
    config.apiTimeoutMs <= 0 ||
    typeof config.phone !== 'string'
  )
    throw new Error(
      `The iOS simulator app has invalid ${IOS_NATIVE_CONFIG} build metadata.`,
    );
  return config;
};

export const assertIosArtifactConfig = (app, options) => {
  const actual = readIosArtifactConfig(app);
  const expected = {
    apiUrl: `http://127.0.0.1:${options.apiPort}`,
    apiTimeoutMs: Number(TOOLCHAIN.NATIVE_API_TIMEOUT_MS),
    phone: options.phone,
  };
  if (
    actual.apiUrl !== expected.apiUrl ||
    actual.apiTimeoutMs !== expected.apiTimeoutMs ||
    actual.phone !== expected.phone
  )
    throw new Error(
      `The iOS simulator app was built for ${actual.apiUrl}, ${actual.apiTimeoutMs} ms API timeout, and test phone ${actual.phone}, but this run requires ${expected.apiUrl}, ${expected.apiTimeoutMs} ms, and ${expected.phone}. Rebuild the app with matching native options.`,
    );
  return actual;
};

const buildApp = async (platform, options, projectReady = false) => {
  const { signal } = options;
  const { tools } = await checkNativeToolchain(platform, {
    requireDevice: false,
    requireMaestro: false,
    execute: (command, args, options) =>
      runCommand(command, args, { ...options, signal }),
  });
  let env = { ...process.env, CI: '1', EXPO_NO_DOTENV: '1' };
  if (platform === 'ios')
    env = iosEnvironment({
      ...env,
      EXPO_PUBLIC_API_URL: `http://127.0.0.1:${options.apiPort}`,
      EXPO_PUBLIC_API_TIMEOUT_MS: TOOLCHAIN.NATIVE_API_TIMEOUT_MS,
      EXPO_PUBLIC_E2E_PHONE: options.phone,
    });
  if (!projectReady)
    await runCommand(
      process.execPath,
      [EXPO, 'prebuild', '--platform', platform, '--no-install'],
      { cwd: MOBILE, env, signal },
    );
  const destination = join(MOBILE, '.ci', platform);
  mkdirSync(destination, { recursive: true });
  if (platform === 'android') {
    const wrapper = readFileSync(
      join(MOBILE, 'android/gradle/wrapper/gradle-wrapper.properties'),
      'utf8',
    );
    assertToolVersion(
      'Gradle wrapper',
      wrapper.match(/gradle-([\d.]+)-bin\.zip/)?.[1],
      TOOLCHAIN.GRADLE_VERSION,
    );
    await buildAndroidGradle({
      directory: join(MOBILE, 'android'),
      pluginRepositoryInit: await prepareFoojayRepository(),
      sdk: tools.sdk,
      env,
      signal,
    });
    const app = join(destination, 'stead-debug.apk');
    copyFileSync(
      join(
        MOBILE,
        'android',
        'app',
        'build',
        'outputs',
        'apk',
        'debug',
        'app-debug.apk',
      ),
      app,
    );
    return app;
  }
  await runCommand(
    'bash',
    [join(ROOT, '.github/scripts/build-ios-simulator-app.sh')],
    { cwd: ROOT, env, signal },
  );
  const app = join(destination, 'mobile.app');
  writeFileSync(
    join(destination, IOS_NATIVE_CONFIG),
    `${JSON.stringify(
      {
        apiUrl: `http://127.0.0.1:${options.apiPort}`,
        apiTimeoutMs: Number(TOOLCHAIN.NATIVE_API_TIMEOUT_MS),
        phone: options.phone,
      },
      null,
      2,
    )}\n`,
  );
  return app;
};

const logService = (command, args, path, options) => {
  const log = createWriteStream(path);
  const child = spawnOwned(command, args, {
    stdio: ['ignore', 'pipe', 'pipe'],
    ...options,
  });
  child.stdout.pipe(log, { end: false });
  child.stderr.pipe(log, { end: false });
  child.completion.finally(() => log.end()).catch(() => {});
  return child;
};

const runAttempt = async (platform, options, tools, app, pool, directory) => {
  options.signal?.throwIfAborted();
  if (platform === 'android') {
    const healthy = assertAndroidUiHealthy(
      await runCommand(
        tools.adb,
        ['-s', tools.device, 'shell', 'dumpsys', 'window'],
        { quiet: true, stdoutOnly: true, signal: options.signal },
      ),
    );
    if (!healthy)
      throw new Error(
        'Android emulator has no focused window. Wait for a UI-ready emulator before running the journey.',
      );
  }
  if (
    platform === 'android' &&
    (
      await runCommand(
        tools.adb,
        ['-s', tools.device, 'shell', 'getprop', 'sys.boot_completed'],
        { quiet: true, signal: options.signal },
      )
    ).trim() !== '1'
  )
    throw new Error(
      'Android emulator is not boot-ready. Restore emulator health before starting another attempt.',
    );
  await assertPortAvailable(options.apiPort);
  if (platform === 'android') await assertPortAvailable(options.metroPort);
  const schema = newSchema();
  const base = process.env.STEAD_NATIVE_DATABASE_URL || BASE_DATABASE;
  const databaseUrl = nativeDatabaseUrl(base, schema);
  let env = nativeEnvironment({ ...options, databaseUrl });
  if (platform === 'ios') env = iosEnvironment(env);
  const apiUrl = `http://127.0.0.1:${options.apiPort}`;
  const metroUrl = `http://127.0.0.1:${options.metroPort}`;
  mkdirSync(directory, { recursive: true });
  return withOwnedSchema(pool, schema, async () => {
    let api, metro;
    const removeStatementFixtures = [];
    const reverse = [];
    const animations = [];
    const adb = (args, config = {}) =>
      runCommand(tools.adb, ['-s', tools.device, ...args], config);
    return withCleanup(async () => {
      await runCommand('npm', ['exec', '--', 'prisma', 'migrate', 'deploy'], {
        cwd: API,
        env,
        signal: options.signal,
      });
      api = logService(
        process.execPath,
        ['dist/src/main.js'],
        join(directory, 'api.log'),
        { cwd: API, env, signal: options.signal },
      );
      await waitForEndpoint(`${apiUrl}${API_ROUTES.getAuthCountries}`, api, {
        signal: options.signal,
      });
      const appId = JSON.parse(readFileSync(join(MOBILE, 'app.json'), 'utf8'))
        .expo[platform === 'android' ? 'android' : 'ios'][
        platform === 'android' ? 'package' : 'bundleIdentifier'
      ];
      let iosPreparation;
      let reuseJobOwnedSimulator = false;
      if (platform === 'android') {
        metro = logService(
          process.execPath,
          [EXPO, 'start', '--localhost', '--port', String(options.metroPort)],
          join(directory, 'metro.log'),
          {
            cwd: MOBILE,
            signal: options.signal,
            env: {
              ...env,
              NODE_ENV: 'development',
              NODE_OPTIONS: [env.NODE_OPTIONS, '--dns-result-order=ipv4first']
                .filter(Boolean)
                .join(' '),
            },
          },
        );
        await waitForEndpoint(`${metroUrl}/status`, metro, {
          signal: options.signal,
          accept: async (response) =>
            response.ok &&
            (await response.text()).includes('packager-status:running'),
        });
        const bundle = await fetch(
          bundleUrl(platform, options.metroPort, appId),
          {
            signal: AbortSignal.any([
              AbortSignal.timeout(240_000),
              options.signal,
            ]),
          },
        );
        if (!bundle.ok)
          throw new Error(
            `Metro bundle prewarm failed with HTTP ${bundle.status}. See metro.log.`,
          );
        const bytes = Buffer.from(await bundle.arrayBuffer());
        if (!bytes.length) throw new Error('Metro returned an empty bundle.');
        writeFileSync(join(directory, 'prewarm.bundle'), bytes);
      }
      if (platform === 'android') {
        for (const key of [
          'window_animation_scale',
          'transition_animation_scale',
          'animator_duration_scale',
        ]) {
          const previous = (
            await adb(['shell', 'settings', 'get', 'global', key], {
              quiet: true,
              signal: options.signal,
            })
          ).trim();
          animations.push({ key, previous });
          await adb(['shell', 'settings', 'put', 'global', key, '0'], {
            quiet: true,
            signal: options.signal,
          });
        }
        const existing = await adb(['reverse', '--list']);
        for (const port of [options.apiPort, options.metroPort]) {
          const key = `tcp:${port}`;
          const mapping = existing
            .split(/\r?\n/)
            .map((line) => line.trim().split(/\s+/))
            .find((parts) => parts.at(-2) === key);
          if (mapping && mapping.at(-1) !== key)
            throw new Error(
              `Emulator forwarding for ${key} belongs to another service.`,
            );
          if (!mapping) {
            await adb(['reverse', key, key]);
            reverse.push(key);
          }
        }
        await adb(['install', '-r', app]);
      } else {
        const id = tools.simulator.udid;
        reuseJobOwnedSimulator = consumeJobOwnedIosSimulatorReceipt(env, id);
        const simulatorDeadline = AbortSignal.timeout(
          Number(TOOLCHAIN.IOS_SIMULATOR_PREPARATION_TIMEOUT_MS),
        );
        iosPreparation = await prepareIosSimulator(
          id,
          app,
          (command, args, config) =>
            runCommand(command, args, {
              ...config,
              env,
              signal: AbortSignal.any(
                [options.signal, simulatorDeadline, config?.signal].filter(
                  Boolean,
                ),
              ),
            }),
          appId,
          { resetState: !reuseJobOwnedSimulator },
        );
        if (iosPreparation.recovered)
          console.warn(
            'Recovered the iOS simulator after its first pre-Maestro app launch failed.',
          );
      }
      const device =
        platform === 'android' ? tools.device : tools.simulator.udid;
      const statementArgs = [];
      if ((options.scenario ?? 'journey') === 'journey') {
        // Use a fresh name even when the picker remembers a previous run.
        const stem = `stead-${randomBytes(5).toString('hex')}`;
        const fixtures = join(MOBILE, '.maestro', 'fixtures');
        for (const ext of ['csv', 'pdf']) {
          if (platform === 'android') {
            const source = join(fixtures, `statement.${ext}`);
            const file = `/sdcard/Download/${stem}-${ext}.${ext}`;
            removeStatementFixtures.push(() =>
              adb(['shell', 'rm', '-f', file]),
            );
            await adb(['push', source, file], { signal: options.signal });
          } else {
            const sourceApp = `com.lawaloy.stead.test.${stem}.${ext}`;
            await runCommand(
              'bash',
              [join(fixtures, 'ios', 'stage.sh'), device, sourceApp, stem, ext],
              { env, signal: options.signal },
            );
            removeStatementFixtures.push(() =>
              runCommand('xcrun', ['simctl', 'uninstall', device, sourceApp], {
                env,
              }),
            );
          }
        }
        statementArgs.push('-e', `STATEMENT_STEM=${stem}`);
        if (platform === 'ios') {
          // Publish exits so the next install can finish. Relaunch afterward
          // and leave each source presenting its file for the picker copy.
          for (const ext of ['csv', 'pdf']) {
            const sourceApp = `com.lawaloy.stead.test.${stem}.${ext}`;
            await runCommand(
              'xcrun',
              ['simctl', 'launch', device, sourceApp, '--present'],
              {
                env,
                signal: AbortSignal.any(
                  [
                    options.signal,
                    AbortSignal.timeout(
                      Number(TOOLCHAIN.IOS_APP_PREFLIGHT_LAUNCH_TIMEOUT_MS),
                    ),
                  ].filter(Boolean),
                ),
              },
            );
          }
        }
      }
      const maestroDebugOutput = join(directory, 'maestro');
      // Each flow is its own Maestro process so it keeps a full flow budget.
      const flows = {
        journey: [
          'critical-native-journey.yaml',
          'plan-balances-journey.yaml',
          'account-settings-journey.yaml',
        ],
        'sign-in': ['sign-in.yaml'],
        input: ['input-probe.yaml'],
      }[options.scenario ?? 'journey'];
      let maestroRecoveries = 0;
      for (const [index, flow] of flows.entries()) {
        const maestro = await runMaestroWithBootstrapRecovery(
          (invocation) =>
            runMaestroCommand(
              tools.maestro,
              [
                'test',
                '--device',
                device,
                '--platform',
                platform,
                // Requesting a report switches Maestro to its suite runner,
                // which hides live command progress for this single flow.
                '--no-ansi',
                '--debug-output',
                maestroDebugOutput,
                '--test-output-dir',
                join(
                  maestroDebugOutput,
                  index === 0
                    ? `invocation-${invocation}`
                    : `flow-${index + 1}-invocation-${invocation}`,
                ),
                '-e',
                `TEST_PHONE_DISPLAY=${phoneDisplay(options.phone)}`,
                '-e',
                `TODAY_DAY=${String(new Date().getUTCDate()).padStart(2, '0')}`,
                '-e',
                `TODAY_MONTH=${String(new Date().getUTCMonth() + 1).padStart(2, '0')}`,
                '-e',
                `TODAY_YEAR=${new Date().getUTCFullYear()}`,
                ...(index === 0 ? statementArgs : []),
                join(MOBILE, '.maestro', flow),
              ],
              { cwd: MOBILE, env, signal: options.signal },
              {
                android: platform === 'android' ? { adb, appId } : undefined,
                xctestOutput:
                  platform === 'ios' ? maestroDebugOutput : undefined,
                startupTimeoutMs:
                  platform === 'ios'
                    ? Number(TOOLCHAIN.IOS_DRIVER_STARTUP_TIMEOUT_MS)
                    : 0,
              },
            ),
          {
            platform,
            debugOutput: maestroDebugOutput,
            signal: options.signal,
            recover: async () => {
              await adb(['wait-for-device'], { signal: options.signal });
              const booted = (
                await adb(['shell', 'getprop', 'sys.boot_completed'], {
                  quiet: true,
                  signal: options.signal,
                })
              ).trim();
              const focused = assertAndroidUiHealthy(
                await adb(['shell', 'dumpsys', 'window'], {
                  quiet: true,
                  stdoutOnly: true,
                  signal: options.signal,
                }),
              );
              if (booted !== '1' || !focused)
                throw new Error(
                  'Android emulator health did not recover after Maestro device-server bootstrap failure.',
                );
            },
          },
        );
        maestroRecoveries += maestro.recoveries;
      }
      return {
        schema,
        directory,
        ...(maestroRecoveries
          ? { androidMaestroBootstrapRecoveries: maestroRecoveries }
          : {}),
        ...(iosPreparation?.recovered
          ? { iosSimulatorRecovery: 'erase-and-reboot-before-maestro' }
          : {}),
        ...(platform === 'ios'
          ? {
              iosSimulatorStateIsolation: reuseJobOwnedSimulator
                ? 'job-owned-fresh'
                : 'full-reset',
            }
          : {}),
      };
    }, [
      () => withCleanup(async () => {}, removeStatementFixtures),
      () => stopOwned(metro),
      () => stopOwned(api),
      async () => {
        await withCleanup(async () => {}, [
          ...reverse.map(
            (key) => () => adb(['reverse', '--remove', key], { quiet: true }),
          ),
          ...animations.map(
            ({ key, previous }) =>
              () =>
                adb(
                  [
                    'shell',
                    'settings',
                    previous === 'null' ? 'delete' : 'put',
                    'global',
                    key,
                    ...(previous === 'null' ? [] : [previous]),
                  ],
                  { quiet: true },
                ),
          ),
        ]);
      },
    ]);
  });
};

export const nativeWorkflow = async (options) => {
  const controller = new AbortController();
  const abort = () =>
    controller.abort(new Error('Native verification interrupted.'));
  process.once('SIGINT', abort);
  process.once('SIGTERM', abort);
  options = { ...options, signal: controller.signal };
  try {
    const platforms =
      options.platform === 'all' ? ['android', 'ios'] : [options.platform];
    const checked = [];
    // Complete preflight before builds, schema allocation, or device changes.
    for (const platform of platforms)
      checked.push(
        await checkNativeToolchain(platform, {
          ...options,
          execute: (command, args, config) =>
            runCommand(command, args, { ...config, signal: options.signal }),
          requireDevice: options.command !== 'build' && !options.prepareOnly,
          requireMaestro: options.command !== 'build',
          requireBuild:
            options.command === 'doctor' ||
            options.command === 'build' ||
            !options.app,
        }),
      );
    console.log(
      JSON.stringify(
        checked.map(({ metadata }) => metadata),
        null,
        2,
      ),
    );
    if (options.command === 'doctor') return;
    if (options.command === 'build') {
      for (const platform of platforms)
        console.log(
          `Built ${await buildApp(platform, options, options.projectReady)}`,
        );
      return;
    }
    await assertPortAvailable(options.apiPort);
    if (platforms.includes('android'))
      await assertPortAvailable(options.metroPort);
    if (options.command === 'verify') {
      await checkCodeQL({ signal: options.signal });
      await runCommand('npm', ['run', 'dependencies:check'], {
        cwd: ROOT,
        signal: options.signal,
      });
      await runCommand('npm', ['run', 'verify:full'], {
        cwd: ROOT,
        signal: options.signal,
        env: { ...process.env, STEAD_TEST_API_PORT: String(options.apiPort) },
      });
      await scanCodeQL({ signal: options.signal });
    }
    if (options.prepareOnly) {
      const app = options.app
        ? resolve(options.app)
        : await buildApp('android', options, options.projectReady);
      if (!existsSync(app))
        throw new Error(`Native app artifact is missing: ${app}`);
      return {
        app,
        sourceBuilt: options.sourceBuilt || !options.app,
        metadata: checked[0].metadata,
      };
    }
    if (!options.databaseReady) {
      await runCommand('npm', ['run', 'db:start'], {
        cwd: ROOT,
        signal: options.signal,
      });
    }
    await runCommand('npm', ['run', 'build'], {
      cwd: API,
      signal: options.signal,
    });
    const apiRequire = createRequire(join(API, 'package.json'));
    const { Pool } = apiRequire('pg');
    const base = process.env.STEAD_NATIVE_DATABASE_URL || BASE_DATABASE;
    nativeDatabaseUrl(base, newSchema());
    const pool = new Pool({ connectionString: base });
    const output = join(
      ROOT,
      '.tmp',
      'native-validation',
      `${Date.now()}-${randomBytes(4).toString('hex')}`,
    );
    const results = [];
    const source = await nativeSourceIdentity(options);
    try {
      const postgres = await checkPostgresVersion(pool);
      for (let index = 0; index < platforms.length; index += 1) {
        const platform = platforms[index];
        const app = options.app
          ? resolve(options.app)
          : await buildApp(platform, options);
        if (!existsSync(app))
          throw new Error(`Native app artifact is missing: ${app}`);
        if (platform === 'ios' && !hasEmbeddedIosBundle(app))
          throw new Error(
            'The iOS simulator app must contain main.jsbundle. Rebuild it with the repository iOS build command; iOS journey runners do not start Metro.',
          );
        if (platform === 'ios') assertIosArtifactConfig(app, options);
        const metadata = {
          ...options.buildMetadata,
          ...checked[index].metadata,
          postgres,
        };
        const attempts = await repeatJourneys(
          options.repeat,
          async (attempt) => {
            const directory = join(output, platform, `attempt-${attempt}`);
            try {
              return await runAttempt(
                platform,
                options,
                checked[index].tools,
                app,
                pool,
                directory,
              );
            } finally {
              mkdirSync(directory, { recursive: true });
              try {
                const summaries = summarizeMaestro(join(directory, 'maestro'));
                writeFileSync(
                  join(directory, 'maestro-summary.json'),
                  JSON.stringify(summaries, null, 2),
                );
                for (const summary of summaries)
                  console.log(`Maestro evidence: ${JSON.stringify(summary)}`);
              } catch (error) {
                // A partial commands.json after a killed driver must never
                // replace the original process failure.
                console.warn(`Maestro summary unavailable: ${error.message}`);
              }
            }
          },
          options.signal,
        );
        const artifact = platform === 'android' ? app : join(app, 'mobile');
        results.push({
          ...metadata,
          app,
          artifactSha256: createHash('sha256')
            .update(readFileSync(artifact))
            .digest('hex'),
          attempts,
        });
        mkdirSync(output, { recursive: true });
        writeFileSync(
          join(output, 'results.json'),
          JSON.stringify(
            {
              source,
              scenario: options.scenario ?? 'journey',
              ...(process.env.GITHUB_ACTIONS === 'true'
                ? {
                    workflowRun: process.env.GITHUB_RUN_ID,
                    workflowAttempt: process.env.GITHUB_RUN_ATTEMPT,
                  }
                : {}),
              results,
            },
            null,
            2,
          ),
        );
      }
    } finally {
      await pool.end();
    }
    console.log(`Native evidence: ${output}`);
    options.signal.throwIfAborted();
    const failures = results
      .flatMap((result) => result.attempts)
      .filter((attempt) => attempt.status !== 'passed');
    if (failures.length)
      throw new Error(
        `${failures.length} native attempt(s) failed. Original failures are retained; later passes do not erase them.`,
      );
  } finally {
    process.removeListener('SIGINT', abort);
    process.removeListener('SIGTERM', abort);
  }
};

export const runNativeCommand = async (args, handlers = {}) => {
  const options = parseNativeArguments([...args]);
  if (options.command === 'help') {
    console.log(`Usage: npm run native -- <command> [options]

  setup --platform ios                         Prepare pinned Xcode/simulator (Mac)
  doctor --platform android|ios                Inspect a prepared device/toolchain
  build --platform android|ios                 Build the simulator app
  test --platform android|ios                  Test a prepared emulator/simulator
  test --platform android --android-runner managed|container
                                              Build and test an owned emulator
  remote-ios                                  Test on GitHub macOS from any host

Options: --repeat <1-20>, --api-port <port>, --app <artifact>, --device <Android emulator>
Diagnostic iOS tests: --scenario sign-in|input (never a full-journey pass)
Run npm run validate -- --platform android|ios|all for the complete local gate.`);
    return;
  }
  if (options.command === 'remote-ios')
    return (handlers.remote ?? (await import('./ios-remote.mjs')).remoteIos)();
  if (options.command === 'setup')
    return (
      handlers.setup ??
      (() =>
        runCommand(process.execPath, [join(ROOT, 'scripts/ios-setup.mjs')], {
          cwd: ROOT,
        }))
    )();
  const managed =
    options.androidRunner === 'managed' ||
    (options.command === 'verify' &&
      options.platform === 'android' &&
      !options.device);
  const operation =
    options.androidRunner === 'container'
      ? (handlers.container ??
        (await import('./android-container.mjs')).containerAndroidWorkflow)
      : managed
        ? (handlers.managed ?? managedAndroidWorkflow)
        : (handlers.local ?? nativeWorkflow);
  return operation(options);
};

if (resolve(process.argv[1] ?? '') === fileURLToPath(import.meta.url)) {
  runNativeCommand(process.argv.slice(2)).catch((error) => {
    console.error(`Native verification failed: ${error.message}`);
    process.exitCode = 1;
  });
}
