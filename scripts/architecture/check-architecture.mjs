// Self-check for the architecture tooling. Run with `pnpm lint:arch` (needs `pnpm build` first).
//   1. Every rule in .dependency-cruiser.cjs has a fixture and fires on it (proves no path pattern is
//      a typo), the allowed fixtures raise nothing, every rule has severity error, the rules (name,
//      from and to) are exactly pinnedRules, and options.exclude and options.doNotFollow are exactly
//      pinnedOptions.
//   2. Every top-level entry of a package's src/ is a known location, and module folders are well-formed.
//   3. ARCHITECTURE.md's module tables list exactly the module folders on disk and the allowed
//      top-level locations, and its Workflows list names exactly the workflow folders.
//   4. No source file in packages/*/src, tools/test-fixtures, e2e, playground or website has an inline
//      ESLint comment (they are inert under noInlineConfig).
//   5. Nothing under a package's src/ is dot-named (tools may skip those), a folder named dist or
//      node_modules (the import rules ignore those) or an eslint.config.* file (ESLint would use it for
//      the files below it), so no code escapes the checks.
//   6. dependency-cruiser still sees imports made by package name (needs `pnpm build` first).
//   7. Every non-test source file is a .ts file that ESLint does not ignore, and the config ESLint
//      resolves for it has noInlineConfig and, outside test-support/, the architecture rules at error
//      severity with every ban the guide requires there (pinned in requiredBans; selectors and the
//      node:* pattern group must match exactly).
//   8. Exports: only a module's index.ts re-exports (`export ... from`), and an index.ts other than
//      the CLI's entry point does nothing else. Parsed with the TypeScript compiler API.
//   9. Imports: no `type` specifier inside a value import (`import { type A, b }`); type imports are
//      their own `import type` statement. Tests included.
//  10. shared/: every file is used by production code of at least two modules, directly or through
//      another shared file.
//  11. File names: a file with one value export is named after it in kebab-case.
//  12. Order in a file: imports, local constants, local types, exports, local helper functions.
//  13. Tests: a test file sits in `__tests__/` next to the one source file it is named after, imports
//      no other file of that folder unless it mocks it, neither imports nor mocks its own module's
//      index.ts, and mocks only code that does effects. A support file in `__tests__/` exports one
//      value and is named after it.
// What each check rejects, and how to change a rule, is in scripts/architecture/README.md.
import { execFileSync } from 'node:child_process';
import {
  existsSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
  mkdtempSync,
} from 'node:fs';
import { builtinModules, createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isDeepStrictEqual } from 'node:util';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const fixturesDir = 'scripts/architecture/fixtures';
const allowedFiles = [
  'packages/cli/src/commands/one/ok.ts',
  'packages/cli/src/domain/beta/ok.ts',
  'packages/cli/src/workflows/run/ok.ts',
  'packages/cli/src/workflows/plan/ok.ts',
  'packages/cli/src/domain/beta/__tests__/ok.test.ts',
  'packages/cli/src/effects/disk/ok.ts',
  'packages/cli/src/prompts/ok.ts',
  'packages/config/src/domain/paths/ok.ts',
].map((file) => `${fixturesDir}/${file}`);

const packageLayouts = {
  'packages/cli/src': [
    'index.ts',
    'commands',
    'prompts',
    'workflows',
    'domain',
    'effects',
    'shared',
    'test-support',
  ],
  'packages/config/src': [
    'index.ts',
    'resolve-config-and-flow-states.ts',
    'get-config-schema-url.ts',
    '__tests__',
    'domain',
    'effects',
    'test-support',
  ],
  'packages/action/src': [
    'release-pr.ts',
    'publish.ts',
    'release.ts',
    'commands',
    'workflows',
    'domain',
    'effects',
    'shared',
    'test-support',
  ],
};
const moduleKinds = ['domain', 'effects', 'workflows'];

// Pattern pieces for the pins below, mirroring .dependency-cruiser.cjs.
const SRC = 'packages/(cli|config|action)/src/';
const OWN = 'packages/$1/src/';
const MOD = `${SRC}(domain|effects|workflows)/[^/]+/`;
const WS = '^(scripts/architecture/fixtures/)?';

/**
 * The dependency-cruiser rules scripts/architecture/README.md's Rules table lists, with each
 * rule's `from` and `to` exactly as .dependency-cruiser.cjs has them. Removing, renaming, adding or
 * reshaping a rule (widening an allow-list, adding a pathNot exception) means changing this list and
 * that table in the same change.
 */
const pinnedRules = [
  { name: 'no-circular', from: {}, to: { circular: true } },
  { name: 'not-to-unresolvable', from: {}, to: { couldNotResolve: true } },
  {
    name: 'domain-is-pure',
    from: { path: `${SRC}(domain|test-support)/` },
    to: { path: SRC, pathNot: `${OWN}(domain|shared|test-support)/` },
  },
  {
    name: 'effects-are-leaf',
    from: { path: `${SRC}effects/` },
    to: { path: SRC, pathNot: `${OWN}(effects|shared|test-support)/` },
  },
  {
    name: 'workflows-import-known-kinds',
    from: { path: `${SRC}workflows/` },
    to: {
      path: SRC,
      pathNot: `${OWN}(domain|effects|workflows|shared|test-support)/`,
    },
  },
  {
    name: 'commands-import-known-kinds',
    from: { path: `${SRC}commands/` },
    to: {
      path: SRC,
      pathNot: `${OWN}(commands|prompts|workflows|domain|effects|shared|test-support)/`,
    },
  },
  {
    name: 'shared-is-leaf',
    from: { path: `${SRC}shared/` },
    to: { path: SRC, pathNot: `${OWN}shared/` },
  },
  {
    name: 'only-commands-and-workflows-import-workflows',
    from: { path: SRC, pathNot: `${SRC}(commands|workflows)/` },
    to: { path: `${SRC}workflows/` },
  },
  {
    name: 'module-entry-only',
    from: { path: `${SRC}(domain|effects|workflows)/([^/]+)/` },
    to: { path: MOD, pathNot: ['packages/$1/src/$2/$3/', `${MOD}index\\.ts$`] },
  },
  {
    name: 'module-entry-only-from-outside',
    from: { pathNot: `${SRC}(domain|effects|workflows)/` },
    to: { path: MOD, pathNot: `${MOD}index\\.ts$` },
  },
  {
    name: 'no-command-to-command',
    from: {
      path: `${SRC}commands/([^/]+)/`,
      pathNot: `${SRC}commands/__tests__/`,
    },
    to: { path: `${SRC}commands/`, pathNot: 'commands/$2/' },
  },
  {
    name: 'prompts-are-command-side',
    from: { path: SRC, pathNot: `${SRC}(commands|prompts)/` },
    to: { path: [`${SRC}prompts/`, `${SRC}commands/[^/]+/prompts/`] },
  },
  {
    name: 'prompts-below-commands',
    from: { path: `${SRC}prompts/` },
    to: {
      path: SRC,
      pathNot: `${OWN}(prompts|domain|effects|shared|test-support)/`,
    },
  },
  {
    name: 'test-support-only-from-tests',
    from: { path: SRC, pathNot: ['/__tests__/', `${SRC}test-support/`] },
    to: { path: `${SRC}test-support/` },
  },
  {
    name: 'tests-are-not-imported',
    from: { path: SRC, pathNot: '/__tests__/' },
    to: { path: '(^|/)__tests__/' },
  },
  {
    name: 'packages-not-to-tooling',
    from: { path: `${WS}packages/` },
    to: { path: `${WS}(tools|e2e|playground|website)/` },
  },
  {
    name: 'e2e-playground-independent',
    from: { path: `${WS}e2e/` },
    to: { path: `${WS}playground/` },
  },
  {
    name: 'e2e-playground-independent',
    from: { path: `${WS}playground/` },
    to: { path: `${WS}e2e/` },
  },
];
const pinnedRuleNames = [...new Set(pinnedRules.map((rule) => rule.name))];

/**
 * The cruise options that decide which files the rules see, as .dependency-cruiser.cjs has them.
 * A path added to `exclude` hides files from every import rule.
 */
const pinnedOptions = {
  doNotFollow: { path: ['node_modules', '(^|/)dist/'] },
  exclude: { path: '(^|/)(node_modules|\\.playground|\\.vitepress)/' },
};
const sharedFolders = ['types', 'constants'];

const architectureRules = [
  'no-restricted-imports',
  'no-restricted-globals',
  'no-restricted-syntax',
];

/** Directory entries, without .DS_Store. Every other dot-named entry is kept so the checks can flag it. */
function readDir(dir) {
  const absolute = join(root, dir);
  if (!existsSync(absolute)) return [];
  return readdirSync(absolute, { withFileTypes: true }).filter(
    (entry) => entry.name !== '.DS_Store',
  );
}

/** Every file under `dir`, recursively. Nothing is skipped: checkNoHiddenEntries flags what tools would. */
function listFiles(dir) {
  return readDir(dir).flatMap((entry) => {
    const path = `${dir}/${entry.name}`;
    return entry.isDirectory() ? listFiles(path) : [path];
  });
}

function readExpectations() {
  const expectations = [];
  for (const file of listFiles(fixturesDir)) {
    const text = readFileSync(join(root, file), 'utf8');
    for (const match of text.matchAll(/\/\/ expect: ([\w-]+)/g)) {
      expectations.push({ file, rule: match[1] });
    }
  }
  return expectations;
}

function runDepcruise() {
  const output = execFileSync(
    join(root, 'node_modules/.bin/depcruise'),
    [
      '--config',
      '.dependency-cruiser.cjs',
      '--output-type',
      'json',
      fixturesDir,
    ],
    { cwd: root, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 },
  );
  return JSON.parse(output).summary.violations;
}

function checkRulesFire() {
  const failures = [];
  let violations;
  try {
    violations = runDepcruise();
  } catch (error) {
    // depcruise exits non-zero when it finds error-severity violations; its JSON is still on stdout.
    if (typeof error.stdout === 'string' && error.stdout.length > 0) {
      violations = JSON.parse(error.stdout).summary.violations;
    } else {
      return [`depcruise failed to run: ${error.message}`];
    }
  }
  const fired = new Set(violations.map((v) => `${v.from}|${v.rule.name}`));
  const expectations = readExpectations();

  for (const { file, rule } of expectations) {
    if (!fired.has(`${file}|${rule}`)) {
      failures.push(`rule ${rule} did not fire on ${file}`);
    }
  }

  const configured = createRequire(import.meta.url)(
    join(root, '.dependency-cruiser.cjs'),
  );
  const covered = new Set(expectations.map((e) => e.rule));
  const ruleNames = new Set(configured.forbidden.map((rule) => rule.name));
  for (const name of ruleNames) {
    if (!covered.has(name)) failures.push(`rule ${name} has no fixture`);
  }
  for (const rule of configured.forbidden) {
    if (rule.severity !== 'error') {
      failures.push(
        `rule ${rule.name} has severity ${String(rule.severity)}; every rule in .dependency-cruiser.cjs must be 'error', or a violation does not fail pnpm lint:deps. See ARCHITECTURE.md#enforcement.`,
      );
    }
  }
  for (const name of pinnedRuleNames) {
    if (!ruleNames.has(name)) {
      failures.push(
        `rule ${name} is missing from .dependency-cruiser.cjs. If removing it is intended, update pinnedRules in scripts/architecture/check-architecture.mjs and the Rules table in scripts/architecture/README.md together. See ARCHITECTURE.md#enforcement.`,
      );
    }
  }
  for (const name of ruleNames) {
    if (!pinnedRuleNames.includes(name)) {
      failures.push(
        `rule ${name} is not in pinnedRules. Add it to pinnedRules in scripts/architecture/check-architecture.mjs and to the Rules table in scripts/architecture/README.md together. See ARCHITECTURE.md#enforcement.`,
      );
    }
  }

  // Shapes: every configured rule matches a pin of the same name, and every pin a configured rule.
  const shape = (rule) => ({ name: rule.name, from: rule.from, to: rule.to });
  const pinFix =
    'If the change is intended, update pinnedRules in scripts/architecture/check-architecture.mjs and the Rules table in scripts/architecture/README.md together. See ARCHITECTURE.md#enforcement.';
  const shapes = configured.forbidden.map(shape);
  for (const rule of shapes) {
    if (
      pinnedRuleNames.includes(rule.name) &&
      !pinnedRules.some((pin) => isDeepStrictEqual(pin, rule))
    ) {
      failures.push(
        `rule ${rule.name} has from ${JSON.stringify(rule.from)}, to ${JSON.stringify(rule.to)}, which no pin matches. ${pinFix}`,
      );
    }
  }
  for (const pin of pinnedRules) {
    if (
      ruleNames.has(pin.name) &&
      !shapes.some((rule) => isDeepStrictEqual(pin, rule))
    ) {
      failures.push(
        `rule ${pin.name} with from ${JSON.stringify(pin.from)}, to ${JSON.stringify(pin.to)} is pinned but not in .dependency-cruiser.cjs. ${pinFix}`,
      );
    }
  }
  for (const [option, pinned] of Object.entries(pinnedOptions)) {
    const actual = configured.options?.[option];
    if (!isDeepStrictEqual(actual, pinned)) {
      failures.push(
        `options.${option} in .dependency-cruiser.cjs is ${JSON.stringify(actual)}, pinned as ${JSON.stringify(pinned)}; these options decide which files and edges the import rules see. If the change is intended, update pinnedOptions in scripts/architecture/check-architecture.mjs and the Rules table in scripts/architecture/README.md together.`,
      );
    }
  }

  for (const violation of violations) {
    if (allowedFiles.includes(violation.from)) {
      failures.push(
        `unexpected violation in ${violation.from}: ${violation.rule.name}`,
      );
    }
  }
  for (const file of allowedFiles) {
    if (!existsSync(join(root, file))) failures.push(`${file} is missing`);
  }
  return failures;
}

function checkLayout() {
  const failures = [];
  for (const [src, entries] of Object.entries(packageLayouts)) {
    for (const entry of readDir(src)) {
      if (!entries.includes(entry.name)) {
        failures.push(
          `${src}/${entry.name} is not a known location. New code goes in domain/, effects/, workflows/ or commands/. See ARCHITECTURE.md#adding-code.`,
        );
      }
    }
    for (const kind of moduleKinds) {
      for (const entry of readDir(`${src}/${kind}`)) {
        const path = `${src}/${kind}/${entry.name}`;
        if (!entry.isDirectory()) {
          failures.push(
            `${path} is a loose file. Every file under ${kind}/ belongs to a module folder with an index.ts. See ARCHITECTURE.md#module-kinds.`,
          );
        } else if (!existsSync(join(root, path, 'index.ts'))) {
          failures.push(
            `${path} has no index.ts. A module's index.ts is its public interface. See ARCHITECTURE.md#module-kinds.`,
          );
        }
      }
    }
    for (const entry of readDir(`${src}/shared`)) {
      if (!entry.isDirectory() || !sharedFolders.includes(entry.name)) {
        failures.push(
          `${src}/shared/${entry.name} is not allowed. shared/ holds only types/ and constants/. See ARCHITECTURE.md#module-kinds.`,
        );
      }
    }
  }
  return failures;
}

/** The lines of the `## <heading>` section of ARCHITECTURE.md, or undefined when it is missing. */
function guideSection(lines, heading) {
  const start = lines.indexOf(`## ${heading}`);
  if (start === -1) return undefined;
  const end = lines.findIndex((line, i) => i > start && line.startsWith('## '));
  return lines.slice(start + 1, end === -1 ? undefined : end);
}

/**
 * The paths each package's table under ARCHITECTURE.md's `## Modules` lists. A table is the run of
 * `|` lines after a line that is exactly `` `packages/<pkg>/src`: ``; its first two lines are the
 * header and separator. A row's paths are every backticked token in its first cell, without a
 * trailing `/` (`shared/types`, `commands/<name>`, `index.ts`). Returns failures when a table is
 * missing or a row has no path, so a reworded guide fails loudly instead of matching nothing.
 */
function readGuideModuleTables(lines) {
  const failures = [];
  const tables = {};
  const section = guideSection(lines, 'Modules');
  if (!section) {
    return {
      tables,
      failures: [
        'ARCHITECTURE.md has no "## Modules" heading; the module tables cannot be checked.',
      ],
    };
  }
  for (const src of Object.keys(packageLayouts)) {
    const intro = section.indexOf(`\`${src}\`:`);
    const rows = [];
    for (let i = intro + 1; intro !== -1 && i < section.length; i++) {
      if (section[i].startsWith('|')) rows.push(section[i]);
      else if (rows.length > 0 || section[i].trim() !== '') break;
    }
    if (rows.length < 3) {
      failures.push(
        `ARCHITECTURE.md#modules: no table found after a line \`${src}\`: (or it has no rows). Keep that line followed by the package's module table.`,
      );
      continue;
    }
    tables[src] = rows.slice(2).flatMap((row) => {
      const cell = row.split('|')[1] ?? '';
      const paths = [...cell.matchAll(/`([^`]+)`/g)].map((m) =>
        m[1].replace(/\/$/, ''),
      );
      if (paths.length === 0) {
        failures.push(
          `ARCHITECTURE.md#modules: the row "${row.trim()}" names no backticked path in its first cell.`,
        );
      }
      return paths;
    });
  }
  return { tables, failures };
}

/** The module tables and the Workflows list in ARCHITECTURE.md match the folders on disk. */
function checkGuideMatchesDisk() {
  const lines = readFileSync(join(root, 'ARCHITECTURE.md'), 'utf8').split('\n');
  const { tables, failures } = readGuideModuleTables(lines);
  for (const [src, paths] of Object.entries(tables)) {
    const listed = new Set(paths);
    for (const kind of moduleKinds) {
      for (const entry of readDir(`${src}/${kind}`)) {
        if (!entry.isDirectory()) continue;
        const module = `${kind}/${entry.name}`;
        if (!listed.has(module)) {
          failures.push(
            `${src}/${module} is not in the ${src} table of ARCHITECTURE.md#modules. Add a row for it${kind === 'workflows' ? ', and a line in ARCHITECTURE.md#workflows saying why it cannot decide then act' : ''}.`,
          );
        }
      }
    }
    for (const path of paths) {
      const [top, module, ...rest] = path.split('/');
      if (
        moduleKinds.includes(top) &&
        module !== undefined &&
        rest.length === 0 &&
        !existsSync(join(root, src, top, module))
      ) {
        failures.push(
          `ARCHITECTURE.md#modules lists ${src}/${path}, which does not exist. Remove the row${top === 'workflows' ? ' and its line in ARCHITECTURE.md#workflows' : ''}, or fix its path.`,
        );
      }
    }
    // The table's top-level entries are exactly the locations checkLayout allows.
    const tops = new Set(paths.map((path) => path.split('/')[0]));
    for (const entry of packageLayouts[src]) {
      if (!tops.has(entry)) {
        failures.push(
          `${src}/${entry} is an allowed location (packageLayouts in scripts/architecture/check-architecture.mjs) but has no row in the ${src} table of ARCHITECTURE.md#modules. Add the row, or remove the location from both.`,
        );
      }
    }
    for (const top of tops) {
      if (!packageLayouts[src].includes(top)) {
        failures.push(
          `ARCHITECTURE.md#modules lists ${src}/${top}, which is not an allowed location in packageLayouts (scripts/architecture/check-architecture.mjs). Remove the row, or allow the location in both.`,
        );
      }
    }
  }

  // Each workflow folder has a "- `<name>` — <why>" line under ## Workflows, and each line a folder.
  const section = guideSection(lines, 'Workflows');
  if (!section) {
    failures.push(
      'ARCHITECTURE.md has no "## Workflows" heading; the workflow list cannot be checked.',
    );
    return failures;
  }
  const bullets = section.flatMap((line) => {
    const match = /^- `([^`]+)` — /.exec(line);
    return match ? [match[1]] : [];
  });
  const onDisk = Object.keys(packageLayouts).flatMap((src) =>
    readDir(`${src}/workflows`)
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name),
  );
  for (const name of onDisk) {
    if (!bullets.includes(name)) {
      failures.push(
        `workflows/${name} has no "- \`${name}\` — <why>" line in ARCHITECTURE.md#workflows. Add one saying why it cannot decide in domain, then act in effects.`,
      );
    }
  }
  for (const name of bullets) {
    if (!onDisk.includes(name)) {
      failures.push(
        `ARCHITECTURE.md#workflows lists \`${name}\`, but there is no workflows/${name} folder. Remove the line, or fix its name.`,
      );
    }
  }
  return failures;
}

/** Entries under a package's src/ that tools skip or ignore, so code in them escapes the checks. */
function checkNoHiddenEntries() {
  const failures = [];
  const walk = (dir) => {
    for (const entry of readDir(dir)) {
      const path = `${dir}/${entry.name}`;
      if (entry.name.startsWith('.')) {
        failures.push(
          entry.isDirectory()
            ? `${path} is a dot-directory under src/. Tools may skip dot-directories, so code in it can escape the checks; rename it. See ARCHITECTURE.md#adding-code.`
            : `${path} is a dot-file under src/. Tools may skip dot-files, so code in it can escape the checks; rename it. See ARCHITECTURE.md#adding-code.`,
        );
      }
      if (/^eslint\.config\.[cm]?[jt]s$/.test(entry.name)) {
        failures.push(
          `${path} is an ESLint config file under src/. ESLint looks a config up from each file's directory, so it would replace the package's config, architecture rules included, for every file below it; delete it and change tools/eslint-config instead. See ARCHITECTURE.md#enforcement.`,
        );
      }
      if (!entry.isDirectory()) continue;
      if (entry.name === 'dist' || entry.name === 'node_modules') {
        failures.push(
          `${path}: a folder named dist or node_modules under src/ is ignored by the import rules; rename it. See ARCHITECTURE.md#adding-code.`,
        );
      }
      walk(path);
    }
  };
  for (const src of Object.keys(packageLayouts)) walk(src);
  return failures;
}

/**
 * Line comments ESLint reads as directives, and block comments it reads as directives or
 * inline configuration (`/* eslint rule: ... *\/`, `/* eslint-env x *\/`, `/* global x *\/`, `/* exported x *\/`).
 */
const inlineEslintComment = new RegExp(
  [
    String.raw`\/\/\s*eslint-(?:disable(?:-next-line|-line)?|enable)(?=\s|$)`,
    String.raw`\/\*\s*(?:eslint-(?:disable(?:-next-line|-line)?|enable|env)|eslint|globals?|exported)(?=\s|\*\/)`,
  ].join('|'),
  'gm',
);

/** The TypeScript sources of the workspaces outside packages/ that ESLint lints. */
function otherLintedSources() {
  const skipped = /(^|\/)(node_modules|dist|cache|\.playground)(\/|$)/;
  return ['tools/test-fixtures', 'e2e', 'playground', 'website']
    .flatMap((dir) => listFiles(dir))
    .filter((file) => /\.(ts|mts|cts)$/.test(file) && !skipped.test(file));
}

function checkNoInlineEslintComments() {
  const failures = [];
  const sources = [
    ...readDir('packages')
      .filter((entry) => entry.isDirectory())
      .flatMap((entry) => listFiles(`packages/${entry.name}/src`)),
    ...otherLintedSources(),
  ];
  for (const file of sources) {
    const text = readFileSync(join(root, file), 'utf8');
    for (const match of text.matchAll(inlineEslintComment)) {
      const line = text.slice(0, match.index).split('\n').length;
      failures.push(
        `${file}:${line} has an inline ESLint comment. Inline ESLint configuration has no effect (noInlineConfig); remove it and fix the code, or change the shared config. See ARCHITECTURE.md#enforcement.`,
      );
    }
  }
  return failures;
}

/** A rule's severity as ESLint resolves it (0, 1 or 2), or 0 when the rule is not set. */
function severity(config, rule) {
  const value = config?.rules?.[rule];
  const level = Array.isArray(value) ? value[0] : value;
  return { error: 2, warn: 1, off: 0 }[level] ?? level ?? 0;
}

/** Bare Node built-in names, without the `node:` prefix. */
const bareBuiltins = builtinModules.filter((name) => !name.startsWith('node:'));

/** Built-ins domain code may import (ARCHITECTURE.md#side-effects). */
const domainBuiltins = ['path', 'path/posix', 'path/win32'];

/** Built-ins code outside src/effects/ may import: domain's, plus util (not in domain). */
const nonEffectsBuiltins = [...domainBuiltins, 'util'];

/** Allowed everywhere under src/ except domain/. */
const outsideDomain = [/^src\/(?!domain\/)/];

/**
 * What ARCHITECTURE.md requires (the Side effects table, workflows that never log or exit, no
 * module-level let or var), pinned here rather than read from
 * tools/eslint-config so that a change to that config cannot also change what is expected.
 * `owners` are path prefixes (or patterns) relative to the package root where the API is allowed,
 * or prefixes starting with `packages/<name>/` that allow it in that package only;
 * everywhere else under src/ (outside tests and test-support/) the names, patterns, globals or
 * syntax selectors must be banned.
 */
const requiredBans = [
  {
    names: ['fs', 'node:fs', 'fs/promises', 'node:fs/promises'],
    owners: [
      'src/effects/fs/',
      'src/effects/workspace/',
      'src/effects/package-manager/',
    ],
  },
  {
    names: ['child_process', 'node:child_process'],
    owners: [
      'src/effects/package-manager/',
      'packages/action/src/effects/cli/',
    ],
  },
  {
    globals: ['fetch'],
    owners: [
      'src/effects/package-manager/',
      'packages/action/src/effects/github/',
    ],
  },
  { names: ['simple-git'], owners: ['src/effects/git/'] },
  {
    names: ['@manypkg/get-packages', 'package-manager-detector'],
    owners: ['src/effects/workspace/', 'src/effects/package-manager/'],
  },
  {
    names: ['inquirer-grouped-checkbox'],
    patterns: ['@inquirer/*'],
    owners: [
      'src/effects/terminal/',
      'src/prompts/',
      /^src\/commands\/[^/]+\/prompts\//,
    ],
  },
  {
    names: ['chalk'],
    patterns: ['chalk/*'],
    owners: ['src/domain/formatting/tokens.ts'],
  },
  {
    names: [
      'process',
      'node:process',
      'module',
      'node:module',
      'os',
      'node:os',
    ],
    globals: ['process'],
    owners: ['src/effects/process/'],
  },
  { globals: ['console', 'globalThis', 'global'], owners: [] },
  { selectors: ['ImportExpression'], owners: [] },
  {
    names: bareBuiltins.filter((name) => !nonEffectsBuiltins.includes(name)),
    // The whole group, exceptions included: an added '!node:http' must fail. Domain resolves the
    // same group; node:util is banned there by the util entry below.
    patternGroups: [['node:*', '!node:path', '!node:util']],
    owners: ['src/effects/'],
  },
  { names: ['util', 'node:util'], owners: outsideDomain },
  {
    named: [['@versionflow/config', 'resolveConfigAndFlowStates']],
    owners: ['src/effects/config/'],
  },
  // Domain purity: no clock, randomness, timers or packages that do I/O.
  {
    names: ['commander', 'execa', '@manypkg/tools'],
    named: [['@versionflow/config', 'getConfigSchemaUrl']],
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
    owners: outsideDomain,
  },
  // Workflows never log, write to the terminal or exit (ARCHITECTURE.md#workflows).
  {
    regexNamed: [
      [
        '(^|/)effects/terminal/index\\.js$',
        ['logger', 'exitOnCancelledPrompt'],
      ],
      [
        '(^|/)effects/process/index\\.js$',
        [
          'exitProcess',
          'setExitCode',
          'writeStdout',
          'writeStderr',
          'writeLine',
          'clearScreen',
        ],
      ],
    ],
    owners: [/^src\/(?!workflows\/)/],
  },
  // No module-level state: no top-level let or var, exported or not.
  {
    selectors: [
      "Program > VariableDeclaration[kind='let']",
      "Program > VariableDeclaration[kind='var']",
      "Program > ExportNamedDeclaration > VariableDeclaration[kind='let']",
      "Program > ExportNamedDeclaration > VariableDeclaration[kind='var']",
    ],
    owners: [],
  },
];

const under = (file, owners) =>
  owners.some((owner) =>
    typeof owner === 'string' ? file.startsWith(owner) : owner.test(file),
  );

/** The restrictions a resolved config applies, flattened. */
function restrictionsOf(config) {
  const imports = config?.rules?.['no-restricted-imports']?.[1] ?? {};
  const pathEntries = (imports.paths ?? []).map((entry) =>
    typeof entry === 'string' ? { name: entry } : entry,
  );
  const tail = (rule) =>
    Array.isArray(config?.rules?.[rule]) ? config.rules[rule].slice(1) : [];
  return {
    // Whole-module bans; entries limited to some import names are checked separately.
    names: pathEntries.filter((e) => !e.importNames).map((e) => e.name),
    named: pathEntries.filter((e) => e.importNames),
    patterns: (imports.patterns ?? []).flatMap((entry) =>
      typeof entry === 'string' ? [entry] : (entry.group ?? []),
    ),
    patternGroups: (imports.patterns ?? []).map((entry) =>
      typeof entry === 'string' ? [entry] : (entry.group ?? []),
    ),
    regexEntries: (imports.patterns ?? []).filter(
      (entry) => typeof entry === 'object' && typeof entry.regex === 'string',
    ),
    globals: tail('no-restricted-globals').map((e) =>
      typeof e === 'string' ? e : e.name,
    ),
    selectors: tail('no-restricted-syntax').map((e) =>
      typeof e === 'string' ? e : e.selector,
    ),
  };
}

/** What is missing from `found` for one required ban at `file`. */
function missingBans(ban, found) {
  return [
    ...(ban.names ?? []).filter((n) => !found.names.includes(n)),
    ...(ban.patterns ?? []).filter((p) => !found.patterns.includes(p)),
    ...(ban.globals ?? [])
      .filter((g) => !found.globals.includes(g))
      .map((g) => `global ${g}`),
    ...(ban.selectors ?? [])
      .filter((s) => !found.selectors.includes(s))
      .map((s) => `syntax ${s}`),
    // A group with the same first pattern must equal the expected group exactly.
    ...(ban.patternGroups ?? [])
      .filter(
        (group) =>
          !found.patternGroups.some((x) => isDeepStrictEqual(x, group)),
      )
      .map(
        (group) =>
          `exactly the pattern group ${JSON.stringify(group)} (found ${JSON.stringify(found.patternGroups.filter((x) => x.includes(group[0])))})`,
      ),
    ...(ban.named ?? [])
      .filter(
        ([name, importName]) =>
          !found.named.some(
            (e) => e.name === name && e.importNames.includes(importName),
          ),
      )
      .map(([name, importName]) => `${importName} from ${name}`),
    // A regex entry with exactly this regex must name every import.
    ...(ban.regexNamed ?? []).flatMap(([regex, importNames]) =>
      importNames
        .filter(
          (importName) =>
            !found.regexEntries.some(
              (e) =>
                e.regex === regex &&
                Array.isArray(e.importNames) &&
                e.importNames.includes(importName),
            ),
        )
        .map((importName) => `${importName} from /${regex}/`),
    ),
  ];
}

/** The ESLint config each real source file resolves to, checked against what its kind requires. */
async function checkEslintConfig() {
  const failures = [];
  const fix =
    'Find the block that changes it in tools/eslint-config/architecture.mjs or the eslint.config.mjs of the package. See ARCHITECTURE.md#enforcement.';
  for (const pkg of Object.keys(packageLayouts).map((src) => dirname(src))) {
    const cwd = join(root, pkg);
    const { ESLint } = createRequire(join(cwd, 'package.json'))('eslint');
    const eslint = new ESLint({ cwd });
    const files = listFiles(`${pkg}/src`)
      .map((path) => path.slice(pkg.length + 1))
      .filter((file) => !file.includes('/__tests__/'));
    for (const file of files) {
      const where = `${pkg}/${file}`;
      if (!/\.[cm]?ts$/.test(file)) {
        failures.push(
          `${where} is not a TypeScript file. The architecture rules apply to .ts files only; convert it or move it out of src/. See ARCHITECTURE.md#adding-code.`,
        );
        continue;
      }
      if (await eslint.isPathIgnored(join(cwd, file))) {
        failures.push(
          `${where} is ignored by ESLint, so no architecture rule applies to it. Remove the ignores entry that matches it. ${fix}`,
        );
        continue;
      }
      const config = await eslint.calculateConfigForFile(join(cwd, file));
      if (config?.linterOptions?.noInlineConfig !== true) {
        failures.push(
          `${where}: linterOptions.noInlineConfig is not true, so an inline ESLint comment can switch an architecture rule off. Set it in tools/eslint-config/architecture.mjs. See ARCHITECTURE.md#enforcement.`,
        );
      }
      // test-support/ may use side-effect APIs like the tests it serves; only noInlineConfig applies.
      if (file.startsWith('src/test-support/')) continue;
      const weak = architectureRules.filter(
        (rule) => severity(config, rule) !== 2,
      );
      if (weak.length > 0) {
        failures.push(
          `${where}: ${weak.map((rule) => `${rule} has severity ${severity(config, rule)}`).join(', ')}; expected 2 (error). ${fix}`,
        );
      }
      const found = restrictionsOf(config);
      const missing = requiredBans
        .filter((ban) => !under(file, ban.owners) && !under(where, ban.owners))
        .flatMap((ban) => missingBans(ban, found));
      if (missing.length > 0) {
        failures.push(
          `${where}: not banned, though ARCHITECTURE.md requires the ban here: ${missing.join(', ')}. ${fix}`,
        );
      }
      const duplicates = found.names.filter(
        (n, i) => found.names.indexOf(n) !== i,
      );
      if (duplicates.length > 0) {
        failures.push(
          `${where}: no-restricted-imports lists ${[...new Set(duplicates)].join(', ')} twice. Fix the groups in tools/eslint-config/architecture.mjs. See ARCHITECTURE.md#side-effects.`,
        );
      }
      if (
        file.startsWith('src/domain/') &&
        domainBuiltins.some((name) => found.names.includes(name))
      ) {
        failures.push(
          `${where}: path is banned in domain code, which may import it. Fix the built-in groups in tools/eslint-config/architecture.mjs. See ARCHITECTURE.md#side-effects.`,
        );
      }
    }
  }
  return failures;
}

/**
 * Proves the workspace rules still see imports made by package name. Those resolve into a
 * package's dist/, which only works while dist/ is in `doNotFollow` (recorded) and not in
 * `exclude` (dropped). The probe reuses the `to` of packages-not-to-tooling on the real e2e graph.
 */
function checkPackageNameEdges() {
  const configPath = join(root, '.dependency-cruiser.cjs');
  const configured = createRequire(import.meta.url)(configPath);
  const rule = configured.forbidden.find(
    (r) => r.name === 'packages-not-to-tooling',
  );
  if (!rule) return ['rule packages-not-to-tooling is missing from the config'];
  const probe = {
    extends: configPath,
    forbidden: [
      {
        name: 'probe-package-name-edge',
        severity: 'warn',
        from: { path: '^e2e/' },
        to: rule.to,
      },
    ],
  };
  const tempDir = mkdtempSync(join(tmpdir(), 'versionflow-arch-'));
  let violations = [];
  try {
    const probePath = join(tempDir, 'probe.depcruise.cjs');
    writeFileSync(probePath, `module.exports = ${JSON.stringify(probe)};\n`);
    const args = ['--config', probePath, '--output-type', 'json', 'e2e'];
    const run = { cwd: root, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 };
    let output;
    try {
      output = execFileSync(
        join(root, 'node_modules/.bin/depcruise'),
        args,
        run,
      );
    } catch (error) {
      if (typeof error.stdout !== 'string' || error.stdout.length === 0) {
        return [`depcruise failed to run: ${error.message}`];
      }
      output = error.stdout;
    }
    violations = JSON.parse(output).summary.violations;
  } finally {
    rmSync(tempDir, { recursive: true, force: true });
  }
  const seen = violations.some(
    (v) =>
      v.rule.name === 'probe-package-name-edge' &&
      v.to.startsWith('tools/test-fixtures/dist/'),
  );
  return seen
    ? []
    : [
        'No package-name import from e2e/ into tools/test-fixtures/dist/ was seen. Run pnpm build first; if it is built, keep dist/ in doNotFollow, not exclude, so the workspace rules see imports made by package name; if e2e/ no longer imports @versionflow/test-fixtures, point this probe at another package-name import. See ARCHITECTURE.md#workspaces.',
      ];
}

/** The CLI's entry point: an index.ts that wires commands up rather than re-exporting a module. */
const entryPoints = ['packages/cli/src/index.ts'];

/**
 * Only a module's index.ts re-exports, and an index.ts only re-exports: every statement in it is an
 * `export ... from`, with no import, declaration or local export. Any other file exports at most one
 * value (function, const, class, enum or default), plus any number of types. Parsed with the TypeScript compiler
 * API, so multi-line and type-only exports are read as TypeScript reads them.
 */
function checkExports() {
  const ts = createRequire(join(root, 'package.json'))('typescript');
  const failures = [];
  const files = Object.keys(packageLayouts)
    .flatMap((src) => listFiles(src))
    .filter(
      (file) =>
        file.endsWith('.ts') &&
        !file.includes('/__tests__/') &&
        !entryPoints.includes(file),
    );
  for (const file of files) {
    const source = ts.createSourceFile(
      file,
      readFileSync(join(root, file), 'utf8'),
      ts.ScriptTarget.Latest,
      true,
    );
    const lineOf = (node) =>
      source.getLineAndCharacterOfPosition(node.getStart(source)).line + 1;
    const isReexport = (statement) =>
      ts.isExportDeclaration(statement) &&
      statement.moduleSpecifier !== undefined;
    if (file.endsWith('/index.ts')) {
      for (const statement of source.statements) {
        if (!isReexport(statement)) {
          failures.push(
            `${file}:${lineOf(statement)}: an index.ts only re-exports (\`export { x } from './x.js'\`). Move this code into its own file and re-export it. See ARCHITECTURE.md#module-kinds.`,
          );
        }
      }
      continue;
    }
    const values = [];
    for (const statement of source.statements) {
      if (isReexport(statement)) {
        failures.push(
          `${file}:${lineOf(statement)}: only a module's index.ts re-exports. Import what this file needs, and re-export it from the module's index.ts. See ARCHITECTURE.md#module-kinds.`,
        );
      } else {
        values.push(...exportedValues(ts, statement));
      }
    }
    if (values.length > 1) {
      failures.push(
        `${file} exports ${values.length} values (${values.join(', ')}). A file exports at most one value (function, const, class or enum), plus any number of types; give each value its own file, named after it in kebab-case. See ARCHITECTURE.md#module-kinds.`,
      );
    }
  }
  return failures;
}

/** The value bindings (not types) a top-level statement exports, by name. */
function exportedValues(ts, statement) {
  if (ts.isExportAssignment(statement)) return ['default'];
  if (ts.isExportDeclaration(statement)) {
    // A local `export { a, b }`; `export type { ... }` and `type` elements export types only.
    if (statement.isTypeOnly || !statement.exportClause) return [];
    return ts.isNamedExports(statement.exportClause)
      ? statement.exportClause.elements
          .filter((element) => !element.isTypeOnly)
          .map((element) => element.name.text)
      : [];
  }
  const exported = (ts.getModifiers(statement) ?? []).some(
    (modifier) => modifier.kind === ts.SyntaxKind.ExportKeyword,
  );
  if (
    !exported ||
    ts.isInterfaceDeclaration(statement) ||
    ts.isTypeAliasDeclaration(statement)
  ) {
    return [];
  }
  if (ts.isVariableStatement(statement)) {
    return statement.declarationList.declarations.map((declaration) =>
      declaration.name.getText(),
    );
  }
  return [statement.name?.getText() ?? 'default'];
}

/** A parsed TypeScript source file. */
function parseSource(ts, file) {
  return ts.createSourceFile(
    file,
    readFileSync(join(root, file), 'utf8'),
    ts.ScriptTarget.Latest,
    true,
  );
}

/**
 * A type import is its own `import type` statement: no `type` specifier inside a value import.
 * consistent-type-imports requires `import type` for a statement that imports only types, but
 * accepts `import { type A, b }`.
 */
function checkImports() {
  const ts = createRequire(join(root, 'package.json'))('typescript');
  const failures = [];
  const files = Object.keys(packageLayouts)
    .flatMap((src) => listFiles(src))
    .filter((file) => file.endsWith('.ts'));
  for (const file of files) {
    const source = parseSource(ts, file);
    for (const statement of source.statements) {
      if (!ts.isImportDeclaration(statement)) continue;
      const clause = statement.importClause;
      const bindings = clause?.namedBindings;
      if (
        clause &&
        !clause.isTypeOnly &&
        bindings &&
        ts.isNamedImports(bindings) &&
        bindings.elements.some((element) => element.isTypeOnly)
      ) {
        const line =
          source.getLineAndCharacterOfPosition(statement.getStart(source))
            .line + 1;
        failures.push(
          `${file}:${line}: a value import has a \`type\` specifier. Move the types to their own \`import type { ... }\` statement. See ARCHITECTURE.md#module-kinds.`,
        );
      }
    }
  }
  return failures;
}

/** `registerInitCommand` and `SIGINT_EXIT_CODE` as file names: `register-init-command`, `sigint-exit-code`. */
function toKebabCase(name) {
  return name
    .replace(/([a-z0-9])([A-Z])/g, '$1-$2')
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1-$2')
    .replace(/_/g, '-')
    .toLowerCase();
}

/** Every source file outside `__tests__/` that is not an index.ts. */
function nonIndexSources() {
  return Object.keys(packageLayouts)
    .flatMap((src) => listFiles(src))
    .filter(
      (file) =>
        file.endsWith('.ts') &&
        !file.includes('/__tests__/') &&
        !file.endsWith('/index.ts'),
    );
}

/** A file with one value export is named after that value in kebab-case. Files that export only types are not checked. */
function checkFileNames() {
  const ts = createRequire(join(root, 'package.json'))('typescript');
  const failures = [];
  for (const file of nonIndexSources()) {
    const values = parseSource(ts, file).statements.flatMap((statement) =>
      exportedValues(ts, statement),
    );
    const [value] = values;
    if (values.length !== 1 || value === 'default') continue;
    const expected = `${toKebabCase(value)}.ts`;
    if (!file.endsWith(`/${expected}`)) {
      failures.push(
        `${file} exports ${value}. A file is named after its value export in kebab-case: rename it to ${expected}, and its test file to match. See ARCHITECTURE.md#module-kinds.`,
      );
    }
  }
  return failures;
}

const orderGroups = [
  'imports',
  'local constants',
  'local types',
  'exports',
  'local helper functions',
];

/** The position of a top-level statement's group in `orderGroups`. */
function orderGroup(ts, statement) {
  if (ts.isImportDeclaration(statement)) return 0;
  const exported =
    ts.isExportDeclaration(statement) ||
    ts.isExportAssignment(statement) ||
    (ts.getModifiers(statement) ?? []).some(
      (modifier) => modifier.kind === ts.SyntaxKind.ExportKeyword,
    );
  if (exported) return 3;
  if (
    ts.isInterfaceDeclaration(statement) ||
    ts.isTypeAliasDeclaration(statement)
  ) {
    return 2;
  }
  if (ts.isFunctionDeclaration(statement)) return 4;
  if (ts.isVariableStatement(statement)) {
    const isFunction = (initializer) =>
      initializer !== undefined &&
      (ts.isArrowFunction(initializer) || ts.isFunctionExpression(initializer));
    return statement.declarationList.declarations.every((declaration) =>
      isFunction(declaration.initializer),
    )
      ? 4
      : 1;
  }
  // A local class or enum is a value the exports are built from, like a constant.
  if (ts.isClassDeclaration(statement) || ts.isEnumDeclaration(statement)) {
    return 1;
  }
  // Any other statement runs at load, with the exports.
  return 3;
}

/**
 * A file reads top-down from what it needs to what it offers: imports, local constants, local
 * types, the exports, then the local helper functions the exports call.
 */
function checkOrder() {
  const ts = createRequire(join(root, 'package.json'))('typescript');
  const failures = [];
  for (const file of nonIndexSources()) {
    const source = parseSource(ts, file);
    let previous = 0;
    for (const statement of source.statements) {
      const group = orderGroup(ts, statement);
      if (group < previous) {
        const line =
          source.getLineAndCharacterOfPosition(statement.getStart(source))
            .line + 1;
        failures.push(
          `${file}:${line}: ${orderGroups[group]} come before ${orderGroups[previous]}. The order in a file is: ${orderGroups.join(', ')}. See ARCHITECTURE.md#module-kinds.`,
        );
        break;
      }
      previous = group;
    }
  }
  return failures;
}

/** Test files that cover a whole folder rather than one source file. Each needs a row in ARCHITECTURE.md. */
const testsWithoutOneSubject = [
  'packages/cli/src/commands/__tests__/help-examples.test.ts',
];

/** The relative specifiers of a file's `vi.mock` and `vi.doMock` calls, with their line numbers. */
function mockedSpecifiers(ts, source) {
  const found = [];
  const visit = (node) => {
    if (
      ts.isCallExpression(node) &&
      ts.isPropertyAccessExpression(node.expression) &&
      node.expression.expression.getText(source) === 'vi' &&
      ['mock', 'doMock'].includes(node.expression.name.text)
    ) {
      const [specifier] = node.arguments;
      const line =
        source.getLineAndCharacterOfPosition(node.getStart(source)).line + 1;
      if (specifier && ts.isStringLiteralLike(specifier)) {
        if (specifier.text.startsWith('.')) {
          found.push({ specifier: specifier.text, line });
        }
      } else {
        // `vi.mock(import('./x.js'))` and computed paths cannot be resolved here.
        found.push({ specifier: undefined, line });
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return found;
}

/** The files a file imports by relative path as values (not `import type`), resolved from the repo root. */
function relativeValueImports(ts, file, source) {
  return source.statements.flatMap((statement) => {
    const isImport = ts.isImportDeclaration(statement);
    if (!isImport && !ts.isExportDeclaration(statement)) return [];
    const typeOnly = isImport
      ? statement.importClause?.isTypeOnly === true
      : statement.isTypeOnly;
    const specifier = statement.moduleSpecifier?.text;
    if (typeOnly || !specifier?.startsWith('.')) return [];
    return [join(dirname(file), specifier.replace(/\.js$/, '.ts'))];
  });
}

const effectLocations =
  /\/src\/(effects|workflows|prompts)\/|\/src\/commands\/[^/]+\/prompts\//;

/**
 * Unit tests have one subject. A `<name>.test.ts` sits in `__tests__/` next to `<name>.ts`; it
 * imports no other file of that folder as a value unless it mocks it; it neither imports as a value
 * nor mocks its own module's index (an `index.ts` in the folder it tests or in a folder above it);
 * and it mocks only code that does effects: a file under effects/, workflows/ or a prompts folder,
 * or one that imports such a file, directly or not. Pure code runs for real. A file in `__tests__/`
 * that is not a test holds test data for that module: it exports one value and is named after it.
 */
function checkTests() {
  const ts = createRequire(join(root, 'package.json'))('typescript');
  const failures = [];
  const files = Object.keys(packageLayouts)
    .flatMap((src) => listFiles(src))
    .filter((file) => file.endsWith('.ts'));
  const sources = new Map(files.map((file) => [file, parseSource(ts, file)]));
  const reachesEffects = (file, seen = new Set()) => {
    if (seen.has(file) || !sources.has(file)) return false;
    seen.add(file);
    return (
      effectLocations.test(file) ||
      relativeValueImports(ts, file, sources.get(file)).some((imported) =>
        reachesEffects(imported, seen),
      )
    );
  };

  for (const [file, source] of sources) {
    const inTests = file.includes('/__tests__/');
    const isTest = file.endsWith('.test.ts');
    if (isTest && !/\/__tests__\/[^/]+$/.test(file)) {
      failures.push(
        `${file} is a test outside a __tests__/ folder. Put it in the __tests__/ folder next to the file it tests. See ARCHITECTURE.md#tests.`,
      );
      continue;
    }
    if (!inTests) continue;
    if (!isTest) {
      const values = source.statements.flatMap((statement) =>
        exportedValues(ts, statement),
      );
      const [value] = values;
      if (values.length !== 1 || !file.endsWith(`/${toKebabCase(value)}.ts`)) {
        failures.push(
          `${file} is a support file in __tests__/ that exports ${values.length === 1 ? value : `${values.length} values`}. It exports one value and is named after it in kebab-case. See ARCHITECTURE.md#tests.`,
        );
      }
      continue;
    }

    const folder = dirname(dirname(file));
    const subject = `${folder}/${file.slice(file.lastIndexOf('/') + 1, -'.test.ts'.length)}.ts`;
    const subjectSpecifier = `../${subject.slice(folder.length + 1, -'.ts'.length)}.js`;
    const isOwnIndex = (target) =>
      target.endsWith('/index.ts') &&
      `${folder}/`.startsWith(`${dirname(target)}/`);
    const mocks = mockedSpecifiers(ts, source);
    const mocked = new Set();
    for (const { specifier, line } of mocks) {
      if (specifier === undefined) {
        failures.push(
          `${file}:${line}: vi.mock takes the module path as a string literal, so the mocked file can be checked. See ARCHITECTURE.md#tests.`,
        );
        continue;
      }
      const target = join(dirname(file), specifier.replace(/\.js$/, '.ts'));
      mocked.add(target);
      if (isOwnIndex(target)) {
        failures.push(
          `${file}:${line}: mocks ${target}, its own module's index. The files of a module import each other directly, so this mock replaces nothing the subject uses: mock the file the subject imports instead (vi.mock('../<file>.js')). See ARCHITECTURE.md#tests.`,
        );
        continue;
      }
      if (sources.has(target) && !reachesEffects(target)) {
        failures.push(
          `${file}:${line}: mocks ${target}, which is pure code. Only code that does effects is mocked; let this run for real and give the test input that produces the outcome it needs. See ARCHITECTURE.md#tests.`,
        );
      }
    }
    if (testsWithoutOneSubject.includes(file)) continue;
    if (!sources.has(subject)) {
      failures.push(
        `${file} has no ${subject} to test. A test file is named after the one source file it tests; split it, or rename it. See ARCHITECTURE.md#tests.`,
      );
      continue;
    }
    for (const imported of relativeValueImports(ts, file, source)) {
      if (isOwnIndex(imported)) {
        failures.push(
          `${file} imports ${imported}, its own module's index. A test imports its subject from the subject's own file (${subjectSpecifier}), and nothing else of its module: use literal data instead of calling a neighbour. See ARCHITECTURE.md#tests.`,
        );
        continue;
      }
      if (
        imported.startsWith(`${folder}/`) &&
        imported !== subject &&
        !imported.includes('/__tests__/') &&
        !imported.includes('/test-support/') &&
        !imported.endsWith('/index.ts') &&
        !mocked.has(imported)
      ) {
        failures.push(
          `${file} imports ${imported}, a second file of the folder it tests. A test has one subject: use literal data instead of calling it, or move its tests to its own test file; import it only to mock it. See ARCHITECTURE.md#tests.`,
        );
      }
    }
  }
  return failures;
}

/** The part of src/ a production file belongs to: a module, a command, prompts/ or a root file. */
function ownerOf(src, file) {
  const [first, second] = file.slice(src.length + 1).split('/');
  return [...moduleKinds, 'commands'].includes(first)
    ? `${first}/${second}`
    : first;
}

/**
 * shared/ holds only what crosses module boundaries: every file in it is imported by production
 * code of at least two modules, directly or through another shared file. Tests do not count.
 */
function checkSharedUsage() {
  const ts = createRequire(join(root, 'package.json'))('typescript');
  const failures = [];
  for (const src of Object.keys(packageLayouts)) {
    const shared = `${src}/shared/`;
    const production = listFiles(src).filter(
      (file) =>
        file.endsWith('.ts') &&
        !file.includes('/__tests__/') &&
        !file.startsWith(`${src}/test-support/`),
    );
    /** shared file -> the files that import it */
    const importers = new Map(
      production.filter((file) => file.startsWith(shared)).map((f) => [f, []]),
    );
    if (importers.size === 0) continue;
    for (const file of production) {
      for (const statement of parseSource(ts, file).statements) {
        if (
          !ts.isImportDeclaration(statement) &&
          !ts.isExportDeclaration(statement)
        ) {
          continue;
        }
        const specifier = statement.moduleSpecifier?.text;
        if (!specifier?.startsWith('.')) continue;
        const target = join(dirname(file), specifier.replace(/\.js$/, '.ts'));
        importers.get(target)?.push(file);
      }
    }
    /** The modules that use a shared file, following imports made by other shared files. */
    const usersOf = (file, seen = new Set()) => {
      if (seen.has(file)) return new Set();
      seen.add(file);
      const users = new Set();
      for (const importer of importers.get(file) ?? []) {
        if (importer.startsWith(shared)) {
          for (const user of usersOf(importer, seen)) users.add(user);
        } else {
          users.add(ownerOf(src, importer));
        }
      }
      return users;
    };
    for (const file of importers.keys()) {
      const users = [...usersOf(file)];
      if (users.length < 2) {
        failures.push(
          `${file} is used by ${users.length === 0 ? 'no module' : `one module (${users[0]})`}. shared/ holds only what two or more modules use; move it into the module that owns it. See ARCHITECTURE.md#module-kinds.`,
        );
      }
    }
  }
  return failures;
}

async function main() {
  const failures = [
    ...checkRulesFire(),
    ...checkLayout(),
    ...checkGuideMatchesDisk(),
    ...checkNoInlineEslintComments(),
    ...checkNoHiddenEntries(),
    ...checkExports(),
    ...checkImports(),
    ...checkSharedUsage(),
    ...checkFileNames(),
    ...checkOrder(),
    ...checkTests(),
    ...checkPackageNameEdges(),
    ...(await checkEslintConfig()),
  ];
  for (const failure of failures) console.error(failure);
  process.exitCode = failures.length > 0 ? 1 : 0;
}

await main();
