import { Trash2, Tags, Droplet, Baseline, RotateCcw } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { wireGeometry } from "./routing";
import { bounds, mid, type Point, type Item } from "./store";

export const shapeNames = [
  "Rectangle",
  "Round rect",
  "Circle",
  "Triangle",
  "Star",
  "Parallelogram",
  "Diamond",
  "Hexagon",
  "Arrow",
];
export function ObjectShape({ item: i }: { item: Item }) {
  const props = {
    fill: i.fill || "none",
    stroke: i.color || "currentColor",
    strokeWidth: i.thickness || 2,
    vectorEffect: "non-scaling-stroke",
    strokeLinejoin: "round" as const,
  };
  const polygons: Record<string, string> = {
    Triangle: "50,1 99,99 1,99",
    Star: "50,1 62,36 99,37 70,59 80,97 50,75 20,97 30,59 1,37 38,36",
    Parallelogram: "20,1 99,1 80,99 1,99",
    Diamond: "50,1 99,50 50,99 1,50",
    Hexagon: "25,1 75,1 99,50 75,99 25,99 1,50",
    Arrow: "1,32 60,32 60,1 99,50 60,99 60,68 1,68",
  };
  return (
    <svg
      width="100%"
      height="100%"
      viewBox="0 0 100 100"
      preserveAspectRatio="none"
    >
      {i.geometry === "Circle" ? (
        <ellipse cx="50" cy="50" rx="49" ry="49" {...props} />
      ) : i.geometry && polygons[i.geometry] ? (
        <polygon points={polygons[i.geometry]} {...props} />
      ) : (
        <rect
          x="1"
          y="1"
          width="98"
          height="98"
          rx={i.geometry === "Round rect" ? 12 : 0}
          {...props}
        />
      )}
    </svg>
  );
}
type Rect = Point & { w: number; h: number };
const ports = ["auto", "left", "right", "top", "bottom"];
export function edge(i: Rect, p: Point, port = "auto") {
  const x = i.x + i.w / 2,
    y = i.y + i.h / 2,
    dx = p.x - x,
    dy = p.y - y;
  const side =
    port === "auto"
      ? Math.abs(dx / i.w) > Math.abs(dy / i.h)
        ? dx < 0
          ? "left"
          : "right"
        : dy < 0
          ? "top"
          : "bottom"
      : port;
  return {
    x: x + (side === "left" ? -i.w / 2 : side === "right" ? i.w / 2 : 0),
    y: y + (side === "top" ? -i.h / 2 : side === "bottom" ? i.h / 2 : 0),
  };
}
export function extent(a: Point, b: Point): Rect {
  return {
    x: Math.min(a.x, b.x),
    y: Math.min(a.y, b.y),
    w: Math.abs(a.x - b.x),
    h: Math.abs(a.y - b.y),
  };
}
export function attached(all: Item[], chosen: string[]) {
  const groups = new Set(
    all.filter((i) => chosen.includes(i.id) && i.group).map((i) => i.group),
  );
  const ids = new Set(
    all
      .filter((i) => chosen.includes(i.id) || (i.group && groups.has(i.group)))
      .map((i) => i.id),
  );
  for (const i of all) if (i.bound && ids.has(i.bound)) ids.add(i.id);
  return all.filter(
    (i) => !i.markOnly && i.type !== "connector" && ids.has(i.id),
  );
}
export function resized(
  base: Item[],
  dir: string,
  delta: Point,
  center: boolean,
  shift: boolean,
) {
  const box = bounds(base),
    primary = base.find((i) => !i.bound) || base[0];
  const horizontal = dir.includes("e") ? 1 : dir.includes("w") ? -1 : 0;
  const vertical = dir.includes("s") ? 1 : dir.includes("n") ? -1 : 0;
  const corner = !!(horizontal && vertical),
    media =
      primary.type !== "snapshot" && !!(primary.asset || primary.clip?.asset);
  const min = primary.spread
    ? [385, 260]
    : primary.type === "chart"
      ? [340, 260]
      : primary.type === "issue"
        ? primary.closed
          ? [180, 240]
          : [460, 340]
        : primary.type === "area"
          ? [190, 100]
          : [28, 22];
  let sx =
    Math.max(min[0], box.w + horizontal * delta.x * (center ? 2 : 1)) / box.w;
  let sy =
    Math.max(min[1], box.h + vertical * delta.y * (center ? 2 : 1)) / box.h;
  if (
    shift ||
    primary.type === "issue" ||
    primary.type === "snapshot" ||
    (corner &&
      (base.length > 1 ||
        (primary.type !== "shape" && primary.type !== "area")))
  ) {
    sx = sy = Math.max(
      min[0] / box.w,
      min[1] / box.h,
      Math.abs(sx - 1) > Math.abs(sy - 1) ? sx : sy,
    );
  }
  const anchor = {
    x: box.x + box.w * (center ? 0.5 : (1 - horizontal) / 2),
    y: box.y + box.h * (center ? 0.5 : (1 - vertical) / 2),
  };
  return base.map((i) => {
    const x = anchor.x + (i.x - anchor.x) * sx,
      y = anchor.y + (i.y - anchor.y) * sy,
      w = i.w * sx,
      h = i.h * sy;
    const result = { ...i, x, y, w, h };
    if (i.knots) {
      const scale = (p: Point) => ({ x: p.x * sx, y: p.y * sy });
      result.knots = i.knots.map((k) => ({
        ...scale(k),
        incoming: k.incoming && scale(k.incoming),
        outgoing: k.outgoing && scale(k.outgoing),
      }));
      result.thickness = (i.thickness || 2) * Math.sqrt(sx * sy);
    }
    if (i.path) {
      result.path = i.path.map((p) => ({ x: p.x * sx, y: p.y * sy }));
      result.thickness = (i.thickness || 2) * Math.sqrt(sx * sy);
    }
    if (corner && (i.type === "note" || i.type === "text"))
      result.fontSize = Math.max(6, (i.fontSize || (i.role ? 23 : 17)) * sy);
    if (media && i === primary && !corner && !shift) {
      const c = i.crop || { x: 0, y: 0, w: 1, h: 1 };
      result.crop = {
        x: (i.x - x + i.w * c.x) / w,
        y: (i.y - y + i.h * c.y) / h,
        w: c.w / sx,
        h: c.h / sy,
      };
    }
    return result;
  });
}
type Gesture = (e: React.PointerEvent, name: string) => void;
export function SelectionFrame({
  box,
  zoom,
  resize,
  remove,
  multi,
  connect,
}: {
  box: Rect;
  zoom: number;
  resize: Gesture;
  remove: () => void;
  multi: boolean;
  connect: Gesture;
}) {
  return (
    <div
      className="selectionFrame"
      style={
        {
          left: box.x,
          top: box.y,
          width: box.w,
          height: box.h,
          "--inv": 1 / zoom,
        } as React.CSSProperties
      }
      onPointerDown={(e) => e.stopPropagation()}
    >
      {["nw", "n", "ne", "e", "se", "s", "sw", "w"]
        .filter((d) => !multi || d.length === 2)
        .map((d) => (
          <button
            key={d}
            title={"Resize " + d}
            style={{
              left: d.includes("w") ? 0 : d.includes("e") ? "100%" : "50%",
              top: d.includes("n") ? 0 : d.includes("s") ? "100%" : "50%",
              cursor: d + "-resize",
            }}
            onPointerDown={(e) => resize(e, d)}
          />
        ))}
      {!multi &&
        ports
          .slice(1)
          .map((s) => (
            <button
              key={s}
              title={"Connect " + s}
              className={"port " + s}
              onPointerDown={(e) => connect(e, s)}
            />
          ))}
      <button className="removeHere" title="Delete selection" onClick={remove}>
        <Trash2 size={14} />
      </button>
    </div>
  );
}
const relations: Record<string, Partial<Item>> = {
  "Extracted from": { start: "dot", end: "dot", dash: "solid" },
  "Leads to": { start: "none", end: "open", dash: "solid" },
  Supports: { start: "none", end: "arrow", dash: "solid" },
  Contradicts: { start: "none", end: "bar", dash: "solid" },
  Extends: { start: "none", end: "arrow", dash: "dashed" },
  Cites: { start: "none", end: "arrow", dash: "dotted" },
  "Derived from": { start: "dot", end: "arrow", dash: "solid" },
  "Related to": { start: "open", end: "open", dash: "solid" },
  Counterexample: { start: "none", end: "bar", dash: "solid" },
  "Suggested check": { start: "none", end: "none", dash: "dotted" },
  "": { start: "none", end: "none", dash: "solid" },
};
export function connection(
  a: Item,
  b: Item,
  id: string,
  text = "",
  route = "curve",
): Item {
  return {
    id,
    type: "connector",
    ...bounds([a, b]),
    attach: [a.id, b.id],
    text,
    route,
    ...relations[text],
  };
}
function endpoint(p: Point, towards: Point, type: string) {
  const angle = (Math.atan2(p.y - towards.y, p.x - towards.x) * 180) / Math.PI;
  return (
    <g
      transform={"translate(" + p.x + " " + p.y + ") rotate(" + angle + ")"}
      stroke="currentColor"
      fill="currentColor"
      strokeWidth="1.5"
    >
      {type === "dot" ? (
        <circle r="3.1" />
      ) : type === "open" ? (
        <circle r="3.5" fill="var(--paper)" />
      ) : type === "arrow" ? (
        <polygon points="0,0 -10,-4 -10,4" />
      ) : type === "bar" ? (
        <line y1="-7" y2="7" />
      ) : type === "diamond" ? (
        <polygon points="0,0 -6,4 -12,0 -6,-4" />
      ) : null}
    </g>
  );
}
export function wirePosition(i: Item, items: Item[]) {
  const [a, b] = i.attach!.map((id) => items.find((n) => n.id === id));
  if (!a || !b) return;
  const s = edge(a, mid(b), i.ports?.[0]),
    t = edge(b, mid(a), i.ports?.[1]);
  return { s, t, ...wireGeometry(s, t, i, a, b, items) };
}
export function Connectors({
  items,
  selected,
  choose,
  drag,
  name,
}: {
  items: Item[];
  selected: string;
  choose: (id: string) => void;
  drag: (e: React.PointerEvent, i: Item, part: string, at: Point) => void;
  name: (i: Item) => void;
}) {
  return (
    <>
      {items
        .filter((i) => i.attach)
        .map((i) => {
          const geom = wirePosition(i, items);
          if (!geom) return null;
          const { s, t, c, d, center, path, route } = geom;
          const fmt = (p: Point) => p.x + "," + p.y;
          const picked = i.id === selected,
            thick = i.thickness || 1.6;
          return (
            <g
              key={i.id}
              data-run={i.id}
              className={"connection" + (picked ? " pickedLine" : "")}
              style={{
                color: i.color || "var(--ink)",
                opacity: i.opacity ?? 1,
              }}
              onPointerDown={(e) => {
                e.stopPropagation();
                choose(i.id);
              }}
              onDoubleClick={(e) => {
                e.stopPropagation();
                name(i);
              }}
            >
              <path
                d={path}
                style={{
                  strokeWidth: thick + (picked ? 1 : 0),
                  strokeDasharray:
                    i.dash === "dotted"
                      ? "1 5"
                      : i.dash === "dashed"
                        ? "7 5"
                        : "none",
                  strokeLinecap: "round",
                }}
              />
              <path
                className="hitPath"
                d={path}
                style={{
                  stroke: "transparent",
                  strokeWidth: 14,
                  strokeDasharray: "none",
                  pointerEvents: "stroke",
                }}
              />
              {endpoint(
                s,
                route === "line" || fmt(s) === fmt(c) ? t : c,
                i.start || "none",
              )}
              {endpoint(
                t,
                route === "line" || fmt(t) === fmt(d) ? s : d,
                i.end || "none",
              )}
              {i.text && (
                <text
                  x={center.x}
                  y={center.y - 8}
                  textAnchor="middle"
                  style={{ pointerEvents: "auto" }}
                >
                  <title>{i.text}</title>
                  {i.text.length > 26 ? i.text.slice(0, 24) + "…" : i.text}
                </text>
              )}
              {picked &&
                [s, t, ...(route === "line" ? [] : [center])].map((p, k) => (
                  <circle
                    className="linkHandle"
                    key={k}
                    r="6"
                    cx={p.x}
                    cy={p.y}
                    onPointerDown={(e) =>
                      drag(e, i, ["start", "end", "bend"][k], p)
                    }
                  />
                ))}
            </g>
          );
        })}
    </>
  );
}
type Change = (patch: Partial<Item>) => void;
function choices(
  title: string,
  values: string[],
  current: string,
  choose: (v: string) => void,
) {
  return (
    <select
      title={title}
      aria-label={title}
      value={current}
      onChange={(e) => choose(e.target.value)}
    >
      {values.map((v) => (
        <option key={v} value={v}>
          {v || "Neutral"}
        </option>
      ))}
    </select>
  );
}
function color(title: string, value: string, apply: (s: string) => void) {
  return (
    <input
      aria-label={title}
      title={title}
      type="color"
      value={value.slice(0, 7)}
      onChange={(e) => apply(e.target.value)}
    />
  );
}
function strokeStyle(i: Partial<Item>, change: Change) {
  return (
    <>
      {color("Stroke color", i.color || "#141411", (v) => change({ color: v }))}
      <input
        aria-label="Stroke width"
        title="Stroke width"
        type="number"
        min={1}
        max={64}
        value={Math.round(i.thickness || 2)}
        onChange={(e) =>
          change({ thickness: Math.max(1, Math.min(64, +e.target.value)) })
        }
      />
      <input
        aria-label="Opacity"
        title="Opacity"
        type="range"
        min={0.1}
        step={0.05}
        max={1}
        value={i.opacity ?? 1}
        onChange={(e) => change({ opacity: +e.target.value })}
      />
    </>
  );
}
const tips = ["none", "arrow", "dot", "diamond", "open", "bar"];
function specimen(label: string, v: string) {
  const start = label === "Start";
  return (
    <svg
      width="29"
      height="18"
      viewBox="0 0 30 18"
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
    >
      {label === "Path" ? (
        <path
          strokeWidth="1.6"
          d={
            v === "curve"
              ? "M2 15C17 15 13 3 28 3"
              : v === "elbow"
                ? "M2 15H15V3H28"
                : "M2 15L28 3"
          }
        />
      ) : (
        <g transform={start ? "translate(30 0) scale(-1 1)" : ""}>
          <path
            d={v === "open" ? "M2 9H20" : "M2 9H27"}
            strokeWidth="1.6"
            strokeLinecap="round"
            strokeDasharray={
              v === "dotted" ? "1 4" : v === "dashed" ? "5 4" : "none"
            }
          />
          {tips.includes(v) && endpoint({ x: 27, y: 9 }, { x: 0, y: 9 }, v)}
        </g>
      )}
    </svg>
  );
}
export function LinkStyle({
  i,
  change,
  remove,
  point,
  edit,
}: {
  i: Item;
  change: Change;
  remove: () => void;
  point: Point;
  edit: () => void;
}) {
  const [open, show] = useState(""),
    ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    function outside(e: PointerEvent) {
      if (!ref.current?.contains(e.target as Node)) show("");
    }
    function escape(e: KeyboardEvent) {
      if (e.key === "Escape") show("");
    }
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
    };
  }, []);
  const button = (key: string, node: React.ReactNode) => (
    <button
      title={key}
      aria-label={key}
      aria-expanded={open === key}
      onClick={() => show(open === key ? "" : key)}
    >
      {node}
    </button>
  );
  const groups: [string, string[], string, (v: string) => void][] = [
    [
      "Path",
      ["line", "elbow", "curve"],
      i.route || "curve",
      (v) => change({ route: v, bend: undefined }),
    ],
    [
      "Line style",
      ["solid", "dashed", "dotted"],
      i.dash || "solid",
      (v) => change({ dash: v }),
    ],
    ["Start", tips, i.start || "none", (v) => change({ start: v })],
    ["End", tips, i.end || "none", (v) => change({ end: v })],
  ];
  const popup = groups.find((g) => g[0] === open);
  return (
    <div
      ref={ref}
      className="wireTools"
      style={{
        left:
          `clamp(min(50%, 205px),` + point.x + "px, max(50%, 100% - 205px))",
        top:
          `clamp(10px,` +
          (point.y < 114 ? point.y + 32 : point.y - 88) +
          "px, 100% - 208px)",
      }}
    >
      <div className="wireRow">
        {button("Relationship", <Tags />)}
        <button title="Edit label" onClick={edit}>
          <Baseline />
        </button>
        {groups.map(([k, , v]) => (
          <span key={k}>{button(k, specimen(k, v))}</span>
        ))}
        {color("Stroke color", i.color || "#141411", (v) =>
          change({ color: v }),
        )}
        {button("Width and opacity", <Droplet />)}
        {i.bend && (
          <button
            title="Reset bend"
            onClick={() => change({ bend: undefined })}
          >
            <RotateCcw />
          </button>
        )}
        <button title="Delete link" onClick={remove}>
          <Trash2 />
        </button>
      </div>
      {open && (
        <div
          className={"wireMenu " + (open === "Relationship" ? "semantics" : "")}
        >
          {open === "Relationship" ? (
            [
              "",
              "Supports",
              "Contradicts",
              "Extends",
              "Cites",
              "Derived from",
              "Related to",
              "Counterexample",
              "Extracted from",
              "Leads to",
              "Suggested check",
            ].map((v) => (
              <button
                key={v}
                aria-pressed={i.text === v}
                onClick={() => {
                  change({ text: v, ...relations[v] });
                  show("");
                }}
              >
                {v || "Neutral"}
              </button>
            ))
          ) : popup ? (
            popup[1].map((v) => (
              <button
                key={v}
                title={open + " · " + v}
                aria-label={open + " " + v}
                aria-pressed={v === popup[2]}
                onClick={() => {
                  popup[3](v);
                  show("");
                }}
              >
                {specimen(open, v)}
              </button>
            ))
          ) : (
            <>
              <label>
                Width{" "}
                <input
                  aria-label="Stroke width"
                  type="number"
                  min={1}
                  max={64}
                  value={i.thickness || 1.6}
                  step={0.2}
                  onChange={(e) =>
                    change({
                      thickness: Math.min(64, Math.max(1, +e.target.value)),
                    })
                  }
                />
              </label>
              <label>
                Opacity{" "}
                <input
                  aria-label="Opacity"
                  type="range"
                  min=".1"
                  step=".05"
                  max="1"
                  value={i.opacity ?? 1}
                  onChange={(e) => change({ opacity: +e.target.value })}
                />
                {Math.round((i.opacity ?? 1) * 100)}%
              </label>
            </>
          )}
        </div>
      )}
    </div>
  );
}
export function FormTools({
  i,
  change,
  branch,
}: {
  i: Partial<Item>;
  change: Change;
  branch: (role: Item["role"]) => void;
}) {
  const family = [
    "Arial",
    "Times New Roman",
    "Georgia",
    "Courier New",
    "cursive",
  ];
  if (i.type === "clip" || i.type === "paper")
    return (
      <>
        <button onClick={() => branch("question")}>+ Question</button>
        <button onClick={() => branch("concept")}>+ Concept</button>
      </>
    );
  if (i.type === "stroke" || i.type === "shape")
    return (
      <>
        {i.type === "shape" && (
          <>
            {choices("Shape", shapeNames, i.geometry || "Rectangle", (v) =>
              change({ geometry: v }),
            )}
            {color("Fill", i.fill || "#ffffff", (v) => change({ fill: v }))}
            <button onClick={() => change({ fill: undefined })}>No fill</button>
          </>
        )}
        {i.knots && (
          <>
            <button
              title="Open or close path"
              onClick={() => change({ closed: !i.closed })}
            >
              {i.closed ? "Open path" : "Close path"}
            </button>
            {i.closed && (
              <>
                {color("Fill", i.fill || "#edff14", (v) => change({ fill: v }))}
                <button
                  onClick={() =>
                    change({ fill: i.fill ? undefined : "#edff14" })
                  }
                >
                  {i.fill ? "No fill" : "Fill"}
                </button>
                {i.fill && (
                  <input
                    type="range"
                    title="Fill opacity"
                    aria-label="Fill opacity"
                    min={0}
                    max={1}
                    step={0.05}
                    value={i.fillOpacity ?? 0.24}
                    onChange={(e) => change({ fillOpacity: +e.target.value })}
                  />
                )}
              </>
            )}
          </>
        )}
        {strokeStyle(i, change)}
        {i.bound && (
          <button onClick={() => change({ bound: undefined })}>
            Detach ink
          </button>
        )}
      </>
    );
  if (i.type !== "text" && i.type !== "note") return null;
  return (
    <>
      {i.original === undefined &&
        !i.origin?.hash &&
        i.role !== "interpretation" &&
        choices(
          "Object type",
          ["note", "text", "question", "hypothesis", "concept"],
          i.role || i.type,
          (v) =>
            change({
              type: v === "text" ? "text" : "note",
              role: (v === "text" || v === "note"
                ? undefined
                : v) as Item["role"],
            }),
        )}
      {i.role === "hypothesis" &&
        choices(
          "Test status",
          ["Untested", "In review", "Tested"],
          i.status || "Untested",
          (v) => change({ status: v }),
        )}
      {choices(
        "Font",
        family,
        i.font || (i.type === "note" ? "Times New Roman" : "Arial"),
        (v) => change({ font: v }),
      )}
      <input
        type="number"
        aria-label="Font size"
        min={6}
        max={250}
        value={Math.round(i.fontSize || (i.role ? 23 : 17))}
        onChange={(e) =>
          change({ fontSize: Math.max(6, Math.min(+e.target.value, 250)) })
        }
      />
      <button
        title="Bold"
        aria-pressed={i.bold ?? !!i.role}
        onClick={() => change({ bold: !(i.bold ?? !!i.role) })}
      >
        <b>B</b>
      </button>
      {choices(
        "Text alignment",
        ["left", "center", "right"],
        i.align || "left",
        (v) => change({ align: v as Item["align"] }),
      )}
      {color("Text color", i.color || "#141411", (v) => change({ color: v }))}
      {color("Background", i.fill || "#ffffff", (v) => change({ fill: v }))}
      <button onClick={() => change({ fill: undefined, color: undefined })}>
        Auto
      </button>
      <button onClick={() => branch("concept")}>+ Branch</button>
    </>
  );
}
