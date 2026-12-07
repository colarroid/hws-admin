"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { requireAdmin } from "@/lib/data/admin";
import { getOrganisation } from "@/lib/data/organisations";
import { getOrganisationEmails } from "@/lib/data/moderation";
import { sendEmail } from "@/lib/email";
import { portalLink } from "@/lib/portal";
import { verified, moreEvidence, rejected } from "@/emails/verification-decision";

const LIST = "/organisations";

function text(formData: FormData, key: string) {
  return String(formData.get(key) ?? "").trim();
}

/**
 * Turn a provider failure into something an admin can act on.
 *
 * A 403 from Resend is nearly always an unverified sending domain, and while
 * it is unverified the only address it will deliver to is the account
 * owner. That reads from here like a bad recipient, which sends the admin
 * off to check a perfectly good address.
 */
function describeSendFailure(raw: string | undefined): string {
  const detail = raw ?? "";

  if (detail.includes("RESEND_API_KEY") || detail.includes("EMAIL_FROM"))
    return "RESEND_API_KEY and EMAIL_FROM are not set on this deployment, so no email can be sent from here at all";
  if (detail.includes("reserved address"))
    return "their address is on a reserved testing domain and cannot receive email";
  if (detail.includes("403"))
    return "our email provider refused it, which usually means the sending domain is not verified yet";
  if (detail.includes("429")) return "we are being rate limited by the email provider";
  if (detail.includes("422")) return "the email provider would not accept their address";

  return detail || "no reason came back";
}

/**
 * Same rule as the review queue: the decision stands even if the email does
 * not. What changed is that a failure now says why.
 *
 * It used to return a bare false and swallow the reason in a catch, so a
 * decision that never reached anyone looked the same as one that did, and the
 * cause was not recorded anywhere. An organisation waiting on an instruction
 * it was never sent is the worst version of this screen.
 */
async function notify(
  organisationId: string,
  message: { subject: string; html: string; text: string },
): Promise<{ ok: boolean; reason?: string }> {
  try {
    const addresses = await getOrganisationEmails(organisationId);

    if (addresses.length === 0) {
      return { ok: false, reason: "That organisation has no member we can email." };
    }

    let delivered = false;
    let lastError: string | undefined;

    for (const address of addresses) {
      const result = await sendEmail({ to: address, ...message });
      if (result.ok) delivered = true;
      else lastError = result.error;
    }

    if (delivered) return { ok: true };

    console.error("verification decision email failed", lastError);
    return { ok: false, reason: describeSendFailure(lastError) };
  } catch (thrown) {
    const reason = thrown instanceof Error ? thrown.message : String(thrown);
    console.error("verification decision email threw", thrown);
    return { ok: false, reason };
  }
}

/**
 * Verify an organisation.
 *
 * This is the single act the whole trust model rests on. Everything a woman
 * sees carries a verified stamp, and the stamp means one person checked this
 * organisation is real against a public register.
 *
 * It does not publish their listings. Those still go through review, because
 * a real organisation can still write a listing with a date that has passed.
 */
export async function markVerified(formData: FormData) {
  const admin = await requireAdmin();
  const id = text(formData, "id");

  const organisation = await getOrganisation(id);
  if (!organisation) redirect(LIST);

  const supabase = await createClient();
  const { error } = await supabase
    .from("organisations")
    .update({
      status: "verified",
      verified_at: new Date().toISOString(),
      verified_by: admin.id,
      review_note: null,
    })
    .eq("id", id);

  if (error) redirect(`${LIST}/${id}?error=${encodeURIComponent(error.message)}`);

  // A missing portal URL would put a relative path in the button, which is
  // not a link at all once it is in an inbox. Reported as a failure to tell
  // them rather than sent looking finished. The decision already stands.
  const link = portalLink("/dashboard");
  const told = link
    ? await notify(id, verified(organisation.name, link))
    : {
        ok: false,
        reason:
          "ORG_PORTAL_URL is not set, so the email would have carried a button that goes nowhere.",
      };

  revalidatePath(LIST);
  redirect(
    told.ok
      ? LIST
      : `${LIST}?notified=failed&why=${encodeURIComponent(told.reason ?? "")}`,
  );
}

/**
 * Ask for something more.
 *
 * Not a rejection. A legitimate organisation with a scrappy paper trail is
 * exactly who this state exists for, and their drafts stay untouched.
 */
export async function askForEvidence(formData: FormData) {
  const admin = await requireAdmin();
  const id = text(formData, "id");
  const note = text(formData, "note");

  if (!note) redirect(`${LIST}/${id}?error=note`);

  const organisation = await getOrganisation(id);
  if (!organisation) redirect(LIST);

  const supabase = await createClient();
  const { error } = await supabase
    .from("organisations")
    .update({
      status: "more_evidence",
      review_note: note,
      verified_by: admin.id,
    })
    .eq("id", id);

  if (error) redirect(`${LIST}/${id}?error=${encodeURIComponent(error.message)}`);

  const link = portalLink("/dashboard");
  const told = link
    ? await notify(id, moreEvidence(organisation.name, note, link))
    : {
        ok: false,
        reason:
          "ORG_PORTAL_URL is not set, so the email would have carried a button that goes nowhere.",
      };

  revalidatePath(LIST);
  redirect(
    told.ok
      ? LIST
      : `${LIST}?notified=failed&why=${encodeURIComponent(told.reason ?? "")}`,
  );
}

/**
 * Decline, for now.
 *
 * The note is required and is sent word for word. A refusal with no reason
 * gives an organisation nothing to act on, and this is reversible: the state
 * can be changed later if something changes.
 */
export async function markRejected(formData: FormData) {
  const admin = await requireAdmin();
  const id = text(formData, "id");
  const note = text(formData, "note");

  if (!note) redirect(`${LIST}/${id}?error=note`);

  const organisation = await getOrganisation(id);
  if (!organisation) redirect(LIST);

  const supabase = await createClient();
  const { error } = await supabase
    .from("organisations")
    .update({
      status: "rejected",
      review_note: note,
      verified_by: admin.id,
      verified_at: null,
    })
    .eq("id", id);

  if (error) redirect(`${LIST}/${id}?error=${encodeURIComponent(error.message)}`);

  const link = portalLink("/dashboard");
  const told = link
    ? await notify(id, rejected(organisation.name, note, link))
    : {
        ok: false,
        reason:
          "ORG_PORTAL_URL is not set, so the email would have carried a button that goes nowhere.",
      };

  revalidatePath(LIST);
  redirect(
    told.ok
      ? LIST
      : `${LIST}?notified=failed&why=${encodeURIComponent(told.reason ?? "")}`,
  );
}

/**
 * Remove an organisation nobody is in and nothing was posted to.
 *
 * The case this exists for: a duplicate that reached verified and spent nine
 * days on the women's site beside the real one, because taking it off meant
 * somebody running a script against production with the service role key.
 *
 * The rule is not enforced here. admin_delete_organisation refuses anything
 * with a member or a listing, in the database, where a wrong page cannot
 * reach past it. This function's job is to call it and to turn its refusals
 * into sentences, because the screen should never have offered the button if
 * either of them fires.
 */
export async function deleteOrganisation(formData: FormData) {
  await requireAdmin();
  const id = text(formData, "id");
  if (!id) redirect(LIST);

  const supabase = await createClient();
  const { error } = await supabase.rpc("admin_delete_organisation", {
    p_id: id,
  });

  if (error) {
    const why =
      error.code === "P0001"
        ? "Somebody joined it or posted to it while this page was open, so it was left alone."
        : error.code === "P0002"
          ? "It is already gone."
          : error.code === "42501"
            ? "That account is not an admin."
            : "It could not be deleted just then.";
    // Its own parameter, not `error`: that one is read by VerificationForm,
    // and a delete that failed would surface as a verification problem.
    redirect(`${LIST}/${id}?removeError=${encodeURIComponent(why)}`);
  }

  revalidatePath(LIST);
  redirect(`${LIST}?removed=1`);
}
