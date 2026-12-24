import { mid, type Item, type Point } from "./store";

type Axis = "x" | "y";
const mean = (a: Point, b: Point) => ({
  x: (a.x + b.x) / 2,
  y: (a.y + b.y) / 2,
});
const fmt = ({ x, y }: Point) => x + "," + y;
function rounded(points: Point[], radius: number) {
  let path = "M" + fmt(points[0]);
  for (let i = 1; i < points.length - 1; i++) {
    const p = points[i];
    function toward(q: Point) {
      const k = Math.min(
        0.42,
        radius / (Math.hypot(q.x - p.x, q.y - p.y) || 1),
      );
      return fmt({ x: p.x + (q.x - p.x) * k, y: p.y + (q.y - p.y) * k });
    }
    path +=
      " L" +
      toward(points[i - 1]) +
      " Q" +
      fmt(p) +
      " " +
      toward(points[i + 1]);
  }
  return path + " L" + fmt(points.at(-1)!);
}
// Try both sides of intervening cards. Preserve an explicit user bend.
function bypass(
  s: Point,
  t: Point,
  axis: Axis,
  items: Item[],
  a: Item,
  b: Item,
) {
  const cross = axis === "x" ? "y" : "x",
    len = axis === "x" ? "w" : "h",
    breadth = axis === "x" ? "h" : "w";
  const lo = Math.min(s[axis], t[axis]),
    hi = Math.max(s[axis], t[axis]);
  if (hi - lo < 80) return;
  const blocked = items.filter(
    (q) =>
      q !== a &&
      q !== b &&
      !q.markOnly &&
      !q.bound &&
      !["area", "connector", "stroke"].includes(q.type) &&
      q[axis] > lo + 8 &&
      q[axis] + q[len] < hi - 8,
  );
  if (!blocked.length) return;
  const crossing = blocked.filter(
    (q) =>
      Math.min(s[cross], t[cross]) - 16 < q[cross] + q[breadth] &&
      Math.max(s[cross], t[cross]) + 16 > q[cross],
  );
  if (!crossing.length) return;
  const cost = (x: number) => Math.abs(s[cross] - x) + Math.abs(t[cross] - x);
  const lane = blocked
    .flatMap((q) => [q[cross] - 28, q[cross] + q[breadth] + 28])
    .filter(
      (x) =>
        !blocked.some(
          (q) => q[cross] - 18 < x && q[cross] + q[breadth] + 18 > x,
        ),
    )
    .sort((x, y) => cost(x) - cost(y))[0];
  if (lane === undefined) return;
  const start = (lo + Math.min(...blocked.map((q) => q[axis]))) / 2,
    end = (hi + Math.max(...blocked.map((q) => q[axis] + q[len]))) / 2;
  const p = { ...s, [axis]: s[axis] < t[axis] ? start : end },
    q = { ...t, [axis]: s[axis] < t[axis] ? end : start };
  return [s, p, { ...p, [cross]: lane }, { ...q, [cross]: lane }, q, t];
}
export function wireGeometry(
  s: Point,
  t: Point,
  i: Item,
  a: Item,
  b: Item,
  items: Item[],
) {
  const route = i.route || "curve",
    straight = route === "line",
    vertical = s.x === mid(a).x;
  const base = mean(s, t),
    offset = i.bend || {
      x: vertical && Math.abs(s.x - t.x) < 40 && route === "curve" ? 21 : 0,
      y: !vertical && Math.abs(s.y - t.y) < 40 && route === "curve" ? -21 : 0,
    };
  const around =
    !straight && !i.bend && bypass(s, t, vertical ? "y" : "x", items, a, b);
  if (around)
    return {
      path: rounded(around, route === "curve" ? 42 : 3),
      c: around[1],
      d: around[4],
      center: mean(around[2], around[3]),
      route,
      base,
    };
  if (straight)
    return {
      path: "M" + fmt(s) + " L" + fmt(t),
      c: t,
      d: s,
      center: base,
      base,
      route,
    };
  const k = route === "curve" ? 4 / 3 : 1,
    x = base.x + offset.x * k,
    y = base.y + offset.y * k;
  const c = vertical
    ? { x: s.x + (route === "curve" ? offset.x * k : 0), y }
    : { x, y: s.y + (route === "curve" ? offset.y * k : 0) };
  const d = vertical
    ? { x: t.x + (route === "curve" ? offset.x * k : 0), y }
    : { x, y: t.y + (route === "curve" ? offset.y * k : 0) };
  return {
    path:
      route === "curve"
        ? "M" + fmt(s) + " C" + fmt(c) + " " + fmt(d) + " " + fmt(t)
        : rounded([s, c, d, t], 0),
    c,
    d,
    center:
      route === "curve"
        ? { x: base.x + offset.x, y: base.y + offset.y }
        : mean(c, d),
    route,
    base,
  };
}
