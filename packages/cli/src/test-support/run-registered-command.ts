import { Command } from 'commander';

/**
 * Registers one command on a program that has the global `--no-interactive`
 * option, then parses `args` (the command name first) as the user's arguments.
 */
export function runRegisteredCommand(
  register: (program: Command) => void,
  args: string[],
): Promise<Command> {
  const program = new Command().option('--no-interactive');
  register(program);
  return program.parseAsync(args, { from: 'user' });
}
