import { useEffect, useRef } from "react";
import type { PDFDocumentProxy } from "pdfjs-dist";
import type { Box, Clip } from "./research";

export type Passage = { text: string; clip: Clip; top: number; left: number };
export const marks = [
  "Highlight",
  "Definition",
  "Concept",
  "Condition",
  "Uncertain",
  "Question",
  "Context",
];
const clamp = (f: number) => Math.max(0, Math.min(1, f));
export function normalized(range: Range, layer: HTMLElement) {
  const r = layer.getBoundingClientRect();
  const boxes: Box[] = [];
  // The PDF glyph boxes are stable under zoom. Range rect heights include browser leading.
  for (const span of layer.querySelectorAll("span:not(.markedContent)")) {
    if (!range.intersectsNode(span) || !span.textContent?.trim()) continue;
    const part = document.createRange();
    part.selectNodeContents(span);
    if (span.contains(range.startContainer))
      part.setStart(range.startContainer, range.startOffset);
    if (span.contains(range.endContainer))
      part.setEnd(range.endContainer, range.endOffset);
    const b = part.getBoundingClientRect(),
      glyph = span.getBoundingClientRect();
    if (b.width < 0.2 || b.height < 0.2) continue;
    const left = clamp((b.left - r.left) / r.width),
      top = clamp((glyph.top - r.top) / r.height);
    const right = clamp((b.right - r.left) / r.width),
      bottom = clamp((glyph.bottom - r.top) / r.height);
    if (right <= left || bottom <= top) continue;
    const last = boxes.at(-1);
    if (
      last &&
      Math.abs(last[1] - top) < 0.003 &&
      left <= last[0] + last[2] + 0.004 &&
      left >= last[0] - 0.002
    ) {
      last[2] = Math.max(last[2], right - last[0]);
      last[3] = Math.max(last[3], bottom - last[1]);
    } else boxes.push([left, top, right - left, bottom - top]);
  }
  return boxes;
}
export function enclose(boxes: Box[]): Box {
  const x = Math.min(...boxes.map((b) => b[0])),
    y = Math.min(...boxes.map((b) => b[1]));
  return [
    x,
    y,
    Math.max(...boxes.map((b) => b[0] + b[2])) - x,
    Math.max(...boxes.map((b) => b[1] + b[3])) - y,
  ];
}
export function TextOverlay({
  doc,
  page,
  citation,
  pick,
  tell,
}: {
  doc: PDFDocumentProxy;
  page: number;
  citation: Clip;
  pick: (p?: Passage) => void;
  tell: (msg: string) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current!;
    let alive = true,
      layer: import("pdfjs-dist").TextLayer | undefined,
      observer: ResizeObserver | undefined;
    async function render() {
      const [{ TextLayer }, pg] = await Promise.all([
        import("pdfjs-dist"),
        doc.getPage(page),
      ]);
      if (!alive) return;
      const v = pg.getViewport({ scale: 1 });
      el.replaceChildren();
      layer = new TextLayer({
        container: el,
        viewport: v,
        textContentSource: pg.streamTextContent(),
      });
      const update = () =>
        el.style.setProperty(
          "--total-scale-factor",
          String(el.clientWidth / v.width),
        );
      observer = new ResizeObserver(update);
      observer.observe(el);
      update();
      await layer.render();
      if (alive && !el.textContent?.trim())
        tell("This page has no text layer. Clip a figure instead.");
    }
    render().catch(() => {
      if (alive)
        tell("Text layer unavailable. The original page remains visible.");
    });
    return () => {
      alive = false;
      observer?.disconnect();
      layer?.cancel();
    };
  }, [doc, page]);
  function selected() {
    const el = ref.current,
      sel = window.getSelection();
    if (!el || !sel?.rangeCount || !sel.toString().trim()) return pick();
    const r = sel.getRangeAt(0);
    if (!el.contains(r.commonAncestorContainer)) return;
    const boxes = normalized(r, el);
    if (!boxes.length) return;
    const text = sel.toString().trim();
    const first = r.cloneRange(),
      last = r.cloneRange();
    first.selectNodeContents(el);
    first.setEnd(r.startContainer, r.startOffset);
    last.selectNodeContents(el);
    last.setStart(r.endContainer, r.endOffset);
    const context =
      first.toString().slice(-185) + text + last.toString().slice(0, 185);
    const b = r.getBoundingClientRect(),
      frame = el.closest(".readerBody")!,
      body = frame.getBoundingClientRect();
    const scale = body.width / frame.clientWidth;
    pick({
      text,
      clip: { ...citation, rect: enclose(boxes), boxes, context },
      left: (b.left - body.left) / scale,
      top: Math.min(
        frame.clientHeight - 66,
        Math.max(4, (b.top - body.top) / scale - 51),
      ),
    });
  }
  return (
    <div
      className="textLayer"
      ref={ref}
      onPointerDown={() => pick()}
      onMouseUp={selected}
      onKeyUp={selected}
    />
  );
}
