import { useState } from "react";
import {
  ArrowUpRight,
  BookOpen,
  Folder,
  Plus,
  Database,
  House,
  PanelTop,
  Map,
  Settings2,
  Search,
  Paperclip,
  ArrowUp,
  FileText,
  Ellipsis,
  ChevronLeft,
} from "lucide-react";
import { Logo, Cover } from "./identity";
import {
  changeProject,
  issues,
  initialProjects,
  project,
  projectKey,
  read,
  uuid,
  type Project,
  type Papers,
} from "./research";
import { link, bounds, type Item, type Result, type Scene } from "./store";
import { Atlas } from "./atlas";
import type { Session } from "./store";
import { Allowance, trialBlock, type ConfirmShare } from "./trial";
import { isPrivate } from "./memory";
import { replayOnly, replaySite } from "./replay";

function RunPreview({ id, priority }: { id: string; priority: boolean }) {
  const [attempt, retry] = useState(0);
  const [status, setStatus] = useState<"pending" | "ready" | "failed">(
    "pending",
  );
  const src = link(id) + "/file/preview.png";
  function failed() {
    if (attempt === 0) retry(1);
    else setStatus("failed");
  }
  return (
    <span className={"runPreview " + status} aria-busy={status === "pending"}>
      {status !== "failed" && (
        <img
          key={attempt}
          alt=""
          src={attempt ? src + "?retry=1" : src}
          fetchPriority={priority ? "high" : "auto"}
          decoding="async"
          onLoad={async (event) => {
            const image = event.currentTarget;
            try {
              await image.decode();
              if (image.isConnected) setStatus("ready");
            } catch {
              if (image.isConnected) failed();
            }
          }}
          onError={failed}
        />
      )}
      {status === "pending" && (
        <span className="previewWait">Loading preview…</span>
      )}
      {status === "failed" && (
        <span>Preview unavailable · Open analysis ↗</span>
      )}
    </span>
  );
}

function landscape() {
  return Array.from({ length: 37 }, (_, k) => (
    <path
      key={k}
      d={
        "M" +
        Array.from({ length: 181 }, (_, i) => {
          const a = (Math.PI * i) / 90,
            b =
              1 +
              0.21 * Math.sin(a * 3 + 0.3) +
              0.08 * Math.cos(a * 5 + k / 22);
          return [
            (192 + b * (55 + k * 3.95) * Math.cos(a)).toFixed(1),
            (115 + b * (24 + k * 1.83) * Math.sin(a)).toFixed(1),
          ];
        }).join("L") +
        "Z"
      }
      fill="none"
      stroke="#111111"
      strokeWidth={k % 6 === 0 ? 1.45 : 0.65}
    />
  ));
}
const contours = landscape();
const pages = [
  ["Home", House],
  ["Canvases", PanelTop],
  ["Research Atlas", Map],
  ["Library", BookOpen],
  ["Preferences", Settings2],
] as const;
const sceneKey = (id: string) =>
  "research-canvas-lab.v1" + (id === "default" ? "" : "." + id);
function thumbnail(p: Project) {
  const items =
    read<Scene | undefined>(sceneKey(p.id), undefined)?.items.filter(
      (i) => !i.markOnly && !i.attach && !i.bound,
    ) || [];
  if (!items.length)
    return (
      <div className="blankMini">
        <Plus />
        Empty canvas
      </div>
    );
  const b = bounds(items);
  return (
    <svg
      className="deskMini"
      viewBox={`${b.x - 30} ${b.y - 30} ${b.w + 60} ${b.h + 60}`}
    >
      {items.map((i) => (
        <g key={i.id}>
          <rect
            x={i.x}
            y={i.y}
            width={i.w}
            height={i.h}
            rx="3"
            fill={
              i.fill ||
              (i.type === "note"
                ? "#edff14"
                : i.type === "area"
                  ? "#ffffff"
                  : "white")
            }
            stroke="#cccccc"
            strokeWidth="2"
          />
          {i.type === "chart" ? (
            <image
              href={link(i.id) + "/file/preview.png"}
              x={i.x + 4}
              y={i.y + 4}
              width={i.w - 8}
              height={i.h - 8}
            />
          ) : (
            <text
              x={i.x + 12}
              y={i.y + i.h * 0.35}
              fontFamily="Georgia"
              fontWeight="bold"
              fontSize={i.w / 20}
            >
              {(i.text || i.type).slice(0, 32)}
            </text>
          )}
          {i.type === "issue" && (
            <path
              d={`M${i.x + 15} ${i.y + i.h * 0.6}q${i.w * 0.24} -120 ${i.w * 0.44} 0t${i.w * 0.47} 0`}
              fill="none"
              stroke="#edff14"
              strokeWidth="38"
            />
          )}
        </g>
      ))}
    </svg>
  );
}
export function Home({
  close,
  history,
  papers,
  action,
  example,
  openIssue,
  session,
  confirmShare,
  refreshUsage,
}: {
  close: () => void;
  history: Result[];
  papers: Papers;
  action: (kind: string, q?: string) => void;
  example: (r: Result) => void;
  openIssue: (id: string) => void;
  session?: Session;
  confirmShare: ConfirmShare;
  refreshUsage: () => void;
}) {
  const [page, show] = useState("Home"),
    [search, filter] = useState(""),
    [q, write] = useState(""),
    [name, title] = useState(""),
    [shelf, group] = useState(""),
    [projects, set] = useState(() => read(projectKey, initialProjects)),
    [profile, edit] = useState(localStorage.getItem("rc.profile") || ""),
    [interest, change] = useState(project.interest),
    [priv, protect] = useState(isPrivate(project.id));
  const [folders, list] = useState<string[]>(() => read("tl.folders", []));
  const current = projects.find((c) => c.id === project.id) || project;
  const playback = replayOnly(session);
  const emptyTrial =
    (replaySite || session?.visitor_until) &&
    projects.length === 1 &&
    projects[0].id === "default" &&
    !read<Scene | undefined>(sceneKey(current.id), undefined)?.items.length;
  const gallery = history
    .filter((r) => r.recorded)
    .sort((a, b) => +b.view.includes("bundl") - +a.view.includes("bundl"));
  function save(next: Project[]) {
    localStorage.setItem(projectKey, JSON.stringify(next));
    set(next);
  }
  function create() {
    const id = uuid();
    save([
      ...projects,
      {
        id,
        name: name.trim() || "Untitled canvas",
        interest: "",
        folder: shelf,
      },
    ]);
    changeProject(id);
  }
  function go(id: string) {
    if (id === project.id) close();
    else changeProject(id);
  }
  function view(k: string) {
    group("");
    filter("");
    show(k);
  }
  const examples =
    page === "Home" && playback
      ? gallery.filter((r) =>
          [r.title, r.question, r.view, r.id]
            .join(" ")
            .toLowerCase()
            .includes(q.trim().toLowerCase()),
        )
      : page === "Home"
        ? gallery.slice(0, 3)
        : gallery;
  return (
    <section
      className="home"
      role="dialog"
      aria-label="Research home"
      aria-modal="true"
    >
      <aside className="homeRail">
        <button className="homeLogo" onClick={() => view("Home")}>
          <Logo />
        </button>
        <button className="returnDesk" onClick={close}>
          <ChevronLeft /> {current.name}
        </button>
        {pages.map(([name, I]) => (
          <button
            className={page === name && !shelf ? "selected" : ""}
            key={name}
            onClick={() => view(name)}
          >
            <I />
            {name}
          </button>
        ))}
        <div className="projectLabel">
          Projects
          <button
            title="Create a project"
            onClick={() => {
              const n = prompt("Project name")?.trim().slice(0, 64);
              if (n) {
                const next = [...new Set([...folders, n])];
                localStorage.setItem("tl.folders", JSON.stringify(next));
                list(next);
                show("Canvases");
                group(n);
              }
            }}
          >
            <Plus />
          </button>
        </div>
        {folders.map((n) => (
          <button
            key={n}
            className={shelf === n ? "selected" : ""}
            onClick={() => {
              group(n);
              show("Canvases");
            }}
          >
            <Folder />
            {n}
          </button>
        ))}
        <div className="railNote">
          <span className="tipDot" />
          {!session ? (
            "Connecting…"
          ) : replaySite ? (
            "Interactive replay"
          ) : session.visitor_until ? (
            <>
              {playback
                ? "Interactive replay"
                : trialBlock(session)
                  ? "Recorded examples"
                  : "Private trial"}
              <Allowance session={session} />
            </>
          ) : session.live ? (
            "Live AI configured"
          ) : (
            "Recorded examples"
          )}
        </div>
      </aside>
      <div className="homePage" key={page + shelf}>
        <div className="homeTop">
          <b>{shelf || page}</b>
          <span className="spacer" />
          <button
            className="openLocalPDF"
            title="Read a PDF on this device"
            onClick={() => action("pdf")}
          >
            <FileText /> Open PDF
          </button>
          <form
            className="newCanvas"
            onSubmit={(e) => {
              e.preventDefault();
              create();
            }}
          >
            <input
              placeholder="Canvas name"
              aria-label="New canvas name"
              maxLength={64}
              value={name}
              onChange={(e) => title(e.target.value)}
            />
            <button className="solid" title="Create canvas">
              <Plus /> New canvas
            </button>
          </form>
        </div>
        <div className="homeInner">
          {page === "Home" && (
            <>
              <section className="heroDesk">
                <svg
                  aria-hidden="true"
                  viewBox="-28 -38 496 320"
                  onPointerMove={(e) => {
                    if (
                      e.pointerType === "touch" ||
                      matchMedia("(prefers-reduced-motion: reduce)").matches
                    )
                      return;
                    const el = e.currentTarget,
                      box = el.getBoundingClientRect();
                    el.style.setProperty(
                      "--driftX",
                      ((e.clientX - box.left - box.width / 2) * 22) /
                        box.width +
                        "px",
                    );
                    el.style.setProperty(
                      "--driftY",
                      ((e.clientY - box.top - box.height / 2) * 14) /
                        box.height +
                        "px",
                    );
                  }}
                  onPointerLeave={(e) => {
                    e.currentTarget.style.removeProperty("--driftX");
                    e.currentTarget.style.removeProperty("--driftY");
                  }}
                >
                  <g>{contours}</g>
                </svg>
                <div>
                  <h1>
                    What would you like to <mark>explore?</mark>
                  </h1>
                  {!session ? (
                    <div className="homeAsk" role="status">
                      Opening workspace…
                    </div>
                  ) : playback ? (
                    <>
                      <div className="homeAsk">
                        <Search aria-hidden="true" size={16} />
                        <input
                          type="search"
                          aria-label="Search recorded analyses"
                          placeholder="Search recorded analyses…"
                          value={q}
                          onChange={(e) => write(e.target.value)}
                          onKeyDown={(e) => {
                            if (
                              e.key === "Enter" &&
                              !e.nativeEvent.isComposing &&
                              examples.length
                            )
                              example(examples[0]);
                          }}
                        />
                      </div>
                      <small className="replayIntro">
                        {replaySite
                          ? "Inspect code and export figures. Live analysis is by invitation."
                          : "Explore saved runs, inspect code and export figures. Live analysis is off."}
                      </small>
                    </>
                  ) : (
                    <div className="homeAsk">
                      <button
                        className="attachFile"
                        title="Attach tables, papers or images"
                        aria-label="Upload data"
                        onClick={() => action("upload", q)}
                      >
                        <Paperclip />
                      </button>
                      <input
                        placeholder="Ask a question about your data…"
                        maxLength={2400}
                        value={q}
                        onChange={(e) => write(e.target.value)}
                        onKeyDown={(e) => {
                          if (
                            e.key === "Enter" &&
                            !e.nativeEvent.isComposing &&
                            q.trim()
                          )
                            action("ask", q);
                        }}
                      />
                      <button
                        title="Prepare question"
                        disabled={!q.trim()}
                        onClick={() => action("ask", q)}
                      >
                        <ArrowUp />
                      </button>
                    </div>
                  )}
                </div>
              </section>
            </>
          )}
          {((page === "Home" && !emptyTrial) || page === "Canvases") && (
            <>
              <div className="rowHead">
                <h2>
                  {page === "Home"
                    ? "Continue your research"
                    : shelf || "My canvases"}
                </h2>
                <span className="spacer" />
                <label>
                  <Search />
                  <input
                    aria-label="Find canvas"
                    placeholder="Find a canvas"
                    value={search}
                    onChange={(e) => filter(e.target.value)}
                  />
                </label>
              </div>
              <div className="deskGrid">
                {[...projects]
                  .sort(
                    (a, b) =>
                      Number(b.id === project.id) - Number(a.id === project.id),
                  )
                  .filter(
                    (p) =>
                      (!shelf || p.folder === shelf) &&
                      p.name.toLowerCase().includes(search.toLowerCase()),
                  )
                  .map((p) => (
                    <section key={p.id} className="miniDesk">
                      <button onClick={() => go(p.id)}>
                        {thumbnail(p)}
                        <strong>{p.name}</strong>
                      </button>
                      <div>
                        <small>
                          {[p.folder, p.id === project.id ? "Current" : ""]
                            .filter(Boolean)
                            .join(" · ")}
                        </small>
                        <select
                          aria-label={"Move " + p.name}
                          value={p.folder || ""}
                          onChange={(e) =>
                            save(
                              projects.map((t) =>
                                p.id === t.id
                                  ? { ...t, folder: e.target.value }
                                  : t,
                              ),
                            )
                          }
                        >
                          <option value="">No project</option>
                          {folders.map((f) => (
                            <option key={f}>{f}</option>
                          ))}
                        </select>
                        <button
                          title="Rename canvas"
                          onClick={() => {
                            const n = prompt("Rename canvas", p.name)?.trim();
                            if (n)
                              save(
                                projects.map((t) =>
                                  p.id === t.id
                                    ? { ...t, name: n.slice(0, 64) }
                                    : t,
                                ),
                              );
                          }}
                        >
                          <Ellipsis />
                        </button>
                      </div>
                    </section>
                  ))}
              </div>
            </>
          )}
          {(page === "Home" || page === "Library") && (
            <>
              <div className="rowHead">
                <h2>Explore recorded analyses</h2>
                {session?.visitor_until && !playback && (
                  <small>Free to explore</small>
                )}
                <span className="spacer" />
                {page === "Home" && session && !playback && (
                  <button onClick={() => view("Library")}>
                    All examples <ArrowUpRight />
                  </button>
                )}
              </div>
              <div className="deskGrid">
                {playback && session && !examples.length && (
                  <button onClick={() => write("")}>
                    No matches · Clear search
                  </button>
                )}
                {examples.map((r, index) => (
                  <button
                    key={r.id}
                    className="exampleDesk"
                    title={r.title}
                    onClick={() => example(r)}
                  >
                    <RunPreview id={r.id} priority={index < 3} />
                    <strong>{r.title}</strong>
                    <small>
                      {playback && r.parent ? "Follow-up" : "Recorded"} ·{" "}
                      {r.model} · {r.id.slice(0, 6)}
                    </small>
                  </button>
                ))}
              </div>
              <div className="rowHead">
                <h2>Research editions</h2>
              </div>
              <div className="deskGrid editionsGrid">
                {issues.map((i) => (
                  <button key={i.id} onClick={() => openIssue(i.id)}>
                    <Cover issue={i} />
                    <span>{i.intro}</span>
                  </button>
                ))}
              </div>
            </>
          )}
          {page === "Research Atlas" && (
            <>
              <div className="rowHead">
                <h2>Research Atlas</h2>
              </div>
              <Atlas
                playback={playback}
                confirmShare={confirmShare}
                refreshUsage={refreshUsage}
                terms={Object.values(papers)
                  .filter((p) => p.collection !== "personal")
                  .map((p) => p.topic || p.field)}
              />
            </>
          )}
          {page === "Preferences" && (
            <div className="deskPrefs">
              <h2>Reading preferences</h2>
              <label>
                Personal interests
                <input
                  value={profile}
                  onChange={(e) => edit(e.target.value)}
                  maxLength={500}
                />
              </label>
              <label>
                Current canvas interests
                <input
                  value={interest}
                  onChange={(e) => change(e.target.value)}
                  maxLength={500}
                />
              </label>
              <label>
                <input
                  type="checkbox"
                  checked={priv}
                  onChange={(e) => protect(e.target.checked)}
                />{" "}
                Private canvas · exclude from Research Atlas
              </label>
              <p>
                This setting controls local interest history. Requests you
                explicitly run still use the model.
              </p>
              <button
                className="solid"
                onClick={() => {
                  localStorage.setItem(
                    "tl.private." + project.id,
                    priv ? "1" : "0",
                  );
                  localStorage.setItem("rc.profile", profile);
                  save(
                    projects.map((t) =>
                      t.id === project.id ? { ...t, interest } : t,
                    ),
                  );
                  changeProject(project.id);
                }}
              >
                Save preferences
              </button>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
