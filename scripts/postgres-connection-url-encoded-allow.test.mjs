import assert from 'node:assert/strict';
import test from 'node:test';
import { libpqConnectionUrl } from './postgres-connection-url.mjs';

test('a percent-encoded sslmode=allow is still upgraded under sslaccept=strict', () => {
  // Distinct from encoding a letter in prefer (pre%66er) and from encoding
  // the hyphen in verify-ca. allow is the only weaker mode that can fall
  // back to plaintext; skipping decodeURIComponent leaves all%6Fw out of
  // the weaker set and keeps that fallback.
  assert.equal(
    libpqConnectionUrl(
      'postgresql://h/db?sslmode=all%6Fw&sslaccept=strict',
    ).url.split('?')[1],
    'sslmode=verify-full',
  );
});
