import { lstatSync, readdirSync } from 'node:fs';
import { dirname, isAbsolute, join, resolve } from 'node:path';
import { containsSecret } from '../application/context.mjs';
import { validRef } from '../application/registry.mjs';
import { ensure } from '../application/errors.mjs';
import { directory, key, inside } from './paths.mjs';
import { gitProcess } from './git-process.mjs';

const line = text => text.replace(/\r?\n$/, '');
const nul = text => text.split('\0').filter(Boolean);
const isSha = text => /^[0-9a-f]{40}([0-9a-f]{24})?$/.test(text);
const publicName = text => {
  ensure(!containsSecret(text) && !/[\x00-\x1f\x7f]/.test(text), 'SENSITIVE_OUTPUT');
  return text;
};

export function root(path, data) {
  const value = directory(path);
  ensure(!inside(value, data) && !inside(data, value), 'OVERLAPPING_ROOTS');
  return value;
}

function checkConfig(root, command) {
  const metadata = directory(join(root, '.git'));
  // A redirect inside refs, objects/info or linked-worktree metadata also escapes the root.
  const pending = [metadata];
  while (pending.length) {
    const parent = pending.pop();
    for (const entry of readdirSync(parent, { withFileTypes: true })) {
      ensure(entry.isDirectory() || entry.isFile(), 'UNSAFE_METADATA');
      if (entry.isDirectory()) pending.push(join(parent, entry.name));
    }
  }
  for (const file of ['commondir', 'config.worktree', 'objects/info/alternates', 'objects/info/http-alternates']) {
    ensure(!lstatSync(join(metadata, file), { throwIfNoEntry: false }), 'UNSAFE_METADATA');
  }
  // Read only key names before asking Git to operate in the repository.
  const names = command(['config', '--file', join(metadata, 'config'), '--no-includes',
    '--name-only', '--null', '--list'], dirname(root));
  for (const name of nul(names)) {
    ensure(!/^(include(if)?|filter|diff|merge|submodule|fsmonitor|credential|url|gpg|maintenance|gc)\./i.test(name)
      && !/^core\.(worktree|attributesfile|excludesfile|sshcommand|gitproxy|alternateRefsCommand|sparsecheckout)$/i.test(name)
      && !/^extensions\.(worktreeconfig|partialclone)$/i.test(name)
      && !/^remote\..*\.(promisor|partialclonefilter|vcs)$/i.test(name), 'UNSAFE_CONFIG');
  }
}

/** Validate the main checkout before reading refs, the index or any worktree metadata. */
export function openRepository(path, limits) {
  const root = directory(path);
  const command = gitProcess(root, limits);
  const version = line(command(['--version'])).match(/^git version (\d+\.\d+\.\d+)/);
  ensure(version, 'GIT_VERSION');
  const [major, minor] = version[1].split('.').map(Number);
  ensure(major > 2 || (major === 2 && minor >= 37), 'GIT_VERSION');
  checkConfig(root, command);
  const eol = command.lineEndings();
  const git = (...args) => command([...eol, ...args]);
  ensure(key(directory(line(git('rev-parse', '--show-toplevel')))) === key(root), 'WRONG_ROOT');
  return { root, git, version: version[1] };
}

export function baseCommit(path, ref) {
  ensure(validRef(ref), 'INVALID_REF');
  const { git } = openRepository(path);
  const sha = line(git('rev-parse', '--verify', 'refs/heads/' + ref + '^{commit}'));
  ensure(isSha(sha), 'INVALID_BASE');
  return sha;
}

export function worktrees(git) {
  return git('worktree', 'list', '--porcelain', '-z').split('\0\0').filter(Boolean).map(record => {
    const lines = nul(record);
    const field = prefix => lines.find(s => s.startsWith(prefix))?.slice(prefix.length);
    const path = field('worktree ');
    const head = field('HEAD ');
    ensure(isAbsolute(path) && isSha(head), 'GIT_FORMAT');
    return { path: publicName(resolve(path)), head, branch: publicName(field('branch refs/heads/') ?? '') || null,
      locked: lines.some(s => /^locked( |$)/.test(s)), prunable: lines.some(s => /^prunable( |$)/.test(s)) };
  });
}

export function changes(git, paths = [], ignored = false) {
  const flags = ignored ? ['--ignored=matching'] : [];
  return nul(git('status', '--porcelain=v1', '-z', '--no-renames', '--untracked-files=all',
    '--ignore-submodules=all', ...flags, '--', ...paths)).map(row => ({
    code: row.slice(0, 2), path: publicName(row.slice(3)),
  }));
}

function selected(root, path) {
  if (path === undefined) return [];
  if (process.platform === 'win32') path = path.replaceAll('\\', '/');
  ensure(path && !isAbsolute(path) && !/[\\:\x00-\x1f]/.test(path) &&
    path.split('/').every(p => p && !['.', '..', '.git'].includes(p.toLowerCase()) && !/[. ]$/.test(p)), 'UNSAFE_PATH');
  const full = join(root, path);
  ensure(inside(root, full), 'UNSAFE_PATH');
  directory(dirname(full), true);
  ensure(!lstatSync(full, { throwIfNoEntry: false })?.isSymbolicLink(), 'UNSAFE_PATH');
  return [path];
}

/** Diff metadata only. Never expose remote URLs, external diff output or patch contents. */
export function inspect(path, selection, limits) {
  const { root, git, version } = openRepository(path, limits);
  const paths = selected(root, selection);
  ensure(!nul(git('ls-files', '--stage', '-z')).some(s => s.startsWith('160000 ')) &&
    !nul(git('ls-tree', '-r', '-z', 'HEAD')).some(s => s.startsWith('160000 ')), 'UNSUPPORTED_SUBMODULE');
  const head = line(git('rev-parse', '--verify', 'HEAD'));
  ensure(isSha(head), 'INVALID_HEAD');
  const branches = git('for-each-ref', '--format=%(refname:strip=2)', 'refs/heads')
    .split(/\r?\n/).filter(Boolean).map(publicName);
  const trees = worktrees(git);
  const main = trees.find(tree => key(tree.path) === key(root));
  ensure(main?.head === head, 'GIT_MISMATCH');
  const remotes = git('remote').split(/\r?\n/).filter(Boolean).map(publicName);
  const diff = flags => nul(git('diff', '--no-ext-diff', '--no-textconv', '--numstat', '-z',
    '--no-renames', '--ignore-submodules=all', ...flags, '--', ...paths)).map(row => {
    const [added, deleted, ...parts] = row.split('\t');
    return { path: publicName(parts.join('\t')), added, deleted };
  });
  return { root: publicName(root), version, head, branch: main.branch, branches, remotes,
    worktrees: trees, changes: changes(git, paths), staged: diff(['--cached']), unstaged: diff([]) };
}
