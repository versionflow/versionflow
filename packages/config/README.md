# @versionflow/config

Config and flow-state parsing and validation for [VersionFlow](https://versionflow.github.io/versionflow/).

This package reads and validates `.versionflow/config.json` and the per-flow state files. `@versionflow/cli` uses it. Other tools can use it to read the same files.

## Install

```bash
npm install @versionflow/config
```

## Usage

The main export is `resolveConfigAndFlowStates(workspaceRoot)`. `workspaceRoot` must be an absolute path; the path helpers below return absolute paths only then. It reads and validates `<workspaceRoot>/.versionflow/config.json` and the state file of every prerelease flow. It returns either `{ config, flowStates }` or `{ problems: { config, flowStates } }`; flow-state problems are keyed by the state file's absolute path.

```ts
import { resolveConfigAndFlowStates } from '@versionflow/config';

const result = await resolveConfigAndFlowStates(process.cwd());
```

The other exports:

- `validateConfig(rawConfig)`: validates an already-parsed config and returns its problems.
- `getConfigAbsolutePath(workspaceRoot)` and `getFlowStateAbsolutePath(workspaceRoot, flowName)`: where the files live.
- `getSnapshotTagProblem(tag)`: the problem with a snapshot dist-tag, if it has one.
- `buildConfigJsonSchema()`: the JSON Schema for `config.json`. `getConfigSchemaUrl()`: where this version's schema is published.
- The types `VersionflowConfig`, `ReleaseFlow`, `PrereleaseStage`, `VersionBumpType`, `ChangePreset`, `SnapshotConfig`, `FlowState`, `CommonProblem` and `ProblemLocation`.

The package exports no filesystem helpers. The workspace root is always an argument; nothing reads `process.cwd()`.

See the [config reference](https://versionflow.github.io/versionflow/reference/config) for every option.

## JSON Schema

The package ships `schema.json`, a JSON Schema for `.versionflow/config.json` generated from the validation schema at build time. Reference it from the config for editor completion and inline errors:

```json
{
  "$schema": "https://unpkg.com/@versionflow/config@<version>/schema.json"
}
```

It is also exported as `@versionflow/config/schema.json`. See [JSON Schema](https://versionflow.github.io/versionflow/reference/config#json-schema) for editor setup and what the schema does not check.
