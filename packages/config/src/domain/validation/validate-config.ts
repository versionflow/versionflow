import type { CommonProblem } from './common-problem.js';
import { checkConfig } from './check-config.js';

export function validateConfig(rawConfig: unknown): CommonProblem[] {
  const result = checkConfig(rawConfig);

  return 'problems' in result ? result.problems : [];
}
