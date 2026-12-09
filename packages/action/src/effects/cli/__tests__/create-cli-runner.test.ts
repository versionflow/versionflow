import { mkdtemp, readFile, realpath, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createCliRunner } from '../create-cli-runner.js';

// Stands in for the CLI. Its first argument picks the behaviour; it records its
// working directory and the other arguments in `call.json`.
const TOKEN_FRAME =
  /^::group::(.+)\n::stop-commands::([0-9a-f-]{36})\n([\s\S]*)::\2::\n::endgroup::\n$/;

const FAKE_CLI = `
const { writeFileSync, writeSync } = require('node:fs');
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
if (mode === 'publish-mixed') {
  writeSync(1, 'plan\\n::error::from a script\\n');
  setTimeout(() => writeSync(2, 'warn\\n'), 100);
}
if (mode === 'no-newline') {
  process.stdout.write('done');
}
if (mode === 'split-character') {
  const bytes = Buffer.from('é\\n');
  writeSync(1, bytes.subarray(0, 1));
  setTimeout(() => writeSync(1, bytes.subarray(1)), 100);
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
  let written: string[];
  const write = (text: string) => {
    written.push(text);
  };

  beforeEach(async () => {
    dir = await realpath(await mkdtemp(path.join(tmpdir(), 'cli-runner-')));
    await writeFile(path.join(dir, 'cli.cjs'), FAKE_CLI);
    written = [];
  });

  afterEach(async () => {
    vi.unstubAllEnvs();
    await rm(dir, { recursive: true, force: true });
  });

  it('runs version for the given flows and returns its report', async () => {
    const runner = createCliRunner({
      command: 'node  cli.cjs version-ok',
      cwd: dir,
      write,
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
      write,
    });

    const result = await runner.version({ flows: undefined });

    expect(result).toStrictEqual({ ok: false, output: 'No config file.\n' });
  });

  it('returns the output when version prints no report', async () => {
    const runner = createCliRunner({
      command: 'node cli.cjs not-a-report',
      cwd: dir,
      write,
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
      write,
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
      write,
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
      write,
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
      write,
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
    const runner = createCliRunner({
      command: 'no-such-cli',
      cwd: dir,
      write,
    });

    const result = await runner.version({ flows: undefined });

    expect(result).toStrictEqual({
      ok: false,
      output: expect.stringContaining('no-such-cli') as string,
    });
  });

  it('prints the output of a publish as it runs, between a stop-commands frame', async () => {
    const runner = createCliRunner({
      command: 'node cli.cjs publish-mixed',
      cwd: dir,
      write,
    });

    const result = await runner.publish({
      flows: undefined,
      reportFile: path.join(dir, 'report.json'),
    });

    const token = TOKEN_FRAME.exec(written.join(''))?.[2] ?? '';
    expect(token).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
    );
    expect(written.join('')).toBe(
      [
        '::group::versionflow publish',
        `::stop-commands::${token}`,
        'plan',
        '::error::from a script',
        'warn',
        `::${token}::`,
        '::endgroup::',
        '',
      ].join('\n'),
    );
    expect(result).toStrictEqual({
      exitCode: 0,
      report: undefined,
      output: 'plan\n::error::from a script\nwarn\n',
    });
  });

  it('frames every publish with a token of its own', async () => {
    const runner = createCliRunner({
      command: 'node cli.cjs publish-mixed',
      cwd: dir,
      write,
    });
    const reportFile = path.join(dir, 'report.json');

    await runner.publish({ flows: undefined, reportFile });
    const first = TOKEN_FRAME.exec(written.join(''))?.[2];
    written = [];
    await runner.publish({ flows: undefined, reportFile });
    const second = TOKEN_FRAME.exec(written.join(''))?.[2];

    expect(first).toEqual(expect.any(String));
    expect(second).toEqual(expect.any(String));
    expect(first).not.toBe(second);
  });

  it('ends output without a trailing newline before the closing lines', async () => {
    const runner = createCliRunner({
      command: 'node cli.cjs no-newline',
      cwd: dir,
      write,
    });

    await runner.publish({
      flows: undefined,
      reportFile: path.join(dir, 'report.json'),
    });

    expect(TOKEN_FRAME.exec(written.join(''))?.[3]).toBe('done\n');
  });

  it('writes a character split across two chunks whole', async () => {
    const runner = createCliRunner({
      command: 'node cli.cjs split-character',
      cwd: dir,
      write,
    });

    const result = await runner.publish({
      flows: undefined,
      reportFile: path.join(dir, 'report.json'),
    });

    expect(TOKEN_FRAME.exec(written.join(''))?.[3]).toBe('é\n');
    expect(written.join('')).not.toContain('\uFFFD');
    expect(result.output).toBe('é\n');
  });

  it('closes the frame of a publish that cannot be started', async () => {
    const runner = createCliRunner({
      command: './does-not-exist',
      cwd: dir,
      write,
    });

    const result = await runner.publish({
      flows: undefined,
      reportFile: path.join(dir, 'report.json'),
    });

    const frame = TOKEN_FRAME.exec(written.join(''));
    expect(frame?.[1]).toBe('versionflow publish');
    expect(frame?.[3]).toContain('does-not-exist');
    expect(result.exitCode).not.toBe(0);
  });

  it('frames the output of a failed version', async () => {
    const runner = createCliRunner({
      command: 'node cli.cjs version-fails',
      cwd: dir,
      write,
    });

    await runner.version({ flows: undefined });

    const frame = TOKEN_FRAME.exec(written.join(''));
    expect(frame?.[1]).toBe('versionflow version');
    expect(frame?.[3]).toBe('No config file.\n');
  });

  it('writes nothing for a version that succeeds', async () => {
    const runner = createCliRunner({
      command: 'node cli.cjs version-ok',
      cwd: dir,
      write,
    });

    await runner.version({ flows: undefined });

    expect(written).toStrictEqual([]);
  });
});
