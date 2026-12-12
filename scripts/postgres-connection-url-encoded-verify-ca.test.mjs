import assert from 'node:assert/strict';
import test from 'node:test';
import { libpqConnectionUrl } from './postgres-connection-url.mjs';

test('a percent-encoded sslmode=verify-ca is still upgraded under sslaccept=strict', () => {
  // Distinct from encoding a letter in prefer (pre%66er). The hyphen in
  // verify-ca is %2D; skipping decodeURIComponent leaves verify%2Dca out of
  // the weaker set and keeps certificate-host checks off.
  assert.equal(
    libpqConnectionUrl(
      'postgresql://h/db?sslmode=verify%2Dca&sslaccept=strict',
    ).url.split('?')[1],
    'sslmode=verify-full',
  );
});
