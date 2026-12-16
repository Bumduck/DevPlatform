import { lstatSync, realpathSync } from 'node:fs';
import { dirname, join, relative, resolve, sep, isAbsolute } from 'node:path';
import { ensure } from '../application/errors.mjs';

export const key = path => process.platform === 'win32' ? path.toLowerCase() : path;
export const inside = (parent, child) => {
  const rel = relative(parent, child);
  return !isAbsolute(rel) && rel !== '..' && !rel.startsWith('..' + sep);
};

/** Reject linked ancestors, junctions, parent traversal and ambiguous Windows names. */
export function directory(input, allowMissing = false) {
  ensure(typeof input === 'string' && input.trim() && !/[\x00-\x1f]/.test(input) &&
    !input.split(/[\\/]/).includes('..'), 'UNSAFE_PATH');
  if (process.platform === 'win32') {
    ensure(!/^[\\/]{2}|^[a-z]:(?![\\/])/i.test(input) &&
      !input.replace(/^[a-z]:/i, '').includes(':'), 'UNSAFE_PATH');
  }
  const path = resolve(input);
  const chain = [];
  for (let p = path; p !== dirname(p); p = dirname(p)) chain.unshift(p);
  for (const p of chain) {
    const entry = lstatSync(p, { throwIfNoEntry: false });
    if (!entry && allowMissing) break;
    ensure(entry?.isDirectory() && key(realpathSync.native(p)) === key(p), 'UNSAFE_PATH');
  }
  return process.platform === 'win32' && lstatSync(path, { throwIfNoEntry: false })
    ? realpathSync.native(path) : path;
}

export function dataRoot(input) {
  const root = directory(input, true);
  ensure(root !== dirname(root), 'UNSAFE_DATA_ROOT');
  for (let p = root; p !== dirname(p); p = dirname(p)) {
    const meta = join(p, '.git');
    const entry = lstatSync(meta, { throwIfNoEntry: false });
    // A sandbox can mount an empty .git directory above all temporary files.
    ensure(!entry || (entry.isDirectory() && !lstatSync(join(meta, 'HEAD'),
      { throwIfNoEntry: false })), 'DATA_INSIDE_REPO');
  }
  return root;
}
