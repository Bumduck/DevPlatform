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
  // Even with optional locks disabled, diff can refresh stat data on a clean conversion.
  '-c', 'diff.autoRefreshIndex=false',
];

// Only this fixed read can see the normal system and personal config locations.
// All repository commands keep their isolated environment, including checkout.
const eolQuery = ['config', '--no-includes', '--null', '--get-regexp', '^core\\.(autocrlf|eol)$'];

function configEnvironment(env) {
  const source = process.env;
  return {
    ...env,
    HOME: source.HOME, USERPROFILE: source.USERPROFILE, XDG_CONFIG_HOME: source.XDG_CONFIG_HOME,
    ProgramData: source.ProgramData,
    GIT_CONFIG_NOSYSTEM: source.GIT_CONFIG_SYSTEM !== undefined ||
      /^(1|true|yes|on)$/i.test(source.GIT_CONFIG_NOSYSTEM) ? '1' : undefined,
    GIT_CONFIG_GLOBAL: source.GIT_CONFIG_GLOBAL !== undefined ? '/dev/null' : undefined,
  };
}

function eolOptions(output) {
  const settings = new Map();
  for (const entry of output.split('\0').filter(Boolean)) {
    // Git prints key NUL for implicit true and key LF value NUL otherwise.
    const [name, value = 'true', ...extra] = entry.toLowerCase().split('\n');
    ensure(extra.length === 0, 'INVALID_EOL_CONFIG');
    if (name === 'core.autocrlf') {
      if (['true', 'yes', 'on', '1'].includes(value)) settings.set(name, 'true');
      else if (['false', 'no', 'off', '0', ''].includes(value)) settings.set(name, 'false');
      else if (value === 'input') settings.set(name, value);
      else throw new LocalError('INVALID_EOL_CONFIG');
    } else {
      ensure(name === 'core.eol' && ['lf', 'crlf', 'native'].includes(value), 'INVALID_EOL_CONFIG');
      settings.set(name, value);
    }
  }
  return [...settings].flatMap(([name, value]) => ['-c', name + '=' + value]);
}

/** Internal port. Call sites construct fixed commands, never accept CLI argument arrays directly. */
export function gitProcess(root, { timeout = 10000, maxBuffer = 2 ** 20, run = spawnSync } = {}) {
  const binary = executable(root);
  const env = {
    PATH: dirname(binary), SystemRoot: process.env.SystemRoot, TEMP: process.env.TEMP, TMP: process.env.TMP,
    GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: '/dev/null', GIT_TERMINAL_PROMPT: '0',
    GIT_NO_LAZY_FETCH: '1', GIT_ATTR_NOSYSTEM: '1', LC_ALL: 'C',
  };
  function execute(args, cwd, query) {
    const r = run(binary, [...options, ...args], {
      cwd, env: query ? configEnvironment(env) : env,
      shell: false, windowsHide: true, timeout, maxBuffer, killSignal: 'SIGKILL',
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    if (r.error?.code === 'ETIMEDOUT') throw new LocalError('GIT_TIMEOUT');
    if (r.error?.code === 'ENOBUFS') throw new LocalError('GIT_OUTPUT_LIMIT');
    if (query && r.status === 1 && !r.error && !r.stdout.length && !r.stderr.length) return '';
    ensure(!r.error && r.status === 0 && !r.signal, 'GIT_FAILED');
    return new TextDecoder('utf-8', { fatal: true }).decode(r.stdout);
  }
  const command = (args, cwd = root) => execute(args, cwd, false);
  command.lineEndings = () => eolOptions(execute(eolQuery, root, true));
  return command;
}
