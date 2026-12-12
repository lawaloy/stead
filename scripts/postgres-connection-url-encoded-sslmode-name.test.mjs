import assert from 'node:assert/strict';
import test from 'node:test';
import { libpqConnectionUrl } from './postgres-connection-url.mjs';

test('a percent-encoded sslmode parameter name is still upgraded under sslaccept=strict', () => {
  // Distinct from encoding the allow *value* (all%6Fw) and from encoding
  // sslaccept's name. If names are not decoded, ssl%6Dode=allow stays in the
  // URL and verify-full is only appended. libpq decodes the leftover name
  // back to sslmode=allow and can fall back to plaintext.
  assert.equal(
    libpqConnectionUrl(
      'postgresql://h/db?ssl%6Dode=allow&sslaccept=strict',
    ).url.split('?')[1],
    'sslmode=verify-full',
  );
});
