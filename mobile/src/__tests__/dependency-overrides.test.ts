import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, posix } from 'node:path';

const mobileRoot = join(__dirname, '..', '..');
const satisfies = createRequire(join(mobileRoot, 'package.json'))(
  'semver/functions/satisfies',
) as (version: string, range: string) => boolean;

type LockfilePackage = {
  dependencies?: Record<string, string>;
  link?: boolean;
  name?: string;
  peer?: boolean;
  peerDependencies?: Record<string, string>;
  peerDependenciesMeta?: Record<string, { optional?: boolean }>;
  resolved?: string;
  version?: string;
};

type PackageLock = {
  packages: Record<string, LockfilePackage>;
};

const readJson = <T = Record<string, unknown>>(fileName: string) =>
  JSON.parse(readFileSync(join(mobileRoot, fileName), 'utf8')) as T;

const findLockfilePackage = (
  packages: Record<string, LockfilePackage>,
  packageName: string,
): LockfilePackage | undefined => {
  const directPath = `node_modules/${packageName}`;
  if (packages[directPath]) {
    return packages[directPath];
  }

  const nestedPath = Object.keys(packages).find((path) =>
    path.endsWith(`/node_modules/${packageName}`),
  );

  return nestedPath ? packages[nestedPath] : undefined;
};

const lockfileDependencyCandidates = (
  packagePath: string,
  dependencyName: string,
) => {
  const rootDependencyPath = `node_modules/${dependencyName}`;

  if (packagePath === '') {
    return [rootDependencyPath];
  }

  const candidates: string[] = [];
  let currentPath = packagePath;

  while (true) {
    candidates.push(posix.join(currentPath, 'node_modules', dependencyName));

    const ancestorIndex = currentPath.lastIndexOf('/node_modules/');
    if (ancestorIndex === -1) {
      break;
    }

    currentPath = currentPath.slice(0, ancestorIndex);
  }

  candidates.push(rootDependencyPath);

  return Array.from(new Set(candidates));
};

describe('dependency overrides', () => {
  it('keeps vulnerable glob and minimatch versions out of every nested dependency path', () => {
    const packageJson = readJson<{ overrides: Record<string, string> }>(
      'package.json',
    );
    const packages = readJson<PackageLock>('package-lock.json').packages;
    for (const [name, range, patched] of [
      ['glob', '>=9 <15.0.14', '15.0.20'],
      ['minimatch', '>=7 <11.0.25', '11.0.25'],
    ]) {
      expect(packageJson.overrides[`${name}@${range}`]).toBe(patched);
      const copies = Object.entries(packages).filter(([path]) =>
        path.endsWith(`node_modules/${name}`),
      );
      expect(copies.length).toBeGreaterThan(0);
      for (const [path, metadata] of copies) {
        expect({
          path,
          vulnerable: satisfies(metadata.version!, range),
        }).toEqual({ path, vulnerable: false });
      }
    }
  });

  it('keeps audit overrides on every installed copy after deduplication', () => {
    const packageJson = readJson<{
      overrides: Record<string, string | Record<string, string>>;
    }>('package.json');
    const packageLock = readJson<PackageLock>('package-lock.json');
    const pins = {
      'decode-uri-component': '0.5.1',
      domutils: '4.1.2',
      plist: '5.2.2',
      'shell-quote': '1.12.0',
      'source-map-js': '1.2.2',
      uuid: '14.0.1',
    } as const;

    for (const [packageName, version] of Object.entries(pins)) {
      expect(packageJson.overrides[packageName]).toBe(version);
      // npm may nest a package or remove it when its last consumer upgrades.
      // Hoisting is not a security contract; every remaining copy must be patched.
      const copies = Object.entries(packageLock.packages).filter(
        ([path]) =>
          path === `node_modules/${packageName}` ||
          path.endsWith(`/node_modules/${packageName}`),
      );
      for (const [, metadata] of copies) {
        expect(metadata.version).toBe(version);
      }
    }
  });

  it('resolves js-yaml 4 for @istanbuljs/load-nyc-config so sprintf-js stays out of the tree', () => {
    // load-nyc-config 1.1.0 (via babel-plugin-istanbul) declares js-yaml ^3,
    // which pulls argparse 1 and sprintf-js (GHSA-hp3w-g68c-fv3c, no patched
    // release). It only calls js-yaml's load(), which js-yaml 4 keeps.
    const packageJson = readJson('package.json');
    const packageLock = readJson<PackageLock>('package-lock.json');
    const packages = packageLock.packages;
    const loadNycConfigPath = 'node_modules/@istanbuljs/load-nyc-config';

    expect(packageJson).toMatchObject({
      overrides: {
        '@istanbuljs/load-nyc-config': {
          'js-yaml': '4.3.3',
        },
      },
    });
    expect(packages[loadNycConfigPath]).toBeDefined();

    const resolvedJsYamlPath = lockfileDependencyCandidates(
      loadNycConfigPath,
      'js-yaml',
    ).find((candidate) => packages[candidate]);

    expect(resolvedJsYamlPath).toBeDefined();
    expect(packages[resolvedJsYamlPath as string]).toMatchObject({
      version: '4.3.3',
    });
    expect(
      Object.keys(packages).filter((path) =>
        path.endsWith('node_modules/sprintf-js'),
      ),
    ).toEqual([]);
  });

  it('keeps Expo CLI on the patched Zod release', () => {
    const packageJson = readJson('package.json');
    const packageLock = readJson<PackageLock>('package-lock.json');
    const expoCliPath = 'node_modules/@expo/cli';

    expect(packageJson).toMatchObject({
      overrides: {
        zod: '$zod',
      },
    });
    const resolvedZodPath = lockfileDependencyCandidates(
      expoCliPath,
      'zod',
    ).find((candidate) => packageLock.packages[candidate]);
    expect(resolvedZodPath).toBeDefined();
    expect(packageLock.packages[resolvedZodPath as string]).toMatchObject({
      version: '4.6.7',
    });
  });

  it('keeps every package dependency resolvable in the lockfile', () => {
    const packageLock = readJson<PackageLock>('package-lock.json');

    const missingDependencies = Object.entries(packageLock.packages).flatMap(
      ([packagePath, metadata]) =>
        Object.keys(metadata.dependencies ?? {})
          .filter(
            (dependencyName) =>
              !lockfileDependencyCandidates(packagePath, dependencyName).some(
                (candidate) => packageLock.packages[candidate],
              ),
          )
          .map(
            (dependencyName) =>
              `${packagePath || '<root>'} -> ${dependencyName}`,
          ),
    );

    expect(missingDependencies).toEqual([]);
  });

  it('retains Expo optional native peer metadata', () => {
    const packageLock = readJson<PackageLock>('package-lock.json');
    const packages = packageLock.packages;

    expect(packages['node_modules/expo-router']).toMatchObject({
      peerDependencies: {
        'react-native-reanimated': '*',
      },
      peerDependenciesMeta: {
        'react-native-reanimated': {
          optional: true,
        },
      },
    });

    expect(packages['node_modules/@expo/ui']).toMatchObject({
      peerDependencies: {
        'react-native-worklets': '*',
      },
      peerDependenciesMeta: {
        'react-native-worklets': {
          optional: true,
        },
      },
    });

    expect(findLockfilePackage(packages, 'expo-modules-core')).toMatchObject({
      peerDependencies: {
        'react-native-worklets': '^0.7.4 || ^0.8.0 || ^0.9.0 || ^0.10.0',
      },
      peerDependenciesMeta: {
        'react-native-worklets': {
          optional: true,
        },
      },
    });
  });

  it('keeps the Android mounting listener fix through Expo maintenance', () => {
    // software-mansion/react-native-screens#4413 first shipped in 4.28.0.
    // Expo matches versioned exclusions against its suggested range.
    const name = 'react-native-screens';
    const manifest = readJson<{
      dependencies: Record<string, string>;
      expo: { install: { exclude: string[] } };
    }>('package.json');
    const lock = readJson<PackageLock>('package-lock.json');
    const version = lock.packages[`node_modules/${name}`].version!;
    const bundled = readJson<Record<string, string>>(
      'node_modules/expo/bundledNativeModules.json',
    )[name];
    expect(satisfies(version, '>=4.28.0')).toBe(true);
    expect(satisfies(version, manifest.dependencies[name])).toBe(true);
    expect(
      manifest.expo.install.exclude.filter((item) => item.startsWith(name)),
    ).toEqual(satisfies(version, bundled) ? [] : [`${name}@${bundled}`]);
  });

  it('pins Reanimated and worklets as Expo SDK-aligned direct dependencies', () => {
    // The app never imports these, but react-native-drawer-layout (via
    // expo-router) pulls Reanimated in and expo-modules-core peers on
    // worklets. Left transitive, npm was free to float them: #537 broke
    // native builds when the lockfile drifted to Reanimated 4.2.2, which
    // rejects React Native 0.86. Pinning them as direct deps with
    // `npx expo install` keeps them on the SDK's tested pair, which supports
    // RN 0.86 and satisfies expo-modules-core's worklets range.
    // deps-maintenance keeps them aligned with `expo install --fix`
    // (ncu rejects react-native-*).
    const packageJson = readJson<{
      dependencies?: Record<string, string>;
      devDependencies?: Record<string, string>;
    }>('package.json');
    const packageLock = readJson<PackageLock>('package-lock.json');
    const bundledNativeModules = JSON.parse(
      readFileSync(
        join(mobileRoot, 'node_modules', 'expo', 'bundledNativeModules.json'),
        'utf8',
      ),
    ) as Record<string, string>;

    for (const packageName of [
      'react-native-reanimated',
      'react-native-worklets',
    ]) {
      const expoVersion = bundledNativeModules[packageName];
      const lockedPackage = packageLock.packages[`node_modules/${packageName}`];

      expect(expoVersion).toMatch(/^\d+\.\d+\.\d+$/);
      expect(packageJson.dependencies?.[packageName]).toBe(expoVersion);
      expect(packageJson.devDependencies?.[packageName]).toBeUndefined();
      expect(packageLock.packages[''].dependencies?.[packageName]).toBe(
        expoVersion,
      );
      expect(lockedPackage?.version).toBe(expoVersion);
      expect(lockedPackage?.peer).toBeUndefined();
    }
  });
});
