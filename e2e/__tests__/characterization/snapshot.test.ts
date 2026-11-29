import { readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import type { FixtureSpec } from '@versionflow/test-fixtures/fixture';
import { createRepo } from '@versionflow/test-fixtures/repo';

import { normalizeCliResult } from '../../src/normalize-cli-result.js';
import { setPackageManagerField } from '../../src/set-package-manager-field.js';

const STABLE_FLOW: FixtureSpec['flows'] = {
  stable: { type: 'stable', include: ['app'], releaseBranch: 'main' },
};

describe('publish-snapshot problems', () => {
  it('publish-snapshot --packages x --yes, public app and no registry', async () => {
    const repo = await createRepo({
      packages: { app: { version: '1.0.0' } },
      flows: STABLE_FLOW,
      branch: 'main',
    });

    const result = await repo.run([
      'publish-snapshot',
      '--packages',
      'x',
      '--yes',
    ]);

    expect(normalizeCliResult(result, repo.dir)).toMatchInlineSnapshot(`
      {
        "exitCode": 1,
        "stderr": "error  Encountered 2 problem(s) with the command options:
        1. Package "x" passed to --packages is not in the workspace
        2. A snapshot registry is required: pass --registry or set "snapshot.registry" in .versionflow/config.json

      ",
        "stdout": "",
      }
    `);
  });

  it('publish-snapshot --packages <app> --registry ftp://user:secret@registry.example.test/ --yes', async () => {
    const repo = await createRepo({
      packages: { app: { version: '1.0.0' } },
      flows: STABLE_FLOW,
      branch: 'main',
    });

    const result = await repo.run([
      'publish-snapshot',
      '--packages',
      repo.packageName('app'),
      '--registry',
      'ftp://user:secret@registry.example.test/',
      '--yes',
    ]);

    expect(result.stdout).not.toContain('secret');
    expect(result.stderr).not.toContain('secret');
    expect(normalizeCliResult(result, repo.dir)).toMatchInlineSnapshot(`
      {
        "exitCode": 1,
        "stderr": "error  Encountered 1 problem(s) with the command options:
        1. --registry must be a URL, got "ftp://registry.example.test/"

      ",
        "stdout": "",
      }
    `);
  });

  it('publish-snapshot --packages <app> --registry https://user:secret@registry.example.test:port/ --yes', async () => {
    const repo = await createRepo({
      packages: { app: { version: '1.0.0' } },
      flows: STABLE_FLOW,
      branch: 'main',
    });

    const result = await repo.run([
      'publish-snapshot',
      '--packages',
      repo.packageName('app'),
      '--registry',
      'https://user:secret@registry.example.test:port/',
      '--yes',
    ]);

    expect(result.stdout).not.toContain('secret');
    expect(result.stderr).not.toContain('secret');
    expect(normalizeCliResult(result, repo.dir)).toMatchInlineSnapshot(`
      {
        "exitCode": 1,
        "stderr": "error  Encountered 1 problem(s) with the command options:
        1. --registry must be a URL, got "https://registry.example.test:port/"

      ",
        "stdout": "",
      }
    `);
  });

  it('publish-snapshot --packages <app> --registry http://127.0.0.1:1/ --yes, app is private', async () => {
    const repo = await createRepo({
      packages: { app: { version: '1.0.0', private: true } },
      flows: STABLE_FLOW,
      branch: 'main',
    });

    const result = await repo.run([
      'publish-snapshot',
      '--packages',
      repo.packageName('app'),
      '--registry',
      'http://127.0.0.1:1/',
      '--yes',
    ]);

    expect(normalizeCliResult(result, repo.dir)).toMatchInlineSnapshot(`
      {
        "exitCode": 1,
        "stderr": "error  Encountered 1 problem(s) with the command options:
        1. Package "@vf-<scope>/app" passed to --packages is private and is never published

      ",
        "stdout": "",
      }
    `);
  });

  // Both checks below run before the registry is asked anything; the registry
  // URL refuses connections, so reaching it would show up as an npm error.
  it('publish-snapshot --packages <app> --registry http://127.0.0.1:1/ --yes with a detached HEAD', async () => {
    const repo = await createRepo({
      packages: { app: { version: '1.0.0' } },
      flows: STABLE_FLOW,
      branch: 'main',
    });
    await repo.git(['checkout', '-q', '--detach']);

    const result = await repo.run([
      'publish-snapshot',
      '--packages',
      repo.packageName('app'),
      '--registry',
      'http://127.0.0.1:1/',
      '--yes',
    ]);

    expect(normalizeCliResult(result, repo.dir)).toMatchInlineSnapshot(`
      {
        "exitCode": 1,
        "stderr": "error  Cannot determine branch name in detached HEAD state. Please check out a named branch and retry.
      ",
        "stdout": "",
      }
    `);
  });

  it('publish-snapshot --packages <app> --registry http://127.0.0.1:1/ --yes with .git deleted', async () => {
    const repo = await createRepo({
      packages: { app: { version: '1.0.0' } },
      flows: STABLE_FLOW,
      branch: 'main',
    });
    await rm(path.join(repo.dir, '.git'), { recursive: true, force: true });

    const result = normalizeCliResult(
      await repo.run([
        'publish-snapshot',
        '--packages',
        repo.packageName('app'),
        '--registry',
        'http://127.0.0.1:1/',
        '--yes',
      ]),
      repo.dir,
    );

    // Everything after the prefix is git's own stderr (it varies by git version,
    // may span several lines and ends in its own newline), except the final
    // newline, which the CLI's logger adds. The CLI prints nothing after the
    // message, so the replacement runs to that last newline and keeps it.
    expect({
      ...result,
      stderr: result.stderr.replace(
        /(Failed to get current git branch: )[\s\S]*\n$/,
        '$1<git error>\n',
      ),
    }).toMatchInlineSnapshot(`
      {
        "exitCode": 1,
        "stderr": "error  Failed to get current git branch: <git error>
      ",
        "stdout": "",
      }
    `);
  });

  it('publish-snapshot --packages <app> --registry http://127.0.0.1:1/ --yes with packageManager bun@1.1.0', async () => {
    const repo = await createRepo({
      packages: { app: { version: '1.0.0' } },
      flows: STABLE_FLOW,
      branch: 'main',
    });
    await setPackageManagerField(repo, 'bun@1.1.0');

    const result = await repo.run([
      'publish-snapshot',
      '--packages',
      repo.packageName('app'),
      '--registry',
      'http://127.0.0.1:1/',
      '--yes',
    ]);

    expect(normalizeCliResult(result, repo.dir)).toMatchInlineSnapshot(`
      {
        "exitCode": 1,
        "stderr": "error  Detected package manager "bun" is not supported for publishing yet. VersionFlow currently supports npm, pnpm and Yarn.
      ",
        "stdout": "",
      }
    `);
  });

  it('publish-snapshot --packages <app> --registry http://127.0.0.1:1/ --tag latest --dry-run', async () => {
    const repo = await createRepo({
      packages: { app: { version: '1.0.0' } },
      flows: STABLE_FLOW,
      branch: 'main',
    });

    const result = await repo.run([
      'publish-snapshot',
      '--packages',
      repo.packageName('app'),
      '--registry',
      'http://127.0.0.1:1/',
      '--tag',
      'latest',
      '--dry-run',
    ]);

    expect(normalizeCliResult(result, repo.dir)).toMatchInlineSnapshot(`
      {
        "exitCode": 1,
        "stderr": "error  Encountered 1 problem(s) with the command options:
        1. --tag must not be "latest" for a snapshot release

      ",
        "stdout": "",
      }
    `);
  });

  // Nothing listens on the registry's port, so the one registry query
  // (`findNeverPublishedPackages`) gets no answer and adds no warning. The
  // version field makes detection pick Yarn classic without spawning Yarn.
  it('publish-snapshot --packages <app> --registry http://127.0.0.1:1/ --tag pr-1 --dry-run with packageManager yarn@1.22.22', async () => {
    const repo = await createRepo({
      packages: { app: { version: '1.0.0' } },
      flows: STABLE_FLOW,
      branch: 'main',
    });
    await setPackageManagerField(repo, 'yarn@1.22.22');

    const result = normalizeCliResult(
      await repo.run([
        'publish-snapshot',
        '--packages',
        repo.packageName('app'),
        '--registry',
        'http://127.0.0.1:1/',
        '--tag',
        'pr-1',
        '--dry-run',
      ]),
      repo.dir,
    );

    expect({
      ...result,
      stdout: result.stdout.replace(/0\.0\.0-\d{14}/g, '0.0.0-<timestamp>'),
    }).toMatchInlineSnapshot(`
      {
        "exitCode": 0,
        "stderr": "",
        "stdout": "Yarn classic (1.x) detected: publishing with npm.
      Registry: http://127.0.0.1:1/

      stable
        To publish
          @vf-<scope>/app  0.0.0-<timestamp>  (pr-1)

      Dry run: no packages were published.
      ",
      }
    `);
  });

  // The same run as above, with a report file that cannot be written.
  it('publish-snapshot --packages <app> --registry http://127.0.0.1:1/ --tag pr-1 --dry-run --report-file . with packageManager yarn@1.22.22', async () => {
    const repo = await createRepo({
      packages: { app: { version: '1.0.0' } },
      flows: STABLE_FLOW,
      branch: 'main',
    });
    await setPackageManagerField(repo, 'yarn@1.22.22');

    const result = normalizeCliResult(
      await repo.run([
        'publish-snapshot',
        '--packages',
        repo.packageName('app'),
        '--registry',
        'http://127.0.0.1:1/',
        '--tag',
        'pr-1',
        '--dry-run',
        '--report-file',
        '.',
      ]),
      repo.dir,
    );

    expect({
      ...result,
      stdout: result.stdout.replace(/0\.0\.0-\d{14}/g, '0.0.0-<timestamp>'),
    }).toMatchInlineSnapshot(`
      {
        "exitCode": 1,
        "stderr": "error  Could not write the publish report to <repo>: EISDIR: illegal operation on a directory, open '<repo>'
      ",
        "stdout": "Yarn classic (1.x) detected: publishing with npm.
      Registry: http://127.0.0.1:1/

      stable
        To publish
          @vf-<scope>/app  0.0.0-<timestamp>  (pr-1)

      Dry run: no packages were published.
      ",
      }
    `);
  });
});

// A run that reaches the package manager. No registry is needed: nothing
// listens on the registry's port, so the only registry query
// (`findNeverPublishedPackages`) gets no answer, and a failing
// `prepublishOnly` stops `pnpm publish` before it connects. The package
// manager's own lines (inherited stdio) are replaced; the CLI's lines around
// them, the results with a failed and a skipped row, and the restored
// `package.json` files are pinned.
describe('publish-snapshot runs that reach the package manager', () => {
  it('publish-snapshot --packages <lib> --packages <app> --registry http://127.0.0.1:1/ --tag pr-1 --yes, lib prepublishOnly fails', async () => {
    const repo = await createRepo({
      packages: {
        app: { version: '1.0.0', deps: { lib: 'workspace:^' } },
        lib: { version: '1.0.0' },
      },
      flows: {
        stable: {
          type: 'stable',
          include: ['app', 'lib'],
          releaseBranch: 'main',
        },
      },
      branch: 'main',
    });
    const libPkgJsonPath = path.join(
      repo.dir,
      'packages',
      'lib',
      'package.json',
    );
    const libPkgJson = JSON.parse(
      await readFile(libPkgJsonPath, 'utf-8'),
    ) as Record<string, unknown>;
    await writeFile(
      libPkgJsonPath,
      `${JSON.stringify({ ...libPkgJson, scripts: { prepublishOnly: 'exit 1' } }, null, 2)}\n`,
    );
    await repo.git(['commit', '-am', 'break lib publish']);
    const before = await repo.snapshot();

    const result = normalizeCliResult(
      await repo.run([
        'publish-snapshot',
        '--packages',
        repo.packageName('lib'),
        '--packages',
        repo.packageName('app'),
        '--registry',
        'http://127.0.0.1:1/',
        '--tag',
        'pr-1',
        '--yes',
      ]),
      repo.dir,
    );

    expect({
      ...result,
      stdout: result.stdout
        .replace(/0\.0\.0-\d{14}/g, '0.0.0-<timestamp>')
        // Replace everything the package manager printed: from the blank line
        // that ends the CLI's own `To publish` list up to the CLI's next own
        // line. Anchoring on those two CLI lines keeps the result independent
        // of pnpm's exact output, including its leading newline.
        .replace(
          /(To publish\n(?: {4}.*\n)+\n)[\s\S]*?(?=stable\n {4}[✓✗•])/,
          '$1<package manager output>\n',
        ),
    }).toMatchInlineSnapshot(`
      {
        "exitCode": 1,
        "stderr": "",
        "stdout": "Registry: http://127.0.0.1:1/

      stable
        To publish
          @vf-<scope>/lib  0.0.0-<timestamp>  (pr-1)
          @vf-<scope>/app  0.0.0-<timestamp>  (pr-1)

      <package manager output>
      stable
          ✗ @vf-<scope>/lib  0.0.0-<timestamp>  pnpm publish failed with exit code 1 in <repo>/packages/lib
          • @vf-<scope>/app  0.0.0-<timestamp>  (skipped)

      ",
      }
    `);
    expect(await repo.snapshot()).toEqual(before);
  });
});
