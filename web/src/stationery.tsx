import { useState } from "react";
import {
  Atom,
  FlaskConical,
  Orbit,
  Lightbulb,
  GraduationCap,
  Microscope,
  Leaf,
  BookOpen,
  Coffee,
  Brain,
  Network,
  Satellite,
  Check,
  Pin,
  PinOff,
} from "lucide-react";
import { type Item, type Point, mid } from "./store";
import { edge } from "./objects";
export const colors = {
  Paper: ["#ffffff", "#fcfaf2", "#e8e8e2", "#85857d", "#464640", "#141411"],
  Macaron: [
    "#fff0ac",
    "#ffd9b5",
    "#ffcfc7",
    "#fad5e5",
    "#e2d8f8",
    "#d5e1ff",
    "#cdecf7",
    "#ddefc3",
    "#cdede1",
  ],
  Highlighter: [
    "#edff14",
    "#fff34d",
    "#ffaa45",
    "#ff716c",
    "#ff78cc",
    "#bc91ff",
    "#6edfff",
    "#65f5bc",
    "#adff58",
  ],
  Ink: [
    "#141411",
    "#243c67",
    "#315da5",
    "#245846",
    "#863d4c",
    "#b94735",
    "#795842",
    "#644576",
  ],
};
export const papersizes: Record<string, number[]> = {
  "Sticky note": [242, 219],
  "Index card": [318, 190],
  "Tracing note": [270, 166],
  "Page flag": [219, 73],
};
export const stampNames = [
  "EUREKA!",
  "IMPORTANT",
  "TO VERIFY",
  "NEEDS EVIDENCE",
  "REVISIT",
  "GOOD QUESTION",
  "REVIEWED",
  "OPEN QUESTION",
  "REPRODUCE",
  "DEAD END",
  "IDEA!",
  "WORTH READING",
];
const icons = {
  Atom,
  Flask: FlaskConical,
  Orbit,
  Microscope,
  Coffee,
  Idea: Lightbulb,
  Leaf,
  Book: BookOpen,
  Brain,
  Network,
  Satellite,
  Graduate: GraduationCap,
};
const inks = [
  "#9b471f",
  "#ae3730",
  "#aa6324",
  "#943844",
  "#315da5",
  "#245846",
  "#3c447a",
  "#704082",
  "#294173",
  "#484744",
  "#aa4327",
  "#245846",
];
export function Decal({ label }: { label: string }) {
  const n = stampNames.indexOf(label);
  const Drawing = icons[label as keyof typeof icons] || Leaf;
  return n >= 0 ? (
    <svg className="stampInk" viewBox="0 0 220 69" style={{ color: inks[n] }}>
      <g stroke="currentColor" strokeWidth="3" fill="none">
        <rect x="5" y="5" width="210" height="59" rx="4" />
        <rect x="10" y="10" width="200" height="49" strokeWidth="1.2" />
      </g>
      <text
        x="110"
        y="43"
        textAnchor="middle"
        fontFamily="Georgia,serif"
        fontWeight="bold"
        fontSize={Math.min(26, 189 / (label.length * 0.71))}
        fill="currentColor"
      >
        {label}
      </text>
    </svg>
  ) : (
    <div
      className="dieCut"
      style={{
        background: colors.Macaron[Object.keys(icons).indexOf(label) % 9],
      }}
    >
      <Drawing strokeWidth={1.35} />
    </div>
  );
}
export function Decals({ place }: { place: (s: string) => void }) {
  return (
    <div className="decals">
      <strong>Science stickers</strong>
      <section>
        {Object.keys(icons).map((s) => (
          <button key={s} title={s} onClick={() => place(s)}>
            <Decal label={s} />
          </button>
        ))}
      </section>
      <strong>Research stamps</strong>
      <small>Personal marks · independent of program checks</small>
      <div>
        {stampNames.map((s) => (
          <button key={s} title={s} onClick={() => place(s)}>
            <Decal label={s} />
          </button>
        ))}
      </div>
    </div>
  );
}
export function paperInk(color?: string) {
  if (!color) return;
  const [r, g, b] = [1, 3, 5].map((k) => parseInt(color.slice(k, k + 2), 16));
  return 0.299 * r + 0.587 * g + 0.114 * b < 142 ? "#ffffff" : "#141411";
}
export function Palette({
  color,
  apply,
}: {
  color?: string;
  apply: (s: string) => void;
}) {
  const [menu, set] = useState<keyof typeof colors>("Macaron");
  return (
    <div className="pigments">
      <select
        aria-label="Color family"
        value={menu}
        onChange={(e) => set(e.target.value as keyof typeof colors)}
      >
        {Object.keys(colors).map((k) => (
          <option key={k}>{k}</option>
        ))}
      </select>
      {colors[menu].map((s) => (
        <button
          key={s}
          title={"Use " + s}
          style={{ background: s, color: paperInk(s) }}
          onClick={() => apply(s)}
        >
          {s === color && <Check />}
        </button>
      ))}
      <input
        type="color"
        aria-label="Custom pigment"
        value={color || "#ffffff"}
        onChange={(e) => apply(e.target.value)}
      />
    </div>
  );
}
export function strokeCursor(tool: string, color = "#141411") {
  const fill = /^#[0-9a-f]{6}$/i.test(color) ? color : "#141411";
  const body =
    tool === "marker"
      ? `<path fill="${fill}" d="M1 44L5 34L14 43L4 47Z"/><path fill="#222" d="M4 32L10 26 22 38 16 44Z"/><path fill="${fill}" d="M8 26L31 3Q33 1 36 4L45 13Q47 15 44 18L22 40Z"/><path fill="white" opacity=".65" d="M11 27L34 4 37 7 14 30Z"/><path fill="#111" opacity=".23" d="M21 37L43 14 45 16 22 40Z"/>`
      : tool === "erase"
        ? '<path fill="#f89992" d="M1 40L28 13 43 28 24 47H8Z"/><path fill="#faf5dd" d="M12 29L23 18 38 33 27 44Z"/>'
        : `<path fill="${tool === "pencil" ? "#ecc47b" : "#d9d5c0"}" d="M3 45L9 30 18 39Z"/><path fill="${fill}" d="M2 46L5 39 9 43Z"/><path fill="${tool === "pencil" ? "#f2b938" : fill}" d="M9 30L35 4 44 13 18 39Z"/><path fill="white" opacity=".52" d="M10 30L35 5 37 7 12 32Z"/><path fill="${tool === "pencil" ? "#db8878" : "#b4b4b4"}" d="M32 7L37 2 46 11 41 16Z"/>${tool === "fountain" ? '<path fill="#ebbf69" d="M3 45L5 32 12 27 21 36 16 43Z"/><path d="M3 45L12 36" stroke-width="2"/>' : ""}`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="48" height="48" viewBox="0 0 48 48"><g stroke="#292724" stroke-width=".75" stroke-linejoin="round">${body}</g></svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}") 3 45, auto`;
}
export function InkTray({
  at,
  ink,
  tool,
  change,
  move,
  pinned,
  pin,
}: {
  at?: Point;
  ink: Partial<Item>;
  tool: string;
  change: (p: Partial<Item>) => void;
  move: (p: Point) => void;
  pinned: boolean;
  pin: () => void;
}) {
  const [family, set] = useState<keyof typeof colors>(
    tool === "marker" ? "Highlighter" : "Ink",
  );
  const x = at?.x ?? innerWidth / 2,
    y = at?.y ?? innerHeight - 170;
  return (
    <div
      className="inkTray"
      style={{
        left: Math.max(8, Math.min(innerWidth - 354, x - 145)),
        top: Math.max(
          68,
          Math.min(innerHeight - 105, y > 196 ? y - 124 : y + 34),
        ),
      }}
    >
      <div>
        <button
          title="Drag tools"
          className="grip"
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
          }}
          onPointerMove={(e) => {
            if (e.currentTarget.hasPointerCapture(e.pointerId))
              move({ x: x + e.movementX, y: y + e.movementY });
          }}
        >
          ⠿
        </button>
        <select
          aria-label="Ink family"
          value={family}
          onChange={(e) => set(e.target.value as keyof typeof colors)}
        >
          {Object.keys(colors).map((k) => (
            <option key={k}>{k}</option>
          ))}
        </select>
        <input
          aria-label="Stroke width"
          type="number"
          min="1"
          max="64"
          value={ink.thickness || 2}
          onChange={(e) =>
            change({ thickness: Math.max(1, Math.min(64, +e.target.value)) })
          }
        />
        <input
          type="range"
          aria-label="Opacity"
          min=".1"
          step=".05"
          max="1"
          value={ink.opacity ?? 1}
          onChange={(e) => change({ opacity: +e.target.value })}
        />
        <small>{Math.round(100 * (ink.opacity ?? 1))}%</small>
        <button title={pinned ? "Unpin tools" : "Pin tools"} onClick={pin}>
          {pinned ? <PinOff /> : <Pin />}
        </button>
      </div>
      <div>
        {colors[family].map((c) => (
          <button
            key={c}
            title={"Ink " + c}
            style={{ background: c, color: paperInk(c) }}
            onClick={() => change({ color: c })}
          >
            {c === ink.color && <Check />}
          </button>
        ))}
        <input
          title="Stroke color"
          type="color"
          value={ink.color || "#141411"}
          onChange={(e) => change({ color: e.target.value })}
        />
      </div>
    </div>
  );
}
export function curve(a: Item, b: Item) {
  const s = edge(a, mid(b)),
    t = edge(b, mid(a)),
    dx = t.x - s.x,
    dy = t.y - s.y;
  const horizontal = mid(a).x !== s.x;
  const slack = Math.max(22, Math.min(80, Math.hypot(dx, dy) * 0.32));
  const x = horizontal
    ? Math.sign(mid(b).x - mid(a).x) * Math.max(20, Math.abs(dx) * 0.44)
    : Math.abs(dx) < 100
      ? slack
      : 0;
  const y = !horizontal
    ? Math.sign(mid(b).y - mid(a).y) * Math.max(20, Math.abs(dy) * 0.44)
    : Math.abs(dy) < 100
      ? -slack
      : 0;
  return `M${s.x},${s.y} C${s.x + x},${s.y + y} ${t.x + (horizontal ? -x : x)},${t.y + (horizontal ? y : -y)} ${t.x},${t.y}`;
}
