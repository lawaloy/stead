import { isIP } from 'node:net';
import { pathToFileURL } from 'node:url';

const signingKeys = [
  'ANDROID_KEYSTORE_BASE64',
  'ANDROID_KEYSTORE_PASSWORD',
  'ANDROID_KEY_ALIAS',
  'ANDROID_KEY_PASSWORD',
];

function endpoint(value, dsn = false) {
  if (!value || !URL.canParse(value)) return false;
  const url = new URL(value);
  const host = url.hostname.replace(/\.$/, '');
  if (
    url.protocol !== 'https:' ||
    url.search ||
    url.hash ||
    url.password ||
    !host.includes('.') ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    isIP(host)
  )
    return false;
  return dsn
    ? Boolean(url.username && /\/\d+\/?$/.test(url.pathname))
    : !url.username;
}

export function validateRelease(env, { android = false } = {}) {
  const production = env.EXPO_PUBLIC_APP_ENV === 'production';
  const invalid = [];
  if (!production && env.EXPO_PUBLIC_APP_ENV !== 'staging')
    invalid.push('EXPO_PUBLIC_APP_ENV');
  if (!endpoint(env.EXPO_PUBLIC_API_URL)) invalid.push('EXPO_PUBLIC_API_URL');
  const support = env.EXPO_PUBLIC_SUPPORT_EMAIL?.trim();
  if (
    (production || support) &&
    !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(support ?? '')
  )
    invalid.push('EXPO_PUBLIC_SUPPORT_EMAIL');
  const dsn = env.EXPO_PUBLIC_SENTRY_DSN;
  if ((production || dsn) && !endpoint(dsn, true))
    invalid.push('EXPO_PUBLIC_SENTRY_DSN');
  if (android && (production || signingKeys.some((key) => env[key]))) {
    invalid.push(...signingKeys.filter((key) => !env[key]?.trim()));
  }
  return invalid;
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const invalid = validateRelease(process.env, {
    android: process.argv.includes('--android'),
  });
  if (invalid.length) {
    console.error(
      'Missing or invalid release settings — ' + invalid.join(', '),
    );
    process.exitCode = 1;
  }
}
