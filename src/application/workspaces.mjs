import { findProject, findTask } from './registry.mjs';
import { ensure } from './errors.mjs';

/** Manual workspaces never claim a reservation or imply a merge decision. */
export function workspaces(store, adapter) {
  return {
    add(pid, id) {
      return store.update(state => {
        const entry = findProject(state, pid);
        const item = findTask(entry, id);
        ensure(item.task.status === 'APPROVED', 'PLAN_APPROVAL_REQUIRED');
        ensure(!item.workspace, 'ALREADY_LINKED');
        item.workspace = adapter.create(entry.project, item.task);
        return { path: item.task.worktree, branch: item.task.branch, head: item.task.baseSha };
      });
    },
    list(pid) {
      const { project, tasks } = findProject(store.read(), pid);
      return adapter.report(project, tasks);
    },
    remove(pid, id, confirmation) {
      ensure(confirmation === '--confirm', 'CONFIRMATION_REQUIRED');
      return store.update(state => {
        const entry = findProject(state, pid);
        const { task, workspace } = findTask(entry, id);
        ensure(task.status === 'CANCELLED', 'TASK_ACTIVE');
        ensure(workspace && !workspace.archived, 'NOT_MANAGED');
        const backup = adapter.archive(entry.project, task, workspace);
        workspace.archived = true;
        return { backup, retainedBranch: task.branch };
      });
    },
  };
}
