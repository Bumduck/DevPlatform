import { createHash, randomBytes } from 'node:crypto';
import { closeSync, cpSync, lstatSync, mkdirSync, openSync, readFileSync, readdirSync,
  readSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve, isAbsolute } from 'node:path';
import { ensure, LocalError } from '../application/errors.mjs';
import { dataRoot, directory, key } from './paths.mjs';
import { baseCommit, changes, openRepository, worktrees } from './repository.mjs';

const exists = path => !!lstatSync(path, { throwIfNoEntry: false });
const eq = (a, b) => key(a) === key(b);
const refs = git => git('for-each-ref', '--format=%(refname:strip=2)', 'refs/heads').split(/\r?\n/);
const hasBranch = (branches, name) => branches.some(ref => ref.toLowerCase() === name.toLowerCase());
const lines = text => text.split('\0').filter(Boolean);
const location = task => dirname(dirname(task.worktree));

function privateDirectory(path) {
  dataRoot(path);
  if (!exists(path)) mkdirSync(path, { mode: 0o700 });
  return dataRoot(path);
}

function smallFile(path) {
  const stat = lstatSync(path);
  ensure(stat.isFile() && stat.nlink === 1 && stat.size <= 4096, 'UNKNOWN_OWNER');
  return readFileSync(path, 'utf8').replace(/\r?\n$/, '');
}

// Verify both pointers before running any Git command inside the checkout.
function adminPath(root, path, original) {
  directory(path);
  const pointer = smallFile(join(path, '.git'));
  ensure(pointer.startsWith('gitdir: ') && isAbsolute(pointer.slice(8)), 'UNKNOWN_OWNER');
  const target = pointer.slice(8);
  ensure(eq(dirname(resolve(target)), join(root, '.git', 'worktrees')), 'UNKNOWN_OWNER');
  const admin = directory(target);
  const backlink = smallFile(join(admin, 'gitdir'));
  ensure(isAbsolute(backlink) && eq(dirname(admin), join(root, '.git', 'worktrees')) &&
    eq(resolve(backlink), join(original, '.git')) &&
    smallFile(join(admin, 'commondir')).replaceAll('\\', '/') === '../..', 'UNKNOWN_OWNER');
  return admin;
}

function identity(root, task, owner, path = task.worktree) {
  const admin = adminPath(root, path, task.worktree);
  const stat = lstatSync(path, { bigint: true });
  const stamp = JSON.stringify([owner, root, task.worktree, task.baseSha, task.branch, String(stat.dev), String(stat.ino)]);
  return { admin, stamp, marker: join(admin, 'devplatform-owner') };
}

// Byte-level comparison catches ignored files, empty directories and hidden index changes.
function fingerprint(path, admin) {
  const hash = createHash('sha256');
  const buffer = Buffer.alloc(65536);
  function scan(dir, prefix) {
    for (const name of readdirSync(dir).sort()) {
      // Git may refresh cached stat data in the index without changing the user's files.
      if (prefix === 'admin/' && name === 'index') continue;
      const file = join(dir, name);
      const stat = lstatSync(file);
      ensure(stat.isDirectory() || (stat.isFile() && stat.nlink === 1), 'UNSAFE_ENTRY');
      if (stat.isDirectory()) {
        hash.update(JSON.stringify([prefix, name, 'directory']));
        scan(file, prefix + name + '/');
      } else {
        hash.update(JSON.stringify([prefix, name, stat.mode, stat.size]));
        const fd = openSync(file, 'r');
        try {
          let count;
          while ((count = readSync(fd, buffer)) > 0) hash.update(buffer.subarray(0, count));
        } finally {
          closeSync(fd);
        }
      }
    }
  }
  scan(path, 'files/');
  // Include worktree-local refs, reflogs, operation state and locks.
  scan(admin, 'admin/');
  return hash.digest('hex');
}

function verify(root, git, task, record) {
  dataRoot(dirname(task.worktree));
  const matches = worktrees(git).filter(w => eq(w.path, task.worktree) || w.branch === task.branch);
  ensure(matches.length === 1 && eq(matches[0].path, task.worktree) &&
    matches[0].branch === task.branch && !matches[0].prunable, 'GIT_MISMATCH');
  const { admin, marker, stamp } = identity(root, task, record.owner);
  ensure(smallFile(marker) === stamp, 'UNKNOWN_OWNER');
  const local = (...args) => git('-C', task.worktree, ...args);
  ensure(eq(resolve(local('rev-parse', '--show-toplevel').trimEnd()), task.worktree) &&
    local('symbolic-ref', 'HEAD').trimEnd() === 'refs/heads/' + task.branch &&
    local('rev-parse', 'HEAD').trimEnd() === matches[0].head, 'GIT_MISMATCH');
  const files = changes(local, [], true);
  const flags = lines(local('ls-files', '-v', '-z')).some(row => !row.startsWith('H '));
  const gitlink = lines(local('ls-files', '--stage', '-z')).some(row => row.startsWith('160000 '));
  return { admin, tree: matches[0], files, flags: flags || gitlink };
}

function cleanSnapshot(root, git, task, record) {
  const { admin, tree, files, flags } = verify(root, git, task, record);
  ensure(!tree.locked && !files.length && !flags, 'WORKSPACE_DIRTY');
  ensure(tree.head === task.baseSha, 'HEAD_CHANGED');
  return { admin, digest: fingerprint(task.worktree, admin) };
}

export function create(project, task) {
  const { root, git } = openRepository(project.canonicalRepoPath);
  const path = task.worktree;
  ensure(baseCommit(root, project.baseRef) === task.baseSha, 'BASE_CHANGED');
  ensure(!hasBranch(refs(git), task.branch), 'BRANCH_EXISTS');
  ensure(!worktrees(git).some(w => eq(w.path, path) || w.branch === task.branch), 'GIT_MISMATCH');
  ensure(!lines(git('ls-tree', '-r', '-z', task.baseSha)).some(s => /^(120000|160000) /.test(s)),
    'UNSUPPORTED_TREE');
  privateDirectory(dirname(path));
  ensure(!exists(path), 'PATH_EXISTS');
  const owner = randomBytes(16).toString('hex');
  // Never compensate a partial Git operation by removing files or branches.
  git('worktree', 'add', '--quiet', '-b', task.branch, '--', path, task.baseSha);
  const { marker, stamp } = identity(root, task, owner);
  writeFileSync(marker, stamp, { flag: 'wx', mode: 0o600 });
  const { digest } = cleanSnapshot(root, git, task, { owner });
  ensure(baseCommit(root, project.baseRef) === task.baseSha, 'BASE_CHANGED');
  return { owner, digest, archived: false };
}

export function report(project, items) {
  const { root, git } = openRepository(project.canonicalRepoPath);
  const trees = worktrees(git);
  const branches = refs(git);
  const base = baseCommit(root, project.baseRef);
  return items.map(({ task, workspace }) => {
    const row = { id: task.id, path: task.worktree, branch: task.branch, baseChanged: base !== task.baseSha };
    if (!workspace || workspace.archived) {
      directory(dirname(task.worktree), true);
      const conflict = exists(task.worktree) || trees.some(w => eq(w.path, task.worktree) ||
        w.branch === task.branch) || (!workspace && hasBranch(branches, task.branch));
      return { ...row, status: conflict ? 'MISMATCH' : workspace ? 'ARCHIVED' : 'UNLINKED' };
    }
    try {
      const { admin, tree, files, flags } = verify(root, git, task, workspace);
      const dirty = files.length || flags || workspace.digest !== fingerprint(task.worktree, admin);
      const status = tree.locked ? 'LOCKED' : tree.head !== task.baseSha ? 'HEAD_CHANGED' : dirty ? 'DIRTY' : 'CLEAN';
      return { ...row, status, head: tree.head, changes: files };
    } catch (error) {
      return { ...row, status: 'MISMATCH', reason: error instanceof LocalError ? error.message : 'CHECK_FAILED' };
    }
  });
}

/** Only unregister a missing checkout after moving all its files into private recovery storage. */
export function archive(project, task, record) {
  const { root, git } = openRepository(project.canonicalRepoPath);
  ensure(baseCommit(root, project.baseRef) === task.baseSha, 'BASE_CHANGED');
  const { admin, digest } = cleanSnapshot(root, git, task, record);
  ensure(record.digest === digest, 'WORKSPACE_CHANGED');
  const backup = join(privateDirectory(join(location(task), 'recovery')), record.owner);
  mkdirSync(backup, { mode: 0o700 });
  cpSync(admin, join(backup, 'admin'), { recursive: true, errorOnExist: true, force: false });
  const files = join(backup, 'files');
  ensure(cleanSnapshot(root, git, task, record).digest === digest, 'WORKSPACE_CHANGED');
  renameSync(task.worktree, files);
  const moved = identity(root, task, record.owner, files);
  ensure(eq(moved.admin, admin) && smallFile(moved.marker) === moved.stamp &&
    fingerprint(files, admin) === digest, 'WORKSPACE_CHANGED');
  renameSync(join(files, '.git'), join(backup, 'git-link'));
  ensure(!exists(task.worktree), 'PATH_EXISTS');
  git('worktree', 'remove', '--', task.worktree);
  ensure(!worktrees(git).some(w => eq(w.path, task.worktree)), 'GIT_MISMATCH');
  return backup;
}
