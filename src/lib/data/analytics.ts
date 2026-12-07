import "server-only";
import { createClient } from "@/lib/supabase/server";

/**
 * Reach, for the one screen that can see the whole platform at once.
 *
 * Two questions, which are the two things HWS is asked by funders and could
 * not answer from inside the tool: are women finding the solutions posted
 * here, and are they finding the organisations behind them.
 *
 * WHERE THE FIGURES COME FROM. admin_listing_activity and
 * admin_organisation_activity, added in migration 0029: the event tables
 * rolled up to one row per thing per day. The roll-up is what keeps this
 * page's cost proportional to the number of days rather than the amount of
 * traffic, which matters because the second number is the one that is
 * supposed to grow.
 *
 * WHAT THE FIGURES ARE NOT. There is no user id anywhere in this chain and
 * there never was — the event tables hold an id, a kind and a date, so that
 * nothing here can reassemble one woman's path. These are counts of events,
 * not of people. A woman who opens the same listing twice in a week is two
 * views. Said plainly on the screen, because the alternative is somebody
 * repeating it to a funder as "women reached".
 *
 * Crawlers are already filtered out where the events are written, in
 * hws-global's lib/track.ts, not here.
 */

const DAY = 86_400_000;

/** Windows the screen offers. The value is what rides in the URL. */
export const RANGES = [
  { value: "7", label: "7 days", days: 7 },
  { value: "30", label: "30 days", days: 30 },
  { value: "90", label: "90 days", days: 90 },
  { value: "all", label: "All time", days: null },
] as const;

export type RangeValue = (typeof RANGES)[number]["value"];

export function rangeFor(raw: string | undefined) {
  return RANGES.find((r) => r.value === raw) ?? RANGES[1];
}

export type Totals = {
  listingViews: number;
  saves: number;
  clickthroughs: number;
  profileViews: number;
};

export type Bucket = {
  /** First day in the bucket, as YYYY-MM-DD. */
  starts: string;
  /** Short axis label: "5 Dec", or "1 Dec" for the week beginning then. */
  label: string;
  /** The whole span in words, for the bar's title attribute. */
  spoken: string;
  listingViews: number;
  profileViews: number;
};

export type ListingRow = {
  id: string;
  name: string;
  status: string;
  organisationId: string;
  organisationName: string;
  views: number;
  saves: number;
  clickthroughs: number;
};

export type OrganisationRow = {
  id: string;
  name: string;
  status: string;
  profileViews: number;
  /** Views of this organisation's listings, over the same window. */
  listingViews: number;
};

export type Analytics = {
  /** First day counted, or null for all time. */
  from: string | null;
  /** The window in days, or null for all time. */
  days: number | null;
  totals: Totals;
  /** The same window immediately before this one. Null for all time. */
  previous: Totals | null;
  /** True when the comparison window reaches back past the first event. */
  previousIsPartial: boolean;
  buckets: Bucket[];
  /** Whether a bucket is a day or a week, for the chart's caption. */
  bucketSize: "day" | "week";
  listings: ListingRow[];
  organisations: OrganisationRow[];
  /** The first day anything was recorded at all, for the empty state. */
  firstDay: string | null;
};

const NOTHING: Totals = {
  listingViews: 0,
  saves: 0,
  clickthroughs: 0,
  profileViews: 0,
};

/*
 * Dates are handled in UTC throughout, because that is how they are written:
 * occurred_on defaults to current_date on a Supabase instance running UTC.
 * Working in the admin's local timezone instead would put an event recorded
 * at 00:30 UTC into "yesterday" for a reader in Glasgow for half the year,
 * which is a bug that only appears in the small hours and is impossible to
 * reproduce in an afternoon.
 */
const startOfTodayUtc = () => {
  const now = new Date();
  return Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
};

const iso = (ms: number) => new Date(ms).toISOString().slice(0, 10);
const msOf = (day: string) => Date.parse(`${day}T00:00:00Z`);

const DAY_LABEL = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  timeZone: "UTC",
});

const FULL_LABEL = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "long",
  timeZone: "UTC",
});

type ListingRecord = {
  listing_id: string;
  listing_name: string;
  listing_status: string;
  organisation_id: string;
  organisation_name: string;
  occurred_on: string;
  views: number;
  saves: number;
  clickthroughs: number;
};

type OrganisationRecord = {
  organisation_id: string;
  organisation_name: string;
  organisation_status: string;
  occurred_on: string;
  profile_views: number;
};

/**
 * Everything the analytics screen shows, in one pass.
 *
 * Both windows are fetched together — the one on screen and the one before
 * it — and split here, because two round trips to say "and how does that
 * compare" is two chances for the comparison to describe a different moment
 * than the figure it sits under.
 */
export async function getAnalytics(range: RangeValue): Promise<Analytics> {
  const supabase = await createClient();

  const { days } = rangeFor(range);
  const today = startOfTodayUtc();

  // Inclusive of today, so "7 days" is today and the six before it rather
  // than a week ending yesterday.
  const from = days === null ? null : iso(today - (days - 1) * DAY);
  const since = days === null ? null : iso(today - (2 * days - 1) * DAY);

  const listingQuery = supabase
    .from("admin_listing_activity")
    .select(
      "listing_id, listing_name, listing_status, organisation_id, organisation_name, occurred_on, views, saves, clickthroughs",
    );

  const organisationQuery = supabase
    .from("admin_organisation_activity")
    .select(
      "organisation_id, organisation_name, organisation_status, occurred_on, profile_views",
    );

  const [listingResult, organisationResult] = await Promise.all([
    since ? listingQuery.gte("occurred_on", since) : listingQuery,
    since ? organisationQuery.gte("occurred_on", since) : organisationQuery,
  ]);

  if (listingResult.error) throw listingResult.error;
  if (organisationResult.error) throw organisationResult.error;

  const listingRows = (listingResult.data ?? []) as ListingRecord[];
  const organisationRows = (organisationResult.data ??
    []) as OrganisationRecord[];

  /* ------------------------------------------------------- the window --- */

  const inWindow = (day: string) => from === null || day >= from;
  const inPrevious = (day: string) =>
    from !== null && since !== null && day >= since && day < from;

  const totals = { ...NOTHING };
  const previous = { ...NOTHING };

  for (const row of listingRows) {
    const into = inWindow(row.occurred_on)
      ? totals
      : inPrevious(row.occurred_on)
        ? previous
        : null;
    if (!into) continue;
    into.listingViews += row.views;
    into.saves += row.saves;
    into.clickthroughs += row.clickthroughs;
  }

  for (const row of organisationRows) {
    const into = inWindow(row.occurred_on)
      ? totals
      : inPrevious(row.occurred_on)
        ? previous
        : null;
    if (!into) continue;
    into.profileViews += row.profile_views;
  }

  /* ----------------------------------------------------- the two tables -- */

  const listings = new Map<string, ListingRow>();
  for (const row of listingRows) {
    if (!inWindow(row.occurred_on)) continue;
    const found = listings.get(row.listing_id) ?? {
      id: row.listing_id,
      name: row.listing_name,
      status: row.listing_status,
      organisationId: row.organisation_id,
      organisationName: row.organisation_name,
      views: 0,
      saves: 0,
      clickthroughs: 0,
    };
    found.views += row.views;
    found.saves += row.saves;
    found.clickthroughs += row.clickthroughs;
    listings.set(row.listing_id, found);
  }

  const organisations = new Map<string, OrganisationRow>();
  const note = (id: string, name: string, status: string) => {
    const found = organisations.get(id) ?? {
      id,
      name,
      status,
      profileViews: 0,
      listingViews: 0,
    };
    organisations.set(id, found);
    return found;
  };

  for (const row of organisationRows) {
    if (!inWindow(row.occurred_on)) continue;
    note(
      row.organisation_id,
      row.organisation_name,
      row.organisation_status,
    ).profileViews += row.profile_views;
  }

  // An organisation whose listings were read but whose own page was not
  // still belongs in this table, at zero profile views. Leaving it out would
  // read as "nobody saw anything of theirs", which is the opposite of true.
  for (const row of listingRows) {
    if (!inWindow(row.occurred_on)) continue;
    note(row.organisation_id, row.organisation_name, "").listingViews +=
      row.views;
  }

  /* --------------------------------------------------------- the chart -- */

  const everyDay = [...listingRows, ...organisationRows].map(
    (r) => r.occurred_on,
  );
  const firstDay = everyDay.length ? everyDay.slice().sort()[0] : null;

  const startsAt =
    from !== null ? msOf(from) : firstDay !== null ? msOf(firstDay) : today;

  const span = Math.max(1, Math.round((today - startsAt) / DAY) + 1);

  // Thirty bars read; ninety do not. Past two months the chart groups into
  // weeks, which keeps every bar wide enough to see and the shape of the
  // trend intact.
  const bucketSize: "day" | "week" = span > 60 ? "week" : "day";
  const step = bucketSize === "week" ? 7 : 1;
  const count = Math.ceil(span / step);

  const buckets: Bucket[] = Array.from({ length: count }, (_, i) => {
    const starts = startsAt + i * step * DAY;
    const ends = Math.min(starts + (step - 1) * DAY, today);
    return {
      starts: iso(starts),
      label: DAY_LABEL.format(starts),
      spoken:
        step === 1
          ? FULL_LABEL.format(starts)
          : `${FULL_LABEL.format(starts)} to ${FULL_LABEL.format(ends)}`,
      listingViews: 0,
      profileViews: 0,
    };
  });

  const bucketFor = (day: string) => {
    const offset = Math.floor((msOf(day) - startsAt) / DAY);
    if (offset < 0) return null;
    return buckets[Math.floor(offset / step)] ?? null;
  };

  for (const row of listingRows) {
    if (!inWindow(row.occurred_on)) continue;
    const bucket = bucketFor(row.occurred_on);
    if (bucket) bucket.listingViews += row.views;
  }

  for (const row of organisationRows) {
    if (!inWindow(row.occurred_on)) continue;
    const bucket = bucketFor(row.occurred_on);
    if (bucket) bucket.profileViews += row.profile_views;
  }

  return {
    from,
    days,
    totals,
    previous: days === null ? null : previous,
    // Said out loud on the screen rather than quietly skewing the arrow: a
    // window that predates the first event is not a fair thing to compare
    // against, and "up 100%" on a platform that did not exist yet is the
    // kind of figure that ends up in a funding report.
    previousIsPartial:
      since !== null && firstDay !== null ? since < firstDay : false,
    buckets,
    bucketSize,
    listings: [...listings.values()].sort(
      (a, b) => b.views - a.views || a.name.localeCompare(b.name),
    ),
    organisations: [...organisations.values()].sort(
      (a, b) =>
        b.profileViews - a.profileViews ||
        b.listingViews - a.listingViews ||
        a.name.localeCompare(b.name),
    ),
    firstDay,
  };
}
