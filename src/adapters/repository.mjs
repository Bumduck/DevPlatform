import { validRef } from '../application/registry.mjs';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { ensure } from '../application/errors.mjs';
import { directory, key, inside } from './paths.mjs';

/** Resolve only an existing local branch in a normal, non-bare checkout. */
export function baseCommit(path, ref) {
  const root = directory(path);
  directory(join(root, '.git'));
  ensure(validRef(ref), 'INVALID_REF');
  const read = (...args) => {
    const result = spawnSync('git', ['--no-optional-locks', 'rev-parse', ...args], {
      cwd: root, shell: false, encoding: 'utf8', timeout: 5000, maxBuffer: 65536,
      env: { PATH: process.env.PATH, SystemRoot: process.env.SystemRoot,
        GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: '/dev/null', GIT_NO_LAZY_FETCH: '1' },
    });
    ensure(!result.error && result.status === 0, 'GIT_FAILED');
    return result.stdout.replace(/\r?\n$/, '');
  };
  ensure(key(directory(read('--show-toplevel'))) === key(root), 'WRONG_ROOT');
  const sha = read('--verify', 'refs/heads/' + ref + '^{commit}');
  ensure(/^[a-f0-9]{40}([a-f0-9]{24})?$/.test(sha), 'INVALID_BASE');
  return sha;
}

export function root(path, data) {
  const value = directory(path);
  ensure(!inside(value, data) && !inside(data, value), 'OVERLAPPING_ROOTS');
  return value;
}
