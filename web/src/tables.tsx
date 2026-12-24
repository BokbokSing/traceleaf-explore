import { useState } from "react";
import { csvParseRows, tsvParseRows } from "d3-dsv";
import { Database, X, ArrowRight } from "lucide-react";
import { api } from "./store";
import { project } from "./research";
export type TableProfile = {
  name: string;
  columns: string[];
  rows: number;
  missing: number[];
  types: string[];
  duplicates: number;
  sample: string[][];
};
export type TableSet = { id: string; label: string; profiles: TableProfile[] };
export type Preview = {
  files: { name: string; text: string }[];
  profiles: TableProfile[];
};
function profile(name: string, text: string): TableProfile {
  let rows: string[][], cols: string[];
  if (/\.jsonl?$/i.test(name)) {
    const data = /\.jsonl$/i.test(name)
      ? text
          .trim()
          .split(/\r?\n/)
          .filter((s) => s.trim())
          .map((l) => JSON.parse(l))
      : JSON.parse(text);
    if (
      !Array.isArray(data) ||
      !data.length ||
      data.some(
        (r) =>
          !r ||
          typeof r !== "object" ||
          Array.isArray(r) ||
          Object.values(r).some((v) => v != null && typeof v === "object"),
      )
    )
      throw Error("Use an array of flat records or one JSON record per line.");
    cols = [...new Set<string>(data.flatMap((r) => Object.keys(r)))];
    if (cols.length > 120 || cols.length * data.length > 1e6)
      throw Error("Use a smaller table.");
    rows = data.map((r) =>
      cols.map((c) => (Object.hasOwn(r, c) ? String(r[c] ?? "") : "")),
    );
  } else {
    const input = /\.tsv$/i.test(name)
      ? tsvParseRows(text)
      : csvParseRows(text);
    cols = input.shift() || [];
    rows = input.filter((r) => r.length !== 1 || r[0] !== "");
  }
  if (
    !cols.length ||
    cols.length > 120 ||
    cols.some((c) => !c.trim()) ||
    new Set(cols.map((c) => c.trim().toLowerCase())).size !== cols.length
  )
    throw Error("Use distinct column names and up to 120 columns.");
  if (
    !rows.length ||
    rows.length > 100000 ||
    rows.length * cols.length > 1e6 ||
    rows.some((r) => r.length !== cols.length)
  )
    throw Error("Check row widths. Limit 100,000 rows and one million cells.");
  const missing = cols.map(() => 0),
    types = cols.map(() => "number");
  for (const r of rows)
    r.forEach((v, j) => {
      if (!v.trim()) missing[j]++;
      else if (!Number.isFinite(Number(v))) types[j] = "text";
    });
  return {
    name,
    columns: cols,
    rows: rows.length,
    missing,
    types,
    duplicates: rows.length - new Set(rows.map((r) => JSON.stringify(r))).size,
    sample: rows.slice(0, 4).map((r) => r.map((c) => c.slice(0, 80))),
  };
}
export async function preview(files: File[]): Promise<Preview> {
  if (files.length > 8 || files.reduce((a, f) => a + f.size, 0) > 5e6)
    throw Error("Select up to 8 tables, 5 MB total.");
  const data = await Promise.all(
    files.map(async (f) => ({
      name: f.name,
      text: new TextDecoder("utf-8", { fatal: true }).decode(
        await f.arrayBuffer(),
      ),
    })),
  );
  return { files: data, profiles: data.map((f) => profile(f.name, f.text)) };
}
export function Tables({
  draft,
  close,
  use,
}: {
  draft: Preview;
  close: () => void;
  use: (t: TableSet) => void;
}) {
  const [index, select] = useState(0),
    [message, set] = useState(""),
    [saving, busy] = useState(false);
  const t = draft.profiles[index];
  async function submit() {
    busy(true);
    try {
      const data = await api<{ id: string; label: string }>("datasets", {
        project: project.id,
        files: draft.files,
      });
      use({
        id: data.id,
        label: data.label,
        profiles: draft.profiles.map((p) => ({ ...p, sample: [] })),
      });
    } catch (e) {
      set(String(e));
      busy(false);
    }
  }
  return (
    <div className="shade">
      <section className="sheet sources tablesDialog">
        <div className="sidehead">
          <Database />
          <b>Table inspection</b>
          <button title="Cancel import" onClick={close}>
            <X />
          </button>
        </div>
        <div className="tabs">
          {draft.profiles.map((p, i) => (
            <button
              key={i}
              className={index === i ? "active" : ""}
              onClick={() => select(i)}
            >
              {p.name}
            </button>
          ))}
        </div>
        <h2>
          {t.rows.toLocaleString()} rows · {t.columns.length} fields
        </h2>
        <p>
          {t.missing.reduce((a, b) => a + b, 0)} blank cells · {t.duplicates}{" "}
          duplicate rows · First {t.sample.length} records
        </p>
        <div className="sampleGrid">
          <table>
            <thead>
              <tr>
                {t.columns.map((c, i) => (
                  <th key={i}>
                    {c}
                    <small>
                      {t.types[i]} · {t.missing[i]} blank
                    </small>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {t.sample.map((r, i) => (
                <tr key={i}>
                  {r.map((c, j) => (
                    <td key={j}>{c || "—"}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p>
          Previewed in this browser. Adding these tables saves normalized CSV
          copies to this canvas on the server. No model is called. Use only data
          you have permission to share.
        </p>
        {message && <p role="alert">{message}</p>}
        <button className="solid" disabled={saving} onClick={submit}>
          Add{" "}
          {draft.files.length === 1 ? "table" : draft.files.length + " tables"}{" "}
          to canvas <ArrowRight />
        </button>
      </section>
    </div>
  );
}
export function DatasetCard({
  data,
  playback,
  ask,
}: {
  data: TableSet;
  playback: boolean;
  ask: (profile: boolean) => void;
}) {
  return (
    <section className="dataSlip">
      <small>
        <Database size={15} /> Imported data · {data.profiles.length} table
        {data.profiles.length === 1 ? "" : "s"}
      </small>
      <strong title={data.label}>{data.label}</strong>
      <div>
        {data.profiles.map((p, i) => (
          <p key={i} title={p.columns.join(", ")}>
            <b>
              {p.rows.toLocaleString()} rows × {p.columns.length}
            </b>
            　{p.columns.join(" · ")}
          </p>
        ))}
      </div>
      {!playback && (
        <div>
          <button onClick={() => ask(true)}>Understand my data</button>
          <button className="solid" onClick={() => ask(false)}>
            Ask Agent
          </button>
        </div>
      )}
    </section>
  );
}
