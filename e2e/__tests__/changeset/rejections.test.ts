import { describe, expect, it } from 'vitest';

import type { FixtureSpec } from '@versionflow/test-fixtures/fixture';
import { createRepo } from '@versionflow/test-fixtures/repo';

function spec(): FixtureSpec {
  return {
    packages: {
      app: { version: '1.0.0' },
      tool: { version: '1.0.0' },
    },
    flows: {
      product: { type: 'stable', include: ['app'], releaseBranch: 'main' },
    },
    changePresets: {
      fix: {
        description: 'A bug fix',
        bumpType: 'patch',
        changelogCategoryLabel: 'Fixes',
      },
    },
    branch: 'main',
  };
}

describe('changeset — rejected without writing anything', () => {
  it('names every missing flag at once when run with none', async () => {
    const repo = await createRepo(spec());
    const before = await repo.snapshot();

    const result = await repo.run(['changeset']);

    expect(result.exitCode).toBe(1);
    expect(result.stderr).toContain('3 problem(s)');
    expect(result.stderr).toContain(
      '--packages is required when not running interactively',
    );
    expect(result.stderr).toContain(
      'One of --preset, --bump with --label, or --exclude-from-changelog is required',
    );
    expect(result.stderr).toContain(
      '--message is required when not running interactively',
    );
    expect(await repo.snapshot()).toEqual(before);
  });

  it.each([
    { name: 'after the command', args: ['changeset', '--no-interactive'] },
    { name: 'before the command', args: ['--no-interactive', 'changeset'] },
  ])(
    'names every missing flag with --no-interactive $name',
    async ({ args }) => {
      const repo = await createRepo(spec());
      const before = await repo.snapshot();

      // CI cleared so the flag alone decides; the harness sets CI=1 by default.
      const result = await repo.run(args, { CI: '' });

      expect(result.exitCode).toBe(1);
      expect(result.stderr).toContain('3 problem(s)');
      expect(result.stderr).toContain(
        '--packages is required when not running interactively',
      );
      expect(await repo.snapshot()).toEqual(before);
    },
  );

  it('asks only for --label when --bump was given', async () => {
    const repo = await createRepo(spec());

    const result = await repo.run([
      'changeset',
      '--packages',
      repo.packageName('app'),
      '--bump',
      'patch',
      '--message',
      'Fix',
    ]);

    expect(result.exitCode).toBe(1);
    expect(result.stderr).toContain(
      '--label is required when not running interactively',
    );
    expect(result.stderr).not.toContain('One of --preset');
  });

  it.each([
    {
      name: 'a preset combined with a manual flag',
      flags: ['--preset', 'fix', '--bump', 'minor'],
      expected: '--preset cannot be combined with',
    },
    {
      name: 'an excluded change with a label',
      flags: ['--exclude-from-changelog', '--label', 'Fixes'],
      expected: '--exclude-from-changelog cannot be combined with',
    },
    {
      name: 'an unknown bump type',
      flags: ['--bump', 'huge', '--label', 'Fixes'],
      expected: '--bump must be one of "patch", "minor", "major", got "huge"',
    },
    {
      name: 'an unknown preset',
      flags: ['--preset', 'nope'],
      expected: 'Change preset "nope" passed to --preset is not defined',
    },
  ])('rejects $name', async ({ flags, expected }) => {
    const repo = await createRepo(spec());
    const before = await repo.snapshot();

    const result = await repo.run([
      'changeset',
      '--packages',
      repo.packageName('app'),
      '--message',
      'A change',
      ...flags,
    ]);

    expect(result.exitCode).toBe(1);
    expect(result.stderr).toContain(expected);
    expect(await repo.snapshot()).toEqual(before);
  });

  it('rejects a package outside the workspace', async () => {
    const repo = await createRepo(spec());
    const before = await repo.snapshot();

    const result = await repo.run([
      'changeset',
      '--packages',
      'ghost',
      '--preset',
      'fix',
      '--message',
      'A change',
    ]);

    expect(result.exitCode).toBe(1);
    expect(result.stderr).toContain(
      'Package "ghost" passed to --packages is not in the workspace',
    );
    expect(await repo.snapshot()).toEqual(before);
  });

  it('rejects a package that belongs to no release flow', async () => {
    const repo = await createRepo(spec());
    const before = await repo.snapshot();

    const result = await repo.run([
      'changeset',
      '--packages',
      repo.packageName('tool'),
      '--preset',
      'fix',
      '--message',
      'A change',
    ]);

    expect(result.exitCode).toBe(1);
    expect(result.stderr).toContain('is not included in any release flow');
    expect(await repo.snapshot()).toEqual(before);
  });

  it('rejects an empty message', async () => {
    const repo = await createRepo(spec());

    const result = await repo.run([
      'changeset',
      '--packages',
      repo.packageName('app'),
      '--preset',
      'fix',
      '--message',
      '   ',
    ]);

    expect(result.exitCode).toBe(1);
    expect(result.stderr).toContain('--message must not be empty');
  });
});
