import type { Metadata } from "next";
import Link from "next/link";
import { Page } from "@/components/ui/Page";
import { requireAdmin } from "@/lib/data/admin";
import {
  RANGES,
  getAnalytics,
  rangeFor,
  type Analytics,
  type Bucket,
} from "@/lib/data/analytics";

export const metadata: Metadata = { title: "Reach" };

const PILL =
  "inline-flex min-h-[44px] items-center rounded-full px-[18px] py-[10px] text-[15px] no-underline";

/** Solution views are ink, organisation views are gold, everywhere on the page. */
const SOLUTION = "bg-ink";
const ORGANISATION = "bg-gold-500";

const whole = new Intl.NumberFormat("en-GB");

/**
 * Reach.
 *
 * The one screen that can see the whole platform at once, answering the two
 * questions HWS gets asked and could not previously answer from inside the
 * tool: are women finding the solutions posted here, and are they finding
 * the organisations behind them.
 *
 * ONE WINDOW, EVERYWHERE. The range pills drive the cards, the chart and
 * both tables together. A screen where the headline says "this month" and
 * the table underneath says "all time" is a screen somebody will eventually
 * read a figure off and put in a funding report, having only looked at one
 * of the two labels.
 *
 * WHAT IS DELIBERATELY ABSENT. No per-woman anything: not a unique visitor,
 * not a session, not a journey. The event tables hold an id, a kind and a
 * date and nothing else, which is a decision from 0001 about what a platform
 * for women in difficulty should know about them. So these are counts of
 * events, said in those words at the bottom of the page, because "views" and
 * "women reached" are different numbers and only one of them is on screen.
 */
export default async function AnalyticsPage({
  searchParams,
}: {
  searchParams: Promise<{ range?: string }>;
}) {
  await requireAdmin();

  const { range: rawRange } = await searchParams;
  const range = rangeFor(rawRange);
  const data = await getAnalytics(range.value);

  const nothingEver = data.firstDay === null;

  return (
    <Page width={880} top={56} gap={26}>
      <div className="flex flex-col gap-[10px]">
        <h1 className="m-0 font-display text-[32px] font-normal leading-[1.1] tracking-[-0.01em] sm:text-[42px]">
          Reach
        </h1>
        <p className="m-0 max-w-[62ch] text-[17px] leading-[1.55] text-ink-70">
          How often solutions and organisation pages were opened on the
          women&apos;s site. Everything on this screen covers the window you
          pick.
        </p>
      </div>

      <nav aria-label="Time range" className="flex flex-wrap gap-[10px]">
        {RANGES.map((option) => {
          const active = option.value === range.value;
          return (
            <Link
              key={option.value}
              href={`/analytics?range=${option.value}`}
              aria-current={active ? "page" : undefined}
              className={[
                PILL,
                active
                  ? "bg-ink font-semibold text-white"
                  : "shadow-hairline bg-surface font-semibold text-ink transition-[color,background-color,box-shadow] duration-150 ease-out hover:shadow-hairline-gold",
              ].join(" ")}
            >
              {option.label}
            </Link>
          );
        })}
      </nav>

      {nothingEver ? (
        <p className="m-0 rounded-card shadow-hairline bg-surface p-6 text-[16px] leading-[1.6] text-ink-70">
          Nothing has been recorded yet. Views start appearing here once women
          open a live listing or an organisation&apos;s page on the main site.
        </p>
      ) : (
        <>
          <Figures data={data} />
          <Chart data={data} />
          <Solutions data={data} />
          <Organisations data={data} />

          <p className="m-0 max-w-[68ch] text-[14px] leading-[1.6] text-ink-60">
            These are counts of openings, not of people. Nothing here records
            who anybody is: an event is a page, a kind and a date, so the same
            woman opening a listing twice is two views. Obvious crawlers are
            left out before anything is counted.
            {data.firstDay ? ` Recording began ${spell(data.firstDay)}.` : ""}
          </p>
        </>
      )}
    </Page>
  );
}

/* ------------------------------------------------------------- figures --- */

function Figures({ data }: { data: Analytics }) {
  const cards = [
    {
      label: "Solution views",
      now: data.totals.listingViews,
      before: data.previous?.listingViews,
      note: "A listing opened on the women's site.",
    },
    {
      label: "Organisation page views",
      now: data.totals.profileViews,
      before: data.previous?.profileViews,
      note: "An organisation's own profile opened.",
    },
    {
      label: "Went on to apply",
      now: data.totals.clickthroughs,
      before: data.previous?.clickthroughs,
      note: "Pressed through to the organisation's own site.",
    },
  ];

  return (
    <div className="grid gap-[14px] sm:grid-cols-3">
      {cards.map((card) => (
        <div
          key={card.label}
          className="flex flex-col gap-2 rounded-card shadow-hairline bg-surface p-[22px]"
        >
          <span className="text-[14px] font-bold uppercase tracking-[0.04em] text-ink-60">
            {card.label}
          </span>
          <span className="font-display text-[38px] leading-[1] tabular-nums text-ink">
            {whole.format(card.now)}
          </span>
          <Change now={card.now} before={card.before} data={data} />
          <span className="text-[14px] leading-[1.5] text-ink-60">
            {card.note}
          </span>
        </div>
      ))}
    </div>
  );
}

/**
 * The comparison line.
 *
 * Stated as a difference in whole events, never as a percentage. At these
 * volumes a percentage is theatre — one view either way on a figure of three
 * is "up 33%" — and a percentage of zero does not exist at all. The number
 * of extra openings is a thing somebody can picture.
 */
function Change({
  now,
  before,
  data,
}: {
  now: number;
  before: number | undefined;
  data: Analytics;
}) {
  if (before === undefined || data.days === null) {
    return (
      <span className="text-[14px] leading-[1.5] text-ink-60">
        Everything recorded so far.
      </span>
    );
  }

  const difference = now - before;
  const window = `the previous ${data.days} days`;

  // The window before the first event is not a fair comparison, and saying
  // "up 40" against a period when the platform had no traffic yet is how a
  // meaningless figure gets into a report.
  if (data.previousIsPartial) {
    return (
      <span className="text-[14px] leading-[1.5] text-ink-60">
        Nothing to compare against yet.
      </span>
    );
  }

  if (difference === 0) {
    return (
      <span className="text-[14px] leading-[1.5] text-ink-60">
        The same as {window}.
      </span>
    );
  }

  return (
    <span
      className={`text-[14px] font-semibold leading-[1.5] ${
        difference > 0 ? "text-green-700" : "text-ink-65"
      }`}
    >
      {difference > 0 ? "+" : "−"}
      {whole.format(Math.abs(difference))} on {window}
    </span>
  );
}

/* --------------------------------------------------------------- chart --- */

/**
 * Two bars a bucket, drawn in CSS.
 *
 * No charting library: this is a hundred numbers and a percentage height,
 * and a dependency that ships a renderer to do it would be larger than the
 * rest of this screen put together.
 *
 * Every bar carries its own figures in a title, and the whole thing is
 * followed by the same numbers as text for anybody who cannot see it. A
 * chart that is the only copy of its data is a chart some people are simply
 * not shown.
 */
function Chart({ data }: { data: Analytics }) {
  const peak = Math.max(
    1,
    ...data.buckets.map((b) => Math.max(b.listingViews, b.profileViews)),
  );

  // Roughly six labels, whatever the window, so they never collide.
  const every = Math.max(1, Math.ceil(data.buckets.length / 6));

  const height = (value: number) =>
    value === 0 ? 0 : Math.max(3, Math.round((value / peak) * 100));

  return (
    <section className="flex flex-col gap-4 rounded-card shadow-hairline bg-surface p-[22px]">
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-2">
        <h2 className="m-0 font-display text-[20px] font-normal leading-[1.3]">
          {data.bucketSize === "week" ? "By week" : "By day"}
        </h2>
        <div className="flex flex-wrap gap-4 text-[14px] text-ink-70">
          <Key className={SOLUTION} label="Solution views" />
          <Key className={ORGANISATION} label="Organisation page views" />
        </div>
      </div>

      <div aria-hidden="true" className="flex flex-col gap-2">
        <div className="flex h-[140px] items-end gap-[3px]">
          {data.buckets.map((bucket) => (
            <div
              key={bucket.starts}
              title={spokenFor(bucket)}
              className="flex h-full flex-1 items-end justify-center gap-[2px]"
            >
              <span
                className={`w-1/2 max-w-[14px] rounded-t-[2px] ${SOLUTION}`}
                style={{ height: `${height(bucket.listingViews)}%` }}
              />
              <span
                className={`w-1/2 max-w-[14px] rounded-t-[2px] ${ORGANISATION}`}
                style={{ height: `${height(bucket.profileViews)}%` }}
              />
            </div>
          ))}
        </div>

        <div className="flex gap-[3px] border-t border-hairline-soft pt-2">
          {data.buckets.map((bucket, index) => (
            <span
              key={bucket.starts}
              className="min-w-0 flex-1 text-center text-[12px] text-ink-60"
            >
              {index % every === 0 ? bucket.label : " "}
            </span>
          ))}
        </div>
      </div>

      {/* The chart in words. Not a fallback — the only version some readers
          get, so it carries the same figures rather than a summary. */}
      <details className="text-[15px] text-ink-70">
        <summary className="min-h-[44px] cursor-pointer py-[10px] font-semibold text-ink">
          Read these figures as a list
        </summary>
        <ul className="m-0 flex list-none flex-col gap-1 p-0 pt-2">
          {data.buckets.map((bucket) => (
            <li key={bucket.starts} className="tabular-nums">
              {spokenFor(bucket)}
            </li>
          ))}
        </ul>
      </details>
    </section>
  );
}

function Key({ className, label }: { className: string; label: string }) {
  return (
    <span className="inline-flex items-center gap-2">
      <span className={`h-[10px] w-[10px] rounded-[2px] ${className}`} />
      {label}
    </span>
  );
}

function spokenFor(bucket: Bucket) {
  return (
    `${bucket.spoken}: ${whole.format(bucket.listingViews)} ` +
    `solution ${bucket.listingViews === 1 ? "view" : "views"}, ` +
    `${whole.format(bucket.profileViews)} organisation page ` +
    `${bucket.profileViews === 1 ? "view" : "views"}`
  );
}

/* -------------------------------------------------------------- tables --- */

function Solutions({ data }: { data: Analytics }) {
  return (
    <Table
      title="Solutions, most read first"
      empty="No listing was opened in this window."
      columns={["Views", "Saves", "Applied"]}
      rows={data.listings.map((listing) => ({
        key: listing.id,
        href: `/listings/${listing.id}`,
        name: listing.name,
        under: listing.organisationName,
        aside: listing.status === "live" ? null : LISTING_STATUS[listing.status],
        figures: [listing.views, listing.saves, listing.clickthroughs],
      }))}
    />
  );
}

const LISTING_STATUS: Record<string, string> = {
  draft: "Draft",
  in_review: "In review",
  changes_requested: "Needs changes",
  closed: "Closed",
};

function Organisations({ data }: { data: Analytics }) {
  return (
    <Table
      title="Organisations, most read first"
      empty="No organisation page was opened in this window."
      columns={["Page views", "Their solution views"]}
      rows={data.organisations.map((organisation) => ({
        key: organisation.id,
        href: `/organisations/${organisation.id}`,
        name: organisation.name,
        under: null,
        aside:
          organisation.status === "verified" || organisation.status === ""
            ? null
            : "Not verified",
        figures: [organisation.profileViews, organisation.listingViews],
      }))}
    />
  );
}

type Row = {
  key: string;
  href: string;
  name: string;
  under: string | null;
  aside: string | null;
  figures: number[];
};

/**
 * A real table, rather than the card rows the queues use.
 *
 * The queues are lists of things to act on, where a card is the right shape.
 * This is columns of digits that are meant to be compared down the column,
 * and nothing lines up digits like a table with tabular-nums on it.
 */
function Table({
  title,
  empty,
  columns,
  rows,
}: {
  title: string;
  empty: string;
  columns: string[];
  rows: Row[];
}) {
  return (
    <section className="flex flex-col gap-3">
      <h2 className="m-0 font-display text-[22px] font-normal leading-[1.3]">
        {title}
      </h2>

      {rows.length === 0 ? (
        <p className="m-0 rounded-card shadow-hairline bg-surface p-6 text-[16px] leading-[1.6] text-ink-70">
          {empty}
        </p>
      ) : (
        <div className="overflow-x-auto rounded-card shadow-hairline bg-surface">
          <table className="w-full border-collapse text-[16px]">
            <thead>
              <tr className="border-b border-hairline-soft">
                <th className="px-[22px] py-[14px] text-left text-[13px] font-bold uppercase tracking-[0.04em] text-ink-60">
                  Name
                </th>
                {columns.map((column) => (
                  <th
                    key={column}
                    scope="col"
                    className="whitespace-nowrap px-[14px] py-[14px] text-right text-[13px] font-bold uppercase tracking-[0.04em] text-ink-60 last:pr-[22px]"
                  >
                    {column}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr
                  key={row.key}
                  className="border-b border-hairline-soft last:border-b-0"
                >
                  <th scope="row" className="px-[22px] py-[14px] text-left font-normal">
                    <Link
                      href={row.href}
                      className="font-semibold text-ink no-underline hover:underline"
                    >
                      {row.name}
                    </Link>
                    {row.under || row.aside ? (
                      <span className="block pt-[2px] text-[14px] text-ink-60">
                        {[row.under, row.aside].filter(Boolean).join(" · ")}
                      </span>
                    ) : null}
                  </th>
                  {row.figures.map((figure, index) => (
                    <td
                      key={index}
                      className="whitespace-nowrap px-[14px] py-[14px] text-right tabular-nums text-ink last:pr-[22px]"
                    >
                      {whole.format(figure)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

function spell(day: string) {
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(Date.parse(`${day}T00:00:00Z`));
}
