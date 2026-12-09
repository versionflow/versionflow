/**
 * `body` with everything from the start marker through the end marker replaced
 * by `block`, or `undefined` when the two markers are not there in that order.
 */
export function replaceMarkedBlock(
  body: string,
  markers: { start: string; end: string },
  block: string,
): string | undefined {
  const start = body.indexOf(markers.start);
  if (start === -1) return undefined;
  const end = body.indexOf(markers.end, start);
  if (end === -1) return undefined;
  return body.slice(0, start) + block + body.slice(end + markers.end.length);
}
