import { spawnSync } from 'node:child_process';

/** @returns {import('../ports/runtime.mjs').GitCheck} */
function checkGit() {
  const env = { PATH: process.env.PATH };
  if (process.platform === 'win32') env.SystemRoot = process.env.SystemRoot;
  const result = spawnSync('git', ['--version'], {
    env,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'ignore'],
    windowsHide: true,
    timeout: 5000,
    killSignal: 'SIGKILL',
    maxBuffer: 4096,
  });
  return interpretGitVersion(result);
}

/**
 * @param {{status: number|null, stdout?: string, error?: NodeJS.ErrnoException}} result
 * @returns {import('../ports/runtime.mjs').GitCheck}
 */
export function interpretGitVersion(result) {
  if (result.error?.code === 'ENOENT') return { status: 'missing' };
  if (result.error || result.status !== 0 || !result.stdout) return { status: 'failed' };

  // Keep the numeric release only. Platform suffixes may contain arbitrary text.
  const match = /^git version (\d+\.\d+\.\d+)\b/.exec(result.stdout);
  return match ? { status: 'ok', version: match[1] } : { status: 'failed' };
}

/** @type {import('../ports/runtime.mjs').Runtime} */
export const localRuntime = { nodeVersion: process.versions.node, checkGit };
