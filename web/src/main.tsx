import React, { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  ArrowUp,
  ArrowUpRight,
  Asterisk,
  Boxes,
  Braces,
  Check,
  ChevronDown,
  ChevronRight,
  CircleAlert,
  Clock3,
  Database,
  FileText,
  Focus,
  GitBranch,
  Hand,
  Inbox,
  Library,
  LoaderCircle,
  Maximize,
  Minus,
  MousePointer2,
  NotebookPen,
  PanelLeft,
  PanelRight,
  Plus,
  Search,
  SquareDashed,
  Trash2,
  Type,
  X,
} from "lucide-react";
import {
  api,
  link,
  graphSize,
  mid,
  bounds,
  adjacent,
  storage,
  inside,
  snapshot,
  type Item,
  type Camera,
  type Session,
  type Trace,
  type Material,
  type Result,
  type Question,
  type Point,
} from "./store";
import "./style.css";
import { useProgress } from "./progress";
import { artifactURL, replayNotice, replayOnly, replaySite } from "./replay";
import { Allowance, trialBlock, useShareReview } from "./trial";
import {
  StickyNote,
  Pencil,
  Highlighter,
  Square,
  MoveUpRight,
  Undo2,
  Redo2,
  Download,
  FilePlus2,
  BookOpen,
} from "lucide-react";
import { Asset, Reader, type ReadingPosition } from "./reader";
import { Card, Stack, Details, Magazine, carried } from "./publications";
import { Shelf, type Groups } from "./shelf";
import { exportPng } from "./export";
import {
  issues,
  saveAsset,
  read,
  asList,
  project,
  paperItem,
  uuid,
  findLink,
  unique,
  type Papers,
  type Paper,
  type Issue,
  type Selection,
} from "./research";
import "./studio.css";
import { Logo, Theme } from "./identity";
import { Eraser, CircleHelp, Save } from "lucide-react";
import {
  Connectors,
  LinkStyle,
  wirePosition,
  FormTools,
  ObjectShape,
  SelectionFrame,
  connection,
  extent,
  resized,
  shapeNames,
  edge,
  attached,
} from "./objects";
import "./traceleaf.css";
import {
  Sticker,
  Palette as Paint,
  Presentation,
  BookmarkPlus,
  PenTool,
  PenLine,
  LayoutGrid,
  Map as MapIcon,
} from "lucide-react";
import { Home } from "./home";
import { record } from "./memory";
import {
  type Preview,
  type TableSet,
  preview,
  Tables,
  DatasetCard,
} from "./tables";
import { applyFigure, FigureTools } from "./figures";
import {
  Decals,
  Decal,
  stampNames,
  InkTray,
  paperInk,
  Palette,
  curve,
  papersizes,
  strokeCursor,
} from "./stationery";
import "./desk.css";
import "./interaction.css";
import "./reading.css";
import { hasPDF } from "./reading";
import { Camera as CameraIcon } from "lucide-react";
import { Pen, PenButtons, Stroke, type PenActions } from "./Pen";
import {
  inBox,
  previewBox,
  captureFrame,
  downloadDrawing,
  Frozen,
  type Capture,
} from "./snapshots";
import { Sources } from "./Sources";

const initial = snapshot();
const empty = { x: 0, y: 0, zoom: 1 };
type Tool = (typeof controls)[number][0];
const controls = [
  ["select", MousePointer2, "Select · V"],
  ["pan", Hand, "Pan · H"],
  ["text", Type, "Write · T"],
  ["note", StickyNote, "Sticky note · N"],
  ["pencil", Pencil, "Pencil · P"],
  ["fine", PenLine, "Fineliner"],
  ["fountain", PenTool, "Pen tool · B"],
  ["marker", Highlighter, "Highlighter"],
  ["erase", Eraser, "Erase stroke"],
  ["shape", Square, "Rectangle"],
  ["connector", MoveUpRight, "Connect objects"],
  ["area", SquareDashed, "Research area · R"],
] as const;
function Icon({
  title,
  click,
  children,
  on = false,
}: {
  title: string;
  click: () => void;
  children: React.ReactNode;
  on?: boolean;
}) {
  return (
    <button
      title={title}
      aria-label={title}
      className={"icon " + (on ? "on" : "")}
      onClick={click}
    >
      {children}
    </button>
  );
}
function RunClock({ at }: { at: string }) {
  const [now, tick] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => tick(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  const elapsed = Math.max(0, Math.floor((now - Date.parse(at)) / 1000));
  return Number.isFinite(elapsed) ? (
    <small className="runClock">
      {Math.floor(elapsed / 60)}:{String(elapsed % 60).padStart(2, "0")} elapsed
    </small>
  ) : null;
}
function Evidence({
  trace,
  tab,
  close,
}: {
  trace: Trace;
  tab: string;
  close: () => void;
}) {
  const r = trace.result;
  const [section, set] = useState(tab === "Result" ? "Overview" : tab);
  const running = !r && !trace.error;
  const [expandedQuestion, expandQuestion] = useState(false);
  const longQuestion = trace.request.question?.length > 90;
  const groups: Trace["events"][] = [];
  for (const ev of trace.events) {
    if (groups.at(-1)?.[0].stage !== ev.stage) groups.push([]);
    groups.at(-1)!.push(ev);
  }
  const latest = useRef<HTMLLIElement>(null);
  useEffect(() => {
    if (running && section === "Overview")
      latest.current?.scrollIntoView({ block: "nearest" });
  }, [groups.length, section, running]);

  const [file, fileSet] = useState(r ? "analysis.py" : "events.jsonl");
  const [raw, rawSet] = useState("");
  useEffect(() => {
    let mounted = true;
    rawSet("");
    if (section === "Code" && !file.endsWith(".png"))
      fetch(artifactURL(trace.request.id, file))
        .then((x) =>
          x.ok ? x.text() : Promise.resolve("Artifact is unavailable."),
        )
        .then((t) => {
          if (mounted) rawSet(t);
        })
        .catch(() => {
          if (mounted) rawSet("Could not load artifact.");
        });
    return () => {
      mounted = false;
    };
  }, [file, trace.request.id, section]);
  return (
    <aside className="inspect" aria-label="Evidence">
      <div className="sidehead">
        <b>Analysis details</b>
        <Icon title="Close details" click={close}>
          <X />
        </Icon>
      </div>
      <div className="seg">
        {["Overview", "Steps", "Code", "Flow"].map((x) => (
          <button
            key={x}
            onClick={() => set(x)}
            className={section === x ? "active" : ""}
          >
            {x}
          </button>
        ))}
      </div>
      <section className="scroll">
        <div className="runTop">
          <small>
            {r?.recorded
              ? "Recorded run"
              : running
                ? "In progress"
                : trace.error
                  ? "Stopped"
                  : "Analysis"}
          </small>
          {running && (
            <RunClock at={trace.events[0]?.at || trace.request.created} />
          )}
        </div>
        <h3
          className={longQuestion && !expandedQuestion ? "questionShort" : ""}
        >
          {trace.request.question || "Invited exploration"}
        </h3>
        {longQuestion && (
          <button
            aria-expanded={expandedQuestion}
            className="expandQuestion"
            onClick={() => expandQuestion(!expandedQuestion)}
          >
            {expandedQuestion ? "Show less" : "Full question"} <ChevronDown />
          </button>
        )}
        {trace.request.parent && (
          <div className="followStatus">
            {trace.request.repaired_from ? "Repaired view" : "Follow-up"}
            {r?.reused ? " · Reused data" : r ? " · New analysis" : ""}
          </div>
        )}
        {trace.error && (
          <div className="error" role="alert">
            {trace.error}
            <button onClick={() => set("Steps")}>
              View attempts <ChevronRight />
            </button>
          </div>
        )}
        {section === "Overview" && r && (
          <>
            <p className="finding">{r.summary}</p>
            <p className="datasetLine">
              {r.dataset_label ||
                (r.collection === "hci"
                  ? "Design fixation"
                  : "Research teams")}{" "}
              ·{" "}
              {r.work_ids?.length
                ? r.work_ids.length + " selected works"
                : "Full dataset"}
            </p>
            {[
              ["Method", r.method],
              ["Visualization", r.view],
              ["Data review", r.review],
            ].map(
              ([key, value]) =>
                value && (
                  <details key={key} className="fold">
                    <summary>{key}</summary>
                    <p>{value}</p>
                  </details>
                ),
            )}
            <button
              className="artifact"
              onClick={() => {
                fileSet("values.json");
                set("Code");
              }}
            >
              <FileText /> View values
            </button>
          </>
        )}
        {section === "Flow" && (
          <div className="runFlow">
            {trace.events
              .filter(
                (e) =>
                  e.message === "Model requested" ||
                  e.tool ||
                  e.message === "Checks passed" ||
                  e.message === "Execution check failed" ||
                  e.stage === "Router",
              )
              .map((e, i) => (
                <div
                  className={
                    e.message === "Model requested"
                      ? "flowRole"
                      : e.message === "Execution check failed"
                        ? "flowFail"
                        : ""
                  }
                  key={i}
                >
                  <strong>
                    {e.stage === "Router" ? "Model choice" : e.stage}
                  </strong>
                  <small>
                    {e.message} {e.model || e.tool || e.artifact}
                  </small>
                </div>
              ))}
          </div>
        )}
        {(section === "Steps" || (!r && section === "Overview")) && (
          <ol className="stepsList">
            {groups.map((events, k) => {
              const last = events[events.length - 1],
                tail = k === groups.length - 1,
                live = tail && running,
                rejected = events.some((v) =>
                  /failed|rejected|mismatch/i.test(v.message),
                );
              return (
                <li
                  key={k}
                  ref={tail ? latest : null}
                  className={
                    live ? "stepLive" : tail && trace.error ? "stepFailed" : ""
                  }
                >
                  <details>
                    <summary>
                      <span className="stageMark">
                        {live ? (
                          <span />
                        ) : tail && trace.error ? (
                          <CircleAlert />
                        ) : rejected ? (
                          <Undo2 />
                        ) : (
                          <Check />
                        )}
                      </span>
                      <span>
                        {last.stage}
                        {live && <small role="status">{last.message}</small>}
                        {!live && rejected && <small>Review attempts</small>}
                      </span>
                      <ChevronRight />
                    </summary>
                    {events.map((s, i) => (
                      <div className="eventEntry" key={i}>
                        <div className="steptop">
                          <time>
                            {new Date(s.at).toLocaleTimeString("en-GB")}
                          </time>
                        </div>
                        <div>{s.message}</div>
                        {s.attempt && <small>Attempt {s.attempt}　</small>}
                        {s.estimated_usd !== undefined && (
                          <small>Est. ${s.estimated_usd.toFixed(5)}</small>
                        )}
                        {s.call && (
                          <small>
                            Call {s.call} · {s.model}
                          </small>
                        )}
                        {s.seconds !== undefined && (
                          <small> · {s.seconds.toFixed(2)} s</small>
                        )}
                        {s.strategy && <p>{s.strategy}</p>}
                        {s.action && <p>Revision requested · {s.action}</p>}
                        {s.tool && <code>{s.tool}</code>}
                        {s.artifact &&
                          trace.artifacts?.includes(s.artifact) && (
                            <button
                              className="fileJump"
                              onClick={() => {
                                fileSet(s.artifact!);
                                set("Code");
                              }}
                            >
                              <FileText /> {s.artifact}
                            </button>
                          )}
                        {s.detail && (
                          <details>
                            <summary>Diagnostic</summary>
                            {s.detail}
                          </details>
                        )}
                      </div>
                    ))}
                  </details>
                </li>
              );
            })}
          </ol>
        )}
        {section !== "Code" && (
          <details className="fold metadata">
            <summary>Run details</summary>
            <dl>
              {[
                ["Run ID", trace.request.id],
                ["Parent", trace.request.parent],
                ["Repaired from", trace.request.repaired_from],
                ["Data", r?.data_id],
                ["Model", r?.model || trace.events.find((e) => e.model)?.model],
                [
                  "Est. cost",
                  r?.estimated_usd != null
                    ? "$" + r.estimated_usd.toFixed(4)
                    : null,
                ],
              ].map(
                ([label, value]) =>
                  value && (
                    <React.Fragment key={label}>
                      <dt>{label}</dt>
                      <dd>{value}</dd>
                    </React.Fragment>
                  ),
              )}
            </dl>
          </details>
        )}
        {section === "Code" && (
          <>
            <select
              aria-label="Run artifact"
              value={file}
              onChange={(e) => fileSet(e.target.value)}
            >
              {(
                trace.artifacts || [
                  "analysis.py",
                  "view.js",
                  "plan.json",
                  "catalog.json",
                  "review.json",
                  "browser.json",
                  "events.jsonl",
                ]
              ).map((f) => (
                <option key={f}>{f}</option>
              ))}
            </select>
            {file.endsWith(".png") ? (
              <img width="100%" src={artifactURL(trace.request.id, file)} />
            ) : (
              <pre>{raw}</pre>
            )}
            <a
              href={artifactURL(trace.request.id, file)}
              target="_blank"
              rel="noreferrer"
            >
              View full file ↗
            </a>
          </>
        )}
      </section>
    </aside>
  );
}

function typeStyle(i: Item): React.CSSProperties {
  return {
    fontSize:
      i.fontSize ||
      (i.role === "suggestion" || i.role === "task" ? 20 : i.role ? 23 : 17),
    fontFamily: i.font
      ? i.font === "Times New Roman"
        ? "var(--serif)"
        : i.font
      : i.type === "note"
        ? "var(--serif)"
        : "inherit",
    textAlign: i.align,
    fontWeight:
      (i.bold ?? ["question", "hypothesis"].includes(i.role || "")) ? 700 : 400,
    color: i.color,
  };
}
function Canvas() {
  const [session, setSession] = useState<Session>();
  const playback = replayOnly(session);
  const [offline, setConnectionIssue] = useState("");
  const shareReview = useShareReview(session, refresh);
  const [items, setItems] = useState<Item[]>(initial?.items || []);
  const [camera, setCamera] = useState<Camera>(initial?.camera || empty);
  const [selected, select] = useState(initial?.selected || "");
  const [selection, multi] = useState<string[]>([]);
  const [marquee, boxSelect] = useState<ReturnType<typeof extent>>();
  const [geometry, shape] = useState("Rectangle");
  const [shapes, shapeMenu] = useState(false);
  const [help, helpMenu] = useState(false);
  const [split, divide] = useState(0.5);
  const [pencil, pen] = useState<Partial<Item>>({ thickness: 2 });
  const [marker, highlight] = useState<Partial<Item>>({
    thickness: 16,
    color: "#edff14",
    opacity: 0.48,
  });
  const [guide, lineTo] = useState<[Point, Point]>();
  const [crop, cropping] = useState("");
  const [interact, insideObject] = useState("");
  const [hover, setHover] = useState("");
  const [editing, edit] = useState("");
  const [wireEdit, editWire] = useState("");
  const [tool, setTool] = useState<Tool>("select");
  const [inChart, enter] = useState("");
  const [runs, setRuns] = useState<Record<string, Trace>>({});
  const [focusId, focusOn] = useState("");
  const [left, sidebar] = useState(innerWidth > 950);
  const [right, panel] = useState(false);
  const [tab, switcher] = useState("Overview");
  const [tray, openTray] = useState("");
  const [popup, pop] = useState<Point | null>(null);
  const [prompt, write] = useState("");
  const [showSource, source] = useState(false);
  const [allLinks, showLinks] = useState(false);

  const [msg, tell] = useState("");
  const [waiting, wait] = useState(false);
  const [rubber, draw] = useState<Item | null>(null);
  const scene = useRef<HTMLDivElement>(null);
  const question = useRef<HTMLInputElement>(null);
  const scratch = useRef<HTMLTextAreaElement>(null);
  const active = items.find((i) => i.id === selected);
  const chosen = attached(items, selection.length ? selection : [selected]);
  const visible = items.filter(
    (i) => !i.markOnly && i.type !== "connector" && i.id !== focusId,
  );
  const hovered = visible.find(
    (i) =>
      i.id === hover &&
      i.type !== "area" &&
      i.type !== "stroke" &&
      i.id !== selected,
  );
  const selArea = items.find(
    (a) => a.type === "area" && active && inside(a, active),
  );
  const opened = items.find((i) => i.id === tray);
  const charts = items.filter((i) => i.type === "chart");
  const pendingTray = items.flatMap((i) =>
    (i.materials || []).flatMap((m) =>
      m.kind === "Analysis in progress" && m.run
        ? [{ id: m.run, area: i.id }]
        : [],
    ),
  );
  const [catalog, loadCatalog] = useState<Papers>({});
  const [privatePapers, updatePersonal] = useState<Papers>(() =>
    read("rc.private", {}),
  );
  const papers = { ...catalog, ...privatePapers };
  const [groups, organize] = useState<Groups>(() =>
    read("rc.groups", { "Reading list": [] }),
  );
  const [group, groupBy] = useState("Reading list");
  const [editions, curate] = useState<Issue[]>(() =>
    read(storage + ".issues", []),
  );
  const all = [...issues, ...editions];
  const [home, welcome] = useState(
    () =>
      location.search.includes("home") ||
      (!initial && !location.search.includes("desk")),
  );
  const [draftTables, previewing] = useState<Preview>();
  const [importId, setImport] = useState(() =>
    read<string>(storage + ".table", ""),
  );
  const storedTables = items.filter((i) => i.table);
  const imported = storedTables.find((i) => i.table?.id === importId)?.table;
  const [mode, profile] = useState(() =>
    read<string>(storage + ".profile", "pro"),
  );
  const [formatId, styling] = useState("");
  const [inkAt, attachTray] = useState<Point>();
  const [pinned, pin] = useState(false);
  const [decals, showDecals] = useState(false);
  const [paperKind, stock] = useState("Sticky note");
  const [papersOpen, paperMenu] = useState(false);
  const writing = ["pencil", "marker", "fine", "fountain"].includes(tool);
  const inkStyle = tool === "marker" ? marker : pencil;
  const [mapShown, showMap] = useState(false);
  const [bookmarks, mark] = useState(() =>
    read<{ name: string; camera: Camera }[]>(storage + ".marks", []),
  );
  const [present, presenting] = useState(-1);
  const cameraBefore = useRef(camera);
  useEffect(() => {
    localStorage.setItem(storage + ".marks", JSON.stringify(bookmarks));
  }, [bookmarks]);
  useEffect(() => {
    localStorage.setItem(storage + ".profile", JSON.stringify(mode));
    localStorage.setItem(storage + ".table", JSON.stringify(importId));
  }, [mode, importId]);
  const chartStyles = charts
    .map((i) => i.id + JSON.stringify(i.appearance))
    .join();
  useEffect(() => {
    for (const i of charts) applyFigure(i);
  }, [chartStyles]);
  function addTables(data: TableSet) {
    const size = { w: 356, h: 224 };
    const coordinates = items.length
      ? adjacent(active || items[items.length - 1], items, size)
      : spot(size.w, size.h);
    place({
      id: uuid(),
      type: "dataset",
      table: data,
      text: data.label,
      ...coordinates,
      ...size,
    });
    setImport(data.id);
    previewing(undefined);
    source(false);
    welcome(false);
  }
  function presentAt(index: number) {
    if (index < 0) {
      presenting(-1);
      setCamera(cameraBefore.current);
      return;
    }
    if (present < 0) cameraBefore.current = camera;
    const views = bookmarks.length
      ? bookmarks
      : visible.map((i) => ({
          name: i.text,
          camera: {
            zoom: Math.min(
              (innerWidth - 100) / i.w,
              (innerHeight - 180) / i.h,
              1.65,
            ),
            x: 0,
            y: 0,
          },
        }));
    if (!views.length) return tell("Add an object or save a view first.");
    index = index % views.length;
    const v = views[index].camera;
    setCamera(
      bookmarks.length
        ? v
        : {
            ...v,
            x: innerWidth / 2 - mid(visible[index]).x * v.zoom,
            y: (innerHeight - 110) / 2 - mid(visible[index]).y * v.zoom,
          },
    );
    presenting(index);
  }
  function arrange() {
    const pieces = (chosen.length > 1 ? chosen : visible).filter(
      (t) =>
        !t.locked &&
        !t.bound &&
        !["area", "stroke", "connector"].includes(t.type),
    );
    if (pieces.length < 2) return tell("Select at least two movable objects.");
    const b = bounds(pieces),
      dx = Math.max(...pieces.map((t) => t.w)) + 60,
      dy = Math.max(...pieces.map((t) => t.h)) + 72,
      n = Math.ceil(Math.sqrt(pieces.length));
    const offsets = pieces.map((q, i) => ({
      x: b.x + (i % n) * dx - q.x,
      y: b.y + Math.floor(i / n) * dy - q.y,
    }));
    const next = items.map((t) => {
      const i = pieces.findIndex((k) => k.id === (t.bound || t.id));
      return i < 0 ? t : { ...t, x: t.x + offsets[i].x, y: t.y + offsets[i].y };
    });
    remember();
    setItems(next);
    centre(next.filter((t) => pieces.some((p) => p.id === t.id)));
  }
  const [captionAt, caption] = useState<Point>();
  const [shot, setShot] = useState<Capture>(),
    [savingShot, saving] = useState(false);
  const capturing = useRef<string>("");
  const [pathId, editPath] = useState(""),
    [dirty, drawn] = useState(false);
  const editingPath = items.find((t) => t.id === pathId && t.knots);
  const penControl = useRef<PenActions>(null);
  const [penVersion, restartPen] = useState(0);
  function endPath() {
    drawn(false);
    editPath("");
    setTool(shot ? "pencil" : "select");
    restartPen((k) => k + 1);
  }
  function beginShot(i: Item) {
    const frame = scene.current?.querySelector<HTMLIFrameElement>(
      'article[data-run="' + CSS.escape(i.id) + '"] iframe.viz',
    );
    if (!frame || !runs[i.id]?.result) return;
    const b = frame.getBoundingClientRect(),
      p = pos({ clientX: b.left, clientY: b.top });
    const snap: Capture = {
      id: i.id,
      ...p,
      w: b.width / camera.zoom,
      h: b.height / camera.zoom,
      captured: new Date().toISOString(),
      marks: [],
      redo: [],
    };
    capturing.current = i.id;
    setShot(snap);
    enter("");
    choose(i.id);
    captureFrame(i.id)
      .then((data) =>
        setShot((s) => (s?.captured === snap.captured ? { ...s, ...data } : s)),
      )
      .catch((e) => {
        if (capturing.current === i.id) {
          capturing.current = "";
          setShot(undefined);
          setTool("select");
          drawn(false);
          tell(e.message);
        }
      });
    return snap;
  }
  function firstKnot(p: Point) {
    if (shot || editingPath) return;
    const card = [...visible]
      .reverse()
      .find((i) => i.type !== "area" && i.type !== "stroke" && inBox(i, p));
    if (card?.type === "chart" && inBox(previewBox(card), p)) beginShot(card);
  }
  function markShot(mark: Item) {
    setShot((s) => s && { ...s, marks: [...s.marks, mark], redo: [] });
  }
  function finishPath(i: Item) {
    if (shot) {
      markShot(i);
      drawn(false);
      restartPen((k) => k + 1);
      return;
    }
    if (editingPath) patch(i, editingPath);
    else {
      const host = [...visible]
        .reverse()
        .find(
          (a) =>
            !["area", "stroke", "chart"].includes(a.type) &&
            i.knots!.every((k) => inBox(a, { x: i.x + k.x, y: i.y + k.y })),
        );
      place({ ...i, bound: host?.id }, false);
    }
    endPath();
  }
  function changeShot(forward = false) {
    if (
      tool === "fountain" &&
      (forward ? penControl.current?.redo() : penControl.current?.undo())
    )
      return;
    setShot((s) => {
      if (!s) return;
      const src = forward ? s.redo : s.marks,
        dest = forward ? s.marks : s.redo;
      if (!src.length) return s;
      return {
        ...s,
        [forward ? "redo" : "marks"]: src.slice(0, -1),
        [forward ? "marks" : "redo"]: [...dest, src[src.length - 1]],
      };
    });
  }
  function dismissShot() {
    capturing.current = "";
    setShot(undefined);
    setTool("select");
    drawn(false);
    editPath("");
    enter("");
    attachTray(undefined);
    caption(undefined);
  }
  async function saveShot() {
    if (!shot?.image || savingShot || captionAt) return;
    const host = items.find((q) => q.id === shot.id);
    if (!host) return;
    saving(true);
    try {
      const asset = await saveAsset(shot.image);
      const size = { w: shot.w, h: shot.h };
      const card: Item = {
        type: "snapshot",
        id: uuid(),
        source: host.id,
        captured: shot.captured,
        raster: shot.raster,
        asset,
        ...size,
        ...adjacent(host, items, size),
        text: host.text,
      };
      const marks = shot.marks.map((m) => ({
        ...m,
        bound: card.id,
        x: m.x - shot.x + card.x,
        y: m.y - shot.y + card.y,
      }));
      const next = [...current.current, card, ...marks];
      localStorage.setItem(
        storage,
        JSON.stringify({ items: next, camera, selected: card.id }),
      );
      remember();
      setItems(next);
      dismissShot();
      choose(card.id);
      centre([host, card]);
    } catch {
      tell("Snapshot not saved. Check browser storage and try again.");
    } finally {
      saving(false);
    }
  }
  useEffect(() => {
    if (!shot) return;
    function key(e: KeyboardEvent) {
      if (e.target instanceof HTMLInputElement) return;
      if (tool === "fountain" && dirty) return;
      if (e.key === "Escape" && !savingShot) {
        if (shot?.marks.length) setTool("pencil");
        else dismissShot();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z")
        changeShot(e.shiftKey);
      else if (e.key.toLowerCase() === "p") setTool("pencil");
      else if (e.key.toLowerCase() === "m") setTool("marker");
      else if (e.key === "Tab" || e.key === "Enter") return;
      e.stopImmediatePropagation();
      e.preventDefault();
    }
    window.addEventListener("keydown", key, true);
    return () => window.removeEventListener("keydown", key, true);
  }, [shot, tool, dirty, savingShot]);

  function exportDrawing(i: Item, png = false) {
    downloadDrawing(i, items, png).catch(() =>
      tell(
        "Could not export. Check that the drawing is available in this browser.",
      ),
    );
  }
  function resumeSnapshot(i: Item) {
    const host = items.find((t) => t.id === i.source && t.type === "chart");
    if (host) {
      choose(host.id);
      centre([host]);
      enter(host.id);
    } else {
      const r = session?.history.find((v) => v.id === i.source);
      if (r) addResult(r);
      else tell("The original run is unavailable.");
    }
  }

  const [collection, switchData] = useState<"main" | "hci">(() =>
    read(storage + ".data", "main"),
  );
  const [pages, bookmark] = useState<Record<string, number>>(() =>
    read(storage + ".pages", {}),
  );
  const [cutQuestion, askCut] = useState<{ clip: Item; text: string }>();
  async function explain() {
    if (!cutQuestion?.clip.clip || !cutQuestion.text.trim() || waiting) return;
    const { clip: card, text } = cutQuestion,
      c = card.clip!;
    wait(true);
    try {
      const result = await api<{
        answer: string;
        pages: number[];
        next_question: string;
      }>(
        "read",
        {
          title: (papers[c.work]?.title || c.version).slice(0, 600),
          question: text,
          passages: { [c.page]: card.text.slice(0, 15000) },
        },
        true,
      );
      record("Question", text);
      const size = { w: 345, h: 250 };
      const anchor =
        (card.markOnly &&
          items.find((i) => i.type === "paper" && i.work === c.work)) ||
        card;
      const answer: Item = {
        ...size,
        ...adjacent(anchor, items, size),
        type: "note",
        id: uuid(),
        text: result.answer,
        role: "interpretation",
        source: "Agent interpretation · p. " + c.page,
        origin: { from: card.id, ids: [c.work], filter: text },
      };
      const suggestion: Item = {
        ...answer,
        id: uuid(),
        y: answer.y + answer.h + 74,
        h: 185,
        text: result.next_question,
        original: result.next_question,
        role: "suggestion",
        origin: { from: card.id, ids: [c.work], filter: text },
      };
      const extra = result.next_question.trim()
        ? [
            suggestion,
            connection(anchor, suggestion, uuid(), "Suggested check"),
          ]
        : [];
      remember();
      setItems((old) => [...old, answer, ...extra]);
      choose(answer.id);
      centre([
        ...(anchor.markOnly || anchor.id === focusId ? [] : [anchor]),
        answer,
        ...extra.slice(0, 1),
      ]);
      askCut(undefined);
      write("");
    } catch (err) {
      tell(String(err));
    } finally {
      refresh();
      wait(false);
    }
  }
  const [budget, setBudget] = useState(2);
  const [target, setTarget] = useState<{ id: string }>();
  function jumpTo(id: string) {
    setTarget(id ? { id } : undefined);
  }
  const lastShelf = useRef(left);
  const positions = useRef(
    new Map<string, { current: ReadingPosition | undefined }>(),
  );
  const [dismiss, hide] = useState("");
  const [relation, relate] = useState(false);
  const [picked, pick] = useState<string[]>([]);
  const [connect, startLine] = useState("");
  const [review, plan] = useState<{
    text: string;
    area?: Item;
    focus?: Item;
    free: boolean;
    parent?: string;
    ids: string[];
    collection: "main" | "hci";
    data?: { id: string; label: string };
    notes: string[];
    context: string[];
  }>();
  const upload = useRef<HTMLInputElement>(null);
  function pickFiles(onlyPDF = false) {
    if (!upload.current) return;
    upload.current.accept =
      onlyPDF || replaySite
        ? ".pdf,application/pdf"
        : ".csv,.tsv,.json,.jsonl,.pdf,.txt,image/jpeg,image/png,image/gif,image/webp";
    upload.current.click();
  }
  const space = useRef(false);
  const undo = useRef<Item[][]>([]),
    redo = useRef<Item[][]>([]);
  const current = useRef(items);
  current.current = items;
  const fixed = items.find((i) => i.id === focusId && i.spread);
  const expanded = new Set(
    items.filter((i) => i.type === "paper").map((i) => i.work!),
  );
  const detailId =
    active?.work ||
    active?.clip?.work ||
    (inChart && picked.length === 1 ? picked[0] : undefined);
  const about = detailId && detailId !== dismiss ? papers[detailId] : undefined;
  function remember() {
    undo.current = [...undo.current.slice(-39), current.current];
    redo.current = [];
  }
  function travel(forward = false) {
    const src = forward ? redo : undo,
      dst = forward ? undo : redo,
      old = src.current.pop();
    if (!old) return;
    dst.current.push(current.current);
    setItems(old);
    choose();
    if (focusId && !old.find((i) => i.id === focusId && i.spread)) exitFocus();
    openTray("");
  }
  function saveGroup(k: string, ids: string[] = []) {
    groupBy(k);
    organize((x) => ({ ...x, [k]: unique([...(x[k] || []), ...ids]) }));
    if (ids.length) tell("Saved to " + k);
  }
  const collect = (ids: string[]) => saveGroup(group, ids);
  function turn(k: string, n: number) {
    bookmark((x) => ({ ...x, [k]: n }));
  }
  function place(i: Item, move = true) {
    remember();
    setItems((old) => [...old, i]);
    choose(i.id);
    if (move) centre([i]);
  }
  function spot(w: number, h: number) {
    const p = viewport();
    return { x: p.x - w / 2, y: p.y - h / 2 };
  }
  function showIssue(i: Issue, at?: Point) {
    if (i.kind !== "local") switchData(i.kind);
    const old = items.find((x) => x.type === "issue" && x.source === i.id);
    if (old) {
      choose(old.id);
      centre([old]);
      return;
    }
    place(
      {
        id: uuid(),
        type: "issue",
        text: i.title,
        source: i.id,
        closed: !!at,
        ...(at ||
          (!items.length
            ? spot(792, 530)
            : adjacent(items.at(-1)!, items, { w: 792, h: 530 }))),
        w: at ? 332 : 792,
        h: at ? 440 : 530,
      },
      !at,
    );
  }
  function take(
    ids: string[],
    from?: string,
    at?: Point,
    orig?: Selection,
    spread = false,
  ) {
    const known = unique(ids.filter((id) => papers[id]));
    if (!known.length) return;
    const base = items.find((i) => i.id === from),
      many = known.length > 1;
    const size = many
      ? { w: 310, h: Math.min(396, 57 + known.length * 55) }
      : spread
        ? { w: 588, h: 666 }
        : { w: 278, h: 168 };
    const anchor = base || active || visible.at(-1);
    const pos =
      at || (anchor ? adjacent(anchor, items, size) : spot(size.w, size.h));
    const origin =
      orig ||
      (base?.type === "chart" && runs[base.id]?.result
        ? {
            from: base.id,
            ids: known,
            filter: runs[base.id].result!.question,
            hash: runs[base.id].result!.data_id,
          }
        : undefined) ||
      base?.origin ||
      (base ? { ids: known, from: base.id, filter: base.text } : undefined);
    const item: Item = many
      ? {
          ...pos,
          ...size,
          id: uuid(),
          type: "stack",
          text: known.length + " papers",
          ids: known,
          origin,
        }
      : { ...paperItem(papers[known[0]], pos, origin), ...size, spread };
    place(item, !at);
    return item;
  }
  function openPaper(id: string, n?: number, prefer?: Item) {
    if (papers[id]) record("Paper", papers[id].title);
    jumpTo(n ? active?.id || "" : "");
    if (n) turn(id, n);
    const item =
      prefer || items.find((i) => i.work === id && i.type === "paper");
    if (!item) {
      return take([id], active?.id, undefined, undefined, true);
    }
    const next = item.spread ? item : { ...item, spread: true, w: 588, h: 666 };
    if (!item.spread) {
      remember();
      update(item.id, next);
    }
    choose(item.id);
    insideObject(item.id);
    centre([next]);
    return next;
  }
  function focusPaper(id: string, card?: Item) {
    const item = openPaper(id, undefined, card);
    if (!item) return;
    if (!focusId) lastShelf.current = left;
    focusOn(item.id);
    sidebar(false);
    panel(false);
    openTray("");
    insideObject("");
    const others = items.filter(
      (t) => !t.markOnly && t.type !== "connector" && t.id !== item.id,
    );
    if (others.length) centre(others, false, innerWidth * split, false);
  }
  function locate(i: Item) {
    const source = items.find((x) => x.id === i.origin?.from);
    if (source?.markOnly && source.clip) {
      openPaper(source.clip.work, source.clip.page);
      jumpTo(source.id);
      return;
    }
    if (source) {
      choose(source.id);
      centre([source]);
      return;
    }
    const r = session?.history.find((x) => x.id === i.origin?.from);
    if (r) addResult(r);
    else tell("Source is no longer on this canvas.");
  }
  function exitFocus() {
    if (focusId) {
      sidebar(lastShelf.current);
      if (fixed) centre([fixed], lastShelf.current, 0);
    }
    focusOn("");
  }
  async function halt(id: string) {
    try {
      await api("runs/" + id + "/stop", {});
      tell("Stop requested. A call already in progress may finish.");
    } catch (e) {
      tell(String(e));
    }
  }
  function revealMark(t: Item, at?: Point) {
    const paper = items.find(
      (i) => i.type === "paper" && i.work === t.clip?.work,
    );
    if (!t.markOnly) {
      choose(t.id);
      centre([t]);
      return;
    }
    const next = {
      ...t,
      ...(at || (paper ? adjacent(paper, items, t) : spot(t.w, t.h))),
      markOnly: false,
    };
    remember();
    setItems((old) => [
      ...old.map((i) => (i.id === t.id ? next : i)),
      ...(paper ? [connection(paper, next, uuid(), "Extracted from")] : []),
    ]);
    choose(t.id);
    if (!at) centre(paper && !fixed ? [paper, next] : [next]);
  }
  function renderReader(i: Item, isFocus: boolean) {
    const p = papers[i.work!];
    if (!p) return null;
    let position = positions.current.get(i.id);
    if (!position) {
      position = { current: undefined };
      positions.current.set(i.id, position);
    }
    return (
      <Reader
        position={position}
        openLocal={() => pickFiles(true)}
        playback={playback}
        confirmShare={shareReview.confirm}
        refreshUsage={refresh}
        target={target}
        engage={() => insideObject(i.id)}
        modify={(item, clip) => (clip ? patch({ clip }, item) : remove(item))}
        share={(t) => {
          choose(t.markOnly ? i.id : t.id);
          askCut({ clip: t, text: "" });
        }}
        reveal={revealMark}
        key={p.id}
        paper={p}
        page={pages[p.id] || 1}
        turn={(n) => turn(p.id, n)}
        focus={isFocus}
        close={() => {
          remember();
          exitFocus();
          update(i.id, { spread: false, w: 278, h: 168 });
          choose(i.id);
          centre(
            [{ ...i, w: 278, h: 168 }],
            isFocus ? lastShelf.current : left,
            0,
          );
        }}
        toggle={() => (isFocus ? exitFocus() : focusPaper(p.id, i))}
        clips={items.filter((t) => t.clip?.work === p.id)}
        jump={(t) => {
          choose(t.id);
          centre([t]);
        }}
        extract={(clip, text, action = "extract", at?: Point) => {
          const w = clip.asset ? 384 : 310,
            h = clip.asset
              ? Math.max(40, Math.round(w * (clip.ratio || 1)))
              : Math.min(
                  365,
                  Math.max(195, 134 + Math.ceil(text.length / 26) * 25),
                );
          const markOnly = action === "mark" || action === "ask";
          const next: Item = {
            type: "clip",
            id: uuid(),
            clip,
            text,
            w,
            h,
            markOnly,
            ...(at || adjacent(i, items, { w, h })),
            origin: { from: i.id, filter: p.title, ids: [p.id] },
          };
          remember();
          setItems((old) => [
            ...old,
            next,
            ...(markOnly
              ? []
              : [connection(i, next, uuid(), "Extracted from")]),
          ]);
          if (action === "ask") {
            askCut({ clip: next, text: "" });
            return;
          }
          if (markOnly) {
            tell(
              "Mark saved on page " +
                clip.page +
                ". Select it to extract or edit.",
            );
            return;
          }
          choose(next.id);
          if (!at) centre(isFocus ? [next] : [i, next]);
        }}
        tell={tell}
      />
    );
  }
  async function bring(files: File[], raw: string, at?: Point) {
    const isPDF = (f: File) =>
      f.type === "application/pdf" || /\.pdf$/i.test(f.name);
    if (
      replaySite &&
      files.some((f) => !isPDF(f) || /\.(csv|tsv|json|jsonl)$/i.test(f.name))
    )
      return tell(
        "The replay opens local PDFs only. Other imports require a private invitation.",
      );
    try {
      const tables = files.filter((f) =>
        /\.(csv|tsv|json|jsonl)$/i.test(f.name),
      );
      if (tables.length) {
        if (tables.length !== files.length)
          throw Error("Import tables separately from documents.");
        previewing(await preview(tables));
        return;
      }
      if (!files.length) {
        const value = raw.trim();
        if (!value) return;
        const p = findLink(value, papers);
        if (!p) {
          note(at || spot(250, 132), value, undefined, true);
          return;
        }
        record("Link", p.title);
        if (!papers[p.id]) updatePersonal((prev) => ({ ...prev, [p.id]: p }));
        const pos =
          at ||
          (active
            ? adjacent(active, items, { w: 278, h: 168 })
            : spot(278, 168));
        const item = paperItem(p, pos);
        place(
          hasPDF(p) ? { ...item, spread: true, w: 588, h: 666 } : item,
          !at,
        );
        return;
      }
      const batch: Item[] = [];
      for (const f of files) {
        if (f.size > 80000000) {
          tell("Choose a file smaller than 80 MB.");
          continue;
        }
        const pt = at || spot(280, 170),
          where = { x: pt.x + batch.length * 332, y: pt.y };
        if (isPDF(f)) {
          if (!(await f.slice(0, 1024).text()).includes("%PDF-")) {
            tell("Choose a valid PDF file.");
            continue;
          }
          const file = await saveAsset(f);
          record("File", f.name);
          const p: Paper = {
            id: "local-" + file,
            title: f.name,
            file,
            field: "Local PDF",
            version: "Local file · " + f.name,
            collection: "personal",
            by: [],
          };
          updatePersonal((prev) => ({ ...prev, [p.id]: p }));
          const item = paperItem(p, where);
          batch.push(
            files.length === 1
              ? { ...item, spread: true, w: 588, h: 666 }
              : item,
          );
        } else if (/^image\/(png|webp|jpeg|gif)$/.test(f.type)) {
          const img = await createImageBitmap(f),
            w = 310,
            h = (w * img.height) / img.width;
          img.close();
          batch.push({
            id: uuid(),
            type: "asset",
            text: f.name || "Pasted image",
            source: "Unknown source",
            asset: await saveAsset(f),
            w,
            h,
            ...where,
          });
        } else if (f.type === "text/plain" || /\.txt$/i.test(f.name)) {
          batch.push({
            id: uuid(),
            type: "text",
            text: (await f.text()).slice(0, 50000),
            w: 280,
            h: 170,
            ...where,
          });
        } else tell("Import a PDF, plain text, PNG, GIF, JPEG or WebP file.");
      }
      if (batch.length) {
        if (batch.some((item) => item.type === "paper")) {
          welcome(false);
          if (location.search.includes("home"))
            window.history.replaceState(null, "", "?desk");
        }
        remember();
        setItems((old) => [...old, ...batch]);
        choose(batch[0].id);
        if (!at) centre(batch);
      }
    } catch {
      tell("Import failed. Check the file and available browser storage.");
    }
  }
  async function exportSelection() {
    const range =
      active?.id === focusId
        ? visible
        : active?.attach
          ? items.filter((t) => active.attach?.includes(t.id) || t === active)
          : chosen.length > 1
            ? chosen
            : active
              ? active.type === "area"
                ? [active, ...visible.filter((i) => inside(active, i))]
                : [active]
              : visible;
    const included = new Set(range.map((i) => i.id));
    const wires = items.filter(
      (i) =>
        i.attach &&
        !included.has(i.id) &&
        i.attach.every((id) => included.has(id)),
    );
    if (!range.length) return tell("Select canvas material to export.");
    try {
      await exportPng(scene.current!.querySelector(".world")!, [
        ...range,
        ...wires,
      ]);
    } catch {
      tell(
        "Export failed. Wait for the content to load and try a smaller selection.",
      );
    }
  }
  useEffect(() => {
    api<Paper[]>("papers")
      .then((rows) =>
        loadCatalog(Object.fromEntries(rows.map((p) => [p.id, p]))),
      )
      .catch((e) => tell(e.message));
  }, []);
  useEffect(() => {
    try {
      localStorage.setItem("rc.groups", JSON.stringify(groups));
      localStorage.setItem("rc.private", JSON.stringify(privatePapers));
      localStorage.setItem(storage + ".pages", JSON.stringify(pages));
      localStorage.setItem(storage + ".issues", JSON.stringify(editions));
      localStorage.setItem(storage + ".data", JSON.stringify(collection));
    } catch {
      tell("Local storage full. Export your work before closing.");
    }
  }, [groups, privatePapers, pages, editions, collection]);
  useEffect(() => {
    const editable = (e: Event) =>
      e.target instanceof Element &&
      !!e.target.closest("input,textarea,select,[contenteditable]");
    const paste = (e: ClipboardEvent) => {
      if (
        editable(e) ||
        home ||
        showSource ||
        review ||
        cutQuestion ||
        !e.clipboardData
      )
        return;
      e.preventDefault();
      bring(
        [...Array.from(e.clipboardData.files)],
        e.clipboardData.getData("text/plain"),
      );
    };
    const shortcut = (e: KeyboardEvent) => {
      if (capturing.current) return;
      if (present >= 0) {
        if (e.key === "Escape") presentAt(-1);
        if (e.key === "ArrowRight") presentAt(present + 1);
        if (e.key === "ArrowLeft") presentAt(Math.max(0, present - 1));
        return;
      }
      if (draftTables) {
        if (e.key === "Escape") {
          e.stopImmediatePropagation();
          previewing(undefined);
        }
        return;
      }
      if (home) {
        if (e.key === "Escape") welcome(false);
        return;
      }
      if (e.key === "Escape") {
        showDecals(false);
        paperMenu(false);
        styling("");
      }
      if (e.key === "Escape") {
        if (
          editing ||
          (interact && interact !== focusId) ||
          crop ||
          help ||
          shapes ||
          inChart
        ) {
          insideObject("");
          cropping("");
          helpMenu(false);
          shapeMenu(false);
          return;
        }
        askCut(undefined);
        if (!review && !cutQuestion && !showSource && !editable(e)) exitFocus();
        pick([]);
        plan(undefined);
        welcome(false);
        startLine("");
      }
      if (editable(e) || home || showSource || review || cutQuestion) return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "g") {
        e.preventDefault();
        if (chosen.length > 1) {
          remember();
          const group = e.shiftKey ? undefined : uuid();
          setItems(
            items.map((i) => (chosen.includes(i) ? { ...i, group } : i)),
          );
        }
        return;
      }
      if (
        (e.ctrlKey || e.metaKey) &&
        e.key.toLowerCase() === "d" &&
        chosen.length &&
        !chosen.some((i) => i.type === "chart")
      ) {
        e.preventDefault();
        const mapping = new Map(chosen.map((i) => [i.id, uuid()]));
        const groups = new Map(
          chosen.filter((i) => i.group).map((i) => [i.group!, uuid()]),
        );
        const copies = chosen.map((i) => ({
          ...i,
          id: mapping.get(i.id)!,
          x: i.x + 32,
          y: i.y + 32,
          group: groups.get(i.group || ""),
          bound: mapping.get(i.bound || ""),
        }));
        for (const wire of items)
          if (wire.attach?.every((id) => mapping.has(id)))
            copies.push({
              ...wire,
              id: uuid(),
              x: wire.x + 32,
              y: wire.y + 32,
              bound: undefined,
              group: undefined,
              attach: wire.attach.map((k) => mapping.get(k)!) as [
                string,
                string,
              ],
            });
        remember();
        setItems([...items, ...copies]);
        choose(copies[0].id);
        multi([...mapping.values()]);
        return;
      }
      if (
        e.code === "Space" &&
        !(
          e.target instanceof HTMLButtonElement &&
          e.target.matches(":focus-visible")
        )
      ) {
        space.current = true;
        e.preventDefault();
        document.body.classList.add("spacePan");
      }
      if (!e.metaKey && !e.ctrlKey && e.key === "f") fit();
      if (
        !e.metaKey &&
        !e.ctrlKey &&
        e.key.toLowerCase() === "b" &&
        e.shiftKey &&
        !fixed
      )
        sidebar(!left);
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
        e.preventDefault();
        travel(e.shiftKey);
      }
      if (
        (e.key === "Delete" || e.key === "Backspace") &&
        !window.getSelection()?.toString()
      ) {
        e.preventDefault();
        remove();
      }
    };
    const release = () => {
      space.current = false;
      document.body.classList.remove("spacePan");
    };
    const receive = (e: MessageEvent) => {
      const frame = scene.current?.querySelector<HTMLIFrameElement>(
        "article.live iframe",
      );
      if (
        !inChart ||
        !frame ||
        e.source !== frame.contentWindow ||
        e.data?.channel !== "canvas-selection"
      )
        return;
      if (e.data.exit) {
        enter("");
        pick([]);
        window.focus();
        return;
      }
      if (!Array.isArray(e.data.ids)) return;
      const ids = unique(
        (e.data.ids as unknown[])
          .slice(0, 320)
          .filter(
            (id): id is string =>
              typeof id === "string" && Object.hasOwn(catalog, id),
          ),
      );
      if (!ids.length) return;
      hide("");
      relate(!e.data.add && e.data.relation === true && ids.length === 2);
      pick((old) => (e.data.add ? unique([...old, ...ids]) : ids));
    };
    window.addEventListener("message", receive);
    window.addEventListener("paste", paste);
    window.addEventListener("keydown", shortcut);
    window.addEventListener("keyup", release);
    window.addEventListener("blur", release);
    return () => {
      window.removeEventListener("message", receive);
      window.removeEventListener("paste", paste);
      window.removeEventListener("keydown", shortcut);
      window.removeEventListener("keyup", release);
      window.removeEventListener("blur", release);
    };
  });
  function areaInfo(a: Item) {
    const content = items.filter(
      (i) => inside(a, i) && !["shape", "connector", "stroke"].includes(i.type),
    );
    const sig = JSON.stringify(content.map((i) => [i.id, i.text, i.ids]));
    return { sig, content, updated: !!content.length && a.observed !== sig };
  }

  function update(id: string, patch: Partial<Item>) {
    setItems((old) => old.map((i) => (i.id === id ? { ...i, ...patch } : i)));
  }
  function choose(id = "") {
    editWire("");
    if (id !== selected) switcher("Overview");
    select(id);
    multi([]);
    showDecals(false);
    paperMenu(false);
    styling("");
    cropping("");
    insideObject("");
    shapeMenu(false);
    hide("");
    pick([]);
    enter("");
    edit("");
    pop(null);
  }
  function centre(
    target: Item[],
    side = left,
    reserved = fixed ? innerWidth * split : 0,
    reservePanel = right,
  ) {
    if (!target.length) return;
    const b = bounds(target),
      w = innerWidth - (side ? 256 : 0) - (reservePanel ? 345 : 0) - reserved,
      h = innerHeight - 70;
    const z = Math.max(0.18, Math.min(1, (w - 65) / b.w, (h - 164) / b.h));
    setCamera({
      x: reserved + (side ? 256 : 0) + w / 2 - (b.x + b.w / 2) * z,
      y: Math.max(62, (h - 54 - b.h * z) / 2) - b.y * z,
      zoom: z,
    });
  }
  function fit() {
    if (visible.length) centre(visible);
    else setCamera(empty);
  }
  function addResult(r: Question & { title?: string }) {
    const existing = items.find((i) => i.id === r.id);
    const parent = items.find((i) => i.id === r.parent);
    const pos = parent
      ? adjacent(parent, items)
      : items.length
        ? adjacent(items[items.length - 1], items)
        : { x: 0, y: 0 };
    const newItem: Item = existing || {
      ...pos,
      ...graphSize,
      id: r.id,
      text: r.title || r.question || "Invited exploration",
      type: "chart",
    };
    if (!existing) remember();
    if (!existing) setItems((x) => [...x, newItem]);
    choose(r.id);
    centre(parent ? [parent, newItem] : [newItem]);
  }
  async function compareParent(r: Result) {
    if (!r.parent) return;
    try {
      const child = items.find((i) => i.id === r.id);
      const source = items.find((i) => i.id === r.parent);
      if (!child) return;
      if (source) {
        centre([source, child]);
        choose(child.id);
        return;
      }
      const earlier = (await api<Trace>("runs/" + r.parent)).result;
      if (!earlier) return tell("Parent no longer available");
      const position = { x: child.x - child.w - 68, y: child.y };
      while (
        items.some(
          (t) =>
            t.type !== "area" &&
            t.x < position.x + child.w + 16 &&
            t.y < position.y + child.h + 16 &&
            t.x + t.w + 16 > position.x &&
            t.y + t.h + 16 > position.y,
        )
      )
        position.y += child.h + 56;
      const placedParent: Item = {
        ...position,
        ...graphSize,
        id: earlier.id,
        type: "chart",
        text: earlier.title,
      };
      setItems((old) =>
        old.some((t) => t.id === earlier.id) ? old : [...old, placedParent],
      );
      centre([placedParent, child]);
      choose(child.id);
    } catch (e) {
      tell(String(e));
    }
  }
  const dataset = useRef(collection);
  dataset.current = collection;
  const latestFetch = useRef(0);
  const started = useRef(false);
  function refresh() {
    const version = ++latestFetch.current;
    api<Session>(
      "session?collection=" +
        dataset.current +
        "&project=" +
        encodeURIComponent(project.id),
    )
      .then((s) => {
        if (latestFetch.current !== version) return;
        setConnectionIssue("");
        setSession(s);
        if (
          !started.current &&
          !replaySite &&
          !s.visitor_until &&
          !initial &&
          !current.current.length &&
          project.id === "default"
        )
          showIssue(issues[0]);
        started.current = true;
      })
      .catch((e) => {
        if (latestFetch.current === version)
          setConnectionIssue(
            e instanceof TypeError ? "Cannot reach TraceLeaf." : e.message,
          );
      });
  }

  useEffect(() => refresh(), [collection]);
  useEffect(() => {
    if (!session?.visitor_until) return;
    // Recheck server time when returning to a trial tab; never repeat a POST.
    const onFocus = () => {
      if (!document.hidden) refresh();
    };
    document.addEventListener("visibilitychange", onFocus);
    return () => document.removeEventListener("visibilitychange", onFocus);
  }, [session?.visitor_until, collection]);
  useEffect(() => {
    if (session)
      try {
        localStorage.setItem(
          storage,
          JSON.stringify({ items, camera, selected }),
        );
      } catch {
        tell("Local storage full. Export before leaving.");
      }
  }, [items, camera, selected, !!session]);
  const { problems, reconnect } = useProgress(
    [
      ...charts
        .filter((i) => !runs[i.id]?.result && !runs[i.id]?.error)
        .map((i) => i.id),
      ...pendingTray.map((m) => m.id),
    ],
    (id, t) => {
      const chart = charts.find((i) => i.id === id);
      if (chart) setRuns((old) => ({ ...old, [id]: t }));
      if (!t.result && !t.error) return;
      if (chart && t.result) update(id, { text: t.result.title });
      const tray = pendingTray.find((m) => m.id === id);
      const area = tray?.area || chart?.area;
      if (area && (tray || t.result)) {
        const additions = t.materials.map((m) => ({ ...m, run: id }));
        if (tray)
          additions.unshift({
            kind: t.result ? "Analysis" : "Issue",
            text: t.result?.title || t.error || "Stopped",
            run: id,
          });
        setItems((old) =>
          old.map((i) =>
            i.id === area
              ? {
                  ...i,
                  materials: [
                    ...(i.materials || []).filter((m) => m.run !== id),
                    ...additions,
                  ],
                }
              : i,
          ),
        );
        if (additions.length)
          tell(
            t.error
              ? "Exploration stopped. See Materials."
              : "New materials available in the study area.",
          );
      }
      refresh();
    },
  );
  function viewport(): Point {
    return {
      x:
        ((innerWidth +
          (fixed ? innerWidth * split : left ? 256 : 0) -
          (right ? 345 : 0)) /
          2 -
          camera.x) /
        camera.zoom,
      y: ((innerHeight - 100) / 2 - camera.y) / camera.zoom,
    };
  }
  function zoom(f: number, x = innerWidth / 2, y = (innerHeight - 70) / 2) {
    setCamera((c) => {
      const z = Math.min(2.2, Math.max(0.16, c.zoom * f));
      return {
        x: x - ((x - c.x) * z) / c.zoom,
        y: y - ((y - c.y) * z) / c.zoom,
        zoom: z,
      };
    });
  }
  useEffect(() => {
    const el = scene.current!;
    const wheel = (e: WheelEvent) => {
      if (
        !e.ctrlKey &&
        !e.metaKey &&
        (e.target as Element)?.closest(
          "textarea,article.engaged .readerBody,article.engaged .stackList,article.engaged .contents,article.engaged p",
        )
      )
        return;
      e.preventDefault();
      zoom(
        Math.exp(-e.deltaY * 0.0016),
        e.clientX,
        e.clientY - el.getBoundingClientRect().top,
      );
    };
    el.addEventListener("wheel", wheel, { passive: false });
    const key = (e: KeyboardEvent) => {
      if (
        document.querySelector(
          ".home,.tablesDialog,.presentMode,.sourceBrowser",
        ) ||
        capturing.current
      )
        return;
      if (document.querySelector(".vectorLayer") && e.key !== "Escape") return;
      if (e.key === "Escape") {
        edit("");
        enter("");
        pop(null);
        source(false);
        openTray("");
        setTool("select");
        question.current?.blur();
        return;
      }
      if (
        e.ctrlKey ||
        e.metaKey ||
        e.target instanceof HTMLSelectElement ||
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement
      )
        return;
      const k = (
        {
          v: "select",
          t: "text",
          n: "note",
          p: "pencil",
          b: "fountain",
          m: "marker",
          s: "shape",
          l: "connector",
          r: "area",
          h: "pan",
        } as const
      )[e.key as "t"];
      if (k) {
        setTool(k);
        startLine("");
        shapeMenu(false);
      }
    };
    window.addEventListener("keydown", key);
    return () => {
      el.removeEventListener("wheel", wheel);
      window.removeEventListener("keydown", key);
    };
  }, []);
  useEffect(() => {
    if (editing) scratch.current?.focus();
  }, [editing]);
  useEffect(() => {
    if (msg) {
      const id = setTimeout(() => tell(""), 5500);
      return () => clearTimeout(id);
    }
  }, [msg]);
  function note(p: Point, text = "", src?: string, plain = false) {
    remember();
    const id = crypto.randomUUID();
    setItems((old) => [
      ...old,
      {
        ...p,
        id,
        w: plain ? 250 : papersizes[paperKind][0],
        h: plain ? 132 : papersizes[paperKind][1],
        paperKind: plain ? undefined : paperKind,
        type: plain ? "text" : "note",
        text,
        source: src,
      },
    ]);
    choose(id);
    if (!text) edit(id);
    setTool("select");
  }
  function pos(e: { clientX: number; clientY: number }): Point {
    const r = scene.current!.getBoundingClientRect();
    return {
      x: (e.clientX - r.left - camera.x) / camera.zoom,
      y: (e.clientY - r.top - camera.y) / camera.zoom,
    };
  }
  function patch(p: Partial<Item>, i = active) {
    if (!i) return;
    remember();
    update(i.id, p);
  }
  function branch(role: Item["role"], from = active, text = "") {
    if (!from) return;
    const size = role === "concept" ? { w: 210, h: 78 } : { w: 308, h: 166 };
    const next: Item = {
      ...size,
      ...adjacent(from, items, size),
      id: uuid(),
      type: "note",
      text,
      role,
      origin: { from: from.id, ids: asList(from), filter: from.text },
    };
    remember();
    setItems([...items, next, connection(from, next, uuid(), "Leads to")]);
    choose(next.id);
    centre([from, next]);
    if (!text) edit(next.id);
  }
  function gesture(
    move: (p: PointerEvent) => void,
    end?: (p: PointerEvent) => void,
  ) {
    const finish = (p: PointerEvent) => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", finish);
      window.removeEventListener("pointercancel", finish);
      end?.(p);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", finish);
    window.addEventListener("pointercancel", finish);
  }
  function resize(e: React.PointerEvent, dir: string) {
    e.stopPropagation();
    e.preventDefault();
    const start = pos(e);
    remember();
    gesture((v) => {
      const p = pos(v),
        next = resized(
          chosen,
          dir,
          { x: p.x - start.x, y: p.y - start.y },
          v.altKey,
          v.shiftKey,
        );
      setItems((old) => old.map((i) => next.find((t) => t.id === i.id) || i));
    });
  }
  function linkDrag(
    e: React.PointerEvent,
    i: Item,
    part: string,
    start: Point,
  ) {
    e.stopPropagation();
    e.preventDefault();
    const p = pos(e);
    if (part === "bend") {
      const base = wirePosition(i, items)?.base || start;
      remember();
      gesture((v) =>
        update(i.id, {
          bend: {
            x: start.x - base.x + pos(v).x - p.x,
            y: start.y - base.y + pos(v).y - p.y,
          },
        }),
      );
      return;
    }
    lineTo([start, p]);
    gesture(
      (v) => lineTo([start, pos(v)]),
      (v) => {
        lineTo(undefined);
        if (v.type === "pointercancel") return;
        const q = pos(v),
          hit = [...visible]
            .reverse()
            .find(
              (t) =>
                t.type !== "stroke" &&
                t.type !== "area" &&
                q.x >= t.x - 12 &&
                q.y >= t.y - 12 &&
                q.x <= t.x + t.w + 12 &&
                q.y <= t.y + t.h + 12,
            );
        if (!hit) return;
        const ports = ["top", "right", "bottom", "left"];
        const dist = (s: string) => {
          const a = edge(hit, q, s);
          return Math.hypot(a.x - q.x, a.y - q.y);
        };
        const port = ports.sort((a, b) => dist(a) - dist(b))[0];
        if (!i.attach) {
          if (hit !== i)
            place(
              { ...connection(i, hit, uuid()), ports: [part, port] },
              false,
            );
          return;
        }
        const k = part === "start" ? 0 : 1;
        if (i.attach[1 - k] === hit.id) return;
        const ends: [string, string] = [...i.attach],
          sides: [string, string] = [
            ...(i.ports || (["auto", "auto"] as const)),
          ];
        ends[k] = hit.id;
        sides[k] = port;
        patch({ attach: ends, ports: sides }, i);
      },
    );
  }
  function down(e: React.PointerEvent, i?: Item) {
    if (e.button === 2) return;
    e.stopPropagation();
    const pan = tool === "pan" || space.current || e.button === 1;
    if (
      !pan &&
      (i?.id === editing ||
        i?.id === inChart ||
        (e.target as Element).closest("button,input,a,textarea,select"))
    )
      return;
    const p = pos(e);
    if (shot && !pan) {
      if (!inBox(shot, p) || savingShot) return;
      if (tool === "text") {
        e.preventDefault();
        caption({
          ...p,
          x: Math.min(p.x, shot.x + shot.w - 120),
          y: Math.min(p.y, shot.y + shot.h - 28),
        });
        return;
      }
      if (!writing) return;
    }
    if (!pan && tool === "erase") {
      if (i?.type === "stroke") remove(i);
      return;
    }
    if (!pan && tool === "select" && i && e.shiftKey) {
      const ids = new Set(chosen.map((t) => t.id));
      if (ids.has(i.id)) ids.delete(i.id);
      else ids.add(i.id);
      choose([...ids][0]);
      multi([...ids]);
      return;
    }
    if (!pan && tool === "select" && i && crop === i.id) {
      const c = i.crop || { x: 0, y: 0, w: 1, h: 1 };
      remember();
      gesture((v) =>
        update(i.id, {
          crop: {
            ...c,
            x: c.x + (pos(v).x - p.x) / i.w,
            y: c.y + (pos(v).y - p.y) / i.h,
          },
        }),
      );
      return;
    }
    if (!pan && tool === "connector") {
      if (!i) return tell("Select two canvas objects to connect.");
      if (!connect) {
        startLine(i.id);
        select(i.id);
        return;
      }
      const first = items.find((x) => x.id === connect);
      if (!first || connect === i.id) return;
      place(connection(first, i, uuid()), false);
      startLine("");
      setTool("select");
      return;
    }
    if (!i && !pan && (tool === "text" || tool === "note")) {
      e.preventDefault();
      note(p, "", undefined, tool === "text");
      return;
    }
    const rectTool = !pan && (tool === "area" || tool === "shape");
    const ink = !pan && writing;
    const currentShot =
      shot ||
      (ink && i?.type === "chart" && inBox(previewBox(i), p)
        ? beginShot(i)
        : undefined);
    if (ink && tool === "fountain") return;
    const pts = [p];
    const id = uuid();
    let draft: Item | undefined,
      moved = false;
    const moving = (
      i && chosen.includes(i) ? chosen : i ? attached(items, [i.id]) : []
    ).filter((t) => !t.locked);
    if (!currentShot && !pan && (!i || !chosen.includes(i) || ink || rectTool))
      choose(i?.id);
    if (!pan && !i && !ink && !rectTool) {
      let b: ReturnType<typeof extent> | undefined;
      gesture(
        (v) => {
          b = extent(p, pos(v));
          boxSelect(b);
        },
        () => {
          boxSelect(undefined);
          if (!b || b.w < 3 || b.h < 3) return;
          const region = b;
          const ids = visible
            .filter(
              (t) =>
                t.type !== "area" &&
                t.x + t.w >= region.x &&
                t.y + t.h >= region.y &&
                t.x <= region.x + region.w &&
                t.y <= region.y + region.h,
            )
            .map((t) => t.id);
          choose(ids[0]);
          multi(ids);
        },
      );
      return;
    }
    if (ink || rectTool || pan) e.preventDefault();
    const move = (v: PointerEvent) => {
      const dx = v.clientX - e.clientX,
        dy = v.clientY - e.clientY;
      if (!moved && Math.hypot(dx, dy) < 2) return;
      if (!moved && i && !pan && !rectTool && !ink) remember();
      moved = true;
      if (rectTool || ink) {
        const q = pos(v);
        if (currentShot) {
          q.x = Math.max(
            currentShot.x,
            Math.min(currentShot.x + currentShot.w, q.x),
          );
          q.y = Math.max(
            currentShot.y,
            Math.min(currentShot.y + currentShot.h, q.y),
          );
        }
        pts.push(q);
        if (ink) {
          const xs = pts.map((x) => x.x),
            ys = pts.map((x) => x.y);
          const x = Math.min(...xs) - 9,
            y = Math.min(...ys) - 9;
          draft = {
            id,
            x,
            y,
            w: Math.max(...xs) - x + 9,
            h: Math.max(...ys) - y + 9,
            type: "stroke",
            text: "",
            path: pts.map((t) => ({ x: t.x - x, y: t.y - y })),
            ...inkStyle,
            ink: tool,
          };
        } else
          draft = {
            id,
            x: Math.min(p.x, q.x),
            y: Math.min(p.y, q.y),
            w: Math.abs(p.x - q.x),
            h: Math.abs(p.y - q.y),
            type: tool === "area" ? "area" : "shape",
            geometry,
            mode: "Observe",
            text:
              tool === "area"
                ? "Study " + (1 + items.filter((x) => x.type === "area").length)
                : "",
          };
        draw(draft);
      } else if (pan || !i)
        setCamera({ ...camera, x: camera.x + dx, y: camera.y + dy });
      else if (i.type === "area") {
        const group = new Set([
          i.id,
          ...items.filter((n) => inside(i, n)).map((n) => n.id),
        ]);
        setItems((old) =>
          old.map((n) => {
            if (!group.has(n.id)) return n;
            const originally = items.find((t) => t.id === n.id)!;
            return {
              ...n,
              x: originally.x + dx / camera.zoom,
              y: originally.y + dy / camera.zoom,
            };
          }),
        );
      } else {
        setItems((old) =>
          old.map((n) => {
            const prev = moving.find((t) => t.id === n.id);
            return !prev
              ? n
              : {
                  ...n,
                  x: prev.x + dx / camera.zoom,
                  y: prev.y + dy / camera.zoom,
                  bound:
                    prev.bound && !moving.some((t) => t.id === prev.bound)
                      ? undefined
                      : prev.bound,
                };
          }),
        );
      }
    };
    const end = (v: PointerEvent) => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", end);
      window.removeEventListener("pointercancel", end);
      if (ink || rectTool) {
        if (
          draft &&
          (draft.type === "area"
            ? draft.w > 180 && draft.h > 90
            : draft.w > 4 && draft.h > 4)
        ) {
          if (ink) {
            const host = [...visible]
              .reverse()
              .find(
                (t) =>
                  !["area", "stroke", "connector"].includes(t.type) &&
                  pts.every(
                    (a) =>
                      a.x >= t.x &&
                      a.y >= t.y &&
                      a.x <= t.x + t.w &&
                      a.y <= t.y + t.h,
                  ),
              );
            if (host) draft.bound = host.id;
          }
          if (currentShot && ink) {
            markShot({ ...draft, bound: undefined });
            draw(null);
            return;
          }
          place(draft, false);
          if (ink) {
            choose();
            if (!pinned) attachTray({ x: v.clientX, y: v.clientY });
          }
        } else if (rectTool) tell("Drag a larger rectangle on the canvas.");
        draw(null);
        if (!ink) setTool("select");
      } else if (
        i &&
        moved &&
        !pan &&
        asList(i).length &&
        document.elementFromPoint(v.clientX, v.clientY)?.closest(".library")
      ) {
        collect(asList(i));
        setItems((old) =>
          old.map((n) => moving.find((t) => t.id === n.id) || n),
        );
        hide(i.work || "");
      }
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", end);
    window.addEventListener("pointercancel", end);
  }
  async function submit(
    text = prompt,
    area?: Item,
    focus?: Item,
    free = false,
    approved?: NonNullable<typeof review>,
  ) {
    if (playback) return tell(replayNotice);
    if (waiting || (!free && !text.trim())) return;
    if (!session) {
      refresh();
      return tell("Connecting. Your question is saved in the input.");
    }
    if (
      approved &&
      approved.parent !==
        (active?.type === "chart" && runs[active.id]?.result
          ? active.id
          : undefined) &&
      !area
    ) {
      plan(undefined);
      return tell("Selection changed. Review the question again.");
    }
    if (!area && active?.type === "area") area = active;
    if (!area && active?.type === "clip" && active.clip && !approved) {
      if (!active.text.trim())
        return tell("This excerpt does not have a text layer.");
      pop(null);
      askCut({ clip: active, text });
      return;
    }
    const scope = area ? areaInfo(area).content : active ? [active] : [];
    const parent =
      !area && active?.type === "chart" && runs[active.id]?.result
        ? active
        : undefined;
    const prior = parent ? runs[parent.id].result : undefined;
    const tables = scope.flatMap((i) => (i.table ? [i.table] : []));
    if (tables.length > 1)
      return tell("Import related tables together as one dataset.");
    const data =
      approved?.data ??
      (prior
        ? prior.dataset_id
          ? {
              id: prior.dataset_id,
              label: prior.dataset_label || "Imported data",
            }
          : undefined
        : tables[0] || (!area ? imported : undefined));
    if (scope.some((n) => asList(n).some((id) => !papers[id])))
      return tell(
        "Some paper records are unavailable. Check the selection before continuing.",
      );
    const ids = unique(scope.flatMap(asList)).filter(
      (id) =>
        papers[id] && !papers[id].seed && papers[id].collection !== "personal",
    );
    if (ids.length && data)
      return tell(
        "Switch to the paper collection or deselect the imported table.",
      );
    const datasets = unique(ids.map((id) => papers[id].collection));
    const notes = scope.flatMap((n) => {
      if (n.id === focus?.id) return [];
      if (n.type === "clip" && n.clip)
        return [n.clip.version + " p. " + n.clip.page + " · " + n.text];
      if (n.type === "text" || n.type === "note")
        return [
          n.role
            ? "[" +
              n.role +
              (n.original !== undefined ? " · Agent origin" : "") +
              "] " +
              n.text
            : n.text,
        ];
      return asList(n)
        .filter((id) => !ids.includes(id) && papers[id])
        .map((id) => papers[id].title);
    });
    if (area)
      for (const link of items) {
        if (!link.attach || !link.text) continue;
        const [a, b] = link.attach.map((k) => scope.find((n) => n.id === k));
        if (a && b) {
          const [start, end] =
            link.text === "Extracted from" && a.type === "paper" && b.clip
              ? [b, a]
              : [a, b];
          notes.push(
            "Canvas relationship (unverified): " +
              start.text.slice(0, 120) +
              " → " +
              link.text.slice(0, 80) +
              " → " +
              end.text.slice(0, 120),
          );
        }
      }
    const context = area
      ? scope
          .filter((n) => n.type === "chart" && runs[n.id]?.result)
          .map((n) => n.id)
      : [];
    const chosen = parent
      ? runs[parent.id].result?.collection || "main"
      : datasets[0] === "hci"
        ? "hci"
        : datasets[0] === "main"
          ? "main"
          : collection;
    if (
      !approved &&
      (session.visitor_until ||
        area ||
        data ||
        ids.length ||
        notes.length ||
        text.length > 220)
    ) {
      pop(null);
      if (session.visitor_until) refresh();
      plan({
        text,
        parent: parent?.id,
        area,
        focus,
        free,
        ids: parent ? runs[parent.id].result?.work_ids || [] : ids,
        collection: chosen,
        data,
        notes,
        context,
      });
      return;
    }
    try {
      wait(true);
      const req = await api<{ id: string }>(
        "runs",
        {
          question: approved?.text ?? text,
          parent: parent?.id || null,
          invite: !!area && (free || !!focus),
          limit_usd: budget,
          mode,
          dataset_id: data?.id,
          project: project.id,
          collection: approved?.collection || chosen,
          work_ids: approved?.ids || ids,
          context: approved?.context || context,
          notes: approved?.notes || notes,
        },
        !!approved,
      );
      record("Question", approved?.text ?? text);
      if (area)
        update(area.id, {
          observed: areaInfo(area).sig,
          mode: free ? "Explore" : area.mode,
        });
      plan(undefined);
      write("");
      pop(null);
      const orig =
        parent ||
        area ||
        (active?.id === focusId ? undefined : active) ||
        visible.at(-1);
      const p = orig
        ? adjacent(orig, items)
        : { x: viewport().x - 347, y: viewport().y - 239 };
      const item: Item = {
        id: req.id,
        ...graphSize,
        ...p,
        type: "chart",
        text: text || "Exploring this area",
        area: area?.id,
      };
      if (free && area) {
        setItems((old) =>
          old.map((a) =>
            a.id === area.id
              ? {
                  ...a,
                  materials: [
                    ...(a.materials || []),
                    {
                      kind: "Analysis in progress",
                      text: "Exploring…",
                      run: req.id,
                    },
                  ],
                }
              : a,
          ),
        );
        openTray(area.id);
        return;
      }
      setItems((old) => [...old, item]);
      choose(item.id);
      centre(parent ? [parent, item] : [item]);
    } catch (e) {
      refresh();
      tell(
        e instanceof TypeError
          ? "No confirmation received. Check Analyses before submitting again."
          : String(e),
      );
    } finally {
      wait(false);
    }
  }
  function material(m: Material, p?: Point) {
    const match = m.paper
      ? papers[m.paper]
      : m.source
        ? findLink(m.source, papers)
        : undefined;
    if (match && papers[match.id]) {
      take([match.id], opened?.id, p);
      openTray("");
      return;
    }
    if (m.kind === "Analysis") {
      const r = session?.history.find((x) => x.id === m.run);
      if (!r) return tell("Result is still loading");
      if (p && !items.some((t) => t.id === r.id)) {
        setItems((old) => [
          ...old,
          { ...p, ...graphSize, id: r.id, text: r.title, type: "chart" },
        ]);
        choose(r.id);
      } else addResult(r);
    } else if (m.kind !== "Analysis in progress")
      note(p || viewport(), m.text, m.source);
    openTray("");
  }
  const detail = (id: string, name: string) => {
    select(id);
    switcher(name);
    const card = items.find((t) => t.id === id);
    if (
      card &&
      !right &&
      (card.x + card.w) * camera.zoom + camera.x > innerWidth - 360
    )
      centre([card], left, undefined, true);
    panel(true);
    openTray("");
  };
  const parents = charts.map(
    (i) => [i, items.find((p) => p.id === runs[i.id]?.request.parent)] as const,
  );
  const visibleLinks = parents.filter(
    ([a, b]) => b && (allLinks || selected === a.id || selected === b.id),
  );
  const files = Object.entries(session?.catalog.files || {});
  const mainLabel = session?.custom_data ? "Local CSV" : "Research teams";
  const focused = active?.type === "chart" && runs[active.id]?.result;
  const trace = active && runs[active.id];
  const wire = active?.attach ? wirePosition(active, items) : null;
  const toolLeft = fixed ? innerWidth * split : left ? 256 : 0;
  const wirePoint = wire && {
    x: camera.x + wire.center.x * camera.zoom - toolLeft,
    y: camera.y + wire.center.y * camera.zoom,
  };
  const menu = (e: React.MouseEvent, i: Item) => {
    e.preventDefault();
    e.stopPropagation();
    choose(i.id);
    if (playback) {
      if (i.type === "chart") detail(i.id, "Overview");
      return;
    }
    pop({
      x: Math.max(12, Math.min(innerWidth - 375, e.clientX)),
      y: Math.min(innerHeight - 134, e.clientY),
    });
  };
  const remove = (target = active) => {
    if (target) {
      remember();
      const ids = new Set(
        target === active && chosen.length
          ? chosen.map((i) => i.id)
          : [target.id],
      );
      setItems((x) =>
        x.filter(
          (i) =>
            !ids.has(i.id) &&
            !i.attach?.some((k) => ids.has(k)) &&
            !ids.has(i.bound || ""),
        ),
      );
      choose();
      panel(false);
      if (target.id === focusId) focusOn("");
    }
  };
  return (
    <main
      className={present >= 0 ? "presentMode" : ""}
      style={{ "--split": split * 100 + "vw" } as React.CSSProperties}
    >
      <header>
        <button
          className="branding"
          title="Home"
          onClick={() => {
            setTool("select");
            welcome(true);
          }}
        >
          <Logo />
          <Logo kind="mark" />
        </button>
        <span className="slash">/</span>
        <button
          className="projectSwitch"
          title="Switch project"
          onClick={() => welcome(true)}
        >
          {project.name}
          <ChevronDown size={14} />
        </button>
        <button className="dataset" onClick={() => source(true)}>
          <Database size={15} />
          {imported?.label ||
            (collection === "hci" ? "Design fixation" : mainLabel)}
          <ChevronDown size={14} />
        </button>
        <div className="spacer" />
        {!session ? null : playback ? (
          <button
            onClick={() => welcome(true)}
            title="Browse recorded analyses"
          >
            Interactive replay
          </button>
        ) : (
          <>
            <select
              aria-label="Agent profile"
              title="Agent profile"
              className="profilePick"
              value={mode}
              onChange={(e) => profile(e.target.value)}
            >
              <option value="pro">Research Pro · 6.3</option>
              <option value="adaptive">Adaptive</option>
              <option value="economy">Economy · Mini</option>
            </select>
            <button
              className="agentButton"
              title="Ask Agent"
              onClick={() => question.current?.focus()}
            >
              <i className="agentMark" /> Agent
            </button>
          </>
        )}
        <Icon
          title="Undo"
          click={() =>
            shot
              ? changeShot()
              : penControl.current
                ? penControl.current.undo()
                : travel()
          }
        >
          <Undo2 />
        </Icon>
        <Icon
          title="Redo"
          click={() =>
            shot
              ? changeShot(true)
              : penControl.current
                ? penControl.current.redo()
                : travel(true)
          }
        >
          <Redo2 />
        </Icon>
        <Theme />
        <Icon title="Help" click={() => helpMenu(!help)}>
          <CircleHelp />
        </Icon>
        <Icon
          title="Study library"
          on={left}
          click={() => {
            if (fixed) {
              exitFocus();
              sidebar(true);
            } else sidebar(!left);
          }}
        >
          <PanelLeft />
        </Icon>
        <Icon
          title="Analysis details"
          on={!!(right && trace)}
          click={() => {
            if (!trace) return tell("Select an analysis first.");
            if (
              !right &&
              active &&
              (active.x + active.w) * camera.zoom + camera.x > innerWidth - 360
            )
              centre([active], left, undefined, true);
            panel(!right);
            openTray("");
          }}
        >
          <PanelRight />
        </Icon>
        <button
          className="solid saveLayout"
          title="Save layout"
          onClick={() => {
            try {
              localStorage.setItem(
                storage,
                JSON.stringify({ items, camera, selected }),
              );
              tell("Layout saved in this browser.");
            } catch {
              tell("Storage full. Export before closing.");
            }
          }}
        >
          <Save /> <span>Save layout</span>
        </button>
      </header>
      {help && (
        <div className="shade" onClick={() => helpMenu(false)}>
          <section className="sheet tips" onClick={(e) => e.stopPropagation()}>
            <Logo kind="both" />
            <h2>Working on the canvas</h2>
            <p>
              Drag on the desk to select. Shift-click to extend the selection.
              Hold Space to pan. Scroll to zoom. Double-click a paper card or
              its title bar to focus. Press Esc to return. Double-click an image
              to crop or a chart to inspect it.
            </p>
            <p>
              Use T for text, N for a note, S for a shape, P for pencil and M
              for highlighter. Use L to connect two objects. Double-click a line
              to label it.
            </p>
            <p>
              Ctrl / ⌘ + G groups a selection. Add Shift to ungroup. Ctrl / ⌘ +
              D duplicates selected notes and material. F fits the desk. B
              toggles the bookshelf. Escape leaves the current mode.
            </p>
            {playback ? (
              <p>
                Inspect a recorded chart, open its execution history or use
                Figure Studio to export an SVG.
              </p>
            ) : (
              <p>
                Marks stay with their PDF. Choose Extract to bring a quotation
                to the desk. Selecting a chart before asking the Agent creates a
                follow-up.
              </p>
            )}
            <button className="solid" onClick={() => helpMenu(false)}>
              Back to workspace
            </button>
          </section>
        </div>
      )}
      <div
        className={
          (shot ? "annotating " : "") +
          "scene " +
          tool +
          (writing || tool === "erase" ? " inking" : "") +
          (camera.zoom < 0.45 ? " overview" : "")
        }
        onContextMenuCapture={(e) => {
          if (writing) {
            e.preventDefault();
            e.stopPropagation();
            attachTray({ x: e.clientX, y: e.clientY });
          }
        }}
        ref={scene}
        style={{
          ...({
            "--pen-tip": strokeCursor(tool, inkStyle.color),
          } as React.CSSProperties),
          backgroundPosition: camera.x + "px " + camera.y + "px",
          backgroundSize:
            Math.max(14, 24 * camera.zoom) +
            "px " +
            Math.max(14, 24 * camera.zoom) +
            "px",
        }}
        onPointerDownCapture={(e) => {
          const el = e.target as HTMLElement;
          if (el.closest(".vectorLayer,.snapshotText") || tool === "fountain")
            return;
          if (
            (space.current || tool === "pan" || e.button === 1) &&
            !el.closest(".selectionFrame")
          ) {
            down(e);
            return;
          }
          if (
            (writing || tool === "erase") &&
            el.closest("article") &&
            !el.closest("button,textarea,input,select")
          ) {
            down(
              e,
              items.find((t) => t.id === el.closest("article")?.dataset.run),
            );
          }
        }}
        onPointerDown={(e) => down(e)}
        onDrop={(e) => {
          e.preventDefault();
          const markId = e.dataTransfer.getData("application/x-traceleaf-mark");
          const marked = items.find((i) => i.id === markId && i.clip);
          if (marked) {
            revealMark(marked, pos(e));
            return;
          }
          const dropped = carried(e, papers);
          if (dropped?.ids.length)
            return take(dropped.ids, dropped.from, pos(e));
          const issue = all.find(
            (t) => t.id === e.dataTransfer.getData("application/x-issue"),
          );
          if (issue) return showIssue(issue, pos(e));
          if (
            e.dataTransfer.files.length ||
            e.dataTransfer.getData("text/plain")
          ) {
            bring(
              Array.from(e.dataTransfer.files),
              e.dataTransfer.getData("text/plain"),
              pos(e),
            );
            return;
          }
          const raw = e.dataTransfer.getData("application/x-canvas");
          if (raw && opened) {
            const m = opened.materials?.[Number(raw)];
            if (m) material(m, pos(e));
          }
        }}
        onDragOver={(e) => e.preventDefault()}
      >
        {tool === "fountain" && (
          <Pen
            region={shot}
            key={penVersion}
            camera={camera}
            items={visible}
            original={editingPath}
            style={inkStyle}
            first={firstKnot}
            control={penControl}
            dirty={drawn}
            commit={finishPath}
            cancel={endPath}
          />
        )}
        <div
          className="world"
          style={{
            transform:
              "translate(" +
              camera.x +
              "px," +
              camera.y +
              "px) scale(" +
              camera.zoom +
              ")",
          }}
        >
          {[
            ...items.filter((i) => i.type === "area"),
            ...(rubber?.type === "area" ? [rubber] : []),
          ].map((a) => (
            <div
              key={a.id}
              data-run={a.id}
              className={"area " + (selected === a.id ? "selected" : "")}
              style={{
                left: a.x,
                top: a.y,
                width: a.w,
                height: a.h,
                backgroundColor: a.fill ? a.fill + "44" : undefined,
              }}
            >
              <div className="areabar" onPointerDown={(e) => down(e, a)}>
                <b
                  onDoubleClick={() => {
                    const name = window
                      .prompt("Name this research area", a.text)
                      ?.trim();
                    if (name) {
                      remember();
                      update(a.id, { text: name.slice(0, 60) });
                    }
                  }}
                >
                  {a.text}
                </b>
                {!playback && (
                  <select
                    aria-label="Area mode"
                    value={a.mode || "Observe"}
                    onChange={(e) =>
                      update(a.id, { mode: e.target.value as Item["mode"] })
                    }
                  >
                    <option>Ask</option>
                    <option>Observe</option>
                    <option>Explore</option>
                  </select>
                )}
                {(!a.mode || a.mode === "Observe") && areaInfo(a).updated && (
                  <button
                    title="Acknowledge changes"
                    onClick={() => update(a.id, { observed: areaInfo(a).sig })}
                  >
                    Changes · {areaInfo(a).content.length}
                  </button>
                )}
                {playback ? null : a.mode === "Ask" ? (
                  <button
                    onClick={() => {
                      choose(a.id);
                      question.current?.focus();
                    }}
                  >
                    Ask here
                  </button>
                ) : (
                  <button onClick={() => submit("", a, undefined, true)}>
                    <Asterisk />
                    Invite Agent
                  </button>
                )}
                <button
                  onClick={() => {
                    openTray(a.id);
                    panel(false);
                  }}
                >
                  <Inbox />
                  Materials {a.materials?.length || 0}
                </button>
              </div>
            </div>
          ))}
          {shot && captionAt && (
            <input
              autoFocus
              className="snapshotText"
              style={{
                left: captionAt.x,
                top: captionAt.y,
                width: Math.min(280, shot.x + shot.w - captionAt.x),
              }}
              placeholder="Annotation"
              maxLength={80}
              aria-label="Annotation"
              onPointerDown={(e) => e.stopPropagation()}
              onKeyDown={(e) => {
                e.stopPropagation();
                if (!e.nativeEvent.isComposing && e.key === "Enter")
                  e.currentTarget.blur();
                if (e.key === "Escape") {
                  e.currentTarget.value = "";
                  e.currentTarget.blur();
                }
              }}
              onBlur={(e) => {
                const label = e.target.value.trim();
                if (label)
                  markShot({
                    ...captionAt,
                    type: "text",
                    font: "Arial",
                    fontSize: 17,
                    w: Math.max(
                      96,
                      Math.min(
                        shot.x + shot.w - captionAt.x,
                        label.length * 11,
                      ),
                    ),
                    h: 32,
                    id: uuid(),
                    text: label,
                    color: "#141411",
                  });
                caption(undefined);
              }}
            />
          )}
          {shot && (
            <div
              className="shotLayer"
              style={{
                left: shot.x,
                top: shot.y,
                width: shot.w,
                height: shot.h,
              }}
            >
              {shot.image && <Frozen blob={shot.image} />}
              <svg width={shot.w} height={shot.h}>
                {[
                  ...shot.marks,
                  ...(rubber?.type === "stroke" ? [rubber] : []),
                ].map((m) => (
                  <g
                    key={m.id}
                    transform={`translate(${m.x - shot.x} ${m.y - shot.y})`}
                    opacity={m.opacity}
                  >
                    {m.type === "text" ? (
                      <text x={4} y={17} fontSize={17} fontFamily="Arial">
                        {m.text}
                      </text>
                    ) : (
                      <Stroke i={m} />
                    )}
                  </g>
                ))}
              </svg>
            </div>
          )}
          <svg className="links">
            <Connectors
              items={items.filter((i) => !i.markOnly && i.id !== fixed?.id)}
              selected={selected}
              choose={choose}
              drag={linkDrag}
              name={(i) => {
                choose(i.id);
                editWire(i.id);
              }}
            />
            {guide && (
              <line
                x1={guide[0].x}
                y1={guide[0].y}
                x2={guide[1].x}
                y2={guide[1].y}
                stroke="currentColor"
                strokeWidth={1.6}
              />
            )}
            {visibleLinks.map(([a, b]) => (
              <path className="lineage" key={a.id} d={curve(b!, a)} />
            ))}
          </svg>
          {[
            ...visible,
            ...(!shot && rubber && rubber.type !== "area" ? [rubber] : []),
          ]
            .filter((i) => i.type !== "area" && i.type !== "connector")
            .map((i) => {
              const t = runs[i.id],
                r = t?.result,
                live = inChart === i.id;
              const state = t?.events.at(-1);
              const problem = problems[i.id];
              return (
                <article
                  key={i.id}
                  data-run={i.id}
                  data-paper={i.paperKind || "Sticky note"}
                  data-zoomtitle={i.type + " · " + i.text.slice(0, 35)}
                  className={
                    i.type +
                    (i.id === selected || selection.includes(i.id)
                      ? " chosen"
                      : "") +
                    (i.role ? " " + i.role : "") +
                    (i.asset || i.clip?.asset ? " imageCard" : "") +
                    (interact === i.id ? " engaged" : "") +
                    (crop === i.id ? " croppingImage" : "") +
                    (live ? " live" : "")
                  }
                  style={{
                    left: i.x,
                    top: i.y,
                    width: i.w,
                    height: i.h,
                    zIndex: i.type === "stroke" ? 4 : i.id === selected ? 3 : 2,
                    opacity: i.id === editingPath?.id ? 0 : i.opacity,
                    transform: i.angle
                      ? "rotate(" + i.angle + "deg)"
                      : undefined,
                    backgroundColor:
                      i.type === "shape" || i.type === "stroke"
                        ? undefined
                        : i.fill,
                    color: i.type !== "shape" ? paperInk(i.fill) : undefined,
                    ...(i.fill && i.type !== "shape"
                      ? ({
                          "--ink": paperInk(i.fill),
                          "--paper": i.fill,
                        } as React.CSSProperties)
                      : {}),
                  }}
                  onPointerEnter={() => {
                    if (tool === "select" || tool === "connector")
                      setHover(i.id);
                  }}
                  onPointerLeave={(e) => {
                    if (!(
                      e.relatedTarget instanceof Element &&
                      e.relatedTarget.closest(".hoverPorts")
                    ))
                      setHover("");
                  }}
                  onDragStart={(e) => {
                    if ((e.target as Element).matches("img"))
                      e.preventDefault();
                  }}

                  onPointerDown={(e) => {
                    if (
                      interact === i.id &&
                      (e.target as Element).closest(".cut p")
                    ) {
                      e.stopPropagation();
                      return;
                    }
                    down(e, i);
                  }}
                  onDoubleClick={(e) => {
                    e.stopPropagation();
                    if (
                      (e.target as Element).closest(
                        "button,input,textarea,select,a",
                      )
                    )
                      return;
                    if (i.knots) {
                      choose(i.id);
                      editPath(i.id);
                      setTool("fountain");
                      return;
                    }
                    if (i.type === "snapshot") {
                      resumeSnapshot(i);
                      return;
                    }
                    if (i.asset || i.clip?.asset) {
                      cropping(i.id);
                      return;
                    }
                    if (
                      i.type === "issue" ||
                      i.type === "stack" ||
                      i.type === "clip"
                    ) {
                      insideObject(i.id);
                      return;
                    }
                    if (i.type === "note" || i.type === "text") {
                      remember();
                      edit(i.id);
                    } else if (i.type === "paper" && i.work) {
                      if (papers[i.work] && hasPDF(papers[i.work]))
                        focusPaper(i.work, i);
                      else openPaper(i.work, undefined, i);
                    } else if (r) enter(i.id);
                  }}
                  onContextMenu={(e) => menu(e, i)}
                >
                  {i.type === "sticker" ? (
                    <Decal label={i.text} />
                  ) : i.type === "dataset" && i.table ? (
                    <DatasetCard
                      playback={playback}
                      data={i.table}
                      ask={(explain) => {
                        choose(i.id);
                        setImport(i.table!.id);
                        write(
                          explain
                            ? "Inspect my uploaded tables, summarize fields and missing values, flag uncertainties, and propose a useful next research question."
                            : "",
                        );
                        question.current?.focus();
                      }}
                    />
                  ) : i.type === "issue" ? (
                    (() => {
                      const issue = all.find((z) => z.id === i.source);
                      return issue ? (
                        <Magazine
                          focusPaper={(p) => focusPaper(p.id)}
                          issue={issue}
                          selected={i.id === selected}
                          folded={i.closed}
                          unfinished={
                            items.filter(
                              (t) =>
                                t.markOnly &&
                                t.clip &&
                                issue.papers.includes(t.clip.work) &&
                                !t.clip.resolved,
                            ).length
                          }
                          fold={() => {
                            const next = {
                              ...i,
                              closed: !i.closed,
                              w: i.closed ? 792 : 332,
                              h: i.closed ? 530 : 440,
                            };
                            patch(next, i);
                            choose(i.id);
                            centre([next]);
                          }}
                          papers={papers}
                          take={(ids) =>
                            take(
                              ids,
                              i.id,
                              undefined,
                              undefined,
                              ids.length === 1,
                            )
                          }
                          close={() => remove(i)}
                          page={pages[issue.id] || 0}
                          turn={(n) => turn(issue.id, n)}
                          analyze={() => {
                            switchData(issue.kind === "hci" ? "hci" : "main");
                            source(true);
                          }}
                        />
                      ) : null;
                    })()
                  ) : i.type === "paper" && i.work ? (
                    i.spread ? (
                      i.id === focusId ? (
                        <button className="focusReturn" onClick={exitFocus}>
                          Return paper here
                        </button>
                      ) : (
                        renderReader(i, false)
                      )
                    ) : (
                      papers[i.work] && (
                        <Card
                          focus={() => focusPaper(i.work!, i)}
                          paper={papers[i.work]}
                          page={pages[i.work] || 1}
                          open={() => openPaper(i.work!, undefined, i)}
                          collect={() => collect([i.work!])}
                          saved={groups[group]?.includes(i.work) || false}
                        />
                      )
                    )
                  ) : i.type === "stack" ? (
                    <Stack
                      item={i}
                      papers={papers}
                      visible={expanded}
                      take={take}
                      collect={() => collect(i.ids!)}
                      remove={(id) => {
                        if (i.ids?.length === 1) return remove(i);
                        remember();
                        const ids = i.ids!.filter((x) => x !== id);
                        update(i.id, {
                          ids,
                          text: ids.length + " papers",
                          h: Math.min(396, 57 + ids.length * 55),
                        });
                      }}
                    />
                  ) : i.type === "clip" && i.clip ? (
                    <div className="cut">
                      {i.clip.asset ? (
                        <Asset id={i.clip.asset} crop={i.crop} />
                      ) : (
                        <>
                          <strong className="kicker">
                            ❝　EXCERPT{" "}
                            <small>{i.clip.mark || "Quotation"}</small>
                          </strong>
                          <p>
                            “<mark>{i.text}</mark>”
                          </p>
                          {i.clip.comment && (
                            <small>
                              {i.clip.comment}
                              {i.clip.resolved ? " · Resolved" : ""}
                            </small>
                          )}
                          {i.clip.context && (
                            <details onPointerDown={(e) => e.stopPropagation()}>
                              <summary>Context</summary>
                              {i.clip.context}
                            </details>
                          )}
                        </>
                      )}
                      <button
                        title={
                          i.clip.version + " · " + papers[i.clip.work]?.title
                        }
                        onClick={() => {
                          if (fixed?.work === i.clip!.work) {
                            turn(fixed.work!, i.clip!.page);
                            jumpTo(i.id);
                            return;
                          }
                          openPaper(
                            i.clip!.work,
                            i.clip!.page,
                            items.find(
                              (x) =>
                                x.id === i.origin?.from &&
                                x.work === i.clip!.work,
                            ),
                          );
                          jumpTo(i.id);
                        }}
                      >
                        <BookOpen /> p. {i.clip.page} ·{" "}
                        <span>{papers[i.clip.work]?.title}</span>
                      </button>
                    </div>
                  ) : i.type === "snapshot" ? (
                    <Asset id={i.asset!} />
                  ) : i.type === "asset" ? (
                    <div className="cut">
                      <Asset id={i.asset!} crop={i.crop} />
                      <small>
                        {i.source} · {i.text}
                      </small>
                    </div>
                  ) : i.type === "stroke" ? (
                    <svg
                      style={{ display: "block", overflow: "visible" }}
                      width={i.w}
                      height={i.h}
                    >
                      <Stroke i={i} />
                    </svg>
                  ) : i.type === "shape" ? (
                    <ObjectShape item={i} />
                  ) : i.type === "note" || i.type === "text" ? (
                    <>
                      {i.role === "suggestion" || i.role === "task" ? (
                        <small>
                          <i className="agentMark" />
                          Agent / {i.role === "task" ? "Task" : "Suggestion"}
                          <span className="spacer" />
                          {i.role === "task" ? "Accepted" : "Pending"}
                        </small>
                      ) : i.role === "question" ||
                        i.role === "hypothesis" ||
                        i.role === "concept" ? (
                        <small className="kicker">
                          <i className={"symbol " + i.role} />
                          {i.role === "question"
                            ? "My question"
                            : i.role === "concept"
                              ? "Concept"
                              : "Hypothesis · " + (i.status || "Untested")}
                        </small>
                      ) : (
                        i.type === "note" &&
                        (i.source || i.tag) && (
                          <small>
                            <NotebookPen size={14} />
                            {i.origin && i.source ? (
                              <button onClick={() => locate(i)}>
                                {i.source}
                              </button>
                            ) : i.source ? (
                              "Paper"
                            ) : (
                              i.tag
                            )}
                          </small>
                        )
                      )}
                      {editing === i.id ? (
                        <textarea
                          placeholder="Write a thought…"
                          aria-label="Edit note"
                          style={typeStyle(i)}
                          ref={scratch}
                          value={i.text}
                          onClick={(e) => e.stopPropagation()}
                          onChange={(e) =>
                            update(i.id, {
                              text: e.target.value,
                              ...(i.type === "note" &&
                              e.target.scrollHeight > e.target.clientHeight + 4
                                ? {
                                    h: Math.min(
                                      1400,
                                      i.h +
                                        e.target.scrollHeight -
                                        e.target.clientHeight,
                                    ),
                                  }
                                : {}),
                            })
                          }
                          onBlur={() => edit("")}
                        />
                      ) : (
                        <p style={typeStyle(i)}>
                          {i.text || (
                            <em className="hintText">Write a thought…</em>
                          )}
                        </p>
                      )}
                      {(i.role === "suggestion" || i.role === "task") && (
                        <div className="suggestActions">
                          <button
                            title={i.origin?.filter}
                            onClick={() => locate(i)}
                          >
                            Input ↗
                          </button>
                          <button
                            onClick={() => {
                              remember();
                              edit(i.id);
                            }}
                          >
                            Edit
                          </button>
                          {i.role === "suggestion" ? (
                            <>
                              <button onClick={() => remove(i)}>Dismiss</button>
                              <button
                                className="solid"
                                onClick={() => patch({ role: "task" }, i)}
                              >
                                Add as task
                              </button>
                            </>
                          ) : (
                            <button
                              onClick={() => patch({ role: "suggestion" }, i)}
                            >
                              Reopen
                            </button>
                          )}
                        </div>
                      )}
                      {i.source && /^https?:\/\//.test(i.source) && (
                        <a href={i.source} target="_blank" rel="noreferrer">
                          Source ↗
                        </a>
                      )}
                    </>
                  ) : (
                    <>
                      <div className="charthead">
                        {r?.parent ? (
                          <button
                            className="badge"
                            title="Compare with parent"
                            onClick={() => compareParent(r)}
                          >
                            <GitBranch />
                          </button>
                        ) : (
                          <span className="badge">
                            <Boxes />
                          </span>
                        )}
                        <b>{r?.title || i.text}</b>
                        {r?.recorded && (
                          <small
                            className="replayBadge"
                            title={"Saved output · " + r.model}
                          >
                            Recorded
                          </small>
                        )}
                        <div className="spacer" />
                        {live ? (
                          <button
                            className="done"
                            onClick={() => {
                              enter("");
                              pick([]);
                            }}
                          >
                            <Check /> Done
                          </button>
                        ) : (
                          <button
                            onClick={() => {
                              choose(i.id);
                              centre([i]);
                              enter(i.id);
                            }}
                          >
                            <Maximize /> Inspect
                          </button>
                        )}
                        {r && (
                          <button
                            title="Annotate snapshot"
                            onClick={() => {
                              beginShot(i);
                              setTool("marker");
                              attachTray(undefined);
                            }}
                          >
                            <CameraIcon />
                          </button>
                        )}
                        <button
                          title="Figure Studio"
                          onClick={() => {
                            choose(i.id);
                            styling(formatId === i.id ? "" : i.id);
                            centre([i]);
                          }}
                        >
                          <Paint />
                        </button>
                        <button
                          title="Show execution"
                          onClick={() => detail(i.id, "Steps")}
                        >
                          <Clock3 />
                        </button>
                        <button
                          title="Inspect source"
                          onClick={() => detail(i.id, "Code")}
                        >
                          <Braces />
                        </button>
                      </div>
                      {r ? (
                        <iframe
                          className="viz"
                          style={{
                            transform:
                              "scale(" +
                              Math.min((i.w - 32) / 900, (i.h - 80) / 540) +
                              ")",
                          }}
                          title={r.title}
                          referrerPolicy="no-referrer"
                          sandbox="allow-scripts"
                          tabIndex={live ? 0 : -1}
                          onLoad={() => {
                            if (i.appearance) applyFigure(i);
                          }}
                          src={
                            link(i.id) + (replaySite ? "/frame.html" : "/frame")
                          }
                        />
                      ) : (
                        <div className="pending">
                          {t?.error || problem?.paused ? (
                            <CircleAlert />
                          ) : (
                            <LoaderCircle className="spin" />
                          )}
                          <b>
                            {problem
                              ? problem.paused
                                ? "Progress unavailable"
                                : "Reconnecting"
                              : t?.error
                                ? "Analysis stopped"
                                : state?.stage || "Queued"}
                          </b>
                          <p>
                            {problem?.message ||
                              t?.error ||
                              state?.message ||
                              "Waiting for the local engine"}
                          </p>
                          {problem?.paused && (
                            <button onClick={() => reconnect(i.id)}>
                              Reconnect to task
                            </button>
                          )}
                          {t && (
                            <button onClick={() => detail(i.id, "Steps")}>
                              View activity <ChevronRight />
                            </button>
                          )}
                          {!t?.error && !problem && (
                            <button onClick={() => halt(i.id)}>
                              Stop after current step
                            </button>
                          )}
                        </div>
                      )}
                      <div className="foot">
                        {r ? (
                          <>
                            {live && picked.length > 0 && (
                              <>
                                <button
                                  className="takeSelection"
                                  onClick={() =>
                                    take(picked, i.id, undefined, {
                                      from: i.id,
                                      filter: r.question,
                                      hash: r.data_id,
                                      ids: picked,
                                    })
                                  }
                                >
                                  Extract {picked.length}{" "}
                                  {picked.length === 1 ? "paper" : "papers"}
                                </button>
                                <button
                                  title="Clear selection"
                                  onClick={() => pick([])}
                                >
                                  <X />
                                </button>
                              </>
                            )}
                            <div className="spacer" />
                            {playback ? (
                              <button onClick={() => detail(i.id, "Overview")}>
                                View analysis
                              </button>
                            ) : (
                              <button onClick={(e) => menu(e, i)}>
                                <GitBranch />
                                Follow up
                              </button>
                            )}
                          </>
                        ) : (
                          <span>
                            {problem
                              ? "Run · " + i.id
                              : t?.error
                                ? "Select to inspect"
                                : "Live execution"}
                          </span>
                        )}
                      </div>
                    </>
                  )}
                </article>
              );
            })}
          {hovered &&
            !editing &&
            !inChart &&
            !selection.length &&
            ["select", "connector"].includes(tool) && (
              <div
                className="hoverPorts"
                onPointerLeave={() => setHover("")}
                style={
                  {
                    left: hovered.x,
                    top: hovered.y,
                    width: hovered.w,
                    height: hovered.h,
                    "--inv": 1 / camera.zoom,
                  } as React.CSSProperties
                }
              >
                {["left", "right", "top", "bottom"].map((part) => (
                  <button
                    className={"port " + part}
                    key={part}
                    title={"Start link at " + part}
                    onPointerDown={(e) =>
                      linkDrag(
                        e,
                        hovered,
                        part,
                        edge(hovered, mid(hovered), part),
                      )
                    }
                  />
                ))}
              </div>
            )}
          {marquee && (
            <div
              className="marquee"
              style={{
                left: marquee.x,
                top: marquee.y,
                width: marquee.w,
                height: marquee.h,
              }}
            />
          )}
          {chosen.length > 0 &&
            selected !== focusId &&
            !editing &&
            !inChart &&
            tool === "select" && (
              <SelectionFrame
                box={bounds(chosen)}
                zoom={camera.zoom}
                multi={chosen.filter((i) => !i.bound).length > 1}
                resize={resize}
                remove={() => remove()}
                connect={(e, part) =>
                  active &&
                  linkDrag(e, active, part, edge(active, mid(active), part))
                }
              />
            )}
        </div>
        {!visible.length && (
          <div className="welcome">
            <Logo kind="mark" />
            <h1>What are you exploring?</h1>
            <p>
              {playback
                ? "Open a recorded analysis or drag a paper onto the canvas."
                : "Open an issue, paste a paper link or ask about your data."}
            </p>
          </div>
        )}
      </div>
      {left && (
        <aside className="library">
          {inChart && picked.length > 1 ? (
            <>
              <div className="sidehead">
                <b>
                  {relation ? "Linked papers" : picked.length + " selected"}
                </b>
                <button title="Back to shelf" onClick={() => pick([])}>
                  <X />
                </button>
              </div>
              <section className="scroll picked">
                {picked.map((id, k) => (
                  <div key={id} data-work={id}>
                    {relation && <small>{k === 0 ? "Source" : "Target"}</small>}
                    <button title={papers[id].title} onClick={() => pick([id])}>
                      {papers[id].title}
                    </button>
                    <p>
                      {papers[id].field} · {papers[id].year}
                    </p>
                  </div>
                ))}
                <button className="solid" onClick={() => collect(picked)}>
                  Save selection
                </button>
              </section>
            </>
          ) : about ? (
            <Details
              paper={about}
              topic={
                project.interest || localStorage.getItem("rc.profile") || ""
              }
              close={() => hide(about.id)}
              collect={() => collect([about.id])}
              open={() =>
                openPaper(
                  about.id,
                  active?.clip?.page,
                  active?.work ? active : undefined,
                )
              }
              origin={
                inChart && focused
                  ? {
                      from: inChart,
                      ids: picked,
                      hash: focused.data_id,
                      filter: focused.question,
                    }
                  : active?.origin
              }
              back={() => (inChart ? pick([]) : active && locate(active))}
            />
          ) : (
            <Shelf
              papers={papers}
              all={all}
              group={group}
              groups={groups}
              change={(k) => saveGroup(k)}
              show={showIssue}
              take={(ids) =>
                take(
                  ids,
                  undefined,
                  undefined,
                  undefined,
                  ids.length === 1 &&
                    !!papers[ids[0]] &&
                    hasPDF(papers[ids[0]]),
                )
              }
              save={collect}
              create={(i) => {
                curate((old) => [i, ...old]);
                showIssue(i);
              }}
            >
              {(filter) => {
                const stopped = (session?.stopped || []).filter((r) =>
                  (r.question || "")
                    .toLowerCase()
                    .includes(filter.toLowerCase()),
                );
                const filtered = (session?.history || []).filter((r) =>
                  [r.title, r.question, r.id]
                    .join(" ")
                    .toLowerCase()
                    .includes(filter.toLowerCase()),
                );
                return (
                  <>
                    {filtered.map((r) => (
                      <button
                        key={r.id}
                        title={r.question + " · " + r.id}
                        className={
                          "saved " + (r.id === selected ? "active" : "")
                        }
                        onClick={() => {
                          switchData(r.collection || "main");
                          addResult(r);
                        }}
                      >
                        {!home && (
                          <img
                            src={link(r.id) + "/file/preview.png"}
                            alt=""
                            loading="lazy"
                          />
                        )}
                        <span>
                          {r.title}
                          <small>
                            {r.recorded
                              ? "Replay"
                              : r.parent
                                ? "Follow-up"
                                : "Analysis"}{" "}
                            · {r.id.slice(0, 6)} ·{" "}
                            {new Date(r.created).toLocaleTimeString("en-GB", {
                              hour: "2-digit",
                              minute: "2-digit",
                            })}
                          </small>
                        </span>
                      </button>
                    ))}
                    {stopped.length > 0 && (
                      <details className="failedRuns">
                        <summary>Stopped attempts · {stopped.length}</summary>
                        {stopped.map((r) => (
                          <button
                            key={r.id}
                            title={r.question}
                            onClick={() => {
                              switchData(r.collection || "main");
                              addResult(r);
                              detail(r.id, "Steps");
                            }}
                          >
                            <span>{r.question || "Invited exploration"}</span>
                            <small>{r.id} · Inspect log</small>
                          </button>
                        ))}
                      </details>
                    )}
                    {!filtered.length && !stopped.length && (
                      <p className="muted">
                        Completed results will appear here.
                      </p>
                    )}
                  </>
                );
              }}
            </Shelf>
          )}
          <button className="source" onClick={() => source(true)}>
            <Database />
            {imported?.profiles.length ?? files.length} data{" "}
            {(imported?.profiles.length ?? files.length) === 1
              ? "table"
              : "tables"}
            <ChevronRight />
          </button>
        </aside>
      )}
      {opened && (
        <aside className="inspect">
          <div className="sidehead">
            <b>{opened.text} · Materials</b>
            <Icon title="Close tray" click={() => openTray("")}>
              <X />
            </Icon>
          </div>
          <section className="scroll">
            <p className="muted">
              Drag a source or suggestion onto the canvas.
            </p>
            {!opened.materials?.length && (
              <p className="muted">
                Invite the agent to collect papers and ideas for this area.
              </p>
            )}
            {opened.materials?.map((m, k) => (
              <div className="trayEntry" key={k}>
                <button
                  className="material"
                  draggable
                  onDragStart={(e) =>
                    e.dataTransfer.setData("application/x-canvas", String(k))
                  }
                  onClick={() => material(m)}
                >
                  <small>{m.kind}</small>
                  {m.kind === "Analysis" && m.run && (
                    <img
                      alt="Result preview"
                      src={link(m.run) + "/file/preview.png"}
                    />
                  )}
                  {m.text}
                </button>
                {m.run && problems[m.run] && (
                  <small role="status">{problems[m.run].message}</small>
                )}
                {m.run && problems[m.run]?.paused && (
                  <button onClick={() => reconnect(m.run)}>
                    Reconnect to task
                  </button>
                )}
                {m.kind === "Analysis in progress" &&
                  m.run &&
                  !problems[m.run] && (
                    <button className="stop" onClick={() => halt(m.run!)}>
                      Stop after current step
                    </button>
                  )}
                {m.paper && papers[m.paper] && (
                  <button onClick={() => collect([m.paper!])}>
                    Save to shelf
                  </button>
                )}
              </div>
            ))}
          </section>
        </aside>
      )}
      {trace && right && (
        <Evidence
          key={selected + tab}
          tab={tab}
          trace={trace}
          close={() => panel(false)}
        />
      )}
      <div
        className={shot ? "floating marking" : "floating"}
        style={{
          left: fixed ? innerWidth * split : left ? 256 : 0,
          right: opened || (right && trace) ? 345 : 0,
        }}
      >
        {shapes && (
          <div className="shapes">
            {shapeNames.map((name) => (
              <button
                title={"Draw " + name}
                key={name}
                onClick={() => {
                  shape(name);
                  setTool("shape");
                  choose();
                }}
              >
                <ObjectShape item={{ geometry: name } as Item} />
                {name}
              </button>
            ))}
          </div>
        )}
        {decals && (
          <Decals
            place={(label) => {
              const stamp = stampNames.includes(label),
                w = stamp ? 172 : 88,
                h = stamp ? 55 : 88;
              const host =
                active &&
                !["stroke", "connector", "area", "sticker"].includes(
                  active.type,
                )
                  ? active
                  : undefined;
              const pos = host
                ? {
                    x: host.x + host.w - w * 0.82,
                    y: host.y + host.h - h * 0.71,
                  }
                : spot(w, h);
              place(
                {
                  id: uuid(),
                  type: "sticker",
                  text: label,
                  angle: stamp ? -7 : 8,
                  ...pos,
                  w,
                  h,
                  bound: host?.id,
                },
                false,
              );
              showDecals(false);
              setTool("select");
            }}
          />
        )}
        {papersOpen && (
          <div className="paperChooser">
            {Object.keys(papersizes).map((k) => (
              <button
                key={k}
                onClick={() => {
                  stock(k);
                  choose();
                  setTool("note");
                  paperMenu(false);
                }}
              >
                <i />
                {k}
              </button>
            ))}
          </div>
        )}
        {writing && !editingPath && !dirty && (!rubber || pinned) && (
          <InkTray
            key={tool}
            at={
              inkAt ||
              (shot
                ? {
                    x: camera.x + (shot.x + shot.w * 0.5) * camera.zoom,
                    y: Math.min(
                      innerHeight - 18,
                      shot.y * camera.zoom + shot.h * camera.zoom + 205,
                    ),
                  }
                : undefined)
            }
            ink={inkStyle}
            tool={tool}
            pinned={pinned}
            pin={() => pin(!pinned)}
            move={attachTray}
            change={(v) =>
              tool === "marker"
                ? highlight({ ...marker, ...v })
                : pen({ ...pencil, ...v })
            }
          />
        )}
        {active &&
          !shot &&
          !editing &&
          !writing &&
          active.type !== "connector" &&
          selected !== focusId &&
          tool === "select" && (
            <div className="format" key={active.id}>
              {crop ? (
                <>
                  <span>Drag image to reposition</span>
                  <button onClick={() => patch({ crop: undefined })}>
                    Reset crop
                  </button>
                  <button onClick={() => cropping("")}>Done</button>
                </>
              ) : active.type === "snapshot" ? (
                <>
                  <button
                    onClick={() => resumeSnapshot(active)}
                    title={active.source}
                  >
                    <GitBranch /> Original chart
                  </button>
                  <button
                    title={
                      active.raster
                        ? "Includes embedded Canvas pixels"
                        : "Export chart and annotations"
                    }
                    onClick={() => exportDrawing(active)}
                  >
                    <Download /> {active.raster ? "Mixed SVG" : "SVG"}
                  </button>
                  <button onClick={() => exportDrawing(active, true)}>
                    <Download /> PNG
                  </button>
                </>
              ) : active.type === "chart" && formatId === active.id ? (
                <FigureTools item={active} change={patch} />
              ) : active.type === "sticker" ? (
                <>
                  <button
                    onClick={() => patch({ angle: (active.angle || 0) - 8 })}
                  >
                    Rotate left
                  </button>
                  <button
                    onClick={() => patch({ angle: (active.angle || 0) + 8 })}
                  >
                    Rotate right
                  </button>
                  {active.bound && (
                    <button onClick={() => patch({ bound: undefined })}>
                      Detach
                    </button>
                  )}
                </>
              ) : (
                <>
                  {active.type === "note" && (
                    <>
                      <select
                        aria-label="Paper stock"
                        value={active.paperKind || "Sticky note"}
                        onChange={(e) => {
                          const k = e.target.value;
                          patch({
                            paperKind: k,
                            w: papersizes[k][0],
                            h: papersizes[k][1],
                            fill: undefined,
                          });
                        }}
                      >
                        {Object.keys(papersizes).map((k) => (
                          <option key={k}>{k}</option>
                        ))}
                      </select>
                      {!active.role && (
                        <select
                          aria-label="Research label"
                          value={active.tag || ""}
                          onChange={(e) => patch({ tag: e.target.value })}
                        >
                          <option value="">No label</option>
                          {[
                            "Idea",
                            "Question",
                            "Hypothesis",
                            "Evidence",
                            "Finding",
                            "To-do",
                            "Limitation",
                          ].map((k) => (
                            <option key={k}>{k}</option>
                          ))}
                        </select>
                      )}
                      <button
                        title="Rotate paper"
                        onClick={() =>
                          patch({
                            angle: !active.angle
                              ? -4
                              : active.angle === -4
                                ? 4
                                : 0,
                          })
                        }
                      >
                        ↻
                      </button>
                    </>
                  )}
                  {!["asset", "stroke", "shape"].includes(active.type) && (
                    <Palette
                      color={active.fill}
                      apply={(s) => patch({ fill: s })}
                    />
                  )}
                  {active.type === "chart" && (
                    <button onClick={() => styling(active.id)}>
                      <Paint /> Figure Studio
                    </button>
                  )}
                  {active.knots && (
                    <button
                      title="Edit anchors"
                      onClick={() => {
                        editPath(active.id);
                        setTool("fountain");
                      }}
                    >
                      <PenTool /> Edit path
                    </button>
                  )}
                  {active.type === "stroke" && (
                    <button
                      title="Export SVG"
                      onClick={() => exportDrawing(active)}
                    >
                      <Download /> SVG
                    </button>
                  )}
                  <FormTools i={active} change={patch} branch={branch} />
                  {active.type !== "stroke" && (
                    <button onClick={() => patch({ locked: !active.locked })}>
                      {active.locked ? "Unlock" : "Lock position"}
                    </button>
                  )}
                </>
              )}
            </div>
          )}
        {wirePoint &&
          active?.type === "connector" &&
          tool === "select" &&
          (wireEdit === active.id ? (
            <input
              className="wireEditor"
              autoFocus
              aria-label="Link label"
              style={{ left: wirePoint.x, top: wirePoint.y }}
              defaultValue={active.text}
              maxLength={128}
              placeholder="Label"
              onFocus={(e) => e.target.select()}
              onBlur={(e) => {
                if (e.target.value !== active.text)
                  patch({ text: e.target.value });
                editWire("");
              }}
              onKeyDown={(e) => {
                if (e.nativeEvent.isComposing) return;
                if (e.key === "Enter") e.currentTarget.blur();
                if (e.key === "Escape") {
                  e.currentTarget.value = active.text;
                  e.currentTarget.blur();
                }
              }}
            />
          ) : (
            <LinkStyle
              key={active.id}
              point={wirePoint}
              i={active}
              change={patch}
              edit={() => editWire(active.id)}
              remove={() => remove()}
            />
          ))}
        {tool === "fountain" && (dirty || editingPath) && (
          <PenButtons action={penControl} cancel={endPath} />
        )}
        {shot && (
          <div
            className="annotateBar"
            style={{
              left: `clamp(min(50%,185px),${camera.x + (shot.x + shot.w) * camera.zoom - toolLeft - 148}px,max(50%,100% - 185px))`,
              top: `clamp(8px,${camera.y + shot.y * camera.zoom - 48}px,100% - 158px)`,
            }}
          >
            <span>{shot.image ? "Annotating" : "Freezing…"}</span>
            <button
              title="Undo annotation"
              disabled={!dirty && !shot.marks.length}
              onClick={() => changeShot()}
            >
              <Undo2 />
            </button>
            <button title="Redo annotation" onClick={() => changeShot(true)}>
              <Redo2 />
            </button>
            <button
              className="saveShot"
              disabled={!!(dirty || !shot.image || savingShot)}
              onClick={saveShot}
            >
              Save snapshot
            </button>
            <button
              title="Discard snapshot"
              disabled={savingShot}
              onClick={dismissShot}
            >
              <X />
            </button>
          </div>
        )}
        <div className="bar">
          {controls
            .filter(
              ([k]) =>
                !shot ||
                ["text", "pencil", "fine", "marker", "fountain"].includes(k),
            )
            .map(([kind, ToolIcon, title]) => (
              <React.Fragment key={kind}>
                <Icon
                  key={kind}
                  title={title}
                  on={tool === kind}
                  click={() => {
                    if (tool === "fountain" && (dirty || editingPath)) {
                      penControl.current?.finish();
                    }
                    startLine("");
                    if (
                      ["fine", "pencil", "fountain", "marker"].includes(kind)
                    ) {
                      if (!pinned) attachTray(undefined);
                      if (kind !== "marker")
                        pen({
                          thickness:
                            kind === "fine" ? 1 : kind === "pencil" ? 2 : 4,
                          color: kind === "fountain" ? "#243c67" : "#141411",
                          opacity: kind === "pencil" ? 0.8 : 1,
                        });
                    }
                    setTool(kind);
                    if (!shot) choose();
                  }}
                >
                  {kind === "shape" ? (
                    <span className="toolShape">
                      <ObjectShape
                        item={{ geometry, thickness: 1.6 } as Item}
                      />
                    </span>
                  ) : (
                    <ToolIcon />
                  )}
                </Icon>
                {kind === "note" && (
                  <button
                    title="Choose paper"
                    className="moreShapes"
                    onClick={() => {
                      paperMenu(!papersOpen);
                      showDecals(false);
                    }}
                  >
                    <ChevronDown />
                  </button>
                )}
                {kind === "shape" && (
                  <button
                    className="moreShapes"
                    title="Choose shape"
                    onClick={() => shapeMenu(!shapes)}
                  >
                    <ChevronDown />
                  </button>
                )}
              </React.Fragment>
            ))}
          <i />
          <Icon
            title="Stickers and stamps"
            click={() => {
              showDecals(!decals);
              paperMenu(false);
              shapeMenu(false);
            }}
          >
            <Sticker />
          </Icon>
          <Icon
            title={replaySite ? "Open local PDF" : "Import files"}
            click={() => pickFiles()}
          >
            <FilePlus2 />
          </Icon>
          <Icon
            title={active ? "Export selection as PNG" : "Export canvas as PNG"}
            click={exportSelection}
          >
            <Download />
          </Icon>
          <Icon
            title="Show all analysis links"
            on={allLinks}
            click={() => showLinks(!allLinks)}
          >
            <GitBranch />
          </Icon>
          <Icon title="Tidy into grid" click={arrange}>
            <LayoutGrid />
          </Icon>
          <Icon
            title="Navigation and bookmarks"
            click={() => showMap(!mapShown)}
          >
            <MapIcon />
          </Icon>
          <Icon title="Present views" click={() => presentAt(0)}>
            <Presentation />
          </Icon>
          <Icon title="Fit canvas" click={fit}>
            <Focus />
          </Icon>
          {active && (
            <Icon title="Remove from canvas" click={() => remove()}>
              <Trash2 />
            </Icon>
          )}
        </div>
        {!shot && tool !== "select" && (
          <span className="help">
            {
              {
                area: "Drag around material to share",
                text: "Click to add text",
                note: "Click to add a sticky note",
                connector: connect
                  ? "Choose the second object"
                  : "Choose the first object",
                pan: "Drag to pan",
                fine: "Fineliner · Esc to finish",
                fountain:
                  "Click for corners · Drag for curves · Enter to finish",
                pencil: "Draw · Esc to finish",
                marker: "Highlight · Esc to finish",
                erase: "Click a stroke to erase it",
                shape: "Drag to draw · " + geometry,
              }[tool]
            }
          </span>
        )}
        {session && !playback && (
          <form
            className="ask"
            onSubmit={(e) => {
              e.preventDefault();
              submit();
            }}
          >
            {focused && (
              <button
                type="button"
                title="Start a separate question"
                className="tag"
                onClick={() => choose()}
              >
                <GitBranch />
                {focused.title}
                <X />
              </button>
            )}
            <input
              ref={question}
              value={prompt}
              maxLength={2400}
              placeholder={
                focused
                  ? "Ask about this result…"
                  : active?.type === "area"
                    ? "Ask about " + active.text + "…"
                    : active?.type === "stack"
                      ? "Analyze these papers…"
                      : active?.type === "clip"
                        ? "Ask about this excerpt…"
                        : active?.type === "paper"
                          ? "Explore this record…"
                          : "Ask about the data…"
              }
              onChange={(e) => write(e.target.value)}
            />
            <button
              title="Run analysis"
              disabled={!prompt.trim() || waiting}
              className="send"
            >
              <ArrowUp />
            </button>
          </form>
        )}
        <div className="zoombox">
          <Icon title="Zoom out" click={() => zoom(0.85)}>
            <Minus />
          </Icon>
          <button onClick={fit}>{Math.round(camera.zoom * 100)}%</button>
          <Icon title="Zoom in" click={() => zoom(1 / 0.85)}>
            <Plus />
          </Icon>
        </div>
      </div>
      {!playback && popup && active && (
        <section className="popover" style={{ left: popup.x, top: popup.y }}>
          <div>
            <b>{active.text || "Selected object"}</b>
            <Icon title="Close menu" click={() => pop(null)}>
              <X />
            </Icon>
          </div>
          {active.type === "note" || active.type === "text" ? (
            <button
              className="explore"
              onClick={() => submit(active.text, selArea, active)}
              disabled={!active.text.trim()}
            >
              <Asterisk /> Explore with Agent{" "}
              {selArea ? "· " + selArea.text : ""}
            </button>
          ) : (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                submit();
              }}
            >
              <input
                aria-label="Follow up"
                autoFocus
                value={prompt}
                onChange={(e) => write(e.target.value)}
                placeholder="Ask about this analysis…"
              />
              <button className="send" disabled={!prompt.trim() || waiting}>
                <ArrowUp />
              </button>
            </form>
          )}
        </section>
      )}
      {showSource && (
        <Sources
          collection={collection}
          active={imported?.id || collection}
          initial={session}
          papers={catalog}
          mainLabel={mainLabel}
          sets={storedTables.map((t) => t.table!)}
          close={() => source(false)}
          inspect={previewing}
          apply={(key) => {
            source(false);
            choose();
            if (key === "main" || key === "hci") {
              setImport("");
              switchData(key);
            } else {
              const t = storedTables.find((t) => t.table?.id === key);
              if (t) {
                setImport(key);
                choose(t.id);
                centre([t]);
              }
            }
          }}
          take={(ids) => {
            source(false);
            take(ids);
          }}
        />
      )}
      {fixed && (
        <>
          {renderReader(fixed, true)}
          <div
            className="divider"
            role="separator"
            tabIndex={0}
            aria-label="Reading width"
            aria-valuenow={Math.round(split * 100)}
            aria-orientation="vertical"
            onKeyDown={(e) => {
              if (e.key === "ArrowLeft" || e.key === "ArrowRight")
                divide(
                  Math.max(
                    0.3,
                    Math.min(
                      0.7,
                      split + (e.key === "ArrowLeft" ? -0.02 : 0.02),
                    ),
                  ),
                );
            }}
            onPointerDown={(e) => {
              e.preventDefault();
              gesture((v) =>
                divide(Math.max(0.3, Math.min(0.7, v.clientX / innerWidth))),
              );
            }}
          />
        </>
      )}
      {home && (
        <Home
          close={() => welcome(false)}
          history={session?.history || []}
          session={session}
          confirmShare={shareReview.confirm}
          refreshUsage={refresh}
          papers={papers}
          action={(k, q) => {
            if (k === "pdf") return pickFiles(true);
            welcome(false);
            choose();
            if (k === "ask") {
              write(q || "");
              if (session?.visitor_until && q?.trim()) {
                refresh();
                plan({
                  text: q,
                  free: false,
                  ids: [],
                  collection,
                  data: imported,
                  notes: [],
                  context: [],
                });
              } else setTimeout(() => question.current?.focus(), 100);
            } else {
              if (q?.trim()) write(q);
              pickFiles();
            }
          }}
          example={(r) => {
            welcome(false);
            addResult(r);
          }}
          openIssue={(id) => {
            welcome(false);
            showIssue(issues.find((i) => i.id === id)!);
          }}
        />
      )}
      {draftTables && (
        <Tables
          draft={draftTables}
          use={addTables}
          close={() => previewing(undefined)}
        />
      )}
      {cutQuestion && (
        <div className="shade" onClick={() => askCut(undefined)}>
          <section className="sheet plan" onClick={(e) => e.stopPropagation()}>
            <div className="sidehead">
              <b>Ask about an excerpt</b>
              <button title="Cancel question" onClick={() => askCut(undefined)}>
                <X />
              </button>
            </div>
            <p>
              OpenAI receives your question, the paper title and up to 15,000
              characters of extracted text. Images stay in this browser.
            </p>
            <textarea
              maxLength={1400}
              value={cutQuestion.text}
              onChange={(e) => askCut({ ...cutQuestion, text: e.target.value })}
            />
            {session?.visitor_until && (
              <>
                <p>Estimated limit · $0.50</p>
                <Allowance session={session} />
                {trialBlock(session) && (
                  <p role="status">{trialBlock(session)}</p>
                )}
              </>
            )}
            <details open>
              <summary>
                Page {cutQuestion.clip.clip!.page} ·{" "}
                {cutQuestion.clip.clip!.version}
              </summary>
              <p>{cutQuestion.clip.text.slice(0, 15000)}</p>
            </details>
            <button
              className="solid"
              disabled={
                waiting ||
                !session ||
                !!trialBlock(session) ||
                cutQuestion.text.length > 1400 ||
                !cutQuestion.text.trim()
              }
              onClick={explain}
            >
              {waiting ? "Reading…" : "Ask once"}
            </button>
          </section>
        </div>
      )}
      {review && (
        <div className="shade" onClick={() => plan(undefined)}>
          <section className="sheet plan" onClick={(e) => e.stopPropagation()}>
            <div className="sidehead">
              <b>{review.free ? "Explore once" : "Review analysis"}</b>
              <button title="Cancel plan" onClick={() => plan(undefined)}>
                <X />
              </button>
            </div>
            <p>
              {review.free
                ? "Suggest relevant papers and a test. Run one analysis and return its materials to this area."
                : review.parent
                  ? "Follow-up · " +
                    (runs[review.parent]?.result?.title || review.parent)
                  : session?.visitor_until
                    ? "Confirm what to share for this analysis."
                    : "Check the question and evidence before the agent analyzes the selected data."}
            </p>
            <textarea
              maxLength={2400}
              placeholder="Optional direction"
              value={review.text}
              onChange={(e) => plan({ ...review, text: e.target.value })}
            />
            <p>
              <b>Dataset</b>
              {" · "}
              {review.data?.label ||
                (review.collection === "main"
                  ? mainLabel
                  : "Design fixation")}{" "}
              ·{" "}
              {review.data
                ? "imported dataset"
                : review.ids.length
                  ? review.ids.length + " unique papers"
                  : "full collection"}
            </p>
            {review.ids.some(
              (id) => papers[id].collection !== review.collection,
            ) ? (
              <div className="warning">
                <p>
                  These papers span separate collections. Choose one to analyze.
                </p>
                {(["main", "hci"] as const).map((k) => (
                  <button
                    key={k}
                    onClick={() =>
                      plan({
                        ...review,
                        collection: k,
                        ids: review.ids.filter(
                          (id) => papers[id].collection === k,
                        ),
                      })
                    }
                  >
                    {k === "main" ? "Use team research" : "Use design fixation"}
                  </button>
                ))}
              </div>
            ) : (
              review.ids.length > 0 && (
                <details>
                  <summary>Selected records</summary>
                  {review.ids.map((id) => (
                    <p key={id}>{papers[id].title}</p>
                  ))}
                </details>
              )
            )}
            {review.notes.length > 0 && (
              <details open>
                <summary>{review.notes.length} notes or excerpts</summary>
                {review.notes.map((t, k) => (
                  <p key={k}>
                    <button
                      title="Exclude this note"
                      onClick={() =>
                        plan({
                          ...review,
                          notes: review.notes.filter((_, j) => j !== k),
                        })
                      }
                    >
                      <X />
                    </button>{" "}
                    {t}
                  </p>
                ))}
              </details>
            )}
            {review.context.length > 0 && (
              <p>
                Share summaries ·{" "}
                {review.context.map((k) => runs[k]?.result?.title).join(", ")}
              </p>
            )}
            <p>
              OpenAI receives the question, shared context and relevant data
              excerpts.{" "}
              {session?.visitor_until
                ? "The host retains uploaded tables and run records."
                : "The workflow executes analysis code on the server, checks the result and renders a view."}
            </p>
            <label>
              Limit per task{" "}
              <select
                aria-label="Limit per task"
                value={budget}
                onChange={(e) => setBudget(+e.target.value)}
              >
                {[0.1, 0.25, 0.5, 1, 2].map((x) => (
                  <option key={x} value={x}>
                    $ {x.toFixed(2)}
                  </option>
                ))}
              </select>
            </label>
            {session?.visitor_until ? (
              <>
                <Allowance session={session} />
                {trialBlock(session) && (
                  <p role="status">{trialBlock(session)}</p>
                )}
              </>
            ) : (
              <p>
                Shared API budget · $ {session?.spent.toFixed(3)} / ${" "}
                {session?.cap}
              </p>
            )}
            <button
              className="solid"
              disabled={
                waiting ||
                !session ||
                !!trialBlock(session) ||
                (!review.free && !review.text.trim()) ||
                review.ids.some(
                  (id) => papers[id].collection !== review.collection,
                )
              }
              onClick={() =>
                submit(
                  review.text,
                  review.area,
                  review.focus,
                  review.free,
                  review,
                )
              }
            >
              Run once
            </button>
            {session?.visitor_until && trialBlock(session) && (
              <button
                className="trialExplore"
                onClick={() => {
                  plan(undefined);
                  welcome(true);
                  requestAnimationFrame(() =>
                    document
                      .querySelector<HTMLElement>(".exampleDesk")
                      ?.focus(),
                  );
                }}
              >
                View recorded analyses <ChevronRight />
              </button>
            )}
          </section>
        </div>
      )}
      <input
        type="file"
        hidden
        multiple
        accept={
          replaySite
            ? ".pdf,application/pdf"
            : ".csv,.tsv,.json,.jsonl,.pdf,.txt,image/jpeg,image/png,image/gif,image/webp"
        }
        ref={upload}
        onChange={(e) => {
          bring(Array.from(e.target.files || []), "");
          e.target.value = "";
        }}
      />

      {mapShown && present < 0 && (
        <div className="navigatorBox">
          {!!visible.length &&
            (() => {
              const b = bounds(visible),
                pad = 60;
              return (
                <svg
                  viewBox={`${b.x - pad} ${b.y - pad} ${b.w + pad * 2} ${b.h + pad * 2}`}
                  onClick={(e) => {
                    const svg = e.currentTarget;
                    const v = new DOMPoint(
                      e.clientX,
                      e.clientY,
                    ).matrixTransform(svg.getScreenCTM()!.inverse());
                    setCamera({
                      ...camera,
                      x: innerWidth / 2 - v.x * camera.zoom,
                      y: (innerHeight - 90) / 2 - v.y * camera.zoom,
                    });
                  }}
                >
                  {visible.map((v) => (
                    <rect
                      key={v.id}
                      x={v.x}
                      y={v.y}
                      width={v.w}
                      height={v.h}
                      fill={
                        v.fill || (v.id === selected ? "#e2ed22" : "#aaa99b")
                      }
                    />
                  ))}
                  <rect
                    x={((left ? 256 : 0) - camera.x) / camera.zoom}
                    y={-camera.y / camera.zoom}
                    width={(innerWidth - (left ? 256 : 0)) / camera.zoom}
                    height={(innerHeight - 100) / camera.zoom}
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.5"
                    vectorEffect="non-scaling-stroke"
                  />
                </svg>
              );
            })()}
          {bookmarks.map((b, i) => (
            <div key={i}>
              <button onClick={() => setCamera(b.camera)}>{b.name}</button>
              <button onClick={() => mark(bookmarks.filter((_, k) => k !== i))}>
                <X />
              </button>
            </div>
          ))}
          <button
            onClick={() => {
              const n = window.prompt("Name this view");
              if (n?.trim()) mark([...bookmarks, { name: n, camera }]);
            }}
          >
            <BookmarkPlus />
            Save current view
          </button>
        </div>
      )}
      {present >= 0 && (
        <div className="presentBar">
          <button onClick={() => presentAt(Math.max(0, present - 1))}>←</button>
          {present + 1} / {bookmarks.length || visible.length}　
          {bookmarks[present]?.name}
          <button onClick={() => presentAt(present + 1)}>→</button>
          <button onClick={() => presentAt(-1)}>Exit</button>
        </div>
      )}
      {shareReview.view}
      {offline && (
        <div className="trialConnection" role="status">
          {offline}{" "}
          <button
            onClick={() => {
              refresh();
              reconnect();
            }}
          >
            Reconnect
          </button>
        </div>
      )}
      {msg && <div className="toast">{msg}</div>}
    </main>
  );
}
createRoot(document.getElementById("root")!).render(<Canvas />);
