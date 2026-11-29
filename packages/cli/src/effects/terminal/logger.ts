import { writeStderr, writeStdout } from '../process/index.js';

class Logger {
  public error(message: string): void {
    writeStderr(message + '\n');
  }

  public info(message: string): void {
    writeStdout(message + '\n');
  }
}

export const logger = new Logger();
