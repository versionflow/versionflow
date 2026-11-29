import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import type { FixtureSpec } from '@versionflow/test-fixtures/fixture';
import { createRepo } from '@versionflow/test-fixtures/repo';

import { normalizeScope } from '../../src/normalize-scope.js';
import { runNormalized } from '../../src/run-normalized.js';
import type { FlowFiles } from '../../src/write-flow-files.js';
import { writeFlowFiles } from '../../src/write-flow-files.js';

// Every way a changeset file fails, for each command that reads changesets,
// and the bytes and names `changeset` writes. A status or version scenario
// holds one file; several-changesets.test.ts covers several in one flow.
type Repo = Awaited<ReturnType<typeof createRepo>>;
const PACKAGES: FixtureSpec['packages'] = {
  app: { version: '1.0.0' },
  ui: { version: '1.0.0' },
  lib: { version: '1.0.0' },
};
const STABLE_FLOW: FixtureSpec['flows'] = {
  stable: { type: 'stable', include: ['app', 'ui'], releaseBranch: 'main' },
};
const noFrontMatter = () => 'no front matter';
const malformedYaml = () => '---\n: invalid: yaml\n---\n\nBroken\n';
const hugeBump = () => '---\nbumpType: huge\npackages: [app]\n---\n\nBroken\n';
const badPackages = (repo: Repo) =>
  `---\nbumpType: minor\nchangelogCategoryLabel: Feature\npackages:\n  - ghost\n  - '${repo.packageName('lib')}'\n---\n\nBroken\n`;
const valid = (repo: Repo) =>
  `---\nbumpType: minor\nchangelogCategoryLabel: Feature\npackages:\n  - '${repo.packageName('app')}'\n---\n\nAdd a feature\n`;

/** A stable-flow repo whose `.versionflow/stable` holds `files`. */
async function createRepoWithFiles(files: FlowFiles): Promise<Repo> {
  const repo = await createRepo({
    packages: PACKAGES,
    flows: STABLE_FLOW,
    branch: 'main',
  });
  await writeFlowFiles(repo, 'stable', files);
  return repo;
}

/** Runs `version` and asserts that it wrote nothing. */
async function runVersion(repo: Repo) {
  const before = await repo.snapshot();
  const result = await runNormalized(repo, ['version']);
  expect(await repo.snapshot()).toEqual(before);
  return result;
}

describe('changeset files that fail', () => {
  it('status, a.md with malformed YAML', async () => {
    const repo = await createRepoWithFiles({ 'a.md': malformedYaml });

    expect(await runNormalized(repo, ['status'])).toMatchInlineSnapshot(`
      {
        "exitCode": 1,
        "stderr": "error  Encountered 1 problem(s) while validating changeset in .versionflow/stable/a.md:
        1. Failed to parse changeset front matter: incomplete explicit mapping pair; a key node is missed; or followed by a non-tabulated empty line (2:1)

       1 | 
       2 | : invalid: yaml
      -----^

      ",
        "stdout": "",
      }
    `);
  });

  it('version, a.md with malformed YAML', async () => {
    const repo = await createRepoWithFiles({ 'a.md': malformedYaml });

    expect(await runVersion(repo)).toMatchInlineSnapshot(`
      {
        "exitCode": 1,
        "stderr": "error  Encountered 1 problem(s) while validating changeset in .versionflow/stable/a.md:
        1. Failed to parse changeset front matter: incomplete explicit mapping pair; a key node is missed; or followed by a non-tabulated empty line (2:1)

       1 | 
       2 | : invalid: yaml
      -----^

      ",
        "stdout": "",
      }
    `);
  });

  it('validate, a.md with malformed YAML', async () => {
    const repo = await createRepoWithFiles({ 'a.md': malformedYaml });

    expect(await runNormalized(repo, ['validate'])).toMatchInlineSnapshot(`
      {
        "exitCode": 1,
        "stderr": "error  Encountered 1 problem(s) while validating changeset in .versionflow/stable/a.md:
        1. Failed to parse changeset front matter: incomplete explicit mapping pair; a key node is missed; or followed by a non-tabulated empty line (2:1)

       1 | 
       2 | : invalid: yaml
      -----^

      ",
        "stdout": "",
      }
    `);
  });

  it('status, a.md naming a package not in the workspace and one the flow does not include', async () => {
    const repo = await createRepoWithFiles({ 'a.md': badPackages });

    expect(await runNormalized(repo, ['status'])).toMatchInlineSnapshot(`
      {
        "exitCode": 1,
        "stderr": "error  Encountered 2 problem(s) while validating changeset in .versionflow/stable/a.md:
        1. Package "ghost" does not exist in the workspace. at packages
        2. Package "@vf-<scope>/lib" is not included in "stable" release flow config "include" array. at packages

      ",
        "stdout": "",
      }
    `);
  });

  it('version, a.md naming a package not in the workspace and one the flow does not include', async () => {
    const repo = await createRepoWithFiles({ 'a.md': badPackages });

    expect(await runVersion(repo)).toMatchInlineSnapshot(`
      {
        "exitCode": 1,
        "stderr": "error  Encountered 2 problem(s) while validating changeset in .versionflow/stable/a.md:
        1. Package "ghost" does not exist in the workspace. at packages
        2. Package "@vf-<scope>/lib" is not included in "stable" release flow config "include" array. at packages

      ",
        "stdout": "",
      }
    `);
  });

  it('validate, a.md naming a package not in the workspace and one the flow does not include', async () => {
    const repo = await createRepoWithFiles({ 'a.md': badPackages });

    expect(await runNormalized(repo, ['validate'])).toMatchInlineSnapshot(`
      {
        "exitCode": 1,
        "stderr": "error  Encountered 2 problem(s) while validating changeset in .versionflow/stable/a.md:
        1. Package "ghost" does not exist in the workspace. at packages
        2. Package "@vf-<scope>/lib" is not included in "stable" release flow config "include" array. at packages

      ",
        "stdout": "",
      }
    `);
  });

  it('version, a.md with bumpType huge', async () => {
    const repo = await createRepoWithFiles({ 'a.md': hugeBump });

    expect(await runVersion(repo)).toMatchInlineSnapshot(`
      {
        "exitCode": 1,
        "stderr": "error  Encountered 1 problem(s) while validating changeset in .versionflow/stable/a.md:
        1. Must be one of the following: "patch", "minor", "major" at bumpType

      ",
        "stdout": "",
      }
    `);
  });

  it('validate, a.md with bumpType huge', async () => {
    const repo = await createRepoWithFiles({ 'a.md': hugeBump });

    expect(await runNormalized(repo, ['validate'])).toMatchInlineSnapshot(`
      {
        "exitCode": 1,
        "stderr": "error  Encountered 1 problem(s) while validating changeset in .versionflow/stable/a.md:
        1. Must be one of the following: "patch", "minor", "major" at bumpType

      ",
        "stdout": "",
      }
    `);
  });

  it('version, a.md is a directory', async () => {
    const repo = await createRepoWithFiles({ 'a.md': null });

    expect(await runVersion(repo)).toMatchInlineSnapshot(`
      {
        "exitCode": 1,
        "stderr": "error  Encountered 1 problem(s) while validating changeset in .versionflow/stable/a.md:
        1. EISDIR: illegal operation on a directory, read

      ",
        "stdout": "",
      }
    `);
  });

  it('validate, a.md is a directory', async () => {
    const repo = await createRepoWithFiles({ 'a.md': null });

    expect(await runNormalized(repo, ['validate'])).toMatchInlineSnapshot(`
      {
        "exitCode": 1,
        "stderr": "error  Encountered 1 problem(s) while validating changeset in .versionflow/stable/a.md:
        1. EISDIR: illegal operation on a directory, read

      ",
        "stdout": "",
      }
    `);
  });

  it('validate, one file per failure and a valid one: every file is checked, in file-name order', async () => {
    const repo = await createRepoWithFiles({
      'a.md': noFrontMatter,
      'b.md': malformedYaml,
      'c.md': null,
      'd.md': hugeBump,
      'e.md': badPackages,
      'f.md': valid,
    });

    expect(await runNormalized(repo, ['validate'])).toMatchInlineSnapshot(`
      {
        "exitCode": 1,
        "stderr": "error  Encountered 1 problem(s) while validating changeset in .versionflow/stable/a.md:
        1. Invalid changeset file format. Expected a markdown file with a YAML front matter

      error  Encountered 1 problem(s) while validating changeset in .versionflow/stable/b.md:
        1. Failed to parse changeset front matter: incomplete explicit mapping pair; a key node is missed; or followed by a non-tabulated empty line (2:1)

       1 | 
       2 | : invalid: yaml
      -----^

      error  Encountered 1 problem(s) while validating changeset in .versionflow/stable/c.md:
        1. EISDIR: illegal operation on a directory, read

      error  Encountered 1 problem(s) while validating changeset in .versionflow/stable/d.md:
        1. Must be one of the following: "patch", "minor", "major" at bumpType

      error  Encountered 2 problem(s) while validating changeset in .versionflow/stable/e.md:
        1. Package "ghost" does not exist in the workspace. at packages
        2. Package "@vf-<scope>/lib" is not included in "stable" release flow config "include" array. at packages

      ",
        "stdout": "",
      }
    `);
    expect(await runNormalized(repo, ['validate', '--json']))
      .toMatchInlineSnapshot(`
      {
        "exitCode": 1,
        "stderr": "",
        "stdout": "{
        "valid": false,
        "problems": [
          {
            "file": ".versionflow/stable/a.md",
            "message": "Invalid changeset file format. Expected a markdown file with a YAML front matter"
          },
          {
            "file": ".versionflow/stable/b.md",
            "message": "Failed to parse changeset front matter: incomplete explicit mapping pair; a key node is missed; or followed by a non-tabulated empty line (2:1)\\n\\n 1 | \\n 2 | : invalid: yaml\\n-----^"
          },
          {
            "file": ".versionflow/stable/c.md",
            "message": "EISDIR: illegal operation on a directory, read"
          },
          {
            "file": ".versionflow/stable/d.md",
            "message": "Must be one of the following: \\"patch\\", \\"minor\\", \\"major\\"",
            "path": "bumpType"
          },
          {
            "file": ".versionflow/stable/e.md",
            "message": "Package \\"ghost\\" does not exist in the workspace.",
            "path": "packages"
          },
          {
            "file": ".versionflow/stable/e.md",
            "message": "Package \\"@vf-<scope>/lib\\" is not included in \\"stable\\" release flow config \\"include\\" array.",
            "path": "packages"
          }
        ]
      }
      ",
      }
    `);
  });
});

describe('changeset files the CLI writes', () => {
  it('changeset --exclude-from-changelog for packages of flows web and core: one name, one file per flow', async () => {
    const repo = await createRepo({
      packages: PACKAGES,
      flows: {
        web: { type: 'stable', include: ['app'], releaseBranch: 'main' },
        core: { type: 'stable', include: ['ui'], releaseBranch: 'main' },
      },
      branch: 'main',
    });

    const result = await runNormalized(repo, [
      'changeset',
      '--packages',
      `${repo.packageName('app')},${repo.packageName('ui')}`,
      '--exclude-from-changelog',
      '--message',
      'Bump tooling',
    ]);
    const [name = ''] = await repo.changesets('web');

    // Three words and the last four digits of the timestamp.
    expect(name).toMatch(/^[a-z]+-[a-z]+-[a-z]+-\d{4}\.md$/);
    expect(await repo.changesets('web')).toEqual([name]);
    expect(await repo.changesets('core')).toEqual([name]);
    const read = async (flow: string) =>
      normalizeScope(
        await readFile(
          path.join(repo.dir, '.versionflow', flow, name),
          'utf-8',
        ),
      );
    expect({
      ...result,
      stdout: result.stdout.replaceAll(name, '<name>.md'),
      web: await read('web'),
      core: await read('core'),
    }).toMatchInlineSnapshot(`
      {
        "core": "---
      excludeFromChangelog: true
      packages:
        - '@vf-<scope>/ui'
      ---

      Bump tooling
      ",
        "exitCode": 0,
        "stderr": "",
        "stdout": "Changeset written at .versionflow/web/<name>.md
      Changeset written at .versionflow/core/<name>.md
      ",
        "web": "---
      excludeFromChangelog: true
      packages:
        - '@vf-<scope>/app'
      ---

      Bump tooling
      ",
      }
    `);
  });

  it('changeset when .versionflow/stable is a file', async () => {
    const repo = await createRepo({
      packages: PACKAGES,
      flows: STABLE_FLOW,
      branch: 'main',
    });
    await writeFile(path.join(repo.dir, '.versionflow/stable'), '');
    const before = await repo.snapshot();

    const result = await runNormalized(repo, [
      'changeset',
      '--packages',
      repo.packageName('app'),
      '--bump',
      'minor',
      '--label',
      'Feature',
      '--message',
      'x',
    ]);

    expect(result).toMatchInlineSnapshot(`
      {
        "exitCode": 1,
        "stderr": "error  Unexpected error: EEXIST: file already exists, mkdir '<repo>/.versionflow/stable'
      ",
        "stdout": "",
      }
    `);
    expect(await repo.snapshot()).toEqual(before);
  });
});
