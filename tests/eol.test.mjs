import test from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { existsSync, readFileSync, utimesSync, writeFileSync } from 'node:fs';
import { sandbox } from './helpers/local.mjs';

// The fixture supplies a personal Git config outside the repo, just as Git for Windows does.
function fixture(t, policy) {
  const s = sandbox(t);
  const { repo, git, dir, env, run } = s;
  delete env.GIT_CONFIG_GLOBAL;
  env.USERPROFILE = dir;
  writeFileSync(join(dir, '.gitconfig'), '[core]\n' + policy + '\n');
  const file = join(repo, 'file.txt');
  let timestamp = 1000000000;
  function save(data) {
    writeFileSync(file, data);
    // Force Git to examine the content regardless of index timestamp resolution.
    timestamp += 10;
    utimesSync(file, timestamp, timestamp);
  }
  const inspect = () => run('git', 'inspect', 'game');
  const status = () => git(repo, '--no-optional-locks', 'status', '--porcelain');
  return { ...s, file, save, inspect, status };
}

for (const mode of ['true', 'input']) {
  test('global autocrlf=' + mode + ' matches Git before and after index refresh', t => {
    const { file, repo, register, save, inspect, status, git } = fixture(t, 'autocrlf = ' + mode);
    register();
    writeFileSync(file, 'hello\r\n');
    git(repo, '-c', 'core.safecrlf=false', 'add', '--', 'file.txt');
    assert.match(git(repo, 'ls-files', '--eol', '--', 'file.txt'), /i\/lf\s+w\/crlf/);
    save('hello\r\n');
    const index = join(repo, '.git', 'index');
    const before = readFileSync(index);
    const report = inspect();
    assert.equal(status(), '');
    assert.deepEqual(report.changes, []);
    assert.deepEqual(report.unstaged, []);
    assert.deepEqual(readFileSync(index), before);
    assert.equal(readFileSync(file, 'utf8'), 'hello\r\n');
    git(repo, 'status', '--short');
    assert.deepEqual(inspect().changes, []);
    save('other\r\n');
    assert.deepEqual(inspect().changes, [{ code: ' M', path: 'file.txt' }]);
    git(repo, '-c', 'core.safecrlf=false', 'add', '--', 'file.txt');
    save('third edition\r\n');
    const changed = inspect();
    assert.deepEqual(changed.changes, [{ code: 'MM', path: 'file.txt' }]);
    assert.deepEqual(changed.staged, [{ path: 'file.txt', added: '1', deleted: '1' }]);
    assert.deepEqual(changed.unstaged, changed.staged);
  });
}

test('repository autocrlf=false keeps an intentional CRLF change visible', t => {
  const { repo, git, register, save, inspect, status } = fixture(t, 'autocrlf = true');
  git(repo, 'config', '--local', 'core.autocrlf', 'false');
  register();
  save('hello\r\n');
  assert.equal(status(), 'M file.txt');
  assert.deepEqual(inspect().unstaged, [{ path: 'file.txt', added: '1', deleted: '1' }]);
});

test('attributes override global conversion and binary edits remain visible', t => {
  const { repo, git, register, save, inspect } = fixture(t, 'autocrlf = true');
  writeFileSync(join(repo, '.gitattributes'), 'file.txt -text\n');
  git(repo, '-c', 'core.autocrlf=false', 'add', '.gitattributes');
  git(repo, 'commit', '-qm', 'attributes');
  register();
  save('hello\r\n');
  assert.deepEqual(inspect().changes, [{ code: ' M', path: 'file.txt' }]);
  save(Buffer.from([0, 13, 10]));
  assert.deepEqual(inspect().unstaged, [{ path: 'file.txt', added: '-', deleted: '-' }]);
});

test('global helpers, includes and inherited environment overrides stay isolated', t => {
  const { repo, dir, env, register, save, inspect } = fixture(t,
    'autocrlf = true\n[include]\npath = override.cfg\n[filter "example"]\nclean = touch global-ran\nrequired = true');
  writeFileSync(join(dir, 'override.cfg'), '[core]\nautocrlf = false\n');
  writeFileSync(join(repo, '.gitattributes'), 'file.txt filter=example\n');
  Object.assign(env, { GIT_CONFIG_COUNT: '1', GIT_CONFIG_KEY_0: 'core.autocrlf', GIT_CONFIG_VALUE_0: 'false' });
  register();
  save('hello\r\n');
  assert.deepEqual(inspect().unstaged, []);
  assert.equal(existsSync(join(repo, 'global-ran')), false);
});

test('manual worktree uses core.eol for text and keeps byte-level cleanup protection', t => {
  const { repo, git, register, run, fail } = fixture(t, 'autocrlf = false\neol = crlf');
  writeFileSync(join(repo, '.gitattributes'), 'file.txt text\n');
  git(repo, '-c', 'core.autocrlf=false', 'add', '.gitattributes');
  git(repo, 'commit', '-qm', 'attributes');
  register();
  run('task', 'add', 'game', 'T1', '작업', 'src');
  const { planHash } = run('task', 'move', 'game', 'T1', 'PLANNED');
  run('task', 'approve', 'game', 'T1', planHash, 'human');
  const { path } = run('worktree', 'add', 'game', 'T1');
  const file = join(path, 'file.txt');
  assert.equal(readFileSync(file, 'utf8'), 'hello\r\n');
  assert.equal(run('worktree', 'list', 'game')[0].status, 'CLEAN');
  writeFileSync(file, 'hello\n');
  assert.equal(run('worktree', 'list', 'game')[0].status, 'DIRTY');
  run('task', 'move', 'game', 'T1', 'CANCELLED');
  fail('worktree', 'remove', 'game', 'T1', '--confirm');
  assert.equal(readFileSync(file, 'utf8'), 'hello\n');
});

test('explicit eol=lf attributes normalize CRLF even when autocrlf is disabled', t => {
  const { repo, file, git, register, save, inspect, status } = fixture(t, 'autocrlf = false');
  writeFileSync(join(repo, '.gitattributes'), 'file.txt text eol=lf\n');
  writeFileSync(file, 'hello\r\n');
  git(repo, '-c', 'core.safecrlf=false', 'add', '--', '.gitattributes', 'file.txt');
  git(repo, 'commit', '-qm', 'explicit LF');
  register();
  save('hello\r\n');
  assert.equal(status(), '');
  assert.deepEqual(inspect().changes, []);
  save('hello \r\n');
  assert.deepEqual(inspect().unstaged, [{ path: 'file.txt', added: '1', deleted: '1' }]);
});

test('invalid personal line-ending values fail closed without leaking config data', t => {
  const { repo, fail } = fixture(t, 'autocrlf = "true\\nprivate-marker"');
  assert.equal(fail('project', 'add', 'demo', repo, 'game'), 'INVALID_EOL_CONFIG');
});

test('first CRLF commit in a new repository is clean before any external status call', t => {
  const { dir, git, run } = fixture(t, 'autocrlf = true');
  const root = join(dir, '줄바꿈 실습');
  git(dir, 'init', '-q', '-b', 'main', root);
  const path = join(root, 'hello.txt');
  writeFileSync(path, 'sample\r\n');
  git(root, 'add', '--', 'hello.txt');
  git(root, 'commit', '-qm', 'initial');
  run('project', 'add', 'demo', root, 'game', 'main');
  for (const refresh of [false, true]) {
    if (refresh) utimesSync(path, 1000000000, 1000000000);
    const { changes, staged, unstaged } = run('git', 'inspect', 'demo');
    assert.deepEqual([changes, staged, unstaged], [[], [], []]);
  }
  assert.equal(git(root, 'status', '--short'), '');
  assert.equal(readFileSync(path, 'utf8'), 'sample\r\n');
});

test('disabling personal config does not fall back to the default home config', t => {
  const { env, register, save, inspect } = fixture(t, 'autocrlf = true');
  env.GIT_CONFIG_NOSYSTEM = 'yes';
  env.GIT_CONFIG_GLOBAL = process.platform === 'win32' ? 'NUL' : '/dev/null';
  register();
  save('hello\r\n');
  assert.deepEqual(inspect().unstaged, [{ path: 'file.txt', added: '1', deleted: '1' }]);
});
