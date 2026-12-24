import { project, type Selection, type Clip } from "./research";
import { archive, replayNotice, replaySite, runURL } from "./replay";
export type Point = { x: number; y: number };
export type Knot = Point & { incoming?: Point; outgoing?: Point };
export type Question = {
  dataset_id?: string;
  mode?: string;
  id: string;
  question: string;
  parent?: string;
  repaired_from?: string;
  created: string;
};
export type Result = Question & {
  title: string;
  dataset_label?: string;
  summary: string;
  method: string;
  view: string;
  checks: unknown;
  review: string;
  data_id: string;
  reused: boolean;
  estimated_usd: number;
  model: string;
  recorded?: boolean;
  collection?: "main" | "hci";
  work_ids?: string[];
};
export type Material = {
  kind: string;
  paper?: string;
  text: string;
  source?: string;
  run?: string;
};
export type Stage = {
  artifact?: string;
  tool?: string;
  strategy?: string;
  action?: string;
  seconds?: number;
  call?: number;
  model?: string;
  stage: string;
  message: string;
  at: string;
  detail?: string;
  attempt?: number;
  estimated_usd?: number;
};
export type Trace = {
  artifacts?: string[];
  request: Question;
  result?: Result;
  error?: string;
  events: Stage[];
  materials: Material[];
};
export type Session = {
  live?: boolean;
  visitor_until?: number | null;
  history: Result[];
  stopped?: (Question & { collection?: "main" | "hci" })[];
  custom_data?: boolean;
  catalog: {
    files: Record<string, { rows: number; columns: string[] }>;
    source: { population?: string; source: string };
  };
  spent: number;
  cap: number;
};
export type Item = Point & {
  id: string;
  type:
    | "chart"
    | "note"
    | "area"
    | "paper"
    | "issue"
    | "stack"
    | "text"
    | "asset"
    | "clip"
    | "dataset"
    | "sticker"
    | "stroke"
    | "snapshot"
    | "shape"
    | "connector";
  work?: string;
  ids?: string[];
  origin?: Selection;
  spread?: boolean;
  asset?: string;
  clip?: Clip;
  mode?: "Ask" | "Observe" | "Explore";
  observed?: string;
  path?: Point[];
  knots?: Knot[];
  captured?: string;
  raster?: boolean;
  fillOpacity?: number;
  ink?: string;
  paperKind?: string;
  table?: import("./tables").TableSet;
  tag?: string;
  angle?: number;
  locked?: boolean;
  appearance?: {
    palette?: string;
    accent?: string;
    font?: string;
    scale?: number;
  };
  color?: string;
  thickness?: number;
  font?: string;
  fontSize?: number;
  bold?: boolean;
  align?: "left" | "center" | "right";
  fill?: string;
  opacity?: number;
  geometry?: string;
  role?:
    | "question"
    | "hypothesis"
    | "concept"
    | "suggestion"
    | "task"
    | "interpretation";
  status?: string;
  original?: string;
  group?: string;
  bound?: string;
  route?: string;
  start?: string;
  end?: string;
  dash?: string;
  ports?: [string, string];
  bend?: Point;
  closed?: boolean;
  crop?: { x: number; y: number; w: number; h: number };
  markOnly?: boolean;
  attach?: [string, string];
  w: number;
  h: number;
  text: string;
  source?: string;
  materials?: Material[];
  area?: string;
};
export type Camera = Point & { zoom: number };
export const graphSize = { w: 694, h: 478 };
export const storage =
  "research-canvas-lab.v1" + (project.id === "default" ? "" : "." + project.id);
export type Scene = { items: Item[]; camera: Camera; selected: string };
export function snapshot(): Scene | null {
  try {
    return JSON.parse(localStorage.getItem(storage) || "null");
  } catch {
    return null;
  }
}
export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

export async function api<T>(
  url: string,
  body?: unknown,
  confirmed = false,
): Promise<T> {
  if (replaySite && body !== undefined) throw new ApiError(405, replayNotice);
  const r = await fetch(
    replaySite ? archive(url) : "/api/" + url,
    body
      ? {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "X-Canvas": "1",
            ...(confirmed ? { "X-TraceLeaf-Confirmed": "1" } : {}),
          },
          body: JSON.stringify(body),
        }
      : { signal: AbortSignal.timeout(18000) },
  );
  if (!r.ok) {
    const expired =
      r.status === 403 && r.headers.get("X-TraceLeaf-Expired") === "1";
    const e = await r.json().catch(() => null);
    throw new ApiError(
      r.status,
      expired
        ? "Invitation expired. Contact the host for access."
        : typeof e?.detail === "string"
          ? e.detail
          : "Server error " + r.status,
    );
  }
  return r.json();
}
export const inside = (a: Item, b: Item) =>
  !b.markOnly &&
  b.id !== a.id &&
  b.type !== "area" &&
  b.x + b.w / 2 >= a.x &&
  b.y + b.h / 2 >= a.y &&
  b.x + b.w / 2 <= a.x + a.w &&
  b.y + b.h / 2 <= a.y + a.h;
export const link = runURL;
export const mid = (item: Item) => ({
  x: item.x + item.w / 2,
  y: item.y + item.h / 2,
});
export function adjacent(item: Item, items: Item[], size = graphSize) {
  const spot = { x: item.x + item.w + 68, y: item.y };
  while (
    items.some(
      (t) =>
        !t.markOnly &&
        t.type !== "connector" &&
        t.type !== "area" &&
        t.x < spot.x + size.w + 16 &&
        t.y < spot.y + size.h + 16 &&
        t.x + t.w + 16 > spot.x &&
        t.y + t.h + 16 > spot.y,
    )
  )
    spot.y += size.h + 56;
  return spot;
}
export function bounds(items: Item[]) {
  const x = Math.min(...items.map((i) => i.x)),
    y = Math.min(...items.map((i) => i.y));
  return {
    x,
    y,
    w: Math.max(...items.map((i) => i.x + i.w)) - x,
    h: Math.max(...items.map((i) => i.y + i.h)) - y,
  };
}
