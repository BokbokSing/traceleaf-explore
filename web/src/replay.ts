/// <reference types="vite/client" />
import type { Session } from "./store";

// Only the dedicated Pages build reads archived results from relative URLs.
export const replaySite = import.meta.env.VITE_TRACELEAF_REPLAY === "1";
export const replayNotice = "Live analysis is off in this replay.";

// The archive uses local files. Private replays keep authenticated API URLs.
export const replayOnly = (session?: Session) =>
  replaySite || (!!session?.visitor_until && !session.live);

export function archive(url: string) {
  const [path, query] = url.split("?");
  if (path === "session") {
    const id = new URLSearchParams(query).get("collection");
    return "./replay/" + (id === "hci" ? "hci" : "main") + ".json";
  }
  if (path === "papers") return "./replay/papers.json";
  if (/^runs\/[a-f0-9]{12}$/.test(path))
    return "./replay/" + path + "/trace.json";
  throw new Error(replayNotice);
}

export const runURL = (id: string) =>
  (replaySite ? "./replay/runs/" : "/api/runs/") + id;

export const artifactURL = (id: string, name: string) =>
  runURL(id) +
  "/file/" +
  encodeURIComponent(name) +
  (replaySite && !name.endsWith(".png") ? ".txt" : "");
