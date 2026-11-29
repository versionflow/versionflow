/** What `@inquirer/prompts` rejects with when Ctrl-C closes a prompt. */
export function exitPromptError(): Error {
  const error = new Error('User force closed the prompt with SIGINT');
  error.name = 'ExitPromptError';
  return error;
}
