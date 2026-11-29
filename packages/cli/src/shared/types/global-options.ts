/**
 * Program-level options as commander parses them; read in an action with
 * `command.optsWithGlobals<GlobalOptions>()`. `interactive` is false when
 * `--no-interactive` was passed.
 */
export type GlobalOptions = { interactive: boolean };
