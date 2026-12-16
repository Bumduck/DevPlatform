import { supportsNode } from '../domain/node-version.mjs';

/** @param {import('../ports/runtime.mjs').Runtime} runtime */
export function doctor(runtime) {
  const { nodeVersion } = runtime;
  const nodeSupported = supportsNode(nodeVersion);
  const git = runtime.checkGit();
  return {
    ok: nodeSupported && git.status === 'ok',
    nodeVersion,
    nodeSupported,
    git,
  };
}
