import { CHANGESET_ID_WORDS } from './changeset-id-words.js';

/**
 * The name of a new changeset file, without its extension: an adjective, a
 * noun and a verb, then the last four digits of the timestamp, as in
 * `calm-otter-sing-0684`.
 *
 * @param randomNumbers One non-negative integer per word; each is wrapped to
 *   the length of its word list
 * @param timestampMs The time the changeset is created, in milliseconds
 */
export function buildChangesetId(
  randomNumbers: readonly [number, number, number],
  timestampMs: number,
): string {
  const [adjective, noun, verb] = randomNumbers;
  const suffix = String(timestampMs % 10_000).padStart(4, '0');

  return [
    pickWord(CHANGESET_ID_WORDS.adjectives, adjective),
    pickWord(CHANGESET_ID_WORDS.nouns, noun),
    pickWord(CHANGESET_ID_WORDS.verbs, verb),
    suffix,
  ].join('-');
}

function pickWord(words: readonly string[], randomNumber: number): string {
  return words[randomNumber % words.length] ?? '';
}
