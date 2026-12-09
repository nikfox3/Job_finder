import Link from "next/link";
import { Fragment, Suspense } from "react";
import { Briefcase } from "lucide-react";
import { EmptyState } from "@/components/empty-state";
import { JobFilters } from "@/components/jobs/job-filters";
import { JobListItem } from "@/components/jobs/job-list-item";
import { JobDetail } from "@/components/jobs/job-detail";
import { getSettings } from "@/lib/settings";
import { getJob, listJobs, listJobSources, type JobFilters as Filters } from "@/lib/jobs";
import { getProfile } from "@/lib/profile";
import { scoreFit } from "@/lib/fit";
import { applyMethod } from "@/lib/apply-method";
import { lastRefresh } from "@/lib/ingest";
import { timeAgoPrecise } from "@/lib/format";
import { RefreshButton } from "@/components/jobs/refresh-button";
import { AddJob } from "@/components/jobs/add-job";
import type { Job } from "@/lib/jobs";
import { countryByCode, eligibility } from "@/lib/geo";
import { agencyMatcher, allAgencies } from "@/lib/agencies";
import { needsOffice, salaryBand, skippedTitle, titleList } from "@/lib/filters";

// The same role is often posted on several boards; keep the newest copy.
function dedupe(jobs: Job[]) {
  const seen = new Set<string>();
  return jobs.filter((j) => {
    const key = `${j.company}|${j.title}`.toLowerCase().replace(/[^a-z0-9|]/g, "");
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export const dynamic = "force-dynamic";

type SearchParams = Promise<Record<string, string | undefined>>;

export default async function JobsPage({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  const settings = getSettings();
  const filters: Filters = {
    q: params.q,
    source: params.source,
    remote: settings.remoteOnly,
    posted: params.posted as Filters["posted"],
  };
  const profile = getProfile();
  const fitFor = (job: Parameters<typeof scoreFit>[0]) => scoreFit(job, profile, settings);
  // The URL can override the saved preference either way.
  const hideAccount = params.account ? params.account === "none" : settings.hideAccountRequired;
  const home = settings.homeCountry;
  // The URL can override the saved preference either way.
  const scope = home ? (params.where ?? settings.locationScope) : "all";
  const agencyOf = agencyMatcher(allAgencies(settings.agencies));
  // The URL can override your saved minimum; "0" shows every salary.
  const floor = params.salary !== undefined ? Number(params.salary) || 0 : settings.minSalary;
  const skips = titleList(settings.skipTitles);
  const all = dedupe(listJobs(filters))
    // Closed postings stay visible only if they're on your board.
    .filter((job) => !job.closed_at || job.status)
    // Jobs already on your board always stay, whatever the filters say.
    .filter((job) => job.status || !skippedTitle(job.title, skips))
    .filter((job) => job.status || !settings.remoteOnly || !needsOffice(job))
    .map((job) => ({ job, band: salaryBand(job, floor) }))
    .filter(({ job, band }) => job.status || band !== "below")
    .filter(({ job }) => !hideAccount || applyMethod(job.apply_url ?? job.url, job.apply_account).kind !== "account")
    .map(({ job, band }) => ({ job, band, fit: fitFor(job), agency: agencyOf(job.company), where: home ? eligibility(job.location, home, job.description) : null }))
    .filter(({ agency }) => {
      // "only" and "no-staffing" come from the filter bar, a name from the Agencies page.
      if (!params.agency) return true;
      if (params.agency === "only") return Boolean(agency);
      if (params.agency === "no-staffing") return agency?.kind !== "staffing";
      return agency?.name === params.agency;
    })
    .filter(({ where }) => {
      if (!where || scope === "all") return true;
      // "home" keeps jobs that name your country, e.g. "US only" or "Remote - US".
      return scope === "home" ? where.tier === 0 : where.canApply;
    });
  if (params.sort === "fit") all.sort((a, b) => b.fit.score - a.fit.score);
  if (params.sort === "closest") all.sort((a, b) => (a.where?.tier ?? 3) - (b.where?.tier ?? 3) || (a.where?.distanceKm ?? 0) - (b.where?.distanceKm ?? 0));
  // With a minimum set, jobs that don't list pay go in their own section below the rest.
  const unlisted = floor ? all.filter((j) => j.band === "unlisted") : [];
  const jobs = floor ? [...all.filter((j) => j.band !== "unlisted"), ...unlisted] : all;
  const firstUnlisted = unlisted[0]?.job.id;
  const selectedJob = (params.job && getJob(Number(params.job))) || jobs[0]?.job || null;

  const hrefFor = (id: number) => {
    const next = new URLSearchParams(Object.entries(params).filter((e): e is [string, string] => Boolean(e[1])));
    next.set("job", String(id));
    return `/jobs?${next}`;
  };

  return (
    <>
      <div className="mb-8 flex flex-wrap items-start gap-x-2 gap-y-4">
        <div className="mr-auto">
          <h1 className="text-2xl font-semibold tracking-tight">Jobs</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {jobs.length} {jobs.length === 1 ? "role" : "roles"} matching your search{settings.remoteOnly ? " · fully remote" : ""}
            {floor ? ` · $${Math.round(floor / 1000)}k or more` : ""}
            {!home && (
              <>
                {" · "}
                <Link href="/settings" className="text-primary hover:underline">
                  Set where you live
                </Link>{" "}
                to hide jobs you can&apos;t take
              </>
            )}
          </p>
        </div>
        <RefreshButton updated={timeAgoPrecise(lastRefresh())} />
        <AddJob />
      </div>
      <Suspense>
        <JobFilters sources={listJobSources()} salaryDefault={settings.minSalary} hideAccountDefault={settings.hideAccountRequired} homeName={countryByCode(home)?.name ?? null} scopeDefault={settings.locationScope} />
      </Suspense>
      {jobs.length === 0 ? (
        <EmptyState
          icon={Briefcase}
          title="No jobs found"
          description={lastRefresh() ? "Try a different search, or widen your filters." : "Press Refresh to pull in jobs from your sources."}
        />
      ) : (
        <div className="grid gap-4 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
          <div className="flex flex-col gap-2 lg:max-h-[calc(100vh-13rem)] lg:overflow-y-auto lg:pr-1">
            {jobs.map(({ job, fit, where, agency }) => (
              <Fragment key={job.id}>
                {job.id === firstUnlisted && (
                  <div className="mt-4 mb-1 px-1">
                    <h2 className="text-sm font-medium">No salary in US dollars</h2>
                    <p className="text-xs text-muted-foreground">These don&apos;t list pay, or list it in another currency. Check the range before you apply.</p>
                  </div>
                )}
                <JobListItem job={job} fit={fit} where={where} agency={agency} href={hrefFor(job.id)} active={job.id === selectedJob?.id} />
              </Fragment>
            ))}
          </div>
          {selectedJob && (
            // Keyed by job so switching jobs starts the panel at the top.
            <div key={selectedJob.id} className="hidden lg:block lg:max-h-[calc(100vh-13rem)] lg:overflow-y-auto lg:overscroll-contain lg:rounded-xl">
              <JobDetail homeCountry={home} job={selectedJob} agency={agencyOf(selectedJob.company)} fit={fitFor(selectedJob)} where={home ? eligibility(selectedJob.location, home, selectedJob.description) : null} />
            </div>
          )}
        </div>
      )}
    </>
  );
}
