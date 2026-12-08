import { describe, expect, it } from 'vitest';
import { createGitClient } from '../../../effects/git/index.js';
import { createTestRepo } from '../../../test-support/create-test-repo.js';
import { collectStalenessInput } from '../collect-staleness-input.js';

describe('collectStalenessInput', () => {
  it('reads what the release commit consumed and wrote, at the cut and at the tip', async () => {
    const repo = await createTestRepo();
    await repo.write('.versionflow/config.json', '{}\n');
    await repo.write('.versionflow/stable/one.md', 'one\n');
    await repo.write('.versionflow/stable/two.md', 'two\n');
    await repo.write('.versionflow/next/other.md', 'other\n');
    await repo.write('packages/a/package.json', '{"version":"1.0.0"}\n');
    // The release rewrites a dependency range here, not the version.
    await repo.write('packages/b/package.json', '{"version":"2.0.0"}\n');
    const cut = await repo.commit('cut');

    await repo.git('rm', '-q', '-r', '.versionflow/stable');
    await repo.write('.versionflow/stable/state.json', '{"released":1}\n');
    await repo.write('packages/a/package.json', '{"version":"1.1.0"}\n');
    await repo.write(
      'packages/b/package.json',
      '{"version":"2.0.0","dependencies":{"a":"^1.1.0"}}\n',
    );
    const releaseCommit = await repo.commit('release');

    await repo.git('switch', '-q', '--detach', cut);
    await repo.write('.versionflow/stable/two.md', 'two, edited\n');
    await repo.write('.versionflow/stable/three.md', 'three\n');
    const tip = await repo.commit('edit a changeset');

    const git = createGitClient({
      cwd: repo.dir,
      token: undefined,
      serverUrl: 'https://github.com',
    });

    expect(
      await collectStalenessInput(git, { cut, releaseCommit, tip }),
    ).toEqual({
      changesets: [
        {
          path: '.versionflow/stable/one.md',
          atCut: 'one\n',
          atTip: 'one\n',
        },
        {
          path: '.versionflow/stable/two.md',
          atCut: 'two\n',
          atTip: 'two, edited\n',
        },
      ],
      versions: [
        { path: 'packages/a/package.json', atCut: '1.0.0', atTip: '1.0.0' },
      ],
      flowStates: [
        {
          path: '.versionflow/stable/state.json',
          atCut: undefined,
          atTip: undefined,
        },
      ],
    });
  });
});
