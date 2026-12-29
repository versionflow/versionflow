import { load } from 'js-yaml';
import { readFile } from 'node:fs/promises';
import path from 'node:path';

import { runInRunner } from './run-in-runner.js';

const EXPRESSION = /\$\{\{(.*?)\}\}/g;

type Definition = {
  inputs: Record<string, { default?: string }>;
  outputs: Record<string, unknown>;
  runs: {
    using: string;
    steps: { shell?: string; run?: string; env?: Record<string, string> }[];
  };
};

/**
 * Runs the composite action `<root>/<name>/action.yml` in `cwd` as a runner
 * would run its single step: each `${{ inputs.<x> }}` of the step's `env`
 * becomes the given input or the input's `default` (`${{ github.token }}`
 * becomes `''`), and the `run` line runs with `bash -c`, `GITHUB_ACTION_PATH`
 * set to `<root>/<name>` and the runner variables of `runAction`, with `env`
 * merged over them. Rejects an expression it does not know and an input the
 * definition does not declare. Resolves with the exit code, the outputs the
 * step wrote, everything it printed, and the names of the declared inputs and
 * outputs.
 */
export async function runActionDefinition(
  name: 'release-pr' | 'publish',
  input: {
    root: string;
    cwd: string;
    inputs: Record<string, string>;
    env: Record<string, string>;
    event?: unknown;
  },
): Promise<{
  exitCode: number;
  outputs: Record<string, string>;
  stdout: string;
  declaredInputs: string[];
  declaredOutputs: string[];
}> {
  const actionPath = path.join(input.root, name);
  const definition = load(
    await readFile(path.join(actionPath, 'action.yml'), 'utf8'),
  ) as Definition;
  const steps = definition.runs.steps;
  const [step] = steps;
  if (definition.runs.using !== 'composite' || steps.length !== 1 || !step) {
    throw new Error(`${name}: expected a composite action with one step`);
  }
  if (step.shell !== 'bash' || step.run === undefined) {
    throw new Error(`${name}: expected a \`run\` step with \`shell: bash\``);
  }
  const declaredInputs = Object.keys(definition.inputs);
  const undeclared = Object.keys(input.inputs).filter(
    (given) => !declaredInputs.includes(given),
  );
  if (undeclared.length > 0) {
    throw new Error(`${name}: undeclared inputs ${undeclared.join(', ')}`);
  }

  const inputValue = (inputName: string): string => {
    const given = input.inputs[inputName];
    if (given !== undefined) return given;
    const fallback = definition.inputs[inputName]?.default ?? '';
    return fallback.trim() === '${{ github.token }}'
      ? ''
      : resolve(fallback, () => undefined);
  };
  const stepEnv = Object.fromEntries(
    Object.entries(step.env ?? {}).map(([variable, value]) => [
      variable,
      resolve(value, (expression) => {
        const [, inputName] = /^inputs\.([a-z-]+)$/.exec(expression) ?? [];
        return inputName !== undefined && declaredInputs.includes(inputName)
          ? inputValue(inputName)
          : undefined;
      }),
    ]),
  );

  const result = await runInRunner({
    command: 'bash',
    args: ['-c', resolve(step.run, () => undefined)],
    cwd: input.cwd,
    event: input.event,
    env: { ...stepEnv, GITHUB_ACTION_PATH: actionPath, ...input.env },
  });
  return {
    ...result,
    declaredInputs,
    declaredOutputs: Object.keys(definition.outputs),
  };
}

/**
 * Replaces each `${{ <expression> }}` of `text` with what `evaluate` returns
 * for the trimmed expression; throws when it returns `undefined`.
 */
function resolve(
  text: string,
  evaluate: (expression: string) => string | undefined,
): string {
  return text.replaceAll(EXPRESSION, (_, expression: string) => {
    const value = evaluate(expression.trim());
    if (value === undefined) {
      throw new Error(`Unknown expression \${{${expression}}}`);
    }
    return value;
  });
}
