import { useEffect, useState } from "react";
import { frame, safeSvg } from "./figures";
import { type Item, type Point } from "./store";
import { getAsset } from "./research";
import { pathData } from "./Pen";

const ns = "http://www.w3.org/2000/svg";
function svgElement(tag: string, attrs: Record<string, string | number>) {
  const el = document.createElementNS(ns, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
  return el;
}
export type Box = Point & { w: number; h: number };
export type Capture = Box & {
  id: string;
  captured: string;
  image?: Blob;
  raster?: boolean;
  marks: Item[];
  redo: Item[];
};
export const inBox = (q: Box, p: Point) =>
  p.x >= q.x && p.x <= q.x + q.w && p.y >= q.y && p.y <= q.y + q.h;
export function previewBox(i: Item): Box {
  const scale = Math.min((i.w - 32) / 900, (i.h - 80) / 540);
  return { x: i.x + 16, y: i.y + 49, w: 900 * scale, h: 540 * scale };
}
type Bitmap = Box & { data: string; index: number };
export async function captureFrame(id: string) {
  const win = frame(id);
  if (!win) throw Error("Wait for the chart to load.");
  const { svg, bitmaps } = await new Promise<{
    svg: string;
    bitmaps: Bitmap[];
  }>((ok, fail) => {
    const chan = new MessageChannel();
    const timeout = setTimeout(() => {
      chan.port1.close();
      fail(Error("The chart did not respond. Try reopening it."));
    }, 5000);
    chan.port1.onmessage = ({ data }) => {
      chan.port1.close();
      clearTimeout(timeout);
      ok(data);
    };
    win.postMessage({ channel: "traceleaf-vector", action: "snapshot" }, "*", [
      chan.port2,
    ]);
  });
  if (!Array.isArray(bitmaps) || (!svg && !bitmaps.length))
    throw Error("No current SVG or Canvas view available.");
  const el = svgElement("svg", {
    width: 900,
    height: 540,
    viewBox: "0 0 900 540",
  });
  el.append(svgElement("rect", { width: 900, height: 540, fill: "white" }));
  if (svg) {
    if (typeof svg !== "string") throw Error("Invalid chart.");
    const safe = new DOMParser().parseFromString(
      safeSvg(svg),
      "image/svg+xml",
    ).documentElement;
    el.append(...Array.from(safe.children));
  }
  const layers = Array.from(el.children);
  let bytes = 0;
  for (const b of bitmaps) {
    bytes += b.data.length;
    if (
      bytes > 12e6 ||
      !/^data:image\/png;base64,iVBORw0KGgo[A-Za-z0-9+/=]+$/.test(b.data) ||
      ![b.x, b.y, b.w, b.h, b.index].every(Number.isFinite)
    )
      throw Error("This raster layer cannot be saved.");
    el.insertBefore(
      svgElement("image", {
        x: b.x,
        y: b.y,
        width: b.w,
        height: b.h,
        href: b.data,
        preserveAspectRatio: "none",
      }),
      layers[1 + b.index] || null,
    );
  }
  const image = asBlob(el);
  await withImage(image, () => {});
  return { image, raster: !!bitmaps.length };
}
function asBlob(el: Element) {
  return new Blob([new XMLSerializer().serializeToString(el)], {
    type: "image/svg+xml",
  });
}
async function withImage(blob: Blob, done: (img: HTMLImageElement) => void) {
  const url = URL.createObjectURL(blob),
    img = new Image();
  try {
    img.src = url;
    await img.decode();
    done(img);
  } finally {
    URL.revokeObjectURL(url);
  }
}
export function Frozen({ blob }: { blob: Blob }) {
  const [src, set] = useState("");
  useEffect(() => {
    const u = URL.createObjectURL(blob);
    set(u);
    return () => URL.revokeObjectURL(u);
  }, [blob]);
  return src ? <img src={src} alt="Frozen chart" draggable={false} /> : null;
}
function addMark(svg: Element, m: Item, base: Point) {
  const offset = delta(m, base);
  const color = m.color || "#141411";
  const group = svgElement("g", {
    transform: `translate(${offset.x} ${offset.y}) rotate(${m.angle || 0} ${m.w / 2} ${m.h / 2})`,
    opacity: m.opacity ?? 1,
  });
  if (m.knots || m.path) {
    const d = m.knots
      ? pathData(m.knots, m.closed)
      : "M" + m.path!.map((p) => p.x + " " + p.y).join(" L");
    group.append(
      svgElement("path", {
        d,
        stroke: color,
        "stroke-width": m.thickness || 2,
        "stroke-linecap": m.ink === "marker" ? "square" : "round",
        "stroke-linejoin": "round",
        fill: (m.closed && m.fill) || "none",
        "fill-opacity": m.fillOpacity ?? 0.24,
      }),
    );
  } else if (m.type === "text" || m.type === "sticker") {
    const label = svgElement("text", {
      x: 4,
      y: m.fontSize || 18,
      fill: color,
      "font-size": m.fontSize || 18,
      "font-family": "Arial, sans-serif",
    });
    label.textContent = m.text;
    group.append(label);
  }
  svg.append(group);
}
export function delta(p: Point, base: Point) {
  return { x: p.x - base.x, y: p.y - base.y };
}
export async function downloadDrawing(item: Item, all: Item[], png = false) {
  const svg = svgElement("svg", {
    width: item.w,
    height: item.h,
    viewBox: `0 0 ${item.w} ${item.h}`,
  });
  if (item.type === "snapshot") {
    const blob = await getAsset(item.asset!);
    const plot = new DOMParser().parseFromString(
      await blob.text(),
      "image/svg+xml",
    ).documentElement;
    plot.setAttribute("width", String(item.w));
    plot.setAttribute("height", String(item.h));
    svg.append(plot);
    all
      .filter((m) => m.bound === item.id)
      .forEach((m) => addMark(svg, m, item));
  } else addMark(svg, item, item);
  let blob = asBlob(svg);
  if (png) {
    const canvas = document.createElement("canvas"),
      scale = Math.min(3, 6000 / Math.max(item.w, item.h));
    canvas.width = Math.ceil(item.w * scale);
    canvas.height = Math.ceil(item.h * scale);
    await withImage(blob, (img) =>
      canvas
        .getContext("2d")!
        .drawImage(img, 0, 0, canvas.width, canvas.height),
    );
    blob = await new Promise<Blob>((ok, fail) =>
      canvas.toBlob((b) => (b ? ok(b) : fail(Error("PNG unavailable")))),
    );
  }
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download =
    "TraceLeaf-" +
    item.type +
    "-" +
    item.id.slice(0, 8) +
    (png ? ".png" : ".svg");
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}
