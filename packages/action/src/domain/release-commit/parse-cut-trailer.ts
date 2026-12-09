const CUT_TRAILER = /^Cut: ([0-9a-f]{40})$/;

/** The sha of the last `Cut` line in a commit message, if it has one. */
export function parseCutTrailer(message: string): string | undefined {
  return message
    .split('\n')
    .map((line) => CUT_TRAILER.exec(line)?.[1])
    .findLast((sha) => sha !== undefined);
}
