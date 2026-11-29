import { describe, expect, test } from 'vitest';

import { Command } from 'commander';
import { readFileSync } from 'node:fs';
import { registerChangesetCommand } from '../changeset/register-changeset-command.js';
import { registerInitCommand } from '../init/register-init-command.js';
import { registerPublishCommand } from '../publish/register-publish-command.js';
import { registerPublishSnapshotCommand } from '../publish-snapshot/register-publish-snapshot-command.js';
import { registerStatusCommand } from '../status/register-status-command.js';
import { registerValidateCommand } from '../validate/register-validate-command.js';
import { registerVersionCommand } from '../version/register-version-command.js';

const REGISTRATIONS = [
  registerChangesetCommand,
  registerInitCommand,
  registerPublishCommand,
  registerPublishSnapshotCommand,
  registerVersionCommand,
  registerStatusCommand,
  registerValidateCommand,
];

function renderHelp(command: Command): string {
  let output = '';
  command.configureOutput({
    writeOut: (text) => (output += text),
  });
  command.outputHelp();

  return output;
}

describe('--help examples', () => {
  const program = new Command().name('versionflow');

  for (const register of REGISTRATIONS) {
    register(program);
  }

  // The entry point runs the CLI when it is imported, so its registrations
  // are read from its source.
  test('covers every command the entry point registers', () => {
    const entryPoint = readFileSync(
      new URL('../../index.ts', import.meta.url),
      'utf-8',
    );

    expect(
      new Set(entryPoint.match(/\bregister\w+Command(?=\(program\))/g)),
    ).toEqual(new Set(REGISTRATIONS.map((register) => register.name)));
  });

  describe.each(
    program.commands.map((command) => [command.name(), command] as const),
  )('%s', (_, command) => {
    const help = renderHelp(command);
    const exampleCommands = help
      .slice(help.indexOf('Examples:'))
      .split('\n')
      .map((line) => line.trim())
      .filter((line) => line.startsWith('$ '))
      .map((line) => line.slice(2));

    test('prints an Examples section after the options', () => {
      expect(help.indexOf('Options:')).toBeGreaterThan(-1);
      expect(help.indexOf('Examples:')).toBeGreaterThan(
        help.indexOf('Options:'),
      );
    });

    test('has at least one example', () => {
      expect(exampleCommands.length).toBeGreaterThan(0);
    });

    test('every example runs a registered command with options it accepts', () => {
      for (const example of exampleCommands) {
        const [binary, subcommand, ...args] = example.split(' ');
        const target = program.commands.find(
          (candidate) => candidate.name() === subcommand,
        );

        expect(binary, example).toBe('versionflow');
        expect(target?.parseOptions(args).unknown, example).toEqual([]);
      }
    });
  });
});
