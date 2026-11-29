import { describe, expect, test } from 'vitest';

import { listProcesses } from '../list-processes.js';

describe('listProcesses', () => {
  test('lists this process with its parent, not as a zombie', async () => {
    const listing = await listProcesses();

    expect(listing?.get(process.pid)).toEqual({
      ppid: process.ppid,
      zombie: false,
    });
  });
});
