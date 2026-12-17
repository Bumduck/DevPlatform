import { stateStore } from '../src/adapters/state-store.mjs';
import { checkState } from '../src/application/registry.mjs';
import { workspaces } from '../src/application/workspaces.mjs';
import * as adapter from '../src/adapters/worktree.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readFileSync, renameSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { sandbox } from './helpers/local.mjs';

function setup(t) {
  const s = sandbox(t);
  const { run, fail } = s;
  s.register();
  const add = (id = 'T') => run('worktree', 'add', 'game', id).path;
  const plan = (id = 'T') => {
    run('task', 'add', 'game', id, '작업 ' + id, 'src');
    const { planHash } = run('task', 'move', 'game', id, 'PLANNED');
    return run('task', 'approve', 'game', id, planHash, 'human').task;
  };
  const cancel = () => run('task', 'move', 'game', 'T', 'CANCELLED');
  const list = () => run('worktree', 'list', 'game');
  const remove = ['worktree', 'remove', 'game', 'T', '--confirm'];
  const denied = () => fail(...remove);
  return { ...s, add, plan, list, cancel, remove, denied };
}

test('normal cleanup requires explicit confirmation, retains branch, backup and dirty main', t => {
  const { repo, git, run, fail, list, add, plan, cancel, remove, denied } = setup(t);
  const source = join(repo, 'file.txt');
  writeFileSync(source, 'local user');
  const before = git(repo, 'status', '--porcelain');
  const head = git(repo, 'rev-parse', 'HEAD');
  const task = plan();
  assert.equal(list()[0].status, 'UNLINKED');
  const path = add();
  assert.equal(path, task.worktree);
  assert.equal(list()[0].status, 'CLEAN');
  assert.equal(git(path, 'branch', '--show-current'), task.branch);
  assert.equal(denied(), 'TASK_ACTIVE');
  cancel();
  fail(...remove.slice(0, -1), 'no');
  const { backup } = run(...remove);
  assert.equal(existsSync(path), false);
  assert.equal(readFileSync(join(backup, 'files', 'file.txt'), 'utf8'), 'hello\n');
  assert.equal(list()[0].status, 'ARCHIVED');
  assert.equal(git(repo, 'rev-parse', task.branch), head);
  assert.equal(git(repo, 'rev-parse', 'HEAD'), head);
  assert.equal(git(repo, 'status', '--porcelain'), before);
  assert.equal(readFileSync(source, 'utf8'), 'local user');
  assert.equal(denied(), 'NOT_MANAGED');
});

test('independent workspaces with the same source file, no duplicate creation', t => {
  const { repo, git, plan, add, fail, list } = setup(t);
  plan();
  plan('U');
  const a = add();
  const b = add('U');
  writeFileSync(join(a, 'file.txt'), 'user A');
  assert.equal(readFileSync(join(b, 'file.txt'), 'utf8'), 'hello\n');
  assert.deepEqual(list().map(row => row.status), ['DIRTY', 'CLEAN']);
  assert.equal(fail('worktree', 'add', 'game', 'T'), 'ALREADY_LINKED');
  assert.equal(git(repo, 'status', '--porcelain'), '');
});

test('existing empty path, branch and external worktree cannot be adopted', t => {
  const { repo, plan, git, fail, list, cancel, denied, dir } = setup(t);
  const task = plan();
  const create = ['worktree', 'add', 'game', 'T'];
  mkdirSync(task.worktree, { recursive: true });
  assert.equal(fail(...create), 'PATH_EXISTS');
  renameSync(task.worktree, join(dir, 'kept'));
  git(repo, 'worktree', 'add', '-q', '-b', task.branch, task.worktree);
  assert.equal(fail(...create), 'BRANCH_EXISTS');
  assert.equal(list()[0].status, 'MISMATCH');
  cancel();
  assert.equal(denied(), 'NOT_MANAGED');
  assert.equal(git(task.worktree, 'branch', '--show-current'), task.branch);
});

test('a stale base and an unapproved plan cannot create a checkout', t => {
  const { repo, run, git, plan, fail } = setup(t);
  run('task', 'add', 'game', 'U', 'test', 'src');
  assert.equal(fail('worktree', 'add', 'game', 'U'), 'PLAN_APPROVAL_REQUIRED');
  const task = plan();
  git(repo, 'commit', '-qm', 'new base', '--allow-empty');
  assert.equal(fail('worktree', 'add', 'game', 'T'), 'BASE_CHANGED');
  assert.equal(existsSync(task.worktree), false);
});

test('Git add failure leaves no managed record or overwritten source', t => {
  const { repo, plan, git, fail, list, file } = setup(t);
  plan();
  git(repo, 'branch', 'feature');
  const before = readFileSync(file);
  assert.equal(fail('worktree', 'add', 'game', 'T'), 'GIT_FAILED');
  assert.deepEqual(readFileSync(file), before);
  assert.equal(list()[0].status, 'UNLINKED');
  assert.equal(git(repo, 'status', '--porcelain'), '');
});

for (const kind of ['modified', 'staged', 'untracked', 'ignored', 'hidden', 'commit']) {
  test('cleanup preserves ' + kind + ' changes', t => {
    const { plan, add, cancel, denied, git, repo, list } = setup(t);
    plan();
    const path = add();
    const name = ['untracked', 'ignored'].includes(kind) ? 'local.txt' : 'file.txt';
    const file = join(path, name);
    if (kind === 'ignored') writeFileSync(join(repo, '.git', 'info', 'exclude'), 'local.txt\n');
    if (kind === 'hidden') git(path, 'update-index', '--assume-unchanged', name);
    writeFileSync(file, 'manual user edit');
    if (kind === 'staged' || kind === 'commit') git(path, 'add', '--', name);
    if (kind === 'commit') git(path, 'commit', '-qm', 'local only');
    const head = git(path, 'rev-parse', 'HEAD');
    cancel();
    assert.equal(list()[0].status, kind === 'commit' ? 'HEAD_CHANGED' : 'DIRTY');
    denied();
    assert.equal(readFileSync(file, 'utf8'), 'manual user edit');
    assert.equal(git(path, 'rev-parse', 'HEAD'), head);
  });
}

test('unknown ownership and actual Git branch mismatch block removal', t => {
  const { plan, add, cancel, denied, git, list } = setup(t);
  plan();
  const path = add();
  cancel();
  const admin = git(path, 'rev-parse', '--absolute-git-dir');
  const marker = join(admin, 'devplatform-owner');
  const original = readFileSync(marker);
  writeFileSync(marker, 'not the owner');
  assert.equal(list()[0].status, 'MISMATCH');
  assert.equal(denied(), 'UNKNOWN_OWNER');
  writeFileSync(marker, original);
  git(path, 'switch', '-q', '--detach');
  assert.equal(list()[0].status, 'MISMATCH');
  assert.equal(denied(), 'GIT_MISMATCH');
  assert.ok(existsSync(path));
});

test('symlink or junction replacing the managed directory cannot redirect cleanup', t => {
  const { plan, add, cancel, denied, repo, dir } = setup(t);
  plan();
  const path = add();
  cancel();
  renameSync(path, join(dir, 'moved'));
  symlinkSync(repo, path, process.platform === 'win32' ? 'junction' : 'dir');
  denied();
  assert.equal(readFileSync(join(repo, 'file.txt'), 'utf8'), 'hello\n');
  assert.ok(existsSync(join(dir, 'moved', 'file.txt')));
});

test('a worktree-only reference and operation locks prevent unregistering', t => {
  const { plan, add, git, cancel, denied, list } = setup(t);
  plan();
  const path = add();
  const commit = git(path, 'commit-tree', 'HEAD^{tree}', '-m', 'keep');
  git(path, 'update-ref', 'refs/worktree/keep', commit);
  cancel();
  assert.equal(list()[0].status, 'DIRTY');
  assert.equal(denied(), 'WORKSPACE_CHANGED');
  assert.equal(git(path, 'rev-parse', 'refs/worktree/keep'), commit);
  writeFileSync(join(git(path, 'rev-parse', '--absolute-git-dir'), 'index.lock'), '');
  denied();
  assert.ok(existsSync(path));
});

test('Git success followed by failed state replacement is visible and never auto-retried', t => {
  const { plan, home, list, file, denied, cancel, fail } = setup(t);
  const task = plan();
  const before = readFileSync(file);
  const store = stateStore(home, checkState, () => { throw Error('unavailable'); });
  assert.throws(() => workspaces(store, adapter).add('game', 'T'), /unavailable/);
  assert.deepEqual(readFileSync(file), before);
  assert.equal(list()[0].status, 'MISMATCH');
  fail('worktree', 'add', 'game', 'T');
  cancel();
  assert.equal(denied(), 'NOT_MANAGED');
  assert.ok(existsSync(join(task.worktree, 'file.txt')));
});

test('platform directories cannot be nested in a different repository', t => {
  const { home, git, plan, fail } = setup(t);
  const task = plan();
  git(home, 'init', '-q', 'workspaces');
  assert.equal(fail('worktree', 'add', 'game', 'T'), 'DATA_INSIDE_REPO');
  assert.equal(existsSync(task.worktree), false);
});

test('external gitdir is rejected by name before reading a missing backlink', t => {
  const { plan, add, dir, cancel, denied } = setup(t);
  plan();
  const path = add();
  cancel();
  // Git for Windows can hide .git, which prevents reopening it with the default 'w' flag.
  const pointer = join(path, '.git');
  renameSync(pointer, join(dir, 'original-git-link'));
  const external = 'gitdir: ' + dir + '\n';
  writeFileSync(pointer, external, { flag: 'wx' });
  assert.equal(denied(), 'UNKNOWN_OWNER');
  assert.equal(readFileSync(pointer, 'utf8'), external);
  assert.equal(readFileSync(join(path, 'file.txt'), 'utf8'), 'hello\n');
});

test('case-only branch collision is visible before creation', t => {
  const { plan, repo, git, list, fail } = setup(t);
  plan();
  git(repo, 'branch', 'feature/t');
  assert.equal(list()[0].status, 'MISMATCH');
  assert.equal(fail('worktree', 'add', 'game', 'T'), 'BRANCH_EXISTS');
});
