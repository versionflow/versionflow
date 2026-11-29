import { access, chmod, mkdir, rm, writeFile } from 'node:fs/promises';

import type {
  FixtureSpec,
  PackageManagerName,
} from '@versionflow/test-fixtures/fixture';

import { CLI_ENTRY } from '@versionflow/test-fixtures/cli';
import { confirm } from '@inquirer/prompts';
import {
  buildFixture,
  packageManagerProfiles,
} from '@versionflow/test-fixtures/fixture';
import { deriveSpecFromRepo } from '../src/derive-spec.js';
import { PRESET_NAMES, PRESETS } from '../src/presets.js';
import { rebuildDecision } from '../src/rebuild-decision.js';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const PLAYGROUND_DIR = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../../.playground',
);

const REGISTRY_URL = 'http://127.0.0.1:4873/';

// Base for resolving a relative `--from` path. `process.cwd()` is useless
// here — this script always runs with its cwd set to `playground/`, so
// `--from .` would mean the playground package itself. pnpm sets `INIT_CWD`
// to the directory the *outermost* pnpm was invoked from, which is the repo
// root for `pnpm playground` and the user's own directory for a direct
// `pnpm --filter @versionflow/playground run playground`.
//
// It must not be routed through turbo: turbo re-runs this package's script
// via pnpm from inside `playground/`, which resets `INIT_CWD` to that
// directory and silently makes every relative `--from` wrong.
const INVOCATION_CWD = process.env['INIT_CWD'] ?? process.cwd();

type Args = {
  preset?: string;
  from?: string;
  noConfig: boolean;
  packageManager?: PackageManagerName;
  keep: boolean;
  yes: boolean;
};

// Derived from the registered profiles rather than listed by hand, so a new
// profile in `package-manager-profiles.ts` is picked up here automatically.
const SUPPORTED_PACKAGE_MANAGERS = Object.keys(
  packageManagerProfiles,
) as PackageManagerName[];

function isSupportedPackageManager(
  value: string | undefined,
): value is PackageManagerName {
  return (
    value !== undefined &&
    (SUPPORTED_PACKAGE_MANAGERS as string[]).includes(value)
  );
}

function parseArgs(argv: string[]): Args {
  const args: Args = {
    keep: false,
    noConfig: false,
    yes: false,
  };

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];

    if (arg === '--keep') {
      args.keep = true;
    } else if (arg === '--yes' || arg === '-y') {
      args.yes = true;
    } else if (arg === '--registry') {
      // Accepted and ignored: every playground is wired to the local registry.
      console.log(
        'Note: --registry is no longer needed — every playground is wired to the local registry.',
      );
    } else if (arg === '--no-config') {
      args.noConfig = true;
    } else if (arg === '--from') {
      index += 1;
      const value = argv[index];
      if (!value || value.startsWith('-')) {
        throw new Error('--from needs a path to a monorepo');
      }
      args.from = value;
    } else if (arg === '--package-manager') {
      index += 1;
      const value = argv[index];
      if (!isSupportedPackageManager(value)) {
        throw new Error(
          `--package-manager must be one of: ${SUPPORTED_PACKAGE_MANAGERS.join(', ')}`,
        );
      }
      args.packageManager = value;
    } else if (arg !== undefined && !arg.startsWith('-')) {
      args.preset = arg;
    } else if (arg !== undefined) {
      throw new Error(`Unknown option: ${arg}`);
    }
  }

  return args;
}

function resolveSpec(presetName: string | undefined): FixtureSpec {
  if (!presetName) {
    throw new Error(
      `No preset given. Available presets: ${PRESET_NAMES.join(', ')}`,
    );
  }

  const spec = PRESETS[presetName];

  if (!spec) {
    throw new Error(
      `Unknown preset "${presetName}". Available presets: ${PRESET_NAMES.join(', ')}`,
    );
  }

  return spec;
}

function describeSpec(spec: FixtureSpec): string[] {
  const lines = [`  packages: ${Object.keys(spec.packages).join(', ')}`];

  if (spec.flows) {
    lines.push(
      `  flows:    ${Object.entries(spec.flows)
        .map(([name, flow]) => `${name} (${flow.type})`)
        .join(', ')}`,
    );
  } else {
    lines.push('  flows:    none — run ./vf init to create a config');
  }

  lines.push(`  branch:   ${spec.branch}`);

  return lines;
}

async function directoryExists(dirPath: string): Promise<boolean> {
  try {
    await access(dirPath);
    return true;
  } catch {
    return false;
  }
}

async function confirmRebuild(args: Args): Promise<boolean> {
  const decision = rebuildDecision({
    playgroundExists: await directoryExists(PLAYGROUND_DIR),
    assumeYes: args.yes,
    interactive: process.stdin.isTTY,
  });

  if (decision.kind === 'proceed') {
    return true;
  }

  if (decision.kind === 'refuse') {
    throw new Error(decision.reason);
  }

  console.log('');
  console.log('.playground/ already exists.');
  console.log(
    args.keep
      ? '  --keep spares files you added yourself, but every file the spec owns'
      : '  Rebuilding replaces it entirely:',
  );
  console.log(
    '  — package.json versions, .versionflow/config.json, and the changesets',
  );
  console.log('  it ships — goes back to its baseline.');
  console.log('');

  return confirm({ message: 'Rebuild it?', default: false });
}

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2));
  const spec = args.from
    ? await deriveSpecFromRepo(path.resolve(INVOCATION_CWD, args.from), {
        includeConfig: !args.noConfig,
        packageManager: args.packageManager,
      })
    : resolveSpec(args.preset);

  if (!(await confirmRebuild(args))) {
    console.log('Left .playground/ untouched.');
    return;
  }

  if (!args.keep) {
    await rm(PLAYGROUND_DIR, { recursive: true, force: true });
  }

  await mkdir(PLAYGROUND_DIR, { recursive: true });

  // Always pointed at the playground registry. A playground built with
  // `--from` carries the scanned repo's real package names, so a `publish`
  // that fell through to npmjs.org would query — and, with the right
  // credentials, push — under names someone else owns. With this, publishing
  // without `pnpm playground:registry` running fails on a refused connection
  // instead.
  await buildFixture(
    // `vf` is written below, after the fixture's own git commit — but a
    // `--keep` rebuild would find the previous run's shim already there and
    // commit it.
    { ...spec, registryUrl: REGISTRY_URL, gitignore: ['vf'] },
    { dir: PLAYGROUND_DIR },
  );

  const shimPath = path.join(PLAYGROUND_DIR, 'vf');
  await writeFile(
    shimPath,
    `#!/bin/sh\nexec node "${CLI_ENTRY}" "$@"\n`,
    'utf-8',
  );
  await chmod(shimPath, 0o755);

  console.log('');
  console.log('Playground ready at .playground/');
  for (const line of describeSpec(spec)) {
    console.log(line);
  }
  console.log('');
  console.log('Next:');
  console.log('  cd .playground');
  if (!spec.flows) {
    console.log('  ./vf init        # create .versionflow/config.json');
  }
  console.log('  ./vf changeset   # describe a change');
  console.log('  ./vf version     # apply pending changesets');
  console.log('  ./vf publish     # needs pnpm playground:registry running');
  console.log('');
  console.log(
    'Then inspect: packages/*/package.json, packages/*/CHANGELOG.md,',
  );
  console.log('  .versionflow/<flow>/state.json');
  console.log('');
}

try {
  await main();
} catch (error) {
  // Ctrl-C at the confirmation prompt is a decision, not a failure.
  if (error instanceof Error && error.name === 'ExitPromptError') {
    console.log('Left .playground/ untouched.');
  } else {
    const message = error instanceof Error ? error.message : String(error);
    console.error(`Error: ${message}`);
    process.exitCode = 1;
  }
}
