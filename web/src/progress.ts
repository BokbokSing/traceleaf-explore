import { useEffect, useRef, useState } from "react";
import { api, ApiError, type Trace } from "./store";

type Problem = { message: string; paused: boolean };
const backoff = [1200, 3000, 6000];

// Each monitor owns one assigned ID. Never retry a POST or repeat an analysis.
function monitor(
  id: string,
  received: (id: string, trace: Trace) => void,
  report: (problem?: Problem) => void,
) {
  let stopped = false;
  let timer: number | undefined;
  async function check(attempt = 0) {
    let trace: Trace;
    try {
      trace = await api<Trace>("runs/" + encodeURIComponent(id));
    } catch (e) {
      if (stopped) return;
      const permanent =
        e instanceof ApiError &&
        e.status < 500 &&
        ![408, 429].includes(e.status);
      const paused = permanent || attempt >= backoff.length;
      const message = permanent
        ? e.message
        : paused
          ? "Could not read progress. Your task may still be running."
          : "Reconnecting to the same task…";
      report({ message, paused });
      if (!paused)
        timer = window.setTimeout(() => check(attempt + 1), backoff[attempt]);
      return;
    }
    if (stopped) return;
    if (attempt) report();
    received(id, trace);
    if (!trace.result && !trace.error) timer = window.setTimeout(check, 1400);
  }
  void check();
  return () => {
    stopped = true;
    clearTimeout(timer);
  };
}

export function useProgress(
  ids: string[],
  received: (id: string, trace: Trace) => void,
) {
  const [problems, set] = useState<Record<string, Problem>>({});
  const watchers = useRef(new Map<string, () => void>());
  const callback = useRef(received);
  callback.current = received;
  const key = [...new Set(ids)].sort().join(",");
  function report(id: string, problem?: Problem) {
    set((prev) => {
      if (!problem && !prev[id]) return prev;
      const next = { ...prev };
      if (problem) next[id] = problem;
      else delete next[id];
      return next;
    });
  }
  function start(id: string) {
    watchers.current.set(
      id,
      monitor(
        id,
        (id, t) => callback.current(id, t),
        (p) => report(id, p),
      ),
    );
  }
  function reconnect(id?: string) {
    for (const [uid, issue] of Object.entries(problems)) {
      if ((!id || id === uid) && issue.paused && watchers.current.has(uid)) {
        watchers.current.get(uid)!();
        report(uid);
        start(uid);
      }
    }
  }
  useEffect(() => {
    const wanted = new Set(key ? key.split(",") : []);
    for (const [id, stop] of watchers.current) {
      if (wanted.has(id)) continue;
      stop();
      watchers.current.delete(id);
      report(id);
    }
    for (const id of wanted) if (!watchers.current.has(id)) start(id);
  }, [key]);
  useEffect(() => {
    const all = watchers.current;
    return () => {
      all.forEach((stop) => stop());
      all.clear();
    };
  }, []);
  return { problems, reconnect };
}
