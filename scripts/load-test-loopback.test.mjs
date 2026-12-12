import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const script = fileURLToPath(new URL('./load-test.mjs', import.meta.url));

const run = (args) =>
  spawnSync(process.execPath, [script, ...args], {
    encoding: 'utf8',
    timeout: 5_000,
  });

test('the load test refuses non-loopback APIs before opening a connection', () => {
  for (const url of [
    'http://example.com',
    'https://example.com:443',
    'http://192.168.0.1:3000',
    'http://0.0.0.0:3000',
    'http://127.0.0.1.example.com',
    'http://[::ffff:8.8.8.8]',
  ]) {
    const result = run(['--base-url', url, '--users', '1', '--duration', '1']);
    assert.notEqual(result.status, 0, url);
    assert.match(
      `${result.stderr}${result.stdout}`,
      /Refusing a non-loopback API/,
      url,
    );
  }
});

test('the load test rejects user and duration bounds before contacting the API', () => {
  const cases = [
    [['--users', '0'], /--users must be an integer from 1 to 500/],
    [['--users', '501'], /--users must be an integer from 1 to 500/],
    [['--users', '1.5'], /--users must be an integer from 1 to 500/],
    [['--duration', '0'], /--duration must be at least 1 second/],
    [['--duration', 'abc'], /--duration must be at least 1 second/],
  ];
  for (const [args, message] of cases) {
    const result = run(args);
    assert.notEqual(result.status, 0, args.join(' '));
    assert.match(`${result.stderr}${result.stdout}`, message, args.join(' '));
  }
});
