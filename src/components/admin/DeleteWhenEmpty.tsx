"use client";

import { useState } from "react";
import { Trash2 } from "lucide-react";
import { Button } from "@/components/ui/Button";

/**
 * Remove something that should never have existed.
 *
 * NOT A DELETE BUTTON IN THE USUAL SENSE. It appears only for an
 * organisation nobody is in and nothing was posted to, or a listing no woman
 * has saved, opened or been reminded about. Anything else is a thing with
 * history, and the tool for those is Hide, which takes it off every
 * woman-facing surface and keeps the record of who did it and why.
 *
 * Where it is not available it still renders, saying what is attached and
 * why that forbids it. A button that silently is not there teaches nobody
 * anything, and the next person goes looking for a script.
 *
 * The counts here are a courtesy, not the guard. admin_delete_organisation
 * and admin_delete_listing make the same checks in the database, where a
 * wrong page cannot reach them. See migration 0030.
 */
export function DeleteWhenEmpty({
  id,
  name,
  noun,
  /** Why it cannot go. Empty means it can. */
  blockers,
  /** What goes with it. Named before asking, never discovered afterwards. */
  alsoGoes,
  instead,
  action,
  error,
}: {
  id: string;
  name: string;
  noun: string;
  blockers: { label: string; count: number }[];
  alsoGoes: { label: string; count: number }[];
  /** The sentence pointing at the right tool, when this is the wrong one. */
  instead: string;
  action: (formData: FormData) => void | Promise<void>;
  error?: string | null;
}) {
  const [confirming, setConfirming] = useState(false);

  const real = blockers.filter((b) => b.count > 0);
  const carried = alsoGoes.filter((a) => a.count > 0);

  const list = (items: { label: string; count: number }[]) =>
    items.map((i) => `${i.count} ${i.label}`).join(", ");

  return (
    <section className="flex flex-col gap-3 border-t border-hairline-soft pt-6">
      <h2 className="m-0 eyebrow text-ink-60">Remove it</h2>

      {real.length > 0 ? (
        <p className="m-0 max-w-[62ch] rounded-card shadow-hairline bg-surface p-[22px] text-[16px] leading-[1.6] text-ink-70">
          <strong className="font-semibold text-ink">
            This {noun} cannot be deleted.
          </strong>{" "}
          It has {list(real)}. {instead}
        </p>
      ) : confirming ? (
        <div className="flex flex-col items-start gap-3 rounded-card border border-red-200 bg-red-50 p-5">
          <p className="m-0 max-w-[62ch] text-[17px] leading-[1.6] text-red-700">
            Delete <strong>{name}</strong>
            {carried.length > 0 ? `, and with it ${list(carried)}` : ""}. This
            can&apos;t be undone.
          </p>
          {error ? (
            <p
              role="alert"
              className="m-0 text-[16px] font-semibold leading-[1.5] text-red-700"
            >
              {error}
            </p>
          ) : null}
          <div className="flex flex-wrap gap-3">
            <form action={action}>
              <input type="hidden" name="id" value={id} />
              <Button type="submit" variant="destructive" size="inline">
                Yes, delete it
              </Button>
            </form>
            <Button
              variant="secondary"
              size="inline"
              onClick={() => setConfirming(false)}
            >
              Keep it
            </Button>
          </div>
        </div>
      ) : (
        <>
          <p className="m-0 max-w-[62ch] text-[16px] leading-[1.6] text-ink-70">
            Nothing is attached to this {noun}, so it can be removed
            completely. Use this for duplicates, tests and spam — anything
            real should be hidden or closed instead, so it keeps its history.
          </p>
          {error ? (
            <p
              role="alert"
              className="m-0 max-w-[62ch] text-[16px] font-semibold leading-[1.5] text-red-700"
            >
              {error}
            </p>
          ) : null}
          <Button
            variant="destructive"
            size="inline"
            className="self-start"
            onClick={() => setConfirming(true)}
          >
            <Trash2 size={16} strokeWidth={2} aria-hidden="true" />
            Delete this {noun}
          </Button>
        </>
      )}
    </section>
  );
}
