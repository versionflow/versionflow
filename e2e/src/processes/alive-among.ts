import { listProcesses } from './list-processes.js';

/**
 * The processes in `pids` that are still running. A zombie counts as gone:
 * it has exited and only waits to be reaped, which a container without a
 * reaping PID 1 may never do.
 */
export async function aliveAmong(pids: number[]): Promise<number[]> {
  const processes = await listProcesses();
  return pids.filter((pid) => {
    const entry = processes.get(pid);
    return entry !== undefined && !entry.zombie;
  });
}
