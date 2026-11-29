/**
 * The message for an error nothing below the entry point handled. Never
 * includes a stack trace.
 */
export function formatUnexpectedError(error: unknown): string {
  const detail =
    error instanceof Error ? error.message || error.name : String(error);

  return `Unexpected error: ${detail}`;
}
