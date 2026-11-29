import { hasInteractiveTerminal } from './has-interactive-terminal.js';
import { isCiEnvironment } from './is-ci-environment.js';

/**
 * Whether a question can be put to a person. False when `interactiveOption`
 * is `false` (`--no-interactive` was passed) or the process runs in CI.
 * Otherwise true only when both stdin and stdout are a terminal.
 */
export function canPrompt(interactiveOption: boolean): boolean {
  if (!interactiveOption || isCiEnvironment()) {
    return false;
  }

  return hasInteractiveTerminal();
}
