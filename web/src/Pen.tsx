import {
  useEffect,
  useRef,
  useState,
  useImperativeHandle,
  type PointerEvent as Click,
  type Ref,
} from "react";
import { Check, X, Undo2, Redo2 } from "lucide-react";
import { uuid } from "./research";
import type { Knot, Point, Camera, Item } from "./store";

const add = (a: Point, b?: Point) => ({
  x: a.x + (b?.x || 0),
  y: a.y + (b?.y || 0),
});
const delta = (a: Point, b: Point) => ({ x: a.x - b.x, y: a.y - b.y });
const fmt = (p: Point) => p.x + " " + p.y;
const dist = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
function segment(a: Knot, b: Knot) {
  return a.outgoing || b.incoming
    ? "C" +
        fmt(add(a, a.outgoing)) +
        " " +
        fmt(add(b, b.incoming)) +
        " " +
        fmt(b)
    : "L" + fmt(b);
}
export function pathData(k: Knot[], closed = false) {
  if (!k.length) return "";
  return (
    "M" +
    fmt(k[0]) +
    k
      .slice(1)
      .map((p, j) => segment(k[j], p))
      .join("") +
    (closed ? segment(k[k.length - 1], k[0]) + "Z" : "")
  );
}
export function Stroke({ i }: { i: Item }) {
  const common = {
    stroke: i.color || "#141411",
    strokeWidth: i.thickness || 2,
    strokeLinejoin: "round" as const,
  };
  return i.knots ? (
    <path
      d={pathData(i.knots, i.closed)}
      {...common}
      strokeLinecap="round"
      fill={(i.closed && i.fill) || "none"}
      fillOpacity={i.fillOpacity ?? 0.24}
    />
  ) : (
    <polyline
      points={i.path!.map((p) => p.x + "," + p.y).join(" ")}
      {...common}
      strokeLinecap={i.ink === "marker" ? "square" : "round"}
      fill="none"
    />
  );
}
function itemFrom(
  k: Knot[],
  closed: boolean,
  style: Partial<Item>,
  original?: Item,
): Item {
  const p = k.flatMap((a) => [a, add(a, a.incoming), add(a, a.outgoing)]);
  const xs = p.map((a) => a.x),
    ys = p.map((a) => a.y),
    pad = Math.max(6, (style.thickness || 2) / 2 + 1);
  const x = Math.min(...xs) - pad,
    y = Math.min(...ys) - pad;
  return {
    text: "",
    id: original?.id || uuid(),
    type: "stroke",
    ink: "fountain",
    ...style,
    ...original,
    closed,
    x,
    y,
    w: Math.max(...xs) - x + pad,
    h: Math.max(...ys) - y + pad,
    knots: k.map((a) => ({ ...a, x: a.x - x, y: a.y - y })),
  };
}
// Split at the closest parameter using de Casteljau, keeping the original curve.
function split(ks: Knot[], j: number, target: Point) {
  const n = (j + 1) % ks.length,
    a = ks[j],
    b = ks[n],
    c = add(a, a.outgoing),
    d = add(b, b.incoming);
  function cut(t: number) {
    const mix = (a: Point, b: Point) => ({
      x: a.x + (b.x - a.x) * t,
      y: a.y + (b.y - a.y) * t,
    });
    const u = mix(a, c),
      v = mix(c, d),
      w = mix(d, b),
      l = mix(u, v),
      r = mix(v, w);
    return { u, w, l, r, p: mix(l, r) };
  }
  let best = 0,
    error = Infinity;
  for (let m = 1; m < 100; m++) {
    const e = dist(target, cut(m / 100).p);
    if (e < error) {
      best = m / 100;
      error = e;
    }
  }
  const { u, w, l, r, p } = cut(best),
    copy = ks.slice();
  if (a.outgoing || b.incoming) {
    copy[j] = { ...a, outgoing: delta(u, a) };
    copy[n] = { ...b, incoming: delta(w, b) };
    copy.splice(j + 1, 0, {
      ...p,
      incoming: delta(l, p),
      outgoing: delta(r, p),
    });
  } else copy.splice(j + 1, 0, p);
  return copy;
}
export type PenActions = {
  finish: () => void;
  undo: () => boolean;
  redo: () => boolean;
};
type State = { ks: Knot[]; closed: boolean };
export function Pen({
  region,
  camera,
  style,
  original,
  commit,
  cancel,
  items,
  first,
  control,
  dirty,
}: {
  region?: Point & { w: number; h: number };
  camera: Camera;
  style: Partial<Item>;
  original?: Item;
  commit: (i: Item) => void;
  cancel: () => void;
  items: Item[];
  first: (p: Point) => void;
  control: Ref<PenActions>;
  dirty: (v: boolean) => void;
}) {
  const [st, set] = useState<State>(() => ({
    ks: original?.knots?.map((k) => ({ ...k, ...add(k, original) })) || [],
    closed: !!original?.closed,
  }));
  const { ks, closed } = st,
    root = useRef<SVGSVGElement>(null);
  const [selected, select] = useState(-1),
    [hover, move] = useState<Point>(),
    [lines, guides] = useState<Partial<Point>>({});
  const history = useRef<State[]>([]),
    future = useRef<State[]>([]);
  const z = camera.zoom,
    unit = 1 / z;
  function change(next: Knot[], record = true) {
    if (record) {
      history.current.push(st);
      future.current = [];
    }
    set({ ks: next, closed: closed && next.length >= 3 });
    dirty(next.length > 0);
  }
  function travel(redo = false) {
    const prev = (redo ? future : history).current.pop();
    if (!prev) return false;
    (redo ? history : future).current.push(st);
    set(prev);
    select(-1);
    dirty(!!prev.ks.length);
    return true;
  }
  function finish(join = closed) {
    if (ks.length < 2) {
      cancel();
      return;
    }
    commit(itemFrom(ks, join, style, original));
  }
  function remove() {
    const at = selected >= 0 ? selected : ks.length - 1;
    if (at >= 0 && (!original || ks.length > 2)) {
      change(ks.filter((_, i) => i !== at));
      select(-1);
    }
  }
  useImperativeHandle(control, () => ({
    finish: () => finish(),
    undo: () => travel(),
    redo: () => travel(true),
  }));
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement
      )
        return;
      const command = e.ctrlKey || e.metaKey;
      if (e.key === "Escape") {
        if (original) cancel();
        else finish();
      } else if (e.key === "Enter") finish();
      else if (e.key === "Backspace" || e.key === "Delete") remove();
      else if (command && e.key.toLowerCase() === "z") {
        if (!travel(e.shiftKey) && !ks.length) return;
      } else return;
      e.preventDefault();
      e.stopImmediatePropagation();
    }
    window.addEventListener("keydown", key, true);
    return () => window.removeEventListener("keydown", key, true);
  });
  function point(e: { clientX: number; clientY: number }) {
    const r = root.current!.getBoundingClientRect();
    return {
      x: (e.clientX - r.left - camera.x) / z,
      y: (e.clientY - r.top - camera.y) / z,
    };
  }
  function snap(p: Point, skip = -1, free = false) {
    const value = { ...p },
      guide: Partial<Point> = {};
    if (!free) {
      const anchors = ks.filter((_, i) => i !== skip);
      const cards = items.filter(
        (i) => i.id !== original?.id && !i.bound && i.type !== "stroke",
      );
      for (const axis of ["x", "y"] as const) {
        const size = axis === "x" ? "w" : "h";
        const coords = [
          ...anchors.map((k) => k[axis]),
          ...cards.flatMap((i) => [
            i[axis],
            i[axis] + i[size] / 2,
            i[axis] + i[size],
          ]),
        ];
        let nearest = 5 * unit;
        for (const x of coords)
          if (Math.abs(x - p[axis]) < nearest) {
            nearest = Math.abs(x - p[axis]);
            guide[axis] = value[axis] = x;
          }
      }
    }
    if (region) {
      value.x = Math.max(region.x, Math.min(region.x + region.w, value.x));
      value.y = Math.max(region.y, Math.min(region.y + region.h, value.y));
    }
    guides(guide);
    return value;
  }
  const dragging = useRef(false);
  function start(e: Click, at = -1, handle?: "incoming" | "outgoing") {
    if (e.button !== 0 || !e.isPrimary) return;
    e.preventDefault();
    e.stopPropagation();
    if (!original && at === 0 && ks.length > 2 && !handle) {
      finish(true);
      return;
    }
    if (original && at < 0) {
      finish();
      return;
    }
    const raw = point(e),
      fresh = at < 0,
      base = ks.slice();
    if (
      region &&
      fresh &&
      (raw.x < region.x ||
        raw.x > region.x + region.w ||
        raw.y < region.y ||
        raw.y > region.y + region.h)
    )
      return;
    if (fresh) {
      if (!ks.length) first(raw);
      if (ks.length > 1 && dist(raw, ks.at(-1)!) < 5 * unit) {
        finish();
        return;
      }
      at = base.length;
      base.push(snap(raw, -1, e.altKey));
      change(base);
    }
    select(at);
    move(undefined);
    dragging.current = true;
    const k = base[at],
      mark = e.currentTarget;
    mark.setPointerCapture(e.pointerId);
    let moved = false;
    function drag(v: PointerEvent) {
      if (v.pointerId !== e.pointerId || !root.current) return;
      const p = point(v);
      if (!moved && dist(p, raw) < 2 * unit) return;
      let anchor = { ...k };
      if (fresh || handle) {
        let q = delta(p, k);
        if (v.shiftKey) {
          const a =
              (Math.round((Math.atan2(q.y, q.x) * 4) / Math.PI) * Math.PI) / 4,
            mag = Math.hypot(q.x, q.y);
          q = { x: Math.cos(a) * mag, y: Math.sin(a) * mag };
        }
        const h = handle || "outgoing",
          other = h === "incoming" ? "outgoing" : "incoming";
        anchor[h] = q;
        if (!v.altKey && (fresh || k[other]))
          anchor[other] = { x: -q.x, y: -q.y };
      } else Object.assign(anchor, snap(add(k, delta(p, raw)), at, v.altKey));
      change(
        base.map((a, i) => (i === at ? anchor : a)),
        !fresh && !moved,
      );
      moved = true;
    }
    function stop(v: PointerEvent) {
      if (v.pointerId !== e.pointerId) return;
      window.removeEventListener("pointermove", drag);
      window.removeEventListener("pointerup", stop);
      window.removeEventListener("pointercancel", stop);
      dragging.current = false;
      guides({});
    }
    window.addEventListener("pointermove", drag);
    window.addEventListener("pointerup", stop);
    window.addEventListener("pointercancel", stop);
  }
  const ink = original || style;
  return (
    <svg
      className="vectorLayer"
      ref={root}
      onPointerDown={(e) => start(e)}
      onPointerMove={(e) => {
        if (!dragging.current && !original && !e.buttons && ks.length)
          move(snap(point(e), -1, e.altKey));
      }}
      onPointerLeave={() => {
        move(undefined);
        guides({});
      }}
      onDoubleClick={(e) => {
        e.stopPropagation();
        if (!original) finish();
      }}
    >
      <g transform={`translate(${camera.x},${camera.y}) scale(${z})`}>
        {lines.x != null && (
          <line
            className="alignGuide"
            x1={lines.x}
            x2={lines.x}
            y1={-camera.y / z}
            y2={(innerHeight - camera.y) / z}
          />
        )}
        {lines.y != null && (
          <line
            className="alignGuide"
            y1={lines.y}
            y2={lines.y}
            x1={-camera.x / z}
            x2={(innerWidth - camera.x) / z}
          />
        )}
        <path
          d={pathData(ks, closed)}
          stroke={ink.color || "#111"}
          strokeWidth={ink.thickness || 2}
          opacity={ink.opacity ?? 1}
          fill={(closed && ink.fill) || "none"}
          fillOpacity={ink.fillOpacity ?? 0.24}
          pointerEvents="none"
        />
        {hover && ks.length > 0 && !original && (
          <path
            d={"M" + fmt(ks.at(-1)!) + segment(ks.at(-1)!, hover)}
            fill="none"
            stroke="#646464"
            strokeWidth={unit}
            strokeDasharray={4 * unit + " " + 3 * unit}
            pointerEvents="none"
          />
        )}
        {original &&
          ks.map((a, j) =>
            !closed && j === ks.length - 1 ? null : (
              <path
                key={j}
                d={"M" + fmt(a) + segment(a, ks[(j + 1) % ks.length])}
                stroke="transparent"
                fill="none"
                strokeWidth={11 * unit}
                className="addAnchor"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  change(split(ks, j, point(e)));
                  select(j + 1);
                }}
              />
            ),
          )}
        {ks.map((a, j) => (
          <g key={j}>
            {(["incoming", "outgoing"] as const).map(
              (h) =>
                a[h] && (
                  <g key={h}>
                    <line
                      x1={a.x}
                      y1={a.y}
                      x2={add(a, a[h]).x}
                      y2={add(a, a[h]).y}
                      stroke="#666"
                      strokeWidth={unit}
                      pointerEvents="none"
                    />
                    <circle
                      className="penControl"
                      cx={add(a, a[h]).x}
                      cy={add(a, a[h]).y}
                      r={4 * unit}
                      fill="white"
                      stroke="#111"
                      strokeWidth={unit}
                      onPointerDown={(e) => start(e, j, h)}
                    />
                  </g>
                ),
            )}
            <rect
              className="penAnchor"
              x={a.x - 4.5 * unit}
              y={a.y - 4.5 * unit}
              width={9 * unit}
              height={9 * unit}
              fill={j === selected ? "#edff14" : "white"}
              stroke="#111"
              strokeWidth={1.4 * unit}
              onPointerDown={(e) => start(e, j)}
            >
              <title>
                {!original && j === 0 && ks.length > 2
                  ? "Close path"
                  : "Anchor " + (j + 1)}
              </title>
            </rect>
          </g>
        ))}
      </g>
    </svg>
  );
}
export function PenButtons({
  action,
  cancel,
}: {
  action: RefObject;
  cancel: () => void;
}) {
  return (
    <div className="pathActions">
      <button title="Undo anchor" onClick={() => action.current?.undo()}>
        <Undo2 />
      </button>
      <button title="Redo anchor" onClick={() => action.current?.redo()}>
        <Redo2 />
      </button>
      <button title="Finish path" onClick={() => action.current?.finish()}>
        <Check />
        Done
      </button>
      <button title="Cancel path" onClick={cancel}>
        <X />
      </button>
    </div>
  );
}
type RefObject = { current: PenActions | null };
