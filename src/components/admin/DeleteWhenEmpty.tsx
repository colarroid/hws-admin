"use client";

import { useState } from "react";
import { Trash2 } from "lucide-react";
import { Button } from "@/components/ui/Button";

/**
 * Delete a record that has nothing attached to it.
 *
 * It appears only for an organisation nobody belongs to that has posted
 * nothing, or a listing no woman has saved, opened or been reminded about.
 * Everything else is withdrawn rather than deleted: hiding a listing takes
 * it off every woman-facing surface and keeps the record of who did it and
 * why, and declining an organisation keeps the decision on file.
 *
 * Where deleting is not available the section still appears and says what is
 * attached. A control that is silently absent explains nothing, and the next
 * person goes looking for a way round it.
 *
 * The counts shown here are not the guard. admin_delete_organisation and
 * admin_delete_listing make the same checks in the database, where a page
 * that is out of date cannot reach past them. See migration 0030.
 */

/** A count and the words for it, so nothing on screen reads "1 view(s)". */
export type Tally = { count: number; one: string; many: string };

function phrase(tallies: Tally[]) {
  const real = tallies.filter((t) => t.count > 0);
  const parts = real.map((t) => `${t.count} ${t.count === 1 ? t.one : t.many}`);

  if (parts.length === 0) return "";
  if (parts.length === 1) return parts[0];
  return `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}`;
}

export function DeleteWhenEmpty({
  id,
  name,
  noun,
  available,
  blocked,
  carried,
  instead,
  action,
  error,
}: {
  id: string;
  name: string;
  /** "listing" or "organisation", for the button and the sentences. */
  noun: string;
  /** The sentence saying why there is nothing to lose. */
  available: string;
  /** What is attached, and therefore why it cannot be deleted. */
  blocked: Tally[];
  /** What would be deleted alongside it. Named before asking, not after. */
  carried: Tally[];
  /** What to do instead, when this is the wrong tool. */
  instead: string;
  action: (formData: FormData) => void | Promise<void>;
  error?: string | null;
}) {
  const [confirming, setConfirming] = useState(false);

  const attached = phrase(blocked);
  const alongside = phrase(carried);

  const warning = error ? (
    <p
      role="alert"
      className="m-0 max-w-[62ch] text-[16px] font-semibold leading-[1.5] text-red-700"
    >
      {error}
    </p>
  ) : null;

  return (
    <section className="flex flex-col gap-3 border-t border-hairline-soft pt-6">
      <h2 className="m-0 eyebrow text-ink-60">Delete</h2>

      {attached ? (
        <p className="m-0 max-w-[62ch] rounded-card shadow-hairline bg-surface p-[22px] text-[16px] leading-[1.6] text-ink-70">
          <strong className="font-semibold text-ink">
            This {noun} cannot be deleted.
          </strong>{" "}
          It has {attached}. {instead}
        </p>
      ) : confirming ? (
        <div className="flex flex-col items-start gap-3 rounded-card border border-red-200 bg-red-50 p-5">
          <p className="m-0 max-w-[62ch] text-[17px] leading-[1.6] text-red-700">
            <strong>{name}</strong> will be deleted
            {alongside ? `, along with ${alongside}` : ""}. This cannot be
            undone.
          </p>
          {warning}
          <div className="flex flex-wrap gap-3">
            <form action={action}>
              <input type="hidden" name="id" value={id} />
              <Button type="submit" variant="destructive" size="inline">
                Delete {noun}
              </Button>
            </form>
            <Button
              variant="secondary"
              size="inline"
              onClick={() => setConfirming(false)}
            >
              Cancel
            </Button>
          </div>
        </div>
      ) : (
        <>
          <p className="m-0 max-w-[62ch] text-[16px] leading-[1.6] text-ink-70">
            {available} {instead}
          </p>
          {warning}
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
