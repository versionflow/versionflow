import { errorLabel } from './error-label.js';
import { errorMessage } from './error-message.js';

/**
 * For a message with no location; reads no root.
 */
export function formatFatalMessage(message: string): string {
  return `${errorLabel()}  ${errorMessage(message)}`;
}
