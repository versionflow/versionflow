import { listProcesses } from './list-processes.js';

/** The running processes whose parent is `parentPid`; a zombie counts as gone. */
export async function childrenOf(parentPid: number): Promise<number[]> {
  return [...(await listProcesses())]
    .filter(([, { ppid, zombie }]) => ppid === parentPid && !zombie)
    .map(([pid]) => pid);
}
