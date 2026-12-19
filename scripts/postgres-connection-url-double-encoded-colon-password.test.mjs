import assert from 'node:assert/strict';
import test from 'node:test';
import { libpqConnectionUrl } from './postgres-connection-url.mjs';

test('a double-encoded : in the password is not decoded into the userinfo delimiter', () => {
  // Distinct from encoded : in the password (p%3Ass, a single-encoded
  // user:password delimiter), from double-encoded @ (p%2540ss, the
  // userinfo/host delimiter after two decodeURIComponent turns), from
  // encoded % in the password (p%25ss), and from encoded : in the
  // username. p%253Ass is a password containing the three characters
  // %, 3, and A — one decodeURIComponent turn yields %3A, not :.
  // Decoding twice would inject : before the userinfo split, taking
  // `ss@h/db?sslmode=require` as the host and dropping sslmode. A
  // colon-only sanitizer that locked p%3Ass, or an at-only double-decode
  // check that locked p%2540ss, would still miss this sequence. The
  // bytes stay encoded.
  assert.equal(
    libpqConnectionUrl('postgresql://u:p%253Ass@h/db?sslmode=require').url,
    'postgresql://u:p%253Ass@h/db?sslmode=require',
  );
});
