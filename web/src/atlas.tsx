import { useState } from "react";
import { Trash2, Sparkles, ArrowRight, MapPin, Clock3 } from "lucide-react";
import { api } from "./store";
import type { ConfirmShare } from "./trial";
import { read, project } from "./research";
import {
  type Footprint,
  record,
  logging,
  isPrivate,
  memoryKey,
  tokens,
} from "./memory";
const loc = [
  [151, 98],
  [366, 87],
  [574, 140],
  [580, 327],
  [385, 418],
  [149, 373],
  [307, 240],
];

function Contours({ j, active }: { j: number; active: boolean }) {
  return (
    <>
      {Array.from({ length: 11 }, (_, i) => {
        const pts = Array.from({ length: 131 }, (_, k) => {
          const a = (k * 2 * Math.PI) / 130,
            r =
              (1.24 - i * 0.082) *
              (1 + 0.13 * Math.cos(3 * a + j) + 0.065 * Math.cos(5 * a - j));
          return [Math.cos(a) * r * 92, Math.sin(a) * r * 71]
            .map((n) => n.toFixed(2))
            .join(" ");
        }).join(" ");
        return (
          <polygon
            key={i}
            points={pts}
            stroke={active ? "#333333" : "#c7c7c7"}
            strokeWidth=".7"
            fill={active && i === 6 ? "#edff14" : "none"}
            fillOpacity=".75"
          />
        );
      })}
    </>
  );
}
type Advice = {
  id: string;
  model: string;
  bridge: string;
  prerequisites: string;
  exercise: string;
};
export function Atlas({
  playback,
  terms,
  confirmShare,
  refreshUsage,
}: {
  playback: boolean;
  terms: string[];
  confirmShare: ConfirmShare;
  refreshUsage: () => void;
}) {
  const [records, load] = useState(() => read<Footprint[]>(memoryKey, [])),
    [selected, pick] = useState(""),
    [other, pair] = useState(""),
    [answer, reply] = useState<Advice>(),
    [ask, write] = useState(
      "What should I learn first to connect these subjects?",
    ),
    [busy, spin] = useState(false),
    [error, warn] = useState(""),
    [loggingOn, track] = useState(logging()),
    [tag, enter] = useState(""),
    [days, range] = useState(0),
    [mode, change] = useState("My Research"),
    [layers, toggle] = useState([true, true, true]),
    [pins, star] = useState(() => read<string[]>("tl.pins", []));
  const events = records.filter(
    (r) =>
      !isPrivate(r.project) &&
      (!days || Date.now() - Date.parse(r.when) < days * 86400000),
  );
  const words = [
    ...new Set([
      ...pins,
      ...events.flatMap((e) => (e.kind === "Topic" ? [e.label] : e.tags)),
    ]),
  ].filter(Boolean);
  const related = [...new Set(terms.flatMap(tokens))].filter(
    (t) => !words.includes(t),
  );
  const options = [...words, ...(mode === "Discover" ? related : [])];
  const current = options.includes(selected) ? selected : options[0] || "";
  const evidence = (t: string) =>
    events.filter((r) => r.tags.includes(t) || r.label === t);
  const rows = evidence(current);
  const topics = options.slice(0, 7);
  if (current && !topics.includes(current)) topics[6] = current;
  const partner =
    other !== current && options.includes(other)
      ? other
      : options.find((t) => t !== current) || "";
  function choose(t: string) {
    pick(t);
    reply(undefined);
    warn("");
  }
  function save(items: Footprint[]) {
    localStorage.setItem(memoryKey, JSON.stringify(items));
    load(items);
    choose("");
  }
  function focus() {
    const next = pins.includes(current)
      ? pins.filter((t) => t !== current)
      : [current, ...pins];
    star(next);
    localStorage.setItem("tl.pins", JSON.stringify(next));
  }
  async function run() {
    if (
      !(await confirmShare(
        "guide",
        ask,
        "these topic labels · " + [current, partner].filter(Boolean).join(", "),
      ))
    )
      return;
    spin(true);
    reply(undefined);
    warn("");
    try {
      const res = await api<Advice>(
        "guide",
        {
          topic: current,
          related: partner,
          question: ask,
        },
        true,
      );
      reply(res);
    } catch (e) {
      warn(String(e));
    } finally {
      refreshUsage();
      spin(false);
    }
  }
  return (
    <div className="atlasLayout">
      <div>
        <div className="atlasTools">
          {["My Research", "Discover"].map((m) => (
            <button
              className={mode === m ? "chosen" : ""}
              onClick={() => {
                change(m);
                choose("");
              }}
              key={m}
            >
              {m}
            </button>
          ))}
          <span className="spacer" />
          <Clock3 />
          <select
            aria-label="Exploration history"
            value={days}
            onChange={(e) => {
              range(+e.target.value);
              choose("");
            }}
          >
            <option value="0">All time</option>
            <option value="7">7 days</option>
            <option value="30">30 days</option>
          </select>
        </div>
        <div className="atlasField">
          <svg viewBox="0 0 730 515" aria-label="Topic map">
            {layers[0] &&
              loc.map(([x, y], j) => (
                <g key={j} transform={`translate(${x} ${y})`}>
                  <Contours
                    j={j}
                    active={
                      layers[1] && !!topics[j] && !!evidence(topics[j]).length
                    }
                  />
                </g>
              ))}
            {topics.map((t, i) =>
              topics.slice(0, i).map((u, j) => {
                const connected = evidence(t).some((r) => r.tags.includes(u));
                if (
                  !connected &&
                  !(
                    layers[2] &&
                    answer &&
                    [current, partner].includes(t) &&
                    [current, partner].includes(u)
                  )
                )
                  return null;
                if (connected && !layers[1]) return null;
                return (
                  <path
                    key={i + "-" + j}
                    d={`M${loc[i]} Q350,200 ${loc[j]}`}
                    fill="none"
                    stroke="#111111"
                    strokeDasharray={connected ? "" : "5 4"}
                  />
                );
              }),
            )}
            {topics.map((t, i) => (
              <g
                key={t}
                role="button"
                aria-label={t}
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === "Enter") choose(t);
                }}
                onClick={() => choose(t)}
                transform={`translate(${loc[i].join(" ")})`}
              >
                <rect
                  x="-78"
                  y="-22"
                  width="156"
                  height="70"
                  fill="transparent"
                />
                <circle
                  r={10 + Math.min(10, evidence(t).length)}
                  stroke="#23231f"
                  fill={
                    current === t
                      ? "#edff14"
                      : evidence(t).length
                        ? "#22251f"
                        : "#fff"
                  }
                />
                <text
                  textAnchor="middle"
                  y={39}
                  fontSize={18}
                  stroke="#ffffff"
                  strokeWidth={4}
                  paintOrder="stroke"
                >
                  {pins.includes(t) ? "★ " : ""}
                  {t.slice(0, 21)}
                </text>
              </g>
            ))}
          </svg>
          {!topics.length && (
            <div className="atlasStart">
              Your first topic starts here.
              <small>
                Enable local history or explore topics from the library.
              </small>
            </div>
          )}
        </div>
        <div className="atlasTools">
          {["Contours", "Evidence", "Suggestions"].map((v, i) => (
            <label key={i}>
              <input
                type="checkbox"
                checked={layers[i]}
                onChange={() =>
                  toggle(layers.map((b, k) => (i === k ? !b : b)))
                }
              />
              {v}
            </label>
          ))}
        </div>
        <p>
          Lines show terms from the same record. Dashed links are model
          suggestions. Regions organize the page, not expertise. Discover uses
          terms in the local paper catalog.
        </p>
        <div className="topicChips">
          {options.slice(0, 60).map((t) => (
            <button key={t} onClick={() => choose(t)}>
              {t}
            </button>
          ))}
        </div>
      </div>
      <section className="atlasPanel">
        <label>
          <input
            type="checkbox"
            checked={loggingOn}
            disabled={isPrivate(project.id)}
            onChange={(e) => {
              localStorage.setItem("tl.log", e.target.checked ? "yes" : "no");
              track(e.target.checked);
            }}
          />{" "}
          Remember activity on this browser
        </label>
        <p>
          {isPrivate(project.id)
            ? "This canvas is private."
            : "Up to 400 titles, link paths, filenames and question snippets across opted-in canvases. No automatic model calls."}
        </p>
        {loggingOn && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (tag.trim()) {
                record("Topic", tag.trim());
                load(read(memoryKey, []));
                choose(tag.trim());
                enter("");
              }
            }}
          >
            <input
              maxLength={44}
              placeholder="Add a focus topic"
              value={tag}
              onChange={(e) => enter(e.target.value)}
            />
            <button>
              <ArrowRight />
            </button>
          </form>
        )}
        {current && (
          <>
            <h2>{current}</h2>
            <button onClick={focus}>
              <MapPin />
              {pins.includes(current) ? "Unpin focus" : "Mark focus area"}
            </button>
            <h4>
              {rows.some((r) => r.kind === "Question")
                ? "Explored"
                : rows.length
                  ? "Encountered"
                  : "From the library"}{" "}
              · {rows.length} records
            </h4>
            {rows.slice(0, 6).map((r) => (
              <p key={r.id}>
                <button
                  title="Forget record"
                  onClick={() => save(records.filter((a) => a.id !== r.id))}
                >
                  <Trash2 size={14} />
                </button>{" "}
                {r.when.slice(0, 10)} · {r.kind} <br />
                {r.label}
              </p>
            ))}
            {!playback && (
              <>
                <h4>Find a connection</h4>
                {partner && (
                  <select
                    value={partner}
                    onChange={(e) => {
                      pair(e.target.value);
                      reply(undefined);
                    }}
                  >
                    {options
                      .filter((t) => t !== current)
                      .slice(0, 120)
                      .map((t) => (
                        <option key={t}>{t}</option>
                      ))}
                  </select>
                )}
                <textarea
                  value={ask}
                  onChange={(e) => write(e.target.value)}
                  maxLength={650}
                />
                <p>
                  Send the selected labels and question to OpenAI. The server
                  records this request. Estimated limit $0.20.
                </p>
                <button
                  className="solid"
                  disabled={busy || !ask.trim()}
                  onClick={run}
                >
                  <Sparkles />
                  {busy ? "Asking…" : "Ask research guide"}
                </button>
              </>
            )}
            {answer && (
              <div className="guideResult">
                <small>
                  Suggested path · {answer.model} · {answer.id}
                </small>
                <h4>Foundations</h4>
                {answer.prerequisites}
                <h4>Connection</h4>
                {answer.bridge}
                <h4>Try this</h4>
                {answer.exercise}
              </div>
            )}
            {error && <p>{error}</p>}
          </>
        )}
        {records.length > 0 && (
          <button
            onClick={() => {
              if (confirm("Clear local topic history and pins?")) {
                save([]);
                star([]);
                localStorage.removeItem("tl.pins");
              }
            }}
          >
            Clear map history
          </button>
        )}
      </section>
    </div>
  );
}
