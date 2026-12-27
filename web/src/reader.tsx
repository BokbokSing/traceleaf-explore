/// <reference types="vite/client" />
import { useEffect, useRef, useState } from "react";
import type { ConfirmShare } from "./trial";
import {
  ChevronLeft,
  ChevronRight,
  Crop,
  ExternalLink,
  Highlighter,
  PanelRightOpen,
  Search,
  Send,
  TextQuote,
  X,
} from "lucide-react";
import { getAsset, saveAsset, type Paper, type Clip } from "./research";
import { TextOverlay, marks, enclose, type Passage } from "./passage";
import { record as recordInterest } from "./memory";
import { api, type Item } from "./store";
import { EditorialCover, readingNote, SourceLink } from "./readingNotes";
import type { PDFDocumentProxy } from "pdfjs-dist";

const cache = new Map<string, Promise<PDFDocumentProxy>>();
async function start(p: Paper) {
  const pdf = await import("pdfjs-dist");
  pdf.GlobalWorkerOptions.workerSrc = (
    await import("pdfjs-dist/build/pdf.worker.min.mjs?url")
  ).default;
  const source = p.file
    ? { data: new Uint8Array(await (await getAsset(p.file)).arrayBuffer()) }
    : { url: p.pdf! };
  return pdf.getDocument({
    ...source,
    useSystemFonts: true,
    stopAtErrors: false,
  }).promise;
}
function load(p: Paper) {
  const k = p.file || p.pdf!;
  if (!cache.has(k)) {
    const doc = start(p);
    cache.set(k, doc);
    doc.catch(() => cache.delete(k));
  }
  return cache.get(k)!;
}
export function Asset({ id, crop }: { id: string; crop?: Item["crop"] }) {
  const [url, set] = useState("");
  useEffect(() => {
    let alive = true,
      src = "";
    getAsset(id)
      .then((b) => {
        if (alive) {
          src = URL.createObjectURL(b);
          set(src);
        }
      })
      .catch(() => {});
    return () => {
      alive = false;
      if (src) URL.revokeObjectURL(src);
    };
  }, [id]);
  return url ? (
    <div className="mediaView">
      <img
        draggable={false}
        className="media"
        alt="Saved material"
        src={url}
        style={
          crop
            ? {
                position: "absolute",
                left: crop.x * 100 + "%",
                top: crop.y * 100 + "%",
                width: crop.w * 100 + "%",
                height: crop.h * 100 + "%",
              }
            : undefined
        }
      />
    </div>
  ) : null;
}

type Token = { text: string; x: number; y: number; w: number; h: number };
type Box = [number, number, number, number];
const textCache = new WeakMap<PDFDocumentProxy, Map<number, string>>();
async function words(doc: PDFDocumentProxy, n: number) {
  const page = await doc.getPage(n),
    v = page.getViewport({ scale: 1 });
  const list: Token[] = [];
  for (const token of (await page.getTextContent()).items) {
    if (!("str" in token) || !token.str.trim()) continue;
    const [x, y] = v.convertToViewportPoint(
      token.transform[4],
      token.transform[5],
    );
    list.push({
      text: token.str,
      x: x / v.width,
      y: (y - token.height * 0.82) / v.height,
      w: token.width / v.width,
      h: token.height / v.height,
    });
  }
  if (!textCache.has(doc)) textCache.set(doc, new Map());
  textCache.get(doc)!.set(n, list.map((t) => t.text).join(" "));
  return list;
}
const previews = new Map<string, string>();
export function Thumb({
  paper: p,
  spread = false,
}: {
  paper: Paper;
  spread?: boolean;
}) {
  if (!p.file && !p.pdf) return <EditorialCover paper={p} spread={spread} />;
  return <PagePreview key={p.file || p.pdf} paper={p} spread={spread} />;
}
function PagePreview({ paper: p, spread }: { paper: Paper; spread: boolean }) {
  const k = p.file || p.pdf || "";
  const [url, set] = useState(previews.get(k));
  useEffect(() => {
    if (!k || previews.has(k)) {
      set(previews.get(k));
      return;
    }
    let active = true;
    load(p)
      .then(async (d) => {
        const page = await d.getPage(1);
        if (!active) return;
        const cv = document.createElement("canvas"),
          v = page.getViewport({
            scale: 240 / page.getViewport({ scale: 1 }).width,
          });
        cv.width = v.width;
        cv.height = v.height;
        await page.render({ canvas: cv, viewport: v }).promise;
        const result = cv.toDataURL("image/jpeg", 0.77);
        previews.set(k, result);
        if (active) set(result);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [k]);
  return url ? (
    <img className="paper-thumb" src={url} alt="PDF first page" />
  ) : (
    <EditorialCover paper={p} spread={spread} />
  );
}
type ReaderProps = {
  playback: boolean;
  confirmShare: ConfirmShare;
  refreshUsage: () => void;
  paper: Paper;
  page: number;
  turn: (n: number) => void;
  focus: boolean;
  toggle: () => void;
  close: () => void;
  clips: Item[];
  jump: (i: Item) => void;
  target?: { id: string };
  extract: (
    clip: Clip,
    text: string,
    action?: "mark" | "ask" | "extract",
  ) => void;
  engage: () => void;
  modify: (i: Item, c?: Clip) => void;
  share: (t: Item) => void;
  reveal: (t: Item) => void;
  tell: (text: string) => void;
};
const boxStyle = ([x, y, w, h]: Box) => ({
  left: x * 100 + "%",
  top: y * 100 + "%",
  width: w * 100 + "%",
  height: h * 100 + "%",
});
export function Reader({
  playback,
  confirmShare,
  refreshUsage,
  paper: p,
  page,
  turn,
  focus,
  toggle,
  close,
  clips,
  jump,
  target,
  extract,
  engage,
  modify,
  share,
  reveal,
  tell,
}: ReaderProps) {
  const [doc, setDoc] = useState<PDFDocumentProxy>();
  const [error, fail] = useState("");
  const note = readingNote(p);
  const [wordsHere, tokens] = useState<Token[]>([]);
  const [loaded, ready] = useState(false);
  const [drag, setDrag] = useState<Box>();
  const [mode, change] = useState<
    "clip" | "highlight" | "passage" | "ask" | "search"
  >("passage");
  const [passage, pick] = useState<Passage>();
  const [selected, select] = useState("");
  const selectedMark = clips.find((c) => c.id === selected);
  const [kind, mark] = useState("Highlight");
  const [flashing, flash] = useState("");
  function reset() {
    select("");
    pick(undefined);
    window.getSelection()?.removeAllRanges();
  }
  function record(action: "mark" | "ask" | "extract", style = kind) {
    if (!passage) return;
    const comment = [
      "Definition",
      "Uncertain",
      "Question",
      "Condition",
    ].includes(style)
      ? prompt(
          (
            {
              Definition: "Term",
              Uncertain: "What needs checking?",
              Question: "Your question",
              Condition: "Value, unit or condition",
            } as Record<string, string>
          )[style],
        ) || undefined
      : undefined;
    extract({ ...passage.clip, mark: style, comment }, passage.text, action);
    reset();
  }
  const [q, write] = useState(""),
    [term, search] = useState("");
  const [answer, reply] = useState<{
    answer: string;
    pages: number[];
    next_question: string;
  }>();
  const [hits, matches] = useState<number[]>([]),
    [looking, wait] = useState(false);
  const [zoom, scale] = useState(1);
  const canvas = useRef<HTMLCanvasElement>(null);
  const scroll = useRef<HTMLDivElement>(null);
  const citation = {
    work: p.id,
    page,
    fingerprint: p.fingerprint || doc?.fingerprints[0] || p.file,
    version: p.version || p.url || "Local document",
  };
  useEffect(() => {
    if (p.file || p.pdf)
      load(p)
        .then(setDoc)
        .catch(() =>
          fail(
            "Could not load the reading copy. Open its source or attach a PDF.",
          ),
        );
  }, [p.file, p.pdf]);
  useEffect(() => {
    if (!doc || !canvas.current) return;
    let active = true,
      job: { cancel: () => void } | undefined;
    ready(false);
    pick(undefined);
    select("");
    tokens([]);
    setDrag(undefined);
    doc
      .getPage(page)
      .then(async (pg) => {
        if (!active || !canvas.current) return;
        const cv = canvas.current;
        const v = pg.getViewport({
          scale: 1296 / pg.getViewport({ scale: 1 }).width,
        });
        cv.width = Math.round(v.width);
        cv.height = Math.round(v.height);
        const render = pg.render({ canvas: cv, viewport: v });
        job = render;
        await render.promise;
        if (!active) return;
        ready(true);
        scroll.current?.scrollTo(0, 0);
        const tt = await words(doc, page);
        if (active) tokens(tt);
      })
      .catch(() => {
        if (active) fail("This page could not be rendered.");
      });
    return () => {
      active = false;
      job?.cancel();
    };
  }, [doc, page]);
  useEffect(() => {
    if (!loaded || !target) return;
    const c = clips.find((x) => x.id === target.id)?.clip;
    if (!c || c.page !== page) return;
    if (c.fingerprint && c.fingerprint !== citation.fingerprint) {
      tell("Different PDF version. Original page position may have changed.");
      return;
    }
    const box = scroll.current;
    flash(target.id);
    const timer = setTimeout(() => flash(""), 1900);
    if (box && c.rect)
      box.scrollTo({
        top: Math.max(
          0,
          c.rect[1] * box.scrollHeight - box.clientHeight * 0.25,
        ),
        left: Math.max(0, c.rect[0] * box.scrollWidth - box.clientWidth * 0.25),
      });
    return () => clearTimeout(timer);
  }, [loaded, target, page, zoom]);
  async function find() {
    if (!doc || !q.trim() || looking) return;
    wait(true);
    try {
      const needle = q.trim().toLowerCase(),
        found = [];
      for (let n = 1; n <= doc.numPages; n++) {
        if (!textCache.get(doc)?.has(n)) await words(doc, n);
        if (textCache.get(doc)!.get(n)!.toLowerCase().includes(needle))
          found.push(n);
      }
      matches(found);
      search(needle);
      if (found.length) turn(found[0]);
    } catch {
      tell("Search interrupted while reading this PDF.");
    } finally {
      wait(false);
    }
  }
  async function ask() {
    if (!q.trim() || looking) return;
    if (!wordsHere.length) return tell("No searchable text on this page.");
    if (
      !(await confirmShare(
        "read",
        q,
        "the paper title and up to 15,000 characters from page " + page,
      ))
    )
      return;
    wait(true);
    reply(undefined);
    try {
      const result = await api<{
        answer: string;
        pages: number[];
        next_question: string;
      }>(
        "read",
        {
          title: p.title.slice(0, 600),
          question: q,
          passages: {
            [page]: wordsHere
              .map((t) => t.text)
              .join(" ")
              .slice(0, 15000),
          },
        },
        true,
      );
      recordInterest("Question", q);
      reply(result);
    } catch (e) {
      tell(String(e));
    } finally {
      refreshUsage();
      wait(false);
    }
  }
  function begin(e: React.PointerEvent<HTMLDivElement>) {
    if (!loaded || e.button !== 0 || !["clip", "highlight"].includes(mode))
      return;
    const r = e.currentTarget.getBoundingClientRect();
    const xy = (a: { clientX: number; clientY: number }) => [
      Math.min(1, Math.max(0, (a.clientX - r.left) / r.width)),
      Math.min(1, Math.max(0, (a.clientY - r.top) / r.height)),
    ];
    const [x, y] = xy(e);
    let b: Box | undefined;
    function move(v: PointerEvent) {
      const [i, j] = xy(v);
      b = [Math.min(x, i), Math.min(y, j), Math.abs(x - i), Math.abs(y - j)];
      setDrag(b);
    }
    async function end() {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", end);
      window.removeEventListener("pointercancel", cancel);
      setDrag(undefined);
      if (!b || b[2] * r.width < 5 || b[3] * r.height < 5 || !canvas.current)
        return;
      const [x, y, w, h] = b;
      const selected = wordsHere
        .filter(
          (t) => t.x + t.w > x && t.x < x + w && t.y + t.h > y && t.y < y + h,
        )
        .map((t) => t.text)
        .join(" ");
      if (mode === "highlight") {
        if (!selected)
          return tell("No text in this selection. Try a figure clip.");
        const boxes = wordsHere
          .filter(
            (t) => t.x + t.w > x && t.x < x + w && t.y + t.h > y && t.y < y + h,
          )
          .map((t) => [t.x, t.y, t.w, t.h] as Box);
        extract(
          {
            ...citation,
            rect: boxes.length ? enclose(boxes) : b,
            boxes,
            mark: "Highlight",
          },
          selected,
        );
        return;
      }
      const cv = document.createElement("canvas"),
        src = canvas.current;
      cv.width = src.width * w;
      cv.height = src.height * h;
      cv.getContext("2d")!.drawImage(
        src,
        x * src.width,
        y * src.height,
        cv.width,
        cv.height,
        0,
        0,
        cv.width,
        cv.height,
      );
      cv.toBlob(async (blob) => {
        if (blob)
          try {
            extract(
              {
                ...citation,
                rect: b,
                ratio: cv.height / cv.width,
                asset: await saveAsset(blob),
              },
              selected.slice(0, 2000),
            );
          } catch {
            tell("Local storage is full.");
          }
      });
    }
    function cancel() {
      b = undefined;
      void end();
    }
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", end);
    window.addEventListener("pointercancel", cancel);
  }
  return (
    <section
      className={"reader" + (focus ? " focused" : "")}
      onWheel={(e) => e.stopPropagation()}
      onDoubleClick={(e) => {
        e.stopPropagation();
        engage();
      }}
      onPointerDownCapture={(e) => {
        if ((e.target as Element).closest(".readerBody,.readtools")) engage();
      }}
    >
      <div className="readhead">
        <b title={p.title}>{p.title}</b>
        <button
          title={focus ? "Return to desk" : "Focus reading"}
          onClick={toggle}
        >
          <PanelRightOpen />
        </button>
        <button title="Close reading" onClick={close}>
          <X />
        </button>
      </div>
      {(p.file || p.pdf) && !error && (
        <div className="readtools" onPointerDown={(e) => e.stopPropagation()}>
          <button
            title="Previous page"
            disabled={page <= 1}
            onClick={() => turn(page - 1)}
          >
            <ChevronLeft />
          </button>
          <span>
            {page} / {doc?.numPages || "…"}
          </span>
          <button
            title="Next page"
            disabled={!doc || page >= doc.numPages}
            onClick={() => turn(page + 1)}
          >
            <ChevronRight />
          </button>
          <div className="spacer" />
          {(
            [
              ["clip", Crop, "Clip figure"],
              ["highlight", Highlighter, "Highlight text"],
              ["passage", TextQuote, "Select text"],
              ["search", Search, "Find in PDF"],
              ["ask", Send, "Ask this page"],
            ] as const
          )
            .filter(([m]) => !playback || m !== "ask")
            .map(([m, I, t]) => (
              <button
                key={m}
                title={t}
                className={m === mode ? "active" : ""}
                onClick={() => {
                  reset();
                  change(m);
                  write("");
                  reply(undefined);
                }}
              >
                <I />
              </button>
            ))}
          <button
            title="Zoom page"
            onClick={() => scale(zoom >= 2 ? 1 : zoom + 0.5)}
          >
            {Math.round(zoom * 100)}%
          </button>
        </div>
      )}
      <div
        className="readerBody"
        onPointerDown={(e) => e.stopPropagation()}
        onContextMenu={(e) => e.stopPropagation()}
      >
        {(mode === "search" || (!playback && mode === "ask")) && (
          <div className="findPdf">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                mode === "search" ? find() : ask();
              }}
            >
              <input
                autoFocus
                aria-label="Reader query"
                placeholder={
                  mode === "search"
                    ? "Search text across this PDF"
                    : "Ask about page " + page
                }
                value={q}
                onChange={(e) => write(e.target.value)}
                maxLength={1400}
              />
              <button disabled={looking || !q.trim() || !doc}>
                {looking ? "Working…" : mode === "search" ? "Find" : "Ask"}
              </button>
            </form>
            {mode === "search" && term && (
              <div className="hits">
                {hits.length} pages · {term}{" "}
                {hits.map((n) => (
                  <button key={n} onClick={() => turn(n)}>
                    {n}
                  </button>
                ))}
              </div>
            )}
            {mode === "ask" && (
              <small>
                Ask sends this question and up to 15,000 characters of this page
                to OpenAI.
              </small>
            )}
            {mode === "ask" && answer && (
              <div className="reply">
                <b>Agent interpretation</b> {answer.answer}{" "}
                {answer.pages.map((n) => (
                  <button key={n} onClick={() => turn(n)}>
                    p. {n}
                  </button>
                ))}
                <p>{answer.next_question}</p>
              </div>
            )}
          </div>
        )}
        {passage && (
          <div
            className="passageTools"
            style={{
              top: passage.top,
              left: "clamp(5px," + passage.left + "px,max(5px,100% - 374px))",
            }}
            onMouseDown={(e) => {
              if (!(e.target instanceof HTMLSelectElement)) e.preventDefault();
            }}
          >
            <button
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(passage.text);
                  tell("Copied original text.");
                } catch {
                  tell("Use Ctrl / ⌘ + C to copy this selection.");
                }
              }}
            >
              Copy
            </button>
            <select
              value={kind}
              aria-label="Mark type"
              onChange={(e) => mark(e.target.value)}
            >
              {marks.map((m) => (
                <option key={m}>{m}</option>
              ))}
            </select>
            <button title="Save mark on page" onClick={() => record("mark")}>
              Mark
            </button>
            <button className="solid" onClick={() => record("extract")}>
              Extract
            </button>
            {!playback && <button onClick={() => record("ask")}>Ask AI</button>}
          </div>
        )}
        {selectedMark?.clip && (
          <div className="passageTools">
            {selectedMark.markOnly ? (
              <button
                className="solid"
                onClick={() => {
                  reveal(selectedMark);
                  reset();
                }}
              >
                Extract
              </button>
            ) : (
              <button
                onClick={() => {
                  jump(selectedMark);
                  reset();
                }}
              >
                Show on desk
              </button>
            )}
            {!playback && (
              <button
                onClick={() => {
                  share(selectedMark);
                  reset();
                }}
              >
                Ask AI
              </button>
            )}
            <button
              onClick={() => {
                const comment = prompt(
                  "Annotation or resolution",
                  selectedMark.clip?.comment || "",
                );
                if (comment !== null)
                  modify(selectedMark, { ...selectedMark.clip!, comment });
              }}
            >
              Edit mark
            </button>
            <button
              onClick={() =>
                modify(selectedMark, {
                  ...selectedMark.clip!,
                  resolved: !selectedMark.clip!.resolved,
                })
              }
            >
              {selectedMark.clip.resolved ? "Reopen" : "Resolve"}
            </button>
            <button
              onClick={() => {
                modify(selectedMark);
                reset();
              }}
            >
              {selectedMark.markOnly ? "Delete" : "Delete excerpt"}
            </button>
            <button title="Close mark" onClick={reset}>
              <X />
            </button>
          </div>
        )}
        <div
          className="pdfscroll"
          ref={scroll}
          onScroll={() => pick(undefined)}
        >
          {error || (!p.file && !p.pdf) ? (
            <div className="noPDF">
              <h3>{p.title}</h3>
              {p.by.length > 0 && <p>{p.by.join(", ")}</p>}
              <small>{[p.year, p.field].filter(Boolean).join(" · ")}</small>
              {error && <p role="alert">{error}</p>}
              {note ? (
                <p className="readingSummary">{note.text}</p>
              ) : (
                (p.note || p.topic) && <p>{p.note || p.topic}</p>
              )}
              <div className="readingActions">
                <SourceLink paper={p} />
                {p.url && p.preprint && (
                  <a href={p.url} target="_blank" rel="noopener noreferrer">
                    {p.url === p.preprint
                      ? "arXiv record"
                      : "Published article"}{" "}
                    <ExternalLink size={13} />
                  </a>
                )}
              </div>
            </div>
          ) : (
            <div
              style={{
                width: zoom * 100 + "%",
              }}
              className={"pdfpage " + mode}
              onPointerDown={begin}
            >
              <canvas ref={canvas} aria-label="PDF page" data-ready={loaded} />
              {mode === "passage" && doc && loaded && (
                <TextOverlay
                  doc={doc}
                  page={page}
                  citation={citation}
                  pick={(v) => {
                    select("");
                    pick(v);
                  }}
                  tell={tell}
                />
              )}
              {mode === "search" &&
                term &&
                wordsHere
                  .filter((t) => t.text.toLowerCase().includes(term))
                  .map((t, i) => (
                    <div
                      className="pdfhit"
                      key={i}
                      style={boxStyle([t.x, t.y, t.w, t.h])}
                    />
                  ))}
              <div className="markLayer">
                {clips
                  .filter(
                    (c) =>
                      c.clip?.page === page &&
                      c.clip.rect &&
                      (!c.clip.fingerprint ||
                        c.clip.fingerprint === citation.fingerprint),
                  )
                  .flatMap((c) =>
                    (c.clip!.boxes?.length
                      ? c.clip!.boxes
                      : [c.clip!.rect!]
                    ).map((b, j) => (
                      <button
                        draggable
                        key={c.id + "-" + j}
                        className={
                          "mark " +
                          (c.clip?.asset
                            ? "region"
                            : c.clip?.mark || "Highlight") +
                          (flashing === c.id ? " target" : "")
                        }
                        title={
                          c.clip?.comment || "Inspect mark · drag to extract"
                        }
                        onDragStart={(e) =>
                          e.dataTransfer.setData(
                            "application/x-traceleaf-mark",
                            c.id,
                          )
                        }
                        onPointerDown={(e) => e.stopPropagation()}
                        onClick={() => {
                          pick(undefined);
                          select(c.id);
                          mark(c.clip?.mark || "Highlight");
                        }}
                        style={boxStyle(b)}
                      />
                    )),
                  )}
              </div>
              {drag && <div className="cropping" style={boxStyle(drag)} />}
            </div>
          )}
        </div>
      </div>
      <div className="readfoot" onPointerDown={(e) => e.stopPropagation()}>
        <span>
          {p.version || (p.file || p.pdf ? "Local copy" : "Catalog record")}
        </span>
        {p.preprint && (
          <a
            title="Reading copy"
            href={p.preprint}
            target="_blank"
            rel="noreferrer"
          >
            <ExternalLink size={13} />
          </a>
        )}
        <div className="spacer" />
        {clips.length > 0 && (
          <select
            aria-label="Jump to excerpt"
            value=""
            onChange={(e) => {
              const item = clips.find((c) => c.id === e.target.value);
              if (item) {
                turn(item.clip!.page);
                if (item.markOnly) {
                  select(item.id);
                  flash(item.id);
                } else jump(item);
              }
            }}
          >
            <option value="">{clips.length} marks</option>
            {clips.map((c, k) => (
              <option key={c.id} value={c.id}>
                #{k + 1} · p. {c.clip?.page}
              </option>
            ))}
          </select>
        )}
      </div>
    </section>
  );
}
