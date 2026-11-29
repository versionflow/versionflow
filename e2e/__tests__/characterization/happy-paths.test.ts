import { describe, expect, it } from 'vitest';

import type { FixtureSpec } from '@versionflow/test-fixtures/fixture';
import { createRepo } from '@versionflow/test-fixtures/repo';

import { normalizeCliResult } from '../../src/normalize-cli-result.js';

const PACKAGES: FixtureSpec['packages'] = {
  app: { version: '1.0.0' },
};

const STABLE_FLOW: FixtureSpec['flows'] = {
  stable: { type: 'stable', include: ['app'], releaseBranch: 'main' },
};

const MINOR_CHANGESET: NonNullable<FixtureSpec['changesets']> = {
  stable: [
    {
      bumpType: 'minor',
      packages: ['app'],
      changelogCategoryLabel: 'Feature',
      body: 'Add a feature',
    },
  ],
};

describe('happy paths', () => {
  it('status with one minor changeset', async () => {
    const repo = await createRepo({
      packages: PACKAGES,
      flows: STABLE_FLOW,
      changesets: MINOR_CHANGESET,
      branch: 'main',
    });

    const result = await repo.run(['status']);

    expect(normalizeCliResult(result, repo.dir)).toMatchInlineSnapshot(`
      {
        "exitCode": 0,
        "stderr": "",
        "stdout": "Release preview — nothing has been written. Run "versionflow version" to apply it.

      stable (stable)
        Packages
          @vf-<scope>/app  1.0.0 → 1.1.0
        Changesets
          Add a feature  a.md
        Removed changesets
          a.md

      ",
      }
    `);
  });

  it('version with one minor changeset', async () => {
    const repo = await createRepo({
      packages: PACKAGES,
      flows: STABLE_FLOW,
      changesets: MINOR_CHANGESET,
      branch: 'main',
    });

    const result = await repo.run(['version']);

    expect(normalizeCliResult(result, repo.dir)).toMatchInlineSnapshot(`
      {
        "exitCode": 0,
        "stderr": "",
        "stdout": "stable (stable)
        Packages
          @vf-<scope>/app  1.0.0 → 1.1.0
        Changesets
          Add a feature  a.md
        Removed changesets
          a.md

      ",
      }
    `);
  });

  it('version --json with one minor changeset', async () => {
    const repo = await createRepo({
      packages: PACKAGES,
      flows: STABLE_FLOW,
      changesets: MINOR_CHANGESET,
      branch: 'main',
    });

    const result = await repo.run(['version', '--json']);

    expect(normalizeCliResult(result, repo.dir)).toMatchInlineSnapshot(`
      {
        "exitCode": 0,
        "stderr": "",
        "stdout": "{
        "hasReleases": true,
        "branch": "main",
        "flows": [
          {
            "name": "stable",
            "type": "stable",
            "stage": null,
            "prereleaseTag": null,
            "pendingChangesets": [
              {
                "file": ".versionflow/stable/a.md",
                "packages": [
                  "@vf-<scope>/app"
                ],
                "bumpType": "minor",
                "changelogCategoryLabel": "Feature",
                "excludeFromChangelog": false,
                "message": "Add a feature"
              }
            ],
            "packagesToRelease": [
              {
                "name": "@vf-<scope>/app",
                "currentVersion": "1.0.0",
                "newVersion": "1.1.0",
                "bumpType": "minor",
                "reasons": [
                  "changeset"
                ],
                "changesetFiles": [
                  ".versionflow/stable/a.md"
                ]
              }
            ]
          }
        ],
        "packageJsonFiles": [
          "packages/app/package.json"
        ],
        "changelogFiles": [
          "packages/app/CHANGELOG.md"
        ],
        "flowStateFiles": [],
        "removedChangesetFiles": [
          ".versionflow/stable/a.md"
        ]
      }
      ",
      }
    `);
  });

  it('version with no changesets: nothing is written', async () => {
    const repo = await createRepo({
      packages: PACKAGES,
      flows: STABLE_FLOW,
      branch: 'main',
    });

    const before = await repo.snapshot();

    const result = await repo.run(['version']);

    expect(normalizeCliResult(result, repo.dir)).toMatchInlineSnapshot(`
      {
        "exitCode": 0,
        "stderr": "",
        "stdout": "Nothing to release — no unreleased changesets that require a version bump were found for the selected flows.
      ",
      }
    `);
    expect(await repo.snapshot()).toEqual(before);
  });

  it('changeset --packages <app> --bump minor --label Feature --message "Add a feature"', async () => {
    const repo = await createRepo({
      packages: PACKAGES,
      flows: STABLE_FLOW,
      branch: 'main',
    });

    const result = normalizeCliResult(
      await repo.run([
        'changeset',
        '--packages',
        repo.packageName('app'),
        '--bump',
        'minor',
        '--label',
        'Feature',
        '--message',
        'Add a feature',
      ]),
      repo.dir,
    );
    const [fileName] = await repo.changesets('stable');

    // The changeset file name is generated at random.
    expect(fileName).toBeDefined();
    expect({
      ...result,
      stdout: result.stdout.replaceAll(fileName ?? '', '<changeset>'),
    }).toMatchInlineSnapshot(`
      {
        "exitCode": 0,
        "stderr": "",
        "stdout": "Changeset written at .versionflow/stable/<changeset>
      ",
      }
    `);
  });

  it('init --yes without --release-branch (option problem): nothing is written', async () => {
    const repo = await createRepo({ packages: PACKAGES, branch: 'main' });

    const before = await repo.snapshot();

    const result = await repo.run(['init', '--yes']);

    expect(normalizeCliResult(result, repo.dir)).toMatchInlineSnapshot(`
      {
        "exitCode": 1,
        "stderr": "error  Encountered 1 problem(s) with the command options:
        1. --release-branch is required with --yes: the release branch for the default flow, usually main.

      ",
        "stdout": "",
      }
    `);
    expect(await repo.snapshot()).toEqual(before);
  });

  it('init --yes --release-branch main with no flows in the spec', async () => {
    const repo = await createRepo({ packages: PACKAGES, branch: 'main' });

    const result = await repo.run([
      'init',
      '--yes',
      '--release-branch',
      'main',
    ]);

    expect(normalizeCliResult(result, repo.dir)).toMatchInlineSnapshot(`
      {
        "exitCode": 0,
        "stderr": "",
        "stdout": "Configuration file written at .versionflow/config.json. It can be edited manually at any time.
      Prerelease flows, change presets and linked versions can be added by editing the config file.
      ",
      }
    `);
  });

  it('validate on the default fixture', async () => {
    const repo = await createRepo({
      packages: PACKAGES,
      flows: STABLE_FLOW,
      branch: 'main',
    });

    const result = await repo.run(['validate']);

    expect(normalizeCliResult(result, repo.dir)).toMatchInlineSnapshot(`
      {
        "exitCode": 0,
        "stderr": "",
        "stdout": "✓ Config and 0 changesets in 1 flow are valid.
      ",
      }
    `);
  });

  it('changeset --json --packages <app> --bump minor --label Feature --message "Add a feature"', async () => {
    const repo = await createRepo({
      packages: PACKAGES,
      flows: STABLE_FLOW,
      branch: 'main',
    });

    const result = normalizeCliResult(
      await repo.run([
        'changeset',
        '--json',
        '--packages',
        repo.packageName('app'),
        '--bump',
        'minor',
        '--label',
        'Feature',
        '--message',
        'Add a feature',
      ]),
      repo.dir,
    );
    const [fileName] = await repo.changesets('stable');

    // The changeset file name is generated at random.
    expect(fileName).toBeDefined();
    expect({
      ...result,
      stdout: result.stdout.replaceAll(fileName ?? '', '<changeset>'),
    }).toMatchInlineSnapshot(`
      {
        "exitCode": 0,
        "stderr": "",
        "stdout": "{
        "changesets": [
          {
            "flow": "stable",
            "file": ".versionflow/stable/<changeset>",
            "packages": [
              "@vf-<scope>/app"
            ],
            "bumpType": "minor",
            "changelogCategoryLabel": "Feature",
            "excludeFromChangelog": false,
            "message": "Add a feature"
          }
        ]
      }
      ",
      }
    `);
  });
});
