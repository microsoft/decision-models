"use client";

import { useCallback, useState } from "react";
import { request } from "@/lib/backend";

export type RunStatus =
  | { state: "idle"; last?: { count: number; ms: number } }
  | { state: "running"; count: number; done: number; startedAt: number }
  | { state: "error"; message: string };

/** One request in a run: `count` answers that arrive together. */
export interface AskTask<T> { count: number; fetch: () => Promise<Record<string, T>> }

/** Split a run into one request per item so answers (and the progress counter) arrive as MD1 finishes each. */
export function perItem<I, T>(items: I[], count: (item: I) => number, fetch: (item: I) => Promise<Record<string, T>>): AskTask<T>[] {
  return items.map(item => ({ count: count(item), fetch: () => fetch(item) }));
}

/** Live MD1 answers for this visit. Nothing is pre-recorded: every answer comes from an Ask MD1 click. */
export function useAnswerCache<T>() {
  const [answers, setAnswers] = useState<Record<string, T>>({});
  const [status, setStatus] = useState<RunStatus>({ state: "idle" });
  const get = useCallback((key: string): T | undefined => answers[key], [answers]);
  const run = useCallback(async (tasks: AskTask<T>[]) => {
    const count = tasks.reduce((sum, task) => sum + task.count, 0);
    const started = performance.now();
    let done = 0;
    setStatus({ state: "running", count, done, startedAt: started });
    const results = await Promise.allSettled(tasks.map(async task => {
      const fresh = await task.fetch();
      done += task.count;
      setAnswers(current => ({ ...current, ...fresh }));
      setStatus({ state: "running", count, done, startedAt: started });
    }));
    const failure = results.find((result): result is PromiseRejectedResult => result.status === "rejected");
    if (failure) {
      const reason: unknown = failure.reason;
      setStatus({ state: "error", message: reason instanceof Error ? reason.message : "MD1 could not be reached." });
    } else setStatus({ state: "idle", last: { count, ms: performance.now() - started } });
  }, []);
  return { get, run, status };
}

export const post = (path: string, body: unknown) => request(`holiday/${path}`, { method: "POST", body: JSON.stringify(body) });


/** Probability above which a Noul answer counts as "yes". */
export const USABLE = 0.5;

/** Normalised text for answer cache keys: an edit that changes a key needs a new MD1 answer. */
export const norm = (value: string) => value.trim().toLowerCase().replace(/\s+/g, " ");
