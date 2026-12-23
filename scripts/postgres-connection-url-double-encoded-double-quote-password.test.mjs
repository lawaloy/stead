import assert from 'node:assert/strict';
import test from 'node:test';
import { libpqConnectionUrl } from './postgres-connection-url.mjs';

test('a double-encoded double quote in the password is not decoded into a quote delimiter', () => {
  // Distinct from encoded " in the password (p%22ss, a single-encoded
  // double quote that decodeURIComponent must not run twice and that
  // URL / shell parsers must not treat as closing userinfo), from
  // double-encoded ` (p%2560ss), from double-encoded ~ (p%257Ess), from
  // double-encoded ^ (p%255Ess), from double-encoded ! (p%2521ss), from
  // double-encoded $ (p%2524ss), from double-encoded * (p%252Ass), from
  // double-encoded space (p%2520ss), from double-encoded comma
  // (p%252Css), from double-encoded = (p%253Dss), from double-encoded +
  // (p%252Bss), from double-encoded % (p%2525ss), from double-encoded ;
  // (p%253Bss), from double-encoded & (p%2526ss), from double-encoded #
  // (p%2523ss), from double-encoded ? (p%253Fss), from double-encoded /
  // (p%252Fss), from double-encoded : (p%253Ass), and from
  // double-encoded @ (p%2540ss). p%2522ss is a password containing the
  // three characters %, 2, and 2 after one decodeURIComponent turn —
  // that yields %22, not ". Decoding until no % remains would inject a
  // double quote into userinfo; interpolating the URL into a shell or
  // splitting on quotes would truncate the password. A quote-only
  // sanitizer that locked p%22ss, or a delimiter-only double-decode
  // check, would still miss this sequence. The bytes stay encoded.
  assert.equal(
    libpqConnectionUrl('postgresql://u:p%2522ss@h/db?sslmode=require').url,
    'postgresql://u:p%2522ss@h/db?sslmode=require',
  );
});
