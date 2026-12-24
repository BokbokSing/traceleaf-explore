import { useState, useEffect } from "react";
import mark from "./brand/Mark-Yellow.svg?raw";
import word from "./brand/TraceLeaf-Yellow.svg?raw";
import both from "./brand/Bilingual-Yellow.svg?raw";
import { Sun, Moon, Monitor } from "lucide-react";
import type { Issue } from "./research";

export function Logo({ kind = "word" }: { kind?: "word" | "mark" | "both" }) {
  // Only the static, bundled brand paths are inlined. The marker has its own opacity.
  const icon = { word, mark, both }[kind];
  return (
    <span
      className={"identity " + (kind === "mark" ? "brandMark" : kind)}
      dangerouslySetInnerHTML={{
        __html: icon.replaceAll("#141411", "currentColor"),
      }}
    />
  );
}

export function Theme() {
  const [theme, set] = useState(localStorage.getItem("tl.theme") || "system");
  useEffect(() => {
    const pref = matchMedia("(prefers-color-scheme: dark)");
    function apply() {
      document.documentElement.dataset.theme =
        theme === "system" ? (pref.matches ? "dark" : "light") : theme;
    }
    apply();
    localStorage.setItem("tl.theme", theme);
    pref.addEventListener("change", apply);
    return () => pref.removeEventListener("change", apply);
  }, [theme]);
  return (
    <label className="theme icon" title="Appearance">
      {theme === "light" ? <Sun /> : theme === "dark" ? <Moon /> : <Monitor />}
      <select
        aria-label="Appearance"
        value={theme}
        onChange={(e) => set(e.target.value)}
      >
        <option value="system">System</option>
        <option value="light">Light</option>
        <option value="dark">Dark</option>
      </select>
    </label>
  );
}

const series = (n: number) => Array.from({ length: n }, (_, k) => k);
function artwork(kind: Issue["kind"]) {
  if (kind === "main") {
    function project(u: number, v: number) {
      const rise = 38 * Math.sin(4.9 * u + 2.5 * v) * Math.cos(v * 2.2);
      return [
        (u * 222 + v * 78 - 50).toFixed(1),
        (76 + v * 78 - u * 38 + rise).toFixed(1),
      ].join(",");
    }
    return series(92).map((k) => (
      <polyline
        key={k}
        strokeWidth={k < 56 ? 0.72 : 0.38}
        points={series(62)
          .map((n) =>
            k < 56 ? project(k / 55, n / 61) : project(n / 61, (k - 56) / 35),
          )
          .join(" ")}
      />
    ));
  }
  if (kind === "hci") {
    const points = series(62).map((i) => [
      100 + Math.cos(i * 2.4) * Math.sqrt(i) * 12,
      78 + Math.sin(i * 2.4) * Math.sqrt(i) * 9,
    ]);
    return points.map(([x, y], i) => (
      <g key={i}>
        {points
          .slice(0, i)
          .map(([a, b], j) =>
            Math.hypot(x - a, y - b) < 41 ? (
              <line key={j} x1={x} y1={y} x2={a} y2={b} />
            ) : null,
          )}
        <circle cx={x} cy={y} r={1.2 + (i % 4) * 0.5} fill="currentColor" />
      </g>
    ));
  }
  return series(29).map((n) => (
    <path
      key={n}
      d={
        "M" +
        series(129)
          .map((k) => {
            const a = (k * Math.PI) / 64,
              r =
                (n + 2) *
                (3 + 0.36 * Math.sin(3 * a + n / 9) + 0.45 * Math.cos(4 * a));
            return 100 + r * Math.cos(a) * 1.24 + "," + (78 + r * Math.sin(a));
          })
          .join("L") +
        "Z"
      }
    />
  ));
}
export function Cover({ issue: i }: { issue: Issue }) {
  const words = i.title.trim().split(/\s+/),
    term = words.pop();
  return (
    <div className="cover">
      <div>
        {i.kind === "main" ? "Daily Edition" : "Topic Edition"}
        <span>{i.date}</span>
      </div>
      <strong style={i.title.length > 30 ? { fontSize: "8.5cqw" } : undefined}>
        {words.join(" ")}
        {words.length > 0 ? " " : ""}
        <mark>{term}</mark>
      </strong>
      <svg
        viewBox="0 0 200 158"
        preserveAspectRatio="xMidYMid slice"
        aria-hidden="true"
      >
        {artwork(i.kind)}
      </svg>
      <div>
        TraceLeaf<span>{i.papers.length} papers</span>
      </div>
    </div>
  );
}
