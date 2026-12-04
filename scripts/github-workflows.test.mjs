import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT } from './toolchain.mjs';

// Execute the actual workflow bodies, with every GitHub write intercepted.
const script = (file, step) => {
  const lines = readFileSync(
    join(ROOT, '.github/workflows', file),
    'utf8',
  ).split(/\r?\n/);
  const start = lines.findIndex((line) => line.trim() === `- name: ${step}`);
  assert.ok(start >= 0);
  const index = lines.findIndex(
    (line, i) => i > start && line.trim() === 'script: |',
  );
  assert.ok(index > start);
  const body = [];
  for (const line of lines.slice(index + 1)) {
    if (line.trim() && !line.startsWith('            ')) break;
    body.push(line.slice(12));
  }
  return new (Object.getPrototypeOf(async function () {}).constructor)(
    'github',
    'context',
    'core',
    'process',
    'require',
    'setTimeout',
    body.join('\n'),
  );
};
const context = { repo: { owner: 'owner', repo: 'stead' }, payload: {} };
const prepare = script('pr-auto-prepare-reusable.yml', 'Inspect PR metadata');
const finish = script('pr-auto-finish-reusable.yml', 'Merge PR when ready');
const required = [
  { name: 'ci', path: '.github/workflows/ci.yml' },
  { name: 'native-ci', path: '.github/workflows/native-ci.yml' },
  { name: 'CodeQL Advanced', path: '.github/workflows/codeql.yml' },
  {
    name: 'Dependency review',
    path: '.github/workflows/dependency-review.yml',
  },
  {
    name: 'Dependency Audit',
    path: '.github/workflows/dependency-audit.yml',
  },
];
const pr = () => ({
  number: 42,
  state: 'open',
  draft: false,
  user: { login: 'dependabot[bot]' },
  labels: [],
  head: {
    sha: 'current',
    ref: 'dependabot/npm/mobile/expo',
    repo: { full_name: 'owner/stead' },
  },
  base: { ref: 'main', repo: { full_name: 'owner/stead' } },
  mergeable_state: 'clean',
});
const runs = () =>
  required.map(({ name, path }) => ({
    name,
    path,
    head_sha: 'current',
    status: 'completed',
    conclusion: 'success',
  }));
const runPrepare = async (pull, files = [], runOverrides = {}) => {
  const outputs = {};
  let fileRequests = 0;
  const github = {
    rest: {
      pulls: {
        list: async () => ({ data: [pull] }),
        listFiles: () => {},
      },
    },
    paginate: async () => {
      fileRequests += 1;
      return files;
    },
  };
  await prepare(
    github,
    {
      ...context,
      payload: {
        workflow_run: {
          event: 'pull_request',
          path: '.github/workflows/ci.yml',
          head_repository: { full_name: 'owner/stead' },
          head_sha: 'current',
          head_branch: pull.head.ref,
          ...runOverrides,
        },
      },
    },
    { setOutput: (name, value) => (outputs[name] = value) },
    { env: { LANE: 'auto' } },
    () => {
      throw Error('Unexpected require');
    },
    setTimeout,
  );
  return { fileRequests, outputs };
};
test('one preparation entrypoint resolves both trusted dependency lanes', async () => {
  const dependabot = await runPrepare(pr(), [
    { filename: 'mobile/package-lock.json' },
  ]);
  assert.equal(dependabot.outputs.trusted, 'true');
  assert.equal(dependabot.outputs.lane, 'dependabot');
  assert.equal(dependabot.outputs['changed-workspaces'], '["mobile"]');

  const maintenance = await runPrepare(
    {
      ...pr(),
      user: { login: 'github-actions[bot]' },
      labels: [{ name: 'dependencies' }],
      head: {
        ...pr().head,
        ref: 'chore/api-deps-maintenance',
        repo: { full_name: 'owner/stead' },
      },
    },
    [{ filename: 'api/package.json' }],
  );
  assert.equal(maintenance.outputs.trusted, 'true');
  assert.equal(maintenance.outputs.lane, 'maintenance');
  assert.equal(maintenance.outputs['changed-workspaces'], '["api"]');

  const untrusted = await runPrepare({
    ...pr(),
    user: { login: 'human' },
  });
  assert.equal(untrusted.outputs.trusted, 'false');
  assert.equal(untrusted.outputs.lane, 'untrusted');
  assert.equal(untrusted.fileRequests, 0);
});

test('preparation ignores fork runs, stale SHAs, unrelated workflows and closed or retargeted PRs', async () => {
  for (const [pull, run] of [
    [pr(), { head_repository: { full_name: 'fork/stead' } }],
    [pr(), { head_sha: 'previous' }],
    [pr(), { path: '.github/workflows/other.yml' }],
    [pr(), { event: 'push' }],
    [
      { ...pr(), head: { ...pr().head, repo: { full_name: 'fork/stead' } } },
      {},
    ],
    [{ ...pr(), base: { ...pr().base, ref: 'release' } }, {}],
    [{ ...pr(), state: 'closed' }, {}],
  ]) {
    const result = await runPrepare(pull, [], run);
    assert.notEqual(result.outputs.trusted, 'true');
    assert.equal(result.fileRequests, 0);
  }
});
const runFinish = async (
  pull = pr(),
  workflows = runs(),
  files = [{ filename: 'mobile/package-lock.json' }],
) => {
  const writes = [];
  const requests = [];
  const failures = [];
  const github = {
    rest: {
      pulls: {
        get: async () => ({ data: pull }),
        listFiles: () => {},
        merge: async (args) => writes.push(['merge', args]),
        updateBranch: async (args) => writes.push(['update', args]),
      },
      actions: { listWorkflowRunsForRepo: () => {} },
      issues: {
        listComments: () => {},
        createComment: async (args) => writes.push(['comment', args]),
        addLabels: async (args) => writes.push(['label', args]),
      },
    },
    paginate: async (endpoint, args) => {
      if (endpoint === github.rest.pulls.listFiles) return files;
      requests.push(args);
      return endpoint === github.rest.actions.listWorkflowRunsForRepo
        ? workflows.filter((run) => run.head_sha === args.head_sha)
        : [];
    },
  };
  await finish(
    github,
    context,
    { info: () => {}, setFailed: (message) => failures.push(message) },
    { env: { LANE: 'auto', PULL_NUMBER: '42' } },
    () => {
      throw Error('Unexpected require');
    },
    (callback) => queueMicrotask(callback),
  );
  return { failures, writes, requests };
};
test('automation never merges human PRs, drafts, closed PRs or blocked bot PRs', async () => {
  for (const override of [
    { user: { login: 'human' } },
    { draft: true },
    { state: 'closed' },
    { labels: [{ name: 'automerge-blocked' }] },
  ])
    assert.deepEqual((await runFinish({ ...pr(), ...override })).writes, []);
});
test('automation waits boundedly for missing, pending and stale-head workflows', async () => {
  for (const workflows of [
    runs().slice(1),
    runs().map((run) => ({ ...run, status: 'in_progress' })),
    runs().map((run) => ({ ...run, head_sha: 'old' })),
  ]) {
    const result = await runFinish(pr(), workflows);
    assert.deepEqual(result.writes, []);
    assert.equal(result.failures.length, 1);
    assert.match(
      result.failures[0],
      /Timed out waiting for required workflows/,
    );
  }
});
test('automation blocks failed and cancelled workflows with a rerunnable readiness failure', async () => {
  for (const conclusion of ['failure', 'cancelled']) {
    const result = await runFinish(
      pr(),
      runs().map((run) => ({ ...run, conclusion })),
    );
    assert.deepEqual(result.writes, []);
    assert.equal(result.failures.length, 1);
    assert.match(
      result.failures[0],
      /Rerun or dispatch Dependency Auto Finish/,
    );
    assert.equal(result.requests.length, 1);
  }
});
test('automation requests checks for the current head and binds a merge to that same SHA', async () => {
  const { writes, requests } = await runFinish();
  assert.equal(writes.length, 1);
  assert.equal(writes[0][1].sha, 'current');
  assert.equal(requests[0].head_sha, 'current');
});
test('automation matches dynamic run names by workflow path and respects audit path filters', async () => {
  const dynamicNames = runs().map((run) =>
    run.path === '.github/workflows/native-ci.yml'
      ? { ...run, name: 'native-ci / pull_request / PR #42' }
      : run,
  );
  assert.equal((await runFinish(pr(), dynamicNames)).writes.length, 1);

  const withoutAudit = runs().filter(
    (run) => run.path !== '.github/workflows/dependency-audit.yml',
  );
  assert.equal(
    (await runFinish(pr(), withoutAudit, [{ filename: 'README.md' }])).writes
      .length,
    1,
  );
  assert.match(
    (
      await runFinish(pr(), withoutAudit, [
        { filename: 'mobile/package-lock.json' },
      ])
    ).failures[0],
    /Timed out waiting for required workflows/,
  );
});
test('behind Dependabot branches wait without merging or updating the branch', async () => {
  assert.deepEqual(
    (await runFinish({ ...pr(), mergeable_state: 'behind' })).writes,
    [],
  );
});

const describe = script('pr-description.yml', 'Update PR description');
const runDescription = async (body, auto, action = 'synchronize') => {
  const writes = [];
  await describe(
    { rest: { pulls: { update: async (args) => writes.push(args) } } },
    { ...context, payload: { action, pull_request: { number: 42, body } } },
    { info: () => {} },
    { env: {} },
    (name) => {
      assert.equal(name, 'fs');
      return { readFileSync: () => auto };
    },
    (callback) => queueMicrotask(callback),
  );
  return writes;
};
test('description sync preserves human content around the generated block', async () => {
  const before = '## What + Why\n\n- Fix validation.';
  const after = '## Checks\n\n- Verified locally.';
  const writes = await runDescription(
    `${before}\n\n<!-- AUTO:START -->\nold\n<!-- AUTO:END -->\n\n${after}`,
    'new',
  );
  assert.equal(writes.length, 1);
  assert.ok(writes[0].body.startsWith(before));
  assert.ok(writes[0].body.endsWith(after));
  assert.ok(!writes[0].body.includes('\nold\n'));
});
test('description sync waits for a filled What + Why and truncates whole generated lines', async () => {
  assert.deepEqual(
    await runDescription('## What + Why\n\n- \n\n## Checks\n', 'generated'),
    [],
  );
  const [write] = await runDescription(
    '## What + Why\n\n- Content.',
    '- `mobile/src/a-long-path.ts`\n'.repeat(100),
  );
  assert.ok(write.body.includes('\n\n...'));
  assert.ok(!write.body.includes('`mobile/src/a-long-path\n'));
});
