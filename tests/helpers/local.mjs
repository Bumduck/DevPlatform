import { execFileSync, spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';

const cli = fileURLToPath(new URL('../../src/cli/index.mjs', import.meta.url));
export function sandbox(t) {
  const dir = mkdtempSync(join(realpathSync.native(tmpdir()), 'G03 한글 '));
  t.after(() => rmSync(dir, { recursive: true, force: true, maxRetries: 4 }));
  const home = join(dir, 'local data');
  const env = { PATH: process.env.PATH, SystemRoot: process.env.SystemRoot, HOME: dir,
    GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: '/dev/null', DEVPLATFORM_HOME: home };
  const git = (cwd, ...args) => execFileSync('git', ['-c', 'user.name=Test', '-c',
    'user.email=test@example.invalid', ...args], { cwd, env, encoding: 'utf8', timeout: 15000 }).trim();
  function init(name) {
    const path = join(dir, name);
    mkdirSync(path);
    git(path, 'init', '-q', '-b', 'main');
    writeFileSync(join(path, 'file.txt'), 'hello\n');
    git(path, 'add', 'file.txt');
    git(path, 'commit', '-qm', 'initial');
    return path;
  }
  const repo = init('게임 repo');
  const invoke = (...args) => spawnSync(process.execPath, [cli, ...args], {
    env, cwd: dir, encoding: 'utf8', timeout: 30000,
  });
  const run = (...args) => {
    const r = invoke(...args);
    assert.equal(r.status, 0, r.stderr);
    return JSON.parse(r.stdout);
  };
  const fail = (...args) => {
    const r = invoke(...args);
    assert.equal(r.status, 1, r.stdout);
    assert.equal(r.stdout, '');
    return r.stderr.trim();
  };
  const register = () => run('project', 'add', 'game', repo, 'game');
  return { dir, home, repo, env, init, git, invoke, run, fail, register, file: join(home, 'state.json') };
}
