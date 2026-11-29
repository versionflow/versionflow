import { beforeEach, describe, expect, test, vi } from 'vitest';

import { detect } from 'package-manager-detector';
import { detectPackageManager } from '../detect-package-manager.js';
import { isYarnBerryProject } from '../is-yarn-berry-project.js';
import type * as ProcessModule from '../../process/index.js';

vi.mock('package-manager-detector', () => ({
  detect: vi.fn(),
}));

vi.mock('../is-yarn-berry-project.js', () => ({
  isYarnBerryProject: vi.fn(),
}));

vi.mock('../../process/index.js', async (importOriginal) => ({
  ...(await importOriginal<typeof ProcessModule>()),
  getWorkspaceRoot: () => '/ws',
}));

const mockedDetect = vi.mocked(detect);
const mockedIsYarnBerryProject = vi.mocked(isYarnBerryProject);

describe('detectPackageManager', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  test('returns the npm adapter when npm is detected', async () => {
    mockedDetect.mockResolvedValue({ name: 'npm', agent: 'npm' });

    const result = await detectPackageManager();

    expect(mockedDetect).toHaveBeenCalledWith({ cwd: '/ws' });
    if ('problem' in result) throw new Error('expected an adapter');
    expect(result.adapter.name).toBe('npm');
    expect('notice' in result).toBe(false);
  });

  test('returns the pnpm adapter when pnpm is detected', async () => {
    mockedDetect.mockResolvedValue({ name: 'pnpm', agent: 'pnpm' });

    const result = await detectPackageManager();

    if ('problem' in result) throw new Error('expected an adapter');
    expect(result.adapter.name).toBe('pnpm');
    expect('notice' in result).toBe(false);
  });

  test('returns a problem when no package manager is detected', async () => {
    mockedDetect.mockResolvedValue(null);

    await expect(detectPackageManager()).resolves.toEqual({
      problem: {
        message:
          'Could not detect a package manager in this repository. VersionFlow supports npm, pnpm and Yarn for publishing.',
      },
    });
  });

  test('returns the Yarn Berry adapter for a Berry project', async () => {
    mockedDetect.mockResolvedValue({
      name: 'yarn',
      agent: 'yarn@berry',
      version: 'berry',
    });
    mockedIsYarnBerryProject.mockResolvedValue(true);

    const result = await detectPackageManager();

    if ('problem' in result) throw new Error('expected an adapter');
    expect(result.adapter.name).toBe('yarn');
    expect('notice' in result).toBe(false);
  });

  test('falls back to the npm adapter with a notice for Yarn classic', async () => {
    mockedDetect.mockResolvedValue({
      name: 'yarn',
      agent: 'yarn',
      version: '1.22.22',
    });
    mockedIsYarnBerryProject.mockResolvedValue(false);

    const result = await detectPackageManager();

    if ('problem' in result) throw new Error('expected an adapter');
    expect(result.adapter.name).toBe('npm');
    expect(result.notice).toBe(
      'Yarn classic (1.x) detected: publishing with npm.',
    );
  });

  test('returns a problem for an unsupported package manager', async () => {
    mockedDetect.mockResolvedValue({ name: 'bun', agent: 'bun' });

    await expect(detectPackageManager()).resolves.toEqual({
      problem: {
        message:
          'Detected package manager "bun" is not supported for publishing yet. VersionFlow currently supports npm, pnpm and Yarn.',
      },
    });
  });
});
