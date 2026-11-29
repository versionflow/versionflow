import { describe, expect, it } from 'vitest';

import type { FixtureSpec } from '@versionflow/test-fixtures/fixture';
import { createRepo } from '@versionflow/test-fixtures/repo';
import { parseChangesetReport } from '../../src/parse-changeset-report.js';
import { parseStatusReport } from '../../src/parse-status-report.js';
import path from 'node:path';

function twoFlowSpec(): FixtureSpec {
  return {
    packages: {
      app: { version: '1.0.0' },
      ui: { version: '1.0.0' },
      docs: { version: '1.0.0' },
    },
    flows: {
      product: {
        type: 'stable',
        include: ['app', 'ui'],
        releaseBranch: 'main',
      },
      website: { type: 'stable', include: ['docs'], releaseBranch: 'main' },
    },
    changePresets: {
      fix: {
        description: 'A bug fix',
        bumpType: 'patch',
        changelogCategoryLabel: 'Fixes',
      },
      chore: { description: 'Internal change', excludeFromChangelog: true },
    },
    branch: 'main',
  };
}

describe('changeset — written from flags', () => {
  it('writes --bump and --label into the flow directory and prints the path', async () => {
    const repo = await createRepo(twoFlowSpec());

    const result = await repo.run([
      'changeset',
      '--packages',
      repo.packageName('app'),
      '--bump',
      'minor',
      '--label',
      'Features',
      '--message',
      'Add dark mode',
    ]);

    expect(result.stderr).toBe('');
    expect(result.exitCode).toBe(0);

    const changesets = await repo.readChangesets('product');
    expect(changesets).toHaveLength(1);
    expect(changesets[0]?.frontMatter).toEqual({
      bumpType: 'minor',
      changelogCategoryLabel: 'Features',
      packages: [repo.packageName('app')],
    });
    expect(changesets[0]?.message).toBe('Add dark mode');
    expect(result.stdout).toContain(
      path.join('.versionflow', 'product', changesets[0]?.fileName ?? '<none>'),
    );
    expect(await repo.readChangesets('website')).toEqual([]);
  });

  it('accumulates repeated --packages', async () => {
    const repo = await createRepo(twoFlowSpec());

    const result = await repo.run([
      'changeset',
      '--packages',
      repo.packageName('app'),
      '--packages',
      repo.packageName('ui'),
      '--bump',
      'patch',
      '--label',
      'Fixes',
      '--message',
      'Fix both',
    ]);

    expect(result.exitCode).toBe(0);
    const [changeset] = await repo.readChangesets('product');
    expect(changeset?.frontMatter).toEqual({
      bumpType: 'patch',
      changelogCategoryLabel: 'Fixes',
      packages: [repo.packageName('app'), repo.packageName('ui')],
    });
  });

  it('takes the bump type and label from --preset', async () => {
    const repo = await createRepo(twoFlowSpec());

    const result = await repo.run([
      'changeset',
      '--packages',
      repo.packageName('ui'),
      '--preset',
      'fix',
      '--message',
      'Fix focus ring',
    ]);

    expect(result.exitCode).toBe(0);
    const [changeset] = await repo.readChangesets('product');
    expect(changeset?.frontMatter).toEqual({
      bumpType: 'patch',
      changelogCategoryLabel: 'Fixes',
      packages: [repo.packageName('ui')],
    });
  });

  it('excludes the change for an excluded --preset', async () => {
    const repo = await createRepo(twoFlowSpec());

    const result = await repo.run([
      'changeset',
      '--packages',
      repo.packageName('ui'),
      '--preset',
      'chore',
      '--message',
      'Rename internals',
    ]);

    expect(result.exitCode).toBe(0);
    const [changeset] = await repo.readChangesets('product');
    expect(changeset?.frontMatter).toEqual({
      excludeFromChangelog: true,
      packages: [repo.packageName('ui')],
    });
  });

  it('excludes the change for --exclude-from-changelog', async () => {
    const repo = await createRepo(twoFlowSpec());

    const result = await repo.run([
      'changeset',
      '--packages',
      repo.packageName('ui'),
      '--exclude-from-changelog',
      '--message',
      'Bump a dev dependency',
    ]);

    expect(result.exitCode).toBe(0);
    const [changeset] = await repo.readChangesets('product');
    expect(changeset?.frontMatter).toEqual({
      excludeFromChangelog: true,
      packages: [repo.packageName('ui')],
    });
  });

  it('splits packages from two flows into two files with the same name', async () => {
    const repo = await createRepo(twoFlowSpec());

    const result = await repo.run([
      'changeset',
      '--packages',
      `${repo.packageName('app')},${repo.packageName('docs')}`,
      '--preset',
      'fix',
      '--message',
      'Fix links',
    ]);

    expect(result.exitCode).toBe(0);
    const [product] = await repo.readChangesets('product');
    const [website] = await repo.readChangesets('website');

    expect(product?.frontMatter['packages']).toEqual([repo.packageName('app')]);
    expect(website?.frontMatter['packages']).toEqual([
      repo.packageName('docs'),
    ]);
    expect(product?.fileName).toBe(website?.fileName);
  });

  it('cleans up spaces, trailing commas and duplicates in --packages', async () => {
    const repo = await createRepo(twoFlowSpec());
    const app = repo.packageName('app');
    const ui = repo.packageName('ui');

    const result = await repo.run([
      'changeset',
      '--packages',
      ` ${app} , ${ui},${app},`,
      '--preset',
      'fix',
      '--message',
      'Fix both',
    ]);

    expect(result.stderr).toBe('');
    expect(result.exitCode).toBe(0);
    const [changeset] = await repo.readChangesets('product');
    expect(changeset?.frontMatter['packages']).toEqual([app, ui]);
  });

  it('round-trips a YAML-significant label and a multi-line message', async () => {
    const repo = await createRepo(twoFlowSpec());

    const result = await repo.run([
      'changeset',
      '--packages',
      repo.packageName('app'),
      '--bump',
      'patch',
      '--label',
      'Breaking: API',
      '--message',
      'First line\n\nSecond line: with a colon',
    ]);

    expect(result.exitCode).toBe(0);
    const [changeset] = await repo.readChangesets('product');
    expect(changeset?.frontMatter['changelogCategoryLabel']).toBe(
      'Breaking: API',
    );
    expect(changeset?.message).toBe('First line\n\nSecond line: with a colon');
  });

  it('writes a major bump given by flag without asking for confirmation', async () => {
    const repo = await createRepo(twoFlowSpec());

    const result = await repo.run([
      'changeset',
      '--packages',
      repo.packageName('app'),
      '--bump',
      'major',
      '--label',
      'Breaking',
      '--message',
      'Drop Node 18',
    ]);

    expect(result.stderr).toBe('');
    expect(result.exitCode).toBe(0);
    const [changeset] = await repo.readChangesets('product');
    expect(changeset?.frontMatter['bumpType']).toBe('major');
  });

  it('writes a changeset that version then releases', async () => {
    const repo = await createRepo(twoFlowSpec());

    const changeset = await repo.run([
      'changeset',
      '--packages',
      repo.packageName('app'),
      '--bump',
      'minor',
      '--label',
      'Features',
      '--message',
      'Add dark mode',
    ]);
    expect(changeset.exitCode).toBe(0);

    const version = await repo.run(['version']);

    expect(version.exitCode).toBe(0);
    expect(await repo.version('app')).toBe('1.1.0');
    expect(await repo.changelog('app')).toContain('Add dark mode');
  });
});

describe('changeset --json', () => {
  it('prints only the written changeset as JSON', async () => {
    const repo = await createRepo(twoFlowSpec());

    const result = await repo.run([
      'changeset',
      '--packages',
      repo.packageName('app'),
      '--bump',
      'minor',
      '--label',
      'Features',
      '--message',
      'Add dark mode',
      '--json',
    ]);

    expect(result.stderr).toBe('');
    expect(result.exitCode).toBe(0);

    const [written] = await repo.readChangesets('product');
    expect(parseChangesetReport(result.stdout)).toEqual({
      changesets: [
        {
          flow: 'product',
          file: `.versionflow/product/${written?.fileName ?? '<none>'}`,
          packages: [repo.packageName('app')],
          bumpType: 'minor',
          changelogCategoryLabel: 'Features',
          excludeFromChangelog: false,
          message: 'Add dark mode',
        },
      ],
    });
    expect(result.stdout).not.toContain('Changeset written at');
  });

  it('lists one entry per flow when the packages span two flows', async () => {
    const repo = await createRepo(twoFlowSpec());

    const result = await repo.run([
      'changeset',
      '--packages',
      `${repo.packageName('docs')},${repo.packageName('app')}`,
      '--preset',
      'fix',
      '--message',
      'Fix links',
      '--json',
    ]);

    expect(result.exitCode).toBe(0);

    const { changesets } = parseChangesetReport(result.stdout);
    const [product] = await repo.readChangesets('product');

    // Config flow order, each copy carrying only its flow's packages
    expect(
      changesets.map(({ flow, packages }) => ({ flow, packages })),
    ).toEqual([
      { flow: 'product', packages: [repo.packageName('app')] },
      { flow: 'website', packages: [repo.packageName('docs')] },
    ]);
    expect(changesets.map(({ file }) => file)).toEqual([
      `.versionflow/product/${product?.fileName ?? '<none>'}`,
      `.versionflow/website/${product?.fileName ?? '<none>'}`,
    ]);
  });

  it('omits bumpType and changelogCategoryLabel for an excluded changeset', async () => {
    const repo = await createRepo(twoFlowSpec());

    const result = await repo.run([
      'changeset',
      '--packages',
      repo.packageName('ui'),
      '--exclude-from-changelog',
      '--message',
      'Bump a dev dependency',
      '--json',
    ]);

    expect(result.exitCode).toBe(0);
    const [entry] = parseChangesetReport(result.stdout).changesets;
    expect(entry?.excludeFromChangelog).toBe(true);
    expect(Object.keys(entry ?? {})).not.toContain('bumpType');
    expect(Object.keys(entry ?? {})).not.toContain('changelogCategoryLabel');
  });

  it('describes each changeset exactly as status --json then does', async () => {
    const repo = await createRepo(twoFlowSpec());

    const written = await repo.run([
      'changeset',
      '--packages',
      `${repo.packageName('app')},${repo.packageName('docs')}`,
      '--preset',
      'fix',
      '--message',
      'Fix links',
      '--json',
    ]);
    const status = await repo.run(['status', '--json']);

    expect(status.exitCode).toBe(0);

    const pending = parseStatusReport(status.stdout).flows.flatMap((flow) =>
      flow.pendingChangesets.map((changeset) => ({
        flow: flow.name,
        ...changeset,
      })),
    );

    expect(parseChangesetReport(written.stdout).changesets).toEqual(pending);
  });

  it('still reports missing flags as an error, without JSON', async () => {
    const repo = await createRepo(twoFlowSpec());

    const result = await repo.run(['changeset', '--json']);

    expect(result.exitCode).toBe(1);
    expect(result.stdout).toBe('');
    expect(result.stderr).toContain('--packages is required');
    expect(await repo.readChangesets('product')).toEqual([]);
  });
});
