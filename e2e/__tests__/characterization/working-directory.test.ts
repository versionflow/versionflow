import { spawn } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { describe, expect, it, onTestFinished } from 'vitest';

import type { CliResult } from '@versionflow/test-fixtures/cli';
import { CLI_ENTRY } from '@versionflow/test-fixtures/cli';

// Pins which error wrapper reports a working directory that no longer exists.
// The shell creates a directory, enters it and removes it, then execs Node, so
// the CLI starts with a deleted cwd. Node's wording after `ENOENT` varies by
// version, so only the wrapper, the code, the stream and the exit code are
// pinned.

async function runInRemovedDirectory(args: string[]): Promise<CliResult> {
  const parent = await mkdtemp(path.join(tmpdir(), 'vf-cwd-'));
  onTestFinished(() => rm(parent, { recursive: true, force: true }));

  return new Promise((resolve, reject) => {
    const child = spawn(
      '/bin/sh',
      [
        '-c',
        'mkdir gone && cd gone && rmdir ../gone && exec "$@"',
        'sh',
        process.execPath,
        CLI_ENTRY,
        ...args,
      ],
      {
        cwd: parent,
        env: { ...process.env, FORCE_COLOR: '0', NO_COLOR: '1', CI: '1' },
        stdio: ['ignore', 'pipe', 'pipe'],
      },
    );

    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (chunk: Buffer) => (stdout += chunk.toString()));
    child.stderr.on('data', (chunk: Buffer) => (stderr += chunk.toString()));
    child.on('error', reject);
    child.on('close', (code) => {
      resolve({ exitCode: code ?? 1, stdout, stderr });
    });
  });
}

describe('removed working directory', () => {
  it.each([
    [['status'], /^error {2}Unexpected error: ENOENT\b[^\n]*\n$/],
    [
      ['init', '--yes', '--release-branch', 'main'],
      /^error {2}Unexpected error: ENOENT\b[^\n]*\n$/,
    ],
    [['publish', '--yes'], /^error {2}Publish failed: ENOENT\b[^\n]*\n$/],
    [
      ['publish-snapshot', '--yes'],
      /^error {2}Snapshot publish failed: ENOENT\b[^\n]*\n$/,
    ],
  ])('%j', async (args, stderr) => {
    const result = await runInRemovedDirectory(args);

    expect(result.exitCode).toBe(1);
    expect(result.stdout).toBe('');
    expect(result.stderr).toMatch(stderr);
  });
});

// The same technique for the remaining commands. Node's text after `ENOENT:`
// (the `process.cwd failed ...` explanation) is Node's own wording and varies
// by version, so it is replaced by a placeholder; everything else is pinned in
// full.
const NODE_CWD_MESSAGE = /ENOENT: [^\n]*/;

async function runNormalized(args: string[]): Promise<CliResult> {
  const result = await runInRemovedDirectory(args);

  return {
    ...result,
    stderr: result.stderr.replace(NODE_CWD_MESSAGE, 'ENOENT: <node message>'),
  };
}

describe('removed working directory, full output', () => {
  it('version', async () => {
    expect(await runNormalized(['version'])).toMatchInlineSnapshot(`
      {
        "exitCode": 1,
        "stderr": "error  Unexpected error: ENOENT: <node message>
      ",
        "stdout": "",
      }
    `);
  });

  it('validate', async () => {
    expect(await runNormalized(['validate'])).toMatchInlineSnapshot(`
      {
        "exitCode": 1,
        "stderr": "error  Unexpected error: ENOENT: <node message>
      ",
        "stdout": "",
      }
    `);
  });

  it('init --yes', async () => {
    expect(await runNormalized(['init', '--yes'])).toMatchInlineSnapshot(`
      {
        "exitCode": 1,
        "stderr": "error  Unexpected error: ENOENT: <node message>
      ",
        "stdout": "",
      }
    `);
  });

  it('changeset with every flag', async () => {
    expect(
      await runNormalized([
        'changeset',
        '--packages',
        'x',
        '--bump',
        'minor',
        '--label',
        'Feature',
        '--message',
        'm',
      ]),
    ).toMatchInlineSnapshot(`
      {
        "exitCode": 1,
        "stderr": "error  Unexpected error: ENOENT: <node message>
      ",
        "stdout": "",
      }
    `);
  });

  it('publish --dry-run', async () => {
    expect(await runNormalized(['publish', '--dry-run']))
      .toMatchInlineSnapshot(`
      {
        "exitCode": 1,
        "stderr": "error  Publish failed: ENOENT: <node message>
      ",
        "stdout": "",
      }
    `);
  });

  it('publish-snapshot --dry-run', async () => {
    expect(await runNormalized(['publish-snapshot', '--dry-run']))
      .toMatchInlineSnapshot(`
      {
        "exitCode": 1,
        "stderr": "error  Snapshot publish failed: ENOENT: <node message>
      ",
        "stdout": "",
      }
    `);
  });

  it('publish-snapshot with packages and registry', async () => {
    expect(
      await runNormalized([
        'publish-snapshot',
        '--packages',
        'x',
        '--registry',
        'http://127.0.0.1:1/',
        '--yes',
      ]),
    ).toMatchInlineSnapshot(`
      {
        "exitCode": 1,
        "stderr": "error  Snapshot publish failed: ENOENT: <node message>
      ",
        "stdout": "",
      }
    `);
  });

  it('--help', async () => {
    expect(await runNormalized(['--help'])).toMatchInlineSnapshot(`
      {
        "exitCode": 0,
        "stderr": "",
        "stdout": "Usage: versionflow [options] [command]

      CLI tool to help manage versioning and release flows

      Options:
        -v, --version               output the version number
        --no-interactive            Never prompt, even in a terminal: whatever the
                                    flags leave open is reported as an error. Implied
                                    when the CI environment variable is set.
        -h, --help                  display help for command

      Commands:
        changeset [options]         Create a changeset. Any flag not provided is asked
                                    interactively, or reported as missing when prompts
                                    are off (no terminal, CI, or --no-interactive).
        init [options]              Set up release flows.
        publish [options]           Publish packages to NPM or another configured
                                    registry.
        publish-snapshot [options]  Publish throwaway snapshot versions of the chosen
                                    packages to a snapshot registry. Changesets and
                                    the repo are left untouched.
        version [options]           Update package versions and CHANGELOG.md files
                                    based on unreleased changesets.
        status [options]            Preview what "versionflow version" would do on the
                                    current branch, or on the branch given with
                                    --branch: pending changesets and the new version
                                    of each package. Writes nothing.
        validate [options]          Check the config, flow-state files and every
                                    changeset. Runs on any branch, never prompts and
                                    writes nothing. Exits 1 when anything is invalid.
        help [command]              display help for command
      ",
      }
    `);
  });

  it('status --help', async () => {
    expect(await runNormalized(['status', '--help'])).toMatchInlineSnapshot(`
      {
        "exitCode": 0,
        "stderr": "",
        "stdout": "Usage: versionflow status [options]

      Preview what "versionflow version" would do on the current branch, or on the
      branch given with --branch: pending changesets and the new version of each
      package. Writes nothing.

      Options:
        -f, --flows <flows>  Comma separated list of flows to preview. By default
                             previews all release flows.
        --branch <name>      Preview as if on this branch instead of the current one.
                             Reads the working tree as it is. The branch does not have
                             to exist.
        --json               Print the preview as JSON to stdout.
        -h, --help           display help for command

      Global Options:
        -v, --version        output the version number
        --no-interactive     Never prompt, even in a terminal: whatever the flags
                             leave open is reported as an error. Implied when the CI
                             environment variable is set.

      Examples:
        Preview what "versionflow version" would do on this branch:
          $ versionflow status

        Get the preview as JSON; read "hasReleases" to decide whether to run version:
          $ versionflow status --json

        Preview only some flows:
          $ versionflow status --flows main,docs --json

        Preview a release branch without checking it out, e.g. in a pull request job:
          $ versionflow status --branch release/next --json
      ",
      }
    `);
  });

  it('version --nope', async () => {
    expect(await runNormalized(['version', '--nope'])).toMatchInlineSnapshot(`
      {
        "exitCode": 1,
        "stderr": "error: unknown option '--nope'
      ",
        "stdout": "",
      }
    `);
  });
});
