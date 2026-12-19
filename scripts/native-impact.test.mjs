import assert from 'node:assert/strict';
import test from 'node:test';
import { onlyLintChanges } from './native-impact.mjs';

const manifest = (version) => ({
  devDependencies: { 'typescript-eslint': version },
});
const lock = (version) => ({
  lockfileVersion: 3,
  packages: {
    '': manifest(version),
    'node_modules/typescript-eslint': { dev: true, version },
    'node_modules/@typescript-eslint/parser/node_modules/ignore': {
      dev: true,
      version,
    },
  },
});

test('isolated API and mobile lint updates do not request native jobs', () => {
  for (const app of ['api', 'mobile']) {
    const files = [`${app}/package.json`, `${app}/package-lock.json`];
    const read = (path) =>
      ['8.75.0', '8.76.0'].map(path.endsWith('-lock.json') ? lock : manifest);
    assert.equal(onlyLintChanges(files, read), true);
    assert.equal(
      onlyLintChanges([...files, 'mobile/app/index.tsx'], read),
      false,
    );
    assert.equal(onlyLintChanges([], read), false);
  }
});

test('mixed lockfile updates, install scripts and build tools require native jobs', () => {
  for (const [path, entry] of [
    ['brace-expansion', { version: '5.1.6' }],
    ['babel-preset-expo', { dev: true }],
    ['typescript-eslint', { dev: true, hasInstallScript: true }],
    ['typescript-eslint', { dev: true, link: true }],
    ['@typescript-eslint/parser', { devOptional: true }],
  ]) {
    const before = lock('8.75.0');
    const after = lock('8.76.0');
    after.packages[`node_modules/${path}`] = entry;
    for (const diff of [
      [before, after],
      [after, before],
    ]) {
      assert.equal(
        onlyLintChanges(['mobile/package-lock.json'], () => diff),
        false,
      );
    }
  }
});

test('runtime, script, override and build-time manifest changes still require journeys', () => {
  for (const change of [
    { dependencies: { 'react-native-screens': '4.28.0' } },
    { scripts: { postinstall: 'node build' } },
    { overrides: { semver: '7.8.5' } },
    { devDependencies: { typescript: '7.0.2' } },
  ]) {
    assert.equal(
      onlyLintChanges(['api/package.json'], () => [manifest('8.75.0'), change]),
      false,
    );
  }
});
