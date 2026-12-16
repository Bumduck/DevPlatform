import { spawnSync } from 'node:child_process';
import { delimiter, dirname, isAbsolute, join } from 'node:path';
import { lstatSync, realpathSync } from 'node:fs';
import { ensure, LocalError } from '../application/errors.mjs';
import { inside } from './paths.mjs';

function executable(cwd) {
  for (const dir of (process.env.PATH ?? '').split(delimiter)) {
    if (!isAbsolute(dir)) continue;
    const path = join(dir, process.platform === 'win32' ? 'git.exe' : 'git');
    if (!lstatSync(path, { throwIfNoEntry: false })) continue;
    const real = realpathSync.native(path);
    if (!inside(cwd, real) && lstatSync(real).isFile()) return real;
  }
  throw new LocalError('GIT_MISSING');
}

const options = [
  '--no-pager', '--no-optional-locks', '--no-replace-objects', '--literal-pathspecs',
  '-c', 'core.hooksPath=/dev/null', '-c', 'core.fsmonitor=false',
  '-c', 'protocol.allow=never', '-c', 'submodule.recurse=false',
  '-c', 'core.untrackedCache=false', '-c', 'gc.auto=0', '-c', 'maintenance.auto=false',
  '-c', 'core.symlinks=false', '-c', 'core.quotePath=false',
  '-c', 'worktree.useRelativePaths=false',
];

/** Internal port. Call sites construct fixed commands, never accept CLI argument arrays directly. */
export function gitProcess(root, { timeout = 10000, maxBuffer = 2 ** 20, run = spawnSync } = {}) {
  const binary = executable(root);
  const env = {
    PATH: dirname(binary), SystemRoot: process.env.SystemRoot, TEMP: process.env.TEMP, TMP: process.env.TMP,
    GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: '/dev/null', GIT_TERMINAL_PROMPT: '0',
    GIT_NO_LAZY_FETCH: '1', GIT_ATTR_NOSYSTEM: '1', LC_ALL: 'C',
  };
  return (args, cwd = root) => {
    const r = run(binary, [...options, ...args], {
      cwd, env, shell: false, windowsHide: true, timeout, maxBuffer, killSignal: 'SIGKILL',
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    if (r.error?.code === 'ETIMEDOUT') throw new LocalError('GIT_TIMEOUT');
    if (r.error?.code === 'ENOBUFS') throw new LocalError('GIT_OUTPUT_LIMIT');
    ensure(!r.error && r.status === 0 && !r.signal, 'GIT_FAILED');
    return new TextDecoder('utf-8', { fatal: true }).decode(r.stdout);
  };
}
