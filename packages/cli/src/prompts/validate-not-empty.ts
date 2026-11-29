/** A prompt validator: rejects an answer that is empty once trimmed. */
export function validateNotEmpty(value: string): string | true {
  return value.trim().length === 0 ? 'Must not be empty' : true;
}
