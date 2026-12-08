/* eslint-disable */
// Import rules for the architecture described in ARCHITECTURE.md.
// Layer patterns are deliberately not anchored at the start of the path, so they also
// match the fixture tree under scripts/architecture/fixtures/packages/<pkg>/src/.
const SRC = 'packages/(cli|config|action)/src/';
const MOD = `${SRC}(domain|effects|workflows)/[^/]+/`;
// The importing file's own src/: $1 is the package captured by SRC in `from.path`. The allow-list
// rules use it so a known kind means a known kind of the same package; another package is
// reached only through its name, which resolves to its dist/.
const OWN = 'packages/$1/src/';
// Workspace folders sit at the repo root, or at the root of the fixture tree.
const WS = '^(scripts/architecture/fixtures/)?';
const E2E_PLAYGROUND_COMMENT =
  'e2e and playground share machinery through tools/test-fixtures, never by importing each other. Move the shared piece into tools/test-fixtures. See ARCHITECTURE.md#workspaces.';

/** @type {import('dependency-cruiser').IConfiguration} */
module.exports = {
  forbidden: [
    {
      name: 'no-circular',
      severity: 'error',
      comment:
        'Import cycle. Break it by moving the shared piece into a lower layer: a type or constant goes to shared/, a function to the module that owns it. Never import a parent index.ts from inside its own folder. See ARCHITECTURE.md#modules.',
      from: {},
      to: { circular: true },
    },
    {
      name: 'not-to-unresolvable',
      severity: 'error',
      comment:
        'The import does not resolve to a file. Fix the path (relative imports need the .js extension) or the package name. See ARCHITECTURE.md#enforcement.',
      from: {},
      to: { couldNotResolve: true },
    },
    {
      name: 'domain-is-pure',
      severity: 'error',
      comment:
        'Domain modules (and test-support/, which holds shared test data and helpers) import only domain, shared/ and test-support/: no effects, workflows, commands, prompts, src/index.ts or other src/ root files. Read the data in the command (or a workflow, or the test) through an effect module and pass it in as an argument. See ARCHITECTURE.md#module-kinds.',
      // An allow-list: anything in src/ outside the listed kinds is forbidden, so src/index.ts, the
      // config package's root files and unknown locations are caught too. test-support/ holds shared
      // test data and helpers, may use side-effect APIs like test files, and is importable only from
      // __tests__ (test-support-only-from-tests keeps it out of production domain code).
      from: { path: `${SRC}(domain|test-support)/` },
      to: { path: SRC, pathNot: `${OWN}(domain|shared|test-support)/` },
    },
    {
      name: 'effects-are-leaf',
      severity: 'error',
      comment:
        'Effect modules import only other effect modules and shared/: no domain, workflows, commands, prompts, src/index.ts or other src/ root files. They wrap one kind of outside-world access and make no domain decisions. Move the decision to a domain module and have the command (or a workflow) call both. See ARCHITECTURE.md#module-kinds.',
      // An allow-list, like domain-is-pure. test-support/ is allowed here for effect tests;
      // test-support-only-from-tests keeps it out of production code.
      from: { path: `${SRC}effects/` },
      to: { path: SRC, pathNot: `${OWN}(effects|shared|test-support)/` },
    },
    {
      name: 'workflows-import-known-kinds',
      severity: 'error',
      comment:
        'Workflows import only domain, effects, shared/ and other workflows. They return outcomes to the command and do not reach up into commands, prompts or src/index.ts: pass what you need in as arguments and let the command do the prompting and reporting. See ARCHITECTURE.md#workflows.',
      // test-support/ is allowed here for workflow tests; test-support-only-from-tests keeps it out of production code.
      from: { path: `${SRC}workflows/` },
      to: {
        path: SRC,
        pathNot: `${OWN}(domain|effects|workflows|shared|test-support)/`,
      },
    },
    {
      name: 'commands-import-known-kinds',
      severity: 'error',
      comment:
        'Commands import only their own files, prompts, workflows, domain, effects and shared/. src/index.ts registers the commands; a command never imports it. See ARCHITECTURE.md#module-kinds.',
      from: { path: `${SRC}commands/` },
      to: {
        path: SRC,
        pathNot: `${OWN}(commands|prompts|workflows|domain|effects|shared|test-support)/`,
      },
    },
    {
      name: 'shared-is-leaf',
      severity: 'error',
      comment:
        'shared/ holds only types and constants used by more than one module and imports nothing in src/ outside shared/ (external packages are fine). Move the code that needs them into the module that uses it, or move the shared piece out of the dependency. See ARCHITECTURE.md#module-kinds.',
      // An allow-list: only shared/ itself.
      from: { path: `${SRC}shared/` },
      to: { path: SRC, pathNot: `${OWN}shared/` },
    },
    {
      name: 'only-commands-and-workflows-import-workflows',
      severity: 'error',
      comment:
        'Only commands and other workflows import a workflow, through its index.ts. Domain, effects, shared/, prompts, test-support/ and src/index.ts do not: call the workflow from the command and pass its outcome down as data. See ARCHITECTURE.md#workflows.',
      from: { path: SRC, pathNot: `${SRC}(commands|workflows)/` },
      to: { path: `${SRC}workflows/` },
    },
    {
      // Groups: 1 package, 2 kind, 3 module name.
      name: 'module-entry-only',
      severity: 'error',
      comment:
        "A module's index.ts is its whole public interface. Import the other module through its index.ts; if the symbol you need is not exported there, export it from that index.ts (one export per file, only index.ts re-exports). See ARCHITECTURE.md#modules.",
      from: { path: `${SRC}(domain|effects|workflows)/([^/]+)/` },
      to: {
        path: MOD,
        pathNot: [`packages/$1/src/$2/$3/`, `${MOD}index\\.ts$`],
      },
    },
    {
      name: 'module-entry-only-from-outside',
      severity: 'error',
      comment:
        "Code outside domain/, effects/ and workflows/ may import a module only through its index.ts. Import '<module>/index.js', or export what you need from that index.ts. See ARCHITECTURE.md#modules.",
      from: { pathNot: `${SRC}(domain|effects|workflows)/` },
      to: { path: MOD, pathNot: `${MOD}index\\.ts$` },
    },
    {
      // Groups: 1 package, 2 command name.
      name: 'no-command-to-command',
      severity: 'error',
      comment:
        'Commands do not import other commands. Move the logic the two commands share into a domain module, or into a workflow if it must act (and list the workflow in ARCHITECTURE.md). See ARCHITECTURE.md#module-kinds.',
      // commands/__tests__/ holds tests that exercise every command; it is not a command.
      from: {
        path: `${SRC}commands/([^/]+)/`,
        pathNot: `${SRC}commands/__tests__/`,
      },
      to: { path: `${SRC}commands/`, pathNot: `commands/$2/` },
    },
    {
      name: 'prompts-are-command-side',
      severity: 'error',
      comment:
        'Only commands (and files under prompts/) import prompts. Prompt in the command and pass the answers down as arguments. See ARCHITECTURE.md#side-effects.',
      from: { path: SRC, pathNot: `${SRC}(commands|prompts)/` },
      to: { path: [`${SRC}prompts/`, `${SRC}commands/[^/]+/prompts/`] },
    },
    {
      name: 'prompts-below-commands',
      severity: 'error',
      comment:
        'Shared prompts in src/prompts/ import only other prompts, domain, effects and shared/: no command, workflow, src/index.ts or unknown location. Move what the prompt needs into shared/, a domain module or the prompt itself, or pass it in as an argument. See ARCHITECTURE.md#module-kinds.',
      // An allow-list. test-support/ is allowed here for prompt tests; test-support-only-from-tests
      // keeps it out of production code. Workflows are also caught by only-commands-and-workflows-import-workflows.
      from: { path: `${SRC}prompts/` },
      to: {
        path: SRC,
        pathNot: `${OWN}(prompts|domain|effects|shared|test-support)/`,
      },
    },
    {
      name: 'test-support-only-from-tests',
      severity: 'error',
      comment:
        'test-support/ holds test data shared by the tests of more than one module; only files under __tests__/ may import it. Move what production code needs into the module that uses it. See ARCHITECTURE.md#adding-code.',
      from: { path: SRC, pathNot: ['/__tests__/', `${SRC}test-support/`] },
      to: { path: `${SRC}test-support/` },
    },
    {
      name: 'tests-are-not-imported',
      severity: 'error',
      comment:
        'Only files under __tests__/ may import a file under __tests__/. Production code and test-support/ never import a test file or test helper: move what both need into the module that owns it, or into src/test-support/ if tests of more than one module share it. See ARCHITECTURE.md#adding-code.',
      from: { path: SRC, pathNot: '/__tests__/' },
      to: { path: '(^|/)__tests__/' },
    },
    {
      name: 'packages-not-to-tooling',
      severity: 'error',
      comment:
        'Shippable packages never import tools/, e2e, playground or website. Import from another package by its name. See ARCHITECTURE.md#workspaces.',
      from: { path: `${WS}packages/` },
      to: { path: `${WS}(tools|e2e|playground|website)/` },
    },
    {
      name: 'e2e-playground-independent',
      severity: 'error',
      comment: E2E_PLAYGROUND_COMMENT,
      from: { path: `${WS}e2e/` },
      to: { path: `${WS}playground/` },
    },
    {
      name: 'e2e-playground-independent',
      severity: 'error',
      comment: E2E_PLAYGROUND_COMMENT,
      from: { path: `${WS}playground/` },
      to: { path: `${WS}e2e/` },
    },
  ],
  options: {
    tsPreCompilationDeps: true,
    // dist/ is recorded but not traversed: a workspace package imported by name resolves
    // into its dist/, and the workspace rules must see that edge.
    doNotFollow: { path: ['node_modules', '(^|/)dist/'] },
    enhancedResolveOptions: {
      exportsFields: ['exports'],
      conditionNames: ['import', 'require', 'node', 'default'],
    },
    exclude: { path: '(^|/)(node_modules|\\.playground|\\.vitepress)/' },
  },
};
