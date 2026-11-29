import { describe, expect, it } from 'vitest';

import { createRepo } from '@versionflow/test-fixtures/repo';

describe('init — rejected without writing anything', () => {
  it('refuses when a config already exists', async () => {
    const repo = await createRepo({
      packages: { app: { version: '1.0.0' } },
      flows: {
        stable: { type: 'stable', include: ['app'], releaseBranch: 'main' },
      },
      branch: 'main',
    });
    const before = await repo.snapshot();

    const result = await repo.run([
      'init',
      '--yes',
      '--release-branch',
      'main',
    ]);

    expect(result.exitCode).toBe(1);
    expect(result.stderr).toContain('Configuration file already exists');
    expect(await repo.snapshot()).toEqual(before);
  });

  it('asks for --yes and --release-branch when not running interactively', async () => {
    const repo = await createRepo({
      packages: { app: { version: '1.0.0' } },
      branch: 'main',
    });
    const before = await repo.snapshot();

    const result = await repo.run(['init']);

    expect(result.exitCode).toBe(1);
    expect(result.stderr).toBe(
      [
        'error  Encountered 2 problem(s) with the command options:',
        '  1. --yes is required when not running interactively',
        '  2. --release-branch is required with --yes: the release branch for the default flow, usually main.',
        '',
        '',
      ].join('\n'),
    );
    expect(await repo.snapshot()).toEqual(before);
  });

  it.each([
    { name: 'after the command', args: ['init', '--no-interactive'] },
    { name: 'before the command', args: ['--no-interactive', 'init'] },
  ])(
    'asks for --yes and --release-branch with --no-interactive $name',
    async ({ args }) => {
      const repo = await createRepo({
        packages: { app: { version: '1.0.0' } },
        branch: 'main',
      });
      const before = await repo.snapshot();

      // CI cleared so the flag alone decides; the harness sets CI=1 by default.
      const result = await repo.run(args, { CI: '' });

      expect(result.exitCode).toBe(1);
      expect(result.stderr).toBe(
        [
          'error  Encountered 2 problem(s) with the command options:',
          '  1. --yes is required when not running interactively',
          '  2. --release-branch is required with --yes: the release branch for the default flow, usually main.',
          '',
          '',
        ].join('\n'),
      );
      expect(await repo.snapshot()).toEqual(before);
    },
  );

  it('refuses --release-branch without --yes', async () => {
    const repo = await createRepo({
      packages: { app: { version: '1.0.0' } },
      branch: 'main',
    });

    const result = await repo.run(['init', '--release-branch', 'main']);

    expect(result.exitCode).toBe(1);
    expect(result.stderr).toContain(
      '--release-branch can only be used together with --yes',
    );
  });

  it('refuses a blank --release-branch', async () => {
    const repo = await createRepo({
      packages: { app: { version: '1.0.0' } },
      branch: 'main',
    });
    const before = await repo.snapshot();

    const result = await repo.run(['init', '--yes', '--release-branch', '   ']);

    expect(result.exitCode).toBe(1);
    expect(result.stderr).toContain('--release-branch must not be empty');
    expect(await repo.snapshot()).toEqual(before);
  });

  it('refuses a workspace with no packages', async () => {
    const repo = await createRepo({ packages: {}, branch: 'main' });
    const before = await repo.snapshot();

    const result = await repo.run([
      'init',
      '--yes',
      '--release-branch',
      'main',
    ]);

    expect(result.exitCode).toBe(1);
    expect(result.stderr).toContain('No workspace packages found');
    expect(await repo.snapshot()).toEqual(before);
  });
});
