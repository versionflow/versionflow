import { listProcesses } from './list-processes.js';

/**
 * Every running process below `rootPid`. A zombie counts as gone: it has
 * exited and only waits to be reaped.
 */
export async function descendantsOf(rootPid: number): Promise<number[]> {
  const children = new Map<number, number[]>();
  for (const [pid, { ppid, zombie }] of await listProcesses()) {
    if (zombie) continue;
    children.set(ppid, [...(children.get(ppid) ?? []), pid]);
  }

  const found: number[] = [];
  const queue = [rootPid];
  while (queue.length > 0) {
    for (const child of children.get(queue.shift() ?? -1) ?? []) {
      found.push(child);
      queue.push(child);
    }
  }
  return found;
}
