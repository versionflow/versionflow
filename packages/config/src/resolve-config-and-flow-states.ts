import type { FlowState, VersionflowConfig } from './domain/schemas/index.js';
import {
  getConfigAbsolutePath,
  getFlowStateAbsolutePath,
} from './domain/paths/index.js';
import { parseConfig, parseFlowState } from './domain/validation/index.js';
import { fileExists, readTextFile } from './effects/fs/index.js';
import type { CommonProblem } from './domain/validation/index.js';
import path from 'node:path';

export async function resolveConfigAndFlowStates(
  workspaceRoot: string,
): Promise<
  | {
      problems: {
        config: CommonProblem[];
        flowStates: Record<string, CommonProblem[]>;
      };
    }
  | { config: VersionflowConfig; flowStates: Record<string, FlowState> }
> {
  const configAbsolutePath = getConfigAbsolutePath(workspaceRoot);

  if (!(await fileExists(configAbsolutePath))) {
    return {
      problems: {
        config: [
          {
            message: `Configuration file not found at ${path.relative(workspaceRoot, configAbsolutePath)}`,
          },
        ],
        flowStates: {},
      },
    };
  }

  const parsedConfig = parseConfig(await readTextFile(configAbsolutePath));

  if ('problems' in parsedConfig) {
    return { problems: { config: parsedConfig.problems, flowStates: {} } };
  }

  const { config } = parsedConfig;
  const flowStates = Object.create(null) as Record<string, FlowState>;
  const flowStateProblems: Record<string, CommonProblem[]> = {};

  for (const [flowName, flowConfig] of Object.entries(config.releaseFlows)) {
    if (flowConfig.type !== 'prerelease') {
      continue;
    }

    const stateFileAbsolutePath = getFlowStateAbsolutePath(
      workspaceRoot,
      flowName,
    );

    if (!(await fileExists(stateFileAbsolutePath))) {
      continue;
    }

    const parsedState = parseFlowState(
      await readTextFile(stateFileAbsolutePath),
    );

    if ('problems' in parsedState) {
      flowStateProblems[stateFileAbsolutePath] = parsedState.problems;
    } else {
      flowStates[flowName] = parsedState.flowState;
    }
  }

  if (Object.keys(flowStateProblems).length > 0) {
    return { problems: { config: [], flowStates: flowStateProblems } };
  }

  return { config, flowStates };
}
