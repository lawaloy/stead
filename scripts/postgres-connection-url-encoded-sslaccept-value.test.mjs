import assert from 'node:assert/strict';
import test from 'node:test';
import { libpqConnectionUrl } from './postgres-connection-url.mjs';

test('a percent-encoded sslaccept=accept_invalid_certs value still skips the sslmode upgrade', () => {
  // Distinct from encoding the parameter name and from ACCEPT_INVALID_CERTS
  // (Prisma compares the decoded value, exact and case-sensitive). Skipping
  // decodeURIComponent would treat accept%5Finvalid%5Fcerts as strict and
  // rewrite sslmode=require to verify-full.
  assert.equal(
    libpqConnectionUrl(
      'postgresql://h/db?sslaccept=accept%5Finvalid%5Fcerts&sslmode=require',
    ).url.split('?')[1],
    'sslmode=require',
  );
});
