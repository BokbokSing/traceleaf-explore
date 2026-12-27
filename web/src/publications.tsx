import { useState, useRef, useEffect } from "react";
import {
  ArrowRight,
  Bookmark,
  BookOpen,
  Check,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  GripVertical,
  Plus,
  X,
} from "lucide-react";
import { bendPage } from "./leaf";
import { Thumb } from "./reader";
import { FocusButton, hasPDF, readingVersion, SourceLink } from "./reading";
import {
  caption,
  changeProject,
  guides,
  initialProjects,
  project,
  projectKey,
  read,
  relevance,
  uuid,
  type Issue,
  type Paper,
  type Papers,
} from "./research";
import { storage, type Item } from "./store";
export function dragPapers(ids: string[], from?: string) {
  return (e: React.DragEvent) => {
    e.dataTransfer.setData(
      "application/x-paper",
      JSON.stringify({ ids, from }),
    );
    e.dataTransfer.effectAllowed = "copy";
  };
}
export function carried(e: React.DragEvent, papers: Papers) {
  try {
    const { ids, from } = JSON.parse(
      e.dataTransfer.getData("application/x-paper"),
    );
    if (Array.isArray(ids))
      return {
        ids: ids.filter(
          (id) => typeof id === "string" && Object.hasOwn(papers, id),
        ),
        from: typeof from === "string" ? from : undefined,
      };
  } catch {}
}
import { Logo, Cover } from "./identity";
export { Cover };
type Desk = { papers: Papers; take: (ids: string[], from?: string) => void };
export function Magazine({
  issue: i,
  focusPaper,
  papers,
  take,
  close,
  turn,
  page,
  analyze,
  folded,
  fold,
  selected,
  unfinished,
}: {
  folded?: boolean;
  fold: () => void;
  selected: boolean;
  unfinished: number;
  issue: Issue;
  focusPaper: (p: Paper) => void;
  close: () => void;
  turn: (n: number) => void;
  page: number;
  analyze: () => void;
} & Desk) {
  const p = papers[i.papers[page - 1]];
  const book = useRef<HTMLElement>(null);
  const [flip, animate] = useState(0);
  function leaf(delta: number, preview = false) {
    if (page + delta < 0 || page + delta > i.papers.length) return;
    if (
      !preview &&
      book.current &&
      !matchMedia("(prefers-reduced-motion: reduce)").matches
    )
      bendPage(book.current, Math.sign(delta)).release(0, true);
    animate(delta);
    turn(page + delta);
  }
  useEffect(() => {
    if (!selected || folded) return;
    const key = (e: KeyboardEvent) => {
      if (
        document.querySelector(".home,.presentMode") ||
        (e.target as Element).closest("input,textarea,select,[contenteditable]")
      )
        return;
      if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
        e.preventDefault();
        leaf(e.key === "ArrowRight" ? 1 : -1);
      }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [page, selected, folded, i.papers.length]);
  function drag(e: React.PointerEvent, dir: number) {
    e.stopPropagation();
    const sheet = matchMedia("(prefers-reduced-motion: reduce)").matches
      ? undefined
      : bendPage(book.current!, dir);
    const width = book.current!.getBoundingClientRect().width;
    let f = 0;
    function move(v: PointerEvent) {
      f = Math.max(
        0,
        Math.min(1, ((e.clientX - v.clientX) * dir) / (width * 0.5)),
      );
      sheet?.draw(f * 0.52);
    }
    function end(v: PointerEvent) {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", end);
      window.removeEventListener("pointercancel", end);
      const advance =
        v.type !== "pointercancel" &&
        (f > 0.22 || Math.abs(v.clientX - e.clientX) < 4);
      sheet?.release(f * 0.52, advance);
      if (advance) leaf(dir, true);
    }
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", end);
    window.addEventListener("pointercancel", end);
  }
  if (folded)
    return (
      <div className="closedBook" onDoubleClick={fold}>
        <Cover issue={i} />
        <button title="Open issue" onClick={fold}>
          <BookOpen /> Open issue
        </button>
      </div>
    );
  return (
    <section className="magazine" ref={book}>
      <div className="readhead">
        <b>
          {i.tag}　 /　 {i.title}
        </b>
        <button title="Close cover" onClick={fold}>
          <BookOpen /> Close cover
        </button>
        <button title="Return issue to shelf" onClick={close}>
          <X />
        </button>
      </div>
      <div
        className={
          "leaves " + (flip > 0 ? "forward" : flip < 0 ? "backward" : "")
        }
        key={page}
      >
        {!page || !p ? (
          <>
            <Cover issue={i} />
            <div className="contents">
              <h2>Contents</h2>
              <p>{i.intro}</p>
              {unfinished > 0 && <small>{unfinished} open reading marks</small>}
              {i.papers.map(
                (id, n) =>
                  papers[id] && (
                    <button
                      key={id}
                      draggable
                      onDragStart={dragPapers([id])}
                      onClick={() => leaf(n + 1 - page)}
                    >
                      <em>{String(n + 1).padStart(2, "0")}</em>
                      <span>{papers[id].title}</span>
                      <ChevronRight />
                    </button>
                  ),
              )}
            </div>
          </>
        ) : (
          <>
            <div className="plate">
              <button
                title={hasPDF(p) ? "Read on canvas" : "Open record on canvas"}
                onClick={() => take([p.id])}
                draggable
                onDragStart={dragPapers([p.id])}
              >
                <Thumb paper={p} spread />
              </button>
            </div>
            <div className="contents guide">
              <small className="folioNo">
                FIELD NOTES　 /　 {String(page).padStart(2, "0")}
              </small>
              <h2>{p.title}</h2>
              <small>{caption(p)}</small>
              <p>
                {guides[p.id] ||
                  "Which assumptions or methods in this paper might carry over to your question?"}
              </p>
              <div className="readingActions">
                <button className="solid" onClick={() => take([p.id])}>
                  <BookOpen />
                  {hasPDF(p) ? "Open paper" : "Open record"}
                </button>
                {hasPDF(p) && (
                  <FocusButton shortcut onClick={() => focusPaper(p)} />
                )}
                <SourceLink paper={p} />
              </div>
              {(p.version || hasPDF(p)) && <small>{readingVersion(p)}</small>}
            </div>
          </>
        )}
      </div>
      {page > 0 && (
        <button
          className="pageEdge previous"
          title="Turn back"
          onPointerDown={(e) => drag(e, -1)}
          onClick={(e) => {
            if (!e.detail) leaf(-1);
          }}
        />
      )}
      {page < i.papers.length && (
        <button
          className="pageEdge next"
          title="Turn forward"
          onPointerDown={(e) => drag(e, 1)}
          onClick={(e) => {
            if (!e.detail) leaf(1);
          }}
        />
      )}
      <div className="turn">
        <button
          onClick={() => {
            if (page) leaf(-page);
          }}
        >
          Contents
        </button>
        <button onClick={() => take(i.papers)}>Take stack</button>
        {i.kind !== "local" && <button onClick={analyze}>Explore data</button>}
        <div className="spacer" />
        <button title="Previous leaf" disabled={!page} onClick={() => leaf(-1)}>
          <ChevronLeft />
        </button>
        {page + 1} / {i.papers.length + 1}
        <button
          title="Next leaf"
          disabled={page === i.papers.length}
          onClick={() => leaf(1)}
        >
          <ChevronRight />
        </button>
      </div>
    </section>
  );
}
export function Card({
  paper: p,
  focus,
  open,
  collect,
  saved,
  page,
}: {
  paper: Paper;
  open: () => void;
  focus: () => void;
  collect: () => void;
  saved: boolean;
  page: number;
}) {
  return (
    <div
      className="paperCard"
      title={hasPDF(p) ? "Double-click to focus" : undefined}
    >
      <div>
        <Thumb paper={p} />
        <div>
          <b>{p.title}</b>
          <small>{caption(p)}</small>
        </div>
      </div>
      <div>
        <button
          draggable
          onDragStart={dragPapers([p.id])}
          title="Drag to shelf"
        >
          <GripVertical />
        </button>
        <button title="Save to shelf" onClick={collect}>
          <Bookmark fill={saved ? "currentColor" : "none"} />
        </button>
        <div className="spacer" />
        {hasPDF(p) && <FocusButton shortcut onClick={focus} />}
        <button onClick={open}>
          {hasPDF(p) ? (page > 1 ? "Page " + page : "Open PDF") : "Details"}{" "}
          <ArrowRight />
        </button>
      </div>
    </div>
  );
}
export function Stack({
  item,
  papers,
  take,
  remove,
  visible,
  collect,
}: {
  item: Item;
  remove: (id: string) => void;
  visible: Set<string>;
  collect: () => void;
} & Desk) {
  return (
    <div className="paperStack">
      <div className="readhead">
        <button
          draggable
          title="Drag stack to shelf"
          onDragStart={dragPapers(item.ids!, item.id)}
        >
          <GripVertical />
        </button>
        <b>{item.ids!.length} papers</b>
        <button onClick={collect} title="Save stack to shelf">
          <Bookmark />
        </button>
      </div>
      <div className="stackList">
        {item.ids!.map((id) => (
          <div key={id}>
            <button
              draggable
              onDragStart={dragPapers([id], item.id)}
              onClick={() => take([id], item.id)}
            >
              {visible.has(id) ? <Check /> : <Plus />}
              <span title={papers[id]?.title}>{papers[id]?.title || id}</span>
            </button>
            <button title="Remove from Stack" onClick={() => remove(id)}>
              <X />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
export function Details({
  paper: p,
  open,
  topic,
  close,
  origin,
  back,
  collect,
}: {
  paper: Paper;
  open: () => void;
  topic: string;
  close: () => void;
  origin?: Item["origin"];
  back: () => void;
  collect: () => void;
}) {
  const matches = relevance(p, topic);
  return (
    <>
      <div className="sidehead">
        <b>Paper details</b>
        <button onClick={close} title="Back to shelf">
          <X />
        </button>
      </div>
      <div className="scroll detailPaper">
        <Thumb paper={p} />
        <h3>{p.title}</h3>
        <p>{p.by.join(", ")}</p>
        <small>{[p.year, p.field].filter(Boolean).join(" · ")}</small>
        <p>{p.topic}</p>
        <button className="solid" onClick={open}>
          <BookOpen />
          {hasPDF(p) ? "Read paper" : "View record"}
        </button>{" "}
        <button title="Add to collection" onClick={collect}>
          <Bookmark />
        </button>
        <h4>Source</h4>
        {p.url && (
          <a href={p.url} target="_blank" rel="noreferrer">
            Original record <ExternalLink size={13} />
          </a>
        )}
        <p>
          {readingVersion(p)}
          {p.seed
            ? " · Earlier manuscript, distinct from the 2019 journal version."
            : ""}
        </p>
        {p.preprint && (
          <a href={p.preprint} target="_blank" rel="noreferrer">
            Reading version ↗
          </a>
        )}
        {p.file && (
          <p>Imported on this device. Publication source unverified.</p>
        )}
        {origin && (
          <>
            <h4>Extracted from</h4>
            <p>{origin.filter}</p>
            <button onClick={back}>
              Show source · {origin.hash?.slice(0, 8) || "Canvas"}
            </button>
          </>
        )}
        <h4>Project connection</h4>
        <p>
          {topic
            ? matches.length
              ? "Shared terms · " + matches.join(", ")
              : "No shared terms in the title, topic or field."
            : "Add a project interest in Home to compare terms."}
        </p>
        {guides[p.id] && (
          <>
            <h4>Reading prompt</h4>
            <p>{guides[p.id]}</p>
          </>
        )}
      </div>
    </>
  );
}
export function CollectionTable({
  rows,
  take,
}: {
  rows: Paper[];
  take: (ids: string[]) => void;
}) {
  const [q, input] = useState(""),
    [field, sort] = useState(""),
    [asc, order] = useState(true),
    [ids, select] = useState<string[]>([]);
  const value = (p: Paper, k: string) =>
    k === "Authors"
      ? p.by.length
      : k === "Year"
        ? p.year || 0
        : k === "Field"
          ? p.field
          : p.title;
  const filtered = rows.filter((p) =>
    (p.title + " " + caption(p)).toLowerCase().includes(q.toLowerCase()),
  );
  if (field)
    filtered.sort((a, b) => {
      const x = value(a, field),
        y = value(b, field);
      return (x === y ? 0 : x < y ? -1 : 1) * (asc ? 1 : -1);
    });
  const counts = filtered
    .map((p) => p.by.length)
    .filter((n) => n > 0)
    .sort((a, b) => a - b);
  const mid = Math.floor(counts.length / 2),
    median =
      counts.length % 2 ? counts[mid] : (counts[mid] + counts[mid - 1]) / 2;
  return (
    <section className="browse">
      <form onSubmit={(e) => e.preventDefault()}>
        <input
          placeholder="Filter records"
          value={q}
          onChange={(e) => input(e.target.value)}
        />
        <button
          type="button"
          disabled={!filtered.length}
          onClick={() => select(filtered.map((p) => p.id))}
        >
          Select {filtered.length}
        </button>
        <button
          type="button"
          className="solid"
          disabled={!ids.length}
          onClick={() => take(ids)}
        >
          Extract {ids.length || ""}
        </button>
      </form>
      <p className="localSummary">
        Local summary · {filtered.length} records{" "}
        {counts.length > 0 && (
          <>
            {" "}
            · Median authors {median} · Range {counts[0]}–{counts.at(-1)}
          </>
        )}{" "}
        {counts.length < filtered.length && (
          <> · {filtered.length - counts.length} unknown</>
        )}
      </p>
      <div className="records">
        <table>
          <thead>
            <tr>
              <th></th>
              {["Title", "Year", "Authors", "Field"].map((k) => (
                <th key={k}>
                  <button
                    onClick={() => {
                      sort(k);
                      order(k === field ? !asc : true);
                    }}
                  >
                    {k} {field === k ? (asc ? "↑" : "↓") : ""}
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {filtered.map((p) => (
              <tr
                key={p.id}
                onClick={() =>
                  select(
                    ids.includes(p.id)
                      ? ids.filter((x) => x !== p.id)
                      : [...ids, p.id],
                  )
                }
              >
                <td>
                  <input
                    type="checkbox"
                    readOnly
                    checked={ids.includes(p.id)}
                  />
                </td>
                <td>{p.title}</td>
                <td>{p.year}</td>
                <td>{p.by.length || "—"}</td>
                <td>{p.field}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
