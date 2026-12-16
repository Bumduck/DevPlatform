import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync, mkdtempSync, rmSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildContext, renderMarkdown } from '../src/application/context.mjs';

const cli = fileURLToPath(new URL('../src/cli/index.mjs', import.meta.url));
const example = name => fileURLToPath(new URL('../examples/' + name + '.json', import.meta.url));
const load = name => JSON.parse(readFileSync(example(name), 'utf8'));

function sandbox(t) {
  const cwd = mkdtempSync(join(tmpdir(), '수동 작업 '));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  return cwd;
}

function run(cwd, args, expected = 0) {
  const result = spawnSync(process.execPath, [cli, 'export', ...args], {
    cwd, encoding: 'utf8', timeout: 10000,
  });
  assert.ifError(result.error);
  assert.equal(result.status, expected, result.stderr);
  assert.equal(expected ? result.stdout : result.stderr, '');
  assert.ok(!result.stderr.includes(cwd));
  return expected ? result.stderr : result.stdout;
}

for (const [profile, marker] of [['game', '세이브/로드'], ['game-engine', '렌더링']]) {
  test(profile + ' exports reusable JSON and the same manual brief from an unrelated cwd', t => {
    const cwd = sandbox(t);
    const file = join(cwd, '작업 컨텍스트.json');
    assert.equal(run(cwd, [example(profile), 'json', file]), '');
    const json = readFileSync(file, 'utf8');
    assert.equal(run(cwd, [file, 'json']), json);
    const context = JSON.parse(json);
    assert.equal(context.project.profile, profile);
    assert.equal(context.profileChecks.length, 5);
    const brief = run(cwd, [file]);
    assert.equal(run(cwd, [example(profile), 'markdown']), brief);
    for (const value of [marker, context.task.id, context.task.baseSha, context.task.scope[0].path,
      ...context.task.requirements, ...context.project.policy, ...context.task.dependencies,
      ...context.handover.checks, ...context.handover.blockers, context.handover.next]) {
      assert.ok(brief.includes(value), value);
    }
    assert.equal(run(cwd, [file, 'markdown', '작업.md']), '');
    assert.equal(readFileSync(join(cwd, '작업.md'), 'utf8'), brief);
  });
}

test('rejects cross-project, unknown fields or versions and stale profile data', () => {
  for (const patch of [
    doc => { doc.task.projectId = 'other'; }, doc => { doc.project.profile = '__proto__'; },
    doc => { doc.schemaVersion = 2; }, doc => { doc.task.scope = []; },
    doc => { doc.approvals = []; }, doc => { doc.handover.checks = []; },
    doc => { doc.profileChecks = ['replaced']; }, doc => { doc.task.extra = 'raw'; },
    doc => { doc.handover.next = 'line\nbreak'; }, doc => { doc.handover.schemaVersion = 0; },
  ]) {
    const input = load('game');
    patch(input);
    assert.equal(buildContext(input).ok, false);
  }
});

test('local paths are omitted, policy extends checks and checkpoint edits round-trip', () => {
  const input = load('game');
  input.project.canonicalRepoPath = '/private/location';
  input.task.worktree = 'C:\\private\\location';
  input.project.policy.push('Custom check');
  const context = buildContext(input).value;
  assert.doesNotMatch(JSON.stringify(context), /private/);
  assert.match(renderMarkdown(context), /Custom check/);
  assert.equal(context.profileChecks.length, 5);
  assert.equal(input.project.canonicalRepoPath, '/private/location');
  context.handover.next = 'Resume after review';
  assert.match(renderMarkdown(buildContext(context).value), /Resume after review/);
});

test('handles malformed, missing and oversized files and fails closed on sensitive text', t => {
  const cwd = sandbox(t);
  const file = join(cwd, 'private-marker.json');
  for (const content of ['{', Buffer.from([255]), 'x'.repeat(1024 * 1024 + 1), 'null']) {
    writeFileSync(file, content);
    assert.doesNotMatch(run(cwd, [file], 1), /private-marker/);
  }
  assert.doesNotMatch(run(cwd, ['private-marker'], 1), /private-marker/);
  const input = load('game');
  input.task.title = 'password=' + 'private-marker';
  writeFileSync(file, JSON.stringify(input));
  const message = run(cwd, [file, 'json', 'never.json'], 1);
  assert.match(message, /SENSITIVE_INPUT/);
  assert.doesNotMatch(message, /private-marker/);
  assert.equal(existsSync(join(cwd, 'never.json')), false);
});

test('commands remain literal data and existing files cannot be overwritten', t => {
  const cwd = sandbox(t);
  const input = load('game');
  input.handover.checks = ['node -e "require(\'fs\').writeFileSync(\'ran\', \'1\')"'];
  const file = join(cwd, 'input.json');
  const original = '\uFEFF' + JSON.stringify(input);
  writeFileSync(file, original);
  assert.match(run(cwd, [file]), /writeFileSync/);
  assert.equal(existsSync(join(cwd, 'ran')), false);
  assert.match(run(cwd, [file, 'json', file], 1), /ALREADY_EXISTS/);
  assert.equal(readFileSync(file, 'utf8'), original);
  for (const args of [[], [file, 'yaml'], [file, 'json', 'new', 'extra']]) {
    assert.match(run(cwd, args, 2), /Usage/);
  }
});

test('quoted credential keys and CLI flags are blocked before either renderer', () => {
  for (const profile of ['game', 'game-engine']) {
    for (const hint of ['{"password":"private-marker"}', 'tool --password value',
      'tool --token value', 'tool --api-key value', 'https://name:pass@example.invalid']) {
      const input = load(profile);
      input.handover.checks.push(hint);
      assert.equal(buildContext(input).error.code, 'SENSITIVE_INPUT');
    }
  }
});

test('validated portable snapshot is independent of subsequent edits to source fields', () => {
  const source = load('game');
  const context = buildContext(source).value;
  const brief = renderMarkdown(context);
  source.handover.checks.push('unreviewed');
  source.project.policy.length = 0;
  source.task.scope[0].path = 'other';
  assert.equal(renderMarkdown(context), brief);
});
