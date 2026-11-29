import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';

import { onProcessSignal } from '../on-process-signal.js';

const SIGNALS = ['SIGINT', 'SIGTERM'] as const;

describe('onProcessSignal', () => {
  let listenersBefore: Record<
    (typeof SIGNALS)[number],
    ReturnType<typeof process.listeners>
  >;

  beforeEach(() => {
    listenersBefore = {
      SIGINT: process.listeners('SIGINT'),
      SIGTERM: process.listeners('SIGTERM'),
    };
  });

  // `process.emit` only calls the JS listeners; it never delivers a real
  // signal. Still, a failing test must not leave a listener behind, because
  // a stray SIGINT listener would replace Node's default exit for the runner.
  afterEach(() => {
    for (const signal of SIGNALS) {
      for (const listener of process.listeners(signal)) {
        if (!listenersBefore[signal].includes(listener)) {
          process.off(signal, listener);
        }
      }
      expect(process.listenerCount(signal)).toBe(
        listenersBefore[signal].length,
      );
    }
  });

  test.each(SIGNALS)('runs the handler when %s is emitted', (signal) => {
    const handler = vi.fn();
    const unsubscribe = onProcessSignal(signal, handler);

    try {
      process.emit(signal);
    } finally {
      unsubscribe();
    }

    expect(handler).toHaveBeenCalledOnce();
  });

  test('adds one listener and removes it when unsubscribed', () => {
    const before = process.listenerCount('SIGINT');
    const handler = vi.fn();

    const unsubscribe = onProcessSignal('SIGINT', handler);
    expect(process.listenerCount('SIGINT')).toBe(before + 1);
    expect(process.listeners('SIGINT')).toContain(handler);

    unsubscribe();
    expect(process.listenerCount('SIGINT')).toBe(before);

    process.emit('SIGINT');
    expect(handler).not.toHaveBeenCalled();
  });

  test('two subscriptions to one signal are independent', () => {
    const first = vi.fn();
    const second = vi.fn();
    const unsubscribeFirst = onProcessSignal('SIGTERM', first);
    const unsubscribeSecond = onProcessSignal('SIGTERM', second);

    try {
      unsubscribeFirst();
      process.emit('SIGTERM');
    } finally {
      unsubscribeSecond();
    }

    expect(first).not.toHaveBeenCalled();
    expect(second).toHaveBeenCalledOnce();
  });
});
