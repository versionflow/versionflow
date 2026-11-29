/**
 * The exit code for a run the user interrupted with Ctrl-C: 128 + SIGINT (2),
 * as POSIX shells report it. Used both when Ctrl-C closes an interactive prompt
 * and when SIGINT arrives mid-run.
 */
export const SIGINT_EXIT_CODE = 130;
