import { mkdtemp, readFile, realpath, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createCliRunner } from '../create-cli-runner.js';

// Stands in for the CLI. Its first argument picks the behaviour; it records its
// working directory and the other arguments in `call.json`.
const FAKE_CLI = `
const { writeFileSync } = require('node:fs');
const [mode, ...args] = process.argv.slice(2);
writeFileSync('call.json', JSON.stringify({ cwd: process.cwd(), args }));
if (mode === 'version-ok') {
  console.log(JSON.stringify({
    hasReleases: false, branch: 'main', flows: [], packageJsonFiles: [],
    changelogFiles: [], flowStateFiles: [], removedChangesetFiles: [],
  }));
}
if (mode === 'version-fails') {
  console.error('No config file.');
  process.exit(1);
}
if (mode === 'not-a-report') {
  console.log('hello');
  console.error('Something odd.');
}
if (mode === 'print-variables') {
  console.log('token: ' + ('INPUT_TOKEN' in process.env));
  console.log('other: ' + process.env.OTHER_VARIABLE);
}
if (mode === 'publish-fails') {
  writeFileSync(args[args.indexOf('--report-file') + 1],
    JSON.stringify({ success: false, packages: [], gitTags: [] }));
  console.log('Publishing.');
  console.error('Registry refused.');
  process.exit(1);
}
`;

describe('createCliRunner', () => {
  let dir: string;

  beforeEach(async () => {
    dir = await realpath(await mkdtemp(path.join(tmpdir(), 'cli-runner-')));
    await writeFile(path.join(dir, 'cli.cjs'), FAKE_CLI);
  });

  afterEach(async () => {
    vi.unstubAllEnvs();
    await rm(dir, { recursive: true, force: true });
  });

  it('runs version for the given flows and returns its report', async () => {
    const runner = createCliRunner({
      command: 'node  cli.cjs version-ok',
      cwd: dir,
    });

    const result = await runner.version({ flows: ['a', 'b'] });

    expect(result).toStrictEqual({
      ok: true,
      report: {
        hasReleases: false,
        flows: [],
        packageJsonFiles: [],
        changelogFiles: [],
        flowStateFiles: [],
        removedChangesetFiles: [],
      },
    });
    expect(
      JSON.parse(await readFile(path.join(dir, 'call.json'), 'utf8')),
    ).toStrictEqual({
      cwd: dir,
      args: ['version', '--json', '--flows', 'a,b'],
    });
  });

  it('returns the output when version exits non-zero', async () => {
    const runner = createCliRunner({
      command: 'node cli.cjs version-fails',
      cwd: dir,
    });

    const result = await runner.version({ flows: undefined });

    expect(result).toStrictEqual({ ok: false, output: 'No config file.\n' });
  });

  it('returns the output when version prints no report', async () => {
    const runner = createCliRunner({
      command: 'node cli.cjs not-a-report',
      cwd: dir,
    });

    const result = await runner.version({ flows: undefined });

    expect(result).toStrictEqual({
      ok: false,
      output: 'hello\nSomething odd.\n',
    });
  });

  it('returns the exit code and the report of a failed publish', async () => {
    const runner = createCliRunner({
      command: 'node cli.cjs publish-fails',
      cwd: dir,
    });
    const reportFile = path.join(dir, 'report.json');

    const result = await runner.publish({ flows: undefined, reportFile });

    expect(result).toStrictEqual({
      exitCode: 1,
      report: { success: false, packages: [], gitTags: [] },
      output: 'Publishing.\nRegistry refused.\n',
    });
    expect(
      JSON.parse(await readFile(path.join(dir, 'call.json'), 'utf8')),
    ).toStrictEqual({
      cwd: dir,
      args: ['publish', '--yes', '--report-file', reportFile],
    });
  });

  it('returns no report when publish wrote none', async () => {
    const runner = createCliRunner({
      command: 'node cli.cjs version-fails',
      cwd: dir,
    });

    const result = await runner.publish({
      flows: ['a'],
      reportFile: path.join(dir, 'report.json'),
    });

    expect(result).toStrictEqual({
      exitCode: 1,
      report: undefined,
      output: 'No config file.\n',
    });
  });

  it('does not read a report left by an earlier run', async () => {
    const reportFile = path.join(dir, 'report.json');
    await writeFile(
      reportFile,
      JSON.stringify({ success: true, packages: [], gitTags: [] }),
    );
    const runner = createCliRunner({
      command: 'node cli.cjs version-fails',
      cwd: dir,
    });

    const result = await runner.publish({ flows: undefined, reportFile });

    expect(result.report).toBeUndefined();
  });

  it('keeps the token input from the command and passes the other variables', async () => {
    vi.stubEnv('INPUT_TOKEN', 'SECRET-TOKEN');
    vi.stubEnv('OTHER_VARIABLE', 'kept');
    const runner = createCliRunner({
      command: 'node cli.cjs print-variables',
      cwd: dir,
    });

    const version = await runner.version({ flows: undefined });
    const publish = await runner.publish({
      flows: undefined,
      reportFile: path.join(dir, 'report.json'),
    });

    const output = 'token: false\nother: kept\n';
    expect(version).toStrictEqual({ ok: false, output });
    expect(publish).toStrictEqual({ exitCode: 0, report: undefined, output });
  });

  it('reports a command that cannot be started', async () => {
    const runner = createCliRunner({ command: 'no-such-cli', cwd: dir });

    const result = await runner.version({ flows: undefined });

    expect(result).toStrictEqual({
      ok: false,
      output: expect.stringContaining('no-such-cli') as string,
    });
  });
});
