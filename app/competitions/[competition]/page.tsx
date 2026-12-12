import type { Metadata } from "next";
import Header from "@/components/Header";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import Breadcrumbs from "@/components/seo/Breadcrumbs";
import BreadcrumbJsonLd from "@/components/seo/BreadcrumbJsonLd";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ competition: string }>;
}): Promise<Metadata> {
  const { competition: encodedCompetition } = await params;
  const competition = decodeURIComponent(encodedCompetition);

  return {
    title: `${competition} — Matches, Results & Standings`,
    description: `Follow ${competition} on Highland Football with matches, results, standings, seasons and football data.`,
    alternates: {
      canonical: `/competitions/${encodedCompetition}`,
    },
  };
}

export default async function CompetitionPage({
  params,
}: {
  params: Promise<{ competition: string }>;
}) {
  const { competition: encodedCompetition } = await params;
  const competition = decodeURIComponent(encodedCompetition);

  const [{ data: matches }, { data: editions }] = await Promise.all([
    supabase
      .from("matches")
      .select("season")
      .eq("competition", competition),

    supabase
      .from("competition_editions")
      .select(
        "season, status, description, logo_url, champion_team_id, runner_up_team_id"
      )
      .eq("competition", competition)
      .order("season", { ascending: false }),
  ]);

  const allMatches = (matches || []) as any[];

  const seasons = [...new Set([
    ...allMatches
      .map((match) => match.season)
      .filter(Boolean),
    ...(editions || [])
      .map((edition) => edition.season)
      .filter(Boolean),
  ])].sort((a, b) => String(b).localeCompare(String(a), undefined, {
    numeric: true,
  }));

  const allEditions = editions || [];

  const teamIds = [
    ...new Set(
      allEditions.flatMap((edition) => [
        edition.champion_team_id,
        edition.runner_up_team_id,
      ]).filter(Boolean)
    ),
  ];

  const { data: teams } = teamIds.length
    ? await supabase
        .from("teams")
        .select("id, name, crest_url")
        .in("id", teamIds)
    : { data: [] };

  const teamMap = new Map(
    (teams || []).map((team) => [team.id, team])
  );

  const description =
    allEditions.find((edition) => edition.description)?.description;

  const tournamentLogo =
    allEditions.find((edition) => edition.logo_url)?.logo_url;

  const previousWinners = allEditions.filter(
    (edition) =>
      edition.champion_team_id &&
      teamMap.has(edition.champion_team_id)
  );

  return (
    <>
      <Header />

      <BreadcrumbJsonLd
        items={[
          { name: "Leagues & Cups", href: "/competitions" },
          {
            name: competition,
            href: `/competitions/${encodeURIComponent(competition)}`,
          },
        ]}
      />

      <main className="min-h-screen bg-sky-50">
        <Breadcrumbs
          items={[
            { name: "Leagues & Cups", href: "/competitions" },
            { name: competition },
          ]}
        />

        <section className="border-b border-sky-100 bg-white">
          <div className="mx-auto max-w-7xl px-5 py-6 sm:py-8">
            <Link
              href="/competitions"
              className="text-xs font-black uppercase tracking-widest text-sky-600 hover:text-sky-800"
            >
              ← Competitions
            </Link>

            <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center">
              <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl border border-sky-100 bg-sky-50 p-2">
                {tournamentLogo ? (
                  <img
                    src={tournamentLogo}
                    alt={`${competition} crest`}
                    className="h-full w-full object-contain"
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center rounded-2xl bg-white text-5xl">
                    🏆
                  </div>
                )}
              </div>

              <div>
                <p className="text-xs font-black uppercase tracking-[0.2em] text-sky-600">
                  Competition
                </p>

                <h1 className="mt-2 text-4xl font-black tracking-tight text-slate-900 sm:text-5xl">
                  {competition}
                </h1>

                <p className="mt-2 line-clamp-2 max-w-3xl text-xs leading-5 text-slate-600 sm:text-sm">
                  {description ||
                    `Explore ${competition} seasons, participating teams, matches, results and standings.`}
                </p>
              </div>
            </div>
          </div>
        </section>

        {previousWinners.length > 0 && (
          <section className="mx-auto max-w-7xl px-5 pt-5">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-sm font-black text-slate-900">
                Previous winners
              </h2>
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                History
              </p>
            </div>

            <div className="flex gap-3 overflow-x-auto pb-2">
              {previousWinners.map((edition) => {
                const champion = teamMap.get(edition.champion_team_id);
                const runnerUp = edition.runner_up_team_id
                  ? teamMap.get(edition.runner_up_team_id)
                  : null;

                return (
                  <div
                    key={edition.season}
                    className="flex min-w-[220px] items-center gap-3 rounded-xl border border-sky-100 bg-white px-3 py-2"
                  >
                    {champion?.crest_url ? (
                      <img
                        src={champion.crest_url}
                        alt={champion.name}
                        className="h-9 w-9 shrink-0 object-contain"
                      />
                    ) : (
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-sky-50 text-lg">
                        🏆
                      </div>
                    )}

                    <div className="min-w-0">
                      <p className="text-[10px] font-bold text-sky-600">
                        {edition.season} · Champion
                      </p>
                      <p className="truncate text-sm font-black text-slate-900">
                        {champion?.name}
                      </p>
                      {runnerUp && (
                        <p className="truncate text-[10px] text-slate-500">
                          Runner-up: {runnerUp.name}
                        </p>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        <section className="mx-auto max-w-7xl px-5 py-6 sm:py-8">
          <div className="mb-4">
            <p className="text-xs font-black uppercase tracking-[0.2em] text-sky-600">
              Seasons
            </p>

            <h2 className="mt-1 text-xl font-black text-slate-900 sm:text-2xl">
              Choose a season
            </h2>
          </div>

          {seasons.length > 0 ? (
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {seasons.map((season) => (
                <Link
                  key={season}
                  href={`/competitions/${encodeURIComponent(
                    competition
                  )}/${encodeURIComponent(season)}`}
                  className="group rounded-3xl border border-sky-100 bg-white p-7 transition hover:-translate-y-1 hover:border-sky-300 hover:shadow-lg"
                >
                  <p className="text-xs font-black uppercase tracking-[0.18em] text-sky-600">
                    Season
                  </p>

                  <h3 className="mt-2 text-3xl font-black text-slate-900 group-hover:text-sky-700">
                    {season}
                  </h3>

                  <p className="mt-3 text-sm text-slate-500">
                    Matches, results, standings and participating teams.
                  </p>

                  <p className="mt-7 text-xs font-black uppercase tracking-wider text-sky-600">
                    View season →
                  </p>
                </Link>
              ))}
            </div>
          ) : (
            <div className="rounded-3xl border border-sky-100 bg-white p-8">
              <p className="text-sm text-slate-500">
                No seasons are available for this competition yet.
              </p>
            </div>
          )}
        </section>
      </main>
    </>
  );
}
