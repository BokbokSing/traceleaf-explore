import type { Item, Point } from "./store";
import { arxivId } from "./reading";
export type Paper = {
  id: string;
  title: string;
  year?: number;
  by: string[];
  field: string;
  topic?: string;
  version?: string;
  fingerprint?: string;
  preprint?: string;
  url?: string;
  pdf?: string;
  file?: string;
  collection: "main" | "hci" | "personal";
  seed?: boolean;
  citations?: number;
  note?: string;
};
export type Issue = {
  id: string;
  title: string;
  tag: string;
  intro: string;
  papers: string[];
  date: string;
  hue: string;
  kind: "main" | "hci" | "local";
  distance?: number;
};
export type Box = [number, number, number, number];
export type Clip = {
  boxes?: Box[];
  context?: string;
  mark?: string;
  comment?: string;
  resolved?: boolean;
  ratio?: number;
  work: string;
  page: number;
  rect?: [number, number, number, number];
  version: string;
  fingerprint?: string;
  asset?: string;
};
export type Project = {
  id: string;
  name: string;
  interest: string;
  folder?: string;
};
export type Papers = Record<string, Paper>;
export type Selection = {
  ids: string[];
  from: string;
  filter: string;
  hash?: string;
};
export const issues: Issue[] = [
  {
    id: "teams",
    title: "The shape of discovery",
    tag: "Daily edition · 01",
    intro:
      "How do team size, hierarchy and distance relate to the way science changes?",
    date: "23 Dec 2026",
    hue: "#174d46",
    papers: ["W2913773162", "W4313545395", "W4226148732", "W4389132405"],
    kind: "main",
  },
  {
    id: "fixation",
    title: "The first idea",
    tag: "Special edition · 02",
    intro: "When does a creative example become a constraint?",
    date: "23 Dec 2026",
    hue: "#913e2d",
    papers: [
      "A2403.11164",
      "A2502.05870",
      "A2108.06451",
      "A2406.11125",
      "A2001.02746",
    ],
    kind: "hci",
  },
];
export const guides: Record<string, string> = {
  W2913773162:
    "Compare the trajectories of disruption and citations across team sizes. What changes when papers are grouped by citation count?",
  W4313545395:
    "How much does the year of publication matter when interpreting changes in disruption? Compare the time windows to those in the lead paper.",
  W4226148732:
    "Two teams can have the same headcount and a very different division of labor. How does the study estimate hierarchy?",
  W4389132405:
    "Look for the distinction between conceiving a study and carrying it out. How does distance enter the analysis?",
  "A2403.11164":
    "Trace how the authors measure resemblance to an example. Could the prompt and the displayed image influence fixation in different ways?",
  "A2502.05870":
    "Which limitations might arise in the generator itself? Compare text and image examples before attributing an effect to the designer.",
  "A2108.06451":
    "How do visualization practitioners recognize fixation in their own work? Compare their accounts with a controlled task.",
  "A2406.11125":
    "Can a conversational partner challenge a group’s first idea? Look for the way questions enter the creative process.",
  "A2001.02746":
    "Explore the potential of distant associations. How would you study the trade-off between a useful connection and a distracting one?",
};
export const unique = (a: string[]) => Array.from(new Set(a));
export const uuid = () => crypto.randomUUID();
export const asList = (item: Item) =>
  item.ids || (item.work ? [item.work] : []);
export const caption = (p: Paper) =>
  [p.by.length > 2 ? p.by[0] + " et al." : p.by.join(" & "), p.year, p.field]
    .filter(Boolean)
    .join(" · ");
export function read<T>(key: string, fallback: T): T {
  try {
    return JSON.parse(localStorage.getItem(key) || "null") ?? fallback;
  } catch {
    return fallback;
  }
}
export const projectKey = "rc.projects.v2";
export const initialProjects = read<Project[]>(projectKey, [
  { id: "default", name: "Research desk", interest: "" },
]);
export const project =
  initialProjects.find((p) => p.id === localStorage.getItem("rc.current")) ||
  initialProjects[0];
export function changeProject(id: string) {
  localStorage.setItem("rc.current", id);
  location.assign("./?desk");
}
export function relevance(p: Paper, topic: string) {
  const terms = unique(topic.toLowerCase().match(/[\p{L}\p{N}]{3,}/gu) || []);
  const hay = [p.title, p.topic, p.field].join(" ").toLowerCase();
  return terms.filter((t) => hay.includes(t));
}
export function recommend(papers: Paper[], topic: string, distance: number) {
  const featured = new Set(issues.flatMap((i) => i.papers));
  const ranked = papers
    .map((p) => ({ p, match: relevance(p, topic).length }))
    .sort(
      (a, b) =>
        b.match - a.match ||
        Number(featured.has(b.p.id)) - Number(featured.has(a.p.id)) ||
        (b.p.year || 0) - (a.p.year || 0),
    );
  const take = Math.min(6, ranked.length);
  const chosen = ranked.slice(
    0,
    Math.max(1, take - Math.round(distance * 0.04)),
  );
  while (chosen.length < take) {
    const fields = new Set(chosen.map((x) => x.p.field));
    const next =
      ranked.find((x) => !chosen.includes(x) && !fields.has(x.p.field)) ||
      ranked.find((x) => !chosen.includes(x));
    if (!next) break;
    chosen.push(next);
  }
  return chosen.map((x) => x.p.id);
}
export function paperItem(p: Paper, pos: Point, origin?: Selection): Item {
  return {
    id: uuid(),
    type: "paper",
    work: p.id,
    ...pos,
    w: 278,
    h: 168,
    text: p.title,
    origin,
  };
}
export function findLink(raw: string, all: Papers): Paper | undefined {
  const doi = raw.match(/^(?:doi:\s*)?(10\.\d{4,9}\/\S+)$/i);
  let url: URL;
  try {
    url = new URL(doi ? "https://doi.org/" + doi[1] : raw);
  } catch {
    return;
  }
  if (
    !["https:", "http:"].includes(url.protocol) ||
    url.username ||
    url.password ||
    /\s/.test(raw.trim().replace(/^doi:\s*/i, ""))
  )
    return;
  const norm = (x: string) =>
    x
      .replace(/^https?:\/\/(www\.)?/i, "")
      .replace(/^(?:dx\.)?doi.org\//i, "")
      .replace(/[?#].*/, "")
      .replace(/\/$/, "")
      .replace(/arxiv.org\/pdf\//, "arxiv.org/abs/")
      .replace(/(arxiv.org\/abs\/[0-9.]+?)(v\d+)?(\.pdf)?$/, "$1")
      .toLowerCase();
  const value = norm(url.href);
  const hit = Object.values(all).find((p) =>
    [p.url, p.preprint, "https://openalex.org/" + p.id].some(
      (x) => x && norm(x) === value,
    ),
  );
  const requested = arxivId(url.href);
  if (
    hit &&
    (!requested ||
      !requested.includes("v") ||
      arxivId(hit.preprint || hit.url) === requested)
  )
    return hit;
  if (requested) {
    return {
      id: "arxiv-" + requested,
      collection: "personal",
      title: "arXiv " + requested,
      by: [],
      field: "arXiv",
      url: "https://arxiv.org/abs/" + requested,
      version: "arXiv " + requested,
    };
  }
  return {
    id: "link-" + value,
    collection: "personal",
    title: decodeSafe(url.pathname.slice(1)) || url.hostname,
    by: [],
    field: url.hostname,
    url: url.href,
    version: "Pasted link · unverified",
  };
}
function decodeSafe(text: string) {
  try {
    return decodeURIComponent(text);
  } catch {
    return text;
  }
}
// Files stay in the current browser. State contains only stable asset keys.
let db: Promise<IDBDatabase> | undefined;
function database() {
  return (db ??= new Promise<IDBDatabase>((resolve, reject) => {
    const r = indexedDB.open("research-canvas-assets", 1);
    r.onupgradeneeded = () => r.result.createObjectStore("files");
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  }));
}
export async function saveAsset(blob: Blob) {
  const key = uuid(),
    databaseRef = await database();
  return await new Promise<string>((resolve, reject) => {
    const tx = databaseRef.transaction("files", "readwrite");
    tx.objectStore("files").put(blob, key);
    tx.oncomplete = () => resolve(key);
    tx.onabort = () => reject(tx.error);
  });
}
export async function getAsset(key: string) {
  const databaseRef = await database();
  return new Promise<Blob>((resolve, reject) => {
    const q = databaseRef.transaction("files").objectStore("files").get(key);
    q.onsuccess = () =>
      q.result
        ? resolve(q.result)
        : reject(new Error("File unavailable in this browser."));
    q.onerror = () => reject(q.error);
  });
}
