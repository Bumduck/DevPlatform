import * as worktree from '../adapters/worktree.mjs';
import { workspaces } from '../application/workspaces.mjs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { stateStore } from '../adapters/state-store.mjs';
import * as repository from '../adapters/repository.mjs';
import { registry, checkState } from '../application/registry.mjs';
import { LocalError } from '../application/errors.mjs';

export const localHelp = `  project   add <project> <repo> <game|game-engine> [base] | list | show <project>
  task      add <project> <task> <title> <directory> | list <project> | show <project> <task>
  task      move <project> <task> <PLANNED|DRAFT|BLOCKED|CANCELLED>
  task      approve <project> <task> <planHash> <actor>
  git       inspect <project> [relative-path]
  worktree  add <project> <task> | list <project> | remove <project> <task> --confirm`;

export function local([group, action, ...args]) {
  try {
    const store = stateStore(process.env.DEVPLATFORM_HOME ?? join(homedir(), '.devplatform'), checkState);
    const app = registry(store, repository);
    const spaces = workspaces(store, worktree);
    const commands = {
      'worktree add': [[2], spaces.add],
      'worktree list': [[1], spaces.list],
      'worktree remove': [[3], spaces.remove],
      'git inspect': [[1, 2], (pid, path) => repository.inspect(app.project(pid).canonicalRepoPath, path)],
      'project add': [[3, 4], app.addProject],
      'project list': [[0], app.projects],
      'project show': [[1], app.project],
      'task add': [[4], app.addTask],
      'task list': [[1], app.tasks],
      'task show': [[2], app.task],
      'task move': [[3], app.move],
      'task approve': [[4], (pid, tid, hash, actor) => app.move(pid, tid, 'APPROVED', hash, actor)],
    };
    const command = commands[group + ' ' + action];
    if (!command?.[0].includes(args.length)) {
      console.error('Invalid arguments. Run help for usage.');
      return 2;
    }
    console.log(JSON.stringify(command[1](...args), null, 2));
    return 0;
  } catch (error) {
    console.error(error instanceof LocalError ? error.message : 'LOCAL_OPERATION_FAILED');
    return 1;
  }
}
