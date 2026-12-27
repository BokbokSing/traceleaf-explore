import { memo } from "react";
import { ArrowUpRight } from "lucide-react";
import type { Paper } from "./research";

// Editorial copy for the two curated issues. These notes refer to the linked
// manuscripts. They are not abstracts, generated analysis or source figures.
type Note = { lead: string; accent: string; text: string; motif: number };
const notes: Record<string, Note | undefined> = {
  W2913773162: {
    lead: "The size of a",
    accent: "team",
    text: "Small teams drew on older ideas more often. Larger teams tended to build on recent, popular work.",
    motif: 0,
  },
  W4313545395: {
    lead: "A narrowing",
    accent: "horizon",
    text: "Across six decades of papers and patents, the authors link declining disruption to a narrower range of ideas drawn from earlier work.",
    motif: 1,
  },
  W4226148732: {
    lead: "Who takes the",
    accent: "lead?",
    text: "The authors estimated the share of team members in leadership roles. Flatter teams tended to produce more novel work.",
    motif: 2,
  },
  W4389132405: {
    lead: "Working at a",
    accent: "distance",
    text: "Collaborators in different cities were more likely to share technical tasks than to develop ideas or design studies together.",
    motif: 3,
  },
  "A2403.11164": {
    lead: "The pull of an",
    accent: "example",
    text: "In a study of 60 people, participants using an AI image generator stayed closer to the initial example and produced fewer ideas.",
    motif: 4,
  },
  "A2502.05870": {
    lead: "When models",
    accent: "repeat",
    text: "Can a generator get stuck on an idea? The authors examine how design fixation appears in generated text and images.",
    motif: 5,
  },
  "A2108.06451": {
    lead: "Beyond the",
    accent: "first sketch",
    text: "Fifteen visualization practitioners describe what makes them commit to one design too soon and what helps them see alternatives.",
    motif: 6,
  },
  "A2406.11125": {
    lead: "A voice of",
    accent: "dissent",
    text: "The authors propose a conversational agent that questions a group’s favorite idea. When it speaks up could matter as much as what it says.",
    motif: 7,
  },
  "A2001.02746": {
    lead: "Unexpected",
    accent: "connections",
    text: "Spinneret follows paths through a knowledge graph to suggest distant associations. Participants used those prompts to build more varied mind maps.",
    motif: 8,
  },
};

export function readingNote(p: Paper) {
  return Object.hasOwn(notes, p.id) ? notes[p.id] : undefined;
}

// Original line art, with no external assets or data encodings. Personal
// editions get a stable variation from the catalog ID, even when offline.
const Illustration = memo(function Illustration({
  id,
  small = false,
}: {
  id: string;
  small?: boolean;
}) {
  const seed = Array.from(id).reduce(
    (n, c) => (31 * n + c.charCodeAt(0)) >>> 0,
    0,
  );
  const kind =
    (Object.hasOwn(notes, id) ? notes[id]?.motif : undefined) ?? seed % 9;
  const steps = small ? 12 : 40;
  const tilt = (seed % 31) - 15;
  return (
    <svg
      className="noteArt"
      viewBox="-160 -99 320 198"
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      strokeWidth={small ? 3 : 1.1}
    >
      {Array.from({ length: steps }, (_, i) => {
        const t = i / (steps - 1);
        switch (kind) {
          case 0:
          case 3:
          case 7: {
            const x = (t - 0.5) * 156,
              a = kind === 3 ? 2 * t * Math.PI : Math.PI * t;
            return (
              <ellipse
                key={i}
                cx={x}
                cy={25 * Math.sin(a + kind)}
                rx={kind === 7 ? 40 + t * 28 : 56}
                ry={kind === 0 ? 36 + 32 * t : 65}
                transform={`scale(.89) rotate(${tilt + 60 * Math.cos(a)} ${x} 0)`}
              />
            );
          }
          case 1:
          case 5:
          case 8: {
            const y = 122 * t - 61,
              f = kind === 5 ? t : 1 - t;
            return (
              <path
                key={i}
                transform={`scale(.95 .71) translate(0 23) rotate(${tilt * 0.5})`}
                d={`M-149 ${y * 0.75} C-65 ${y - 158 * f} -62 ${y + 150 * f} 0 ${y * (kind === 8 ? -1 : 0.63)} S88 ${y - 170 * (1 - f)} 149 ${y * 0.7}`}
              />
            );
          }
          default: {
            const side = 128 - t * (kind === 6 ? 91 : 48);
            const x =
              (t - 0.5) * (kind === 2 ? 72 : 140) + (kind === 6 ? 20 : 0);
            return (
              <rect
                key={i}
                width={side}
                height={side}
                x={-side / 2}
                y={-side / 2}
                rx={kind === 4 ? 23 : 1}
                transform={`translate(${x} ${kind === 2 ? 86 * t - 42 : 0}) rotate(${tilt + (kind === 2 ? 70 : 148) * t}) scale(1 ${kind === 2 ? 0.49 : 1})`}
              />
            );
          }
        }
      })}
    </svg>
  );
});

export function EditorialCover({
  paper: p,
  spread,
}: {
  paper: Paper;
  spread: boolean;
}) {
  const note = readingNote(p);
  if (!spread)
    return (
      <span className="paper-thumb noteThumb" aria-hidden="true">
        <Illustration id={p.id} small />
        <small>{p.year || "↗"}</small>
      </span>
    );
  return (
    <span className="notePage">
      <strong>
        {note ? (
          <>
            {note.lead}
            <br />
            <mark>{note.accent}</mark>
          </>
        ) : (
          <mark>{p.year || p.field || "Reading notes"}</mark>
        )}
      </strong>
      <Illustration id={p.id} />
      <span className="noteText">
        {note?.text ||
          p.note ||
          p.topic ||
          p.by.join(", ") ||
          p.field ||
          p.title}
      </span>
    </span>
  );
}

export function SourceLink({ paper: p }: { paper: Paper }) {
  const match = p.preprint?.match(
    /^https:\/\/arxiv\.org\/abs\/(\d{4}\.\d{4,5}(?:v\d+)?)$/,
  );
  const url = match ? "https://arxiv.org/pdf/" + match[1] : p.preprint || p.url;
  if (!url) return null;
  return (
    <a
      className="readSource"
      href={url}
      target="_blank"
      rel="noopener noreferrer"
    >
      {match ? "Read preprint" : "Open source"} <ArrowUpRight size={15} />
    </a>
  );
}
