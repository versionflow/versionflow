// Confines each side-effect API to the effect module that owns it, keeps Node built-ins in
// effects (path and util excepted), keeps the clock, randomness, timers and I/O packages
// out of domain code, keeps logging and exiting out of workflows and bans module-level `let` and
// `var`. See ARCHITECTURE.md#side-effects. The table below is the single source of truth: every
// rule block is generated from it.

import { builtinModules } from 'node:module';

const SRC = 'src/**/*.{ts,mts,cts}';
const TESTS = ['**/__tests__/**', 'src/test-support/**'];

/**
 * @typedef {object} ApiGroup
 * @property {string} label Name used in messages.
 * @property {string} owner Owner shown in messages (path under src/).
 * @property {string[]} paths Exact module specifiers.
 * @property {string[]} patterns Sub-path patterns (gitignore syntax; `!` excludes).
 * @property {{ regex: string, importNames: string[] }[]} [patternEntries] Specifiers matched by a regular expression (so relative paths match), restricted to some named imports.
 * @property {{ name: string, importNames?: string[], allowTypeImports?: boolean }[]} [pathEntries] Module specifiers restricted with options: only some named imports, or value imports only.
 * @property {string[]} [globals] Global variables restricted together with the imports.
 * @property {string[]} [selectors] AST selectors restricted with no-restricted-syntax.
 * @property {string[]} allowedIn Globs (relative to the package root) where the group is allowed; a glob ending in `/**` also allows every glob below it.
 * @property {Record<string, { owner: string, allowedIn: string[] }>} [packageOwners] By package directory name (`action` for packages/action): more globs where the group is allowed in that package only, and the owner its messages name there.
 * @property {string} [scope] Glob prefix (ending in `/**`) the group applies to; every file under src/ when omitted.
 * @property {boolean} [bareBuiltins] Also bans every bare Node built-in name (no `node:` prefix) that is not allowed or owned by another group.
 * @property {string} [hint] Message used instead of the generated one.
 */

/**
 * Bare built-in names that code outside src/effects/ may still import. Each one is named here
 * with the reason; domain code may import only the path ones (see the domain group below).
 */
const allowedBareBuiltins = [
  // Path arithmetic on strings; no I/O.
  'path',
  'path/posix',
  'path/win32',
  // commands/validate/build-validate-report.ts strips colour codes with stripVTControlCharacters.
  // Not in domain code: the domain group bans it there.
  'util',
];

/** @type {ApiGroup[]} */
const apiGroups = [
  {
    label: 'fs',
    owner: 'effects/fs',
    paths: ['fs', 'node:fs', 'fs/promises', 'node:fs/promises'],
    patterns: [],
    allowedIn: [
      'src/effects/fs/**',
      'src/effects/workspace/**',
      'src/effects/package-manager/**',
    ],
  },
  {
    label: 'child_process',
    owner: 'effects/package-manager',
    paths: ['child_process', 'node:child_process'],
    patterns: [],
    allowedIn: ['src/effects/package-manager/**'],
    packageOwners: {
      action: { owner: 'effects/cli', allowedIn: ['src/effects/cli/**'] },
    },
  },
  {
    label: 'fetch',
    owner: 'effects/package-manager',
    paths: [],
    patterns: [],
    globals: ['fetch'],
    allowedIn: ['src/effects/package-manager/**'],
    packageOwners: {
      action: { owner: 'effects/github', allowedIn: ['src/effects/github/**'] },
    },
  },
  {
    label: 'simple-git',
    owner: 'effects/git',
    paths: ['simple-git'],
    patterns: [],
    allowedIn: ['src/effects/git/**'],
  },
  {
    label: 'Workspace and package-manager discovery',
    owner: 'effects/workspace or src/effects/package-manager',
    paths: ['@manypkg/get-packages', 'package-manager-detector'],
    patterns: [],
    allowedIn: ['src/effects/workspace/**', 'src/effects/package-manager/**'],
  },
  {
    label: 'Prompt libraries',
    owner: 'effects/terminal',
    paths: ['inquirer-grouped-checkbox'],
    patterns: ['@inquirer/*'],
    allowedIn: [
      'src/effects/terminal/**',
      'src/prompts/**',
      'src/commands/*/prompts/**',
    ],
  },
  {
    label: 'chalk',
    owner: 'domain/formatting (tokens.ts)',
    paths: ['chalk'],
    patterns: ['chalk/*'],
    allowedIn: ['src/domain/formatting/tokens.ts'],
  },
  {
    label: 'process, module and os',
    owner: 'effects/process',
    paths: [
      'process',
      'node:process',
      'module',
      'node:module',
      'os',
      'node:os',
    ],
    patterns: [],
    globals: ['process'],
    allowedIn: ['src/effects/process/**'],
  },
  {
    label: 'console',
    owner: 'effects/terminal',
    paths: [],
    patterns: [],
    globals: ['console'],
    allowedIn: [],
    hint: 'console is a side-effect API. Use the logger from src/effects/terminal instead, and call it from a command or workflow. See ARCHITECTURE.md#side-effects.',
  },
  {
    label: 'globalThis and global',
    owner: 'effects',
    paths: [],
    patterns: [],
    globals: ['globalThis', 'global'],
    allowedIn: [],
    hint: 'globalThis and global reach side-effect APIs around the architecture checks. Import the API from the effect module that owns it instead. See ARCHITECTURE.md#side-effects.',
  },
  {
    label: 'Node built-ins outside effects',
    owner: 'effects',
    paths: [],
    patterns: ['node:*', '!node:path', '!node:util'],
    allowedIn: ['src/effects/**'],
    bareBuiltins: true,
    hint: 'Node built-ins belong to effect modules; outside src/effects/ only path and util may be imported (util not in domain code). Do the I/O in the effect module that owns it and pass the result in. See ARCHITECTURE.md#side-effects.',
  },
  {
    label: 'util in domain code',
    owner: 'effects',
    paths: ['util', 'node:util'],
    patterns: [],
    allowedIn: [],
    scope: 'src/domain/**',
    hint: 'Domain modules compute only; path is the one Node built-in they may import. Do the I/O in the effect module that owns it and pass the result in. See ARCHITECTURE.md#side-effects.',
  },
  {
    label: 'resolveConfigAndFlowStates',
    owner: 'effects/config',
    paths: [],
    // Reads the config and flow-state files.
    pathEntries: [
      {
        name: '@versionflow/config',
        importNames: ['resolveConfigAndFlowStates'],
      },
    ],
    patterns: [],
    allowedIn: ['src/effects/config/**'],
    hint: 'resolveConfigAndFlowStates reads files. Load config through loadConfig from src/effects/config in the command and pass it down. See ARCHITECTURE.md#side-effects.',
  },
  {
    label: 'Clock, randomness, timers and I/O packages in domain code',
    owner: 'effects',
    // commander: reads process.argv, writes help, exits.
    // execa: runs subprocesses.
    // The other I/O packages (simple-git, @manypkg/get-packages, package-manager-detector,
    // @inquirer/*, inquirer-grouped-checkbox, chalk) are banned in domain by their own groups.
    paths: ['commander', 'execa'],
    pathEntries: [
      // Its tool objects read the disk; domain may use its types only.
      { name: '@manypkg/tools', allowTypeImports: true },
      // Reads the package's own package.json for its version.
      { name: '@versionflow/config', importNames: ['getConfigSchemaUrl'] },
    ],
    patterns: [],
    globals: [
      'setTimeout',
      'setInterval',
      'setImmediate',
      'crypto',
      'performance',
    ],
    selectors: [
      "MemberExpression[object.name='Date'][property.name='now']",
      "NewExpression[callee.name='Date'][arguments.length=0]",
      "CallExpression[callee.name='Date']",
      "MemberExpression[object.name='Math'][property.name='random']",
    ],
    allowedIn: [],
    scope: 'src/domain/**',
    hint: 'Domain modules compute only: no clock, randomness, timers or packages that do I/O. Read the value in the command (or an effect) and pass it in as an argument. See ARCHITECTURE.md#side-effects.',
  },
  {
    label: 'Logging and exiting in workflows',
    owner: 'commands',
    paths: [],
    // Matched by regex so that the relative specifiers workflows use
    // (`../../effects/terminal/index.js`) match. Everything else these modules export
    // (getWorkspaceRoot, onProcessSignal, isExitPromptError, ...) stays allowed.
    patternEntries: [
      {
        regex: '(^|/)effects/terminal/index\\.js$',
        importNames: ['logger', 'exitOnCancelledPrompt'],
      },
      {
        regex: '(^|/)effects/process/index\\.js$',
        importNames: [
          'exitProcess',
          'setExitCode',
          'writeStdout',
          'writeStderr',
          'writeLine',
          'clearScreen',
        ],
      },
    ],
    patterns: [],
    allowedIn: [],
    scope: 'src/workflows/**',
    hint: 'Workflows do not log, write to the terminal or exit. Return the outcome (or reject) and let the command report it and set the exit code. See ARCHITECTURE.md#workflows.',
  },
  {
    label: 'Module-level let and var',
    owner: 'commands',
    paths: [],
    patterns: [],
    // Also inside `export` declarations. A mutated module-level `const` collection is not caught.
    selectors: [
      "Program > VariableDeclaration[kind='let']",
      "Program > VariableDeclaration[kind='var']",
      "Program > ExportNamedDeclaration > VariableDeclaration[kind='let']",
      "Program > ExportNamedDeclaration > VariableDeclaration[kind='var']",
    ],
    allowedIn: [],
    hint: 'No module-level state: a top-level let or var outlives the call that sets it. Keep the value inside a function and pass it as an argument. See ARCHITECTURE.md#side-effects.',
  },
];

// Bare names (`http`) reach the same modules as `node:http`, so the scoped groups ban them
// too. Names another group already owns keep that group's message and are listed once.
const ownedPaths = new Set(
  apiGroups.filter((g) => !g.bareBuiltins).flatMap((g) => g.paths),
);
for (const group of apiGroups) {
  if (!group.bareBuiltins) continue;
  group.paths = builtinModules.filter(
    (name) =>
      !name.startsWith('node:') &&
      !allowedBareBuiltins.includes(name) &&
      !ownedPaths.has(name),
  );
}

const dynamicImport = {
  selector: 'ImportExpression',
  message:
    'Dynamic import() bypasses the architecture checks. Use a static import. See ARCHITECTURE.md#side-effects.',
};

/** @param {ApiGroup} group @param {string} what */
function message(group, what) {
  return (
    group.hint ??
    `${what} is a side-effect API. Use src/${group.owner} instead, and call it from a command or workflow. See ARCHITECTURE.md#side-effects.`
  );
}

/** @param {ApiGroup[]} groups */
function restrictedImportsOption(groups) {
  return {
    paths: groups.flatMap((group) => [
      ...group.paths.map((name) => ({
        name,
        message: message(group, `'${name}'`),
      })),
      ...(group.pathEntries ?? []).map((entry) => ({
        ...entry,
        message: message(group, `'${entry.name}'`),
      })),
    ]),
    patterns: [
      ...groups
        .filter((group) => group.patterns.length > 0)
        .map((group) => ({
          group: group.patterns,
          message: message(group, `'${group.patterns.join("', '")}'`),
        })),
      ...groups.flatMap((group) =>
        (group.patternEntries ?? []).map((entry) => ({
          ...entry,
          message: message(group, entry.importNames.join(', ')),
        })),
      ),
    ],
  };
}

/** @param {ApiGroup[]} groups */
function restrictedGlobals(groups) {
  return groups.flatMap((group) =>
    (group.globals ?? []).map((name) => ({
      name,
      message: message(group, `The ${name} global`),
    })),
  );
}

/** @param {ApiGroup[]} groups */
function restrictedSyntax(groups) {
  return [
    dynamicImport,
    ...groups.flatMap((group) =>
      (group.selectors ?? []).map((selector) => ({
        selector,
        message: message(group, selector),
      })),
    ),
  ];
}

/**
 * Whether the group is allowed in files matched by `glob`: one of its allowedIn globs is `glob`
 * itself or a `/**` glob that `glob` lies under.
 * @param {ApiGroup} group @param {string} glob
 */
function allowedAt(group, glob) {
  return group.allowedIn.some(
    (allowed) =>
      allowed === glob ||
      (allowed.endsWith('/**') && glob.startsWith(allowed.slice(0, -2))),
  );
}

/** Path segments of a glob; a glob that covers another has fewer. @param {string} glob */
function depth(glob) {
  return glob.split('/').length;
}

/**
 * Whether files matched by `glob` lie inside the group's scope.
 * @param {ApiGroup} group @param {string} glob
 */
function appliesAt(group, glob) {
  return (
    group.scope === undefined ||
    glob.startsWith(group.scope.replace(/\*\*$/, ''))
  );
}

/**
 * @param {{ packageName?: string }} [options] `packageName` is the directory name of the package
 * under packages/; it adds the owners `packageOwners` grants that package.
 * @returns {import('eslint').Linter.Config[]}
 */
export function architectureEslintConfig({ packageName } = {}) {
  /** @type {ApiGroup[]} */
  const groups = apiGroups.map((group) => {
    const extra =
      packageName === undefined
        ? undefined
        : group.packageOwners?.[packageName];
    return extra
      ? {
          ...group,
          owner: extra.owner,
          allowedIn: [...group.allowedIn, ...extra.allowedIn],
        }
      : group;
  });
  // Flat config replaces a rule's options wholesale, so every block re-declares the
  // full list of groups that apply at its glob minus the ones it allows. An allowed glob inside
  // a scope still gets that scope's groups.
  const scopeGlobs = groups.flatMap((g) => (g.scope ? [g.scope] : []));
  const allowedGlobs = groups.flatMap((g) => g.allowedIn);
  // Later blocks win, so a glob comes after every glob that covers it (fewer segments first).
  const globs = [
    SRC,
    ...[...new Set([...scopeGlobs, ...allowedGlobs])]
      .filter((glob) => glob !== SRC)
      .sort((a, b) => depth(a) - depth(b)),
  ];

  const off = {
    'no-restricted-imports': 'off',
    'no-restricted-globals': 'off',
    'no-restricted-syntax': 'off',
  };

  return [
    { linterOptions: { noInlineConfig: true } },
    ...globs.map((glob) => {
      const restricted = groups.filter(
        (g) => appliesAt(g, glob) && !allowedAt(g, glob),
      );
      return {
        files: [glob],
        rules: {
          'no-restricted-imports': [
            'error',
            restrictedImportsOption(restricted),
          ],
          'no-restricted-globals': ['error', ...restrictedGlobals(restricted)],
          'no-restricted-syntax': ['error', ...restrictedSyntax(restricted)],
        },
      };
    }),
    { files: TESTS, rules: off },
  ];
}
