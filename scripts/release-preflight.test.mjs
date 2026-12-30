import assert from 'node:assert/strict';
import { test } from 'node:test';
import { validateRelease } from './release-preflight.mjs';

const staging = {
  EXPO_PUBLIC_APP_ENV: 'staging',
  EXPO_PUBLIC_API_URL: 'https://api.stead.test/v1',
};
const production = {
  ...staging,
  EXPO_PUBLIC_APP_ENV: 'production',
  EXPO_PUBLIC_SUPPORT_EMAIL: 'support@stead.test',
  EXPO_PUBLIC_SENTRY_DSN: 'https://public@events.stead.test/1234',
};
const signing = {
  ANDROID_KEYSTORE_BASE64: 'fixture',
  ANDROID_KEYSTORE_PASSWORD: 'fixture',
  ANDROID_KEY_PASSWORD: 'fixture',
  ANDROID_KEY_ALIAS: 'upload',
};
const android = { android: true };
test('both release platforms require a deployed HTTPS API base without credentials', () => {
  for (const url of [
    undefined,
    '',
    'wrong',
    'https://localhost:3000',
    'https://127.0.0.1',
    'http://api.stead.test',
    'https://user@api.stead.test',
    'https://api.stead.test?token=fixture',
  ]) {
    assert.deepEqual(
      validateRelease({ ...staging, EXPO_PUBLIC_API_URL: url }),
      ['EXPO_PUBLIC_API_URL'],
    );
  }
  assert.deepEqual(
    validateRelease({ ...staging, EXPO_PUBLIC_APP_ENV: 'test' }),
    ['EXPO_PUBLIC_APP_ENV'],
  );
});
test('production requires contact and monitoring, never reports their values', () => {
  assert.deepEqual(validateRelease(production), []);
  for (const value of [
    '',
    'bad',
    'https://public:private@events.stead.test/1234',
    'https://events.stead.test',
  ]) {
    assert.deepEqual(
      validateRelease({
        ...production,
        EXPO_PUBLIC_SUPPORT_EMAIL: 'wrong',
        EXPO_PUBLIC_SENTRY_DSN: value,
      }),
      ['EXPO_PUBLIC_SUPPORT_EMAIL', 'EXPO_PUBLIC_SENTRY_DSN'],
    );
  }
});
test('only staging may fall back to the generated debug key', () => {
  assert.deepEqual(validateRelease(staging, android), []);
  assert.deepEqual(
    validateRelease(production, android).sort(),
    Object.keys(signing).sort(),
  );
  assert.deepEqual(validateRelease({ ...production, ...signing }, android), []);
  for (const key of Object.keys(signing)) {
    assert.deepEqual(
      validateRelease({ ...staging, ...signing, [key]: ' ' }, android),
      [key],
    );
  }
});
