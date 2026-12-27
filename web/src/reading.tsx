import { ArrowUpRight, ScanEye, Minimize2 } from "lucide-react";
import type { Paper } from "./research";

// Only fetch arXiv article IDs, never forward a pasted URL or its query string.
export function arxivId(value?: string) {
  return value
    ?.match(
      /^https?:\/\/(?:www\.)?arxiv\.org\/(?:pdf|abs)\/(\d{4}\.\d{4,5}(?:v\d+)?)(?:\.pdf)?\/?(?:[?#].*)?$/i,
    )?.[1]
    .toLowerCase();
}

export function arxivPDF(p: Paper) {
  const id = arxivId(p.preprint) || arxivId(p.url);
  return id && "https://arxiv.org/pdf/" + id;
}

// Reviewed author-hosted reading copies. Browser-native viewing keeps
// third-party files out of our distribution and off the application server.
const authorCopies = new Map([
  [
    "https://doi.org/10.1126/science.aao0185",
    "https://carlbergstrom.com/publications/pdfs/2018Science.pdf",
  ],
]);

export function authorPDF(p: Paper) {
  return authorCopies.get(p.url?.toLowerCase() || "");
}

export const documentKey = (p: Paper) => p.file || p.pdf || arxivPDF(p);
export const hasPDF = (p: Paper) => Boolean(documentKey(p) || authorPDF(p));
export const readingVersion = (p: Paper) =>
  p.version ||
  (authorPDF(p)
    ? "Author-hosted PDF"
    : p.file || p.pdf
      ? "Local copy"
      : arxivPDF(p)
        ? "arXiv preprint"
        : "Catalog record");

export function SourceLink({ paper: p }: { paper: Paper }) {
  const url = arxivPDF(p) || authorPDF(p) || p.preprint || p.url;
  if (!url) return null;
  return (
    <a
      className="readSource"
      href={url}
      target="_blank"
      rel="noopener noreferrer"
    >
      {arxivPDF(p) ? "arXiv" : authorPDF(p) ? "Open PDF" : "Open source"}{" "}
      <ArrowUpRight size={15} />
    </a>
  );
}

export function FocusButton({
  active = false,
  onClick,
  shortcut = false,
}: {
  active?: boolean;
  onClick: () => void;
  shortcut?: boolean;
}) {
  const label = active
    ? "Return to desk"
    : shortcut
      ? "Focus this paper"
      : "Focus reading";
  return (
    <button
      type="button"
      className="focusReading"
      title={label}
      aria-label={label}
      onClick={onClick}
    >
      {active ? <Minimize2 /> : <ScanEye />}
      {active ? "Exit focus" : "Focus"}
    </button>
  );
}
