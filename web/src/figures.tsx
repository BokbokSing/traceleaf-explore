import { useState } from "react";
import { Copy, Download, RotateCcw } from "lucide-react";
import { link, type Item } from "./store";

const namespace = "http://www.w3.org/2000/svg";
const tags = new Set(
  "svg g defs title desc rect circle ellipse polygon polyline path line text tspan textPath linearGradient radialGradient stop clipPath mask pattern marker symbol use".split(
    " ",
  ),
);
const attrs = new Set(
  "id x y x1 y1 x2 y2 cx cy r rx ry fx fy dx dy width height transform viewBox d points preserveAspectRatio fill stroke stroke-width stroke-linecap stroke-linejoin stroke-dasharray stroke-dashoffset stroke-opacity fill-opacity fill-rule opacity text-anchor font-size font-style font-weight font-family letter-spacing dominant-baseline visibility display stop-color stop-opacity vector-effect paint-order gradientUnits gradientTransform offset clip-path clip-rule mask maskUnits marker-start marker-mid marker-end markerWidth markerHeight markerUnits refX refY orient patternUnits patternTransform href".split(
    " ",
  ),
);
// Messages from generated code are untrusted. Rebuild only passive vector geometry.
// The parsed input is never mounted in the page.
export function safeSvg(raw: string) {
  if (!raw || raw.length > 8e6 || /<!DOCTYPE|<!ENTITY/i.test(raw))
    throw Error(
      "No exportable SVG. Use the original PNG preview for raster charts.",
    );
  const xml = new DOMParser().parseFromString(raw, "image/svg+xml");
  if (
    xml.documentElement.localName !== "svg" ||
    xml.querySelector("parsererror")
  )
    throw Error("Could not read this SVG.");
  function clean(node: Element, depth: number): Element {
    const out = document.createElementNS(namespace, node.localName);
    for (const a of Array.from(node.attributes)) {
      const k = a.localName,
        v = a.value.trim();
      if (!attrs.has(k) || /[\\<>;{}]|\/\*/.test(v)) continue;
      if (k === "href" && !/^#[\w.-]+$/.test(v)) continue;
      if (/url/i.test(v) && !/^url\(\s*["']?#[\w.-]+["']?\s*\)$/.test(v))
        continue;
      out.setAttribute(k, v);
    }
    if (depth < 72)
      for (const child of Array.from(node.childNodes)) {
        if (child.nodeType === 3)
          out.append(document.createTextNode(child.textContent || ""));
        if (child instanceof Element && tags.has(child.localName))
          out.append(clean(child, depth + 1));
      }
    return out;
  }
  const out = clean(xml.documentElement, 0);
  if (!out.querySelector("rect,path,line,polygon,polyline,text,circle,ellipse"))
    throw Error("No vector marks found.");
  return new XMLSerializer().serializeToString(out);
}
export function frame(id: string) {
  return document.querySelector<HTMLIFrameElement>(
    `article[data-run="${CSS.escape(id)}"] iframe.viz`,
  )?.contentWindow;
}
export function applyFigure(i: Item) {
  frame(i.id)?.postMessage(
    { channel: "traceleaf-vector", action: "style", appearance: i.appearance },
    "*",
  );
}
const themes = [
  ["Original", ""],
  ["Field notes", "journal"],
  ["Indigo", "dusk"],
  ["Color contrast", "accessible"],
];
export function FigureTools({
  item,
  change,
}: {
  item: Item;
  change: (p: Partial<Item>) => void;
}) {
  const [msg, status] = useState("");
  const a = item.appearance || {};
  function patch(p: typeof a) {
    change({ appearance: { ...a, ...p } });
    status("");
  }
  async function exportFile(copy: boolean) {
    try {
      const win = frame(item.id);
      if (!win) throw Error("Wait for the figure to load.");
      const chan = new MessageChannel();
      const result = await new Promise<{ svg: string; canvas: boolean }>(
        (ok, fail) => {
          const timer = setTimeout(() => {
            chan.port1.close();
            fail(Error("Refresh the page to load the SVG tools."));
          }, 4000);
          chan.port1.onmessage = (e) => {
            clearTimeout(timer);
            chan.port1.close();
            ok(e.data);
          };
          win.postMessage(
            { channel: "traceleaf-vector", action: "export" },
            "*",
            [chan.port2],
          );
        },
      );
      if (result.canvas)
        throw Error(
          "Canvas marks cannot be exported as paths. Use the PNG preview.",
        );
      const source = safeSvg(result.svg);
      if (copy) {
        await navigator.clipboard.writeText(source);
        status("SVG source copied");
      } else {
        const url = URL.createObjectURL(
          new Blob([source], { type: "image/svg+xml;charset=utf-8" }),
        );
        const file = document.createElement("a");
        file.download = "TraceLeaf-" + item.id + ".svg";
        file.href = url;
        file.click();
        setTimeout(() => URL.revokeObjectURL(url), 8000);
        status("SVG exported");
      }
    } catch (e) {
      status(e instanceof Error ? e.message : "Export failed");
    }
  }
  return (
    <div className="figureKit">
      <div>
        <b>Figure style</b>{" "}
        <select
          aria-label="Figure palette"
          value={a.palette || ""}
          onChange={(e) =>
            patch({ palette: e.target.value, accent: undefined })
          }
        >
          {themes.map(([name, id]) => (
            <option key={name} value={id}>
              {name}
            </option>
          ))}
        </select>
        <input
          title="First series color"
          aria-label="First series color"
          type="color"
          value={a.accent || "#14574c"}
          onChange={(e) => patch({ accent: e.target.value })}
        />
        <select
          aria-label="Figure typeface"
          value={a.font || ""}
          onChange={(e) => patch({ font: e.target.value })}
        >
          <option value="">Original type</option>
          <option>Georgia</option>
          <option>Arial</option>
          <option>Times New Roman</option>
        </select>
        <select
          aria-label="Label size"
          value={a.scale || 1}
          onChange={(e) => patch({ scale: +e.target.value })}
        >
          {[0.8, 0.9, 1, 1.1, 1.2].map((v) => (
            <option value={v} key={v}>
              {Math.round(v * 100)}%
            </option>
          ))}
        </select>
        <button
          title="Restore generated style"
          onClick={() => {
            change({ appearance: {} });
            status("");
          }}
        >
          <RotateCcw />
        </button>
        <button onClick={() => exportFile(true)}>
          <Copy /> Copy SVG
        </button>
        <button className="solid" onClick={() => exportFile(false)}>
          <Download /> SVG
        </button>
        <a href={link(item.id) + "/file/preview.png"} download>
          Original PNG
        </a>
      </div>
      <small role="status">
        {msg ||
          "SVG marks only. Check labels, legends and scales after styling. HTML controls stay in the app."}
      </small>
    </div>
  );
}
