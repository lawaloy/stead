#!/usr/bin/env node
// Repeatable API load and soak test with no dependencies beyond Node.
// Each virtual user signs in through dev-provider OTP, creates a goal, then
// loops transactions, dashboard reads, and CSV and PDF statement imports
// until the duration ends, and finally deletes its account (unless
// --keep-accounts, which leaves the data behind, e.g. for the backup drill).
//
// Run only against a local or disposable API started with SMS_PROVIDER=dev,
// DEV_EXPOSE_OTP=true, and OTP request limits raised above the user count
// (see docs/load-testing.md). It refuses non-loopback URLs unless
// --allow-remote is passed.
import { randomInt, randomUUID } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { performance } from 'node:perf_hooks';
import { parseArgs } from 'node:util';

const { values: args } = parseArgs({
  options: {
    'base-url': { type: 'string', default: 'http://127.0.0.1:3000' },
    users: { type: 'string', default: '10' },
    duration: { type: 'string', default: '60' },
    'allow-remote': { type: 'boolean', default: false },
    'keep-accounts': { type: 'boolean', default: false },
    'summary-file': { type: 'string' },
    'max-p95-ms': { type: 'string', default: '5000' },
  },
});

const baseUrl = new URL(args['base-url']);
const users = Number(args.users);
const durationMs = Number(args.duration) * 1_000;
if (!Number.isInteger(users) || users < 1 || users > 500)
  throw new Error('--users must be an integer from 1 to 500.');
if (!Number.isFinite(durationMs) || durationMs < 1_000)
  throw new Error('--duration must be at least 1 second.');
if (
  !['127.0.0.1', 'localhost', '[::1]'].includes(baseUrl.hostname) &&
  !args['allow-remote']
)
  throw new Error(
    'Refusing a non-loopback API. Pass --allow-remote only for a disposable environment.',
  );

const pdf = readFileSync(
  new URL('../mobile/.maestro/fixtures/statement.pdf', import.meta.url),
);
const samples = new Map();
const failures = new Map();

const record = (name, ms, ok, status) => {
  if (!samples.has(name)) samples.set(name, []);
  samples.get(name).push(ms);
  if (!ok) {
    const key = `${name} ${status}`;
    failures.set(key, (failures.get(key) ?? 0) + 1);
  }
};

async function call(
  name,
  method,
  path,
  { token, json, form, headers, shedsLoad = false } = {},
) {
  const started = performance.now();
  let status = 'network';
  try {
    const response = await fetch(new URL(path, baseUrl), {
      method,
      headers: {
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(json ? { 'Content-Type': 'application/json' } : {}),
        ...headers,
      },
      body: json ? JSON.stringify(json) : form,
      signal: AbortSignal.timeout(30_000),
    });
    status = response.status;
    const text = await response.text();
    // PDF extraction deliberately sheds load with 503 when its readers are
    // busy. Report it as its own row instead of a failure.
    if (status === 503 && shedsLoad) {
      record(`${name} (503 busy)`, performance.now() - started, true, status);
      return null;
    }
    const ok = response.ok;
    record(name, performance.now() - started, ok, status);
    if (!ok) {
      if (status === 429 && name.startsWith('auth.'))
        console.error(
          'OTP rate limit reached: raise the AUTH_OTP_REQUEST_LIMIT_* settings on the API under test.',
        );
      throw new Error(`${name} returned ${status}`);
    }
    return text ? JSON.parse(text) : null;
  } catch (error) {
    if (status === 'network')
      record(name, performance.now() - started, false, status);
    throw error;
  }
}

const isoDay = (offsetDays) =>
  new Date(Date.now() + offsetDays * 86_400_000).toISOString();

async function virtualUser(index, deadline) {
  const phone = `+23480${String(randomInt(100_000_000)).padStart(8, '0')}`;
  const device = { 'X-Stead-Device-Id': randomUUID() };
  const { otp } = await call('auth.request-otp', 'POST', '/auth/request-otp', {
    json: { countryIso: 'NG', phone },
    headers: { ...device, 'Idempotency-Key': randomUUID() },
  });
  if (!otp)
    throw new Error(
      'The API did not return a development OTP; set DEV_EXPOSE_OTP=true.',
    );
  const { token } = await call('auth.verify-otp', 'POST', '/auth/verify-otp', {
    json: { countryIso: 'NG', phone, otp },
    headers: { ...device, 'Idempotency-Key': randomUUID() },
  });
  try {
    const goal = await call('goals.create', 'POST', '/goals', {
      token,
      json: {
        name: `Load goal ${index}`,
        amountTotalKobo: 120_000_000,
        dueDate: isoDay(180),
        monthlyIncomeKobo: 30_000_000,
      },
    });
    for (let iteration = 0; performance.now() < deadline; iteration += 1) {
      await call('transactions.create', 'POST', '/transactions', {
        token,
        json: {
          direction: iteration % 3 === 0 ? 'out' : 'in',
          amountKobo: 100 + randomInt(1_000_000),
          occurredAt: new Date().toISOString(),
          goalId: goal.id,
          note: `Load ${iteration}`,
        },
      });
      await call('transactions.list', 'GET', '/transactions', { token });
      await call('dashboard.stability', 'GET', '/dashboard/stability', {
        token,
      });
      // Unique narrations keep every import new instead of a duplicate.
      const day = String((iteration % 28) + 1).padStart(2, '0');
      const csv = [
        'Transaction Date,Narration,Debit,Credit',
        `${day}/10/2026,Load salary ${index}-${iteration},,120000`,
        `${day}/10/2026,Load groceries ${index}-${iteration},24000,`,
      ].join('\n');
      await call('import.preview', 'POST', '/transactions/import/preview', {
        token,
        json: { csv, goalId: goal.id },
      });
      await call('import.confirm', 'POST', '/transactions/import', {
        token,
        json: { csv, rowNumbers: [2, 3], goalId: goal.id },
      });
      const form = new FormData();
      form.append(
        'file',
        new Blob([pdf], { type: 'application/pdf' }),
        'statement.pdf',
      );
      await call('import.pdf', 'POST', '/transactions/import/pdf', {
        token,
        form,
        shedsLoad: true,
      });
    }
  } finally {
    if (!args['keep-accounts'])
      await call('account.delete', 'DELETE', '/account', {
        token,
        json: { confirmation: 'DELETE' },
      });
  }
}

const percentile = (sorted, p) =>
  sorted[Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1)];

const started = performance.now();
const deadline = started + durationMs;
const results = await Promise.allSettled(
  Array.from({ length: users }, (_, index) => virtualUser(index, deadline)),
);
const elapsedSeconds = (performance.now() - started) / 1_000;

const rows = [...samples.entries()].map(([name, values]) => {
  const sorted = [...values].sort((a, b) => a - b);
  return {
    endpoint: name,
    requests: values.length,
    'req/s': Number((values.length / elapsedSeconds).toFixed(1)),
    'p50 ms': Math.round(percentile(sorted, 50)),
    'p95 ms': Math.round(percentile(sorted, 95)),
    'p99 ms': Math.round(percentile(sorted, 99)),
    'max ms': Math.round(sorted.at(-1)),
  };
});
const total = rows.reduce((sum, row) => sum + row.requests, 0);
const failed = [...failures.values()].reduce((sum, count) => sum + count, 0);
console.log(
  `Users ${users}, duration ${elapsedSeconds.toFixed(0)} s, requests ${total}, ` +
    `throughput ${(total / elapsedSeconds).toFixed(1)} req/s, failed ${failed}`,
);
console.table(rows);
if (failed) console.table(Object.fromEntries(failures));
const crashed = results.filter((result) => result.status === 'rejected');
for (const result of crashed) console.error(String(result.reason));
const maxP95 = Number(args['max-p95-ms']);
const slow = rows.filter(
  (row) => !String(row.endpoint).includes('503 busy') && row['p95 ms'] > maxP95,
);
if (slow.length)
  console.error(
    `p95 exceeded ${maxP95} ms: ${slow.map((row) => row.endpoint).join(', ')}`,
  );
const summary = {
  users,
  durationSeconds: Number(elapsedSeconds.toFixed(1)),
  requests: total,
  throughput: Number((total / elapsedSeconds).toFixed(1)),
  failed,
  crashed: crashed.length,
  maxP95Ms: maxP95,
  slowEndpoints: slow.map((row) => row.endpoint),
  endpoints: rows,
};
if (args['summary-file']) {
  writeFileSync(args['summary-file'], `${JSON.stringify(summary, null, 2)}\n`);
}
process.exitCode = failed || crashed.length || slow.length ? 1 : 0;
