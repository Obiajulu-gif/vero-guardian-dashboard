'use client';

import type { ReactElement } from 'react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { CheckCircle2, Clock3, Pause, Play, RotateCcw } from 'lucide-react';

export const DEFAULT_AUDIT_SESSION_MINUTES = 25;
export const TIMER_TICK_MS = 1_000;
export const AUDIT_TIME_STORAGE_KEY = 'vero.guardian.auditTimeMs';

interface SessionTimerProps {
  durationMinutes?: number;
  now?: () => number;
  storage?: Pick<Storage, 'getItem' | 'setItem'>;
}

function getClientStorage(): Pick<Storage, 'getItem' | 'setItem'> | undefined {
  if (typeof window === 'undefined') {
    return undefined;
  }

  return window.localStorage;
}

function getStoredAuditTime(storage: Pick<Storage, 'getItem' | 'setItem'> | undefined): number {
  if (!storage) {
    return 0;
  }

  const storedValue = storage.getItem(AUDIT_TIME_STORAGE_KEY);
  const parsedValue = Number(storedValue);

  return Number.isFinite(parsedValue) && parsedValue > 0 ? parsedValue : 0;
}

export function formatAuditDuration(milliseconds: number): string {
  const totalSeconds = Math.max(0, Math.floor(milliseconds / 1_000));
  const hours = Math.floor(totalSeconds / 3_600);
  const minutes = Math.floor((totalSeconds % 3_600) / 60);
  const seconds = totalSeconds % 60;
  const paddedMinutes = String(minutes).padStart(2, '0');
  const paddedSeconds = String(seconds).padStart(2, '0');

  if (hours > 0) {
    return `${hours}:${paddedMinutes}:${paddedSeconds}`;
  }

  return `${paddedMinutes}:${paddedSeconds}`;
}

export default function SessionTimer({
  durationMinutes = DEFAULT_AUDIT_SESSION_MINUTES,
  now = Date.now,
  storage,
}: SessionTimerProps): ReactElement {
  const durationMs = Math.max(1, durationMinutes) * 60 * 1_000;
  const activeStorage = storage ?? getClientStorage();
  const [elapsedMs, setElapsedMs] = useState(0);
  const [completedAuditMs, setCompletedAuditMs] = useState(0);
  const [lastRecordedMs, setLastRecordedMs] = useState(0);
  const [isRunning, setIsRunning] = useState(false);
  const startedAtRef = useRef<number | null>(null);
  const recordedCurrentSessionRef = useRef(false);

  const remainingMs = Math.max(0, durationMs - elapsedMs);
  const progressPercent = Math.min(100, Math.round((elapsedMs / durationMs) * 100));

  useEffect(() => {
    setCompletedAuditMs(getStoredAuditTime(activeStorage));
  }, [activeStorage]);

  const recordAuditTime = useCallback(
    (auditMs: number) => {
      if (auditMs <= 0 || recordedCurrentSessionRef.current) {
        return;
      }

      recordedCurrentSessionRef.current = true;
      setLastRecordedMs(auditMs);
      setCompletedAuditMs((currentAuditMs) => {
        const nextAuditMs = currentAuditMs + auditMs;
        activeStorage?.setItem(AUDIT_TIME_STORAGE_KEY, String(nextAuditMs));
        return nextAuditMs;
      });
    },
    [activeStorage],
  );

  const stopTimer = useCallback(() => {
    setIsRunning(false);
    startedAtRef.current = null;
  }, []);

  const updateElapsedTime = useCallback(() => {
    if (startedAtRef.current === null) {
      return;
    }

    const nextElapsedMs = Math.min(durationMs, Math.max(0, now() - startedAtRef.current));
    setElapsedMs(nextElapsedMs);

    if (nextElapsedMs >= durationMs) {
      stopTimer();
      recordAuditTime(durationMs);
    }
  }, [durationMs, now, recordAuditTime, stopTimer]);

  useEffect(() => {
    if (!isRunning) {
      return undefined;
    }

    updateElapsedTime();
    const timerId = window.setInterval(updateElapsedTime, TIMER_TICK_MS);

    return () => window.clearInterval(timerId);
  }, [isRunning, updateElapsedTime]);

  function handleStartPause(): void {
    if (isRunning) {
      updateElapsedTime();
      stopTimer();
      return;
    }

    recordedCurrentSessionRef.current = false;
    startedAtRef.current = now() - elapsedMs;
    setIsRunning(true);
  }

  function handleReset(): void {
    stopTimer();
    recordedCurrentSessionRef.current = false;
    setElapsedMs(0);
  }

  function handleCompleteSession(): void {
    updateElapsedTime();
    const auditMs = startedAtRef.current === null ? elapsedMs : Math.min(durationMs, Math.max(0, now() - startedAtRef.current));

    stopTimer();
    recordAuditTime(auditMs);
    setElapsedMs(0);
  }

  return (
    <section
      aria-labelledby="audit-session-timer-heading"
      className="bg-white dark:bg-slate-900/50 border border-slate-200 dark:border-slate-800 rounded-lg p-5 shadow-lg"
    >
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-indigo-700 dark:text-indigo-400">
            Focus Mode
          </p>
          <h2 id="audit-session-timer-heading" className="mt-1 text-lg font-semibold text-slate-900 dark:text-white">
            Audit Session
          </h2>
        </div>
        <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-indigo-50 text-indigo-700 dark:bg-indigo-500/10 dark:text-indigo-300">
          <Clock3 className="h-5 w-5" aria-hidden="true" />
        </div>
      </div>

      <div className="mt-5">
        <div className="flex items-end justify-between gap-4">
          <div>
            <p className="text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Time remaining
            </p>
            <p className="mt-1 font-mono text-4xl font-bold tabular-nums text-slate-950 dark:text-white" aria-live="polite">
              {formatAuditDuration(remainingMs)}
            </p>
          </div>
          <span className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
            {progressPercent}%
          </span>
        </div>

        <div className="mt-4 h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800" aria-hidden="true">
          <div
            className="h-full rounded-full bg-indigo-600 transition-[width] duration-300 dark:bg-indigo-400"
            style={{ width: `${progressPercent}%` }}
          />
        </div>
      </div>

      <div className="mt-5 grid grid-cols-3 gap-2">
        <button
          type="button"
          onClick={handleStartPause}
          className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg bg-indigo-600 px-3 py-2 text-sm font-semibold text-white shadow-lg shadow-indigo-900/20 transition-colors hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-2 dark:focus:ring-offset-slate-900"
        >
          {isRunning ? <Pause className="h-4 w-4" aria-hidden="true" /> : <Play className="h-4 w-4" aria-hidden="true" />}
          {isRunning ? 'Pause' : elapsedMs > 0 ? 'Resume' : 'Start'}
        </button>
        <button
          type="button"
          onClick={handleCompleteSession}
          disabled={elapsedMs === 0 && !isRunning}
          className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm font-semibold text-emerald-700 transition-colors hover:bg-emerald-100 disabled:cursor-not-allowed disabled:border-slate-200 disabled:bg-slate-100 disabled:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:ring-offset-2 dark:border-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-300 dark:hover:bg-emerald-900/50 dark:disabled:border-slate-700 dark:disabled:bg-slate-800 dark:disabled:text-slate-500 dark:focus:ring-offset-slate-900"
        >
          <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
          Done
        </button>
        <button
          type="button"
          onClick={handleReset}
          className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-2 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 dark:focus:ring-offset-slate-900"
        >
          <RotateCcw className="h-4 w-4" aria-hidden="true" />
          Reset
        </button>
      </div>

      <dl className="mt-5 grid grid-cols-2 gap-3 text-sm">
        <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-700 dark:bg-slate-800/70">
          <dt className="text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">Recorded</dt>
          <dd className="mt-1 font-mono font-semibold tabular-nums text-slate-900 dark:text-white">
            {formatAuditDuration(completedAuditMs)}
          </dd>
        </div>
        <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-700 dark:bg-slate-800/70">
          <dt className="text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">Last session</dt>
          <dd className="mt-1 font-mono font-semibold tabular-nums text-slate-900 dark:text-white">
            {formatAuditDuration(lastRecordedMs)}
          </dd>
        </div>
      </dl>
    </section>
  );
}
