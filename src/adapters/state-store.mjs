import { closeSync, fsyncSync, lstatSync, mkdirSync, openSync, readFileSync,
  renameSync, unlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { ensure, LocalError } from '../application/errors.mjs';
import { dataRoot } from './paths.mjs';

const limit = 8 * 1024 * 1024;

/** Synchronous single writer. Readers see the previous or next complete snapshot. */
export function stateStore(path, check, replace = renameSync) {
  const root = dataRoot(path);
  const file = join(root, 'state.json');
  const lock = join(root, 'writer.lock');

  function read() {
    const entry = lstatSync(file, { throwIfNoEntry: false });
    if (!entry) return { schemaVersion: 1, projects: [] };
    ensure(entry.isFile() && entry.nlink === 1 && entry.size <= limit, 'UNSAFE_STATE');
    let state;
    try {
      const text = new TextDecoder('utf-8', { fatal: true }).decode(readFileSync(file));
      state = JSON.parse(text);
      // A duplicate key (including an escaped spelling) cannot round-trip.
      const compact = text.replace(/"(?:[^"\\]|\\.)*"|\s+/g, token => token.startsWith('"') ? token : '');
      if (compact !== JSON.stringify(state)) throw new Error();
    } catch {
      throw new LocalError('CORRUPT_STATE');
    }
    check(state, root);
    return state;
  }

  function update(change) {
    mkdirSync(root, { recursive: true, mode: 0o700 });
    dataRoot(root);
    const tmp = join(root, randomUUID() + '.tmp');
    let fd;
    try {
      fd = openSync(lock, 'wx', 0o600);
    } catch (error) {
      if (error.code === 'EEXIST') throw new LocalError('WRITER_LOCKED');
      throw error;
    }
    try {
      writeFileSync(fd, String(process.pid));
      const state = read();
      const result = change(state);
      check(state, root);
      const data = JSON.stringify(state, null, 2) + '\n';
      ensure(Buffer.byteLength(data) <= limit, 'STATE_LIMIT');
      const output = openSync(tmp, 'wx', 0o600);
      try {
        try {
          writeFileSync(output, data);
          fsyncSync(output);
        } finally {
          closeSync(output);
        }
        replace(tmp, file);
      } catch (error) {
        unlinkSync(tmp);
        throw error;
      }
      return result;
    } finally {
      closeSync(fd);
      unlinkSync(lock);
    }
  }
  return { root, read, update };
}
