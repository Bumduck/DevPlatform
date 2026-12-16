import { spawnSync } from 'node:child_process';
import test from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { existsSync, mkdirSync, readFileSync, symlinkSync, writeFileSync } from 'node:fs';
import { sandbox } from './helpers/local.mjs';
import { inspect } from '../src/adapters/repository.mjs';
import { gitProcess } from '../src/adapters/git-process.mjs';

test('read-only staged, unstaged and untracked paths, branches, remotes and linked trees', t => {
  const { repo, register, run, git, dir, file } = sandbox(t);
  register();
  git(repo, 'remote', 'add', 'origin', 'https://user:dummy@host.invalid/example');
  git(repo, 'worktree', 'add', '-q', '-b', 'demo', join(dir, '외부 작업'));
  writeFileSync(join(repo, 'file.txt'), 'secret body\n');
  git(repo, 'add', '--', 'file.txt');
  writeFileSync(join(repo, 'file.txt'), 'other\n');
  writeFileSync(join(repo, '새 파일.txt'), 'x');
  const index = join(repo, '.git', 'index');
  const before = [file, index].map(p => readFileSync(p));
  const result = run('git', 'inspect', 'game');
  assert.equal(result.root, repo);
  assert.match(result.version, /^\d+\./);
  assert.equal(result.branch, 'main');
  assert.equal(result.head, git(repo, 'rev-parse', 'HEAD'));
  assert.deepEqual(result.branches, ['demo', 'main']);
  assert.equal(result.worktrees.length, 2);
  assert.deepEqual(result.remotes, ['origin']);
  assert.deepEqual(result.changes, [{ code: 'MM', path: 'file.txt' }, { code: '??', path: '새 파일.txt' }]);
  assert.deepEqual(result.staged, [{ path: 'file.txt', added: '1', deleted: '1' }]);
  assert.deepEqual(result.unstaged, result.staged);
  assert.doesNotMatch(JSON.stringify(result) + readFileSync(file), /dummy|host\.invalid|secret body/);
  assert.deepEqual([file, index].map(p => readFileSync(p)), before);
  assert.deepEqual(run('git', 'inspect', 'game', '새 파일.txt').changes, result.changes.slice(1));
});

test('detached HEAD stays distinct from a branch', t => {
  const { repo, git } = sandbox(t);
  git(repo, 'switch', '-q', '--detach');
  const info = inspect(repo);
  assert.equal(info.branch, null);
  assert.equal(info.head, git(repo, 'rev-parse', 'HEAD'));
});

test('no implicit parent repo or non-existent path, no credentials in diagnostics', t => {
  const { repo, dir, fail } = sandbox(t);
  mkdirSync(join(repo, 'child'));
  for (const path of [dir, join(dir, 'missing'), join(repo, 'child')]) {
    assert.throws(() => inspect(path));
  }
  assert.doesNotMatch(fail('project', 'add', 'bad', join(dir, 'private-name'), 'game'), /private-name/);
});

test('inspect rejects traversal, absolute, metadata, symlink and junction paths', t => {
  const { repo, dir, register, fail } = sandbox(t);
  register();
  const alias = join(repo, 'outside');
  symlinkSync(dir, alias, process.platform === 'win32' ? 'junction' : 'dir');
  for (const path of ['../x', '..\\x', '.GIT/config', '/etc', dir, 'D:/x', 'outside', 'outside/x']) {
    assert.equal(fail('git', 'inspect', 'game', path), 'UNSAFE_PATH');
  }
  assert.throws(() => inspect(alias));
});

test('dangerous config cannot run a helper and inherited Git overrides are ignored', t => {
  const { repo, dir, env, register, git, run, fail } = sandbox(t);
  env.GIT_DIR = join(dir, 'absent');
  register();
  delete env.GIT_DIR;
  git(repo, 'config', 'core.fsmonitor', 'touch helper-ran');
  run('git', 'inspect', 'game');
  git(repo, 'config', 'filter.sample.clean', 'touch helper-ran');
  writeFileSync(join(repo, '.gitattributes'), '* filter=sample\n');
  assert.equal(fail('git', 'inspect', 'game'), 'UNSAFE_CONFIG');
  assert.equal(existsSync(join(repo, 'helper-ran')), false);
});

test('Git timeout, execution failure and output limits have safe diagnostics', t => {
  const { repo } = sandbox(t);
  for (const [code, message] of [['ETIMEDOUT', 'GIT_TIMEOUT'], ['ENOENT', 'GIT_FAILED']]) {
    const run = (binary, args, options) => {
      assert.ok(Array.isArray(args) && !options.shell && options.timeout > 0);
      return { error: { code }, stderr: 'do not print' };
    };
    assert.throws(() => inspect(repo, undefined, { run }), { message });
  }
  assert.throws(() => inspect(repo, undefined, { maxBuffer: 1 }), /GIT_OUTPUT_LIMIT/);
  assert.throws(() => gitProcess(repo)(['rev-parse', '--verify', 'missing']), /GIT_FAILED/);
});

test('sensitive file names stop reporting without echoing original values', t => {
  const { register, repo, fail } = sandbox(t);
  register();
  writeFileSync(join(repo, 'token=dummy'), 'private');
  assert.equal(fail('git', 'inspect', 'game'), 'SENSITIVE_OUTPUT');
});

test('linked metadata descendants and unsupported Git versions fail before inspection', t => {
  const { repo, dir } = sandbox(t);
  const run = () => ({ status: 0, stdout: Buffer.from('git version 2.35.1\n') });
  assert.throws(() => inspect(repo, undefined, { run }), /GIT_VERSION/);
  symlinkSync(dir, join(repo, '.git', 'refs', 'outside'), process.platform === 'win32' ? 'junction' : 'dir');
  assert.throws(() => inspect(repo), /UNSAFE_METADATA/);
});

test('staged gitlinks do not produce a misleading clean report', t => {
  const { repo, git } = sandbox(t);
  git(repo, 'update-index', '--add', '--cacheinfo', '160000,' + git(repo, 'rev-parse', 'HEAD') + ',nested');
  assert.throws(() => inspect(repo), /UNSUPPORTED_SUBMODULE/);
});

test('the configured timeout terminates an actual stalled child process', t => {
  const { repo } = sandbox(t);
  const run = (_, args, options) => spawnSync(process.execPath, ['-e', 'setTimeout(()=>{}, 30000)'], options);
  assert.throws(() => gitProcess(repo, { timeout: 80, run })(['--version']), /GIT_TIMEOUT/);
});
