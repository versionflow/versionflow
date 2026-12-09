/** The message of a release commit: the subject and the `Cut` trailer. */
export function buildReleaseCommitMessage(input: {
  subject: string;
  cut: string;
}): string {
  return `${input.subject}\n\nCut: ${input.cut}\n`;
}
