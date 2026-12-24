import { useState, useRef } from "react";
import { Bookmark, Library, Plus, Search, BookPlus } from "lucide-react";
import { carried, Cover, dragPapers } from "./publications";
import { Thumb } from "./reader";
import {
  caption,
  project,
  recommend,
  relevance,
  uuid,
  type Issue,
  type Papers,
} from "./research";
export type Groups = Record<string, string[]>;
type ShelfProps = {
  papers: Papers;
  all: Issue[];
  take: (ids: string[]) => void;
  show: (i: Issue) => void;
  save: (ids: string[]) => void;
  groups: Groups;
  group: string;
  change: (k: string) => void;
  create: (i: Issue) => void;
  children: (filter: string) => React.ReactNode;
};
export function Shelf({
  papers,
  all,
  take,
  show,
  save,
  groups,
  group,
  change,
  create,
  children,
}: ShelfProps) {
  const [q, search] = useState(""),
    [tab, switchTo] = useState("Today"),
    [adding, edit] = useState(false),
    [topic, write] = useState(
      project.interest || localStorage.getItem("rc.profile") || "",
    ),
    [distance, slide] = useState(30);
  const rail = useRef<HTMLDivElement>(null);
  const term = q.trim().toLowerCase();
  const ids = groups[group] || [];
  const list = Object.values(papers)
    .filter((p) => tab !== "Saved" || ids.includes(p.id))
    .filter((p) =>
      (p.title + " " + caption(p) + " " + p.id + " " + p.url)
        .toLowerCase()
        .includes(term),
    )
    .sort((a, b) => Number(!!(b.pdf || b.file)) - Number(!!(a.pdf || a.file)));
  function generate() {
    const pool = Object.values(papers).filter(
      (p) => p.collection !== "personal" || ids.includes(p.id),
    );
    const ranked = recommend(pool, topic, distance);
    const count = pool.filter((p) => relevance(p, topic).length > 0).length;
    create({
      id: uuid(),
      title: topic.trim(),
      tag: "Special edition",
      intro: count
        ? count +
          " records have shared terms. Selection also considers variety across fields."
        : "No matching terms. Explore a selection of featured papers and other fields.",
      papers: ranked,
      date: new Date().toLocaleDateString("en-GB"),
      kind: "local",
      distance,
      hue: "#344764",
    });
    edit(false);
  }
  return (
    <div
      className="shelf"
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        const data = carried(e, papers);
        if (data?.ids.length) {
          save(data.ids);
          switchTo("Saved");
        }
      }}
    >
      <div className="sidehead">
        <b>
          <Library />
          Bookshelf
        </b>
        <button
          title="Create a topic edition"
          aria-label="Create a topic edition"
          onClick={() => edit(!adding)}
        >
          <BookPlus />
        </button>
      </div>

      <label className="search">
        <Search />
        <input
          placeholder="Search the library"
          value={q}
          onChange={(e) => search(e.target.value)}
        />
      </label>
      <div className="tabs">
        {["Today", "Papers", "Saved", "Analyses"].map((n) => (
          <button
            key={n}
            className={tab === n ? "active" : ""}
            onClick={() => {
              switchTo(n);
              search("");
            }}
          >
            {n}
          </button>
        ))}
      </div>
      <div className="scroll">
        {adding && (
          <section
            className="compose"
            onKeyDown={(e) => {
              if (e.key === "Escape") edit(false);
            }}
          >
            <b>Create a topic edition</b>
            <small>Choose a topic to collect papers from your library.</small>
            <input
              value={topic}
              placeholder="Research topic"
              maxLength={60}
              onChange={(e) => write(e.target.value)}
            />
            <small>
              Focused<span>Exploratory</span>
            </small>
            <input
              type="range"
              aria-label="Exploration distance"
              value={distance}
              onChange={(e) => slide(+e.target.value)}
            />
            <button
              className="solid"
              disabled={!topic.trim() || !Object.keys(papers).length}
              onClick={generate}
            >
              Curate locally
            </button>
          </section>
        )}
        {tab === "Today" && (
          <>
            <div className="issueNav">
              <b>EDITIONS</b>
              <div className="spacer" />
              {[-1, 1].map((dir) => (
                <button
                  key={dir}
                  title={dir > 0 ? "Next edition" : "Previous edition"}
                  onClick={() =>
                    rail.current?.scrollBy({
                      left: dir * rail.current.clientWidth,
                      behavior: "smooth",
                    })
                  }
                >
                  {dir > 0 ? "›" : "‹"}
                </button>
              ))}
            </div>
            <div className="editions" ref={rail}>
              {all
                .filter((i) => i.title.toLowerCase().includes(term))
                .map((i) => (
                  <button
                    className="edition"
                    title={i.title}
                    key={i.id}
                    draggable
                    onDragStart={(e) =>
                      e.dataTransfer.setData("application/x-issue", i.id)
                    }
                    onClick={() => show(i)}
                  >
                    <Cover issue={i} />
                  </button>
                ))}
            </div>
            {list.some((p) => p.pdf || p.file) && (
              <div className="label">Reading copies</div>
            )}
            {list
              .filter((p) => p.pdf || p.file)
              .slice(0, 6)
              .map((p) => (
                <div className="shelfPaper" key={p.id}>
                  <button
                    draggable
                    onDragStart={dragPapers([p.id])}
                    title={p.title}
                    onClick={() => take([p.id])}
                  >
                    <Thumb paper={p} />
                    <span className="paperMeta">
                      <b>{p.title}</b>
                      <small>
                        {[p.by[0], p.year].filter(Boolean).join(" · ") ||
                          "Imported PDF"}
                      </small>
                    </span>
                  </button>
                </div>
              ))}
            <div className="label">Saved analyses</div>
            {children(q)}
          </>
        )}
        {tab === "Analyses" && children(q)}
        {tab === "Saved" && (
          <div className="groups">
            <div>
              <select
                aria-label="Collection"
                value={group}
                onChange={(e) => change(e.target.value)}
              >
                {Object.keys(groups).map((k) => (
                  <option key={k}>{k}</option>
                ))}
              </select>
              <button
                title="New collection"
                onClick={() => {
                  const n = window
                    .prompt("Name this collection")
                    ?.trim()
                    .slice(0, 60);
                  if (n && !Object.hasOwn(Object.prototype, n)) change(n);
                }}
              >
                <Plus />
              </button>
            </div>
            {ids.length ? (
              <button
                draggable
                onDragStart={dragPapers(ids)}
                className="solid"
                onClick={() => take(ids)}
              >
                Take {ids.length} {ids.length > 1 ? "papers" : "paper"}
              </button>
            ) : (
              <p>Drag papers here or use the bookmark on a card.</p>
            )}
          </div>
        )}
        {tab !== "Analyses" && (tab !== "Today" || term) && (
          <>
            <div className="label">{list.length} papers</div>
            {list.map((p) => (
              <div className="shelfPaper" key={p.id}>
                <button
                  draggable
                  onDragStart={dragPapers([p.id])}
                  title={p.title}
                  onClick={() => take([p.id])}
                >
                  <Thumb paper={p} />
                  <span>{p.title}</span>
                </button>
                {tab !== "Saved" && (
                  <button title="Save paper" onClick={() => save([p.id])}>
                    <Bookmark
                      fill={ids.includes(p.id) ? "currentColor" : "none"}
                    />
                  </button>
                )}
              </div>
            ))}
          </>
        )}
      </div>
    </div>
  );
}
