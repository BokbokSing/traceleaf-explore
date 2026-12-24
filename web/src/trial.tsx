import { useEffect, useRef, useState } from "react";
import type { Session } from "./store";
import { replayNotice, replayOnly, replaySite } from "./replay";

export function trialBlock(session?: Session) {
  if (replaySite) return replayNotice;
  if (!session?.visitor_until) return "";
  if (Date.now() >= session.visitor_until * 1000)
    return "This invitation has expired. Contact the host for access.";
  if (!session.live)
    return "Live analysis is off. You can explore recorded results.";
  if (session.spent >= session.cap)
    return "Trial budget used. You can still explore recorded results.";
  return "";
}

export function Allowance({ session }: { session: Session }) {
  const left = Math.max(0, session.cap - session.spent);
  const expires =
    session.visitor_until &&
    new Date(session.visitor_until * 1000).toLocaleString(undefined, {
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
      timeZoneName: "short",
    });
  return (
    <small className="trialAllowance">
      {session.live && (
        <>
          Est. {left > 0 && left < 0.01 ? "<$0.01" : "$" + left.toFixed(2)} left
          of {"$" + session.cap.toFixed(2)} ·{" "}
        </>
      )}
      {expires && <>Access until {expires}</>}
    </small>
  );
}

export type ConfirmShare = (
  kind: "read" | "guide",
  question: string,
  scope: string,
) => Promise<boolean>;

// Secondary actions can be opened over a paper or the Atlas. A native dialog
// keeps keyboard focus on the consent step even inside the zoomed canvas.
export function useShareReview(
  session: Session | undefined,
  refresh: () => void,
) {
  const [pending, set] = useState<{
    kind: "read" | "guide";
    question: string;
    scope: string;
    resolve: (ok: boolean) => void;
  }>();
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (pending) {
      dialog.current?.showModal();
      refresh();
    }
  }, [pending]);

  const confirm: ConfirmShare = async (kind, question, scope) => {
    if (!session || replayOnly(session)) return false;
    if (!session.visitor_until) return true;
    return new Promise((resolve) => set({ kind, question, scope, resolve }));
  };
  function finish(ok: boolean) {
    pending?.resolve(ok);
    dialog.current?.close();
    set(undefined);
  }
  const view = pending && session && (
    <dialog
      ref={dialog}
      className="trialDialog"
      aria-labelledby="shareTitle"
      onCancel={(e) => {
        e.preventDefault();
        finish(false);
      }}
      onKeyDown={(e) => e.stopPropagation()}
    >
      <strong id="shareTitle">
        {pending.kind === "read" ? "Ask about this page" : "Ask research guide"}
      </strong>
      <p>{pending.question}</p>
      <p>OpenAI receives your question and {pending.scope}.</p>
      <p>Estimated limit · {pending.kind === "read" ? "$0.50" : "$0.20"}</p>
      <Allowance session={session} />
      {trialBlock(session) && <p role="status">{trialBlock(session)}</p>}
      <div>
        <button type="button" onClick={() => finish(false)}>
          Cancel
        </button>
        <button
          type="button"
          className="solid"
          disabled={!!trialBlock(session)}
          onClick={() => finish(true)}
        >
          Ask once
        </button>
      </div>
    </dialog>
  );
  return { confirm, view };
}
