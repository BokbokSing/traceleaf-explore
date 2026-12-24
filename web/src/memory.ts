import { read, project, uuid } from "./research";
export type Footprint = {
  id: string;
  when: string;
  project: string;
  kind: "Paper" | "Question" | "Link" | "Topic" | "File";
  label: string;
  tags: string[];
};
export const memoryKey = "tl.footprints.v1";
export const isPrivate = (id: string) =>
  localStorage.getItem("tl.private." + id) === "1";
export const logging = () =>
  localStorage.getItem("tl.log") === "yes" && !isPrivate(project.id);
const skip = new Set(
  "your from which what there many mean data other file more over these this visual give compare about into that each their using years year paper papers articles does show interactive between explain different article should would with when work have some first among through only where than then under across list group local www https html research team_size".split(
    " ",
  ),
);
export function tokens(label: string) {
  const parts =
    label
      .normalize("NFKC")
      .toLowerCase()
      .match(/[a-z][a-z-]{2,}|[\u3400-\u9fff]{2,15}/g) || [];
  return [
    ...new Set(parts.filter((w) => !skip.has(w) && w.length <= 22)),
  ].slice(0, 10);
}
export function record(kind: Footprint["kind"], value: string) {
  if (!logging() || !value.trim()) return;
  try {
    const label = value.split(/[?#]/)[0].slice(0, 180);
    const prev = read<Footprint[]>(memoryKey, []);
    const entry = {
      kind,
      id: uuid(),
      when: new Date().toISOString(),
      project: project.id,
      label,
      tags: tokens(label),
    };
    if (
      prev[0]?.label === label &&
      prev[0]?.project === project.id &&
      prev[0]?.kind === kind
    )
      return;
    localStorage.setItem(
      memoryKey,
      JSON.stringify([entry, ...prev].slice(0, 400)),
    );
  } catch {
    /* Do not block a completed analysis when browser storage is full. */
  }
}
