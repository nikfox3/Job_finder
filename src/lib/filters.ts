/**
 * Pure checks used to decide which jobs are worth your time: salary floor,
 * fully remote, and job titles you never want. No database, so they're easy to test.
 */

type SalaryFields = { salary_min: number | null; salary_max: number | null; currency: string | null };

const HOURS_PER_YEAR = 2080;

/** Turns hourly or monthly figures into a yearly amount. Big numbers are already yearly. */
export function annualize(value: number) {
  if (value < 500) return value * HOURS_PER_YEAR;
  if (value < 20_000) return value * 12;
  return value;
}

export type SalaryBand = "meets" | "below" | "unlisted";

/**
 * Where a job sits against your minimum. The top of the range counts, since that's
 * what the role can pay. Pay in other currencies can't be compared, so it's treated as unlisted.
 */
export function salaryBand(job: SalaryFields, floor: number): SalaryBand {
  const top = job.salary_max ?? job.salary_min;
  if (!top) return "unlisted";
  if (job.currency && job.currency !== "USD") return "unlisted";
  if (!floor) return "meets";
  return annualize(top) >= floor ? "meets" : "below";
}

const MONEY = String.raw`(?:US\$|USD\s?\$?|\$)\s?(\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d+(?:\.\d+)?)\s?([kK])?`;
const PAY_RANGE = new RegExp(
  `${MONEY}(?:\\s*(?:-|–|—|to)\\s*${MONEY})?(?:\\s*(?:USD|US dollars))?(?:\\s*(?:\\/|per|an|a)\\s*(hour|hr|year|yr|annum|annually|month|mo)\\b)?`,
  "gi",
);

/**
 * Finds a pay range written in a posting, like "$120,000 – $150,000" or "$55-65/hr".
 * Ignores other dollar amounts (funding rounds, stipends) by checking the numbers look like pay.
 * Monthly pay is turned into yearly; hourly pay stays hourly.
 */
export function salaryFromText(text: string | null | undefined): { min: number; max: number; currency: "USD" } | null {
  if (!text) return null;
  const plain = text
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;|&#160;/g, " ")
    .replace(/&mdash;|&#8212;/g, "—")
    .replace(/&ndash;|&#8211;/g, "–")
    .replace(/&amp;/g, "&");
  for (const m of plain.matchAll(PAY_RANGE)) {
    const [, a, ak, b, bk, unitRaw] = m;
    const unit = unitRaw?.toLowerCase();
    const num = (n: string, k?: string) => parseFloat(n.replace(/,/g, "")) * (k ? 1000 : 1);
    const low = num(a, ak ?? bk);
    const high = b ? num(b, bk) : low;
    const hourly = unit === "hour" || unit === "hr";
    const monthly = unit === "month" || unit === "mo";
    if (hourly) {
      if (low >= 15 && high <= 400 && low <= high) return { min: low, max: high, currency: "USD" };
      continue;
    }
    if (monthly) {
      if (low >= 2_000 && high <= 60_000 && low <= high) return { min: low * 12, max: high * 12, currency: "USD" };
      continue;
    }
    // A yearly salary: a single figure needs a range or a clear "per year" to count.
    if (low >= 30_000 && high <= 1_000_000 && low <= high && (b || unit)) return { min: low, max: high, currency: "USD" };
  }
  return null;
}

const NOT_REMOTE_LOCATION = /\b(hybrid|on-?site|in[- ]office|in[- ]person)\b/i;
const NOT_REMOTE_BODY =
  /\b(this (is )?(a|an) (hybrid|on-?site|in-office) (role|position)|(hybrid|on-?site) (role|position|schedule|work model)|\d+\s*(days?|x) (a|per) week in (the |our )?office|in (the |our )?office \d+\s*days|must (live|be located|reside) within (commuting|driving) distance|relocation (to|is) required)\b/i;

/** True when a job marked remote still needs you in an office some of the time. */
export function needsOffice(job: { title: string; location: string | null; description: string | null }) {
  if (NOT_REMOTE_LOCATION.test(job.title) || NOT_REMOTE_LOCATION.test(job.location ?? "")) {
    // "Remote or hybrid" still lets you work remotely.
    return !/\bremote\s+or\b|\bor\s+remote\b/i.test(`${job.title} ${job.location ?? ""}`);
  }
  return NOT_REMOTE_BODY.test(job.description ?? "");
}

export function titleList(text: string) {
  return text
    .split(",")
    .map((t) => t.trim().toLowerCase())
    .filter(Boolean);
}

/** The first title you've chosen to skip that this job matches, as whole words. */
export function skippedTitle(title: string, skips: string[]) {
  const t = title.toLowerCase();
  return skips.find((s) => new RegExp(`(^|[^a-z0-9])${s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}([^a-z0-9]|$)`).test(t)) ?? null;
}
