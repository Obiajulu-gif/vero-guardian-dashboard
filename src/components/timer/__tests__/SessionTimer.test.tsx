import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, jest, test } from '@jest/globals';
import SessionTimer, { AUDIT_TIME_STORAGE_KEY, TIMER_TICK_MS, formatAuditDuration } from '..';

function createStorage(initialAuditMs = 0): Pick<Storage, 'getItem' | 'setItem'> {
  const values = new Map<string, string>();

  if (initialAuditMs > 0) {
    values.set(AUDIT_TIME_STORAGE_KEY, String(initialAuditMs));
  }

  return {
    getItem: jest.fn((key: string) => values.get(key) ?? null),
    setItem: jest.fn((key: string, value: string) => {
      values.set(key, value);
    }),
  };
}

describe('formatAuditDuration', () => {
  test('formats countdown durations with stable two-digit minutes and seconds', () => {
    expect(formatAuditDuration(25 * 60 * 1_000)).toBe('25:00');
    expect(formatAuditDuration(61_000)).toBe('01:01');
    expect(formatAuditDuration(3_661_000)).toBe('1:01:01');
  });
});

describe('SessionTimer', () => {
  beforeEach(() => {
    jest.useFakeTimers();
  });

  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  test('counts down from elapsed timestamp deltas instead of interval count', () => {
    const storage = createStorage();
    let currentTime = 1_000;

    render(<SessionTimer durationMinutes={1} now={() => currentTime} storage={storage} />);

    expect(screen.getByText('01:00')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Start' }));

    currentTime += 15_500;
    act(() => {
      jest.advanceTimersByTime(TIMER_TICK_MS);
    });

    expect(screen.getByText('00:44')).toBeTruthy();
    expect(screen.getByText('26%')).toBeTruthy();
  });

  test('records completed audit time in local storage', () => {
    const storage = createStorage(30_000);
    let currentTime = 10_000;

    render(<SessionTimer durationMinutes={1} now={() => currentTime} storage={storage} />);

    fireEvent.click(screen.getByRole('button', { name: 'Start' }));

    currentTime += 20_000;
    act(() => {
      jest.advanceTimersByTime(TIMER_TICK_MS);
    });

    fireEvent.click(screen.getByRole('button', { name: 'Done' }));

    expect(storage.setItem).toHaveBeenCalledWith(AUDIT_TIME_STORAGE_KEY, '50000');
    expect(screen.getByText('00:50')).toBeTruthy();
    expect(screen.getByText('00:20')).toBeTruthy();
    expect(screen.getByText('01:00')).toBeTruthy();
  });
});
