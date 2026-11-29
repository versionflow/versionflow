import { indent } from './indent.js';
import { ordinal } from './ordinal.js';

export function formatProblemList(problems: string[]): string {
  return problems
    .map((problem, index) => indent(1, `${ordinal(index + 1)} ${problem}`))
    .join('\n');
}
