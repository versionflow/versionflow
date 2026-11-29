/** One entry in the "Examples:" section of a command's `--help`. */
export type HelpExample = {
  /** What the example does, as a sentence fragment. */
  description: string;
  /** The full command line, starting with `versionflow`. */
  command: string;
};
