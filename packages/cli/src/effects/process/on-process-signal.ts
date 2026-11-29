/**
 * Listen for a signal until the returned function is called. A listener
 * replaces Node's default exit for that signal.
 */
export function onProcessSignal(
  signal: 'SIGINT' | 'SIGTERM',
  handler: () => void,
): () => void {
  process.on(signal, handler);

  return () => {
    process.off(signal, handler);
  };
}
