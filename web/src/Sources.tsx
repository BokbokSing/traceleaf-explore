import { useEffect, useRef, useState } from "react";
import { X, Upload, Database, FileSpreadsheet, Check } from "lucide-react";
import { api, type Session } from "./store";
import { replayOnly, replaySite } from "./replay";
import { project, type Papers } from "./research";
import { CollectionTable } from "./publications";
import { preview, type TableSet, type Preview } from "./tables";

type Builtin = "main" | "hci";
export function Sources({
  active,
  mainLabel,
  sets,
  papers,
  initial,
  collection,
  close,
  apply,
  take,
  inspect,
}: {
  active: string;
  mainLabel: string;
  sets: TableSet[];
  papers: Papers;
  initial?: Session;
  collection: Builtin;
  close: () => void;
  apply: (id: string) => void;
  take: (ids: string[]) => void;
  inspect: (draft: Preview) => void;
}) {
  const [id, select] = useState(active),
    [index, tab] = useState(0),
    [over, hover] = useState(false);
  const [error, warn] = useState(""),
    [catalogs, set] = useState<Record<string, Session | undefined>>({});
  const input = useRef<HTMLInputElement>(null);
  const setInfo = sets.find((t) => t.id === id),
    profile = setInfo?.profiles[index],
    data = catalogs[id];
  const choose = (key: string) => {
    select(key);
    tab(0);
    warn("");
  };
  useEffect(() => {
    if (setInfo || data) return;
    let current = true;
    api<Session>(
      "session?collection=" + id + "&project=" + encodeURIComponent(project.id),
    ).then(
      (s) => {
        if (current) set((old) => ({ ...old, [id]: s }));
      },
      (e) => {
        if (current) warn(e.message);
      },
    );
    return () => {
      current = false;
    };
  }, [id, data, setInfo]);
  async function load(files: File[]) {
    if (replaySite) return warn("File imports require a private invitation.");
    if (!files.length) return;
    try {
      if (!files.every((f) => /\.(csv|tsv|json|jsonl)$/i.test(f.name)))
        throw Error("Choose CSV, TSV, JSON or JSONL files.");
      const draft = await preview(files);
      warn("");
      inspect(draft);
    } catch (e) {
      warn((e as Error).message);
    }
  }
  function entry(key: string, label: string, personal = false) {
    const Icon = personal ? FileSpreadsheet : Database;
    return (
      <button
        key={key}
        aria-pressed={id === key}
        title={label}
        onClick={() => choose(key)}
      >
        <Icon size={15} />
        <span>{label}</span>
        {active === key && (
          <i aria-label="Current dataset">
            <Check size={11} />
          </i>
        )}
      </button>
    );
  }
  return (
    <div className="shade sourceShade" onClick={close}>
      <section
        role="dialog"
        aria-label="Data sources"
        aria-modal="true"
        className={"sources sourceBrowser" + (over ? " dragging" : "")}
        onClick={(e) => e.stopPropagation()}
        onDragOver={(e) => {
          e.preventDefault();
          hover(true);
        }}
        onDragLeave={(e) => {
          if (
            !(e.relatedTarget instanceof Node) ||
            !e.currentTarget.contains(e.relatedTarget)
          )
            hover(false);
        }}
        onDrop={(e) => {
          e.preventDefault();
          hover(false);
          load(Array.from(e.dataTransfer.files));
        }}
      >
        <div className="sourceBar">
          <h2>Data sources</h2>
          <span className="spacer" />
          <input
            ref={input}
            type="file"
            hidden
            multiple
            accept=".csv,.tsv,.json,.jsonl"
            onChange={(e) => {
              load(Array.from(e.target.files || []));
              e.target.value = "";
            }}
          />
          {!replaySite && (
            <button
              className="solid"
              title="Import tables · CSV / TSV / JSON / JSONL"
              onClick={() => input.current?.click()}
            >
              <Upload /> Import
            </button>
          )}
          <button
            aria-label="Close sources"
            title="Close sources"
            onClick={close}
          >
            <X />
          </button>
        </div>
        <div className="sourceBody">
          <nav aria-label="Available datasets">
            {!!sets.length && (
              <>
                <small>My data</small>
                {sets.map((t) => entry(t.id, t.label, true))}
              </>
            )}
            <small>
              {mainLabel === "Local CSV" ? "Collections" : "Sample datasets"}
            </small>
            {entry("main", mainLabel)}
            {entry("hci", "Design fixation")}
          </nav>
          <section className="sourcePreview" key={id}>
            <h3>
              {setInfo?.label || (id === "hci" ? "Design fixation" : mainLabel)}
            </h3>
            {error && <p role="alert">{error}</p>}
            {setInfo && profile ? (
              <>
                {setInfo.profiles.length > 1 && (
                  <select
                    aria-label="Table"
                    value={index}
                    onChange={(e) => tab(+e.target.value)}
                  >
                    {setInfo.profiles.map((p, i) => (
                      <option value={i} key={i}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                )}
                <p>
                  {profile.rows.toLocaleString()} rows ·{" "}
                  {profile.columns.length} columns · {profile.duplicates}{" "}
                  duplicates
                </p>
                <div className="sourceTable">
                  <table>
                    <thead>
                      <tr>
                        {profile.columns.map((c, i) => (
                          <th key={i}>
                            {c}
                            <small>
                              {profile.types[i]} · {profile.missing[i]} blank
                            </small>
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {profile.sample.map((r, i) => (
                        <tr key={i}>
                          {r.map((v, k) => (
                            <td key={k}>{v || "—"}</td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {!profile.sample.length && (
                  <p>Only the column profile is stored in this browser.</p>
                )}
              </>
            ) : data ? (
              <>
                {data.custom_data && id === "main" ? (
                  <p>
                    Analysis uses the local CSV files below. The bookshelf is
                    separate.
                  </p>
                ) : (
                  <CollectionTable
                    rows={Object.values(papers).filter(
                      (p) => p.collection === id && !p.seed,
                    )}
                    take={take}
                  />
                )}
                <details>
                  <summary>Source &amp; methodology</summary>
                  <p>{data.catalog.source.source}</p>
                  <p>{data.catalog.source.population}</p>
                </details>
                <details open={data.custom_data && id === "main"}>
                  <summary>
                    {Object.keys(data.catalog.files).length}{" "}
                    {Object.keys(data.catalog.files).length === 1
                      ? "table"
                      : "tables"}
                  </summary>
                  {Object.entries(data.catalog.files).map(([name, f]) => (
                    <div className="sourceFile" key={name}>
                      <strong>{name}</strong> · {f.rows.toLocaleString()} rows
                      <p>{f.columns.join(" · ")}</p>
                    </div>
                  ))}
                </details>
              </>
            ) : (
              !error && <p role="status">Loading…</p>
            )}
          </section>
        </div>
        <div className="sourceBar sourceFoot">
          {replayOnly(initial) ? (
            <small>
              {replaySite
                ? "Recorded analyses only"
                : "Live analysis is off. Imported tables stay on the host."}
            </small>
          ) : (
            <details>
              <summary>Data use &amp; cost</summary>
              <p>
                Queries, data excerpts and figure checks use the OpenAI API.{" "}
                {initial &&
                  "Estimated spend including reservations · $" +
                    initial.spent.toFixed(3) +
                    " of $" +
                    initial.cap}
              </p>
            </details>
          )}
          <span className="spacer" />
          <button onClick={close}>Cancel</button>
          <button
            className="solid"
            disabled={!data && !setInfo}
            onClick={() => apply(id)}
          >
            Use dataset
          </button>
        </div>
      </section>
    </div>
  );
}
