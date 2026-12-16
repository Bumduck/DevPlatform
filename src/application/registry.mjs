import { join, resolve, relative, isAbsolute, sep } from 'node:path';
import { canonical, validate } from '../domain/contracts.mjs';
import { subjectHash, transition } from '../domain/workflow.mjs';
import { containsSecret } from './context.mjs';
import { ensure, unwrap } from './errors.mjs';

const same = (a, b) => canonical(a) === canonical(b);
const now = () => new Date().toISOString();
const idPattern = /^[a-z0-9][a-z0-9_-]{0,47}$/i;
const lower = id => id.toLowerCase();
export function validRef(ref) {
  return /^[a-z0-9][a-z0-9._/-]*$/i.test(ref) && !ref.includes('..') &&
    ref.split('/').every(part => part && !part.startsWith('.') && !part.endsWith('.lock') && !part.endsWith('.'));
}

function disjoint(a, b) {
  const r = relative(a, b);
  return isAbsolute(r) || r === '..' || r.startsWith('..' + sep);
}

function distinct(items) {
  ensure(new Set(items.map(lower)).size === items.length, 'DUPLICATE');
}

export function findProject(state, id) {
  const entry = state.projects.find(item => item.project.id === id);
  ensure(entry, 'PROJECT_NOT_FOUND');
  return entry;
}
export function findTask(entry, id) {
  const item = entry.tasks.find(item => item.task.id === id);
  ensure(item, 'TASK_NOT_FOUND');
  return item;
}

function draft(root, project, id, title, scope, baseSha) {
  ensure(idPattern.test(id), 'INVALID_ID');
  return unwrap(validate('Task', {
    schemaVersion: 1, projectId: project.id, id, title, requirements: [title],
    scope: [{ schemaVersion: 1, kind: 'directory', path: scope }], dependencies: [],
    status: 'DRAFT', baseSha, branch: 'feature/' + id,
    worktree: join(root, 'workspaces', 'dp-' + project.id + '.' + id),
    executionMode: 'manual', adapterId: 'manual', revision: 0, attempt: 0, candidateHash: null,
  }));
}

function step(project, task, event) {
  const { status, at, approval } = event;
  ensure(same(event, { status, at, approval }) && typeof at === 'string' &&
    new Date(at).toISOString() === at);
  if (status === 'APPROVED') ensure(approval?.approvedAt === at && approval.kind === 'plan');
  else ensure(approval === null);
  return unwrap(transition(project, task, status, { plan: approval }));
}

/** Replay every transition, including the exact plan approved by the user. */
export function checkState(state, root) {
  ensure(state?.schemaVersion === 1, 'UNSUPPORTED_VERSION');
  ensure(Array.isArray(state.projects) && Object.keys(state).length === 2);
  for (const entry of state.projects) {
    const project = unwrap(validate('Project', entry.project));
    ensure(Object.keys(entry).length === 2 && Array.isArray(entry.tasks));
    ensure(idPattern.test(project.id) && ['game', 'game-engine'].includes(project.profile));
    const path = project.canonicalRepoPath;
    ensure(validRef(project.baseRef) && resolve(path) === path && disjoint(path, root) && disjoint(root, path));
    for (const item of entry.tasks) {
      const { task, history } = item;
      unwrap(validate('Task', task));
      ensure(same(item, { task, history, workspace: item.workspace }) && Array.isArray(history) && history.length);
      if (Object.hasOwn(item, 'workspace')) {
        const { owner, digest, archived } = item.workspace;
        ensure(same(item.workspace, { owner, digest, archived }) &&
          typeof owner === 'string' && /^[a-f0-9]{32}$/.test(owner) &&
          typeof digest === 'string' && /^[a-f0-9]{64}$/.test(digest) && typeof archived === 'boolean');
        ensure(history.some(e => e.status === 'APPROVED') &&
          (task.status === 'CANCELLED' || (!archived && task.status === 'APPROVED')));
      }
      let replay = draft(root, project, task.id, task.title, task.scope[0].path, task.baseSha);
      const first = history[0];
      ensure(same(first, { status: 'DRAFT', at: new Date(first.at).toISOString(), approval: null }));
      for (const [i, event] of history.slice(1).entries()) {
        ensure(event.at >= history[i].at);
        replay = step(project, replay, event);
      }
      ensure(same(replay, task));
    }
    distinct(entry.tasks.map(item => item.task.id));
  }
  distinct(state.projects.map(entry => entry.project.id));
  distinct(state.projects.map(entry => entry.project.canonicalRepoPath));
  ensure(!containsSecret(state), 'SENSITIVE_INPUT');
}

function detail(item, project) {
  return { ...item, planHash: unwrap(subjectHash(project, item.task, 'plan')) };
}

/** Storage and repository access are supplied by the CLI composition root. */
export function registry(store, repository) {
  return {
    addProject(id, path, profile, baseRef = 'main') {
      ensure(idPattern.test(id) && ['game', 'game-engine'].includes(profile), 'INVALID_PROJECT');
      const canonicalRepoPath = repository.root(path, store.root);
      repository.baseCommit(canonicalRepoPath, baseRef);
      const project = { schemaVersion: 1, id, name: id, canonicalRepoPath, baseRef, profile, policy: [] };
      return store.update(state => {
        state.projects.push({ project, tasks: [] });
        return project;
      });
    },
    projects: () => store.read().projects.map(entry => entry.project),
    project: id => findProject(store.read(), id).project,
    addTask(pid, id, title, scope) {
      return store.update(state => {
        const { project, tasks } = findProject(state, pid);
        const sha = repository.baseCommit(project.canonicalRepoPath, project.baseRef);
        const task = draft(store.root, project, id, title, scope, sha);
        const item = { task, history: [{ status: 'DRAFT', at: now(), approval: null }] };
        tasks.push(item);
        return detail(item, project);
      });
    },
    tasks: pid => findProject(store.read(), pid).tasks.map(item => item.task),
    task(pid, id) {
      const entry = findProject(store.read(), pid);
      return detail(findTask(entry, id), entry.project);
    },
    move(pid, id, status, hash, actor) {
      return store.update(state => {
        const entry = findProject(state, pid);
        const item = findTask(entry, id);
        ensure(!item.workspace || status === 'CANCELLED', 'WORKSPACE_LINKED');
        const at = now();
        const approval = hash ? { schemaVersion: 1, taskId: id, kind: 'plan', subjectHash: hash,
          approvedAt: at, actor, revokedAt: null } : null;
        const event = { status, at, approval };
        item.task = step(entry.project, item.task, event);
        item.history.push(event);
        return detail(item, entry.project);
      });
    },
  };
}
