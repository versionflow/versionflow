import type { CommonProblem } from './common-problem.js';
import type { FlowState } from '../schemas/index.js';
import { checkFlowState } from './check-flow-state.js';

export function parseFlowState(
  stateText: string,
): { problems: CommonProblem[] } | { flowState: FlowState } {
  let parsedState: unknown;

  try {
    parsedState = JSON.parse(stateText);
  } catch (e) {
    if (!(e instanceof Error)) {
      throw e;
    }

    return {
      problems: [
        { message: `Flow state file is not a valid JSON: ${e.message}` },
      ],
    };
  }

  return checkFlowState(parsedState);
}
