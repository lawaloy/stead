import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const workflow = readFileSync(
  new URL('../.github/workflows/native-artifact-cleanup.yml', import.meta.url),
  'utf8',
).replace(/\r/g, '');
const marker = '          script: |\n';
const scriptStart = workflow.indexOf(marker);
assert.notEqual(scriptStart, -1, 'Cleanup workflow script block must exist.');
const script = workflow
  .slice(scriptStart + marker.length)
  .split('\n')
  .map((line) => line.slice(12))
  .join('\n');
const runCleanup = new Function(
  'github',
  'context',
  'core',
  `return (async () => {\n${script}\n})()`,
);

const sha = (character) => character.repeat(40);
const cancelledRun = (overrides = {}) => ({
  id: 101,
  conclusion: 'cancelled',
  run_attempt: 1,
  path: '.github/workflows/native-ci.yml',
  event: 'pull_request',
  head_branch: 'feature/native-cleanup',
  head_repository: { id: 23, full_name: 'lawaloy/stead' },
  head_sha: sha('a'),
  pull_requests: [{ number: 17 }],
  ...overrides,
});

const pullHead = (run, overrides = {}) => ({
  ref: run.head_branch,
  repo: {
    id: run.head_repository.id,
    full_name: run.head_repository.full_name,
  },
  sha: run.head_sha,
  ...overrides,
});

const fixture = ({
  run = cancelledRun(),
  pull = { state: 'open', head: { sha: run.head_sha } },
  branch = { commit: { sha: run.head_sha } },
  artifacts = [],
  associated = [],
  pullError,
  branchError,
  deleteError,
  jobs = [],
  annotations = [],
  latest = { run_attempt: 1, status: 'completed', conclusion: 'failure' },
  rerunError,
} = {}) => {
  const calls = {
    artifactLists: [],
    deletes: [],
    infos: [],
    pullGets: [],
    warnings: [],
    reruns: [],
  };
  const listAssociated = () => {};
  const listArtifacts = () => {};
  const listJobs = () => {};
  const listAnnotations = () => {};
  const github = {
    request: async (route, args) => {
      assert.equal(
        route,
        'POST /repos/{owner}/{repo}/actions/jobs/{job_id}/rerun',
      );
      calls.reruns.push(args);
      if (rerunError) throw rerunError;
    },
    paginate: async (method, args) => {
      if (method === listAssociated) return associated;
      if (method === listJobs) {
        assert.equal(args.run_id, run.id);
        assert.equal(args.filter, 'latest');
        return jobs;
      }
      if (method === listAnnotations) {
        assert.equal(args.check_run_id, 700);
        return annotations;
      }
      if (method === listArtifacts) {
        calls.artifactLists.push(args);
        return artifacts;
      }
      throw new Error('Unexpected pagination method.');
    },
    rest: {
      checks: { listAnnotations },
      repos: {
        listPullRequestsAssociatedWithCommit: listAssociated,
        getBranch: async () => {
          if (branchError) throw branchError;
          return { data: branch };
        },
      },
      pulls: {
        get: async (args) => {
          calls.pullGets.push(args);
          if (pullError) throw pullError;
          return { data: pull };
        },
      },
      actions: {
        listJobsForWorkflowRun: listJobs,
        getWorkflowRun: async ({ run_id }) => {
          assert.equal(run_id, run.id);
          return { data: latest };
        },
        listWorkflowRunArtifacts: listArtifacts,
        deleteArtifact: async (args) => {
          calls.deletes.push(args);
          if (deleteError) throw deleteError;
        },
      },
    },
  };
  const context = {
    payload: { workflow_run: run, repository: { id: 23 } },
    repo: { owner: 'lawaloy', repo: 'stead' },
  };
  const core = {
    info: (message) => calls.infos.push(message),
    warning: (message) => calls.warnings.push(message),
  };

  return {
    calls,
    execute: () => runCleanup(github, context, core),
  };
};

const unassigned = {
  id: 42,
  name: 'native-ios',
  conclusion: 'cancelled',
  runner_id: 0,
  runner_name: '',
  steps: [],
  check_run_url: 'https://api.github.com/repos/lawaloy/stead/check-runs/700',
};
const capacity = {
  annotation_level: 'failure',
  message:
    'The job was not acquired by Runner of type hosted even after multiple attempts',
};
const failedRun = (overrides) =>
  cancelledRun({ conclusion: 'failure', ...overrides });
const readiness = { name: 'Native Readiness', conclusion: 'failure' };
const runnerFixture = (overrides = {}) =>
  fixture({
    run: failedRun(),
    jobs: [unassigned, readiness],
    annotations: [capacity],
    ...overrides,
  });

test('only the unassigned iOS job gets another chance on a current PR, push or dispatch', async () => {
  for (const event of ['pull_request', 'push', 'workflow_dispatch']) {
    const { calls, execute } = runnerFixture({ run: failedRun({ event }) });
    await execute();
    assert.deepEqual(calls.reruns, [
      { owner: 'lawaloy', repo: 'stead', job_id: 42 },
    ]);
    assert.deepEqual(calls.artifactLists, []);
  }
});

test('capacity recovery never replays a started job or hides other failures', async () => {
  for (const overrides of [
    { jobs: [] },
    { jobs: [{ ...unassigned, runner_id: 12 }, readiness] },
    { jobs: [{ ...unassigned, steps: [{ name: 'Checkout' }] }, readiness] },
    { jobs: [{ ...unassigned, conclusion: 'failure' }, readiness] },
    {
      jobs: [
        unassigned,
        readiness,
        { name: 'native-android', conclusion: 'failure' },
      ],
    },
    { annotations: [] },
    { annotations: [{ ...capacity, message: 'Cancelled by user' }] },
    { annotations: [{ ...capacity, annotation_level: 'notice' }] },
    { run: cancelledRun() },
    { run: failedRun({ run_attempt: 2 }) },
    { run: failedRun({ head_repository: { id: 77 } }) },
    { run: failedRun({ path: '.github/workflows/other.yml' }) },
    { latest: { run_attempt: 2, status: 'in_progress' } },
    { pull: { state: 'closed' } },
    { pull: { state: 'open', head: { sha: sha('b') } } },
    { pull: { state: 'open', draft: true, head: { sha: sha('a') } } },
    {
      run: failedRun({ event: 'push' }),
      branch: { commit: { sha: sha('b') } },
    },
  ]) {
    const { calls, execute } = runnerFixture(overrides);
    await execute();
    assert.deepEqual(calls.reruns, [], JSON.stringify(overrides));
    assert.deepEqual(calls.artifactLists, []);
  }
});

test('a rejected capacity rerun fails the follow-up visibly', async () => {
  const { execute } = runnerFixture({
    run: failedRun({ event: 'push' }),
    rerunError: new Error('access denied'),
  });
  await assert.rejects(execute, /access denied/);
});

test('cancelled current-head PR applications remain available for rerun', async () => {
  const { calls, execute } = fixture();
  await execute();
  assert.deepEqual(calls.artifactLists, []);
  assert.deepEqual(calls.deletes, []);
  assert.match(calls.infos.join('\n'), /retaining its applications for rerun/);
});

test('missing workflow payload metadata prefers an associated open PR', async () => {
  const run = cancelledRun({ pull_requests: [] });
  const { calls, execute } = fixture({
    run,
    associated: [
      {
        number: 15,
        state: 'open',
        head: pullHead(run, {
          repo: { id: 99, full_name: 'someone-else/stead' },
        }),
      },
      { number: 16, state: 'closed', head: pullHead(run) },
      { number: 17, state: 'open', head: pullHead(run) },
    ],
  });
  await execute();
  assert.equal(calls.pullGets[0].pull_number, 17);
  assert.deepEqual(calls.artifactLists, []);
});

test('an associated PR that advanced still resolves by repository and branch', async () => {
  const run = cancelledRun({ pull_requests: [] });
  const advancedSha = sha('b');
  const { calls, execute } = fixture({
    run,
    associated: [
      {
        number: 17,
        state: 'open',
        head: pullHead(run, { sha: advancedSha }),
      },
    ],
    pull: { state: 'open', head: { sha: advancedSha } },
    artifacts: [{ id: 9, name: 'ios-simulator-app', expired: false }],
  });
  await execute();
  assert.equal(calls.pullGets[0].pull_number, 17);
  assert.deepEqual(
    calls.deletes.map(({ artifact_id }) => artifact_id),
    [9],
  );
});

test('an advanced PR deletes only live simulator applications from its cancelled run', async () => {
  const { calls, execute } = fixture({
    pull: { state: 'open', head: { sha: sha('b') } },
    artifacts: [
      { id: 1, name: 'android-simulator-app', expired: false },
      { id: 2, name: 'ios-simulator-app', expired: false },
      { id: 3, name: 'ios-native-journey-logs', expired: false },
      { id: 4, name: 'android-simulator-app', expired: true },
    ],
  });
  await execute();
  assert.deepEqual(calls.artifactLists, [
    { owner: 'lawaloy', repo: 'stead', run_id: 101, per_page: 100 },
  ]);
  assert.deepEqual(
    calls.deletes.map(({ artifact_id }) => artifact_id),
    [1, 2],
  );
});

test('closed PR and deleted branch applications are obsolete', async () => {
  const closed = fixture({
    pull: { state: 'closed', head: { sha: sha('a') } },
    artifacts: [{ id: 5, name: 'ios-simulator-app', expired: false }],
  });
  await closed.execute();
  assert.deepEqual(
    closed.calls.deletes.map(({ artifact_id }) => artifact_id),
    [5],
  );

  const deletedBranch = fixture({
    run: cancelledRun({
      event: 'workflow_dispatch',
      pull_requests: [],
    }),
    branchError: Object.assign(new Error('Not Found'), { status: 404 }),
    artifacts: [{ id: 6, name: 'android-simulator-app', expired: false }],
  });
  await deletedBranch.execute();
  assert.deepEqual(
    deletedBranch.calls.deletes.map(({ artifact_id }) => artifact_id),
    [6],
  );
});

test('lookup uncertainty retains cancelled applications', async () => {
  const { calls, execute } = fixture({
    pullError: new Error('API unavailable'),
  });
  await execute();
  assert.deepEqual(calls.artifactLists, []);
  assert.deepEqual(calls.deletes, []);
  assert.match(calls.warnings.join('\n'), /retaining its applications/);
});

test('an artifact deletion race is accepted only when the artifact is already gone', async () => {
  const gone = fixture({
    pull: { state: 'closed', head: { sha: sha('a') } },
    artifacts: [{ id: 7, name: 'ios-simulator-app', expired: false }],
    deleteError: Object.assign(new Error('Not Found'), { status: 404 }),
  });
  await gone.execute();
  assert.match(gone.calls.infos.join('\n'), /already deleted or expired/);

  const denied = fixture({
    pull: { state: 'closed', head: { sha: sha('a') } },
    artifacts: [{ id: 8, name: 'ios-simulator-app', expired: false }],
    deleteError: Object.assign(new Error('Forbidden'), { status: 403 }),
  });
  await assert.rejects(denied.execute(), /Forbidden/);
});
