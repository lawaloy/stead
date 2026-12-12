import assert from 'node:assert/strict';
import test from 'node:test';
import { libpqConnectionUrl } from './postgres-connection-url.mjs';

test('an encoded tab in the password is not treated as a field separator', () => {
  // Distinct from encoded space (%20, form-urlencoded plus / IFS space),
  // encoded CR (%0D, line terminator), encoded newline (%0A, line feed),
  // encoded + (%2B), and encoded % (%25). p%09ss is a password containing
  // a tab. Decoding then interpolating into a shell, TSV, or unquoted
  // libpq keyword/value would split the password at the tab and treat
  // `ss@h/db?sslmode=require` as the next field. The bytes stay encoded.
  assert.equal(
    libpqConnectionUrl('postgresql://u:p%09ss@h/db?sslmode=require').url,
    'postgresql://u:p%09ss@h/db?sslmode=require',
  );
});
