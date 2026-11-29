import type { CommonProblem } from './common-problem.js';
import type { VersionflowConfig } from '../schemas/index.js';
import { checkConfig } from './check-config.js';

export function parseConfig(
  configText: string,
): { problems: CommonProblem[] } | { config: VersionflowConfig } {
  let parsedConfig: unknown;

  try {
    parsedConfig = JSON.parse(configText);
  } catch (e) {
    if (!(e instanceof Error)) {
      throw e;
    }

    return {
      problems: [{ message: `Config file is not a valid JSON: ${e.message}` }],
    };
  }

  return checkConfig(parsedConfig);
}
